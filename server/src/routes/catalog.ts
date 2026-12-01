import { UserRole } from '@prisma/client'
import { Prisma } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { badRequest, notFound } from '../errors.js'

const moneyRial = z.string().regex(/^\d{1,15}$/).transform((value) => BigInt(value))
const categorySchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(1000).default(''),
  icon: z.string().trim().max(20_000).optional(),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  isActive: z.boolean().default(true),
}).strict()
const serviceSchema = z.object({
  categoryId: z.string().uuid(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).default(''),
  priceRial: moneyRial,
  icon: z.string().trim().max(20_000).optional(),
  isActive: z.boolean().default(true),
}).strict()
const eventSchema = z.object({
  title: z.string().trim().min(2).max(160),
  startAt: z.iso.datetime(),
  endAt: z.iso.datetime(),
  categoryId: z.string().uuid().optional(),
  serviceId: z.string().uuid().optional(),
  isPublished: z.boolean().default(true),
}).strict()
const printPriceSchema = z.object({
  mode: z.enum(['BLACK_AND_WHITE', 'COLOR']),
  paperSize: z.enum(['A3', 'A4', 'A5']),
  oneSidedTextRial: moneyRial,
  twoSidedTextRial: moneyRial,
  oneSidedImageRial: moneyRial,
  twoSidedImageRial: moneyRial,
  oneSidedCombinedRial: moneyRial,
  twoSidedCombinedRial: moneyRial,
}).strict()

export function registerCatalogRoutes(app: FastifyInstance) {
  app.get('/api/catalog', async () => {
    const categories = await app.prisma.serviceCategory.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        services: { where: { isActive: true }, orderBy: { name: 'asc' } },
      },
    })
    return categories.map((category) => ({
      ...category,
      services: category.services.map((service) => ({ ...service, priceRial: service.priceRial.toString() })),
    }))
  })

  app.get('/api/events', async () => app.prisma.event.findMany({
    where: { isPublished: true, endAt: { gte: new Date() } },
    include: { category: { select: { id: true, name: true } }, service: { select: { id: true, name: true } } },
    orderBy: { startAt: 'asc' },
  }))

  app.get('/api/site-settings', async () => {
    const keys = ['site.contactInfo', 'site.socialNetworks', 'site.style', 'site.supportPageCode', 'site.colleagueChatSettings']
    const settings = await app.prisma.adminSetting.findMany({
      where: { key: { in: keys } },
      select: { key: true, value: true },
    })
    return Object.fromEntries(settings.map(({ key, value }) => [key, value]))
  })

  app.get('/api/print-prices', async () => {
    const prices = await app.prisma.printPrice.findMany({ orderBy: [{ mode: 'asc' }, { paperSize: 'asc' }] })
    return prices.map((price) => Object.fromEntries(
      Object.entries(price).map(([key, value]) => [key, typeof value === 'bigint' ? value.toString() : value]),
    ))
  })

  app.post('/api/admin/service-categories', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    const body = categorySchema.parse(request.body)
    const category = await app.prisma.serviceCategory.create({ data: body })
    return reply.code(201).send(category)
  })

  app.patch('/api/admin/service-categories/:id', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const body = categorySchema.partial().strict().parse(request.body)
    if (Object.keys(body).length === 0) throw badRequest('حداقل یک مقدار برای ویرایش لازم است.')
    try {
      return await app.prisma.serviceCategory.update({ where: { id }, data: body })
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') throw notFound('دسته‌بندی پیدا نشد.')
      throw error
    }
  })

  app.post('/api/admin/services', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    const body = serviceSchema.parse(request.body)
    const service = await app.prisma.service.create({ data: body })
    return reply.code(201).send({ ...service, priceRial: service.priceRial.toString() })
  })

  app.patch('/api/admin/services/:id', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const body = serviceSchema.partial().strict().parse(request.body)
    if (Object.keys(body).length === 0) throw badRequest('حداقل یک مقدار برای ویرایش لازم است.')
    try {
      const service = await app.prisma.service.update({ where: { id }, data: body })
      return { ...service, priceRial: service.priceRial.toString() }
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') throw notFound('خدمت پیدا نشد.')
      throw error
    }
  })

  app.post('/api/admin/events', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    const body = eventSchema.parse(request.body)
    if (new Date(body.endAt) < new Date(body.startAt)) throw badRequest('پایان رویداد نمی‌تواند پیش از شروع آن باشد.')
    const event = await app.prisma.event.create({
      data: { ...body, startAt: new Date(body.startAt), endAt: new Date(body.endAt) },
    })
    return reply.code(201).send(event)
  })

  app.patch('/api/admin/events/:id', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const body = eventSchema.partial().strict().parse(request.body)
    if (Object.keys(body).length === 0) throw badRequest('حداقل یک مقدار برای ویرایش لازم است.')
    const data = {
      ...body,
      ...(body.startAt ? { startAt: new Date(body.startAt) } : {}),
      ...(body.endAt ? { endAt: new Date(body.endAt) } : {}),
    }
    const current = await app.prisma.event.findUnique({ where: { id }, select: { startAt: true, endAt: true } })
    if (!current) throw notFound('رویداد پیدا نشد.')
    const startAt = body.startAt ? new Date(body.startAt) : current.startAt
    const endAt = body.endAt ? new Date(body.endAt) : current.endAt
    if (endAt < startAt) throw badRequest('پایان رویداد نمی‌تواند پیش از شروع آن باشد.')
    return app.prisma.event.update({ where: { id }, data })
  })

  app.delete('/api/admin/events/:id', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    const { id } = z.object({ id: z.string().uuid() }).parse(request.params)
    const result = await app.prisma.event.updateMany({ where: { id }, data: { isPublished: false } })
    if (result.count === 0) throw notFound('رویداد پیدا نشد.')
    return reply.code(204).send()
  })

  app.get('/api/admin/print-prices', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => {
    const prices = await app.prisma.printPrice.findMany({ orderBy: [{ mode: 'asc' }, { paperSize: 'asc' }] })
    return prices.map((price) => Object.fromEntries(
      Object.entries(price).map(([key, value]) => [key, typeof value === 'bigint' ? value.toString() : value]),
    ))
  })

  app.put('/api/admin/print-prices', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const prices = z.array(printPriceSchema).length(6).parse(request.body)
    const keys = new Set(prices.map((price) => `${price.mode}:${price.paperSize}`))
    if (keys.size !== 6) throw badRequest('برای هر حالت چاپ و اندازهٔ کاغذ باید دقیقاً یک قیمت ثبت شود.')
    const updated = await app.prisma.$transaction(prices.map(({ mode, paperSize, ...data }) =>
      app.prisma.printPrice.upsert({
        where: { mode_paperSize: { mode, paperSize } },
        create: { mode, paperSize, ...data },
        update: data,
      }),
    ))
    return updated.map((price) => Object.fromEntries(
      Object.entries(price).map(([key, value]) => [key, typeof value === 'bigint' ? value.toString() : value]),
    ))
  })

  app.get('/api/admin/settings', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => {
    const settings = await app.prisma.adminSetting.findMany({
      where: { key: { notIn: ['payment.gateway', 'auth.messaging', 'site.seo'] } },
      orderBy: { key: 'asc' },
    })
    return Object.fromEntries(settings.map(({ key, value }) => [key, value]))
  })

  app.put('/api/admin/settings/:key', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const { key } = z.object({ key: z.string().regex(/^[a-z][a-z0-9._-]{1,63}$/) }).parse(request.params)
    if (key === 'payment.gateway' || key === 'auth.messaging' || key === 'site.seo') {
      throw badRequest('این تنظیم فقط از مسیر امن اختصاصی آن قابل تغییر است.')
    }
    const { value } = z.object({ value: z.json() }).strict().parse(request.body)
    const serialized = JSON.stringify(value)
    if (Buffer.byteLength(serialized, 'utf8') > 20_000) throw badRequest('حجم تنظیم بیشتر از حد مجاز است.')
    const jsonValue = value === null ? Prisma.JsonNull : value
    const setting = await app.prisma.adminSetting.upsert({
      where: { key },
      create: { key, value: jsonValue },
      update: { value: jsonValue },
    })
    return { key: setting.key, value: setting.value, updatedAt: setting.updatedAt }
  })
}
