import { randomUUID } from 'node:crypto'
import { UserRole, WithdrawalStatus } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { badRequest, notFound, unauthorized } from '../errors.js'
import { decryptBankCard, encryptBankCard } from '../security/crypto.js'

const rialAmount = z.string().regex(/^\d{1,15}$/).transform((value) => BigInt(value))
const withdrawalSchema = z.object({
  amountRial: rialAmount,
  bankName: z.string().trim().min(2).max(80),
  accountName: z.string().trim().min(2).max(120),
  cardNumber: z.string().trim().min(16).max(32),
}).strict()

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
}

function maskCard(value: string) {
  return `************${value.slice(-4)}`
}

export function registerWalletRoutes(app: FastifyInstance, config: AppConfig) {
  app.get('/api/wallet', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const wallet = await app.prisma.wallet.upsert({
      where: { userId: request.auth.userId },
      create: { userId: request.auth.userId, balanceRial: 0n },
      update: {},
      include: { _count: { select: { transactions: true, withdrawals: true } } },
    })
    return {
      id: wallet.id,
      balanceRial: wallet.balanceRial.toString(),
      transactionCount: wallet._count.transactions,
      withdrawalCount: wallet._count.withdrawals,
    }
  })

  app.get('/api/wallet/transactions', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const query = z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }).parse(request.query)
    const wallet = await app.prisma.wallet.findUnique({
      where: { userId: request.auth.userId },
      select: { id: true },
    })
    if (!wallet) return { items: [], total: 0, page: query.page, pageSize: query.pageSize }
    const [items, total] = await app.prisma.$transaction([
      app.prisma.walletTransaction.findMany({
        where: { walletId: wallet.id },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      app.prisma.walletTransaction.count({ where: { walletId: wallet.id } }),
    ])
    return {
      items: items.map((item) => ({
        ...item,
        amountRial: item.amountRial.toString(),
        balanceAfterRial: item.balanceAfterRial.toString(),
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    }
  })

  app.post('/api/wallet/withdrawals', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const body = withdrawalSchema.parse(request.body)
    const cardNumber = normalizeDigits(body.cardNumber).replace(/\D/g, '')
    if (!/^\d{16}$/.test(cardNumber)) throw badRequest('شمارهٔ کارت باید ۱۶ رقم باشد.')
    if (body.amountRial <= 0n || body.amountRial > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw badRequest('مبلغ برداشت معتبر نیست.')
    }

    const encryptedCard = encryptBankCard(cardNumber, config.bankDataEncryptionKey)
    const withdrawal = await app.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { userId: request.auth!.userId },
        create: { userId: request.auth!.userId, balanceRial: 0n },
        update: {},
        select: { id: true },
      })
      const debit = await tx.wallet.updateMany({
        where: { id: wallet.id, balanceRial: { gte: body.amountRial } },
        data: { balanceRial: { decrement: body.amountRial } },
      })
      if (debit.count !== 1) throw badRequest('موجودی کیف پول برای این برداشت کافی نیست.', 'INSUFFICIENT_WALLET_BALANCE')
      const updatedWallet = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id }, select: { balanceRial: true } })
      const created = await tx.withdrawalRequest.create({
        data: {
          userId: request.auth!.userId,
          walletId: wallet.id,
          amountRial: body.amountRial,
          bankName: body.bankName,
          accountName: body.accountName,
          cardLast4: cardNumber.slice(-4),
          ...encryptedCard,
        },
        select: { id: true, amountRial: true, bankName: true, accountName: true, status: true, createdAt: true },
      })
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          amountRial: -body.amountRial,
          balanceAfterRial: updatedWallet.balanceRial,
          type: 'WITHDRAWAL',
          description: 'درخواست برداشت از کیف پول',
          referenceKey: `withdrawal:${created.id}`,
        },
      })
      return created
    })
    return reply.code(201).send({ ...withdrawal, amountRial: withdrawal.amountRial.toString(), cardNumber: maskCard(cardNumber) })
  })

  app.get('/api/wallet/withdrawals', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const withdrawals = await app.prisma.withdrawalRequest.findMany({
      where: { userId: request.auth.userId },
      orderBy: { createdAt: 'desc' },
    })
    return withdrawals.map((withdrawal) => ({
      id: withdrawal.id,
      amountRial: withdrawal.amountRial.toString(),
      bankName: withdrawal.bankName,
      accountName: withdrawal.accountName,
      cardNumber: `••••••••••••${withdrawal.cardLast4}`,
      status: withdrawal.status,
      rejectionReason: withdrawal.rejectionReason,
      createdAt: withdrawal.createdAt,
      handledAt: withdrawal.handledAt,
    }))
  })

  app.get('/api/admin/withdrawals', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const query = z.object({
      status: z.nativeEnum(WithdrawalStatus).optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }).parse(request.query)
    const where = query.status ? { status: query.status } : {}
    const [items, total] = await app.prisma.$transaction([
      app.prisma.withdrawalRequest.findMany({
        where,
        include: { user: { select: { id: true, fullName: true, phone: true } } },
        orderBy: { createdAt: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      app.prisma.withdrawalRequest.count({ where }),
    ])
    return {
      items: items.map((item) => ({
        id: item.id,
        user: item.user,
        amountRial: item.amountRial.toString(),
        bankName: item.bankName,
        accountName: item.accountName,
        cardNumber: decryptBankCard(item, config.bankDataEncryptionKey),
        status: item.status,
        rejectionReason: item.rejectionReason,
        createdAt: item.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    }
  })

  app.patch('/api/admin/withdrawals/:id', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const body = z.object({
      status: z.enum(['APPROVED', 'REJECTED']),
      rejectionReason: z.string().trim().max(500).optional(),
    }).strict().parse(request.body)
    if (body.status === 'REJECTED' && !body.rejectionReason) throw badRequest('برای رد درخواست، دلیل آن را ثبت کنید.')

    return app.prisma.$transaction(async (tx) => {
      const withdrawal = await tx.withdrawalRequest.findUnique({ where: { id } })
      if (!withdrawal) throw notFound('درخواست برداشت پیدا نشد.')
      if (withdrawal.status !== WithdrawalStatus.PENDING) throw badRequest('این درخواست قبلاً بررسی شده است.')

      const changed = await tx.withdrawalRequest.updateMany({
        where: { id, status: WithdrawalStatus.PENDING },
        data: {
          status: body.status,
          handledById: request.auth!.userId,
          handledAt: new Date(),
          rejectionReason: body.status === 'REJECTED' ? body.rejectionReason : null,
        },
      })
      if (changed.count !== 1) throw badRequest('درخواست هم‌زمان توسط کاربر دیگری بررسی شد.')

      if (body.status === 'REJECTED') {
        const wallet = await tx.wallet.update({
          where: { id: withdrawal.walletId },
          data: { balanceRial: { increment: withdrawal.amountRial } },
          select: { balanceRial: true },
        })
        await tx.walletTransaction.create({
          data: {
            walletId: withdrawal.walletId,
            amountRial: withdrawal.amountRial,
            balanceAfterRial: wallet.balanceRial,
            type: 'REFUND',
            description: 'بازگشت وجه درخواست برداشت ردشده',
            referenceKey: `withdrawal-refund:${withdrawal.id}`,
          },
        })
      }

      await tx.auditLog.create({
        data: {
          actorId: request.auth!.userId,
          action: `WITHDRAWAL_${body.status}`,
          entityType: 'WithdrawalRequest',
          entityId: id,
          metadata: { rejectionReason: body.rejectionReason ?? null },
        },
      })
      return { id, status: body.status }
    })
  })

  app.post('/api/admin/wallets/:userId/adjustments', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const { userId } = z.object({ userId: z.string().uuid() }).parse(request.params)
    const body = z.object({
      amountRial: z.string().regex(/^-?\d{1,15}$/).transform((value) => BigInt(value)),
      description: z.string().trim().min(3).max(500),
      referenceKey: z.string().trim().min(3).max(120),
    }).strict().parse(request.body)
    if (body.amountRial === 0n || body.amountRial > BigInt(Number.MAX_SAFE_INTEGER) || body.amountRial < -BigInt(Number.MAX_SAFE_INTEGER)) {
      throw badRequest('مبلغ اصلاح موجودی معتبر نیست.')
    }
    const user = await app.prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
    if (!user) throw notFound('کاربر پیدا نشد.')

    const transaction = await app.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { userId },
        create: { userId, balanceRial: 0n },
        update: {},
        select: { id: true },
      })
      if (body.amountRial < 0n) {
        const debit = await tx.wallet.updateMany({
          where: { id: wallet.id, balanceRial: { gte: -body.amountRial } },
          data: { balanceRial: { increment: body.amountRial } },
        })
        if (debit.count !== 1) throw badRequest('موجودی برای این اصلاح منفی کافی نیست.')
      } else {
        await tx.wallet.update({ where: { id: wallet.id }, data: { balanceRial: { increment: body.amountRial } } })
      }
      const current = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id }, select: { balanceRial: true } })
      const entry = await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          amountRial: body.amountRial,
          balanceAfterRial: current.balanceRial,
          type: 'ADJUSTMENT',
          description: body.description,
          referenceKey: `admin-adjustment:${randomUUID()}:${body.referenceKey}`,
        },
      })
      await tx.auditLog.create({
        data: {
          actorId: request.auth!.userId,
          action: 'WALLET_ADJUSTMENT',
          entityType: 'Wallet',
          entityId: wallet.id,
          metadata: { amountRial: body.amountRial.toString(), referenceKey: body.referenceKey },
        },
      })
      return entry
    })
    return reply.code(201).send({ ...transaction, amountRial: transaction.amountRial.toString(), balanceAfterRial: transaction.balanceAfterRial.toString() })
  })
}
