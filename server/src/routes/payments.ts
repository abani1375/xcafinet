import { OrderStatus, OrderType, PaymentMethod, PaymentPurpose, PaymentStatus, Prisma, UserRole } from '@prisma/client'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { AppError, badRequest, forbidden, notFound, serviceUnavailable, unauthorized } from '../errors.js'
import { decryptSecret, encryptSecret, type EncryptedSecret } from '../security/crypto.js'
import { ZarinpalHttpError, type ZarinpalGateway } from '../providers/zarinpal.js'
import { generateOrderNumber, loadServiceOrderItems, serviceOrderItemsSchema } from './orders.js'
import { getPublicMessagingSettings } from './messaging-settings.js'

const paymentGatewaySettingKey = 'payment.gateway'
const paymentGatewayProviders = [{ id: 'zarinpal', name: 'زرین‌پال' }] as const
const encryptedSecretSchema = z.object({
  ciphertext: z.string(),
  iv: z.string(),
  authTag: z.string(),
}).strict()
const storedGatewaySchema = z.object({
  provider: z.literal('zarinpal'),
  enabled: z.boolean(),
  merchantId: encryptedSecretSchema.optional(),
}).strict()
const paymentGatewayUpdateSchema = z.object({
  provider: z.literal('zarinpal'),
  enabled: z.boolean(),
  merchantId: z.string().trim().uuid().optional(),
}).strict()

async function loadPaymentGatewaySettings(app: FastifyInstance, config: AppConfig) {
  const setting = await app.prisma.adminSetting.findUnique({
    where: { key: paymentGatewaySettingKey },
    select: { value: true, updatedAt: true },
  })
  if (!setting) {
    return {
      provider: 'zarinpal' as const,
      enabled: Boolean(config.zarinpalMerchantId),
      merchantId: config.zarinpalMerchantId || null,
      encryptedMerchantId: null as EncryptedSecret | null,
      updatedAt: null as Date | null,
    }
  }

  const parsed = storedGatewaySchema.safeParse(setting.value)
  if (!parsed.success) {
    throw serviceUnavailable('تنظیمات درگاه پرداخت معتبر نیست.', 'PAYMENT_CONFIGURATION_INVALID')
  }
  const encryptedMerchantId = parsed.data.merchantId ?? null
  const merchantId = encryptedMerchantId
    ? decryptSecret(encryptedMerchantId, config.bankDataEncryptionKey)
    : config.zarinpalMerchantId || null
  return {
    provider: parsed.data.provider,
    enabled: parsed.data.enabled,
    merchantId,
    encryptedMerchantId,
    updatedAt: setting.updatedAt,
  }
}

function publicPaymentGatewaySettings(settings: Awaited<ReturnType<typeof loadPaymentGatewaySettings>>) {
  return {
    provider: settings.provider,
    enabled: settings.enabled,
    configured: Boolean(settings.merchantId),
    active: settings.enabled && Boolean(settings.merchantId),
    updatedAt: settings.updatedAt,
    providers: paymentGatewayProviders,
  }
}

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

const cardOrderCheckoutSchema = z.object({
  items: serviceOrderItemsSchema,
  idempotencyKey: z.string().trim().min(16).max(128),
}).strict()

function isPrismaUniqueError(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002'
}

function logZarinpalInitiationFailure(request: FastifyRequest, error: unknown) {
  request.log.warn({
    provider: 'zarinpal',
    errorCode: error instanceof AppError ? error.code : 'UNEXPECTED_PROVIDER_ERROR',
    ...(error instanceof ZarinpalHttpError ? {
      providerStatusCode: error.providerStatusCode,
      ...(error.providerErrorCode ? { providerErrorCode: error.providerErrorCode } : {}),
      ...(error.providerValidationFields.length ? { providerValidationFields: error.providerValidationFields } : {}),
    } : {}),
  }, 'Zarinpal payment initiation failed')
}

export function registerPaymentRoutes(app: FastifyInstance, config: AppConfig, zarinpal: ZarinpalGateway) {
  app.get('/api/admin/integration-status', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => {
    const payment = await loadPaymentGatewaySettings(app, config)
    const messaging = await getPublicMessagingSettings(app, config)
    return {
      payment: { provider: payment.provider, configured: Boolean(payment.merchantId), enabled: payment.enabled },
      sms: { driver: messaging.sms.provider, configured: messaging.sms.configured },
      email: { driver: messaging.email.provider, configured: messaging.email.configured },
    }
  })

  app.get('/api/admin/payment-gateway', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => {
    const settings = await loadPaymentGatewaySettings(app, config)
    return publicPaymentGatewaySettings(settings)
  })

  app.put('/api/admin/payment-gateway', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const body = paymentGatewayUpdateSchema.parse(request.body)
    const current = await loadPaymentGatewaySettings(app, config)
    const nextMerchantId = body.merchantId ?? current.merchantId
    if (body.enabled && !nextMerchantId) {
      throw badRequest('برای فعال‌کردن درگاه، شناسهٔ پذیرندهٔ زرین‌پال را وارد کنید.', 'PAYMENT_GATEWAY_CREDENTIAL_REQUIRED')
    }

    const credentialChanged = body.merchantId !== undefined && body.merchantId !== current.merchantId
    if (credentialChanged && await app.prisma.payment.count({ where: { status: PaymentStatus.PENDING } }) > 0) {
      throw badRequest('تا تعیین‌تکلیف پرداخت‌های در انتظار، شناسهٔ پذیرنده را تغییر ندهید.', 'PAYMENT_GATEWAY_HAS_PENDING_PAYMENTS')
    }

    const encryptedMerchantId = body.merchantId
      ? credentialChanged || !current.encryptedMerchantId
        ? encryptSecret(body.merchantId, config.bankDataEncryptionKey)
        : current.encryptedMerchantId
      : current.encryptedMerchantId
    const value = {
      provider: body.provider,
      enabled: body.enabled,
      ...(encryptedMerchantId ? { merchantId: encryptedMerchantId } : {}),
    }
    await app.prisma.adminSetting.upsert({
      where: { key: paymentGatewaySettingKey },
      create: { key: paymentGatewaySettingKey, value: value as Prisma.InputJsonValue },
      update: { value: value as Prisma.InputJsonValue },
    })
    return publicPaymentGatewaySettings({
      provider: body.provider,
      enabled: body.enabled,
      merchantId: nextMerchantId,
      encryptedMerchantId,
      updatedAt: new Date(),
    })
  })

  app.post('/api/payments/order-checkout', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    const body = cardOrderCheckoutSchema.parse(request.body)
    const { items, totalRial } = await loadServiceOrderItems(app, body.items)
    const existing = await app.prisma.payment.findUnique({ where: { idempotencyKey: body.idempotencyKey } })
    if (existing) {
      if (existing.userId !== request.auth.userId
        || existing.purpose !== PaymentPurpose.ORDER
        || existing.amountRial !== totalRial) {
        throw badRequest('کلید تکرارنشدنی قبلاً برای پرداخت دیگری استفاده شده است.', 'IDEMPOTENCY_KEY_REUSED')
      }
      if (existing.status === PaymentStatus.PENDING && existing.authority) {
        return {
          id: existing.id,
          status: existing.status,
          amountRial: existing.amountRial.toString(),
          startUrl: `${config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(existing.authority)}`,
        }
      }
      if (existing.status === PaymentStatus.PENDING) {
        throw badRequest('درخواست پرداخت در حال آماده‌سازی است؛ کمی بعد دوباره تلاش کنید.')
      }
      throw badRequest('این درخواست پرداخت قبلاً ناموفق بوده است؛ برای تلاش دوباره کلید جدید بفرستید.')
    }

    const gatewaySettings = await loadPaymentGatewaySettings(app, config)
    if (!gatewaySettings.enabled || !gatewaySettings.merchantId) {
      throw serviceUnavailable('درگاه زرین‌پال فعال یا پیکربندی نشده است.', 'PAYMENT_GATEWAY_INACTIVE')
    }

    let payment
    try {
      payment = await app.prisma.payment.create({
        data: {
          userId: request.auth.userId,
          purpose: PaymentPurpose.ORDER,
          amountRial: totalRial,
          idempotencyKey: body.idempotencyKey,
        },
      })
    } catch (error) {
      if (!isPrismaUniqueError(error)) throw error
      const sameKey = await app.prisma.payment.findUnique({ where: { idempotencyKey: body.idempotencyKey } })
      if (!sameKey) throw error
      if (sameKey.userId !== request.auth.userId
        || sameKey.purpose !== PaymentPurpose.ORDER
        || sameKey.amountRial !== totalRial) {
        throw badRequest('کلید تکرارنشدنی قبلاً برای پرداخت دیگری استفاده شده است.', 'IDEMPOTENCY_KEY_REUSED')
      }
      if (sameKey.status === PaymentStatus.PENDING && sameKey.authority) {
        return {
          id: sameKey.id,
          status: sameKey.status,
          amountRial: sameKey.amountRial.toString(),
          startUrl: `${config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(sameKey.authority)}`,
        }
      }
      throw badRequest('درخواست پرداخت در حال آماده‌سازی است؛ کمی بعد دوباره تلاش کنید.')
    }

    const orderNumber = generateOrderNumber()
    let checkout: Awaited<ReturnType<ZarinpalGateway['createPayment']>>
    try {
      checkout = await zarinpal.createPayment({
        amountRial: totalRial,
        description: `پرداخت سفارش ${orderNumber}`,
        callbackUrl: `${config.apiPublicUrl.replace(/\/+$/, '')}/api/payments/zarinpal/callback`,
      }, gatewaySettings.merchantId)
    } catch (error) {
      logZarinpalInitiationFailure(request, error)
      await app.prisma.payment.updateMany({
        where: { id: payment.id, status: PaymentStatus.PENDING },
        data: { status: PaymentStatus.FAILED },
      })
      throw error
    }

    try {
      await app.prisma.$transaction(async (tx) => {
        const order = await tx.order.create({
          data: {
            orderNumber,
            customerId: request.auth!.userId,
            type: OrderType.SERVICE,
            status: OrderStatus.AWAITING_PAYMENT,
            paymentStatus: PaymentStatus.PENDING,
            paymentMethod: PaymentMethod.CARD,
            totalRial,
            items: { create: items },
          },
          select: { id: true },
        })
        await tx.payment.update({
          where: { id: payment.id },
          data: {
            orderId: order.id,
            authority: checkout.authority,
            activeOrderPaymentKey: order.id,
          },
        })
      })
    } catch (error) {
      try {
        await app.prisma.payment.updateMany({
          where: { id: payment.id, status: PaymentStatus.PENDING, orderId: null },
          data: { status: PaymentStatus.FAILED },
        })
      } catch (cleanupError) {
        request.log.error({ err: cleanupError, paymentId: payment.id }, 'Could not mark an unlinked checkout payment as failed')
      }
      throw error
    }

    return reply.code(201).send({
      id: payment.id,
      status: PaymentStatus.PENDING,
      amountRial: totalRial.toString(),
      authority: checkout.authority,
      startUrl: checkout.startUrl,
    })
  })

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

    const gatewaySettings = await loadPaymentGatewaySettings(app, config)
    if (!gatewaySettings.enabled || !gatewaySettings.merchantId) {
      throw serviceUnavailable('درگاه زرین‌پال فعال یا پیکربندی نشده است.', 'PAYMENT_GATEWAY_INACTIVE')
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
      }, gatewaySettings.merchantId)
    } catch (error) {
      logZarinpalInitiationFailure(request, error)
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

    const gatewaySettings = await loadPaymentGatewaySettings(app, config)
    if (!gatewaySettings.merchantId) {
      throw serviceUnavailable('شناسهٔ پذیرندهٔ زرین‌پال برای تأیید پرداخت تنظیم نشده است.', 'PAYMENT_NOT_CONFIGURED')
    }
    const verification = await zarinpal.verifyPayment(payment.amountRial, payment.authority!, gatewaySettings.merchantId)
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
    const payment = await app.prisma.payment.findUnique({
      where: { id },
      include: { order: { select: { type: true } } },
    })
    if (!payment) throw notFound('پرداخت پیدا نشد.')
    if (request.auth.role !== UserRole.ADMIN && payment.userId !== request.auth.userId) throw forbidden()
    return {
      id: payment.id,
      purpose: payment.purpose,
      orderId: payment.orderId,
      orderType: payment.order?.type ?? null,
      amountRial: payment.amountRial.toString(),
      status: payment.status,
      refId: payment.refId,
      createdAt: payment.createdAt,
      updatedAt: payment.updatedAt,
    }
  })
}
