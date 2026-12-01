import { randomBytes } from 'node:crypto'
import { OrderStatus, OrderType, PaymentMethod, PaymentStatus, PrintContent, PrintMode, PrintSides, PaperSize, DeliveryMethod, UserRole } from '@prisma/client'
import type { Prisma } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { badRequest, forbidden, notFound, unauthorized } from '../errors.js'

export const serviceOrderItemsSchema = z.array(z.object({
  serviceId: z.string().uuid(),
  quantity: z.number().int().min(1).max(100),
}).strict()).min(1).max(30)

const serviceOrderSchema = z.object({
  paymentMethod: z.literal('WALLET'),
  items: serviceOrderItemsSchema,
}).strict()

const printOrderSchema = z.object({
  mode: z.enum(['BLACK_AND_WHITE', 'COLOR']),
  paperSize: z.enum(['A3', 'A4', 'A5']),
  sides: z.enum(['SINGLE', 'DOUBLE']),
  content: z.enum(['TEXT', 'IMAGE', 'COMBINED']),
  quantity: z.number().int().min(300).max(100_000),
  deliveryMethod: z.enum(['POST', 'COURIER']),
  paymentMethod: z.enum(['WALLET', 'CARD']),
  notes: z.string().trim().max(2000).default(''),
  fileIds: z.array(z.string().uuid()).min(1).max(5),
}).strict()

const orderStatusSchema = z.object({
  status: z.nativeEnum(OrderStatus),
  refundReference: z.string().trim().min(3).max(120).optional(),
}).strict()

export const generateOrderNumber = () => `XC-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`

function assertSafeRial(value: bigint) {
  if (value <= 0n || value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw badRequest('مبلغ سفارش خارج از محدودهٔ مجاز است.', 'ORDER_AMOUNT_INVALID')
  }
}

export async function loadServiceOrderItems(
  app: FastifyInstance,
  requestedItems: z.infer<typeof serviceOrderItemsSchema>,
) {
  const serviceIds = [...new Set(requestedItems.map((item) => item.serviceId))]
  const services = await app.prisma.service.findMany({
    where: { id: { in: serviceIds }, isActive: true, category: { isActive: true } },
    include: { category: { select: { name: true } } },
  })
  if (services.length !== serviceIds.length) throw badRequest('یک یا چند خدمت در دسترس نیست.')
  const serviceMap = new Map(services.map((service) => [service.id, service]))
  const items = requestedItems.map((item) => {
    const service = serviceMap.get(item.serviceId)
    if (!service) throw badRequest('خدمت پیدا نشد.')
    return {
      serviceId: service.id,
      categoryName: service.category.name,
      serviceName: service.name,
      description: service.description,
      unitPriceRial: service.priceRial,
      quantity: item.quantity,
    }
  })
  const totalRial = items.reduce((total, item) => total + item.unitPriceRial * BigInt(item.quantity), 0n)
  assertSafeRial(totalRial)
  return { items, totalRial }
}

async function debitWallet(tx: Prisma.TransactionClient, userId: string, amountRial: bigint, orderId: string) {
  const wallet = await tx.wallet.upsert({
    where: { userId },
    create: { userId, balanceRial: 0n },
    update: {},
    select: { id: true },
  })
  const debit = await tx.wallet.updateMany({
    where: { id: wallet.id, balanceRial: { gte: amountRial } },
    data: { balanceRial: { decrement: amountRial } },
  })
  if (debit.count !== 1) throw badRequest('موجودی کیف پول برای پرداخت این سفارش کافی نیست.', 'INSUFFICIENT_WALLET_BALANCE')
  const updatedWallet = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id }, select: { balanceRial: true } })
  await tx.walletTransaction.create({
    data: {
      walletId: wallet.id,
      orderId,
      amountRial: -amountRial,
      balanceAfterRial: updatedWallet.balanceRial,
      type: 'ORDER_PAYMENT',
      description: 'پرداخت سفارش',
      referenceKey: `order-payment:${orderId}`,
    },
  })
}

function orderResponse(order: {
  id: string
  orderNumber: string
  type: OrderType
  status: OrderStatus
  paymentStatus: PaymentStatus
  paymentMethod: PaymentMethod | null
  totalRial: bigint
  createdAt: Date
  cancellationFeeRial?: bigint | null
  refundAmountRial?: bigint | null
}) {
  return {
    ...order,
    totalRial: order.totalRial.toString(),
    cancellationFeeRial: order.cancellationFeeRial?.toString() ?? null,
    refundAmountRial: order.refundAmountRial?.toString() ?? null,
  }
}

export function registerOrderRoutes(app: FastifyInstance, _config: AppConfig) {
  app.post('/api/orders', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const body = serviceOrderSchema.parse(request.body)
    const { items, totalRial } = await loadServiceOrderItems(app, body.items)

    const order = await app.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          customerId: request.auth!.userId,
          type: OrderType.SERVICE,
          status: OrderStatus.SUBMITTED,
          paymentStatus: PaymentStatus.SUCCEEDED,
          paymentMethod: PaymentMethod.WALLET,
          totalRial,
          items: { create: items },
        },
        select: { id: true, orderNumber: true, type: true, status: true, paymentStatus: true, paymentMethod: true, totalRial: true, createdAt: true },
      })
      await debitWallet(tx, request.auth!.userId, totalRial, created.id)
      return created
    })

    return reply.code(201).send(orderResponse(order))
  })

  app.post('/api/print-orders', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const body = printOrderSchema.parse(request.body)
    const uniqueFileIds = [...new Set(body.fileIds)]
    if (uniqueFileIds.length !== body.fileIds.length) throw badRequest('یک فایل را بیش از یک بار انتخاب کرده‌اید.')

    const price = await app.prisma.printPrice.findUnique({
      where: { mode_paperSize: { mode: body.mode as PrintMode, paperSize: body.paperSize as PaperSize } },
    })
    if (!price) throw badRequest('قیمت این نوع چاپ هنوز توسط مدیر تنظیم نشده است.', 'PRINT_PRICE_NOT_CONFIGURED')
    const priceKey = `${body.sides === 'SINGLE' ? 'one' : 'two'}Sided${body.content === 'TEXT' ? 'Text' : body.content === 'IMAGE' ? 'Image' : 'Combined'}Rial`
    const unitPrice = price[priceKey as keyof typeof price]
    if (typeof unitPrice !== 'bigint' || unitPrice <= 0n) {
      throw badRequest('قیمت این نوع چاپ هنوز توسط مدیر تنظیم نشده است.', 'PRINT_PRICE_NOT_CONFIGURED')
    }
    const totalRial = unitPrice * BigInt(body.quantity)
    assertSafeRial(totalRial)

    const files = await app.prisma.fileAsset.findMany({
      where: {
        id: { in: uniqueFileIds },
        ownerId: request.auth.userId,
        messageId: null,
        printOrderId: null,
      },
      select: { id: true },
    })
    if (files.length !== uniqueFileIds.length) throw badRequest('فایلی پیدا نشد یا اجازهٔ استفاده از آن را ندارید.')

    const order = await app.prisma.$transaction(async (tx) => {
      const created = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          customerId: request.auth!.userId,
          type: OrderType.PRINT,
          status: body.paymentMethod === 'WALLET' ? OrderStatus.SUBMITTED : OrderStatus.AWAITING_PAYMENT,
          paymentStatus: body.paymentMethod === 'WALLET' ? PaymentStatus.SUCCEEDED : PaymentStatus.PENDING,
          paymentMethod: body.paymentMethod === 'WALLET' ? PaymentMethod.WALLET : PaymentMethod.CARD,
          totalRial,
          printDetails: {
            create: {
              mode: body.mode as PrintMode,
              paperSize: body.paperSize as PaperSize,
              sides: body.sides as PrintSides,
              content: body.content as PrintContent,
              quantity: body.quantity,
              deliveryMethod: body.deliveryMethod as DeliveryMethod,
              notes: body.notes,
            },
          },
        },
        include: { printDetails: { select: { id: true } } },
      })
      if (!created.printDetails) throw new Error('Print order metadata was not created.')
      const filesLinked = await tx.fileAsset.updateMany({
        where: { id: { in: uniqueFileIds }, ownerId: request.auth!.userId, printOrderId: null, messageId: null },
        data: { printOrderId: created.printDetails.id },
      })
      if (filesLinked.count !== uniqueFileIds.length) throw badRequest('یکی از فایل‌ها هم‌زمان استفاده شده است.')
      if (body.paymentMethod === 'WALLET') await debitWallet(tx, request.auth!.userId, totalRial, created.id)
      return created
    })

    return reply.code(201).send(orderResponse(order))
  })

  app.get('/api/orders', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const query = z.object({
      page: z.coerce.number().int().min(1).default(1),
      pageSize: z.coerce.number().int().min(1).max(100).default(25),
      status: z.nativeEnum(OrderStatus).optional(),
    }).parse(request.query)
    const scope = request.auth.role === UserRole.ADMIN
      ? {}
      : request.auth.role === UserRole.CUSTOMER
        ? { customerId: request.auth.userId }
        : { operatorId: request.auth.userId }
    const where = {
      ...scope,
      ...(query.status ? { status: query.status } : {}),
    }
    const [orders, total] = await app.prisma.$transaction([
      app.prisma.order.findMany({
        where,
        include: {
          items: true,
          customer: { select: { id: true, fullName: true, phone: true } },
          operator: { select: { id: true, fullName: true, phone: true } },
          printDetails: { include: { files: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } } } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      app.prisma.order.count({ where }),
    ])
    return {
      items: orders.map((order) => ({
        ...orderResponse(order),
        customer: order.customer,
        operator: order.operator,
        items: order.items.map((item) => ({ ...item, unitPriceRial: item.unitPriceRial.toString() })),
        printDetails: order.printDetails ? {
          ...order.printDetails,
          files: order.printDetails.files.map((file) => ({ ...file, sizeBytes: file.sizeBytes })),
        } : null,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    }
  })

  app.get('/api/orders/:id', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const order = await app.prisma.order.findUnique({
      where: { id },
      include: {
        items: true,
        customer: { select: { id: true, fullName: true, phone: true } },
        operator: { select: { id: true, fullName: true, phone: true } },
        printDetails: { include: { files: { select: { id: true, originalName: true, mimeType: true, sizeBytes: true } } } },
      },
    })
    if (!order) throw notFound('سفارش پیدا نشد.')
    const allowed = request.auth.role === UserRole.ADMIN
      || (request.auth.role === UserRole.CUSTOMER && order.customerId === request.auth.userId)
      || (request.auth.role === UserRole.OPERATOR && order.operatorId === request.auth.userId)
    if (!allowed) throw forbidden()
    return {
      ...orderResponse(order),
      parentOrderId: order.parentOrderId,
      items: order.items.map((item) => ({ ...item, unitPriceRial: item.unitPriceRial.toString() })),
      printDetails: order.printDetails,
    }
  })

  app.patch('/api/orders/:id/status', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { status, refundReference } = orderStatusSchema.parse(request.body)
    const order = await app.prisma.order.findUnique({
      where: { id },
      select: {
        id: true,
        type: true,
        status: true,
        operatorId: true,
        customerId: true,
        paymentMethod: true,
        paymentStatus: true,
        totalRial: true,
      },
    })
    if (!order) throw notFound('سفارش پیدا نشد.')
    const processingCustomerCancellation = request.auth.role === UserRole.CUSTOMER
      && status === OrderStatus.CANCELLED
      && order.type === OrderType.SERVICE
      && order.status === OrderStatus.PROCESSING
    if (request.auth.role === UserRole.CUSTOMER) {
      if (order.customerId !== request.auth.userId) throw forbidden()
      const customerMayCancel = order.status === OrderStatus.AWAITING_PAYMENT
        || order.status === OrderStatus.SUBMITTED
        || order.status === OrderStatus.UNDER_REVIEW
        || (processingCustomerCancellation
          && order.paymentStatus === PaymentStatus.SUCCEEDED
          && order.paymentMethod !== null)
      if (status !== OrderStatus.CANCELLED || !customerMayCancel) {
        throw forbidden('در این مرحله امکان لغو سفارش از سمت کاربر وجود ندارد.')
      }
      if (order.paymentStatus === PaymentStatus.SUCCEEDED
        && order.paymentMethod === PaymentMethod.CARD
        && !processingCustomerCancellation) {
        throw forbidden('برای لغو سفارش پرداخت‌شده با کارت، با پشتیبانی تماس بگیرید تا بازپرداخت درگاه بررسی شود.')
      }
    }
    if (request.auth.role === UserRole.OPERATOR && order.operatorId !== request.auth.userId) throw forbidden()
    const transitions: Record<OrderStatus, OrderStatus[]> = {
      AWAITING_PAYMENT: [OrderStatus.CANCELLED],
      SUBMITTED: [OrderStatus.UNDER_REVIEW, OrderStatus.CANCELLED],
      UNDER_REVIEW: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
      PROCESSING: [OrderStatus.READY_FOR_DELIVERY, OrderStatus.COMPLETED, OrderStatus.CANCELLED],
      READY_FOR_DELIVERY: [OrderStatus.COMPLETED],
      COMPLETED: [],
      CANCELLED: [],
    }
    if (!transitions[order.status].includes(status)) throw badRequest('این جابه‌جایی وضعیت مجاز نیست.')
    const paid = order.paymentStatus === PaymentStatus.SUCCEEDED
    const cancellationFeeRial = processingCustomerCancellation
      ? (order.totalRial * 35n + 50n) / 100n
      : null
    const refundAmountRial = cancellationFeeRial === null
      ? order.totalRial
      : order.totalRial - cancellationFeeRial
    const walletRefund = status === OrderStatus.CANCELLED
      && paid
      && (order.paymentMethod === PaymentMethod.WALLET || processingCustomerCancellation)
    const cardRefund = status === OrderStatus.CANCELLED
      && paid
      && order.paymentMethod === PaymentMethod.CARD
      && !processingCustomerCancellation
    if (cardRefund && request.auth.role !== UserRole.ADMIN) {
      throw forbidden('بازپرداخت پرداخت کارتی فقط توسط مدیر ثبت می‌شود.')
    }
    if (cardRefund && !refundReference) {
      throw badRequest('پس از بازپرداخت در درگاه، شناسهٔ مرجع آن را وارد کنید.')
    }
    if (!cardRefund && refundReference) throw badRequest('شناسهٔ مرجع بازپرداخت فقط برای لغو سفارش پرداخت‌شدهٔ کارتی مجاز است.')

    return app.prisma.$transaction(async (tx) => {
      const changed = await tx.order.updateMany({
        where: { id, status: order.status, paymentStatus: order.paymentStatus },
        data: {
          status,
          ...(walletRefund || cardRefund ? { refundAmountRial } : {}),
          ...(cancellationFeeRial !== null ? { cancellationFeeRial } : {}),
        },
      })
      if (changed.count !== 1) throw badRequest('وضعیت سفارش هم‌زمان تغییر کرده است؛ دوباره تلاش کنید.')

      if (walletRefund) {
        const wallet = await tx.wallet.upsert({
          where: { userId: order.customerId },
          create: { userId: order.customerId, balanceRial: refundAmountRial },
          update: { balanceRial: { increment: refundAmountRial } },
          select: { id: true, balanceRial: true },
        })
        await tx.walletTransaction.create({
          data: {
            walletId: wallet.id,
            orderId: order.id,
            amountRial: refundAmountRial,
            balanceAfterRial: wallet.balanceRial,
            type: 'REFUND',
            description: processingCustomerCancellation
              ? 'انصراف از خدمت پس از کسر ۳۵٪ خسارت'
              : 'بازپرداخت کامل سفارش لغوشده',
            referenceKey: `order-cancellation-refund:${order.id}`,
          },
        })
      }

      if (cardRefund) {
        await tx.auditLog.create({
          data: {
            actorId: request.auth!.userId,
            action: 'CARD_REFUND_RECORDED',
            entityType: 'Order',
            entityId: order.id,
            metadata: { refundReference, amountRial: order.totalRial.toString() },
          },
        })
      }

      const updated = await tx.order.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          orderNumber: true,
          type: true,
          status: true,
          paymentStatus: true,
          paymentMethod: true,
          totalRial: true,
          createdAt: true,
          cancellationFeeRial: true,
          refundAmountRial: true,
        },
      })
      return orderResponse(updated)
    })
  })

  app.patch('/api/admin/orders/:id/assign', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const { operatorId } = z.object({ operatorId: z.string().uuid().nullable() }).strict().parse(request.body)
    if (operatorId) {
      const operator = await app.prisma.user.findFirst({
        where: { id: operatorId, role: UserRole.OPERATOR, isActive: true },
        select: { id: true },
      })
      if (!operator) throw badRequest('اپراتور فعال پیدا نشد.')
      const [orderItems, blockedServices] = await Promise.all([
        app.prisma.orderItem.findMany({ where: { orderId: id }, select: { serviceId: true } }),
        app.prisma.operatorServiceBlock.findMany({ where: { operatorId }, select: { serviceId: true } }),
      ])
      const blockedIds = new Set(blockedServices.map((service) => service.serviceId))
      if (orderItems.some((item) => item.serviceId !== null && blockedIds.has(item.serviceId))) {
        throw badRequest('اپراتور یکی از خدمات این سفارش را نمی‌پذیرد.')
      }
    }
    return app.prisma.$transaction(async (tx) => {
      const order = await tx.order.update({
        where: { id },
        data: { operatorId },
        include: { conversation: { select: { id: true } }, customer: { select: { id: true } } },
      })
      if (order.conversation) {
        await tx.conversation.update({
          where: { id: order.conversation.id },
          data: { operatorId },
        })
        await tx.conversationParticipant.deleteMany({
          where: {
            conversationId: order.conversation.id,
            userId: { notIn: [order.customer.id, ...(operatorId ? [operatorId] : [])] },
          },
        })
        if (operatorId) {
          await tx.conversationParticipant.createMany({
            data: [
              { conversationId: order.conversation.id, userId: order.customer.id },
              { conversationId: order.conversation.id, userId: operatorId },
            ],
            skipDuplicates: true,
          })
        }
      }
      return { id: order.id, operatorId: order.operatorId }
    })
  })
}
