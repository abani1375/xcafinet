import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AppConfig } from './config.js'
import type { DatabaseClient } from './db.js'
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
  emailDriver: 'disabled',
  resendApiKey: '',
  emailFrom: '',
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
  bankDataEncryptionKey: Buffer.alloc(32, 7).toString('base64'),
  bootstrapAdminPhone: '',
  bootstrapAdminEmail: '',
}

test('messaging credentials are encrypted, masked, and retained on blank updates', async (t) => {
  const stored: { record: { key: string; value: unknown; updatedAt: Date } | null } = { record: null }
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    adminSetting: {
      findUnique: async ({ where }: { where: { key: string } }) => where.key === 'auth.messaging' ? stored.record : null,
      upsert: async ({ create, update }: { create: { key: string; value: unknown }; update: { value: unknown } }) => {
        stored.record = { key: create.key, value: update.value, updatedAt: new Date() }
        return stored.record
      },
    },
    authSession: {
      findFirst: async ({ where }: { where: { userId: string } }) => ({
        id: 'admin-session',
        userId: where.userId,
        user: { role: 'ADMIN' },
      }),
    },
  } as unknown as DatabaseClient
  const app = await buildApp({ config, prisma })
  t.after(() => app.close())

  const adminToken = app.jwt.sign({ sub: 'admin-1', sid: 'admin-session' })
  const auth = { authorization: `Bearer ${adminToken}` }
  const unauthorized = await app.inject({ method: 'GET', url: '/api/admin/messaging-settings' })
  assert.equal(unauthorized.statusCode, 401)

  const smsApiKey = 'sms-secret-for-test'
  const emailApiKey = 'email-secret-for-test'
  const save = await app.inject({
    method: 'PUT',
    url: '/api/admin/messaging-settings',
    headers: auth,
    payload: {
      sms: {
        provider: 'smsir',
        enabled: true,
        credentials: { apiKey: smsApiKey, templateId: '12345', parameterName: 'Code' },
      },
      email: {
        provider: 'resend',
        enabled: true,
        credentials: { apiKey: emailApiKey, from: 'login@example.com' },
      },
    },
  })
  assert.equal(save.statusCode, 200)
  assert.equal(save.json().sms.configured, true)
  assert.equal(save.json().email.configured, true)
  assert.equal(JSON.stringify(save.json()).includes(smsApiKey), false)
  assert.equal(JSON.stringify(save.json()).includes(emailApiKey), false)
  assert.equal(JSON.stringify(stored.record?.value).includes(smsApiKey), false)
  assert.equal(JSON.stringify(stored.record?.value).includes(emailApiKey), false)

  const updateWithoutSecrets = await app.inject({
    method: 'PUT',
    url: '/api/admin/messaging-settings',
    headers: auth,
    payload: {
      sms: {
        provider: 'smsir',
        enabled: true,
        credentials: { apiKey: '', templateId: '12345', parameterName: 'Code' },
      },
      email: {
        provider: 'resend',
        enabled: true,
        credentials: { apiKey: '', from: 'login@example.com' },
      },
    },
  })
  assert.equal(updateWithoutSecrets.statusCode, 200)
  assert.equal(updateWithoutSecrets.json().sms.configuredSecrets.apiKey, true)
  assert.equal(updateWithoutSecrets.json().email.configuredSecrets.apiKey, true)

  const read = await app.inject({
    method: 'GET',
    url: '/api/admin/messaging-settings',
    headers: auth,
  })
  assert.equal(read.statusCode, 200)
  assert.equal(read.json().sms.credentials.templateId, '12345')
  assert.equal(JSON.stringify(read.json()).includes(smsApiKey), false)
  assert.equal(JSON.stringify(read.json()).includes(emailApiKey), false)
})
