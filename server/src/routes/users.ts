import { OrderStatus, UserGender, UserRole } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { AppError, badRequest, forbidden, notFound, unauthorized } from '../errors.js'
import { normalizeEmail, normalizeIranianPhone } from '../auth.js'
import { ensureStaffChatRooms } from '../chat-rooms.js'

const profileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(254).nullable().optional(),
  nationalCode: z.string().trim().regex(/^\d{10}$/).nullable().optional(),
  birthDate: z.iso.date().nullable().optional(),
  gender: z.nativeEnum(UserGender).nullable().optional(),
  address: z.string().trim().max(1000).nullable().optional(),
  postalCode: z.string().trim().regex(/^\d{10}$/).nullable().optional(),
}).strict()

function isUniqueConflict(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

export function registerUserRoutes(app: FastifyInstance) {
  app.get('/api/me', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const user = await app.prisma.user.findUnique({
      where: { id: request.auth.userId },
      select: {
        id: true,
        role: true,
        fullName: true,
        phone: true,
        email: true,
        nationalCode: true,
        birthDate: true,
        gender: true,
        address: true,
        postalCode: true,
        createdAt: true,
      },
    })
    if (!user) throw unauthorized()
    return user
  })

  app.patch('/api/me', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const body = profileSchema.parse(request.body)
    if (!Object.keys(body).length) throw badRequest('حداقل یک مقدار برای ویرایش لازم است.')
    const { birthDate, ...fields } = body
    const currentUser = body.email !== undefined
      ? await app.prisma.user.findUnique({ where: { id: request.auth.userId }, select: { email: true } })
      : null
    if (body.email !== undefined && !currentUser) throw unauthorized()
    const normalizedEmail = body.email ? normalizeEmail(body.email) : body.email
    const emailChanged = body.email !== undefined && normalizedEmail !== currentUser?.email
    try {
      return await app.prisma.user.update({
        where: { id: request.auth.userId },
        data: {
          ...fields,
          ...(body.email !== undefined ? {
            email: normalizedEmail,
            ...(emailChanged ? { emailVerifiedAt: null } : {}),
          } : {}),
          ...(birthDate !== undefined ? { birthDate: birthDate ? new Date(`${birthDate}T00:00:00.000Z`) : null } : {}),
        },
        select: {
          id: true,
          role: true,
          fullName: true,
          phone: true,
          email: true,
          nationalCode: true,
          birthDate: true,
          gender: true,
          address: true,
          postalCode: true,
          updatedAt: true,
        },
      })
    } catch (error) {
      if (isUniqueConflict(error)) throw new AppError(409, 'PROFILE_VALUE_IN_USE', 'ایمیل یا کد ملی واردشده قبلاً ثبت شده است.')
      throw error
    }
  })

  app.get('/api/operators', { preHandler: app.authenticate }, async () => {
    const [operators, ratings] = await app.prisma.$transaction([
      app.prisma.user.findMany({
        where: { role: UserRole.OPERATOR, isActive: true },
        select: {
          id: true,
          fullName: true,
          lastSeenAt: true,
          _count: { select: { assignedOrders: true } },
        },
        orderBy: { fullName: 'asc' },
      }),
      app.prisma.operatorRating.groupBy({
        by: ['operatorId'],
        _avg: { stars: true },
        _count: { id: true },
      }),
    ])
    const ratingByOperator = new Map(ratings.map((rating) => [
      rating.operatorId,
      { average: rating._avg.stars, count: rating._count.id },
    ]))
    return operators.map((operator) => ({
      id: operator.id,
      fullName: operator.fullName,
      lastSeenAt: operator.lastSeenAt,
      assignedOrderCount: operator._count.assignedOrders,
      rating: ratingByOperator.get(operator.id) ?? { average: null, count: 0 },
    }))
  })

  app.post('/api/ratings', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    if (request.auth.role !== UserRole.CUSTOMER) throw forbidden()
    const body = z.object({
      orderId: z.string().uuid(),
      stars: z.number().int().min(1).max(5),
      reasons: z.array(z.string().trim().min(1).max(80)).max(5).default([]),
      comment: z.string().trim().max(1500).default(''),
    }).strict().parse(request.body)
    const order = await app.prisma.order.findFirst({
      where: {
        id: body.orderId,
        customerId: request.auth.userId,
        status: OrderStatus.COMPLETED,
        operatorId: { not: null },
      },
      select: { id: true, operatorId: true },
    })
    if (!order?.operatorId) throw badRequest('فقط سفارش تکمیل‌شده‌ای که اپراتور داشته باشد قابل امتیازدهی است.')
    try {
      const rating = await app.prisma.operatorRating.create({
        data: {
          orderId: order.id,
          customerId: request.auth.userId,
          operatorId: order.operatorId,
          stars: body.stars,
          reasons: body.reasons,
          comment: body.comment,
        },
      })
      return reply.code(201).send(rating)
    } catch (error) {
      if (isUniqueConflict(error)) throw new AppError(409, 'ORDER_ALREADY_RATED', 'برای این سفارش قبلاً امتیاز ثبت شده است.')
      throw error
    }
  })

  app.get('/api/operators/:id/ratings', { preHandler: app.authenticate }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const query = z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }).parse(request.query)
    const [items, total, aggregate] = await Promise.all([
      app.prisma.operatorRating.findMany({
        where: { operatorId: id },
        select: {
          stars: true,
          reasons: true,
          comment: true,
          createdAt: true,
          customer: { select: { fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      app.prisma.operatorRating.count({ where: { operatorId: id } }),
      app.prisma.operatorRating.aggregate({ where: { operatorId: id }, _avg: { stars: true } }),
    ])
    return { items, total, average: aggregate._avg.stars, page: query.page, pageSize: query.pageSize }
  })

  app.get('/api/operator/service-blocks', {
    preHandler: [app.authenticate, app.authorize([UserRole.OPERATOR])],
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const blocks = await app.prisma.operatorServiceBlock.findMany({
      where: { operatorId: request.auth.userId },
      select: { serviceId: true },
    })
    return { serviceIds: blocks.map((block) => block.serviceId) }
  })

  app.get('/api/admin/operators/:id/service-blocks', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const operator = await app.prisma.user.findFirst({
      where: { id, role: UserRole.OPERATOR },
      select: { id: true },
    })
    if (!operator) throw notFound('اپراتور پیدا نشد.')
    const blocks = await app.prisma.operatorServiceBlock.findMany({
      where: { operatorId: id },
      select: { serviceId: true },
    })
    return { serviceIds: blocks.map((block) => block.serviceId) }
  })

  app.put('/api/admin/operators/:id/service-blocks', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { serviceIds } = z.object({
      serviceIds: z.array(z.string().uuid()).max(500),
    }).strict().parse(request.body)
    const operator = await app.prisma.user.findFirst({
      where: { id, role: UserRole.OPERATOR, isActive: true },
      select: { id: true },
    })
    if (!operator) throw notFound('اپراتور فعال پیدا نشد.')
    const uniqueIds = [...new Set(serviceIds)]
    if (uniqueIds.length !== serviceIds.length) throw badRequest('شناسهٔ یک خدمت بیش از یک بار ارسال شده است.')
    const services = await app.prisma.service.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
      select: { id: true },
    })
    if (services.length !== uniqueIds.length) throw badRequest('یک یا چند خدمت فعال پیدا نشد.')
    await app.prisma.$transaction([
      app.prisma.operatorServiceBlock.deleteMany({ where: { operatorId: id } }),
      ...(uniqueIds.length
        ? [app.prisma.operatorServiceBlock.createMany({ data: uniqueIds.map((serviceId) => ({ operatorId: id, serviceId })) })]
        : []),
    ])
    return { serviceIds: uniqueIds }
  })

  app.put('/api/operator/service-blocks', {
    preHandler: [app.authenticate, app.authorize([UserRole.OPERATOR])],
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { serviceIds } = z.object({
      serviceIds: z.array(z.string().uuid()).max(500),
    }).strict().parse(request.body)
    const uniqueIds = [...new Set(serviceIds)]
    if (uniqueIds.length !== serviceIds.length) throw badRequest('شناسهٔ یک خدمت بیش از یک بار ارسال شده است.')
    const services = await app.prisma.service.findMany({
      where: { id: { in: uniqueIds }, isActive: true },
      select: { id: true },
    })
    if (services.length !== uniqueIds.length) throw badRequest('یک یا چند خدمت فعال پیدا نشد.')
    await app.prisma.$transaction([
      app.prisma.operatorServiceBlock.deleteMany({ where: { operatorId: request.auth.userId } }),
      ...(uniqueIds.length
        ? [app.prisma.operatorServiceBlock.createMany({ data: uniqueIds.map((serviceId) => ({ operatorId: request.auth!.userId, serviceId })) })]
        : []),
    ])
    return { serviceIds: uniqueIds }
  })

  app.get('/api/operator/dashboard', {
    preHandler: [app.authenticate, app.authorize([UserRole.OPERATOR])],
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const [orders, rating] = await Promise.all([
      app.prisma.order.groupBy({
        by: ['status'],
        where: { operatorId: request.auth.userId },
        _count: { id: true },
      }),
      app.prisma.operatorRating.aggregate({
        where: { operatorId: request.auth.userId },
        _avg: { stars: true },
        _count: { id: true },
      }),
    ])
    return {
      orders: Object.fromEntries(orders.map((group) => [group.status, group._count.id])),
      rating: { average: rating._avg.stars, count: rating._count.id },
    }
  })

  app.get('/api/admin/users', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const query = z.object({
      role: z.nativeEnum(UserRole).optional(),
      active: z.enum(['true', 'false']).transform((value) => value === 'true').optional(),
      search: z.string().trim().max(120).optional(),
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
    }).parse(request.query)
    const where = {
      ...(query.role ? { role: query.role } : {}),
      ...(query.active !== undefined ? { isActive: query.active } : {}),
      ...(query.search ? {
        OR: [
          { fullName: { contains: query.search, mode: 'insensitive' as const } },
          { phone: { contains: query.search } },
          { email: { contains: query.search, mode: 'insensitive' as const } },
        ],
      } : {}),
    }
    const [items, total] = await app.prisma.$transaction([
      app.prisma.user.findMany({
        where,
        select: {
          id: true,
          role: true,
          fullName: true,
          phone: true,
          email: true,
          isActive: true,
          createdAt: true,
          lastSeenAt: true,
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      app.prisma.user.count({ where }),
    ])
    return { items, total, page: query.page, pageSize: query.pageSize }
  })

  app.post('/api/admin/operators', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    const body = z.object({
      phone: z.string().trim().min(8).max(24),
      fullName: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(254).transform(normalizeEmail).optional(),
    }).strict().parse(request.body)
    const phone = normalizeIranianPhone(body.phone)
    if (!phone) throw badRequest('شمارهٔ همراه معتبر نیست.')
    try {
      const operator = await app.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: { phone, fullName: body.fullName, role: UserRole.OPERATOR, ...(body.email ? { email: body.email } : {}) },
          select: { id: true, phone: true, email: true, fullName: true, role: true, isActive: true, createdAt: true },
        })
        await ensureStaffChatRooms(tx)
        return created
      })
      return reply.code(201).send(operator)
    } catch (error) {
      if (isUniqueConflict(error)) throw new AppError(409, 'CONTACT_IN_USE', 'این شمارهٔ همراه یا ایمیل قبلاً ثبت شده است.')
      throw error
    }
  })

  app.patch('/api/admin/users/:id', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const body = z.object({
      role: z.nativeEnum(UserRole).optional(),
      isActive: z.boolean().optional(),
    }).strict().parse(request.body)
    if (!Object.keys(body).length) throw badRequest('حداقل یک مقدار برای ویرایش لازم است.')
    if (id === request.auth.userId && (body.role !== undefined || body.isActive === false)) {
      throw forbidden('نمی‌توانید نقش یا وضعیت حساب خود را تغییر دهید.')
    }
    try {
      return await app.prisma.$transaction(async (tx) => {
        const target = await tx.user.findUnique({ where: { id }, select: { id: true, role: true, isActive: true } })
        if (!target) throw notFound('کاربر پیدا نشد.')
        if (target.role === UserRole.ADMIN
          && target.isActive
          && (body.role !== undefined && body.role !== UserRole.ADMIN || body.isActive === false)) {
          const activeAdmins = await tx.user.count({ where: { role: UserRole.ADMIN, isActive: true } })
          if (activeAdmins <= 1) throw badRequest('حداقل یک مدیر فعال باید در سامانه باقی بماند.')
        }
        const updated = await tx.user.update({
          where: { id },
          data: body,
          select: { id: true, role: true, fullName: true, phone: true, isActive: true, updatedAt: true },
        })
        if (updated.isActive && (updated.role === UserRole.ADMIN || updated.role === UserRole.OPERATOR)) {
          await ensureStaffChatRooms(tx)
        }
        return updated
      }, { isolationLevel: 'Serializable' })
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034') {
        throw new AppError(409, 'ADMIN_STATE_CHANGED', 'وضعیت مدیران هم‌زمان تغییر کرد؛ دوباره تلاش کنید.')
      }
      throw error
    }
  })

  app.get('/api/admin/dashboard', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => {
    const [users, orders, pendingWithdrawals, wallets] = await Promise.all([
      app.prisma.user.groupBy({ by: ['role'], _count: { id: true } }),
      app.prisma.order.groupBy({ by: ['status'], _count: { id: true } }),
      app.prisma.withdrawalRequest.count({ where: { status: 'PENDING' } }),
      app.prisma.wallet.aggregate({ _sum: { balanceRial: true } }),
    ])
    return {
      users: Object.fromEntries(users.map((group) => [group.role, group._count.id])),
      orders: Object.fromEntries(orders.map((group) => [group.status, group._count.id])),
      pendingWithdrawals,
      totalWalletBalanceRial: (wallets._sum.balanceRial ?? 0n).toString(),
    }
  })
}
