import type { FastifyInstance } from 'fastify'
import { Prisma, UserRole } from '@prisma/client'
import { z } from 'zod'
import { badRequest } from '../errors.js'

const pageViewSchema = z.object({
  visitorId: z.string().uuid(),
  path: z.string().trim().min(1).max(512),
}).strict()

const reportQuerySchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
}).strict()

const adminReportQuerySchema = z.object({
  period: z.enum(['week', 'month', 'quarter']).default('week'),
  scope: z.enum(['all', 'services', 'print']).default('all'),
}).strict()

function parseUtcDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`)
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw badRequest('بازهٔ زمانی معتبر نیست.')
  }
  return date
}

function normalizePath(value: string) {
  const containsControlCharacter = value.split('').some((character) => {
    const code = character.charCodeAt(0)
    return code < 0x20 || code === 0x7f
  })
  if (!value.startsWith('/') || value.startsWith('//') || /[?#\\]/.test(value) || containsControlCharacter) {
    throw badRequest('مسیر صفحه معتبر نیست.')
  }
  const segments = value.split('/').filter(Boolean)
  if (segments.some((segment) => segment === '.' || segment === '..'
    || !/^[\p{L}\p{N}_~.-]+$/u.test(segment))) {
    throw badRequest('مسیر صفحه معتبر نیست.')
  }
  const normalized = `/${segments.map((segment) => (
    /^[0-9]+$/.test(segment) || /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(segment) ? ':id' : segment
  )).join('/')}`
  if (normalized.length > 512) throw badRequest('مسیر صفحه معتبر نیست.')
  return normalized
}

type DailyRow = { date: string; views: number; visitors: number }
type PageRow = { path: string; views: number; visitors: number }
type TotalRow = { views: number; visitors: number }
type DailyOrderRow = { date: string; orders: number; completedOrders: number; revenueRial: string }
type StatusOrderRow = { status: string; count: number }
type CategoryOrderRow = { name: string; orders: number; revenueRial: string }
type OperatorReportRow = {
  id: string
  name: string
  completedOrders: number
  averageRating: number | null
  ratingCount: number
}
type RecentOrderRow = {
  id: string
  title: string
  kind: 'service' | 'print'
  amountRial: string
  status: string
  createdAt: Date
}

const dayMilliseconds = 24 * 60 * 60 * 1000
const weekDays = new Intl.DateTimeFormat('fa-IR', { weekday: 'short', timeZone: 'UTC' })
const compactDate = new Intl.DateTimeFormat('fa-IR', { day: 'numeric', month: 'short', timeZone: 'UTC' })

export function registerAnalyticsRoutes(app: FastifyInstance) {
  app.post('/api/analytics/page-view', { logLevel: 'silent' }, async (request, reply) => {
    const body = pageViewSchema.parse(request.body)
    const path = normalizePath(body.path)
    await app.prisma.pageView.create({ data: { visitorId: body.visitorId, path } })
    return reply.code(204).send()
  })

  app.get('/api/admin/analytics/page-views', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
    logLevel: 'silent',
  }, async (request) => {
    const query = reportQuerySchema.parse(request.query)
    const now = new Date()
    const to = query.to ? parseUtcDate(query.to) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const from = query.from
      ? parseUtcDate(query.from)
      : new Date(to.getTime() - 29 * 24 * 60 * 60 * 1000)
    if (from > to) throw badRequest('ابتدای بازه باید پیش از انتهای آن باشد.')
    if (to.getTime() - from.getTime() > 365 * 24 * 60 * 60 * 1000) {
      throw badRequest('بازهٔ گزارش نمی‌تواند بیش از یک سال باشد.')
    }
    const endExclusive = new Date(to.getTime() + 24 * 60 * 60 * 1000)

    const [daily, pages, totals] = await Promise.all([
      app.prisma.$queryRaw<DailyRow[]>`
        SELECT to_char(date_trunc('day', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
          COUNT(*)::int AS "views", COUNT(DISTINCT "visitorId")::int AS "visitors"
        FROM "PageView"
        WHERE "createdAt" >= ${from} AND "createdAt" < ${endExclusive}
        GROUP BY 1
        ORDER BY 1 ASC
      `,
      app.prisma.$queryRaw<PageRow[]>`
        SELECT "path", COUNT(*)::int AS "views", COUNT(DISTINCT "visitorId")::int AS "visitors"
        FROM "PageView"
        WHERE "createdAt" >= ${from} AND "createdAt" < ${endExclusive}
        GROUP BY "path"
        ORDER BY COUNT(*) DESC, "path" ASC
      `,
      app.prisma.$queryRaw<TotalRow[]>`
        SELECT COUNT(*)::int AS "views", COUNT(DISTINCT "visitorId")::int AS "visitors"
        FROM "PageView"
        WHERE "createdAt" >= ${from} AND "createdAt" < ${endExclusive}
      `,
    ])

    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      totalViews: totals[0]?.views ?? 0,
      totalVisitors: totals[0]?.visitors ?? 0,
      daily,
      pages,
    }
  })

  app.get('/api/admin/reports', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
    logLevel: 'silent',
  }, async (request, reply) => {
    const query = adminReportQuerySchema.parse(request.query)
    const days = query.period === 'week' ? 7 : query.period === 'month' ? 30 : 90
    const today = new Date()
    const to = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
    const from = new Date(to.getTime() - (days - 1) * dayMilliseconds)
    const endExclusive = new Date(to.getTime() + dayMilliseconds)
    const typeFilter = query.scope === 'services'
      ? Prisma.sql`AND o."type" IN ('SERVICE', 'ADDITIONAL')`
      : query.scope === 'print'
        ? Prisma.sql`AND o."type" = 'PRINT'`
        : Prisma.empty
    const serviceTypeFilter = query.scope === 'print'
      ? null
      : Prisma.sql`AND o."type" IN ('SERVICE', 'ADDITIONAL')`
    const printTypeFilter = query.scope === 'services'
      ? null
      : Prisma.sql`AND o."type" = 'PRINT'`
    const ratingTypeFilter = query.scope === 'services'
      ? Prisma.sql`AND rated_order."type" IN ('SERVICE', 'ADDITIONAL')`
      : query.scope === 'print'
        ? Prisma.sql`AND rated_order."type" = 'PRINT'`
        : Prisma.empty

    const [daily, statuses, users, services, print, operators, recentOrders] = await Promise.all([
      app.prisma.$queryRaw<DailyOrderRow[]>`
        SELECT to_char(date_trunc('day', o."createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD') AS "date",
          COUNT(*)::int AS "orders",
          COUNT(*) FILTER (WHERE o."status" = 'COMPLETED')::int AS "completedOrders",
          COALESCE(SUM(GREATEST(o."totalRial" - COALESCE(o."refundAmountRial", 0), 0))
            FILTER (WHERE o."paymentStatus" = 'SUCCEEDED'), 0)::text AS "revenueRial"
        FROM "Order" o
        WHERE o."createdAt" >= ${from} AND o."createdAt" < ${endExclusive}
          ${typeFilter}
        GROUP BY 1
        ORDER BY 1
      `,
      app.prisma.$queryRaw<StatusOrderRow[]>`
        SELECT o."status"::text AS "status", COUNT(*)::int AS "count"
        FROM "Order" o
        WHERE o."createdAt" >= ${from} AND o."createdAt" < ${endExclusive}
          ${typeFilter}
        GROUP BY o."status"
      `,
      app.prisma.$queryRaw<Array<{ count: number }>>`
        SELECT COUNT(*)::int AS "count"
        FROM "User"
        WHERE "createdAt" >= ${from} AND "createdAt" < ${endExclusive}
      `,
      serviceTypeFilter
        ? app.prisma.$queryRaw<CategoryOrderRow[]>`
          WITH service_lines AS (
            SELECT o."id", o."totalRial", o."refundAmountRial", o."paymentStatus",
              oi."serviceName" AS "name",
              oi."unitPriceRial" * oi."quantity" AS "lineRial",
              SUM(oi."unitPriceRial" * oi."quantity") OVER (PARTITION BY o."id") AS "orderItemsRial"
            FROM "Order" o
            JOIN "OrderItem" oi ON oi."orderId" = o."id"
            WHERE o."createdAt" >= ${from} AND o."createdAt" < ${endExclusive}
              ${serviceTypeFilter}
          )
          SELECT "name", COUNT(DISTINCT "id")::int AS "orders",
            COALESCE(ROUND(SUM(CASE WHEN "paymentStatus" = 'SUCCEEDED' AND "orderItemsRial" > 0
              THEN GREATEST("totalRial" - COALESCE("refundAmountRial", 0), 0)::numeric
                * "lineRial"::numeric / "orderItemsRial"
              ELSE 0 END)), 0)::text AS "revenueRial"
          FROM service_lines
          GROUP BY "name"
          ORDER BY "orders" DESC, "name" ASC
          LIMIT 8
        `
        : Promise.resolve([]),
      printTypeFilter
        ? app.prisma.$queryRaw<CategoryOrderRow[]>`
          SELECT CONCAT('چاپ ', CASE pd."mode" WHEN 'COLOR' THEN 'رنگی' ELSE 'سیاه‌وسفید' END,
              ' ', pd."paperSize"::text,
              CASE pd."sides" WHEN 'DOUBLE' THEN ' دورو' ELSE '' END) AS "name",
            COUNT(*)::int AS "orders",
            COALESCE(SUM(CASE WHEN o."paymentStatus" = 'SUCCEEDED'
              THEN GREATEST(o."totalRial" - COALESCE(o."refundAmountRial", 0), 0)
              ELSE 0 END), 0)::text AS "revenueRial"
          FROM "Order" o
          JOIN "PrintOrderDetails" pd ON pd."orderId" = o."id"
          WHERE o."createdAt" >= ${from} AND o."createdAt" < ${endExclusive}
            ${printTypeFilter}
          GROUP BY pd."mode", pd."paperSize", pd."sides"
          ORDER BY "orders" DESC, "name" ASC
          LIMIT 8
        `
        : Promise.resolve([]),
      app.prisma.$queryRaw<OperatorReportRow[]>`
        WITH order_metrics AS (
          SELECT o."operatorId", COUNT(*)::int AS "assignedOrders",
            COUNT(*) FILTER (WHERE o."status" = 'COMPLETED')::int AS "completedOrders"
          FROM "Order" o
          WHERE o."createdAt" >= ${from} AND o."createdAt" < ${endExclusive}
            AND o."operatorId" IS NOT NULL
            ${typeFilter}
          GROUP BY o."operatorId"
        ), rating_metrics AS (
          SELECT r."operatorId", COUNT(*)::int AS "ratingCount",
            ROUND(AVG(r."stars")::numeric, 1)::float8 AS "averageRating"
          FROM "OperatorRating" r
          JOIN "Order" rated_order ON rated_order."id" = r."orderId"
          WHERE r."createdAt" >= ${from} AND r."createdAt" < ${endExclusive}
            ${ratingTypeFilter}
          GROUP BY r."operatorId"
        )
        SELECT u."id", COALESCE(u."fullName", 'اپراتور بدون نام') AS "name",
          COALESCE(om."completedOrders", 0)::int AS "completedOrders",
          rm."averageRating", COALESCE(rm."ratingCount", 0)::int AS "ratingCount"
        FROM "User" u
        LEFT JOIN order_metrics om ON om."operatorId" = u."id"
        LEFT JOIN rating_metrics rm ON rm."operatorId" = u."id"
        WHERE u."role" = 'OPERATOR'
          AND (COALESCE(om."assignedOrders", 0) > 0 OR COALESCE(rm."ratingCount", 0) > 0)
        ORDER BY "completedOrders" DESC, "name" ASC
        LIMIT 5
      `,
      app.prisma.$queryRaw<RecentOrderRow[]>`
        SELECT o."orderNumber" AS "id",
          COALESCE(
            (SELECT oi."serviceName" FROM "OrderItem" oi
              WHERE oi."orderId" = o."id" ORDER BY oi."id" LIMIT 1),
            CASE WHEN pd."orderId" IS NOT NULL THEN CONCAT('چاپ ',
              CASE pd."mode" WHEN 'COLOR' THEN 'رنگی' ELSE 'سیاه‌وسفید' END,
              ' ', pd."paperSize"::text,
              CASE pd."sides" WHEN 'DOUBLE' THEN ' دورو' ELSE '' END)
            ELSE 'سفارش آنلاین' END
          ) AS "title",
          CASE WHEN o."type" = 'PRINT' THEN 'print' ELSE 'service' END AS "kind",
          o."totalRial"::text AS "amountRial",
          o."status"::text AS "status",
          o."createdAt" AS "createdAt"
        FROM "Order" o
        LEFT JOIN "PrintOrderDetails" pd ON pd."orderId" = o."id"
        WHERE o."createdAt" >= ${from} AND o."createdAt" < ${endExclusive}
          ${typeFilter}
        ORDER BY o."createdAt" DESC
        LIMIT 8
      `,
    ])

    const dailyByDate = new Map(daily.map((row) => [row.date, row]))
    const trend = Array.from({ length: 7 }, (_, index) => {
      const startOffset = Math.floor(index * days / 7)
      const endOffset = Math.floor((index + 1) * days / 7)
      const bucketStart = new Date(from.getTime() + startOffset * dayMilliseconds)
      const bucketEnd = new Date(from.getTime() + endOffset * dayMilliseconds)
      const bucketLastDay = new Date(bucketEnd.getTime() - dayMilliseconds)
      let orders = 0
      let revenueRial = 0n
      for (let offset = startOffset; offset < endOffset; offset += 1) {
        const date = new Date(from.getTime() + offset * dayMilliseconds).toISOString().slice(0, 10)
        const row = dailyByDate.get(date)
        orders += row?.orders ?? 0
        revenueRial += BigInt(row?.revenueRial ?? '0')
      }
      const label = query.period === 'week'
        ? weekDays.format(bucketStart)
        : `${compactDate.format(bucketStart)}–${compactDate.format(bucketLastDay)}`
      return { label, orders, revenueRial: revenueRial.toString() }
    })
    const orderCount = daily.reduce((total, row) => total + row.orders, 0)
    const completedOrderCount = daily.reduce((total, row) => total + row.completedOrders, 0)
    const revenueRial = daily.reduce((total, row) => total + BigInt(row.revenueRial), 0n)

    reply.header('Cache-Control', 'no-store')
    return {
      period: query.period,
      scope: query.scope,
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      sampledAt: new Date().toISOString(),
      totals: {
        orderCount,
        revenueRial: revenueRial.toString(),
        newUsers: users[0]?.count ?? 0,
        completionRate: orderCount > 0 ? Math.round(completedOrderCount / orderCount * 100) : 0,
      },
      trend,
      statuses,
      categories: [...services.map((row) => ({ ...row, kind: 'service' as const })),
        ...print.map((row) => ({ ...row, kind: 'print' as const }))],
      operators,
      recentOrders,
    }
  })
}
