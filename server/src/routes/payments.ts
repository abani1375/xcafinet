import { PaymentPurpose, PaymentStatus, UserRole } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { badRequest, forbidden, notFound, unauthorized } from '../errors.js'
import type { ZarinpalGateway } from '../providers/zarinpal.js'

const paymentRequestSchema = z.discriminatedUnion('purpose', [
  z.object({
    purpose: z.literal(PaymentPurpose.ORDER),
    orderId: z.string().uuid(),
    idempotencyKey: z.string().trim().min(16).max(128),
  }).strict(),
  z.object({
    purpose: z.literal(PaymentPurpose.WALLET_TOP_UP),
    amountRial: z.string().regex(/^\d{1,15}$/).transform((value) => BigInt(value)),
    idempotencyKey: z.string().trim().min(16).max(128),
  }).strict(),
])

function isPrismaUniqueError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

export function registerPaymentRoutes(app: FastifyInstance, config: AppConfig, zarinpal: ZarinpalGateway) {
  app.get('/api/admin/integration-status', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => ({
    payment: { provider: 'zarinpal', configured: Boolean(config.zarinpalMerchantId) },
    sms: { driver: config.smsDriver, configured: config.smsDriver === 'melipayamak' },
    email: { driver: config.emailDriver, configured: config.emailDriver === 'resend' },
  }))

  app.post('/api/payments', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const body = paymentRequestSchema.parse(request.body)
    let order: { id: string; orderNumber: string; totalRial: bigint; customerId: string; status: string; paymentStatus: PaymentStatus } | null = null
    let amountRial: bigint

    if (body.purpose === PaymentPurpose.ORDER) {
      order = await app.prisma.order.findUnique({
        where: { id: body.orderId },
        select: { id: true, orderNumber: true, totalRial: true, customerId: true, status: true, paymentStatus: true },
      })
      if (!order || order.customerId !== request.auth.userId) throw notFound('سفارش پیدا نشد.')
      if (order.status !== 'AWAITING_PAYMENT' || order.paymentStatus !== PaymentStatus.PENDING) {
        throw badRequest('این سفارش در انتظار پرداخت نیست.')
      }
      amountRial = order.totalRial
    } else {
      amountRial = body.amountRial
      if (amountRial < 10_000n || amountRial > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw badRequest('مبلغ شارژ کیف پول باید حداقل ۱۰٬۰۰۰ ریال و در محدودهٔ مجاز باشد.')
      }
    }

    const existing = await app.prisma.payment.findUnique({ where: { idempotencyKey: body.idempotencyKey } })
    if (existing) {
      if (existing.userId !== request.auth.userId
        || existing.purpose !== body.purpose
        || existing.orderId !== (body.purpose === PaymentPurpose.ORDER ? body.orderId : null)
        || existing.amountRial !== amountRial) {
        throw badRequest('کلید تکرارنشدنی قبلاً برای پرداخت دیگری استفاده شده است.', 'IDEMPOTENCY_KEY_REUSED')
      }
      if (existing.status === PaymentStatus.SUCCEEDED) {
        return { id: existing.id, status: existing.status, amountRial: existing.amountRial.toString(), refId: existing.refId }
      }
      if (existing.status === PaymentStatus.PENDING && existing.authority) {
        return {
          id: existing.id,
          status: existing.status,
          amountRial: existing.amountRial.toString(),
          authority: existing.authority,
          startUrl: `${config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(existing.authority)}`,
        }
      }
      throw badRequest('این درخواست پرداخت قبلاً ناموفق بوده است؛ برای تلاش دوباره کلید جدید بفرستید.')
    }

    const existingOrderPayment = body.purpose === PaymentPurpose.ORDER
      ? await app.prisma.payment.findFirst({
        where: { orderId: body.orderId, status: PaymentStatus.PENDING, activeOrderPaymentKey: body.orderId },
      })
      : null
    if (existingOrderPayment) {
      if (!existingOrderPayment.authority) throw badRequest('درخواست پرداخت سفارش در حال آماده‌سازی است؛ کمی بعد دوباره تلاش کنید.')
      return {
        id: existingOrderPayment.id,
        status: existingOrderPayment.status,
        amountRial: existingOrderPayment.amountRial.toString(),
        authority: existingOrderPayment.authority,
        startUrl: `${config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(existingOrderPayment.authority)}`,
      }
    }

    let payment
    try {
      payment = await app.prisma.payment.create({
        data: {
          userId: request.auth.userId,
          purpose: body.purpose,
          orderId: body.purpose === PaymentPurpose.ORDER ? body.orderId : null,
          activeOrderPaymentKey: body.purpose === PaymentPurpose.ORDER ? body.orderId : null,
          amountRial,
          idempotencyKey: body.idempotencyKey,
        },
      })
    } catch (error) {
      if (!isPrismaUniqueError(error)) throw error
      const sameKey = await app.prisma.payment.findUnique({ where: { idempotencyKey: body.idempotencyKey } })
      if (sameKey) {
        if (sameKey.userId !== request.auth.userId
          || sameKey.purpose !== body.purpose
          || sameKey.orderId !== (body.purpose === PaymentPurpose.ORDER ? body.orderId : null)
          || sameKey.amountRial !== amountRial) {
          throw badRequest('کلید تکرارنشدنی قبلاً برای پرداخت دیگری استفاده شده است.', 'IDEMPOTENCY_KEY_REUSED')
        }
        if (sameKey.status === PaymentStatus.SUCCEEDED) {
          return { id: sameKey.id, status: sameKey.status, amountRial: sameKey.amountRial.toString(), refId: sameKey.refId }
        }
        if (sameKey.status === PaymentStatus.PENDING && sameKey.authority) {
          return {
            id: sameKey.id,
            status: sameKey.status,
            amountRial: sameKey.amountRial.toString(),
            authority: sameKey.authority,
            startUrl: `${config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(sameKey.authority)}`,
          }
        }
        throw badRequest('درخواست پرداخت در حال آماده‌سازی است؛ کمی بعد دوباره تلاش کنید.')
      }
      if (body.purpose !== PaymentPurpose.ORDER) throw error
      const activePayment = await app.prisma.payment.findFirst({
        where: { orderId: body.orderId, status: PaymentStatus.PENDING, activeOrderPaymentKey: body.orderId },
      })
      if (activePayment?.authority) {
        return {
          id: activePayment.id,
          status: activePayment.status,
          amountRial: activePayment.amountRial.toString(),
          authority: activePayment.authority,
          startUrl: `${config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(activePayment.authority)}`,
        }
      }
      throw badRequest('درخواست پرداخت سفارش در حال آماده‌سازی است؛ کمی بعد دوباره تلاش کنید.')
    }

    let checkout: Awaited<ReturnType<ZarinpalGateway['createPayment']>>
    try {
      checkout = await zarinpal.createPayment({
        amountRial,
        description: body.purpose === PaymentPurpose.ORDER
        ? `پرداخت سفارش ${order!.orderNumber}`
          : 'شارژ کیف پول کافی‌نت ایکس',
        callbackUrl: `${config.apiPublicUrl.replace(/\/+$/, '')}/api/payments/zarinpal/callback`,
        mobile: (await app.prisma.user.findUnique({
        where: { id: request.auth.userId },
        select: { phone: true },
        }))?.phone ?? undefined,
      })
    } catch (error) {
      await app.prisma.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED, activeOrderPaymentKey: null },
      })
      throw error
    }

    await app.prisma.payment.update({
      where: { id: payment.id },
      data: { authority: checkout.authority },
    })
    return reply.code(201).send({
      id: payment.id,
      status: PaymentStatus.PENDING,
      amountRial: amountRial.toString(),
      authority: checkout.authority,
      startUrl: checkout.startUrl,
    })
  })

  app.get('/api/payments/zarinpal/callback', async (request, reply) => {
    const query = z.object({
      Authority: z.string().min(1).max(128),
      Status: z.string().min(1).max(32),
    }).parse(request.query)
    const browserReturn = (status: string, paymentId: string, refId?: string | null) => {
      const result = { status, paymentId, ...(refId ? { refId } : {}) }
      if (!request.headers.accept?.includes('text/html')) return reply.send(result)
      const returnUrl = new URL('/', config.publicAppUrl)
      returnUrl.searchParams.set('paymentStatus', status)
      returnUrl.searchParams.set('paymentId', paymentId)
      return reply.redirect(returnUrl.toString())
    }
    const payment = await app.prisma.payment.findUnique({ where: { authority: query.Authority } })
    if (!payment) throw notFound('پرداخت پیدا نشد.')
    if (payment.status === PaymentStatus.SUCCEEDED) {
      return browserReturn('succeeded', payment.id, payment.refId)
    }
    if (payment.status !== PaymentStatus.PENDING) return browserReturn('failed', payment.id)
    if (query.Status.toUpperCase() !== 'OK') {
      await app.prisma.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED, activeOrderPaymentKey: null },
      })
      return browserReturn('cancelled', payment.id)
    }

    const verification = await zarinpal.verifyPayment(payment.amountRial, payment.authority!)
    if (verification.code !== 100 && verification.code !== 101) {
      await app.prisma.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED, activeOrderPaymentKey: null },
      })
      return browserReturn('failed', payment.id)
    }

    const result = await app.prisma.$transaction(async (tx) => {
      const updated = await tx.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: {
          status: PaymentStatus.SUCCEEDED,
          refId: verification.refId,
          activeOrderPaymentKey: null,
        },
      })
      if (updated.count !== 1) {
        const latest = await tx.payment.findUnique({ where: { id: payment.id }, select: { status: true, refId: true } })
        if (latest?.status === PaymentStatus.SUCCEEDED) return latest
        throw badRequest('این پرداخت هم‌زمان تغییر کرده است.')
      }

      if (payment.purpose === PaymentPurpose.WALLET_TOP_UP) {
        const wallet = await tx.wallet.upsert({
          where: { userId: payment.userId },
          create: { userId: payment.userId, balanceRial: payment.amountRial },
          update: { balanceRial: { increment: payment.amountRial } },
          select: { id: true, balanceRial: true },
        })
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            paymentId: payment.id,
            amountRial: payment.amountRial,
            balanceAfterRial: wallet.balanceRial,
            type: 'DEPOSIT',
            description: 'شارژ کیف پول از طریق زرین‌پال',
            referenceKey: `payment-topup:${payment.id}`,
          },
        })
      } else if (payment.orderId) {
        const orderUpdate = await tx.order.updateMany({
          where: {
            id: payment.orderId,
            customerId: payment.userId,
            status: 'AWAITING_PAYMENT',
            paymentStatus: PaymentStatus.PENDING,
          },
          data: {
            status: 'SUBMITTED',
            paymentStatus: PaymentStatus.SUCCEEDED,
            paymentMethod: 'CARD',
          },
        })
        if (orderUpdate.count !== 1) throw badRequest('سفارش برای ثبت پرداخت تغییر کرده است.')
      }

      return { status: PaymentStatus.SUCCEEDED, refId: verification.refId }
    })
    return browserReturn('succeeded', payment.id, result.refId)
  })

  app.get('/api/payments/:id', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const payment = await app.prisma.payment.findUnique({ where: { id } })
    if (!payment) throw notFound('پرداخت پیدا نشد.')
    if (request.auth.role !== UserRole.ADMIN && payment.userId !== request.auth.userId) throw forbidden()
    return {
      id: payment.id,
      purpose: payment.purpose,
      amountRial: payment.amountRial.toString(),
      status: payment.status,
      refId: payment.refId,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    }
  })
}
