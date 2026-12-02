import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AppConfig } from './config.js'
import type { DatabaseClient } from './db.js'
import type { EmailGateway } from './providers/email.js'
import type { SmsGateway } from './providers/sms.js'
import { buildApp } from './app.js'

const config: AppConfig = {
  nodeEnv: 'test',
  databaseUrl: 'postgresql://test:test@localhost:5432/xcafinet',
  port: 3001,
  jwtAccessSecret: 'j'.repeat(32),
  otpPepper: 'p'.repeat(32),
  accessTokenMinutes: 15,
  refreshTokenDays: 30,
  otpTtlMinutes: 2,
  otpResendSeconds: 60,
  otpMaxAttempts: 5,
  emailDriver: 'resend',
  resendApiKey: 're_test_key',
  emailFrom: 'no-reply@example.com',
  smsDriver: 'disabled',
  melipayamakUsername: '',
  melipayamakPassword: '',
  melipayamakSender: '',
  melipayamakBodyId: '',
  zarinpalMerchantId: '',
  zarinpalApiBaseUrl: 'https://payment.zarinpal.com/pg/v4/payment',
  zarinpalStartPayBaseUrl: 'https://payment.zarinpal.com/pg/StartPay',
  publicAppUrl: 'http://localhost:5173',
  apiPublicUrl: 'http://localhost:3001',
  corsOrigins: ['http://localhost:5173'],
  uploadDir: './data/uploads',
  maxFileSizeBytes: 10 * 1024 * 1024,
  bankDataEncryptionKey: '',
  bootstrapAdminPhone: '',
  bootstrapAdminEmail: '',
}

test('email OTP verifies and signs into the matching existing account', async () => {
  let savedChallenge: { id: string; email: string; codeHash: string; expiresAt: Date } | null = null
  let sentEmail = ''
  let sentCode = ''
  let linkedEmail: string | null = null
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    otpChallenge: {
      findFirst: async ({ where }: { where: { id?: string } }) => where.id === savedChallenge?.id && savedChallenge
        ? { id: savedChallenge.id, codeHash: savedChallenge.codeHash }
        : null,
      count: async () => 0,
      create: async ({ data }: { data: { id: string; email: string; codeHash: string; expiresAt: Date } }) => {
        savedChallenge = data
        return { id: data.id, expiresAt: data.expiresAt }
      },
      updateMany: async () => ({ count: 1 }),
    },
    user: {
      findUnique: async ({ where }: { where: { email: string } }) => {
        linkedEmail = where.email
        return {
          id: '1c2a9836-2a29-4df3-93b1-00818bd67805',
          role: 'OPERATOR',
          fullName: 'اپراتور',
          phone: '+989121234567',
          email: where.email,
          isActive: true,
        }
      },
      update: async () => ({}),
    },
    authSession: {
      create: async () => ({ id: '6a36c240-0a1c-4f4a-a8e2-90cf5517c8e8' }),
    },
  } as unknown as DatabaseClient
  const emailGateway: EmailGateway = {
    sendOtp: async (email, code) => {
      sentEmail = email
      sentCode = code
    },
  }
  const app = await buildApp({ config, prisma, emailGateway })

  try {
    const request = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/request',
      payload: { email: ' Admin@Example.COM ' },
    })
    assert.equal(request.statusCode, 202)
    assert.equal(sentEmail, 'admin@example.com')
    assert.match(sentCode, /^\d{4}$/)
    const challengeId = request.json().challengeId

    const verification = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { email: 'ADMIN@example.com', challengeId, code: sentCode },
    })
    assert.equal(verification.statusCode, 200)
    assert.equal(verification.json().user.role, 'OPERATOR')
    assert.equal(linkedEmail, 'admin@example.com')
  } finally {
    await app.close()
  }
})

test('registration sends OTP only to the phone and creates the supplied profile after verification', async () => {
  let savedChallenge: { id: string; phone: string; codeHash: string; expiresAt: Date } | null = null
  let sentPhone = ''
  let sentEmail = ''
  let sentCode = ''
  const createdUsers: Record<string, unknown>[] = []
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    otpChallenge: {
      findFirst: async ({ where }: { where: { id?: string } }) => where.id === savedChallenge?.id && savedChallenge
        ? { id: savedChallenge.id, codeHash: savedChallenge.codeHash }
        : null,
      count: async () => 0,
      create: async ({ data }: { data: { id: string; phone: string; codeHash: string; expiresAt: Date } }) => {
        savedChallenge = data
        return { id: data.id, expiresAt: data.expiresAt }
      },
      updateMany: async () => ({ count: 1 }),
    },
    user: {
      findFirst: async () => null,
      create: async ({ data }: { data: Record<string, unknown> }) => {
        createdUsers.push(data)
        return {
          id: '5df577f1-0ced-44b8-85b8-a8ed49219d20',
          role: data.role,
          fullName: data.fullName,
          phone: data.phone,
          email: data.email,
          isActive: true,
        }
      },
    },
    authSession: {
      create: async () => ({ id: '6a36c240-0a1c-4f4a-a8e2-90cf5517c8e8' }),
    },
  } as unknown as DatabaseClient
  const smsGateway: SmsGateway = {
    sendOtp: async (phone, code) => {
      sentPhone = phone
      sentCode = code
    },
  }
  const emailGateway: EmailGateway = {
    sendOtp: async (address) => {
      sentEmail = address
    },
  }
  const app = await buildApp({
    config: { ...config, smsDriver: 'melipayamak' },
    prisma,
    smsGateway,
    emailGateway,
  })
  const profile = {
    fullName: 'آرمان رضایی',
    phone: '09121234567',
    email: 'arman@example.com',
    nationalCode: '1234567890',
    birthDate: '1997-04-12',
    gender: 'MALE',
    address: 'تهران',
    postalCode: '1234567890',
  }

  try {
    const request = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/register',
      payload: profile,
    })
    assert.equal(request.statusCode, 202)
    assert.equal(createdUsers.length, 0)
    assert.equal(sentPhone, '+989121234567')
    assert.equal(sentEmail, '')
    assert.match(sentCode, /^\d{4}$/)

    const verification = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { ...profile, challengeId: request.json().challengeId, code: sentCode, purpose: 'registration' },
    })
    assert.equal(verification.statusCode, 200)
    assert.equal(verification.json().user.role, 'CUSTOMER')
    assert.equal(createdUsers.length, 1)
    assert.equal(createdUsers[0]?.fullName, 'آرمان رضایی')
    assert.equal(createdUsers[0]?.phone, '+989121234567')
    assert.equal(createdUsers[0]?.email, 'arman@example.com')
    assert.equal(createdUsers[0]?.nationalCode, '1234567890')
    assert.equal(createdUsers[0]?.gender, 'MALE')
  } finally {
    await app.close()
  }
})

test('phone login does not create an account when no matching user exists', async () => {
  let savedChallenge: { id: string; phone: string; codeHash: string; expiresAt: Date } | null = null
  let sentCode = ''
  let userCreateCalls = 0
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    otpChallenge: {
      findFirst: async ({ where }: { where: { id?: string } }) => where.id === savedChallenge?.id && savedChallenge
        ? { id: savedChallenge.id, codeHash: savedChallenge.codeHash }
        : null,
      count: async () => 0,
      create: async ({ data }: { data: { id: string; phone: string; codeHash: string; expiresAt: Date } }) => {
        savedChallenge = data
        return { id: data.id, expiresAt: data.expiresAt }
      },
      updateMany: async () => ({ count: 1 }),
    },
    user: {
      findUnique: async () => null,
      create: async () => {
        userCreateCalls += 1
      },
    },
  } as unknown as DatabaseClient
  const smsGateway: SmsGateway = {
    sendOtp: async (_phone, code) => {
      sentCode = code
    },
  }
  const app = await buildApp({ config: { ...config, smsDriver: 'melipayamak' }, prisma, smsGateway })

  try {
    const request = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/request',
      payload: { phone: '09121234567' },
    })
    assert.equal(request.statusCode, 202)
    const challengeId = request.json().challengeId
    const registrationAttempt = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: {
        fullName: 'کاربر آزمایشی',
        phone: '09121234567',
        challengeId,
        code: sentCode,
        purpose: 'registration',
      },
    })
    assert.equal(registrationAttempt.statusCode, 401)
    assert.equal(registrationAttempt.json().error.code, 'OTP_INVALID')

    const verification = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/verify',
      payload: { phone: '09121234567', challengeId, code: sentCode },
    })
    assert.equal(verification.statusCode, 404)
    assert.equal(verification.json().error.message, 'حساب کاربری پیدا نشد؛ برای ساخت حساب، گزینهٔ «ثبت‌نام» را انتخاب کنید.')
    assert.equal(userCreateCalls, 0)
  } finally {
    await app.close()
  }
})

test('does not create a challenge when email delivery is disabled', async () => {
  let challengeCreateCalls = 0
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    otpChallenge: {
      create: async () => {
        challengeCreateCalls += 1
      },
    },
  } as unknown as DatabaseClient
  const app = await buildApp({ config: { ...config, emailDriver: 'disabled' }, prisma })

  try {
    const response = await app.inject({
      method: 'POST',
      url: '/api/auth/otp/request',
      payload: { email: 'user@example.com' },
    })
    assert.equal(response.statusCode, 503)
    assert.equal(response.json().error.code, 'EMAIL_NOT_CONFIGURED')
    assert.equal(challengeCreateCalls, 0)
  } finally {
    await app.close()
  }
})
