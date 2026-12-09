import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { AppConfig } from './config.js'
import { buildApp } from './app.js'
import type { DatabaseClient } from './db.js'

test('builds the API with health and catalog routes registered', async (t) => {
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
  const storedMessaging: { record: { key: string; value: unknown; updatedAt: Date } | null } = { record: null }
  const storedSeo: { record: { key: string; value: unknown; updatedAt: Date } | null } = { record: null }
  const servicePaymentId = '523e4567-e89b-42d3-a456-426614174000'
  const joinTestConversationId = '823e4567-e89b-42d3-a456-426614174000'
  const additionalServiceConversationId = '923e4567-e89b-42d3-a456-426614174000'
  const manyFileConversationId = 'a23e4567-e89b-42d3-a456-426614174000'
  const customerExitConversationId = 'd23e4567-e89b-42d3-a456-426614174000'
  const lockedStaffConversationId = 'e23e4567-e89b-42d3-a456-426614174000'
  const registeredOperatorId = '723e4567-e89b-42d3-a456-426614174000'
  const manyMessageFileIds = [
    'b23e4567-e89b-42d3-a456-426614174001',
    'b23e4567-e89b-42d3-a456-426614174002',
    'b23e4567-e89b-42d3-a456-426614174003',
    'b23e4567-e89b-42d3-a456-426614174004',
    'b23e4567-e89b-42d3-a456-426614174005',
    'b23e4567-e89b-42d3-a456-426614174006',
  ]
  const additionalServiceId = '323e4567-e89b-42d3-a456-426614174000'
  const processingCancellationOrderId = '423e4567-e89b-42d3-a456-426614174000'
  const processingCancellationOrder: Record<string, unknown> = {
    id: processingCancellationOrderId,
    orderNumber: 'XC-PROCESSING-CANCEL',
    type: 'SERVICE',
    status: 'PROCESSING',
    paymentStatus: 'SUCCEEDED',
    paymentMethod: 'CARD',
    totalRial: 101n,
    customerId: 'customer-1',
    operatorId: 'operator-1',
    createdAt: new Date('2026-01-03T00:00:00.000Z'),
  }
  const servicePayment = {
    id: servicePaymentId,
    userId: 'customer-1',
    purpose: 'ORDER',
    orderId: '623e4567-e89b-42d3-a456-426614174000',
    order: { type: 'SERVICE' },
    amountRial: 10_000n,
    status: 'SUCCEEDED',
    refId: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  }
  let createdOperator: { phone: string; email?: string; fullName: string; role: string } | null = null
  let pendingPayments = 0
  let createdOrderCount = 0
  let lastOrderScope: Record<string, unknown> | null = null
  let lastOperatorQueueScope: Record<string, unknown> | null = null
  let lastConversationInclude: unknown = null
  let chatConversationRows: Record<string, unknown>[] = []
  const systemChatRooms = new Map<string, { id: string }>()
  const systemChatParticipants = new Set<string>()
  const customerExitState: { at: Date | null } = { at: null }
  let customerExitConversationStatus = 'OPEN'
  let linkedMessageFileCount = 0
  let orderOperatorId: string | null = null
  let conversationOperatorId: string | null = null
  let paymentStatusAfterFailure: string | null = null
  const createdAdditionalOrderData: { value: Record<string, unknown> | null } = { value: null }
  let cancellationWalletBalance = 0n
  let cancellationWalletTransaction: Record<string, unknown> | null = null
  const prisma = {
    $queryRaw: async () => 1,
    $transaction: async (operations: Promise<unknown>[] | ((tx: unknown) => Promise<unknown>)) => (
      typeof operations === 'function' ? operations(prisma) : Promise.all(operations)
    ),
    serviceCategory: { findMany: async () => [] },
    service: {
      findMany: async () => [{
        id: additionalServiceId,
        isActive: true,
        name: 'خدمت آزمایشی',
        description: '',
        priceRial: 10_000n,
        category: { name: 'آزمایشی' },
      }],
      findFirst: async () => ({
        id: additionalServiceId,
        name: 'خدمت آزمایشی',
        description: '',
        priceRial: 10_000n,
        category: { name: 'آزمایشی' },
      }),
    },
    order: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        createdOrderCount += 1
        if (data.type === 'ADDITIONAL') {
          createdAdditionalOrderData.value = data
          return {
            id: 'additional-order-1',
            orderNumber: data.orderNumber,
            type: 'ADDITIONAL',
            status: 'AWAITING_PAYMENT',
            paymentStatus: 'PENDING',
            paymentMethod: 'CARD',
            totalRial: data.totalRial,
            createdAt: new Date('2026-01-02T00:00:00.000Z'),
          }
        }
        return { id: 'order-1' }
      },
      findMany: async ({ where }: { where: Record<string, unknown> }) => {
        lastOrderScope = where
        return []
      },
      findUnique: async ({ where }: { where: { id: string } }) => (
        where.id === processingCancellationOrderId ? processingCancellationOrder : null
      ),
      findUniqueOrThrow: async ({ where }: { where: { id: string } }) => {
        assert.equal(where.id, processingCancellationOrderId)
        return processingCancellationOrder
      },
      updateMany: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        if (where.id !== processingCancellationOrderId) return { count: 0 }
        Object.assign(processingCancellationOrder, data)
        return { count: 1 }
      },
      count: async () => 0,
    },
    wallet: {
      upsert: async ({ update }: { update: { balanceRial?: { increment?: bigint } } }) => {
        cancellationWalletBalance += update.balanceRial?.increment ?? 0n
        return { id: 'wallet-1', balanceRial: cancellationWalletBalance }
      },
    },
    walletTransaction: {
      create: async ({ data }: { data: Record<string, unknown> }) => {
        cancellationWalletTransaction = data
        return { id: 'wallet-transaction-1' }
      },
    },
    fileAsset: {
      findMany: async ({ where }: { where: { id: { in: string[] } } }) => where.id.in.map((id) => ({ id })),
      updateMany: async ({ where }: { where: { id: { in: string[] } } }) => {
        linkedMessageFileCount = where.id.in.length
        return { count: linkedMessageFileCount }
      },
    },
    message: {
      create: async () => ({
        id: 'c23e4567-e89b-42d3-a456-426614174000',
        body: '',
        attachments: [],
        sender: { id: 'customer-1', role: 'CUSTOMER', fullName: 'کاربر آزمایشی' },
        replyTo: null,
      }),
    },
    conversation: {
      upsert: async ({ where, create }: {
        where: { systemKey: string }
        create: { type: string; participants: { create: Array<{ userId: string }> } }
      }) => {
        let room = systemChatRooms.get(where.systemKey)
        if (!room) {
          room = { id: `system-room-${systemChatRooms.size + 1}` }
          systemChatRooms.set(where.systemKey, room)
          create.participants.create.forEach(({ userId }) => systemChatParticipants.add(`${room!.id}:${userId}`))
        }
        return room
      },
      findMany: async ({ where, include }: { where: Record<string, unknown>; include?: unknown }) => {
        if ('systemKey' in where) return [...systemChatRooms.values()]
        lastOperatorQueueScope = where
        lastConversationInclude = include
        return chatConversationRows
      },
      findUnique: async ({ where }: { where: { id: string } }) => where.id === joinTestConversationId
        ? { id: joinTestConversationId, type: 'CUSTOMER_SUPPORT', order: { operatorId: orderOperatorId } }
        : where.id === manyFileConversationId
          ? { id: manyFileConversationId, type: 'CUSTOMER_SUPPORT', status: 'OPEN', operatorId: 'operator-1' }
        : where.id === customerExitConversationId
          ? {
            id: customerExitConversationId,
            type: 'CUSTOMER_SUPPORT',
            status: customerExitConversationStatus,
            operatorId: 'operator-1',
            order: null,
          }
        : where.id === lockedStaffConversationId
          ? {
            id: lockedStaffConversationId,
            type: 'COLLEAGUE',
            status: 'OPEN',
            operatorId: null,
            order: null,
          }
        : where.id === additionalServiceConversationId
          ? {
            id: additionalServiceConversationId,
            type: 'CUSTOMER_SUPPORT',
            status: 'OPEN',
            operatorId: 'operator-1',
            order: {
              id: 'parent-order-1',
              customerId: 'customer-1',
              operatorId: 'operator-1',
              status: 'PROCESSING',
              paymentStatus: 'SUCCEEDED',
            },
          }
        : null,
      updateMany: async ({ where, data }: { where: { id: string }; data: { operatorId: string } }) => {
        if (where.id !== joinTestConversationId || (conversationOperatorId !== null && conversationOperatorId !== data.operatorId)) {
          return { count: 0 }
        }
        conversationOperatorId = data.operatorId
        return { count: 1 }
      },
      update: async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
        if (where.id !== customerExitConversationId) return {}
        if ('customerExitAt' in data) {
          customerExitState.at = data.customerExitAt instanceof Date ? data.customerExitAt : null
        }
        if (typeof data.status === 'string') customerExitConversationStatus = data.status
        return { id: where.id, customerExitAt: customerExitState.at, status: customerExitConversationStatus }
      },
    },
    conversationParticipant: {
      deleteMany: async () => ({ count: 0 }),
      createMany: async ({ data }: { data: Array<{ conversationId: string; userId: string }> }) => {
        data.forEach(({ conversationId, userId }) => systemChatParticipants.add(`${conversationId}:${userId}`))
        return { count: data.length }
      },
      upsert: async ({ create }: { create: { conversationId: string; userId: string } }) => create,
      findUnique: async ({ where }: { where: { conversationId_userId: { conversationId: string; userId: string } } }) => (
        [manyFileConversationId, customerExitConversationId, lockedStaffConversationId].includes(where.conversationId_userId.conversationId)
          ? { userId: where.conversationId_userId.userId }
          : null
      ),
    },
    user: {
      findMany: async () => [
        { id: 'admin-1', role: 'ADMIN' },
        { id: 'operator-1', role: 'OPERATOR' },
        ...(createdOperator ? [{ id: registeredOperatorId, role: 'OPERATOR' }] : []),
      ],
      create: async ({ data }: { data: { phone: string; email?: string; fullName: string; role: string } }) => {
        createdOperator = data
        return {
          id: registeredOperatorId,
          ...data,
          isActive: true,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        }
      },
    },
    adminSetting: {
      findUnique: async ({ where }: { where: { key: string } }) => where.key === 'payment.gateway'
        ? storedGateway.record
        : where.key === 'auth.messaging' ? storedMessaging.record
          : where.key === 'site.seo' ? storedSeo.record : null,
      findMany: async ({ where }: { where?: { key?: { notIn?: string[] } } } = {}) => (
        [storedGateway.record, storedMessaging.record, storedSeo.record].filter((record) => (
          record && !where?.key?.notIn?.includes(record.key)
        ))
      ),
      upsert: async ({ create, update }: { create: { key: string; value: unknown }; update: { value: unknown } }) => {
        const record = { key: create.key, value: update.value, updatedAt: new Date() }
        if (create.key === 'payment.gateway') storedGateway.record = record
        if (create.key === 'auth.messaging') storedMessaging.record = record
        if (create.key === 'site.seo') storedSeo.record = record
        return record
      },
    },
    payment: {
      count: async () => pendingPayments,
      findUnique: async ({ where }: { where: { id?: string } }) => where.id === servicePaymentId ? servicePayment : null,
      create: async ({ data }: { data: { idempotencyKey: string } }) => ({
        id: 'payment-1',
        ...data,
        status: 'PENDING',
      }),
      updateMany: async ({ data }: { data: { status: string } }) => {
        paymentStatusAfterFailure = data.status
        return { count: 1 }
      },
    },
    authSession: {
      findFirst: async ({ where }: { where: { userId: string } }) => ({
        id: 'session-1',
        userId: where.userId,
        user: { role: where.userId === 'customer-1' ? 'CUSTOMER' : where.userId === 'operator-1' ? 'OPERATOR' : 'ADMIN' },
      }),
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
    const unauthorizedSecurityStatus = await app.inject({ method: 'GET', url: '/api/admin/security-status' })
    const adminSecurityStatus = await app.inject({
      method: 'GET',
      url: '/api/admin/security-status',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    const unauthorizedServerStatus = await app.inject({ method: 'GET', url: '/api/admin/server-status' })
    const adminServerStatus = await app.inject({
      method: 'GET',
      url: '/api/admin/server-status',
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
    assert.equal(unauthorizedSecurityStatus.statusCode, 401)
    assert.equal(adminSecurityStatus.statusCode, 200)
    assert.equal(adminSecurityStatus.headers['cache-control'], 'no-store')
    assert.ok(adminSecurityStatus.json().features.some((feature: { id: string }) => feature.id === 'rate-limit'))
    assert.equal(unauthorizedServerStatus.statusCode, 401)
    assert.equal(adminServerStatus.statusCode, 200)
    assert.equal(adminServerStatus.headers['cache-control'], 'no-store')
    assert.ok(adminServerStatus.json().cpu.availableCores > 0)
    assert.ok(adminServerStatus.json().memory.totalBytes > 0)
    assert.ok(adminServerStatus.json().cpu.usagePercent === null
      || (adminServerStatus.json().cpu.usagePercent >= 0 && adminServerStatus.json().cpu.usagePercent <= 100))
    assert.equal(typeof adminServerStatus.json().storage.root.available, 'boolean')
    assert.equal(typeof adminServerStatus.json().network.available, 'boolean')
    assert.deepEqual(adminIntegrationStatus.json(), {
      payment: { provider: 'zarinpal', configured: false, enabled: false },
      sms: { driver: 'disabled', configured: false },
      email: { driver: 'disabled', configured: false },
    })
    assert.equal(gatewayStatus.statusCode, 200)
    assert.equal(gatewayStatus.json().active, false)

    const operatorResponse = await app.inject({
      method: 'POST',
      url: '/api/admin/operators',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        fullName: 'اپراتور آزمایشی',
        phone: '09103584838',
        email: 'Operator@Example.COM',
      },
    })
    assert.equal(operatorResponse.statusCode, 201)
    assert.equal(operatorResponse.json().role, 'OPERATOR')
    assert.equal(operatorResponse.json().email, 'operator@example.com')
    assert.deepEqual(createdOperator, {
      fullName: 'اپراتور آزمایشی',
      phone: '+989103584838',
      email: 'operator@example.com',
      role: 'OPERATOR',
    })
    const teamRoom = systemChatRooms.get('staff:colleague-team')
    const newOperatorManagerRoom = systemChatRooms.get(`staff:manager:${registeredOperatorId}`)
    assert.ok(teamRoom)
    assert.ok(newOperatorManagerRoom)
    assert.ok(systemChatParticipants.has(`${teamRoom.id}:${registeredOperatorId}`))
    assert.ok(systemChatParticipants.has(`${newOperatorManagerRoom.id}:${registeredOperatorId}`))
    assert.ok(systemChatParticipants.has(`${newOperatorManagerRoom.id}:admin-1`))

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
    assert.equal(Object.prototype.hasOwnProperty.call(genericSettings.json(), 'auth.messaging'), false)
    assert.equal(Object.prototype.hasOwnProperty.call(genericSettings.json(), 'site.seo'), false)
    const genericGatewayUpdate = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings/payment.gateway',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { value: { enabled: false } },
    })
    assert.equal(genericGatewayUpdate.statusCode, 400)
    const genericMessagingUpdate = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings/auth.messaging',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { value: { enabled: false } },
    })
    assert.equal(genericMessagingUpdate.statusCode, 400)
    const publicSeo = await app.inject({ method: 'GET', url: '/api/site-seo' })
    assert.equal(publicSeo.statusCode, 200)
    assert.equal(publicSeo.json().pages.length, 5)
    assert.ok(publicSeo.json().pages.every((page: { indexable: boolean }) => !page.indexable))
    const robotsTxt = await app.inject({ method: 'GET', url: '/robots.txt' })
    assert.equal(robotsTxt.statusCode, 200)
    assert.match(robotsTxt.headers['content-type'] ?? '', /text\/plain/)
    assert.match(robotsTxt.body, /Disallow: \//)
    const sitemap = await app.inject({ method: 'GET', url: '/sitemap.xml' })
    assert.equal(sitemap.statusCode, 200)
    assert.match(sitemap.headers['content-type'] ?? '', /application\/xml/)
    assert.doesNotMatch(sitemap.body, /<url>/)

    const unauthorizedSeo = await app.inject({ method: 'GET', url: '/api/admin/seo-settings' })
    assert.equal(unauthorizedSeo.statusCode, 401)
    const adminSeo = await app.inject({
      method: 'GET',
      url: '/api/admin/seo-settings',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(adminSeo.statusCode, 200)
    const seoSettings = adminSeo.json() as {
      pages: Array<{ id: string; title: string; description: string; focusKeyword: string; canonical: string; indexable: boolean; socialTitle: string; socialDescription: string }>
      robotsText: string
      keywords: string[]
    }
    seoSettings.pages[0].title = 'عنوان سئوی واقعی برای صفحهٔ اصلی کافی‌نت ایکس'
    seoSettings.pages[0].indexable = true
    seoSettings.robotsText = 'User-agent: *\nDisallow: /'
    seoSettings.keywords = ['کافی‌نت اصفهان']
    const seoUpdatePayload = {
      pages: seoSettings.pages.map(({ id, title, description, focusKeyword, canonical, indexable, socialTitle, socialDescription }) => ({
        id,
        title,
        description,
        focusKeyword,
        canonical,
        indexable,
        socialTitle,
        socialDescription,
      })),
      robotsText: seoSettings.robotsText,
      keywords: seoSettings.keywords,
    }
    const savedSeo = await app.inject({
      method: 'PUT',
      url: '/api/admin/seo-settings',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: seoUpdatePayload,
    })
    assert.equal(savedSeo.statusCode, 200)
    assert.equal(savedSeo.json().pages[0].title, seoSettings.pages[0].title)
    assert.equal(storedSeo.record?.key, 'site.seo')
    const liveSitemap = await app.inject({ method: 'GET', url: '/sitemap.xml' })
    assert.match(liveSitemap.body, /https:\/\/xcafinet\.ir\//)

    const invalidSeo = await app.inject({
      method: 'PUT',
      url: '/api/admin/seo-settings',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { ...seoUpdatePayload, pages: seoUpdatePayload.pages.map((page, index) => index === 0 ? { ...page, canonical: 'https://evil.example/' } : page) },
    })
    assert.equal(invalidSeo.statusCode, 400)
    const genericSeoUpdate = await app.inject({
      method: 'PUT',
      url: '/api/admin/settings/site.seo',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { value: { robotsText: 'Allow: /' } },
    })
    assert.equal(genericSeoUpdate.statusCode, 400)

    const customerToken = app.jwt.sign({ sub: 'customer-1', sid: 'session-1' })
    const operatorToken = app.jwt.sign({ sub: 'operator-1', sid: 'session-1' })
    const processingCancellation = await app.inject({
      method: 'PATCH',
      url: `/api/orders/${processingCancellationOrderId}/status`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { status: 'CANCELLED' },
    })
    assert.equal(processingCancellation.statusCode, 200)
    assert.equal(processingCancellation.json().status, 'CANCELLED')
    assert.equal(processingCancellation.json().cancellationFeeRial, '35')
    assert.equal(processingCancellation.json().refundAmountRial, '66')
    assert.equal(cancellationWalletBalance, 66n)
    assert.deepEqual(cancellationWalletTransaction, {
      walletId: 'wallet-1',
      orderId: processingCancellationOrderId,
      amountRial: 66n,
      balanceAfterRial: 66n,
      type: 'REFUND',
      description: 'انصراف از خدمت پس از کسر ۳۵٪ خسارت',
      referenceKey: `order-cancellation-refund:${processingCancellationOrderId}`,
    })

    const operatorQueue = await app.inject({
      method: 'GET',
      url: '/api/operator/chat/queue',
      headers: { authorization: `Bearer ${operatorToken}` },
    })
    assert.equal(operatorQueue.statusCode, 200)
    assert.deepEqual(lastOperatorQueueScope, {
      type: 'CUSTOMER_SUPPORT',
      status: 'OPEN',
      operatorId: null,
      OR: [
        { orderId: null },
        { order: { is: { operatorId: null } } },
        { order: { is: { operatorId: 'operator-1' } } },
      ],
    })

    chatConversationRows = [{
      id: manyFileConversationId,
      type: 'CUSTOMER_SUPPORT',
      status: 'OPEN',
      operatorId: 'operator-1',
      orderId: null,
      customerExitAt: new Date('2026-12-01T18:00:00.000Z'),
      order: null,
      createdAt: new Date('2026-01-03T00:00:00.000Z'),
      updatedAt: new Date('2026-01-03T00:00:00.000Z'),
      participants: [{
        userId: 'customer-1',
        user: {
          id: 'customer-1',
          role: 'CUSTOMER',
          fullName: 'کاربر آزمایشی',
          phone: '+989123456789',
          email: 'customer@example.com',
          nationalCode: '1234567890',
          birthDate: new Date('1990-02-03T00:00:00.000Z'),
          gender: 'FEMALE',
          address: 'نشانی آزمایشی',
          postalCode: '1234567890',
        },
      }],
      messages: [],
    }]
    const operatorConversations = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { authorization: `Bearer ${operatorToken}` },
    })
    assert.equal(operatorConversations.statusCode, 200)
    assert.equal(operatorConversations.headers['x-ratelimit-limit'], '600')
    assert.equal(operatorConversations.json()[0].customerExitAt, '2026-12-01T18:00:00.000Z')
    const operatorCustomer = operatorConversations.json()[0].participants[0].user
    assert.equal(operatorCustomer.phone, '+989123456789')
    assert.equal(operatorCustomer.email, 'customer@example.com')
    assert.equal(operatorCustomer.nationalCode, '1234567890')
    assert.equal(operatorCustomer.address, 'نشانی آزمایشی')
    assert.equal(JSON.stringify(lastConversationInclude).includes('"postalCode":true'), true)

    const customerConversations = await app.inject({
      method: 'GET',
      url: '/api/chat/conversations',
      headers: { authorization: `Bearer ${customerToken}` },
    })
    assert.equal(customerConversations.statusCode, 200)
    assert.deepEqual(customerConversations.json()[0].participants[0].user, {
      id: 'customer-1',
      role: 'CUSTOMER',
      fullName: 'کاربر آزمایشی',
    })

    const messageWithManyFiles = await app.inject({
      method: 'POST',
      url: `/api/chat/conversations/${manyFileConversationId}/messages`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { fileIds: manyMessageFileIds },
    })
    assert.equal(messageWithManyFiles.statusCode, 201)
    assert.equal(linkedMessageFileCount, 6)

    const customerExit = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${customerExitConversationId}/customer-presence`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { active: false },
    })
    assert.equal(customerExit.statusCode, 200)
    assert.ok(customerExitState.at instanceof Date)
    assert.ok(customerExit.json().customerExitAt)

    const customerMessageCancelsExitTimer = await app.inject({
      method: 'POST',
      url: `/api/chat/conversations/${customerExitConversationId}/messages`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { body: 'بازگشتم' },
    })
    assert.equal(customerMessageCancelsExitTimer.statusCode, 201)
    assert.equal(customerExitState.at, null)

    const customerReopensConversation = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${customerExitConversationId}/customer-presence`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { active: true },
    })
    assert.equal(customerReopensConversation.statusCode, 200)
    assert.equal(customerExitState.at, null)
    assert.equal(customerReopensConversation.json().customerExitAt, null)

    const operatorDefersConversation = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${customerExitConversationId}/status`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { status: 'DEFERRED' },
    })
    assert.equal(operatorDefersConversation.statusCode, 200)
    assert.equal(customerExitConversationStatus, 'DEFERRED')
    assert.equal(customerExitState.at, null)

    const adminCannotChangeFixedStaffChat = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${lockedStaffConversationId}/status`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { status: 'CLOSED' },
    })
    assert.equal(adminCannotChangeFixedStaffChat.statusCode, 403)

    const customerExitsDeferredConversation = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${customerExitConversationId}/customer-presence`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { active: false },
    })
    assert.equal(customerExitsDeferredConversation.statusCode, 200)
    assert.equal(customerExitsDeferredConversation.json().customerExitAt, null)

    const customerCannotCloseConversation = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${customerExitConversationId}/status`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { status: 'CLOSED' },
    })
    assert.equal(customerCannotCloseConversation.statusCode, 403)

    const operatorCannotSetCustomerPresence = await app.inject({
      method: 'PATCH',
      url: `/api/chat/conversations/${customerExitConversationId}/customer-presence`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { active: false },
    })
    assert.equal(operatorCannotSetCustomerPresence.statusCode, 403)

    const joinUnassignedOrderConversation = await app.inject({
      method: 'POST',
      url: `/api/chat/conversations/${joinTestConversationId}/join`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: {},
    })
    assert.equal(joinUnassignedOrderConversation.statusCode, 200)
    assert.deepEqual(joinUnassignedOrderConversation.json(), { id: joinTestConversationId, joined: true })
    assert.equal(conversationOperatorId, 'operator-1')

    orderOperatorId = 'operator-2'
    const joinConversationAssignedToAnotherOperator = await app.inject({
      method: 'POST',
      url: `/api/chat/conversations/${joinTestConversationId}/join`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: {},
    })
    assert.equal(joinConversationAssignedToAnotherOperator.statusCode, 403)
    assert.equal(joinConversationAssignedToAnotherOperator.json().error.message, 'این گفت‌وگو به اپراتور دیگری اختصاص دارد.')

    const additionalOrder = await app.inject({
      method: 'POST',
      url: `/api/chat/conversations/${additionalServiceConversationId}/additional-orders`,
      headers: { authorization: `Bearer ${operatorToken}` },
      payload: { serviceId: additionalServiceId },
    })
    assert.equal(additionalOrder.statusCode, 201)
    assert.equal(additionalOrder.json().type, 'ADDITIONAL')
    assert.equal(additionalOrder.json().status, 'AWAITING_PAYMENT')
    assert.equal(additionalOrder.json().paymentMethod, 'CARD')
    assert.equal(additionalOrder.json().totalRial, '10000')
    const savedAdditionalOrderData = createdAdditionalOrderData.value
    if (savedAdditionalOrderData === null) throw new Error('The additional service order was not created.')
    const { orderNumber: additionalOrderNumber, ...additionalOrderData } = savedAdditionalOrderData
    assert.equal(typeof additionalOrderNumber, 'string')
    assert.deepEqual(additionalOrderData, {
      customerId: 'customer-1',
      operatorId: 'operator-1',
      parentOrderId: 'parent-order-1',
      type: 'ADDITIONAL',
      status: 'AWAITING_PAYMENT',
      paymentStatus: 'PENDING',
      paymentMethod: 'CARD',
      totalRial: 10_000n,
      items: {
        create: [{
          serviceId: additionalServiceId,
          categoryName: 'آزمایشی',
          serviceName: 'خدمت آزمایشی',
          description: '',
          unitPriceRial: 10_000n,
          quantity: 1,
        }],
      },
    })
    const customerAdditionalOrder = await app.inject({
      method: 'POST',
      url: `/api/chat/conversations/${additionalServiceConversationId}/additional-orders`,
      headers: { authorization: `Bearer ${customerToken}` },
      payload: { serviceId: additionalServiceId },
    })
    assert.equal(customerAdditionalOrder.statusCode, 403)
    assert.equal(createdOrderCount, 1)

    const servicePaymentStatus = await app.inject({
      method: 'GET',
      url: `/api/payments/${servicePaymentId}`,
      headers: { authorization: `Bearer ${customerToken}` },
    })
    assert.equal(servicePaymentStatus.statusCode, 200)
    assert.equal(servicePaymentStatus.json().orderId, servicePayment.orderId)
    assert.equal(servicePaymentStatus.json().orderType, 'SERVICE')

    const customerOrders = await app.inject({
      method: 'GET',
      url: '/api/orders',
      headers: { authorization: `Bearer ${customerToken}` },
    })
    assert.equal(customerOrders.statusCode, 200)
    assert.deepEqual(lastOrderScope, { customerId: 'customer-1' })

    const adminOrders = await app.inject({
      method: 'GET',
      url: '/api/orders',
      headers: { authorization: `Bearer ${adminToken}` },
    })
    assert.equal(adminOrders.statusCode, 200)
    assert.deepEqual(lastOrderScope, {})

    const legacyCardOrder = await app.inject({
      method: 'POST',
      url: '/api/orders',
      headers: { authorization: `Bearer ${customerToken}` },
      payload: {
        paymentMethod: 'CARD',
        items: [{ serviceId: '323e4567-e89b-42d3-a456-426614174000', quantity: 1 }],
      },
    })
    assert.equal(legacyCardOrder.statusCode, 400)
    assert.equal(createdOrderCount, 1)

    t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
      errors: { code: -9, validations: { 'metadata.mobile': ['invalid'] } },
    }), { status: 422 }))
    const rejectedCheckout = await app.inject({
      method: 'POST',
      url: '/api/payments/order-checkout',
      headers: { authorization: `Bearer ${customerToken}` },
      payload: {
        items: [{ serviceId: '323e4567-e89b-42d3-a456-426614174000', quantity: 1 }],
        idempotencyKey: 'checkout-test-key-0001',
      },
    })
    assert.equal(rejectedCheckout.statusCode, 503)
    assert.equal(rejectedCheckout.json().error.code, 'PAYMENT_PROVIDER_ERROR')
    assert.equal(createdOrderCount, 1)
    assert.equal(paymentStatusAfterFailure, 'FAILED')
  } finally {
    await app.close()
  }
})
