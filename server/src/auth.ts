import { randomInt, randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from './config.js'
import type { EmailGateway } from './providers/email.js'
import type { SmsGateway } from './providers/sms.js'
import { AppError, badRequest, forbidden, notFound, serviceUnavailable, unauthorized } from './errors.js'
import { generateRefreshToken, hashOtp, hashRefreshToken, safeEqualHex } from './security/crypto.js'

const requestOtpSchema = z.union([
  z.object({ phone: z.string().trim().min(8).max(24) }).strict(),
  z.object({ email: z.string().trim().email().max(254) }).strict(),
])

const verifyOtpSchema = z.union([
  z.object({
    challengeId: z.string().uuid(),
    phone: z.string().trim().min(8).max(24),
    code: z.string().trim().min(4).max(8),
  }).strict(),
  z.object({
    challengeId: z.string().uuid(),
    email: z.string().trim().email().max(254),
    code: z.string().trim().min(4).max(8),
  }).strict(),
])

const refreshSchema = z.object({
  refreshToken: z.string().min(40).optional(),
}).strict()

function normalizeDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
}

export function normalizeIranianPhone(value: string) {
  let digits = normalizeDigits(value).replace(/\D/g, '')
  if (digits.startsWith('0098')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = `98${digits.slice(1)}`
  if (!digits.startsWith('98')) digits = `98${digits}`
  if (!/^989\d{9}$/.test(digits)) return null
  return `+${digits}`
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase()
}

function normalizeOtpContact(body: { phone?: string; email?: string }) {
  if (body.phone !== undefined) {
    const phone = normalizeIranianPhone(body.phone)
    if (!phone) throw badRequest('شمارهٔ همراه معتبر نیست.', 'INVALID_PHONE')
    return { type: 'phone' as const, address: phone, filter: { phone } }
  }
  if (body.email !== undefined) {
    const email = normalizeEmail(body.email)
    return { type: 'email' as const, address: email, filter: { email } }
  }
  throw badRequest('شمارهٔ همراه یا ایمیل معتبر وارد کنید.', 'INVALID_CONTACT')
}

function normalizeOtp(value: string) {
  return normalizeDigits(value).replace(/\D/g, '')
}

function setRefreshCookie(reply: FastifyReply, token: string, config: AppConfig) {
  reply.setCookie('xcafinet_refresh', token, {
    httpOnly: true,
    secure: config.nodeEnv === 'production',
    sameSite: 'strict',
    path: '/api/auth',
    maxAge: config.refreshTokenDays * 24 * 60 * 60,
  })
}

function isNativeRequest(request: FastifyRequest) {
  return request.headers['x-client-type'] === 'native'
}

function createAccessToken(app: FastifyInstance, userId: string, sessionId: string, config: AppConfig) {
  return app.jwt.sign(
    { sub: userId, sid: sessionId },
    { expiresIn: `${config.accessTokenMinutes}m` },
  )
}

function safeUser(user: { id: string; role: string; fullName: string | null; phone: string | null; email: string | null }) {
  return {
    id: user.id,
    role: user.role,
    fullName: user.fullName,
    phone: user.phone,
    email: user.email,
  }
}

export function registerAuthRoutes(app: FastifyInstance, config: AppConfig, sms: SmsGateway, email: EmailGateway) {
  app.post('/api/auth/otp/request', {
    config: { rateLimit: { max: 5, timeWindow: '1 hour' } },
  }, async (request, reply) => {
    const body = requestOtpSchema.parse(request.body)
    const contact = normalizeOtpContact(body)
    if (contact.type === 'email' && config.emailDriver === 'disabled') {
      throw serviceUnavailable('ارسال ایمیل هنوز روی سرور پیکربندی نشده است.', 'EMAIL_NOT_CONFIGURED')
    }
    if (contact.type === 'phone' && config.smsDriver === 'disabled') {
      throw serviceUnavailable('ارسال پیامک هنوز روی سرور پیکربندی نشده است.', 'SMS_NOT_CONFIGURED')
    }

    const now = new Date()
    const latest = await app.prisma.otpChallenge.findFirst({
      where: { ...contact.filter, createdAt: { gt: new Date(now.getTime() - config.otpResendSeconds * 1000) } },
      orderBy: { createdAt: 'desc' },
      select: { id: true },
    })
    if (latest) throw new AppError(429, 'OTP_RESEND_TOO_SOON', 'برای دریافت کد جدید کمی صبر کنید.')

    const recentCount = await app.prisma.otpChallenge.count({
      where: { ...contact.filter, createdAt: { gt: new Date(now.getTime() - 60 * 60 * 1000) } },
    })
    if (recentCount >= 5) throw new AppError(429, 'OTP_RATE_LIMITED', 'تعداد درخواست کد برای این راه ارتباطی از حد مجاز گذشته است.')

    const id = randomUUID()
    const code = String(randomInt(1000, 10_000))
    const challenge = await app.prisma.otpChallenge.create({
      data: {
        id,
        ...contact.filter,
        codeHash: hashOtp(config.otpPepper, id, contact.address, code),
        expiresAt: new Date(now.getTime() + config.otpTtlMinutes * 60 * 1000),
      },
      select: { id: true, expiresAt: true },
    })

    try {
      if (contact.type === 'phone') await sms.sendOtp(contact.address, code)
      else await email.sendOtp(contact.address, code)
    } catch (error) {
      await app.prisma.otpChallenge.updateMany({ where: { id, usedAt: null }, data: { usedAt: new Date() } })
      throw error
    }

    return reply.code(202).send({
      challengeId: challenge.id,
      expiresAt: challenge.expiresAt.toISOString(),
      resendAfterSeconds: config.otpResendSeconds,
    })
  })

  app.post('/api/auth/otp/verify', {
    config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
  }, async (request, reply) => {
    const body = verifyOtpSchema.parse(request.body)
    const contact = normalizeOtpContact(body)
    const code = normalizeOtp(body.code)
    if (!/^\d{4}$/.test(code)) throw unauthorized('شماره، ایمیل یا کد تأیید معتبر نیست.', 'INVALID_OTP')

    const now = new Date()
    const challenge = await app.prisma.otpChallenge.findFirst({
      where: { id: body.challengeId, ...contact.filter, usedAt: null, expiresAt: { gt: now }, attempts: { lt: config.otpMaxAttempts } },
      select: { id: true, codeHash: true },
    })
    if (!challenge) throw unauthorized('کد منقضی شده یا معتبر نیست.', 'OTP_EXPIRED')

    const expectedHash = hashOtp(config.otpPepper, challenge.id, contact.address, code)
    if (!safeEqualHex(challenge.codeHash, expectedHash)) {
      await app.prisma.otpChallenge.updateMany({
        where: { id: challenge.id, ...contact.filter, usedAt: null, attempts: { lt: config.otpMaxAttempts } },
        data: { attempts: { increment: 1 } },
      })
      throw unauthorized('کد تأیید درست نیست.', 'OTP_INVALID')
    }

    const consumed = await app.prisma.otpChallenge.updateMany({
      where: {
        id: challenge.id,
        ...contact.filter,
        codeHash: expectedHash,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: config.otpMaxAttempts },
      },
      data: { usedAt: now, attempts: { increment: 1 } },
    })
    if (consumed.count !== 1) throw unauthorized('کد قبلاً استفاده شده یا منقضی است.', 'OTP_ALREADY_USED')

    const user = contact.type === 'phone'
      ? await app.prisma.user.upsert({
        where: { phone: contact.address },
        create: { phone: contact.address },
        update: {},
        select: { id: true, role: true, fullName: true, phone: true, email: true, isActive: true },
      })
      : await app.prisma.user.upsert({
        where: { email: contact.address },
        create: { email: contact.address, emailVerifiedAt: now },
        update: { emailVerifiedAt: now },
        select: { id: true, role: true, fullName: true, phone: true, email: true, isActive: true },
      })
    if (!user.isActive) throw forbidden('این حساب کاربری غیرفعال است.')

    const refreshToken = generateRefreshToken()
    const expiresAt = new Date(now.getTime() + config.refreshTokenDays * 24 * 60 * 60 * 1000)
    const session = await app.prisma.authSession.create({
      data: { userId: user.id, refreshTokenHash: hashRefreshToken(refreshToken), expiresAt },
      select: { id: true },
    })
    setRefreshCookie(reply, refreshToken, config)
    const response: { accessToken: string; tokenType: 'Bearer'; expiresIn: number; user: ReturnType<typeof safeUser>; refreshToken?: string } = {
      accessToken: createAccessToken(app, user.id, session.id, config),
      tokenType: 'Bearer',
      expiresIn: config.accessTokenMinutes * 60,
      user: safeUser(user),
    }
    if (isNativeRequest(request)) response.refreshToken = refreshToken
    return reply.send(response)
  })

  app.post('/api/auth/refresh', async (request, reply) => {
    const body = refreshSchema.parse(request.body ?? {})
    const refreshToken = isNativeRequest(request) ? body.refreshToken : request.cookies.xcafinet_refresh
    if (!refreshToken) throw unauthorized('نشست ورود منقضی شده است.')

    const now = new Date()
    const tokenHash = hashRefreshToken(refreshToken)
    const session = await app.prisma.authSession.findFirst({
      where: { refreshTokenHash: tokenHash, revokedAt: null, expiresAt: { gt: now } },
      include: { user: { select: { id: true, role: true, fullName: true, phone: true, email: true, isActive: true } } },
    })
    if (!session || !session.user.isActive) throw unauthorized('نشست ورود معتبر نیست.')

    const nextRefreshToken = generateRefreshToken()
    const nextExpiresAt = new Date(now.getTime() + config.refreshTokenDays * 24 * 60 * 60 * 1000)
    const rotated = await app.prisma.authSession.updateMany({
      where: { id: session.id, refreshTokenHash: tokenHash, revokedAt: null, expiresAt: { gt: now } },
      data: { refreshTokenHash: hashRefreshToken(nextRefreshToken), expiresAt: nextExpiresAt },
    })
    if (rotated.count !== 1) throw unauthorized('نشست ورود قبلاً تمدید شده است.')

    setRefreshCookie(reply, nextRefreshToken, config)
    const response: { accessToken: string; tokenType: 'Bearer'; expiresIn: number; user: ReturnType<typeof safeUser>; refreshToken?: string } = {
      accessToken: createAccessToken(app, session.user.id, session.id, config),
      tokenType: 'Bearer',
      expiresIn: config.accessTokenMinutes * 60,
      user: safeUser(session.user),
    }
    if (isNativeRequest(request)) response.refreshToken = nextRefreshToken
    return reply.send(response)
  })

  app.get('/api/auth/me', { preHandler: app.authenticate }, async (request) => {
    if (!request.auth) throw unauthorized()
    const user = await app.prisma.user.findUnique({
      where: { id: request.auth.userId },
      select: { id: true, role: true, fullName: true, phone: true, email: true, nationalCode: true, birthDate: true, gender: true, address: true, postalCode: true },
    })
    if (!user) throw notFound('حساب کاربری پیدا نشد.')
    return user
  })

  app.post('/api/auth/logout', { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.auth) throw unauthorized()
    await app.prisma.authSession.updateMany({
      where: { id: request.auth.sessionId, userId: request.auth.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    })
    reply.clearCookie('xcafinet_refresh', { path: '/api/auth', sameSite: 'strict', secure: config.nodeEnv === 'production' })
    return reply.code(204).send()
  })
}
