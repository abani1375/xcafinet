import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AppConfig } from '../config.js'
import { buildApp } from '../app.js'
import type { DatabaseClient } from '../db.js'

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

function createAnalyticsApp(role = 'ADMIN') {
  const savedPageViews: Array<{ visitorId: string; path: string }> = []
  const prisma = {
    $queryRaw: async (query: TemplateStringsArray) => {
      const sql = query.join('')
      if (sql.includes("date_trunc('day', o.")) {
        return [{ date: new Date().toISOString().slice(0, 10), orders: 2, completedOrders: 1, revenueRial: '4200' }]
      }
      if (sql.includes('SELECT o."status"::text')) return [{ status: 'COMPLETED', count: 1 }, { status: 'SUBMITTED', count: 1 }]
      if (sql.includes('WITH service_lines')) return [{ name: 'طراحی سایت', orders: 1, revenueRial: '2800' }]
      if (sql.includes('GROUP BY pd."mode"')) return [{ name: 'چاپ رنگی A4', orders: 1, revenueRial: '1400' }]
      if (sql.includes('WITH order_metrics')) {
        return [{ id: 'operator-id', name: 'اپراتور آزمون', completedOrders: 1, averageRating: 4.5, ratingCount: 2 }]
      }
      if (sql.includes('AS "amountRial"')) {
        return [{
          id: 'XC-0001',
          title: 'طراحی سایت',
          kind: 'service',
          amountRial: '2800',
          status: 'COMPLETED',
          createdAt: new Date(),
        }]
      }
      if (sql.includes('FROM "User"') && sql.includes('COUNT(*)::int AS "count"')) return [{ count: 3 }]
      if (sql.includes('date_trunc')) return [{ date: '2026-01-01', views: 3, visitors: 2 }]
      if (sql.includes('GROUP BY "path"')) return [{ path: '/catalog', views: 3, visitors: 2 }]
      return [{ views: 3, visitors: 2 }]
    },
    authSession: {
      findFirst: async () => ({ id: 'session-id', userId: 'user-id', user: { role } }),
    },
    pageView: {
      create: async ({ data }: { data: { visitorId: string; path: string } }) => {
        savedPageViews.push(data)
        return data
      },
    },
  } as unknown as DatabaseClient
  return buildApp({ config, prisma }).then((app) => ({ app, savedPageViews }))
}

test('public page-view endpoint stores only the random visitor id and normalized path', async () => {
  const { app, savedPageViews } = await createAnalyticsApp()
  const visitorId = 'c8c0c6b7-ff31-46cf-a916-7f6d590d517d'

  try {
    const response = await app.inject({
      method: 'POST',
      url: '/api/analytics/page-view',
      payload: { visitorId, path: '/catalog/123/' },
      headers: { 'user-agent': 'must-not-be-recorded', referer: 'https://example.test/private?token=secret' },
    })
    assert.equal(response.statusCode, 204)
    assert.deepEqual(savedPageViews, [{ visitorId, path: '/catalog/:id' }])
  } finally {
    await app.close()
  }
})

test('public page-view endpoint rejects full URLs and query-bearing paths', async () => {
  const { app, savedPageViews } = await createAnalyticsApp()

  try {
    const fullUrl = await app.inject({
      method: 'POST',
      url: '/api/analytics/page-view',
      payload: { visitorId: 'c8c0c6b7-ff31-46cf-a916-7f6d590d517d', path: 'https://example.test/catalog' },
    })
    const queryPath = await app.inject({
      method: 'POST',
      url: '/api/analytics/page-view',
      payload: { visitorId: 'c8c0c6b7-ff31-46cf-a916-7f6d590d517d', path: '/catalog?email=user@example.test' },
    })
    assert.equal(fullUrl.statusCode, 400)
    assert.equal(queryPath.statusCode, 400)
    assert.deepEqual(savedPageViews, [])
  } finally {
    await app.close()
  }
})

test('page-view report is admin-only and returns aggregated data without visitor identifiers', async () => {
  const { app: anonymousApp } = await createAnalyticsApp()
  try {
    const anonymous = await anonymousApp.inject({ method: 'GET', url: '/api/admin/analytics/page-views' })
    assert.equal(anonymous.statusCode, 401)
  } finally {
    await anonymousApp.close()
  }

  const { app: operatorApp } = await createAnalyticsApp('OPERATOR')
  try {
    const operatorToken = operatorApp.jwt.sign({ sub: 'user-id', sid: 'session-id' })
    const operator = await operatorApp.inject({
      method: 'GET',
      url: '/api/admin/analytics/page-views',
      headers: { authorization: `Bearer ${operatorToken}` },
    })
    assert.equal(operator.statusCode, 403)
  } finally {
    await operatorApp.close()
  }

  const { app: adminApp } = await createAnalyticsApp()
  try {
    const adminToken = adminApp.jwt.sign({ sub: 'user-id', sid: 'session-id' })
    const response = await adminApp.inject({
      method: 'GET',
      url: '/api/admin/analytics/page-views?from=2026-01-01&to=2026-01-01',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json(), {
      from: '2026-01-01',
      to: '2026-01-01',
      totalViews: 3,
      totalVisitors: 2,
      daily: [{ date: '2026-01-01', views: 3, visitors: 2 }],
      pages: [{ path: '/catalog', views: 3, visitors: 2 }],
    })
    assert.equal(JSON.stringify(response.json()).includes('visitorId'), false)
  } finally {
    await adminApp.close()
  }
})

test('admin report returns real order aggregates for the selected period and scope', async () => {
  const { app: anonymousApp } = await createAnalyticsApp()
  try {
    const anonymous = await anonymousApp.inject({ method: 'GET', url: '/api/admin/reports' })
    assert.equal(anonymous.statusCode, 401)
  } finally {
    await anonymousApp.close()
  }

  const { app: operatorApp } = await createAnalyticsApp('OPERATOR')
  try {
    const operatorToken = operatorApp.jwt.sign({ sub: 'user-id', sid: 'session-id' })
    const operator = await operatorApp.inject({
      method: 'GET',
      url: '/api/admin/reports',
      headers: { authorization: `Bearer ${operatorToken}` },
    })
    assert.equal(operator.statusCode, 403)
  } finally {
    await operatorApp.close()
  }

  const { app: adminApp } = await createAnalyticsApp()
  try {
    const adminToken = adminApp.jwt.sign({ sub: 'user-id', sid: 'session-id' })
    const response = await adminApp.inject({
      method: 'GET',
      url: '/api/admin/reports?period=month&scope=all',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    const invalidPeriod = await adminApp.inject({
      method: 'GET',
      url: '/api/admin/reports?period=year&scope=all',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    const printReport = await adminApp.inject({
      method: 'GET',
      url: '/api/admin/reports?period=week&scope=print',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(response.statusCode, 200)
    assert.equal(response.headers['cache-control'], 'no-store')
    assert.equal(invalidPeriod.statusCode, 400)
    assert.equal(printReport.statusCode, 200)
    const report = response.json()
    assert.equal(report.period, 'month')
    assert.equal(report.scope, 'all')
    assert.equal(report.totals.orderCount, 2)
    assert.equal(report.totals.revenueRial, '4200')
    assert.equal(report.totals.newUsers, 3)
    assert.equal(report.totals.completionRate, 50)
    assert.equal(report.trend.length, 7)
    assert.deepEqual(report.categories.map((row: { kind: string }) => row.kind), ['service', 'print'])
    assert.equal(report.operators[0].averageRating, 4.5)
    assert.equal(report.recentOrders[0].id, 'XC-0001')
    assert.equal(JSON.stringify(report).includes('نمونه'), false)
    assert.deepEqual(printReport.json().categories.map((row: { kind: string }) => row.kind), ['print'])
  } finally {
    await adminApp.close()
  }
})
