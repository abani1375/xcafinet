import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AppConfig } from './config.js'
import { buildApp } from './app.js'
import type { DatabaseClient } from './db.js'

test('builds the API with health and catalog routes registered', async () => {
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
    bankDataEncryptionKey: '',
    bootstrapAdminPhone: '',
    bootstrapAdminEmail: '',
  }
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    authSession: {
      findFirst: async () => ({ id: 'session-1', userId: 'admin-1', user: { role: 'ADMIN' } }),
    },
  } as unknown as DatabaseClient
  const app = await buildApp({ config, prisma })

  try {
    const health = await app.inject({ method: 'GET', url: '/health/ready' })
    const catalog = await app.inject({ method: 'GET', url: '/api/catalog' })
    const protectedRoute = await app.inject({ method: 'GET', url: '/api/admin/withdrawals' })
    const integrationStatus = await app.inject({ method: 'GET', url: '/api/admin/integration-status' })
    const adminToken = app.jwt.sign({ sub: 'admin-1', sid: 'session-1' })
    const adminIntegrationStatus = await app.inject({
      method: 'GET',
      url: '/api/admin/integration-status',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(health.statusCode, 200)
    assert.deepEqual(health.json(), { status: 'ready' })
    assert.equal(catalog.statusCode, 200)
    assert.deepEqual(catalog.json(), [])
    assert.equal(protectedRoute.statusCode, 401)
    assert.equal(protectedRoute.json().error.code, 'UNAUTHORIZED')
    assert.equal(integrationStatus.statusCode, 401)
    assert.equal(adminIntegrationStatus.statusCode, 200)
    assert.deepEqual(adminIntegrationStatus.json(), {
      payment: { provider: 'zarinpal', configured: false },
      sms: { driver: 'disabled', configured: false },
      email: { driver: 'disabled', configured: false },
    })
  } finally {
    await app.close()
  }
})
