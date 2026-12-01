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
    bankDataEncryptionKey: Buffer.alloc(32, 7).toString('base64'),
    bootstrapAdminPhone: '',
    bootstrapAdminEmail: '',
  }
  const storedGateway: { record: { key: string; value: unknown; updatedAt: Date } | null } = { record: null }
  let pendingPayments = 0
  const prisma = {
    $queryRaw: async () => 1,
    serviceCategory: { findMany: async () => [] },
    adminSetting: {
      findUnique: async () => storedGateway.record,
      findMany: async ({ where }: { where?: { key?: { not?: string } } } = {}) => (
        storedGateway.record && where?.key?.not !== storedGateway.record.key ? [storedGateway.record] : []
      ),
      upsert: async ({ create, update }: { create: { key: string; value: unknown }; update: { value: unknown } }) => {
        storedGateway.record = { key: create.key, value: update.value, updatedAt: new Date() }
        return storedGateway.record
      },
    },
    payment: { count: async () => pendingPayments },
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
    const gatewayStatus = await app.inject({
      method: 'GET',
      url: '/api/admin/payment-gateway',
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
      payment: { provider: 'zarinpal', configured: false, enabled: false },
      sms: { driver: 'disabled', configured: false },
      email: { driver: 'disabled', configured: false },
    })
    assert.equal(gatewayStatus.statusCode, 200)
    assert.equal(gatewayStatus.json().active, false)

    const savedGateway = await app.inject({
      method: 'PUT',
      url: '/api/admin/payment-gateway',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        provider: 'zarinpal',
        enabled: true,
        merchantId: '123e4567-e89b-42d3-a456-426614174000',
      },
    })
    assert.equal(savedGateway.statusCode, 200)
    assert.equal(savedGateway.json().active, true)
    assert.equal(JSON.stringify(savedGateway.json()).includes('123e4567-e89b-42d3-a456-426614174000'), false)
    assert.equal(JSON.stringify(storedGateway.record?.value).includes('123e4567-e89b-42d3-a456-426614174000'), false)
    const savedValue = JSON.stringify(storedGateway.record?.value)
    pendingPayments = 1
    const changedGatewayWhilePending = await app.inject({
      method: 'PUT',
      url: '/api/admin/payment-gateway',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        provider: 'zarinpal',
        enabled: true,
        merchantId: '223e4567-e89b-42d3-a456-426614174000',
      },
    })
    assert.equal(changedGatewayWhilePending.statusCode, 400)
    assert.equal(JSON.stringify(storedGateway.record?.value), savedValue)
    pendingPayments = 0

    const genericSettings = await app.inject({
      method: 'GET',
      url: '/api/admin/settings',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(genericSettings.statusCode, 200)
    assert.equal(Object.prototype.hasOwnProperty.call(genericSettings.json(), 'payment.gateway'), false)
    const genericGatewayUpdate = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings/payment.gateway',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { value: { enabled: false } },
    })
    assert.equal(genericGatewayUpdate.statusCode, 400)
  } finally {
    await app.close()
  }
})
