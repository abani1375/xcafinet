import Fastify, { type FastifyInstance } from 'fastify'
import cookie from '@fastify/cookie'
import cors from '@fastify/cors'
import helmet from '@fastify/helmet'
import jwt from '@fastify/jwt'
import multipart from '@fastify/multipart'
import rateLimit from '@fastify/rate-limit'
import { z } from 'zod'
import type { AppConfig } from './config.js'
import { createDatabase, type DatabaseClient } from './db.js'
import { AppError, unauthorized } from './errors.js'
import { registerAuthRoutes } from './auth.js'
import { createEmailGateway, createEmailGatewayFromSettings, type EmailGateway } from './providers/email.js'
import { createSmsGateway, createSmsGatewayFromSettings, type SmsGateway } from './providers/sms.js'
import { ZarinpalGateway } from './providers/zarinpal.js'
import { registerDomainRoutes } from './routes/domain.js'
import { registerPaymentRoutes } from './routes/payments.js'
import { registerAnalyticsRoutes } from './routes/analytics.js'
import { loadStoredMessagingSettings, registerMessagingSettingsRoutes } from './routes/messaging-settings.js'
import { registerSeoRoutes } from './routes/seo.js'
import { registerSystemStatusRoutes } from './routes/system-status.js'

const globalApiRateLimit = 100

type BuildAppOptions = {
  config: AppConfig
  prisma?: DatabaseClient
  closeDatabase?: () => Promise<void>
  emailGateway?: EmailGateway
  smsGateway?: SmsGateway
}

export async function buildApp({ config, prisma, closeDatabase, emailGateway, smsGateway }: BuildAppOptions): Promise<FastifyInstance> {
  const database = prisma ? null : createDatabase(config.databaseUrl)
  const db = prisma ?? database!.client
  const app = Fastify({
    logger: {
      level: config.nodeEnv === 'production' ? 'info' : 'debug',
      redact: {
        paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers.set-cookie'],
        censor: '[redacted]',
      },
    },
    trustProxy: config.nodeEnv === 'production',
    bodyLimit: config.maxFileSizeBytes + 1024 * 1024,
  })

  app.decorate('prisma', db)
  app.decorateRequest('auth', null)

  await app.register(helmet, { contentSecurityPolicy: false })
  await app.register(cors, {
    origin: config.corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
  })
  await app.register(cookie)
  await app.register(jwt, { secret: config.jwtAccessSecret })
  await app.register(rateLimit, { global: true, max: globalApiRateLimit, timeWindow: '1 minute' })
  await app.register(multipart, {
    limits: { fileSize: config.maxFileSizeBytes, files: 1, fields: 10 },
  })

  app.decorate('authenticate', async (request) => {
    try {
      await request.jwtVerify()
    } catch {
      throw unauthorized()
    }

    const session = await app.prisma.authSession.findFirst({
      where: {
        id: request.user.sid,
        userId: request.user.sub,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { isActive: true },
      },
      select: { id: true, userId: true, user: { select: { role: true } } },
    })
    if (!session) throw unauthorized('نشست ورود منقضی یا لغو شده است.')
    request.auth = { userId: session.userId, role: session.user.role, sessionId: session.id }
  })

  app.decorate('authorize', (roles) => async (request) => {
    if (!request.auth) throw unauthorized()
    if (!roles.includes(request.auth.role)) throw new AppError(403, 'FORBIDDEN', 'اجازهٔ انجام این عملیات را ندارید.')
  })

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof AppError) {
      return reply.code(error.statusCode).send({ error: { code: error.code, message: error.message } })
    }
    if (error instanceof z.ZodError || (typeof error === 'object' && error !== null && 'validation' in error)) {
      return reply.code(400).send({ error: { code: 'INVALID_REQUEST', message: 'اطلاعات ارسالی معتبر نیست.' } })
    }
    const statusCode = typeof error === 'object' && error !== null && 'statusCode' in error
      && typeof error.statusCode === 'number' ? error.statusCode : 500
    if (statusCode === 429) {
      return reply.code(429).send({ error: { code: 'RATE_LIMITED', message: 'تعداد درخواست‌ها بیش از حد مجاز است.' } })
    }
    if (statusCode === 413) {
      return reply.code(413).send({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'حجم درخواست از حد مجاز بیشتر است.' } })
    }
    if (statusCode >= 400 && statusCode < 500) {
      return reply.code(statusCode).send({ error: { code: 'INVALID_REQUEST', message: 'درخواست معتبر نیست.' } })
    }
    request.log.error({ err: error }, 'API request failed')
    return reply.code(500).send({ error: { code: 'INTERNAL_ERROR', message: 'خطای داخلی سرور رخ داد.' } })
  })

  app.get('/health/live', async () => ({ status: 'ok' }))
  app.get('/health/ready', async (_request, reply) => {
    try {
      await app.prisma.$queryRaw`SELECT 1`
      return { status: 'ready' }
    } catch (error) {
      app.log.error({ err: error }, 'Database readiness check failed')
      return reply.code(503).send({ status: 'not_ready' })
    }
  })

  const fallbackSms = smsGateway ?? createSmsGateway(config, app.log)
  const sms: SmsGateway = smsGateway ?? {
    sendOtp: async (phone, code) => {
      const settings = await loadStoredMessagingSettings(app, config)
      const gateway = settings ? createSmsGatewayFromSettings(settings.sms) : fallbackSms
      await gateway.sendOtp(phone, code)
    },
  }
  const fallbackEmail = createEmailGateway(config)
  const email: EmailGateway = emailGateway ?? {
    sendOtp: async (address, code) => {
      const settings = await loadStoredMessagingSettings(app, config)
      const gateway = settings ? createEmailGatewayFromSettings(settings.email) : fallbackEmail
      await gateway.sendOtp(address, code)
    },
  }
  const zarinpal = new ZarinpalGateway(config)
  registerAuthRoutes(app, config, sms, email)
  registerDomainRoutes(app, config)
  registerPaymentRoutes(app, config, zarinpal)
  registerAnalyticsRoutes(app)
  registerMessagingSettingsRoutes(app, config)
  registerSeoRoutes(app)
  registerSystemStatusRoutes(app, config, globalApiRateLimit)

  app.addHook('onClose', async () => {
    if (closeDatabase) await closeDatabase()
    else if (database) await database.close()
  })

  return app
}
