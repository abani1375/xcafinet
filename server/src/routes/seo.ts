import { UserRole } from '@prisma/client'
import { Prisma } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { badRequest } from '../errors.js'

const seoSettingKey = 'site.seo'
const siteOrigin = 'https://xcafinet.ir'
const pageDefinitions = [
  {
    id: 'home',
    name: 'صفحهٔ خانه',
    path: '/',
    title: 'کافی‌نت ایکس | خدمات آنلاین، چاپ و تکثیر در اصفهان',
    description: 'در کافی‌نت ایکس، خدمات اینترنتی، ثبت‌نام‌های آنلاین، چاپ و تکثیر را سریع و آسان در اصفهان دریافت کنید. سفارش خود را همین حالا ثبت کنید.',
    focusKeyword: 'کافی‌نت آنلاین اصفهان',
    canonical: `${siteOrigin}/`,
    indexable: false,
    socialTitle: 'کافی‌نت ایکس؛ خدمات دیجیتال و اداری',
    socialDescription: 'خدمات کافی‌نت، چاپ و تکثیر را آنلاین و آسان سفارش دهید.',
  },
  {
    id: 'services',
    name: 'خدمات',
    path: '/services',
    title: 'خدمات آنلاین کافی‌نت در اصفهان | کافی‌نت ایکس',
    description: 'خدمات اینترنتی و اداری موردنیاز خود را از کافی‌نت ایکس در اصفهان دریافت کنید؛ از ثبت‌نام‌های آنلاین تا پیگیری و انجام امور دیجیتال.',
    focusKeyword: 'خدمات کافی‌نت اصفهان',
    canonical: `${siteOrigin}/services`,
    indexable: false,
    socialTitle: 'خدمات کافی‌نت ایکس',
    socialDescription: 'خدمات آنلاین و اداری را با کافی‌نت ایکس ساده‌تر انجام دهید.',
  },
  {
    id: 'print',
    name: 'چاپ و تکثیر',
    path: '/print-copy',
    title: 'چاپ و تکثیر آنلاین در اصفهان | کافی‌نت ایکس',
    description: 'فایل‌های خود را برای چاپ سیاه‌وسفید یا رنگی و خدمات تکثیر در اصفهان ثبت کنید. سفارش چاپ را آنلاین ارسال و پیگیری کنید.',
    focusKeyword: 'چاپ و تکثیر اصفهان',
    canonical: `${siteOrigin}/print-copy`,
    indexable: false,
    socialTitle: 'سفارش چاپ و تکثیر آنلاین',
    socialDescription: 'فایل چاپی را آنلاین ثبت کنید و وضعیت سفارش را پیگیری کنید.',
  },
  {
    id: 'events',
    name: 'رویدادها',
    path: '/events',
    title: 'رویدادها و اطلاعیه‌های کافی‌نت ایکس',
    description: 'از تازه‌ترین رویدادها، اطلاعیه‌ها و خدمات ویژهٔ کافی‌نت ایکس باخبر شوید و جزئیات برنامه‌های جدید را در این صفحه دنبال کنید.',
    focusKeyword: 'رویداد کافی‌نت ایکس',
    canonical: `${siteOrigin}/events`,
    indexable: false,
    socialTitle: 'رویدادهای کافی‌نت ایکس',
    socialDescription: 'خبرها و برنامه‌های تازهٔ کافی‌نت ایکس را دنبال کنید.',
  },
  {
    id: 'contact',
    name: 'تماس با ما',
    path: '/contact',
    title: 'تماس با کافی‌نت ایکس در اصفهان',
    description: 'برای دریافت راهنمایی دربارهٔ خدمات کافی‌نت ایکس با ما تماس بگیرید یا به نشانی دفتر در اصفهان مراجعه کنید. راه‌های ارتباطی را ببینید.',
    focusKeyword: 'تماس کافی‌نت اصفهان',
    canonical: `${siteOrigin}/contact`,
    indexable: false,
    socialTitle: 'ارتباط با کافی‌نت ایکس',
    socialDescription: 'نشانی و راه‌های تماس با کافی‌نت ایکس در اصفهان.',
  },
] as const

const seoPageIdSchema = z.enum(['home', 'services', 'print', 'events', 'contact'])
const seoPageSchema = z.object({
  id: seoPageIdSchema,
  title: z.string().trim().min(1).max(70),
  description: z.string().trim().min(1).max(180),
  focusKeyword: z.string().trim().max(80),
  canonical: z.string().url().max(500),
  indexable: z.boolean(),
  socialTitle: z.string().trim().max(90),
  socialDescription: z.string().trim().max(180),
}).strict()
const seoSettingsSchema = z.object({
  pages: z.array(seoPageSchema).length(pageDefinitions.length),
  robotsText: z.string().max(10_000),
  keywords: z.array(z.string().trim().min(1).max(80)).max(100),
}).strict()

export type SeoPage = typeof pageDefinitions[number] | z.infer<typeof seoPageSchema>
export type SeoSettings = {
  pages: Array<{
    id: string
    name: string
    path: string
    title: string
    description: string
    focusKeyword: string
    canonical: string
    indexable: boolean
    socialTitle: string
    socialDescription: string
  }>
  robotsText: string
  keywords: string[]
}

export function defaultSeoSettings(): SeoSettings {
  return {
    pages: pageDefinitions.map((page) => ({ ...page })),
    robotsText: 'User-agent: *\nDisallow: /',
    keywords: [],
  }
}

async function loadSeoSettings(app: FastifyInstance): Promise<SeoSettings> {
  const setting = await app.prisma.adminSetting.findUnique({ where: { key: seoSettingKey } })
  if (!setting) return defaultSeoSettings()

  const parsed = seoSettingsSchema.safeParse(setting.value)
  if (!parsed.success) throw new Error('Stored SEO settings have an invalid format.')
  return mergePageDefinitions(parsed.data)
}

function mergePageDefinitions(value: z.infer<typeof seoSettingsSchema>): SeoSettings {
  const byId = new Map(value.pages.map((page) => [page.id, page]))
  if (byId.size !== pageDefinitions.length) throw badRequest('هر صفحهٔ سئو باید دقیقاً یک‌بار ثبت شده باشد.')

  const pages = pageDefinitions.map((definition) => {
    const page = byId.get(definition.id)
    if (!page) throw badRequest('فهرست صفحه‌های سئو کامل نیست.')
    let canonical: URL
    try {
      canonical = new URL(page.canonical)
    } catch {
      throw badRequest('نشانی canonical معتبر نیست.')
    }
    if (canonical.protocol !== 'https:' || canonical.hostname !== 'xcafinet.ir'
      || canonical.username || canonical.password || canonical.search || canonical.hash) {
      throw badRequest('نشانی canonical باید HTTPS و روی دامنهٔ xcafinet.ir باشد و پارامتر نداشته باشد.')
    }
    return { ...definition, ...page }
  })

  if (new Set(pages.map((page) => page.canonical)).size !== pages.length) {
    throw badRequest('نشانی canonical صفحه‌ها باید یکتا باشد.')
  }
  if (!value.robotsText.includes('User-agent:')) {
    throw badRequest('محتوای robots.txt باید دست‌کم یک قانون User-agent داشته باشد.')
  }
  if (new Set(value.keywords.map((keyword) => keyword.toLocaleLowerCase('fa-IR'))).size !== value.keywords.length) {
    throw badRequest('کلیدواژه‌های سئو نباید تکراری باشند.')
  }

  return { ...value, pages }
}

function escapeXml(value: string) {
  return value.replace(/[<>&'"]/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;',
  })[character] ?? character)
}

export function renderSeoSitemap(settings: SeoSettings) {
  const urls = settings.pages
    .filter((page) => page.indexable)
    .map((page) => `  <url><loc>${escapeXml(page.canonical)}</loc></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

export function registerSeoRoutes(app: FastifyInstance) {
  app.get('/api/site-seo', async (_request, reply) => {
    const settings = await loadSeoSettings(app)
    reply.header('Cache-Control', 'no-store')
    return settings
  })

  app.get('/robots.txt', async (_request, reply) => {
    const settings = await loadSeoSettings(app)
    return reply
      .type('text/plain; charset=utf-8')
      .header('Cache-Control', 'no-store')
      .send(`${settings.robotsText.trim()}\n`)
  })

  app.get('/sitemap.xml', async (_request, reply) => {
    const settings = await loadSeoSettings(app)
    return reply
      .type('application/xml; charset=utf-8')
      .header('Cache-Control', 'no-store')
      .send(renderSeoSitemap(settings))
  })

  app.get('/api/admin/seo-settings', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (_request, reply) => {
    reply.header('Cache-Control', 'no-store')
    return loadSeoSettings(app)
  })

  app.put('/api/admin/seo-settings', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request, reply) => {
    const parsed = seoSettingsSchema.parse(request.body)
    const settings = mergePageDefinitions(parsed)
    const value = {
      pages: settings.pages.map(({ id, title, description, focusKeyword, canonical, indexable, socialTitle, socialDescription }) => ({
        id,
        title,
        description,
        focusKeyword,
        canonical,
        indexable,
        socialTitle,
        socialDescription,
      })),
      robotsText: settings.robotsText,
      keywords: settings.keywords,
    }
    const serialized = JSON.stringify(value)
    if (Buffer.byteLength(serialized, 'utf8') > 20_000) throw badRequest('حجم تنظیمات سئو بیشتر از حد مجاز است.')
    const jsonValue = value as Prisma.InputJsonValue
    await app.prisma.adminSetting.upsert({
      where: { key: seoSettingKey },
      create: { key: seoSettingKey, value: jsonValue },
      update: { value: jsonValue },
    })
    reply.header('Cache-Control', 'no-store')
    return settings
  })
}
