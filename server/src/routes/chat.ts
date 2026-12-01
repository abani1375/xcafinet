import { OrderStatus, OrderType, PaymentMethod, PaymentStatus, UserRole } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { badRequest, forbidden, notFound, unauthorized } from '../errors.js'
import { generateOrderNumber } from './orders.js'

const messageSchema = z.object({
  body: z.string().trim().max(4000).default(''),
  fileIds: z.array(z.string().uuid()).default([]),
  replyToId: z.string().uuid().optional(),
}).strict()

const chatPollingRateLimit = { max: 600, timeWindow: '1 minute' }
const customerExitGracePeriodMs = 5 * 60 * 1000

export function registerChatRoutes(app: FastifyInstance) {
  const customerExitCloseTimer = setInterval(() => {
    void app.prisma.conversation.updateMany({
      where: {
        type: 'CUSTOMER_SUPPORT',
        status: 'OPEN',
        customerExitAt: { lte: new Date(Date.now() - customerExitGracePeriodMs) },
      },
      data: { status: 'CLOSED', customerExitAt: null },
    }).then(({ count }) => {
      if (count > 0) app.log.info({ count }, 'Automatically closed customer-exited conversations.')
    }).catch((error: unknown) => {
      app.log.error({ err: error }, 'Could not automatically close customer-exited conversations.')
    })
  }, 10_000)
  customerExitCloseTimer.unref()
  app.addHook('onClose', async () => clearInterval(customerExitCloseTimer))

  app.get('/api/chat/conversations', {
    preHandler: app.authenticate,
    config: { rateLimit: chatPollingRateLimit },
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const requesterRole = request.auth.role
    const where = requesterRole === UserRole.ADMIN
      ? {}
      : { participants: { some: { userId: request.auth.userId } } }
    const conversations = await app.prisma.conversation.findMany({
      where,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            customerId: true,
            operatorId: true,
            type: true,
            status: true,
            paymentStatus: true,
            paymentMethod: true,
            totalRial: true,
            createdAt: true,
            items: { select: { id: true, serviceName: true, quantity: true, unitPriceRial: true } },
            childOrders: {
              where: { type: OrderType.ADDITIONAL },
              orderBy: { createdAt: 'desc' },
              select: {
                id: true,
                orderNumber: true,
                type: true,
                status: true,
                paymentStatus: true,
                paymentMethod: true,
                totalRial: true,
                createdAt: true,
                items: { select: { id: true, serviceName: true, quantity: true, unitPriceRial: true } },
              },
            },
          },
        },
        participants: {
          include: {
            user: {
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
              },
            },
          },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: { id: true, body: true, createdAt: true, sender: { select: { id: true, fullName: true, role: true } } },
        },
      },
      orderBy: { updatedAt: 'desc' },
    })
    return conversations.map((conversation) => ({
      ...conversation,
      participants: conversation.participants.map((participant) => ({
        ...participant,
        user: requesterRole !== UserRole.CUSTOMER && participant.user.role === UserRole.CUSTOMER
          ? participant.user
          : {
            id: participant.user.id,
            role: participant.user.role,
            fullName: participant.user.fullName,
          },
      })),
      order: conversation.order ? {
        ...conversation.order,
        totalRial: conversation.order.totalRial.toString(),
        items: conversation.order.items.map((item) => ({ ...item, unitPriceRial: item.unitPriceRial.toString() })),
        childOrders: conversation.order.childOrders.map((order) => ({
          ...order,
          totalRial: order.totalRial.toString(),
          items: order.items.map((item) => ({ ...item, unitPriceRial: item.unitPriceRial.toString() })),
        })),
      } : null,
    }))
  })

  app.post('/api/chat/conversations', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    if (request.auth.role !== UserRole.CUSTOMER) throw forbidden('فقط کاربران می‌توانند گفت‌وگوی پشتیبانی ایجاد کنند.')
    const body = z.object({ orderId: z.string().uuid().optional() }).strict().parse(request.body ?? {})

    if (body.orderId) {
      const order = await app.prisma.order.findFirst({
        where: { id: body.orderId, customerId: request.auth.userId },
        select: { id: true, operatorId: true },
      })
      if (!order) throw notFound('سفارش پیدا نشد.')
      const conversation = await app.prisma.conversation.upsert({
        where: { orderId: order.id },
        create: {
          orderId: order.id,
          participants: {
            create: [
              { userId: request.auth.userId },
              ...(order.operatorId ? [{ userId: order.operatorId }] : []),
            ],
          },
        },
        update: {},
        select: { id: true, orderId: true, type: true, status: true, createdAt: true },
      })
      return reply.code(200).send(conversation)
    }

    const conversation = await app.prisma.conversation.create({
      data: {
        participants: { create: { userId: request.auth.userId } },
      },
      select: { id: true, orderId: true, type: true, status: true, createdAt: true },
    })
    return reply.code(201).send(conversation)
  })

  app.post('/api/admin/chat/conversations', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const body = z.object({
      type: z.enum(['COLLEAGUE', 'ADMIN_PRIVATE']),
      participantIds: z.array(z.string().uuid()).min(1).max(10),
    }).strict().parse(request.body)
    const participantIds = [...new Set([request.auth.userId, ...body.participantIds])]
    const participants = await app.prisma.user.findMany({
      where: { id: { in: participantIds }, isActive: true },
      select: { id: true, role: true },
    })
    if (participants.length !== participantIds.length) throw badRequest('یک یا چند کاربر فعال پیدا نشد.')
    if (body.type === 'COLLEAGUE' && participants.some((person) => person.role === UserRole.CUSTOMER)) {
      throw badRequest('گفت‌وگوی همکاران فقط برای مدیران و اپراتورهاست.')
    }
    const conversation = await app.prisma.conversation.create({
      data: {
        type: body.type,
        participants: { create: participantIds.map((userId) => ({ userId })) },
      },
      select: { id: true, type: true, status: true, createdAt: true },
    })
    return reply.code(201).send(conversation)
  })

  app.post('/api/chat/conversations/:id/join', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    if (request.auth.role === UserRole.CUSTOMER) throw forbidden()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const conversation = await app.prisma.conversation.findUnique({
      where: { id },
      include: { order: { select: { operatorId: true } } },
    })
    if (!conversation) throw notFound('گفت‌وگو پیدا نشد.')
    if (request.auth.role === UserRole.OPERATOR) {
      if (conversation.type !== 'CUSTOMER_SUPPORT') throw forbidden()
      const orderOperatorId = conversation.order?.operatorId
      if (orderOperatorId && orderOperatorId !== request.auth.userId) {
        throw forbidden('این گفت‌وگو به اپراتور دیگری اختصاص دارد.')
      }
      const claimed = await app.prisma.conversation.updateMany({
        where: { id, OR: [{ operatorId: null }, { operatorId: request.auth.userId }] },
        data: { operatorId: request.auth.userId },
      })
      if (claimed.count !== 1) throw forbidden('این گفت‌وگو به اپراتور دیگری اختصاص دارد.')
    }
    await app.prisma.conversationParticipant.upsert({
      where: { conversationId_userId: { conversationId: id, userId: request.auth.userId } },
      create: { conversationId: id, userId: request.auth.userId },
      update: {},
    })
    return { id, joined: true }
  })

  app.post('/api/chat/conversations/:id/additional-orders', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    if (request.auth.role !== UserRole.OPERATOR) throw forbidden('فقط اپراتور گفتگو می‌تواند خدمت اضافه کند.')
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { serviceId } = z.object({ serviceId: z.string().uuid() }).strict().parse(request.body)
    const conversation = await app.prisma.conversation.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        status: true,
        operatorId: true,
        order: { select: { id: true, customerId: true, operatorId: true, status: true, paymentStatus: true } },
      },
    })
    if (!conversation) throw notFound('گفت‌وگو پیدا نشد.')
    if (conversation.type !== 'CUSTOMER_SUPPORT'
      || conversation.status === 'CLOSED'
      || conversation.operatorId !== request.auth.userId
      || (conversation.order?.operatorId && conversation.order.operatorId !== request.auth.userId)) {
      throw forbidden('افزودن خدمت فقط برای اپراتور مسئول گفتگوی فعال مجاز است.')
    }
    if (!conversation.order) throw badRequest('این گفتگو سفارش قابل‌افزودن ندارد.')
    const serviceEligibleOrderStatuses: OrderStatus[] = [
      OrderStatus.SUBMITTED,
      OrderStatus.UNDER_REVIEW,
      OrderStatus.PROCESSING,
      OrderStatus.READY_FOR_DELIVERY,
    ]
    if (conversation.order.paymentStatus !== PaymentStatus.SUCCEEDED
      || !serviceEligibleOrderStatuses.includes(conversation.order.status)) {
      throw badRequest('افزودن خدمت فقط برای سفارش پرداخت‌شده و در حال انجام ممکن است.')
    }

    const service = await app.prisma.service.findFirst({
      where: {
        id: serviceId,
        isActive: true,
        category: { isActive: true },
        blockedBy: { none: { operatorId: request.auth.userId } },
      },
      include: { category: { select: { name: true } } },
    })
    if (!service) throw badRequest('این خدمت در دسترس اپراتور نیست.')
    if (service.priceRial <= 0n || service.priceRial > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw badRequest('مبلغ خدمت خارج از محدودهٔ مجاز است.', 'ORDER_AMOUNT_INVALID')
    }

    const order = await app.prisma.order.create({
      data: {
        orderNumber: generateOrderNumber(),
        customerId: conversation.order.customerId,
        operatorId: request.auth.userId,
        parentOrderId: conversation.order.id,
        type: OrderType.ADDITIONAL,
        status: OrderStatus.AWAITING_PAYMENT,
        paymentStatus: PaymentStatus.PENDING,
        paymentMethod: PaymentMethod.CARD,
        totalRial: service.priceRial,
        items: {
          create: [{
            serviceId: service.id,
            categoryName: service.category.name,
            serviceName: service.name,
            description: service.description,
            unitPriceRial: service.priceRial,
            quantity: 1,
          }],
        },
      },
      select: {
        id: true,
        orderNumber: true,
        type: true,
        status: true,
        paymentStatus: true,
        paymentMethod: true,
        totalRial: true,
        createdAt: true,
      },
    })
    return reply.code(201).send({ ...order, totalRial: order.totalRial.toString() })
  })

  app.get('/api/operator/chat/queue', {
    preHandler: [app.authenticate, app.authorize([UserRole.OPERATOR])],
    config: { rateLimit: chatPollingRateLimit },
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    return app.prisma.conversation.findMany({
      where: {
        type: 'CUSTOMER_SUPPORT',
        status: 'OPEN',
        operatorId: null,
        OR: [
          { orderId: null },
          { order: { is: { operatorId: null } } },
          { order: { is: { operatorId: request.auth.userId } } },
        ],
      },
      include: {
        participants: { include: { user: { select: { id: true, role: true, fullName: true } } } },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: { id: true, body: true, createdAt: true },
        },
      },
      orderBy: { updatedAt: 'asc' },
      take: 100,
    })
  })

  app.get('/api/chat/conversations/:id/messages', {
    preHandler: app.authenticate,
    config: { rateLimit: chatPollingRateLimit },
  }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const query = z.object({
      before: z.iso.datetime().optional(),
      pageSize: z.coerce.number().int().min(1).max(100).default(50),
    }).parse(request.query)
    await assertConversationAccess(app, id, request.auth.userId, request.auth.role)
    const messages = await app.prisma.message.findMany({
      where: {
        conversationId: id,
        ...(query.before ? { createdAt: { lt: new Date(query.before) } } : {}),
      },
      include: {
        sender: { select: { id: true, role: true, fullName: true } },
        attachments: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
        replyTo: { select: { id: true, body: true, sender: { select: { id: true, fullName: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: query.pageSize,
    })
    await app.prisma.conversationParticipant.updateMany({
      where: { conversationId: id, userId: request.auth.userId },
      data: { lastReadAt: new Date() },
    })
    return messages.reverse()
  })

  app.post('/api/chat/conversations/:id/messages', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const body = messageSchema.parse(request.body)
    if (!body.body && body.fileIds.length === 0) throw badRequest('متن پیام یا فایل پیوست لازم است.')
    await assertConversationAccess(app, id, request.auth.userId, request.auth.role)

    const fileIds = [...new Set(body.fileIds)]
    if (fileIds.length !== body.fileIds.length) throw badRequest('یک فایل را بیش از یک بار انتخاب کرده‌اید.')
    if (fileIds.length) {
      const files = await app.prisma.fileAsset.findMany({
        where: { id: { in: fileIds }, ownerId: request.auth.userId, messageId: null, printOrderId: null },
        select: { id: true },
      })
      if (files.length !== fileIds.length) throw badRequest('فایلی پیدا نشد یا اجازهٔ استفاده از آن را ندارید.')
    }
    if (body.replyToId) {
      const replyTo = await app.prisma.message.findFirst({ where: { id: body.replyToId, conversationId: id }, select: { id: true } })
      if (!replyTo) throw badRequest('پیام موردنظر برای پاسخ پیدا نشد.')
    }

    const message = await app.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId: id,
          senderId: request.auth!.userId,
          body: body.body,
          replyToId: body.replyToId,
        },
        include: {
          sender: { select: { id: true, role: true, fullName: true } },
          attachments: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } },
          replyTo: { select: { id: true, body: true, sender: { select: { id: true, fullName: true } } } },
        },
      })
      if (fileIds.length) {
        const linked = await tx.fileAsset.updateMany({
          where: { id: { in: fileIds }, ownerId: request.auth!.userId, messageId: null, printOrderId: null },
          data: { messageId: created.id },
        })
        if (linked.count !== fileIds.length) throw badRequest('یکی از فایل‌ها هم‌زمان استفاده شده است.')
      }
      await tx.conversation.update({
        where: { id },
        data: {
          updatedAt: new Date(),
          ...(request.auth!.role === UserRole.CUSTOMER ? { customerExitAt: null } : {}),
        },
      })
      return created
    })
    return reply.code(201).send(message)
  })

  app.patch('/api/chat/conversations/:id/customer-presence', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    if (request.auth.role !== UserRole.CUSTOMER) throw forbidden()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { active } = z.object({ active: z.boolean() }).strict().parse(request.body)
    const conversation = await app.prisma.conversation.findUnique({
      where: { id },
      select: { id: true, type: true, status: true, order: { select: { customerId: true } } },
    })
    if (!conversation) throw notFound('گفت‌وگو پیدا نشد.')
    if (conversation.type !== 'CUSTOMER_SUPPORT'
      || (conversation.order && conversation.order.customerId !== request.auth.userId)) {
      throw forbidden()
    }
    await assertConversationAccess(app, id, request.auth.userId, request.auth.role)
    if (active && conversation.status === 'CLOSED') throw badRequest('این گفتگو بسته شده است.')

    return app.prisma.conversation.update({
      where: { id },
      data: {
        customerExitAt: active || conversation.status !== 'OPEN' ? null : new Date(),
      },
      select: { id: true, customerExitAt: true },
    })
  })

  app.patch('/api/chat/conversations/:id/status', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { status } = z.object({ status: z.enum(['OPEN', 'DEFERRED', 'CLOSED']) }).strict().parse(request.body)
    const conversation = await app.prisma.conversation.findUnique({
      where: { id },
      include: { order: { select: { customerId: true, operatorId: true } } },
    })
    if (!conversation) throw notFound('گفت‌وگو پیدا نشد.')
    const participant = await app.prisma.conversationParticipant.findUnique({
      where: { conversationId_userId: { conversationId: id, userId: request.auth.userId } },
      select: { userId: true },
    })
    const allowed = request.auth.role === UserRole.ADMIN
      || (request.auth.role === UserRole.OPERATOR
        && conversation.type === 'CUSTOMER_SUPPORT'
        && participant !== null
        && conversation.operatorId === request.auth.userId)
    if (!allowed) throw forbidden()
    return app.prisma.conversation.update({
      where: { id },
      data: { status, customerExitAt: null },
      select: { id: true, status: true, updatedAt: true },
    })
  })
}

async function assertConversationAccess(app: FastifyInstance, id: string, userId: string, role: UserRole) {
  const conversation = await app.prisma.conversation.findUnique({ where: { id }, select: { id: true } })
  if (!conversation) throw notFound('گفت‌وگو پیدا نشد.')
  if (role === UserRole.ADMIN) return
  const participant = await app.prisma.conversationParticipant.findUnique({
    where: { conversationId_userId: { conversationId: id, userId } },
    select: { userId: true },
  })
  if (!participant) throw forbidden()
}
