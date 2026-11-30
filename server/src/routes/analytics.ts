import type { FastifyInstance } from 'fastify'
import { UserRole } from '@prisma/client'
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
}
