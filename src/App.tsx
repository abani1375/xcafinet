import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type ClipboardEvent as ReactClipboardEvent, type Dispatch, type FormEvent, type ForwardRefExoticComponent, type InputHTMLAttributes, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type RefAttributes, type SetStateAction } from 'react'
import { createPortal } from 'react-dom'
import DatePickerModule, { type CalendarProps, type DatePickerProps, type DatePickerRef } from 'react-multi-date-picker'
import persian from 'react-date-object/calendars/persian'
import persianFa from 'react-date-object/locales/persian_fa'
import './App.css'
import OtpVerification from './OtpVerification'
import { apiRequest, logoutFromApi, refreshAuthSession, requestLoginOtp, requestRegistrationOtp, type AccountUser, type AuthSession, type LoginContactType, type RegistrationProfile } from './api'
import ApiWorkspace from './ApiWorkspace'
import Icon, { type IconName } from './Icon'

// Vite wraps this CommonJS package's exports, so render its nested React component.
type PersianDatePickerProps = Omit<CalendarProps, 'onChange'> & DatePickerProps
const DatePicker = (DatePickerModule as unknown as { default: ForwardRefExoticComponent<PersianDatePickerProps & RefAttributes<DatePickerRef>> }).default

type Role = 'user' | 'operator' | 'admin'
type OperatorQueueConversation = {
  id: string
  participants: Array<{ user: { role: string; fullName: string | null } }>
}
type LoginState = { pageOpen: boolean }
type ServiceView = 'categories' | 'all'
type Theme = 'light' | 'dark'
const getDemoPrintOrderMenuPortalTarget = () => {
  const appShell = document.querySelector<HTMLElement>('.app-shell')
  if (!appShell) throw new Error('Could not find the app shell to display the print order menu.')
  return appShell
}
const siteStyleOptions = [
  { id: 'simple', label: 'ساده', description: 'ظاهر معمول سایت با رنگ‌های ساده، مرزبندی ظریف و بدون سایه‌های نئومورفیک.' },
  { id: 'glass', label: 'شیشه‌ای ساده', description: 'سطح‌های شفاف با تاری پس‌زمینه و ظاهر شیشه‌ای.' },
  { id: 'liquid', label: 'شیشه‌ای مایع', description: 'سطح‌های شفاف و نورانی با بازتاب‌های رنگی و عمق شیشه‌ای.' },
  { id: 'raised', label: 'برجسته', description: 'سطح‌ها با سایه از پس‌زمینه بیرون می‌آیند.' },
  { id: 'inset', label: 'فرورفته', description: 'سایه‌ها به داخل سطح‌ها هدایت می‌شوند.' },
  { id: 'colored', label: 'رنگی', description: 'سایه‌ها و سطح‌ها با رنگ تأکیدی هماهنگ‌اند.' },
] as const
type SiteStyle = typeof siteStyleOptions[number]['id']
type AdminSettingsSection = 'profile' | 'catalog' | 'events' | 'print' | 'analytics' | 'seo' | 'security' | 'payment' | 'chat' | 'support' | 'sms' | 'social' | 'contact' | 'appearance'
type SeoManagedPage = {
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
}
type SeoKeyword = { term: string }
type SeoSettingsResponse = { pages: SeoManagedPage[]; robotsText: string; keywords: string[] }
type SecurityStatusResponse = {
  sampledAt: string
  features: Array<{ id: string; title: string; status: 'active' | 'attention'; details: string }>
  externalControls: Array<{ id: string; title: string; status: 'not-observed'; details: string }>
}
type AdminReportResponse = {
  period: 'week' | 'month' | 'quarter'
  scope: 'all' | 'services' | 'print'
  from: string
  to: string
  sampledAt: string
  totals: { orderCount: number; revenueRial: string; newUsers: number; completionRate: number }
  trend: Array<{ label: string; orders: number; revenueRial: string }>
  statuses: Array<{ status: string; count: number }>
  categories: Array<{ name: string; orders: number; revenueRial: string; kind: 'service' | 'print' }>
  operators: Array<{
    id: string
    name: string
    completedOrders: number
    averageRating: number | null
    ratingCount: number
  }>
  recentOrders: Array<{
    id: string
    title: string
    kind: 'service' | 'print'
    amountRial: string
    status: string
    createdAt: string
  }>
}
type FileSystemUsage = {
  available: boolean
  totalBytes: number | null
  usedBytes: number | null
  availableBytes: number | null
  usagePercent: number | null
}
type ServerStatusResponse = {
  sampledAt: string
  runtime: {
    hostname: string
    nodeVersion: string
    platform: string
    architecture: string
    hostUptimeSeconds: number
    processUptimeSeconds: number
  }
  cpu: {
    usagePercent: number | null
    availableCores: number
    effectiveCores: number
    loadAverage: number[]
  }
  memory: {
    usedBytes: number
    totalBytes: number
    availableBytes: number
    usagePercent: number | null
    source: 'cgroup' | 'system'
    processRssBytes: number
    processHeapUsedBytes: number
    processHeapTotalBytes: number
  }
  storage: { root: FileSystemUsage; uploads: FileSystemUsage }
  network: {
    available: boolean
    receivedBytes: number | null
    sentBytes: number | null
    receiveBytesPerSecond: number | null
    sendBytesPerSecond: number | null
  }
  database: { ready: boolean; responseTimeMs: number | null }
  scope: string
}
type BandwidthSample = {
  sampledAt: string
  receiveBytesPerSecond: number
  sendBytesPerSecond: number
}
type AppearanceTab = 'site' | 'header'
type AppearanceStyleGroup = 'simple' | 'neumorphic'
type ColleagueChatSettings = { enabled: boolean; maxFileSizeMb: 1 | 2; retentionHours: 12 | 24 }
type SocialNetwork = { id: string; url: string; icon: string }
type ContactInfo = { address: string; phone: string; mapUrl: string }
type PrintMode = 'blackAndWhite' | 'color'

function roleFromAccountRole(role: AccountUser['role']): Role {
  if (role === 'ADMIN') return 'admin'
  if (role === 'OPERATOR') return 'operator'
  return 'user'
}
const defaultSeoManagedPages: SeoManagedPage[] = [
  {
    id: 'home',
    name: 'صفحهٔ خانه',
    path: '/',
    title: 'کافی‌نت ایکس | خدمات آنلاین، چاپ و تکثیر در اصفهان',
    description: 'در کافی‌نت ایکس، خدمات اینترنتی، ثبت‌نام‌های آنلاین، چاپ و تکثیر را سریع و آسان در اصفهان دریافت کنید. سفارش خود را همین حالا ثبت کنید.',
    focusKeyword: 'کافی‌نت آنلاین اصفهان',
    canonical: 'https://xcafinet.ir/',
    indexable: true,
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
    canonical: 'https://xcafinet.ir/services',
    indexable: true,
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
    canonical: 'https://xcafinet.ir/print-copy',
    indexable: true,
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
    canonical: 'https://xcafinet.ir/events',
    indexable: true,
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
    canonical: 'https://xcafinet.ir/contact',
    indexable: true,
    socialTitle: 'ارتباط با کافی‌نت ایکس',
    socialDescription: 'نشانی و راه‌های تماس با کافی‌نت ایکس در اصفهان.',
  },
]
const defaultSeoRobotsText = 'User-agent: *\nDisallow: /'
const publicSeoRoutes = [
  { path: '/', nav: 'خانه', pageId: 'home' },
  { path: '/services', nav: 'خدمات', pageId: 'services' },
  { path: '/print-copy', nav: 'خدمات چاپ و تکثیر', pageId: 'print' },
  { path: '/events', nav: 'رویدادها', pageId: 'events' },
  { path: '/contact', nav: 'تماس با ما', pageId: 'contact' },
] as const

function getPublicSeoRoute(path: string) {
  return publicSeoRoutes.find((route) => route.path === path)
}

function getSeoPageIdForNav(nav: string) {
  return publicSeoRoutes.find((route) => route.nav === nav)?.pageId
}

function setSeoMeta(attribute: 'name' | 'property', key: string, content: string) {
  let meta = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`)
  if (!meta) {
    meta = document.createElement('meta')
    meta.setAttribute(attribute, key)
    document.head.append(meta)
  }
  meta.content = content
}

function applyPageSeoMetadata(page: SeoManagedPage, allowIndexing: boolean) {
  document.title = page.title
  setSeoMeta('name', 'description', page.description)
  setSeoMeta('name', 'robots', allowIndexing && page.indexable ? 'index, follow' : 'noindex, nofollow')
  setSeoMeta('property', 'og:title', page.socialTitle || page.title)
  setSeoMeta('property', 'og:description', page.socialDescription || page.description)
  setSeoMeta('property', 'og:url', page.canonical)
  setSeoMeta('name', 'twitter:title', page.socialTitle || page.title)
  setSeoMeta('name', 'twitter:description', page.socialDescription || page.description)
  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!canonical) {
    canonical = document.createElement('link')
    canonical.rel = 'canonical'
    document.head.append(canonical)
  }
  canonical.href = page.canonical

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: page.title,
    description: page.description,
    url: page.canonical,
    inLanguage: 'fa-IR',
    isPartOf: { '@type': 'WebSite', name: 'کافی‌نت ایکس', url: 'https://xcafinet.ir/' },
  }
  let jsonLd = document.getElementById('site-seo-jsonld') as HTMLScriptElement | null
    ?? document.head.querySelector<HTMLScriptElement>('script[type="application/ld+json"]')
  if (!jsonLd) {
    jsonLd = document.createElement('script')
    jsonLd.id = 'site-seo-jsonld'
    jsonLd.type = 'application/ld+json'
    document.head.append(jsonLd)
  }
  jsonLd.textContent = JSON.stringify(schema)
}

const printPaperTypes = [
  { id: 'a3', label: 'A3', dimensions: '۲۹٫۷ × ۴۲ سانتی‌متر' },
  { id: 'a4', label: 'A4', dimensions: '۲۱ × ۲۹٫۷ سانتی‌متر' },
  { id: 'a5', label: 'A5', dimensions: '۱۴٫۸ × ۲۱ سانتی‌متر' },
] as const
type PrintPaperId = typeof printPaperTypes[number]['id']
type PrintTermsSection = { title: string; items: string[]; note?: string }
const printFileDesignRequirements: PrintTermsSection = {
  title: 'مشخصات فنی فایل‌های طراحی',
  items: [
    'فرمت‌های مجاز: PNG، JPG و PDF.',
    'کیفیت فایل: حداقل ۳۰۰ DPI.',
    'حالت رنگی: CMYK.',
    'رعایت حاشیهٔ برش (Bleed): حداقل ۳ میلی‌متر.',
  ],
  note: 'ارسال فایل با کیفیت پایین، حالت رنگی RGB یا عدم رعایت حاشیهٔ برش ممکن است باعث افت کیفیت چاپ شود و کافی‌نت ایکس مسئولیتی در قبال مشکلات ناشی از فایل‌های ناقص یا غیراستاندارد ندارد.',
}
const printTermsSections: PrintTermsSection[] = [
  {
    title: 'تعریف کاربر',
    items: ['کاربر یا مشتری به شخص حقیقی یا حقوقی گفته می‌شود که با اطلاعات خود در سایت کافی‌نت ایکس ثبت‌نام کرده و اقدام به ثبت سفارش یکی از خدمات یا محصولات سایت می‌نماید.'],
  },
  {
    title: 'قوانین پرداخت',
    items: [
      'سفارش‌ها تنها پس از پرداخت کامل هزینه و تأیید کاربر قابل پردازش هستند.',
      'قیمت نهایی سفارش، مبلغی است که در زمان ثبت و پرداخت سفارش در فاکتور درج شده است.',
      'تمامی قیمت‌های درج‌شده در سایت به ریال بوده و ممکن است بدون اطلاع قبلی برای سفارش‌های جدید تغییر کنند.',
      'پرداخت‌ها از طریق درگاه‌های امن و معتبر انجام می‌شود.',
    ],
  },
  printFileDesignRequirements,
  {
    title: 'تفاوت رنگ در چاپ',
    items: [
      'با توجه به تفاوت نمایش رنگ در مانیتورها و دستگاه‌های مختلف، ممکن است رنگ محصول نهایی چاپ‌شده با تصویر نمایش‌داده‌شده در سایت اختلاف جزئی داشته باشد.',
      'در چاپ‌های دیجیتال، ثبات رنگ کامل وجود ندارد و اختلاف رنگ تا ۱۰ الی ۱۵ درصد نسبت به فایل دیجیتال طبیعی و قابل قبول است و جزو خطای تولید محسوب نمی‌شود.',
      'در چاپ‌های افست که در تیراژهای عمومی انجام می‌شوند، به دلیل تغییر مواد اولیه مانند کاغذ، مرکب و روکش‌ها، ممکن است اختلاف رنگ تا ۳۰ درصد بین چاپ‌های مختلف وجود داشته باشد.',
      'در تمامی فایل‌های چاپی، امکان ۷ الی ۱۰ درصد کسری یا باطله وجود دارد.',
    ],
  },
  {
    title: 'قوانین لغو سفارش',
    items: [
      'بعد از ثبت سفارش و اعلام زمان چاپ و تأیید کاربر، به مدت ۱ ساعت دکمهٔ لغو سفارش فعال می‌شود و بعد از سپری‌شدن زمان تعیین‌شده امکان لغو سفارش وجود نخواهد داشت.',
      'پس از آغاز فرآیند چاپ یا تولید، امکان لغو سفارش وجود نخواهد داشت؛ مگر در مواردی که از سمت سایت کافی‌نت ایکس امکان لغو سفارش وجود داشته باشد.',
      'در شرایط خاص مانند بروز خطای سیستمی، مشکلات فنی یا اتمام موجودی، کافی‌نت ایکس این حق را دارد که سفارش را لغو کرده و مبلغ پرداخت‌شده را به مشتری بازگرداند.',
    ],
  },
  {
    title: 'قوانین ارسال و تحویل',
    items: [
      'آماده‌سازی سفارش‌ها بستگی به چاپخانه دارد. بعد از ثبت سفارش، زمان آماده‌سازی در اولین فرصت در قسمت سفارشات به کاربر اعلام می‌شود و بعد از تأیید کاربر، سفارش در دستور چاپ قرار می‌گیرد.',
      'زمان تحویل نهایی به عملکرد شرکت‌های حمل‌ونقل وابسته است و ممکن است در برخی مناسبت‌ها، شرایط جوی یا تعطیلات رسمی تغییر کند.',
      'هزینهٔ ارسال بر عهدهٔ مشتری است و پرداخت آن توسط مشتری انجام می‌شود.',
    ],
  },
  {
    title: 'کیفیت محصولات و گارانتی',
    items: [
      'تمامی محصولات پیش از ارسال کنترل می‌شوند.',
      'کافی‌نت ایکس مسئولیت چاپ بدون خطاهای فنی مانند لکه، تاخوردگی و سایر نقص‌های واضح را بر عهده می‌گیرد.',
      'در صورت وجود ایراد از سمت کافی‌نت ایکس، سفارش چاپ مجدد شده یا مبلغ به مشتری بازگردانده می‌شود.',
    ],
  },
  {
    title: 'مسئولیت قانونی محتوای سفارشات',
    items: [
      'کلیهٔ سفارشات ارسالی و چاپی به‌صورت اینترنتی می‌بایست طبق قوانین وزارت فرهنگ و ارشاد اسلامی باشد و رعایت این امر الزامی است.',
      'مسئولیت حقوقی و قانونی استفاده از اوراق چاپی سفارش‌داده‌شده بر عهدهٔ کاربر است.',
      'در صورت سفارش هر نوع محتوای چاپی که طبق قوانین یا عرف جامعه غیرمجاز باشد، سفارش لغو خواهد شد و در صورت چاپ‌شدن، محصول معدوم شده و هیچ مبلغی به کاربر عودت نخواهد شد.',
      'کاربر موظف است برای سفارش‌هایی که نیاز به مجوزهای قانونی از مراجع ذی‌صلاح دارند، مستندات لازم را ارائه دهد.',
    ],
  },
]
type PrintPaperSetting = {
  oneSidedTextPrice: number
  twoSidedTextPrice: number
  oneSidedImagePrice: number
  twoSidedImagePrice: number
  oneSidedTextAndImagePrice: number
  twoSidedTextAndImagePrice: number
}
type PaymentMethod = 'wallet' | 'bankCard'
type PrintSettings = Record<PrintMode, Record<PrintPaperId, PrintPaperSetting>>
type CatalogCategory = { id: string; name: string; description: string; icon?: string }
type CatalogService = { id: string; categoryId: string; name: string; description: string; price: number; icon?: string }
type ServiceCatalogData = { categories: CatalogCategory[]; services: CatalogService[] }
type CartItem = { serviceId: string; categoryName: string; name: string; description: string; price: number; quantity: number }
type DemoAttachment = { name: string; type: string; size: number; dataUrl?: string }
type DemoMessageReply = { messageId: string; senderName: string; text: string }
type DemoMessage = { id: string; senderRole: 'user' | 'operator'; senderName: string; text: string; createdAt: string; attachment?: DemoAttachment; replyTo?: DemoMessageReply }
type ColleagueChatMessage = { id: string; senderRole: 'admin' | 'operator'; senderName: string; text: string; createdAt: string; attachment?: DemoAttachment; replyTo?: DemoMessageReply }
type DemoAdditionalService = { id: string; orderId?: string; item: CartItem; status: 'pending' | 'processing' | 'paid' | 'failed' | 'cancelled'; createdAt: string }
type WalletBankAccount = { id: string; bankName: string; cardNumber: string; accountName: string }
type WalletWithdrawalRequest = {
  id: string
  userId: string
  userName: string
  account: WalletBankAccount
  amount: number
  status: 'pending' | 'approved' | 'rejected'
  createdAt: string
}
type WalletLedger = { balanceAdjustment: number; withdrawals: WalletWithdrawalRequest[] }
type IranianBank = { name: string; logo: string; prefixes: string[] }
const operatorRatingReasonOptions = ['پاسخ‌گویی سریع', 'برخورد محترمانه', 'توضیحات واضح', 'حل کامل مشکل', 'نیاز به پیگیری بیشتر'] as const
type DemoOperatorRating = {
  stars: number
  reasons: string[]
  comment: string
  createdAt: string
}
type DemoOrder = {
  id: string
  parentOrderId?: string
  additionalServiceId?: string
  userId: string
  userName: string
  operatorId: string
  operatorName: string
  items: CartItem[]
  totalPrice: number
  status: string
  paymentMethod?: PaymentMethod
  conversationStatus?: 'open' | 'deferred' | 'closed'
  operatorConnectionStatus?: 'connecting' | 'connected'
  cancellationFee?: number
  refundAmount?: number
  createdAt: string
  messages: DemoMessage[]
  additionalServices?: DemoAdditionalService[]
  operatorRating?: DemoOperatorRating
}
type DemoPrintOrderFile = { name: string; size: number }
type DemoPrintOrder = {
  id: string
  userId: string
  userName: string
  printType: 'bw' | 'color'
  paperSize: 'A3' | 'A4' | 'A5'
  printSides: 'single' | 'double'
  printContent: 'text' | 'image' | 'combined'
  quantity: number
  deliveryMethod: 'post' | 'courier'
  paymentMethod?: PaymentMethod
  files: DemoPrintOrderFile[]
  notes: string
  totalPrice: number | null
  status: string
  createdAt: string
}
type StoredDemoPrintOrder = Omit<DemoPrintOrder, 'files'> & {
  files?: DemoPrintOrderFile[]
  fileName?: string
  fileSize?: number
}
type DemoPrintOrderDraft = Omit<DemoPrintOrder, 'id' | 'status' | 'createdAt'>
const demoPrintOrderStatuses = [
  'ثبت سفارش',
  'در انتظار بررسی',
  'در حال چاپ',
  'در حال آماده‌سازی',
  'در حال ارسال',
  'تکمیل شده',
] as const
type DemoPrintOrderStatus = typeof demoPrintOrderStatuses[number]
const minimumPrintOrderQuantity = 300
const maximumPrintOrderQuantity = 100_000
const demoPrintOrderTrackingSteps: { title: string; detail: string; icon: IconName }[] = [
  { title: 'ثبت سفارش', detail: 'سفارش با مشخصات ثبت‌شده دریافت شد.', icon: 'receipt' },
  { title: 'بررسی و تأیید', detail: 'فایل و مشخصات سفارش بررسی می‌شوند.', icon: 'check' },
  { title: 'چاپ', detail: 'سفارش برای چاپ آماده می‌شود.', icon: 'printer' },
  { title: 'آماده‌سازی', detail: 'سفارش چاپ‌شده بسته‌بندی می‌شود.', icon: 'cart' },
  { title: 'ارسال', detail: 'سفارش برای تحویل ارسال می‌شود.', icon: 'truck' },
]
const demoPrintOrderTrackingStepByStatus: Record<string, number> = {
  'ثبت سفارش': 0,
  'در انتظار بررسی': 1,
  'در حال بررسی': 1,
  'در انتظار تأیید': 1,
  'در حال چاپ': 2,
  'در حال آماده‌سازی': 3,
  'آماده‌سازی': 3,
  'در حال ارسال': 4,
  'تکمیل شده': 5,
  'تحویل شده': 5,
}
type AppEvent = { id: string; title: string; startDate: string; endDate: string; categoryId?: string; serviceId?: string }
type AdminUserGender = 'female' | 'male' | 'undisclosed'
type AdminUser = { id: string; fullName: string; phone: string; nationalCode: string; birthDate?: string; gender?: AdminUserGender; email?: string; address?: string; postalCode?: string; isOnline: boolean }
type StoredAdminUser = Omit<AdminUser, 'isOnline'> & { isOnline?: boolean }
type NewAdminUser = Omit<AdminUser, 'id' | 'isOnline'>
type OperatorBlockedServices = Record<string, string[]>

const cartStorageKey = 'xcafinet-cart-rial'
const legacyCartStorageKey = 'xcafinet-cart'
const adminUsersStorageKey = 'xcafinet-admin-users'
const adminOperatorsStorageKey = 'xcafinet-admin-operators'
const operatorBlockedServicesStorageKey = 'xcafinet-operator-blocked-services'
const adminManagersStorageKey = 'xcafinet-admin-managers'
const colleagueChatMessagesStorageKey = 'xcafinet-colleague-chat-messages'
const managerPrivateChatMessagesStorageKey = 'xcafinet-manager-private-chat-messages'
const colleagueChatSettingsStorageKey = 'xcafinet-colleague-chat-settings'
const supportPageCodeStorageKey = 'xcafinet-support-page-code'
const socialNetworksStorageKey = 'xcafinet-social-networks'
const contactInfoStorageKey = 'xcafinet-contact-info'
const goftinoWidgetId = '5qkMYj'
const goftinoScriptElementId = 'goftino-widget-loader'
const colleagueChatCleanupEvent = 'xcafinet-colleague-chat-cleanup'
const demoOrdersStorageKey = 'xcafinet-demo-orders'
const walletBankAccountsStoragePrefix = 'xcafinet-wallet-bank-accounts'
const iranianBankLogoBase = 'https://ir-banks.github.io/logos/banks/'
const iranianBanks: IranianBank[] = [
  { name: 'بانک ملی ایران', logo: 'Melli.svg', prefixes: ['603799'] },
  { name: 'بانک ملت', logo: 'Mellat.svg', prefixes: ['610433', '991975'] },
  { name: 'بانک تجارت', logo: 'Tejarat.svg', prefixes: ['627353', '585983'] },
  { name: 'بانک صادرات ایران', logo: 'Saderat.svg', prefixes: ['603769'] },
  { name: 'بانک سپه', logo: 'Sepah.svg', prefixes: ['589210'] },
  { name: 'بانک رفاه کارگران', logo: 'Refah.svg', prefixes: ['589463'] },
  { name: 'بانک مسکن', logo: 'Maskan.svg', prefixes: ['628023'] },
  { name: 'بانک کشاورزی', logo: 'Keshavarzi.svg', prefixes: ['603770', '639217'] },
  { name: 'بانک صنعت و معدن', logo: 'Sanat_Madan.svg', prefixes: ['627961'] },
  { name: 'بانک توسعه صادرات ایران', logo: 'Tosee_Saderat.svg', prefixes: ['627648', '207177'] },
  { name: 'بانک توسعه تعاون', logo: 'Tosee_Taavon.svg', prefixes: ['502908'] },
  { name: 'پست بانک ایران', logo: 'Postbank.svg', prefixes: ['627760'] },
  { name: 'بانک پارسیان', logo: 'Parsian.svg', prefixes: ['622106', '639194', '627884'] },
  { name: 'بانک پاسارگاد', logo: 'Pasargad.svg', prefixes: ['502229', '639347'] },
  { name: 'بانک سامان', logo: 'Saman.svg', prefixes: ['621986'] },
  { name: 'بانک اقتصاد نوین', logo: 'Eghtesad_Novin.svg', prefixes: ['627412'] },
  { name: 'بانک کارآفرین', logo: 'Karafarin.svg', prefixes: ['627488', '502910'] },
  { name: 'بانک سینا', logo: 'Sina.svg', prefixes: ['639346'] },
  { name: 'بانک شهر', logo: 'Shahr.svg', prefixes: ['502806', '504706'] },
  { name: 'بانک دی', logo: 'Dey.svg', prefixes: ['502938'] },
  { name: 'بانک گردشگری', logo: 'Gardeshgari.svg', prefixes: ['505416', '505426'] },
  { name: 'بانک آینده', logo: 'Ayandeh.svg', prefixes: ['636214'] },
  { name: 'بانک ایران زمین', logo: 'Iran_Zamin.svg', prefixes: ['505785'] },
  { name: 'بانک خاورمیانه', logo: 'Khavar_Mianeh.svg', prefixes: ['585947'] },
  { name: 'بانک سرمایه', logo: 'Sarmayeh.svg', prefixes: ['639607'] },
  { name: 'بانک قرض‌الحسنه مهر ایران', logo: 'Mehr_Iran.svg', prefixes: ['606373'] },
  { name: 'بانک قرض‌الحسنه رسالت', logo: 'Resalat.svg', prefixes: ['504172'] },
  { name: 'مؤسسه اعتباری ملل', logo: 'Melall.svg', prefixes: ['606256'] },
  { name: 'مؤسسه اعتباری نور', logo: 'Noor.svg', prefixes: ['507677'] },
  { name: 'مؤسسه اعتباری کوثر', logo: 'Kosar.svg', prefixes: ['505801'] },
  { name: 'بانک انصار (سپه)', logo: 'Ansar.svg', prefixes: ['627381'] },
  { name: 'بانک قوامین (سپه)', logo: 'Ghavamin.svg', prefixes: ['639599'] },
  { name: 'بانک حکمت ایرانیان (سپه)', logo: 'Hekmat.svg', prefixes: ['636949'] },
  { name: 'بانک مهر اقتصاد (سپه)', logo: 'Mehr_Eghtesad.svg', prefixes: ['639370'] },
  { name: 'بانک ایران و ونزوئلا', logo: 'Iran_Venezuela.svg', prefixes: [] },
]
const demoPrintOrdersStorageKey = 'xcafinet-demo-print-orders'
const demoPrintOrdersSeenStorageKey = 'xcafinet-demo-print-orders-seen'
const demoPrintFilesDatabaseName = 'xcafinet-demo-print-files'
const demoPrintFilesStoreName = 'files'
const demoUserId = 'demo-user-negar'
const demoUserName = 'نگار محمدی'
const demoUserPhone = '۰۹۱۲ ۳۴۵ ۶۷۸۹'
const walletLedgerStorageKey = 'xcafinet-demo-wallet-ledger'
const walletLedgerChangedEvent = 'xcafinet-wallet-ledger-change'
const demoWalletInitialBalance = 24_800_000
const demoAdminWalletBalance = 128_400_000
const demoOperators = [{ id: 'demo-operator-sara', fullName: 'سارا احمدی', isAvailable: true }]
const maxDemoDocumentSize = 2 * 1024 * 1024
const defaultColleagueChatSettings: ColleagueChatSettings = { enabled: true, maxFileSizeMb: 2, retentionHours: 24 }
const defaultContactInfo: ContactInfo = {
  address: 'اصفهان، شهرک شهید کشوری، بلوار گلستان، خیابان گلستان ۴، مجتمع تجاری شماره ۱',
  phone: '09103584838',
  mapUrl: '',
}
const profileImagesStorageKey = 'xcafinet-profile-images'
const maxBirthDate = new Date()
const themeStorageKey = 'xcafinet-theme'
const siteStyleStorageKey = 'xcafinet-site-style'
function tomanToRial(price: number): number {
  const rialPrice = price * 10
  if (!Number.isSafeInteger(rialPrice)) throw new Error('A stored toman price is too large to convert safely.')
  return rialPrice
}

function isDateOnly(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  if (year < 1000) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function normalizeDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
}

function getMoneyDigits(value: string | number): string {
  return normalizeDigits(String(value)).replace(/\D/g, '')
}

function formatGroupedMoneyInput(value: string | number): string {
  const digits = getMoneyDigits(value)
  return toPersianDigits(digits.replace(/\B(?=(\d{3})+(?!\d))/g, '٬'))
}

function GroupedMoneyInput({
  value,
  onValueChange,
  ...inputProps
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  value: string | number
  onValueChange: (value: string) => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const pendingCursorDigitCount = useRef<number | null>(null)
  const formattedValue = formatGroupedMoneyInput(value)

  useLayoutEffect(() => {
    const digitCount = pendingCursorDigitCount.current
    const input = inputRef.current
    if (digitCount === null || !input || document.activeElement !== input) return

    let seenDigits = 0
    let cursor = formattedValue.length
    for (let index = 0; index < formattedValue.length; index += 1) {
      if (/\d/.test(normalizeDigits(formattedValue[index]))) {
        seenDigits += 1
        if (seenDigits === digitCount) {
          cursor = index + 1
          break
        }
      }
    }
    input.setSelectionRange(cursor, cursor)
    pendingCursorDigitCount.current = null
  }, [formattedValue])

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const inputValue = event.currentTarget.value
    const cursor = event.currentTarget.selectionStart ?? inputValue.length
    pendingCursorDigitCount.current = getMoneyDigits(inputValue.slice(0, cursor)).length
    onValueChange(getMoneyDigits(inputValue))
  }

  return <input {...inputProps} ref={inputRef} type="text" inputMode="numeric" value={formattedValue} onChange={handleChange} />
}

function getWalletBankAccountsStorageKey(role: Role) {
  return `${walletBankAccountsStoragePrefix}-${role}`
}

function isWalletBankAccount(value: unknown): value is WalletBankAccount {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'bankName' in value
    && 'cardNumber' in value
    && 'accountName' in value
    && typeof value.id === 'string'
    && value.id.length > 0
    && typeof value.bankName === 'string'
    && iranianBanks.some((bank) => bank.name === value.bankName)
    && typeof value.cardNumber === 'string'
    && /^\d{16}$/.test(normalizeDigits(value.cardNumber))
    && typeof value.accountName === 'string'
    && value.accountName.trim().length > 0
}

function loadWalletBankAccounts(role: Role, storageKey = getWalletBankAccountsStorageKey(role)): WalletBankAccount[] {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isWalletBankAccount)) return parsed

    console.error('Stored wallet bank accounts have an invalid format.')
  } catch (error) {
    console.error('Could not load saved wallet bank accounts.', error)
  }
  return []
}

function isWalletWithdrawalRequest(value: unknown): value is WalletWithdrawalRequest {
  return typeof value === 'object'
    && value !== null
    && 'id' in value && typeof value.id === 'string' && value.id.length > 0
    && 'userId' in value && typeof value.userId === 'string'
    && 'userName' in value && typeof value.userName === 'string'
    && 'account' in value && isWalletBankAccount(value.account)
    && 'amount' in value && typeof value.amount === 'number' && Number.isSafeInteger(value.amount) && value.amount > 0
    && 'status' in value && (value.status === 'pending' || value.status === 'approved' || value.status === 'rejected')
    && 'createdAt' in value && typeof value.createdAt === 'string' && !Number.isNaN(Date.parse(value.createdAt))
}

function isWalletLedger(value: unknown): value is WalletLedger {
  return typeof value === 'object'
    && value !== null
    && 'balanceAdjustment' in value && typeof value.balanceAdjustment === 'number' && Number.isSafeInteger(value.balanceAdjustment)
    && 'withdrawals' in value && Array.isArray(value.withdrawals) && value.withdrawals.every(isWalletWithdrawalRequest)
}

function loadWalletLedger(): WalletLedger {
  try {
    const stored = localStorage.getItem(walletLedgerStorageKey)
    if (stored === null) return { balanceAdjustment: 0, withdrawals: [] }
    const parsed: unknown = JSON.parse(stored)
    if (isWalletLedger(parsed)) return parsed
    console.error('Stored wallet ledger has an invalid format; using an empty ledger.')
  } catch (error) {
    console.error('Could not load the saved wallet ledger.', error)
  }
  return { balanceAdjustment: 0, withdrawals: [] }
}

function updateWalletLedger(update: (current: WalletLedger) => WalletLedger): WalletLedger {
  const nextLedger = update(loadWalletLedger())
  localStorage.setItem(walletLedgerStorageKey, JSON.stringify(nextLedger))
  window.dispatchEvent(new Event(walletLedgerChangedEvent))
  return nextLedger
}

function useWalletLedger() {
  const [ledger, setLedger] = useState(loadWalletLedger)

  useEffect(() => {
    const refresh = () => setLedger(loadWalletLedger())
    const onStorage = (event: StorageEvent) => {
      if (event.key === walletLedgerStorageKey || event.key === null) refresh()
    }
    window.addEventListener(walletLedgerChangedEvent, refresh)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(walletLedgerChangedEvent, refresh)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  return ledger
}

function formatWalletCardNumber(value: string) {
  const digits = normalizeDigits(value).replace(/\D/g, '').slice(0, 16)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ').trim()
}

function toPersianDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[Number(digit)])
}

function formatDemoFileSize(size: number): string {
  if (size < 1024) return `${new Intl.NumberFormat('fa-IR').format(size)} بایت`
  const kilobytes = size / 1024
  return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(kilobytes)} کیلوبایت`
}

function isAdminUser(value: unknown): value is StoredAdminUser {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'fullName' in value
    && 'phone' in value
    && 'nationalCode' in value
    && typeof value.id === 'string'
    && typeof value.fullName === 'string'
    && value.fullName.trim().length > 0
    && typeof value.phone === 'string'
    && value.phone.trim().length > 0
    && typeof value.nationalCode === 'string'
    && /^\d{10}$/.test(normalizeDigits(value.nationalCode))
    && (!('birthDate' in value) || value.birthDate === undefined || isDateOnly(value.birthDate))
    && (!('gender' in value) || value.gender === undefined || value.gender === 'female' || value.gender === 'male' || value.gender === 'undisclosed')
    && (!('email' in value) || value.email === undefined || typeof value.email === 'string')
    && (!('address' in value) || value.address === undefined || typeof value.address === 'string')
    && (!('postalCode' in value) || value.postalCode === undefined || typeof value.postalCode === 'string')
    && (!('isOnline' in value) || typeof value.isOnline === 'boolean')
}

function loadAdminPeople(storageKey: string, storageLabel: string): AdminUser[] {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isAdminUser)) {
      return parsed.map((user) => ({ ...user, isOnline: false }))
    }

    console.error(`Stored ${storageLabel} have an invalid format; starting with an empty list.`)
  } catch (error) {
    console.error(`Could not load the saved ${storageLabel}.`, error)
  }

  return []
}

function loadOperatorBlockedServices(): OperatorBlockedServices {
  try {
    const stored = localStorage.getItem(operatorBlockedServicesStorageKey)
    if (stored === null) return {}

    const parsed: unknown = JSON.parse(stored)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      console.error('Stored operator service access has an invalid format; using open access for all services.')
      return {}
    }

    const blockedServices: OperatorBlockedServices = {}
    for (const [operatorId, serviceIds] of Object.entries(parsed)) {
      if (!Array.isArray(serviceIds) || !serviceIds.every((serviceId) => typeof serviceId === 'string')) {
        console.error('Stored operator service access has an invalid format; using open access for all services.')
        return {}
      }
      blockedServices[operatorId] = serviceIds
    }
    return blockedServices
  } catch (error) {
    console.error('Could not load operator service access.', error)
    return {}
  }
}

function dateToIso(date: Date): string {
  const year = date.getFullYear().toString().padStart(4, '0')
  const month = (date.getMonth() + 1).toString().padStart(2, '0')
  const day = date.getDate().toString().padStart(2, '0')
  return `${year}-${month}-${day}`
}

function mapApiCatalog(value: unknown): ServiceCatalogData {
  if (!Array.isArray(value)) throw new Error('ساختار فهرست خدمات از سرور معتبر نیست.')

  const categories: CatalogCategory[] = []
  const services: CatalogService[] = []
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null
      || !('id' in entry) || typeof entry.id !== 'string'
      || !('name' in entry) || typeof entry.name !== 'string'
      || !('description' in entry) || typeof entry.description !== 'string'
      || !('services' in entry) || !Array.isArray(entry.services)
      || ('icon' in entry && entry.icon !== null && typeof entry.icon !== 'string')) {
      throw new Error('ساختار دسته‌بندی خدمات از سرور معتبر نیست.')
    }

    categories.push({
      id: entry.id,
      name: entry.name,
      description: entry.description,
      ...('icon' in entry && typeof entry.icon === 'string' ? { icon: entry.icon } : {}),
    })

    for (const service of entry.services) {
      if (typeof service !== 'object' || service === null
        || !('id' in service) || typeof service.id !== 'string'
        || !('categoryId' in service) || typeof service.categoryId !== 'string'
        || !('name' in service) || typeof service.name !== 'string'
        || !('description' in service) || typeof service.description !== 'string'
        || !('priceRial' in service) || typeof service.priceRial !== 'string' || !/^\d{1,15}$/.test(service.priceRial)
        || ('icon' in service && service.icon !== null && typeof service.icon !== 'string')) {
        throw new Error('ساختار یکی از خدمات از سرور معتبر نیست.')
      }

      const price = Number(service.priceRial)
      if (!Number.isSafeInteger(price) || price <= 0) throw new Error('قیمت یکی از خدمات خارج از محدودهٔ مجاز است.')
      services.push({
        id: service.id,
        categoryId: service.categoryId,
        name: service.name,
        description: service.description,
        price,
        ...('icon' in service && typeof service.icon === 'string' ? { icon: service.icon } : {}),
      })
    }
  }

  return { categories, services }
}

function mapApiEvents(value: unknown): AppEvent[] {
  if (!Array.isArray(value)) throw new Error('ساختار رویدادها از سرور معتبر نیست.')
  return value.map((entry) => {
    if (typeof entry !== 'object' || entry === null
      || !('id' in entry) || typeof entry.id !== 'string'
      || !('title' in entry) || typeof entry.title !== 'string'
      || !('startAt' in entry) || typeof entry.startAt !== 'string'
      || !('endAt' in entry) || typeof entry.endAt !== 'string'
      || ('categoryId' in entry && entry.categoryId !== null && typeof entry.categoryId !== 'string')
      || ('serviceId' in entry && entry.serviceId !== null && typeof entry.serviceId !== 'string')) {
      throw new Error('ساختار یکی از رویدادها از سرور معتبر نیست.')
    }

    const startDate = entry.startAt.slice(0, 10)
    const endDate = entry.endAt.slice(0, 10)
    if (!Number.isFinite(new Date(entry.startAt).getTime())
      || !Number.isFinite(new Date(entry.endAt).getTime())
      || !isDateOnly(startDate)
      || !isDateOnly(endDate)
      || startDate > endDate) {
      throw new Error('تاریخ یکی از رویدادها از سرور معتبر نیست.')
    }

    return {
      id: entry.id,
      title: entry.title,
      startDate,
      endDate,
      ...(typeof entry.categoryId === 'string' ? { categoryId: entry.categoryId } : {}),
      ...(typeof entry.serviceId === 'string' ? { serviceId: entry.serviceId } : {}),
    }
  })
}

function dateFromIso(value: string): Date {
  const [year, month, day] = value.slice(0, 10).split('-').map(Number)
  return new Date(year, month - 1, day, 12)
}

function formatPersianDate(value: string): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dateFromIso(value))
}

const persianDateTimeFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Tehran',
})

function formatPersianDateTime(value: string): string {
  return persianDateTimeFormatter.format(new Date(value))
}

const persianMonthNames = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const currentPersianPeriodParts = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', {
  year: 'numeric',
  month: 'numeric',
  timeZone: 'Asia/Tehran',
}).formatToParts(new Date())
const currentPersianYear = currentPersianPeriodParts.find((part) => part.type === 'year')?.value ?? ''
const currentPersianMonth = currentPersianPeriodParts.find((part) => part.type === 'month')?.value ?? ''
if (!currentPersianYear || !currentPersianMonth) throw new Error('Could not determine the current Persian calendar period.')

function formatPersianDateInput(value: string): string {
  return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dateFromIso(value))
}

function parseInternetUtcTime(value: unknown): number {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Invalid time API response.')
  }

  const data = value as Record<string, unknown>
  const isIntegerInRange = (candidate: unknown, min: number, max: number): candidate is number =>
    typeof candidate === 'number' && Number.isInteger(candidate) && candidate >= min && candidate <= max
  const year = data.year
  const month = data.month
  const day = data.day
  const hour = data.hour
  const minute = data.minute
  const second = data.seconds
  const millisecond = data.milliSeconds

  if (
    data.timeZone !== 'UTC'
    || !isIntegerInRange(year, 1000, 9999)
    || !isIntegerInRange(month, 1, 12)
    || !isIntegerInRange(day, 1, 31)
    || !isIntegerInRange(hour, 0, 23)
    || !isIntegerInRange(minute, 0, 59)
    || !isIntegerInRange(second, 0, 59)
    || !isIntegerInRange(millisecond, 0, 999)
  ) {
    throw new Error('Invalid UTC fields in time API response.')
  }

  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second, millisecond)
  const parsedDate = new Date(timestamp)
  if (
    !Number.isFinite(timestamp)
    || parsedDate.getUTCFullYear() !== year
    || parsedDate.getUTCMonth() !== month - 1
    || parsedDate.getUTCDate() !== day
    || parsedDate.getUTCHours() !== hour
    || parsedDate.getUTCMinutes() !== minute
    || parsedDate.getUTCSeconds() !== second
    || parsedDate.getUTCMilliseconds() !== millisecond
  ) {
    throw new Error('Invalid UTC date in time API response.')
  }

  return timestamp
}

function loadSupportPageCode(): string {
  try {
    return localStorage.getItem(supportPageCodeStorageKey) ?? ''
  } catch (error) {
    console.error('Could not load the saved support page code.', error)
    return ''
  }
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function isSocialNetwork(value: unknown): value is SocialNetwork {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'url' in value
    && 'icon' in value
    && typeof value.id === 'string'
    && value.id.length > 0
    && typeof value.url === 'string'
    && isHttpUrl(value.url)
    && typeof value.icon === 'string'
    && value.icon.startsWith('data:image/webp;base64,')
}

function loadSocialNetworks(): SocialNetwork[] {
  try {
    const stored = localStorage.getItem(socialNetworksStorageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isSocialNetwork)) return parsed

    console.error('Stored social network settings have an invalid format; starting with an empty list.')
  } catch (error) {
    console.error('Could not load saved social network settings.', error)
  }

  return []
}

function isContactInfo(value: unknown): value is ContactInfo {
  if (typeof value !== 'object' || value === null || !('address' in value) || !('phone' in value) || !('mapUrl' in value)) return false
  if (typeof value.address !== 'string' || value.address.trim().length === 0) return false
  if (typeof value.phone !== 'string' || !/^[+\d\s()-]+$/.test(normalizeDigits(value.phone)) || !/\d/.test(normalizeDigits(value.phone))) return false
  return typeof value.mapUrl === 'string' && (value.mapUrl.trim() === '' || isHttpUrl(value.mapUrl))
}

function loadContactInfo(): ContactInfo {
  try {
    const stored = localStorage.getItem(contactInfoStorageKey)
    if (stored === null) return defaultContactInfo

    const parsed: unknown = JSON.parse(stored)
    if (isContactInfo(parsed)) return parsed

    console.error('Stored contact information has an invalid format; using the default details.')
  } catch (error) {
    console.error('Could not load the saved contact information.', error)
  }

  return defaultContactInfo
}

function getSocialNetworkLabel(url: string): string {
  return new URL(url).hostname.replace(/^www\./, '')
}

function createSupportPageDocument(source: string): string {
  const serializedSource = JSON.stringify(source).replace(/</g, '\\u003c')
  return `<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' https://unpkg.com; connect-src https:; img-src data: https:; style-src 'unsafe-inline' https:; font-src https:; base-uri 'none'; form-action 'none'">
  <title>پشتیبانی آنلاین</title>
</head>
<body>
  <div id="root"></div>
  <script src="https://unpkg.com/react@18/umd/react.production.min.js"></script>
  <script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js"></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <script>
    const supportSource = ${serializedSource};
    const root = document.getElementById('root');
    if (!supportSource.trim()) {
      root.textContent = 'هنوز کدی برای صفحهٔ پشتیبانی ذخیره نشده است.';
    } else {
      try {
        const compiled = Babel.transform(supportSource, { presets: [['env', { modules: 'commonjs' }], ['react', { runtime: 'classic' }]] }).code;
        const moduleState = { exports: {} };
        const requireModule = (name) => {
          if (name === 'react') return React;
          if (name === 'react-dom' || name === 'react-dom/client') return ReactDOM;
          throw new Error('ماژول پشتیبانی‌شده نیست: ' + name);
        };
        const renderComponent = 'const SupportComponent = module.exports.default || module.exports.SupportPage || (typeof SupportPage !== "undefined" ? SupportPage : null) || (typeof App !== "undefined" ? App : null) || (typeof module.exports === "function" ? module.exports : null); if (typeof SupportComponent !== "function") throw new Error("یک کامپوننت به نام SupportPage یا App تعریف کنید."); ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(SupportComponent));';
        new Function('React', 'ReactDOM', 'require', 'module', 'exports', compiled + '\\n' + renderComponent)(React, ReactDOM, requireModule, moduleState, moduleState.exports);
      } catch (error) {
        root.textContent = error instanceof Error ? error.message : 'اجرای صفحهٔ پشتیبانی ناموفق بود.';
      }
    }
  </script>
</body>
</html>`
}

type GoftinoWidgetApi = {
  t: () => HTMLIFrameElement | null
  open: () => void
  close: () => void
}

let goftinoWidgetReadyPromise: Promise<GoftinoWidgetApi> | null = null

function getGoftinoWidgetApi(): GoftinoWidgetApi | null {
  return (window as Window & { Goftino?: GoftinoWidgetApi }).Goftino ?? null
}

function isGoftinoWidgetReady(api: GoftinoWidgetApi): boolean {
  const widgetFrameWindow = api.t()?.contentWindow as (Window & { openbigwin?: () => void }) | null | undefined
  return typeof widgetFrameWindow?.openbigwin === 'function'
}

function hideGoftinoLauncher(api: GoftinoWidgetApi): void {
  const widgetDocument = api.t()?.contentDocument
  if (!widgetDocument?.head) throw new Error('Could not access the Goftino widget document.')
  if (widgetDocument.getElementById('xcafinet-goftino-launcher-style')) return

  const style = widgetDocument.createElement('style')
  style.id = 'xcafinet-goftino-launcher-style'
  style.textContent = '#box-widget-icon{display:none!important;visibility:hidden!important;pointer-events:none!important}'
  widgetDocument.head.appendChild(style)
}

function loadGoftinoWidget(): Promise<GoftinoWidgetApi> {
  const existingApi = getGoftinoWidgetApi()
  if (existingApi && isGoftinoWidgetReady(existingApi)) return Promise.resolve(existingApi)
  if (goftinoWidgetReadyPromise) return goftinoWidgetReadyPromise

  let storedUserId: string | null
  try {
    storedUserId = localStorage.getItem(`goftino_${goftinoWidgetId}`)
  } catch (error) {
    return Promise.reject(error)
  }

  const loadingPromise = new Promise<GoftinoWidgetApi>((resolve, reject) => {
    let settled = false
    let script = document.getElementById(goftinoScriptElementId) as HTMLScriptElement | null
    const cleanup = () => {
      window.clearTimeout(timeoutId)
      window.removeEventListener('goftino_ready', handleReady)
      script?.removeEventListener('error', handleScriptError)
    }
    const fail = (error: Error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    }
    const handleReady = () => {
      const api = getGoftinoWidgetApi()
      if (!api) {
        fail(new Error('Goftino widget reported ready without exposing its API.'))
        return
      }

      settled = true
      cleanup()
      resolve(api)
    }
    const handleScriptError = () => fail(new Error('The Goftino widget script failed to load.'))
    const timeoutId = window.setTimeout(() => fail(new Error('Timed out while loading the Goftino widget.')), 20000)

    window.addEventListener('goftino_ready', handleReady, { once: true })
    if (!script) {
      script = document.createElement('script')
      script.id = goftinoScriptElementId
      script.type = 'text/javascript'
      script.async = true
      script.addEventListener('error', handleScriptError, { once: true })
      script.src = `https://www.goftino.com/widget/${goftinoWidgetId}${storedUserId ? `?o=${encodeURIComponent(storedUserId)}` : ''}`
      document.head.appendChild(script)
    } else {
      script.addEventListener('error', handleScriptError, { once: true })
    }
  })

  goftinoWidgetReadyPromise = loadingPromise.catch((error: unknown) => {
    goftinoWidgetReadyPromise = null
    throw error
  })
  return goftinoWidgetReadyPromise
}

function daysUntil(value: string): number {
  const [year, month, day] = value.split('-').map(Number)
  const today = new Date()
  const endDate = Date.UTC(year, month - 1, day)
  const todayDate = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.round((endDate - todayDate) / 86_400_000)
}

function isCartItem(value: unknown): value is CartItem {
  return typeof value === 'object'
    && value !== null
    && 'serviceId' in value
    && 'categoryName' in value
    && 'name' in value
    && 'description' in value
    && 'price' in value
    && 'quantity' in value
    && typeof value.serviceId === 'string'
    && typeof value.categoryName === 'string'
    && typeof value.name === 'string'
    && typeof value.description === 'string'
    && typeof value.price === 'number'
    && Number.isSafeInteger(value.price)
    && value.price > 0
    && typeof value.quantity === 'number'
    && Number.isSafeInteger(value.quantity)
    && value.quantity > 0
}

function loadCart(): CartItem[] {
  try {
    const currentStored = localStorage.getItem(cartStorageKey)
    const stored = currentStored ?? localStorage.getItem(legacyCartStorageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isCartItem)) {
      if (currentStored !== null) return parsed
      return parsed.map((item) => ({ ...item, price: tomanToRial(item.price) }))
    }

    console.error('Stored shopping cart has an invalid format; starting with an empty cart.')
  } catch (error) {
    console.error('Could not load the saved shopping cart.', error)
  }

  return []
}

function isDemoMessage(value: unknown): value is DemoMessage {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'senderRole' in value
    && 'senderName' in value
    && 'text' in value
    && 'createdAt' in value
    && typeof value.id === 'string'
    && (value.senderRole === 'user' || value.senderRole === 'operator')
    && typeof value.senderName === 'string'
    && typeof value.text === 'string'
    && (value.text.trim().length > 0 || ('attachment' in value && isDemoAttachment(value.attachment)))
    && typeof value.createdAt === 'string'
    && !Number.isNaN(Date.parse(value.createdAt))
    && (!('attachment' in value) || value.attachment === undefined || isDemoAttachment(value.attachment))
    && (!('replyTo' in value) || value.replyTo === undefined || isDemoMessageReply(value.replyTo))
}

function isDemoMessageReply(value: unknown): value is DemoMessageReply {
  return typeof value === 'object'
    && value !== null
    && 'messageId' in value
    && typeof value.messageId === 'string'
    && 'senderName' in value
    && typeof value.senderName === 'string'
    && 'text' in value
    && typeof value.text === 'string'
}

function isDemoAttachment(value: unknown): value is DemoAttachment {
  return typeof value === 'object'
    && value !== null
    && 'name' in value
    && 'type' in value
    && 'size' in value
    && typeof value.name === 'string'
    && typeof value.type === 'string'
    && typeof value.size === 'number'
    && Number.isSafeInteger(value.size)
    && value.size >= 0
    && (!('dataUrl' in value) || value.dataUrl === undefined || (typeof value.dataUrl === 'string' && /^data:[^,]+;base64,[A-Za-z0-9+/]*={0,2}$/.test(value.dataUrl)))
}

function isDemoAdditionalService(value: unknown): value is DemoAdditionalService {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'item' in value
    && 'status' in value
    && 'createdAt' in value
    && typeof value.id === 'string'
    && (!('orderId' in value) || value.orderId === undefined || typeof value.orderId === 'string')
    && isCartItem(value.item)
    && (value.status === 'pending' || value.status === 'processing' || value.status === 'paid' || value.status === 'failed' || value.status === 'cancelled')
    && typeof value.createdAt === 'string'
    && !Number.isNaN(Date.parse(value.createdAt))
}

function isDemoOperatorRating(value: unknown): value is DemoOperatorRating {
  return typeof value === 'object'
    && value !== null
    && 'stars' in value && typeof value.stars === 'number' && Number.isSafeInteger(value.stars) && value.stars >= 1 && value.stars <= 5
    && 'reasons' in value && Array.isArray(value.reasons) && value.reasons.every((reason) => typeof reason === 'string' && operatorRatingReasonOptions.some((option) => option === reason))
    && 'comment' in value && typeof value.comment === 'string' && value.comment.length <= 500
    && 'createdAt' in value && typeof value.createdAt === 'string' && !Number.isNaN(Date.parse(value.createdAt))
}

function isDemoOrder(value: unknown): value is DemoOrder {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'userId' in value
    && 'userName' in value
    && 'operatorId' in value
    && 'operatorName' in value
    && 'items' in value
    && 'totalPrice' in value
    && 'status' in value
    && 'createdAt' in value
    && 'messages' in value
    && typeof value.id === 'string'
    && (!('parentOrderId' in value) || value.parentOrderId === undefined || typeof value.parentOrderId === 'string')
    && (!('additionalServiceId' in value) || value.additionalServiceId === undefined || typeof value.additionalServiceId === 'string')
    && typeof value.userId === 'string'
    && typeof value.userName === 'string'
    && typeof value.operatorId === 'string'
    && typeof value.operatorName === 'string'
    && Array.isArray(value.items)
    && value.items.length > 0
    && value.items.every(isCartItem)
    && typeof value.totalPrice === 'number'
    && Number.isSafeInteger(value.totalPrice)
    && value.totalPrice > 0
    && typeof value.status === 'string'
    && (!('paymentMethod' in value) || value.paymentMethod === undefined || value.paymentMethod === 'wallet' || value.paymentMethod === 'bankCard')
    && (!('conversationStatus' in value) || value.conversationStatus === 'open' || value.conversationStatus === 'deferred' || value.conversationStatus === 'closed')
    && (!('operatorConnectionStatus' in value) || value.operatorConnectionStatus === undefined || value.operatorConnectionStatus === 'connecting' || value.operatorConnectionStatus === 'connected')
    && (!('cancellationFee' in value) || value.cancellationFee === undefined || (typeof value.cancellationFee === 'number' && Number.isSafeInteger(value.cancellationFee) && value.cancellationFee >= 0))
    && (!('refundAmount' in value) || value.refundAmount === undefined || (typeof value.refundAmount === 'number' && Number.isSafeInteger(value.refundAmount) && value.refundAmount >= 0))
    && typeof value.createdAt === 'string'
    && !Number.isNaN(Date.parse(value.createdAt))
    && Array.isArray(value.messages)
    && value.messages.every(isDemoMessage)
    && (!('additionalServices' in value) || (Array.isArray(value.additionalServices) && value.additionalServices.every(isDemoAdditionalService)))
    && (!('operatorRating' in value) || value.operatorRating === undefined || isDemoOperatorRating(value.operatorRating))
}

function loadDemoOrders(): DemoOrder[] {
  try {
    const stored = localStorage.getItem(demoOrdersStorageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isDemoOrder)) return parsed

    console.error('Stored demo orders have an invalid format; starting with an empty list.')
  } catch (error) {
    console.error('Could not load the saved demo orders.', error)
  }

  return []
}

function isDemoPrintOrderFile(value: unknown): value is DemoPrintOrderFile {
  return typeof value === 'object'
    && value !== null
    && 'name' in value
    && 'size' in value
    && typeof value.name === 'string'
    && value.name.length > 0
    && typeof value.size === 'number'
    && Number.isSafeInteger(value.size)
    && value.size >= 0
}

function isStoredDemoPrintOrder(value: unknown): value is StoredDemoPrintOrder {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'userId' in value
    && 'userName' in value
    && 'printType' in value
    && 'paperSize' in value
    && 'printSides' in value
    && 'printContent' in value
    && 'quantity' in value
    && 'deliveryMethod' in value
    && 'notes' in value
    && 'totalPrice' in value
    && 'status' in value
    && 'createdAt' in value
    && (
      ('files' in value && Array.isArray(value.files) && value.files.length > 0 && value.files.every(isDemoPrintOrderFile))
      || (
        'fileName' in value
        && 'fileSize' in value
        && typeof value.fileName === 'string'
        && value.fileName.length > 0
        && typeof value.fileSize === 'number'
        && Number.isSafeInteger(value.fileSize)
        && value.fileSize >= 0
      )
    )
    && typeof value.id === 'string'
    && typeof value.userId === 'string'
    && typeof value.userName === 'string'
    && (value.printType === 'bw' || value.printType === 'color')
    && (value.paperSize === 'A3' || value.paperSize === 'A4' || value.paperSize === 'A5')
    && (value.printSides === 'single' || value.printSides === 'double')
    && (value.printContent === 'text' || value.printContent === 'image' || value.printContent === 'combined')
    && typeof value.quantity === 'number'
    && Number.isSafeInteger(value.quantity)
    && value.quantity >= minimumPrintOrderQuantity
    && value.quantity <= maximumPrintOrderQuantity
    && (value.deliveryMethod === 'post' || value.deliveryMethod === 'courier')
    && (!('paymentMethod' in value) || value.paymentMethod === undefined || value.paymentMethod === 'wallet' || value.paymentMethod === 'bankCard')
    && typeof value.notes === 'string'
    && value.notes.length <= 1000
    && (value.totalPrice === null || (typeof value.totalPrice === 'number' && Number.isSafeInteger(value.totalPrice) && value.totalPrice >= 0))
    && typeof value.status === 'string'
    && typeof value.createdAt === 'string'
    && !Number.isNaN(Date.parse(value.createdAt))
}

function loadDemoPrintOrders(): DemoPrintOrder[] {
  try {
    const stored = localStorage.getItem(demoPrintOrdersStorageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isStoredDemoPrintOrder)) {
      return parsed.map((order) => {
        const { files, fileName, fileSize, ...orderDetails } = order
        const normalizedFiles = files ?? (
          fileName !== undefined && fileSize !== undefined
            ? [{ name: fileName, size: fileSize }]
            : null
        )
        if (!normalizedFiles) {
          throw new Error('A stored print order is missing its legacy file metadata.')
        }

        return { ...orderDetails, files: normalizedFiles }
      })
    }

    console.error('Stored demo print orders have an invalid format; starting with an empty list.')
  } catch (error) {
    console.error('Could not load the saved demo print orders.', error)
  }

  return []
}

function loadSeenDemoPrintOrderIds(): string[] {
  try {
    const stored = localStorage.getItem(demoPrintOrdersSeenStorageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every((id) => typeof id === 'string')) return [...new Set(parsed)]

    console.error('Stored viewed demo print orders have an invalid format; starting with an empty list.')
  } catch (error) {
    console.error('Could not load the viewed demo print orders.', error)
  }

  return []
}

function openDemoPrintFilesDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB is not available in this browser.'))
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(demoPrintFilesDatabaseName, 1)
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(demoPrintFilesStoreName)) {
        request.result.createObjectStore(demoPrintFilesStoreName, { keyPath: 'id' })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Could not open the print-file database.'))
    request.onblocked = () => reject(new Error('Opening the print-file database was blocked.'))
  })
}

async function getDemoPrintOrderFile(orderId: string): Promise<Blob[] | null> {
  const database = await openDemoPrintFilesDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(demoPrintFilesStoreName, 'readonly')
      const request = transaction.objectStore(demoPrintFilesStoreName).get(orderId)
      let files: Blob[] | null = null
      request.onsuccess = () => {
        const record: unknown = request.result
        if (typeof record === 'object' && record !== null) {
          if ('files' in record && Array.isArray(record.files) && record.files.every((file) => file instanceof Blob)) {
            files = record.files
          } else if ('file' in record && record.file instanceof Blob) {
            files = [record.file]
          }
        }
      }
      request.onerror = () => reject(request.error ?? new Error('Could not read the print files.'))
      transaction.oncomplete = () => resolve(files)
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not read the print files.'))
      transaction.onabort = () => reject(transaction.error ?? new Error('Reading the print files was aborted.'))
    })
  } finally {
    database.close()
  }
}

function isColleagueChatMessage(value: unknown): value is ColleagueChatMessage {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && 'senderRole' in value
    && 'senderName' in value
    && 'text' in value
    && 'createdAt' in value
    && typeof value.id === 'string'
    && (value.senderRole === 'admin' || value.senderRole === 'operator')
    && typeof value.senderName === 'string'
    && typeof value.text === 'string'
    && (value.text.trim().length > 0 || ('attachment' in value && isDemoAttachment(value.attachment) && typeof value.attachment.dataUrl === 'string'))
    && typeof value.createdAt === 'string'
    && !Number.isNaN(Date.parse(value.createdAt))
    && (!('attachment' in value) || value.attachment === undefined || (isDemoAttachment(value.attachment) && typeof value.attachment.dataUrl === 'string'))
    && (!('replyTo' in value) || value.replyTo === undefined || isDemoMessageReply(value.replyTo))
}

function loadColleagueChatMessages(storageKey = colleagueChatMessagesStorageKey): ColleagueChatMessage[] {
  try {
    const stored = localStorage.getItem(storageKey)
    if (stored === null) return []

    const parsed: unknown = JSON.parse(stored)
    if (Array.isArray(parsed) && parsed.every(isColleagueChatMessage)) return parsed

    console.error('Stored colleague chat messages have an invalid format; starting with an empty list.')
  } catch (error) {
    console.error('Could not load the saved colleague chat messages.', error)
  }

  return []
}

function isColleagueChatSettings(value: unknown): value is ColleagueChatSettings {
  return typeof value === 'object'
    && value !== null
    && 'enabled' in value
    && 'maxFileSizeMb' in value
    && 'retentionHours' in value
    && typeof value.enabled === 'boolean'
    && (value.maxFileSizeMb === 1 || value.maxFileSizeMb === 2)
    && (value.retentionHours === 12 || value.retentionHours === 24)
}

function loadColleagueChatSettings(): ColleagueChatSettings {
  try {
    const stored = localStorage.getItem(colleagueChatSettingsStorageKey)
    if (stored === null) return defaultColleagueChatSettings

    const parsed: unknown = JSON.parse(stored)
    if (isColleagueChatSettings(parsed)) return parsed

    console.error('Stored colleague chat settings have an invalid format; using the defaults.')
  } catch (error) {
    console.error('Could not load the saved colleague chat settings.', error)
  }

  return defaultColleagueChatSettings
}

function createEmptyPrintPaperSetting(): PrintPaperSetting {
  return {
    oneSidedTextPrice: 0,
    twoSidedTextPrice: 0,
    oneSidedImagePrice: 0,
    twoSidedImagePrice: 0,
    oneSidedTextAndImagePrice: 0,
    twoSidedTextAndImagePrice: 0,
  }
}

function createDefaultPrintSettings(): PrintSettings {
  const papers = {
    a3: createEmptyPrintPaperSetting(),
    a4: createEmptyPrintPaperSetting(),
    a5: createEmptyPrintPaperSetting(),
  }
  return {
    blackAndWhite: { ...papers },
    color: {
      a3: createEmptyPrintPaperSetting(),
      a4: createEmptyPrintPaperSetting(),
      a5: createEmptyPrintPaperSetting(),
    },
  }
}

function mapApiPrintPrices(value: unknown): PrintSettings {
  if (!Array.isArray(value)) throw new Error('ساختار قیمت‌های چاپ از سرور معتبر نیست.')
  const settings = createDefaultPrintSettings()
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) throw new Error('یکی از قیمت‌های چاپ از سرور معتبر نیست.')
    const price = entry as Record<string, unknown>
    const mode = price.mode === 'BLACK_AND_WHITE' ? 'blackAndWhite' : price.mode === 'COLOR' ? 'color' : null
    const paperId = typeof price.paperSize === 'string' ? price.paperSize.toLowerCase() : ''
    if (!mode || !printPaperTypes.some((paper) => paper.id === paperId)) throw new Error('نوع یا اندازهٔ کاغذ در قیمت‌های سرور معتبر نیست.')
    const values = [
      price.oneSidedTextRial,
      price.twoSidedTextRial,
      price.oneSidedImageRial,
      price.twoSidedImageRial,
      price.oneSidedCombinedRial,
      price.twoSidedCombinedRial,
    ].map((item) => Number(item))
    if (values.some((item) => !Number.isSafeInteger(item) || item < 0)) throw new Error('مبلغ یکی از قیمت‌های چاپ معتبر نیست.')
    const id = paperId as PrintPaperId
    settings[mode][id] = {
      oneSidedTextPrice: values[0],
      twoSidedTextPrice: values[1],
      oneSidedImagePrice: values[2],
      twoSidedImagePrice: values[3],
      oneSidedTextAndImagePrice: values[4],
      twoSidedTextAndImagePrice: values[5],
    }
  }
  return settings
}

function serializePrintSettings(settings: PrintSettings) {
  return (['blackAndWhite', 'color'] as const).flatMap((mode) => (
    printPaperTypes.map(({ id }) => {
      const prices = settings[mode][id]
      return {
        mode: mode === 'blackAndWhite' ? 'BLACK_AND_WHITE' : 'COLOR',
        paperSize: id.toUpperCase(),
        oneSidedTextRial: String(prices.oneSidedTextPrice),
        twoSidedTextRial: String(prices.twoSidedTextPrice),
        oneSidedImageRial: String(prices.oneSidedImagePrice),
        twoSidedImageRial: String(prices.twoSidedImagePrice),
        oneSidedCombinedRial: String(prices.oneSidedTextAndImagePrice),
        twoSidedCombinedRial: String(prices.twoSidedTextAndImagePrice),
      }
    })
  ))
}

function pruneColleagueChatMessages(messages: ColleagueChatMessage[], retentionHours: 12 | 24): ColleagueChatMessage[] {
  const expirationTime = Date.now() - retentionHours * 60 * 60 * 1000
  return messages.filter((message) => Date.parse(message.createdAt) >= expirationTime)
}

function createCatalogId(type: 'category' | 'service') {
  return `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function createEventId() {
  return `event-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function createAdminUserId() {
  return `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function createDemoOrderId() {
  return `XC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`
}

function createCatalogIcon(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) return Promise.reject(new Error('فایل انتخاب‌شده تصویر نیست.'))
  if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('حجم آیکن نباید بیشتر از ۵ مگابایت باشد.'))

  const imageUrl = URL.createObjectURL(file)

  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      try {
        const maxSize = 128
        const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
        const context = canvas.getContext('2d')
        if (!context) throw new Error('امکان آماده‌سازی آیکن وجود ندارد.')
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const icon = canvas.toDataURL('image/webp', .82)
        if (icon.length > 20_000) throw new Error('حجم آیکن پس از فشرده‌سازی هنوز بیشتر از حد مجاز است.')
        resolve(icon)
      } catch (error) {
        reject(error instanceof Error ? error : new Error('آیکن بارگذاری نشد.'))
      } finally {
        URL.revokeObjectURL(imageUrl)
      }
    }
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl)
      reject(new Error('خواندن تصویر انتخاب‌شده ممکن نیست.'))
    }
    image.src = imageUrl
  })
}

function createProfileImage(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return Promise.reject(new Error('فرمت عکس باید JPEG، PNG یا WebP باشد.'))
  }
  if (file.size > 5 * 1024 * 1024) return Promise.reject(new Error('حجم عکس نباید بیشتر از ۵ مگابایت باشد.'))

  const imageUrl = URL.createObjectURL(file)

  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      try {
        const maxSize = 256
        const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight))
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
        const context = canvas.getContext('2d')
        if (!context) throw new Error('امکان آماده‌سازی عکس وجود ندارد.')
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/webp', .82))
      } catch (error) {
        reject(error instanceof Error ? error : new Error('آماده‌سازی عکس ناموفق بود.'))
      } finally {
        URL.revokeObjectURL(imageUrl)
      }
    }
    image.onerror = () => {
      URL.revokeObjectURL(imageUrl)
      reject(new Error('خواندن عکس انتخاب‌شده ممکن نیست.'))
    }
    image.src = imageUrl
  })
}

function loadProfileImages(): Partial<Record<Role, string>> {
  try {
    const stored = localStorage.getItem(profileImagesStorageKey)
    if (stored === null) return {}
    const parsed: unknown = JSON.parse(stored)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      console.error('Stored profile images have an invalid format.')
      return {}
    }

    const storedImages = parsed as Record<string, unknown>
    const images: Partial<Record<Role, string>> = {}
    for (const role of ['user', 'operator', 'admin'] as const) {
      const image = storedImages[role]
      if (image === undefined) continue
      if (typeof image !== 'string' || image.length > 500_000 || !/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(image)) {
        console.error(`Stored ${role} profile image has an invalid format.`)
        return {}
      }
      images[role] = image
    }
    return images
  } catch (error) {
    console.error('Could not load saved profile images.', error)
    return {}
  }
}

function loadTheme(): Theme {
  try {
    return localStorage.getItem(themeStorageKey) === 'dark' ? 'dark' : 'light'
  } catch (error) {
    console.error('Could not load the saved theme preference.', error)
    return 'light'
  }
}

function loadSiteStyle(): SiteStyle {
  try {
    const stored = localStorage.getItem(siteStyleStorageKey)
    const option = siteStyleOptions.find((item) => item.id === stored)
    if (option) return option.id
    if (stored === 'flat' || stored === 'concave' || stored === 'convex') return 'raised'
    if (stored !== null) console.error('Stored site style is invalid; using the simple style.')
  } catch (error) {
    console.error('Could not load the saved site style.', error)
  }

  return 'simple'
}

function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  const nextThemeLabel = theme === 'light' ? 'حالت شب' : 'حالت روز'
  return (
    <button className="theme-toggle-button" type="button" aria-label={`تغییر به ${nextThemeLabel}`} aria-pressed={theme === 'dark'} title={`تغییر به ${nextThemeLabel}`} onClick={onToggle}>
      <Icon name={theme === 'light' ? 'moon' : 'sun'} size={18} />
    </button>
  )
}

function SandboxedSupportChat({ source }: { source: string }) {
  return (
    <section className="panel appearance-panel support-chat-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="support" size={19} /></span>
          <div><h2>پشتیبانی آنلاین</h2><p>گفت‌وگو با تیم پشتیبانی</p></div>
        </div>
      </div>
      <iframe
        className="support-chat-frame"
        title="گفت‌وگوی پشتیبانی آنلاین"
        sandbox="allow-scripts"
        referrerPolicy="no-referrer"
        srcDoc={createSupportPageDocument(source)}
      />
    </section>
  )
}

const headerTimeFormatter = new Intl.DateTimeFormat('fa-IR', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
  timeZone: 'Asia/Tehran',
})
const headerDateFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'Asia/Tehran',
})

function HeaderLiveClock() {
  const [now, setNow] = useState<Date | null>(null)
  const [syncFailed, setSyncFailed] = useState(false)

  useEffect(() => {
    let active = true
    let serverTimestamp: number | null = null
    let lastSyncPerformanceTime = 0
    let currentRequest: AbortController | null = null

    const syncClock = async () => {
      currentRequest?.abort()
      const requestController = new AbortController()
      currentRequest = requestController
      const requestStart = performance.now()
      let timedOut = false
      const timeoutId = window.setTimeout(() => {
        timedOut = true
        requestController.abort()
      }, 10000)

      try {
        const response = await fetch('https://timeapi.io/api/Time/current/zone?timeZone=UTC', {
          cache: 'no-store',
          signal: requestController.signal,
        })
        if (!response.ok) throw new Error(`Time API returned HTTP ${response.status}.`)

        const payload: unknown = await response.json()
        const responseReceived = performance.now()
        const responseTimestamp = parseInternetUtcTime(payload)
        serverTimestamp = responseTimestamp + (responseReceived - requestStart) / 2
        lastSyncPerformanceTime = responseReceived
        if (active) {
          setNow(new Date(serverTimestamp))
          setSyncFailed(false)
        }
      } catch (error) {
        if (!active || (requestController.signal.aborted && !timedOut)) return

        setSyncFailed(true)
        console.error('Unable to synchronize the header clock with internet time.', error)
      } finally {
        window.clearTimeout(timeoutId)
      }
    }

    void syncClock()
    const tickIntervalId = window.setInterval(() => {
      if (serverTimestamp === null) return
      setNow(new Date(serverTimestamp + performance.now() - lastSyncPerformanceTime))
    }, 1000)
    const syncIntervalId = window.setInterval(() => { void syncClock() }, 60_000)

    return () => {
      active = false
      currentRequest?.abort()
      window.clearInterval(tickIntervalId)
      window.clearInterval(syncIntervalId)
    }
  }, [])

  const dateParts = now ? headerDateFormatter.formatToParts(now) : []
  const date = ['weekday', 'day', 'month', 'year']
    .map((type) => dateParts.find((part) => part.type === type)?.value)
    .filter((part): part is string => part !== undefined)
    .join(' ')
  const dateTime = now?.toISOString()

  return (
    <div className={`header-live-clock ${!now && !syncFailed ? 'has-status' : ''}`} aria-label="ساعت و تاریخ زنده">
      {now && dateTime ? (
        <>
          <time className="header-live-clock-date" dateTime={dateTime}>{date}</time>
          <time className="header-live-clock-time" dateTime={dateTime} dir="ltr">{headerTimeFormatter.format(now)}</time>
        </>
      ) : !syncFailed && (
        <span className="header-live-clock-message" role="status">در حال دریافت ساعت اینترنتی...</span>
      )}
    </div>
  )
}

function LoginShowcaseDetails({ mobile = false }: { mobile?: boolean }) {
  return (
    <>
      <div className={mobile ? 'login-mobile-showcase-copy' : 'login-showcase-copy'}>
        <strong>کارهای اینترنتی، راحت‌تر از همیشه</strong>
        <span>از ثبت‌نام و پیگیری تا خدمات اداری؛ کافی‌نت ایکس همراه شماست.</span>
      </div>
      <div className={mobile ? 'login-mobile-showcase-services' : 'login-showcase-services'} role="group" aria-label="خدمات کافی‌نت">
        <span role="img" aria-label="مرورگر"><Icon name="browser" size={20} /></span>
        <span role="img" aria-label="اینترنت"><Icon name="globe" size={20} /></span>
        <span role="img" aria-label="چاپگر"><Icon name="printer" size={20} /></span>
      </div>
    </>
  )
}

type RegistrationFormState = {
  fullName: string
  phone: string
  email: string
  nationalCode: string
  birthDate: string
  gender: RegistrationProfile['gender'] | ''
  address: string
  postalCode: string
}

function LoginPage({ theme, onToggleTheme, notice, canReturn, onBack, onLogin }: {
  theme: Theme
  onToggleTheme: () => void
  notice: string
  canReturn: boolean
  onBack: () => void
  onLogin: (session: AuthSession) => void
}) {
  const [step, setStep] = useState<'contact' | 'otp'>('contact')
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [contact, setContact] = useState('')
  const [contactType, setContactType] = useState<LoginContactType>('phone')
  const [registrationForm, setRegistrationForm] = useState<RegistrationFormState>({
    fullName: '',
    phone: '',
    email: '',
    nationalCode: '',
    birthDate: '',
    gender: '',
    address: '',
    postalCode: '',
  })
  const [activeRegistration, setActiveRegistration] = useState<RegistrationProfile | undefined>()
  const [challengeId, setChallengeId] = useState('')
  const [resendAfterSeconds, setResendAfterSeconds] = useState(60)
  const [isRequestingCode, setIsRequestingCode] = useState(false)
  const [requestError, setRequestError] = useState('')
  const [loginAnimationKey, setLoginAnimationKey] = useState(0)
  const registrationBirthDatePickerRef = useRef<DatePickerRef>(null)

  const updateRegistrationField = <K extends keyof RegistrationFormState>(key: K, value: RegistrationFormState[K]) => {
    setRegistrationForm((current) => ({ ...current, [key]: value }))
  }

  const changeMode = (nextMode: 'login' | 'register') => {
    if (mode === 'register' && nextMode === 'login') {
      setLoginAnimationKey((current) => current + 1)
    }
    setMode(nextMode)
    setRequestError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (isRequestingCode) return
    setIsRequestingCode(true)
    setRequestError('')
    try {
      let challenge
      if (mode === 'register') {
        const profile: RegistrationProfile = {
          fullName: registrationForm.fullName.trim(),
          phone: registrationForm.phone.trim(),
          ...(registrationForm.email.trim() ? { email: registrationForm.email.trim() } : {}),
          ...(registrationForm.nationalCode.trim() ? { nationalCode: normalizeDigits(registrationForm.nationalCode.trim()) } : {}),
          ...(registrationForm.birthDate ? { birthDate: registrationForm.birthDate } : {}),
          ...(registrationForm.gender ? { gender: registrationForm.gender } : {}),
          ...(registrationForm.address.trim() ? { address: registrationForm.address.trim() } : {}),
          ...(registrationForm.postalCode.trim() ? { postalCode: normalizeDigits(registrationForm.postalCode.trim()) } : {}),
        }
        challenge = await requestRegistrationOtp(profile)
        setActiveRegistration(profile)
        setContact(profile.phone)
        setContactType('phone')
      } else {
        const loginContact = contact.trim()
        const loginType: LoginContactType = loginContact.includes('@') ? 'email' : 'phone'
        challenge = await requestLoginOtp(loginContact, loginType)
        setActiveRegistration(undefined)
        setContact(loginContact)
        setContactType(loginType)
      }
      setChallengeId(challenge.challengeId)
      setResendAfterSeconds(challenge.resendAfterSeconds)
      setStep('otp')
    } catch (error) {
      setRequestError(error instanceof Error ? error.message : 'ارسال کد ورود انجام نشد.')
    } finally {
      setIsRequestingCode(false)
    }
  }

  const isRegisterMode = mode === 'register'
  const isRegistrationForm = isRegisterMode && step === 'contact'
  const isEmailContact = contact.includes('@') || /[a-z]/i.test(contact)

  return (
    <main className={`login-page${step === 'otp' ? ' login-page-otp' : ''}${isRegistrationForm ? ' login-page-register' : ''}`}>
      <div className="login-toolbar">
        <div className="login-toolbar-actions">
          {canReturn && <button className="login-back-button" type="button" onClick={onBack}>بازگشت به سایت</button>}
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </div>
      </div>
      <section className={`login-card${step === 'otp' ? ' login-card-otp' : ''}${isRegistrationForm ? ' login-card-register' : ''}`} aria-labelledby="login-title">
        <aside className="login-showcase" key={`showcase-${loginAnimationKey}`}>
          <div className="login-showcase-glow" />
          <div className="login-showcase-emblem">
            <div className="login-showcase-logo">
              <img className="brand-mark" src="/kafinet-x-logo.png" alt="" />
            </div>
            <span className="login-showcase-emblem-ring" />
          </div>
          <LoginShowcaseDetails />
          <div className="login-showcase-wave" aria-hidden="true">
            <svg className="waves" viewBox="0 24 150 28" preserveAspectRatio="none">
              <defs>
                <path id="login-showcase-wave-shape" d="M-160 44c30 0 58-18 88-18s58 18 88 18 58-18 88-18 58 18 88 18v44h-352z" />
              </defs>
              <g className="parallax">
                <use href="#login-showcase-wave-shape" x="48" y="0" />
                <use href="#login-showcase-wave-shape" x="48" y="3" />
                <use href="#login-showcase-wave-shape" x="48" y="5" />
                <use href="#login-showcase-wave-shape" x="48" y="7" />
              </g>
            </svg>
          </div>
        </aside>
        <div className={`login-form-panel${step === 'otp' ? ' login-form-panel-otp' : ''}${isRegistrationForm ? ' login-form-panel-register' : ''}`} key={`panel-${loginAnimationKey}`}>
          <div
            aria-hidden={step !== 'contact'}
            className="login-contact-content"
            inert={step !== 'contact'}
          >
          <div className="login-mobile-brand">
            <img className="brand-mark" src="/kafinet-x-logo.png" alt="" />
            <strong>کافی‌نت ایکس<span>.</span></strong>
          </div>
          <div className="login-form-heading login-form-heading-contact">
            <span>{isRegisterMode ? 'همراه کافی‌نت ایکس شو' : 'خوش برگشتی'}</span>
            <h2 id="login-title">{isRegisterMode ? 'ساخت حساب کاربری' : 'ورود به حساب'}</h2>
            <p>{isRegisterMode ? 'اطلاعاتت را وارد کن؛ کد تأیید فقط به شمارهٔ همراهت ارسال می‌شود.' : 'با شمارهٔ همراه یا ایمیل وارد حسابت شو.'}</p>
          </div>
          <h2 className="login-mobile-title" aria-hidden="true">{isRegisterMode ? 'ثبت‌نام در کافی‌نت ایکس' : 'ورود به کافی‌نت ایکس'}</h2>
          <form className="login-form" onSubmit={(event) => { void handleSubmit(event) }}>
            <div className="login-method-switch" role="group" aria-label="حالت حساب">
              <button
                aria-pressed={!isRegisterMode}
                className={!isRegisterMode ? 'active' : ''}
                onClick={() => changeMode('login')}
                type="button"
              >
                ورود
              </button>
              <button
                aria-pressed={isRegisterMode}
                className={isRegisterMode ? 'active' : ''}
                onClick={() => changeMode('register')}
                type="button"
              >
                ثبت‌نام
              </button>
            </div>
            {isRegisterMode ? (
              <div className="login-registration-fields">
                <label className="login-field">
                  <span>نام و نام خانوادگی</span>
                  <input autoComplete="name" maxLength={120} name="fullName" onChange={(event) => updateRegistrationField('fullName', event.target.value)} required value={registrationForm.fullName} />
                </label>
                <label className="login-field">
                  <span>شمارهٔ همراه</span>
                  <input autoComplete="tel" dir="auto" inputMode="tel" maxLength={24} name="phone" onChange={(event) => updateRegistrationField('phone', event.target.value)} placeholder="مثلاً ۰۹۱۲۱۲۳۴۵۶۷" required type="tel" value={registrationForm.phone} />
                </label>
                <label className="login-field">
                  <span>ایمیل <small>اختیاری</small></span>
                  <input autoComplete="email" dir="ltr" maxLength={254} name="email" onChange={(event) => updateRegistrationField('email', event.target.value)} placeholder="name@example.com" type="email" value={registrationForm.email} />
                </label>
                <label className="login-field">
                  <span>کد ملی <small>اختیاری</small></span>
                  <input autoComplete="off" dir="ltr" inputMode="numeric" maxLength={10} name="nationalCode" onChange={(event) => updateRegistrationField('nationalCode', event.target.value)} pattern="[0-9۰-۹٠-٩]{10}" title="کد ملی باید ۱۰ رقم باشد." value={registrationForm.nationalCode} />
                </label>
                <label className="login-field">
                  <span>تاریخ تولد <small>اختیاری</small></span>
                  <DatePicker
                    ref={registrationBirthDatePickerRef}
                    containerClassName="event-date-picker"
                    calendar={persian}
                    locale={persianFa}
                    format="YYYY/MM/DD"
                    calendarPosition="bottom-right"
                    maxDate={maxBirthDate}
                    onOpenPickNewDate={false}
                    value={registrationForm.birthDate ? dateFromIso(registrationForm.birthDate) : ''}
                    onChange={(date) => {
                      updateRegistrationField('birthDate', date ? dateToIso(date.toDate()) : '')
                      if (date) window.setTimeout(() => registrationBirthDatePickerRef.current?.closeCalendar(), 0)
                    }}
                    render={(_, openCalendar) => (
                      <input
                        type="text"
                        className="event-date-input"
                        aria-label="تاریخ تولد شمسی (اختیاری)"
                        autoComplete="bday"
                        value={registrationForm.birthDate ? formatPersianDateInput(registrationForm.birthDate) : ''}
                        placeholder="انتخاب تاریخ شمسی"
                        onClick={openCalendar}
                        onFocus={openCalendar}
                        readOnly
                      />
                    )}
                  />
                </label>
                <label className="login-field">
                  <span>کد پستی <small>اختیاری</small></span>
                  <input autoComplete="postal-code" dir="ltr" inputMode="numeric" maxLength={10} name="postalCode" onChange={(event) => updateRegistrationField('postalCode', event.target.value)} pattern="[0-9۰-۹٠-٩]{10}" title="کد پستی باید ۱۰ رقم باشد." value={registrationForm.postalCode} />
                </label>
                <label className="login-field">
                  <span>جنسیت <small>اختیاری</small></span>
                  <select name="gender" onChange={(event) => updateRegistrationField('gender', event.target.value as RegistrationFormState['gender'])} value={registrationForm.gender}>
                    <option value="">انتخاب نشده</option>
                    <option value="FEMALE">زن</option>
                    <option value="MALE">مرد</option>
                    <option value="UNDISCLOSED">ترجیح می‌دهم نگویم</option>
                  </select>
                </label>
                <label className="login-field login-field-address">
                  <span>نشانی <small>اختیاری</small></span>
                  <textarea autoComplete="street-address" maxLength={1000} name="address" onChange={(event) => updateRegistrationField('address', event.target.value)} rows={3} value={registrationForm.address} />
                </label>
              </div>
            ) : (
              <label className="login-field">
                <span>شمارهٔ همراه یا ایمیل</span>
                <input
                  type="text"
                  name="contact"
                  autoComplete="username"
                  inputMode="email"
                  className="login-contact-input"
                  dir={isEmailContact ? 'ltr' : 'rtl'}
                  placeholder="شمارهٔ همراه یا name@example.com"
                  value={contact}
                  onChange={(event) => setContact(event.target.value)}
                  required
                />
              </label>
            )}
            {(requestError || notice) && <p className="login-notice" role="alert">{requestError || notice}</p>}
            <button className="login-submit-button" type="submit" disabled={isRequestingCode}>
              <span>{isRequestingCode ? 'در حال ارسال کد…' : isRegisterMode ? 'ثبت‌نام و دریافت کد' : 'دریافت کد ورود'}</span>
              <Icon name="arrow" size={17} />
            </button>
          </form>
          <div className="login-mobile-showcase-details">
            <LoginShowcaseDetails mobile />
          </div>
          <p className="login-demo-note">{isRegisterMode ? 'ایمیل در ثبت‌نام فقط برای اطلاعات حساب است و کد تأیید به آن ارسال نمی‌شود.' : 'برای ورود، سرویس پیامک یا ایمیل باید روی سرور فعال باشد.'}</p>
          <div className="login-form-footer"><span><Icon name="check" size={14} /> تجربه‌ای ساده و یکپارچه</span><span>کافی‌نت ایکس</span></div>
          </div>
          {step === 'otp' && (
            <div className="login-otp-content">
              <OtpVerification
                contact={activeRegistration?.phone ?? contact}
                contactType={activeRegistration ? 'phone' : contactType}
                registration={activeRegistration}
                challengeId={challengeId}
                resendAfterSeconds={resendAfterSeconds}
                embedded
                onBack={() => setStep('contact')}
                onContinue={onLogin}
              />
            </div>
          )}
        </div>
      </section>
    </main>
  )
}

function isMobileAppExperience() {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && (window.matchMedia('(max-width: 1120px)').matches
      || window.matchMedia('(display-mode: standalone)').matches)
}

const roleLabels: Record<Role, string> = { user: 'کاربر', operator: 'اپراتور', admin: 'مدیریت' }
const navItems: { label: string; icon: IconName }[] = [
  { label: 'خدمات', icon: 'grid' },
  { label: 'رویدادها', icon: 'calendar' },
  { label: 'سبد خرید', icon: 'cart' },
  { label: 'کیف پول', icon: 'wallet' },
  { label: 'حساب کاربری', icon: 'user' },
]
const desktopNavItems: { label: string; icon: IconName }[] = [
  ...navItems.filter((item) => item.label === 'خدمات'),
  { label: 'خانه', icon: 'home' },
  ...navItems.filter((item) => item.label === 'رویدادها'),
  { label: 'خدمات چاپ و تکثیر', icon: 'printer' },
  { label: 'درباره ما', icon: 'users' },
  { label: 'تماس با ما', icon: 'support' },
]
const sidebarItems: Record<Role, { label: string; icon: IconName }[]> = {
  admin: [
    { label: 'داشبورد', icon: 'grid' },
    { label: 'کیف پول', icon: 'wallet' },
    { label: 'سفارشات', icon: 'receipt' },
    { label: 'سفارشات چاپ', icon: 'printer' },
    { label: 'مدیران', icon: 'users' },
    { label: 'کاربران', icon: 'users' },
    { label: 'اپراتورها', icon: 'support' },
    { label: 'گفتگوها', icon: 'chat' },
    { label: 'چت همکاران', icon: 'chat' },
    { label: 'گزارشات', icon: 'chart' },
    { label: 'تنظیمات', icon: 'settings' },
  ],
  operator: [
    { label: 'داشبورد', icon: 'grid' },
    { label: 'گفتگوها', icon: 'chat' },
    { label: 'چت همکاران', icon: 'chat' },
    { label: 'سفارشات انجام‌شده', icon: 'check' },
    { label: 'فیش حقوقی', icon: 'wallet' },
    { label: 'درخواست مرخصی', icon: 'calendar' },
    { label: 'قرارداد', icon: 'receipt' },
    { label: 'تنظیمات ظاهری', icon: 'settings' },
  ],
  user: [
    { label: 'داشبورد', icon: 'grid' },
    { label: 'گفتگوها', icon: 'chat' },
    { label: 'کیف پول', icon: 'wallet' },
    { label: 'سفارشات', icon: 'receipt' },
    { label: 'سفارشات چاپ', icon: 'printer' },
    { label: 'دانلودها', icon: 'download' },
    { label: 'حساب من', icon: 'user' },
    { label: 'تنظیمات ظاهری', icon: 'settings' },
  ],
}

const orders = [
  { id: 'XC-2048', service: 'مشاوره و پشتیبانی', createdAt: new Date().toISOString(), amount: '۲,۸۰۰,۰۰۰', status: 'در حال انجام', tone: 'purple', initials: 'م' },
  { id: 'XC-2041', service: 'طراحی هویت بصری', createdAt: '2026-11-16T12:50:00+03:30', amount: '۱۴,۵۰۰,۰۰۰', status: 'تکمیل شده', tone: 'green', initials: 'ط' },
  { id: 'XC-2035', service: 'توسعه وب‌سایت', createdAt: '2026-11-14T05:45:00+03:30', amount: '۳۸,۰۰۰,۰۰۰', status: 'تکمیل شده', tone: 'blue', initials: 'و' },
]

const siteFooterYearFormatter = new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
  year: 'numeric',
  timeZone: 'Asia/Tehran',
})
const siteFooterYear = siteFooterYearFormatter.format(new Date())
type LogoutButtonState = 'default' | 'hover' | 'walking1' | 'walking2' | 'falling1' | 'falling2' | 'falling3'
const logoutButtonStates: Record<LogoutButtonState, Record<string, string>> = {
  default: {
    '--figure-duration': '100',
    '--transform-figure': 'none',
    '--walking-duration': '100',
    '--transform-arm1': 'none',
    '--transform-wrist1': 'none',
    '--transform-arm2': 'none',
    '--transform-wrist2': 'none',
    '--transform-leg1': 'none',
    '--transform-calf1': 'none',
    '--transform-leg2': 'none',
    '--transform-calf2': 'none',
  },
  hover: {
    '--figure-duration': '100',
    '--transform-figure': 'translateX(1.5px)',
    '--walking-duration': '100',
    '--transform-arm1': 'rotate(-5deg)',
    '--transform-wrist1': 'rotate(-15deg)',
    '--transform-arm2': 'rotate(5deg)',
    '--transform-wrist2': 'rotate(6deg)',
    '--transform-leg1': 'rotate(-10deg)',
    '--transform-calf1': 'rotate(5deg)',
    '--transform-leg2': 'rotate(20deg)',
    '--transform-calf2': 'rotate(-20deg)',
  },
  walking1: {
    '--figure-duration': '300',
    '--transform-figure': 'translateX(11px)',
    '--walking-duration': '300',
    '--transform-arm1': 'translateX(-4px) translateY(-2px) rotate(120deg)',
    '--transform-wrist1': 'rotate(-5deg)',
    '--transform-arm2': 'translateX(4px) rotate(-110deg)',
    '--transform-wrist2': 'rotate(-5deg)',
    '--transform-leg1': 'translateX(-3px) rotate(80deg)',
    '--transform-calf1': 'rotate(-30deg)',
    '--transform-leg2': 'translateX(4px) rotate(-60deg)',
    '--transform-calf2': 'rotate(20deg)',
  },
  walking2: {
    '--figure-duration': '400',
    '--transform-figure': 'translateX(17px)',
    '--walking-duration': '300',
    '--transform-arm1': 'rotate(60deg)',
    '--transform-wrist1': 'rotate(-15deg)',
    '--transform-arm2': 'rotate(-45deg)',
    '--transform-wrist2': 'rotate(6deg)',
    '--transform-leg1': 'rotate(-5deg)',
    '--transform-calf1': 'rotate(10deg)',
    '--transform-leg2': 'rotate(10deg)',
    '--transform-calf2': 'rotate(-20deg)',
  },
  falling1: {
    '--figure-duration': '1600',
    '--walking-duration': '400',
    '--transform-arm1': 'rotate(-60deg)',
    '--transform-wrist1': 'none',
    '--transform-arm2': 'rotate(30deg)',
    '--transform-wrist2': 'rotate(120deg)',
    '--transform-leg1': 'rotate(-30deg)',
    '--transform-calf1': 'rotate(-20deg)',
    '--transform-leg2': 'rotate(20deg)',
  },
  falling2: {
    '--walking-duration': '300',
    '--transform-arm1': 'rotate(-100deg)',
    '--transform-arm2': 'rotate(-60deg)',
    '--transform-wrist2': 'rotate(60deg)',
    '--transform-leg1': 'rotate(80deg)',
    '--transform-calf1': 'rotate(20deg)',
    '--transform-leg2': 'rotate(-60deg)',
  },
  falling3: {
    '--walking-duration': '500',
    '--transform-arm1': 'rotate(-30deg)',
    '--transform-wrist1': 'rotate(40deg)',
    '--transform-arm2': 'rotate(50deg)',
    '--transform-wrist2': 'none',
    '--transform-leg1': 'rotate(-30deg)',
    '--transform-leg2': 'rotate(20deg)',
    '--transform-calf2': 'none',
  },
}

function playDoorSlamSound() {
  let audioContext: AudioContext
  try {
    audioContext = new AudioContext()
  } catch (error) {
    console.error('Could not create audio for the logout door-slam sound.', error)
    return
  }
  const playSound = () => {
    const now = audioContext.currentTime
    const compressor = audioContext.createDynamicsCompressor()
    const outputGain = audioContext.createGain()
    compressor.threshold.setValueAtTime(-12, now)
    compressor.knee.setValueAtTime(6, now)
    compressor.ratio.setValueAtTime(8, now)
    compressor.attack.setValueAtTime(0.003, now)
    compressor.release.setValueAtTime(0.15, now)
    const limiter = audioContext.createDynamicsCompressor()
    limiter.threshold.setValueAtTime(-1, now)
    limiter.knee.setValueAtTime(0, now)
    limiter.ratio.setValueAtTime(20, now)
    limiter.attack.setValueAtTime(0.001, now)
    limiter.release.setValueAtTime(0.1, now)
    outputGain.gain.setValueAtTime(32, now)
    compressor.connect(outputGain)
    outputGain.connect(limiter)
    limiter.connect(audioContext.destination)

    const impact = audioContext.createOscillator()
    const impactGain = audioContext.createGain()
    impact.type = 'triangle'
    impact.frequency.setValueAtTime(115, now)
    impact.frequency.exponentialRampToValueAtTime(38, now + 0.22)
    impactGain.gain.setValueAtTime(0.57, now)
    impactGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36)
    impact.connect(impactGain)
    impactGain.connect(compressor)
    impact.start(now)
    impact.stop(now + 0.36)

    const noiseBuffer = audioContext.createBuffer(1, Math.ceil(audioContext.sampleRate * 0.2), audioContext.sampleRate)
    const noiseData = noiseBuffer.getChannelData(0)
    for (let index = 0; index < noiseData.length; index += 1) {
      noiseData[index] = Math.random() * 2 - 1
    }

    const noise = audioContext.createBufferSource()
    const filter = audioContext.createBiquadFilter()
    const noiseGain = audioContext.createGain()
    noise.buffer = noiseBuffer
    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(900, now)
    noiseGain.gain.setValueAtTime(0.3, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.2)
    noise.connect(filter)
    filter.connect(noiseGain)
    noiseGain.connect(compressor)
    noise.start(now)
    noise.stop(now + 0.2)
    window.setTimeout(() => {
      void audioContext.close()
    }, 500)
  }

  void audioContext.resume().then(playSound).catch((error: unknown) => {
    console.error('Could not play the logout door-slam sound.', error)
  })
}

function triggerLogoutImpact(button: HTMLButtonElement | null) {
  const root = document.documentElement
  const buttonBounds = button?.getBoundingClientRect()
  root.style.setProperty('--logout-impact-x', `${buttonBounds ? buttonBounds.left + buttonBounds.width / 2 : window.innerWidth / 2}px`)
  root.style.setProperty('--logout-impact-y', `${buttonBounds ? buttonBounds.top + buttonBounds.height / 2 : window.innerHeight / 2}px`)
  root.classList.add('logout-impact')
  window.setTimeout(() => {
    root.classList.remove('logout-impact')
    root.style.removeProperty('--logout-impact-x')
    root.style.removeProperty('--logout-impact-y')
  }, 900)
}

function SiteFooter({ contactInfo, socialNetworks, onNavigate }: {
  contactInfo: ContactInfo
  socialNetworks: SocialNetwork[]
  onNavigate: (section: string) => void
}) {
  const [enamadImageFailed, setEnamadImageFailed] = useState(false)
  const sections = [
    { title: 'دسترسی سریع', links: ['خدمات چاپ و تکثیر', 'خدمات', 'رویدادها'] },
  ]

  return (
    <footer className="site-footer">
      <div className="site-footer-content">
        <section className="site-footer-brand">
          <div className="site-footer-brand-heading">
            <img className="brand-wordmark" src="/kafinet-x-wordmark.webp" alt="لوگوی کافی‌نت ایکس" />
          </div>
          <p>خدمات دیجیتال و اداری، ساده‌تر و قابل‌پیگیری.</p>
          {socialNetworks.length > 0 && (
            <nav className="site-footer-social-links" aria-label="شبکه‌های اجتماعی">
              {socialNetworks.map((network) => {
                const label = getSocialNetworkLabel(network.url)
                return (
                  <a key={network.id} href={network.url} target="_blank" rel="noopener noreferrer" aria-label={`باز کردن ${label} در برگهٔ جدید`} title={label}>
                    <img src={network.icon} alt="" />
                  </a>
                )
              })}
            </nav>
          )}
        </section>
        {sections.map((section) => (
          <nav className="site-footer-column" aria-label={section.title} key={section.title}>
            <h2>{section.title}</h2>
            {section.links.map((link) => (
              <button type="button" key={link} onClick={() => onNavigate(link)}>{link}</button>
            ))}
          </nav>
        ))}
        <section className="site-footer-column site-footer-contact">
          <h2>تماس با ما</h2>
          <p><Icon name="mapPin" size={15} />{contactInfo.address}</p>
          <a href={`tel:${normalizeDigits(contactInfo.phone).replace(/[^\d+]/g, '')}`}><Icon name="phone" size={14} /><span dir="ltr">{contactInfo.phone}</span></a>
          {contactInfo.mapUrl.trim() && <a className="site-footer-map" href={contactInfo.mapUrl} target="_blank" rel="noopener noreferrer">مشاهدهٔ موقعیت روی نقشه</a>}
        </section>
        <aside className="site-footer-trust-badges" aria-label="نمادهای اعتماد و پرداخت">
          <a
            className="site-footer-trust-badge site-footer-trust-badge-zarinpal"
            href="https://www.zarinpal.com/trustPage/xcafinet.ir"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="مشاهدهٔ اعتبار درگاه پرداخت زرین‌پال برای xcafinet.ir"
          >
            <img
              src="https://cdn.zarinpal.com/badges/trustLogo/1.png"
              alt="درگاه پرداخت معتبر زرین‌پال"
            />
          </a>
          <a
            className="site-footer-trust-badge site-footer-trust-badge-enamad"
            href="https://trustseal.enamad.ir/?id=700552&amp;Code=VXXUlghgf7rMnNugjZ5VGwMA3Ib31q7F"
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="origin"
            aria-label="مشاهده و اعتبارسنجی نماد اعتماد الکترونیکی"
          >
            {enamadImageFailed ? (
              <>
                <span className="site-footer-trust-badge-icon"><Icon name="check" size={19} /></span>
                <strong>اینماد</strong>
                <small>تصویر نماد بارگذاری نشد</small>
              </>
            ) : (
              <img
                src="https://trustseal.enamad.ir/logo.aspx?id=700552&amp;Code=VXXUlghgf7rMnNugjZ5VGwMA3Ib31q7F"
                alt="نماد اعتماد الکترونیکی"
                referrerPolicy="origin"
                ref={(image) => {
                  image?.setAttribute('code', 'VXXUlghgf7rMnNugjZ5VGwMA3Ib31q7F')
                }}
                onError={() => setEnamadImageFailed(true)}
              />
            )}
          </a>
          <div className="site-footer-trust-badge" hidden />
          <div className="site-footer-trust-badge" hidden />
        </aside>
      </div>
      <div className="site-footer-copyright">© {siteFooterYear} - تمامی حقوق برای سایت کافی‌نت ایکس محفوظ می‌باشد.</div>
      <div className="login-showcase-wave site-footer-wave" aria-hidden="true">
        <svg className="waves site-footer-wave-back" viewBox="0 24 150 28" preserveAspectRatio="none">
          <defs>
            <path id="site-footer-wave-back-shape" d="M-160 44c30 0 58-18 88-18s58 18 88 18 58-18 88-18 58 18 88 18v44h-352z" />
          </defs>
          <g className="parallax">
            <use className="footer-wave-four" href="#site-footer-wave-back-shape" x="48" y="7" />
            <use className="footer-wave-two" href="#site-footer-wave-back-shape" x="48" y="3" />
          </g>
        </svg>
        <img className="site-footer-wave-wordmark" src="/xcafinet-footer.webp" alt="" />
        <svg className="waves site-footer-wave-front" viewBox="0 24 150 28" preserveAspectRatio="none">
          <defs>
            <path id="site-footer-wave-front-shape" d="M-160 44c30 0 58-18 88-18s58 18 88 18 58-18 88-18 58 18 88 18v44h-352z" />
          </defs>
          <g className="parallax">
            <use className="footer-wave-three" href="#site-footer-wave-front-shape" x="48" y="5" />
            <use className="footer-wave-one" href="#site-footer-wave-front-shape" x="48" y="0" />
          </g>
        </svg>
      </div>
    </footer>
  )
}

function AnimatedLogoutButton({ onLogout, label = 'خروج از سایت' }: { onLogout: () => void; label?: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const buttonStateRef = useRef<LogoutButtonState>('default')
  const animationRunningRef = useRef(false)
  const [buttonState, setButtonState] = useState<LogoutButtonState>('default')

  const updateButtonState = (nextState: LogoutButtonState) => {
    buttonStateRef.current = nextState
    setButtonState(nextState)
    for (const [property, value] of Object.entries(logoutButtonStates[nextState])) {
      buttonRef.current?.style.setProperty(property, value)
    }
  }

  const startLogoutAnimation = () => {
    if (animationRunningRef.current || !['default', 'hover'].includes(buttonStateRef.current)) return

    animationRunningRef.current = true
    updateButtonState('walking1')
    window.setTimeout(() => {
      updateButtonState('walking2')
      window.setTimeout(() => {
        triggerLogoutImpact(buttonRef.current)
        playDoorSlamSound()
      }, 350)
      window.setTimeout(() => {
        updateButtonState('falling1')
        window.setTimeout(() => {
          updateButtonState('falling2')
          window.setTimeout(() => {
            updateButtonState('falling3')
            window.setTimeout(() => {
              updateButtonState('default')
              animationRunningRef.current = false
              onLogout()
            }, 1000)
          }, 300)
        }, 400)
      }, 400)
    }, 300)
  }

  const isClicked = buttonState !== 'default' && buttonState !== 'hover'
  const isDoorSlammed = ['walking2', 'falling1', 'falling2', 'falling3'].includes(buttonState)
  const isFalling = ['falling1', 'falling2', 'falling3'].includes(buttonState)

  return (
    <button
      ref={buttonRef}
      type="button"
      className={`logoutButton logoutButton--dark ${isClicked ? 'clicked' : ''} ${isDoorSlammed ? 'door-slammed' : ''} ${isFalling ? 'falling' : ''}`}
      aria-label={label}
      aria-busy={isClicked}
      title={label}
      onMouseEnter={() => {
        if (!animationRunningRef.current && buttonStateRef.current === 'default') updateButtonState('hover')
      }}
      onMouseLeave={() => {
        if (!animationRunningRef.current && buttonStateRef.current === 'hover') updateButtonState('default')
      }}
      onClick={startLogoutAnimation}
    >
      <svg className="doorway" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M93.4 86.3H58.6c-1.9 0-3.4-1.5-3.4-3.4V17.1c0-1.9 1.5-3.4 3.4-3.4h34.8c1.9 0 3.4 1.5 3.4 3.4v65.8c0 1.9-1.5 3.4-3.4 3.4z" />
        <path className="bang" d="M40.5 43.7L26.6 31.4l-2.5 6.7zM41.9 50.4l-19.5-4-1.4 6.3zM40 57.4l-17.7 3.9 3.9 5.7z" />
      </svg>
      <svg className="figure" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="52.1" cy="32.4" r="6.4" />
        <path d="M50.7 62.8c-1.2 2.5-3.6 5-7.2 4-3.2-.9-4.9-3.5-4-7.8.7-3.4 3.1-13.8 4.1-15.8 1.7-3.4 1.6-4.6 7-3.7 4.3.7 4.6 2.5 4.3 5.4-.4 3.7-2.8 15.1-4.2 17.9z" />
        <g className="arm1">
          <path d="M55.5 56.5l-6-9.5c-1-1.5-.6-3.5.9-4.4 1.5-1 3.7-1.1 4.6.4l6.1 10c1 1.5.3 3.5-1.1 4.4-1.5.9-3.5.5-4.5-.9z" />
          <path className="wrist1" d="M69.4 59.9L58.1 58c-1.7-.3-2.9-1.9-2.6-3.7.3-1.7 1.9-2.9 3.7-2.6l11.4 1.9c1.7.3 2.9 1.9 2.6 3.7-.4 1.7-2 2.9-3.8 2.6z" />
        </g>
        <g className="arm2">
          <path d="M34.2 43.6L45 40.3c1.7-.6 3.5.3 4 2 .6 1.7-.3 4-2 4.5l-10.8 2.8c-1.7.6-3.5-.3-4-2-.6-1.6.3-3.4 2-4z" />
          <path className="wrist2" d="M27.1 56.2L32 45.7c.7-1.6 2.6-2.3 4.2-1.6 1.6.7 2.3 2.6 1.6 4.2L33 58.8c-.7 1.6-2.6 2.3-4.2 1.6-1.7-.7-2.4-2.6-1.7-4.2z" />
        </g>
        <g className="leg1">
          <path d="M52.1 73.2s-7-5.7-7.9-6.5c-.9-.9-1.2-3.5-.1-4.9 1.1-1.4 3.8-1.9 5.2-.9l7.9 7c1.4 1.1 1.7 3.5.7 4.9-1.1 1.4-4.4 1.5-5.8.4z" />
          <path className="calf1" d="M52.6 84.4l-1-12.8c-.1-1.9 1.5-3.6 3.5-3.7 2-.1 3.7 1.4 3.8 3.4l1 12.8c.1 1.9-1.5 3.6-3.5 3.7-2 0-3.7-1.5-3.8-3.4z" />
        </g>
        <g className="leg2">
          <path d="M37.8 72.7s1.3-10.2 1.6-11.4 2.4-2.8 4.1-2.6c1.7.2 3.6 2.3 3.4 4l-1.8 11.1c-.2 1.7-1.7 3.3-3.4 3.1-1.8-.2-4.1-2.4-3.9-4.2z" />
          <path className="calf2" d="M29.5 82.3l9.6-10.9c1.3-1.4 3.6-1.5 5.1-.1 1.5 1.4.4 4.9-.9 6.3l-8.5 9.6c-1.3 1.4-3.6 1.5-5.1.1-1.4-1.3-1.5-3.5-.2-5z" />
        </g>
      </svg>
      <svg className="door" viewBox="0 0 100 100" aria-hidden="true">
        <path d="M93.4 86.3H58.6c-1.9 0-3.4-1.5-3.4-3.4V17.1c0-1.9 1.5-3.4 3.4-3.4h34.8c1.9 0 3.4 1.5 3.4 3.4v65.8c0 1.9-1.5 3.4-3.4 3.4z" />
        <circle cx="66" cy="50" r="3.7" />
      </svg>
      <span className="button-text">{label}</span>
    </button>
  )
}

const analyticsVisitorStorageKey = 'xcafinet.analyticsVisitorId'

function getAnalyticsVisitorId() {
  const savedId = localStorage.getItem(analyticsVisitorStorageKey)
  if (savedId && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(savedId)) return savedId

  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
  const visitorId = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  localStorage.setItem(analyticsVisitorStorageKey, visitorId)
  return visitorId
}

function analyticsPathSegment(label: string) {
  return label.normalize('NFKC').trim()
    .replace(/\s+/g, '-')
    .replace(/[^\p{L}\p{N}_~.-]/gu, '')
    .replace(/^-+|-+$/g, '') || 'other'
}

function getAnalyticsPagePath(activeNav: string, activePage: string) {
  const section = analyticsPathSegment(activeNav)
  if (activeNav === 'حساب کاربری' || activeNav === 'خانه') {
    return `/${section}/${analyticsPathSegment(activePage)}`
  }
  return `/${section}`
}

function App() {
  const [role, setRole] = useState<Role>('user')
  const [accountUser, setAccountUser] = useState<AccountUser | null>(null)
  const [apiWalletBalance, setApiWalletBalance] = useState(0)
  const [pendingWithdrawalCount, setPendingWithdrawalCount] = useState(0)
  const [paymentNotice, setPaymentNotice] = useState('')
  const paymentNoticeRef = useRef<HTMLParagraphElement>(null)
  const [profileImages, setProfileImages] = useState<Partial<Record<Role, string>>>(loadProfileImages)
  const [loginState, setLoginState] = useState<LoginState>({ pageOpen: false })
  const [authSessionReady, setAuthSessionReady] = useState(false)
  const [loginNotice, setLoginNotice] = useState('')
  const paymentReturnHandled = useRef(false)
  useEffect(() => {
    if (paymentNotice) paymentNoticeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [paymentNotice])
  const [collapsedSidebars, setCollapsedSidebars] = useState<Record<Role, boolean>>({
    user: false,
    operator: false,
    admin: false,
  })
  const sidebarCollapsed = collapsedSidebars[role]
  const [theme, setTheme] = useState<Theme>(loadTheme)
  const [siteStyle, setSiteStyle] = useState<SiteStyle>(loadSiteStyle)
  const [colleagueChatSettings, setColleagueChatSettings] = useState<ColleagueChatSettings>(loadColleagueChatSettings)
  const [printSettings, setPrintSettings] = useState<PrintSettings>(createDefaultPrintSettings)
  const [supportPageCode, setSupportPageCode] = useState(loadSupportPageCode)
  const [socialNetworks, setSocialNetworks] = useState<SocialNetwork[]>(loadSocialNetworks)
  const [socialNetworksRevision, setSocialNetworksRevision] = useState(0)
  const [contactInfo, setContactInfo] = useState<ContactInfo>(loadContactInfo)
  const [contactInfoRevision, setContactInfoRevision] = useState(0)
  useLayoutEffect(() => {
    const appShell = document.querySelector<HTMLElement>('.app-shell')
    if (!appShell) throw new Error('Could not find the app shell to sync the page background.')
    document.documentElement.style.background = getComputedStyle(appShell).background
  }, [theme, siteStyle])
  const [isMobileApp, setIsMobileApp] = useState(() => isMobileAppExperience())
  const [activeNav, setActiveNavState] = useState<string>(() => (
    getPublicSeoRoute(window.location.pathname)?.nav
      ?? (isMobileAppExperience() ? 'خدمات' : 'خانه')
  ))
  const activeNavRef = useRef(activeNav)
  const setActiveNav: Dispatch<SetStateAction<string>> = (nextNav) => {
    const requestedNav = typeof nextNav === 'function' ? nextNav(activeNavRef.current) : nextNav
    const normalizedNav = requestedNav === 'خانه' && isMobileAppExperience() ? 'خدمات' : requestedNav
    activeNavRef.current = normalizedNav
    setActiveNavState(normalizedNav)
    const route = publicSeoRoutes.find((item) => item.nav === normalizedNav)
    if (route && window.location.pathname !== route.path) {
      window.history.pushState({}, '', `${route.path}${window.location.search}${window.location.hash}`)
    }
  }
  const [siteSeoPages, setSiteSeoPages] = useState<SeoManagedPage[]>(defaultSeoManagedPages)
  useEffect(() => {
    let active = true
    const loadSeoPages = async () => {
      const seo = await apiRequest<SeoSettingsResponse>('/site-seo')
      if (active) setSiteSeoPages(seo.pages)
    }
    const handleSeoSettingsUpdated = () => {
      void loadSeoPages().catch((error: unknown) => {
        console.error('Could not reload public SEO settings.', error)
      })
    }
    void loadSeoPages().catch((error: unknown) => {
      if (active) console.error('Could not load public SEO settings.', error)
    })
    window.addEventListener('site-seo-settings-updated', handleSeoSettingsUpdated)
    return () => {
      active = false
      window.removeEventListener('site-seo-settings-updated', handleSeoSettingsUpdated)
    }
  }, [])
  useEffect(() => {
    const route = getPublicSeoRoute(window.location.pathname)
    const pageId = route?.pageId ?? getSeoPageIdForNav(activeNav)
    const page = siteSeoPages.find((item) => item.id === pageId)
      ?? siteSeoPages.find((item) => item.id === 'home')
    if (!page) return
    const isPublicRoute = role === 'user'
      && !loginState.pageOpen
      && route?.nav === activeNav
    applyPageSeoMetadata(page, isPublicRoute)
  }, [activeNav, loginState.pageOpen, role, siteSeoPages])
  useEffect(() => {
    const handlePopState = () => {
      const route = getPublicSeoRoute(window.location.pathname)
      const nextNav = route?.nav ?? 'خانه'
      activeNavRef.current = nextNav
      setActiveNavState(nextNav)
      setLoginState({ pageOpen: false })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])
  const [serviceView, setServiceView] = useState<ServiceView>('all')
  const [catalog, setCatalog] = useState<ServiceCatalogData>({ categories: [], services: [] })
  const [events, setEvents] = useState<AppEvent[]>([])
  const [publicDataLoading, setPublicDataLoading] = useState(true)
  const [publicDataError, setPublicDataError] = useState('')
  const [cart, setCart] = useState(loadCart)
  const [demoOrders, setDemoOrders] = useState(loadDemoOrders)
  const [adminOperators, setAdminOperators] = useState(() => loadAdminPeople(adminOperatorsStorageKey, 'admin operators'))
  const [blockedServicesByOperator, setBlockedServicesByOperator] = useState(loadOperatorBlockedServices)
  const [demoPrintOrders, setDemoPrintOrders] = useState(loadDemoPrintOrders)
  const [seenDemoPrintOrderIds, setSeenDemoPrintOrderIds] = useState(loadSeenDemoPrintOrderIds)
  const demoWalletBalance = demoOrders.reduce((balance, order) => balance + (order.refundAmount ?? 0), demoWalletInitialBalance)
  const [activeDemoOrderId, setActiveDemoOrderId] = useState<string | null>(null)
  const [operatorAlertOrderId, setOperatorAlertOrderId] = useState<string | null>(null)
  const [requestedConversationId, setRequestedConversationId] = useState<string | null>(null)
  const activeCustomerConversationIdRef = useRef<string | null>(null)
  const [activeCustomerConversationId, setActiveCustomerConversationId] = useState<string | null>(null)
  const [customerConversationLockChecking, setCustomerConversationLockChecking] = useState(false)
  const [customerConversationLockCheckedUserId, setCustomerConversationLockCheckedUserId] = useState<string | null>(null)
  const [customerConversationLockError, setCustomerConversationLockError] = useState('')
  const [customerConversationLockRetry, setCustomerConversationLockRetry] = useState(0)
  const [apiOperatorAlert, setApiOperatorAlert] = useState<{ conversationId: string; customerName: string; userId: string } | null>(null)
  const [operatorChatQueueError, setOperatorChatQueueError] = useState('')
  const [operatorChatJoinError, setOperatorChatJoinError] = useState('')
  const dismissedApiOperatorConversationIds = useRef(new Set<string>())
  const [requestedServiceId, setRequestedServiceId] = useState<string | null>(null)
  const [cartNotice, setCartNotice] = useState('')
  const [activePage, setActivePage] = useState('داشبورد')
  const [range, setRange] = useState('این هفته')
  const [search, setSearch] = useState('')
  const [serviceSearch, setServiceSearch] = useState('')
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [supportMenuOpen, setSupportMenuOpen] = useState(false)
  const [supportWidgetError, setSupportWidgetError] = useState('')
  const syncCartWithCatalog = (nextCatalog: ServiceCatalogData) => {
    const servicesById = new Map(nextCatalog.services.map((service) => [service.id, service]))
    const categoryNamesById = new Map(nextCatalog.categories.map((category) => [category.id, category.name]))
    setCart((current) => {
      let changed = false
      const syncedCart = current.map((item) => {
        const service = servicesById.get(item.serviceId)
        if (!service) return item

        const categoryName = categoryNamesById.get(service.categoryId)
        const syncedItem = {
          ...item,
          name: service.name,
          description: service.description,
          price: service.price,
          ...(categoryName ? { categoryName } : {}),
        }
        if (syncedItem.name !== item.name
          || syncedItem.description !== item.description
          || syncedItem.price !== item.price
          || syncedItem.categoryName !== item.categoryName) {
          changed = true
        }
        return syncedItem
      })
      return changed ? syncedCart : current
    })
  }
  const reloadCatalog = async () => {
    const response = await apiRequest<unknown>('/catalog')
    const nextCatalog = mapApiCatalog(response)
    setCatalog(nextCatalog)
    syncCartWithCatalog(nextCatalog)
    setPublicDataError('')
  }
  const reloadEvents = async () => {
    const response = await apiRequest<unknown>('/events')
    setEvents(mapApiEvents(response))
    setPublicDataError('')
  }
  useEffect(() => {
    let active = true
    void Promise.all([
      apiRequest<unknown>('/catalog').then(mapApiCatalog),
      apiRequest<unknown>('/events').then(mapApiEvents),
      apiRequest<unknown>('/print-prices').then(mapApiPrintPrices),
      apiRequest<Record<string, unknown>>('/site-settings'),
    ]).then(([nextCatalog, nextEvents, nextPrintSettings, siteSettings]) => {
      if (!active) return
      setCatalog(nextCatalog)
      syncCartWithCatalog(nextCatalog)
      setEvents(nextEvents)
      setPrintSettings(nextPrintSettings)
      const savedContactInfo = siteSettings['site.contactInfo']
      if (isContactInfo(savedContactInfo)) {
        setContactInfo(savedContactInfo)
        setContactInfoRevision((revision) => revision + 1)
      }
      const savedSocialNetworks = siteSettings['site.socialNetworks']
      if (Array.isArray(savedSocialNetworks) && savedSocialNetworks.every((network) => (
        typeof network === 'object' && network !== null
        && 'id' in network && typeof network.id === 'string'
        && 'url' in network && typeof network.url === 'string'
        && 'icon' in network && typeof network.icon === 'string'
      ))) {
        setSocialNetworks(savedSocialNetworks as SocialNetwork[])
        setSocialNetworksRevision((revision) => revision + 1)
      }
      const savedStyle = siteSettings['site.style']
      if (typeof savedStyle === 'string' && siteStyleOptions.some((option) => option.id === savedStyle)) setSiteStyle(savedStyle as SiteStyle)
      const savedChatSettings = siteSettings['site.colleagueChatSettings']
      if (isColleagueChatSettings(savedChatSettings)) setColleagueChatSettings(savedChatSettings)
      const savedSupportCode = siteSettings['site.supportPageCode']
      if (typeof savedSupportCode === 'string') setSupportPageCode(savedSupportCode)
      setPublicDataError('')
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not load the public catalog and events.', error)
      setPublicDataError(error instanceof Error ? error.message : 'دریافت خدمات و رویدادها از سرور انجام نشد.')
    }).finally(() => {
      if (active) setPublicDataLoading(false)
    })
    return () => { active = false }
  }, [])
  useEffect(() => {
    let active = true
    if (!accountUser) {
      setApiWalletBalance(0)
      setPendingWithdrawalCount(0)
      return () => { active = false }
    }
    void apiRequest<{ balanceRial: string }>('/wallet').then((wallet) => {
      if (active) setApiWalletBalance(Number(wallet.balanceRial))
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not load the account wallet balance.', error)
    })
    if (accountUser.role === 'ADMIN') {
      void apiRequest<{ total: number }>('/admin/withdrawals?status=PENDING&page=1&pageSize=1').then((result) => {
        if (active) setPendingWithdrawalCount(result.total)
      }).catch((error: unknown) => {
        if (!active) return
        console.error('Could not load pending withdrawal count.', error)
      })
    } else {
      setPendingWithdrawalCount(0)
    }
    return () => { active = false }
  }, [accountUser])
  useEffect(() => {
    let active = true
    void refreshAuthSession().then((session) => {
      if (!active || !session) return
      setAccountUser(session.user)
      setRole(roleFromAccountRole(session.user.role))
      setLoginState({ pageOpen: false })
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not restore the authenticated account session.', error)
      setLoginNotice('وضعیت ورود از سرور دریافت نشد؛ برای ادامه دوباره وارد شوید.')
    }).finally(() => {
      if (active) setAuthSessionReady(true)
    })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (accountUser?.role !== 'CUSTOMER') {
      activeCustomerConversationIdRef.current = null
      setActiveCustomerConversationId(null)
      setCustomerConversationLockChecking(false)
      setCustomerConversationLockCheckedUserId(null)
      setCustomerConversationLockError('')
      return
    }

    let active = true
    let requestPending = false
    const checkCustomerConversation = async () => {
      if (requestPending) return
      requestPending = true
      try {
        const conversations = await apiRequest<Array<{ id: string; type: string; status: string }>>('/chat/conversations')
        if (!active) return
        const openSupportConversations = conversations.filter((conversation) => (
          conversation.type === 'CUSTOMER_SUPPORT' && conversation.status !== 'CLOSED'
        ))
        const currentConversation = openSupportConversations.find((conversation) => (
          conversation.id === activeCustomerConversationIdRef.current
        )) ?? openSupportConversations[0]
        const nextConversationId = currentConversation?.id ?? null
        if (nextConversationId !== activeCustomerConversationIdRef.current) {
          activeCustomerConversationIdRef.current = nextConversationId
          setActiveCustomerConversationId(nextConversationId)
          if (nextConversationId) {
            setRequestedConversationId(nextConversationId)
            setActivePage('گفتگوها')
            setActiveNavState('حساب کاربری')
          }
        }
        setCustomerConversationLockCheckedUserId(accountUser.id)
        setCustomerConversationLockChecking(false)
        setCustomerConversationLockError('')
      } catch (error) {
        if (!active) return
        console.error('Could not verify the customer chat lock.', error)
        setCustomerConversationLockCheckedUserId(accountUser.id)
        setCustomerConversationLockChecking(false)
        setCustomerConversationLockError(error instanceof Error
          ? error.message
          : 'وضعیت گفتگوی فعال از سرور دریافت نشد.')
      } finally {
        requestPending = false
      }
    }

    void checkCustomerConversation()
    const intervalId = window.setInterval(() => { void checkCustomerConversation() }, 5000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [accountUser?.id, accountUser?.role, customerConversationLockRetry])
  useEffect(() => {
    if (!accountUser || role !== 'operator' || accountUser.role !== 'OPERATOR') return
    const operatorUserId = accountUser.id

    let active = true
    const checkOperatorChatQueue = async () => {
      try {
        const queue = await apiRequest<OperatorQueueConversation[]>('/operator/chat/queue')
        if (!active) return
        setOperatorChatQueueError('')
        const queuedIds = new Set(queue.map((conversation) => conversation.id))
        for (const dismissedId of dismissedApiOperatorConversationIds.current) {
          if (!queuedIds.has(dismissedId)) dismissedApiOperatorConversationIds.current.delete(dismissedId)
        }
        const incoming = queue.find((conversation) => !dismissedApiOperatorConversationIds.current.has(conversation.id))
        if (!incoming) {
          setApiOperatorAlert((current) => current?.userId === operatorUserId ? null : current)
          return
        }

        const customerName = incoming.participants.find((participant) => participant.user.role === 'CUSTOMER')?.user.fullName?.trim() || 'کاربر'
        setApiOperatorAlert((current) => current?.userId === operatorUserId && queue.some((conversation) => conversation.id === current.conversationId)
          ? current
          : { conversationId: incoming.id, customerName, userId: operatorUserId })
        setActivePage('گفتگوها')
        setActiveNavState('حساب کاربری')
      } catch (error) {
        if (!active) return
        console.error('Could not check the operator chat queue.', error)
        setOperatorChatQueueError(error instanceof Error ? error.message : 'دریافت گفتگوهای تازه از سرور انجام نشد.')
      }
    }

    void checkOperatorChatQueue()
    const intervalId = window.setInterval(() => { void checkOperatorChatQueue() }, 5000)
    return () => {
      active = false
      window.clearInterval(intervalId)
    }
  }, [accountUser, role])
  const handleApiConversationOpened = (conversationId: string, status: string) => {
    setRequestedConversationId(null)
    if (accountUser?.role !== 'CUSTOMER' || status === 'CLOSED') return
    activeCustomerConversationIdRef.current = conversationId
    setActiveCustomerConversationId(conversationId)
    setCustomerConversationLockError('')
  }
  const openPaidOrderConversation = async (orderId: string): Promise<void> => {
    const order = await apiRequest<{ parentOrderId: string | null }>(`/orders/${encodeURIComponent(orderId)}`)
    const conversation = await apiRequest<{ id: string; status: string }>('/chat/conversations', {
      method: 'POST',
      body: JSON.stringify({ orderId: order.parentOrderId ?? orderId }),
    })
    if (accountUser?.role === 'CUSTOMER' && conversation.status !== 'CLOSED') {
      activeCustomerConversationIdRef.current = conversation.id
      setActiveCustomerConversationId(conversation.id)
    }
    setRequestedConversationId(conversation.id)
    setActivePage('گفتگوها')
    setActiveNavState('حساب کاربری')
  }
  useEffect(() => {
    if (paymentReturnHandled.current) return
    const url = new URL(window.location.href)
    const paymentStatus = url.searchParams.get('paymentStatus')
    const paymentId = url.searchParams.get('paymentId')
    if (!paymentStatus || !paymentId) return
    paymentReturnHandled.current = true
    url.searchParams.delete('paymentStatus')
    url.searchParams.delete('paymentId')
    window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`)
    void apiRequest<{
      status: 'PENDING' | 'SUCCEEDED' | 'FAILED'
      purpose: 'ORDER' | 'WALLET_TOP_UP'
      orderId: string | null
      orderType: 'SERVICE' | 'PRINT' | 'ADDITIONAL' | null
    }>(`/payments/${encodeURIComponent(paymentId)}`).then(async (payment) => {
      const succeeded = payment.status === 'SUCCEEDED' && paymentStatus === 'succeeded'
      setPaymentNotice(succeeded ? 'پرداخت توسط درگاه و سرور تأیید شد.' : paymentStatus === 'cancelled' || payment.status === 'FAILED'
        ? 'پرداخت تکمیل نشد یا توسط کاربر لغو شد؛ هیچ موفقیتی ثبت نشده است.'
        : 'وضعیت پرداخت در سرور تأیید نشده است؛ برای پیگیری دوباره تلاش کنید.')
      if (succeeded && payment.purpose === 'ORDER' && (payment.orderType === 'SERVICE' || payment.orderType === 'ADDITIONAL')) {
        if (!payment.orderId) {
          setPaymentNotice('پرداخت تأیید شد، اما شناسهٔ سفارش برای بازکردن گفتگوی اختصاصی دریافت نشد. سفارش را از بخش سفارشات پیگیری کنید.')
          setActivePage('سفارشات')
          setActiveNavState('حساب کاربری')
          return
        }
        try {
          await openPaidOrderConversation(payment.orderId)
        } catch (error) {
          console.error('Payment succeeded, but the service conversation could not be opened.', error)
          setPaymentNotice('پرداخت تأیید شد، اما بازکردن گفتگوی اختصاصی انجام نشد. سفارش را از بخش سفارشات پیگیری کنید.')
          setActivePage('سفارشات')
          setActiveNavState('حساب کاربری')
        }
        return
      }
      setActivePage(payment.purpose === 'WALLET_TOP_UP' ? 'کیف پول' : payment.purpose === 'ORDER' ? 'سفارشات' : 'داشبورد')
      setActiveNavState('حساب کاربری')
    }).catch((error: unknown) => {
      console.error('Could not verify the payment return with the API.', error)
      setPaymentNotice(error instanceof Error ? `بازگشت از درگاه دریافت شد، اما بررسی پرداخت انجام نشد: ${error.message}` : 'بررسی پرداخت از سرور انجام نشد.')
    })
  }, [])
  const operatorIds = useMemo(() => [...new Set([...demoOperators.map((operator) => operator.id), ...adminOperators.map((operator) => operator.id)])], [adminOperators])

  useEffect(() => {
    const syncDemoOrders = (event: StorageEvent) => {
      if (event.key !== demoOrdersStorageKey && event.key !== null) return

      const nextOrders = loadDemoOrders()
      const existingOrderIds = new Set(demoOrders.map((order) => order.id))
      const incomingOrder = role === 'operator'
        ? nextOrders.find((order) => (
            !existingOrderIds.has(order.id)
            && !order.parentOrderId
            && (order.conversationStatus ?? 'open') === 'open'
            && operatorIds.includes(order.operatorId)
          ))
        : undefined

      setDemoOrders((currentOrders) => (
        JSON.stringify(currentOrders) === JSON.stringify(nextOrders) ? currentOrders : nextOrders
      ))

      if (incomingOrder) {
        setActivePage('گفتگوها')
        setActiveNavState('حساب کاربری')
        setActiveDemoOrderId(incomingOrder.id)
        setOperatorAlertOrderId(incomingOrder.id)
      }
    }

    window.addEventListener('storage', syncDemoOrders)
    return () => window.removeEventListener('storage', syncDemoOrders)
  }, [demoOrders, operatorIds, role])
  const [mobileSupportFullScreen, setMobileSupportFullScreen] = useState(false)
  const compactSupportMenuRef = useRef<HTMLDivElement>(null)
  const desktopSupportMenuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mobileViewport = window.matchMedia('(max-width: 1120px)')
    const standaloneApp = window.matchMedia('(display-mode: standalone)')
    const syncNavigationMode = () => {
      const isMobileExperience = mobileViewport.matches || standaloneApp.matches
      setIsMobileApp(isMobileExperience)
      if (isMobileExperience) {
        setActiveNavState((currentNav) => currentNav === 'خانه' ? 'خدمات' : currentNav)
      }
    }

    mobileViewport.addEventListener('change', syncNavigationMode)
    standaloneApp.addEventListener('change', syncNavigationMode)
    syncNavigationMode()
    return () => {
      mobileViewport.removeEventListener('change', syncNavigationMode)
      standaloneApp.removeEventListener('change', syncNavigationMode)
    }
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [activeNav, activePage])

  useEffect(() => {
    try {
      void apiRequest<void>('/analytics/page-view', {
        method: 'POST',
        body: JSON.stringify({
          visitorId: getAnalyticsVisitorId(),
          path: getAnalyticsPagePath(activeNav, activePage),
        }),
      }).catch((cause: unknown) => {
        console.error('Could not record the page view.', cause)
      })
    } catch (cause) {
      console.error('Could not prepare page-view analytics.', cause)
    }
  }, [activeNav, activePage])

  useEffect(() => {
    const className = 'goftino-mobile-fullscreen'
    document.documentElement.classList.toggle(className, mobileSupportFullScreen)
    return () => document.documentElement.classList.remove(className)
  }, [mobileSupportFullScreen])

  useEffect(() => {
    const syncSettings = (event: StorageEvent) => {
      if (event.key === demoPrintOrdersStorageKey || event.key === null) setDemoPrintOrders(loadDemoPrintOrders())
      if (event.key === demoPrintOrdersSeenStorageKey || event.key === null) setSeenDemoPrintOrderIds(loadSeenDemoPrintOrderIds())
    }

    window.addEventListener('storage', syncSettings)
    return () => window.removeEventListener('storage', syncSettings)
  }, [])

  useEffect(() => {
    const cleanupExpiredMessages = () => {
      let didCleanup = false
      for (const storageKey of [colleagueChatMessagesStorageKey, managerPrivateChatMessagesStorageKey]) {
        const messages = loadColleagueChatMessages(storageKey)
        const retained = pruneColleagueChatMessages(messages, colleagueChatSettings.retentionHours)
        if (retained.length === messages.length) continue

        try {
          localStorage.setItem(storageKey, JSON.stringify(retained))
          didCleanup = true
        } catch (error) {
          console.error('Could not clean up expired colleague chat messages.', error)
        }
      }

      if (didCleanup) window.dispatchEvent(new Event(colleagueChatCleanupEvent))
    }

    cleanupExpiredMessages()
    const cleanupInterval = window.setInterval(cleanupExpiredMessages, 60_000)
    return () => window.clearInterval(cleanupInterval)
  }, [colleagueChatSettings.retentionHours])

  const saveAdminSetting = async (key: string, value: unknown) => {
    if (accountUser?.role !== 'ADMIN') throw new Error('ذخیرهٔ تنظیمات فقط برای مدیر مجاز است.')
    await apiRequest(`/admin/settings/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    })
  }

  const saveColleagueChatSettings = async (settings: ColleagueChatSettings): Promise<boolean> => {
    try {
      await saveAdminSetting('site.colleagueChatSettings', settings)
    } catch (error) {
      console.error('Could not save colleague chat settings to the server.', error)
      setPaymentNotice(error instanceof Error ? error.message : 'ذخیرهٔ تنظیمات چت همکاران انجام نشد.')
      return false
    }

    setColleagueChatSettings(settings)
    if (!settings.enabled) setActivePage((current) => current === 'چت همکاران' ? 'داشبورد' : current)
    return true
  }

  const savePrintSettings = async (settings: PrintSettings): Promise<boolean> => {
    try {
      await apiRequest('/admin/print-prices', {
        method: 'PUT',
        body: JSON.stringify(serializePrintSettings(settings)),
      })
    } catch (error) {
      console.error('Could not save print prices to the server.', error)
      return false
    }

    setPrintSettings(settings)
    return true
  }

  const updateDemoPrintOrderStatus = (orderId: string, status: DemoPrintOrderStatus): string | null => {
    if (!demoPrintOrders.some((order) => order.id === orderId)) {
      return 'این سفارش دیگر در فهرست سفارش‌ها وجود ندارد.'
    }

    const nextOrders = demoPrintOrders.map((order) => (
      order.id === orderId ? { ...order, status } : order
    ))
    try {
      localStorage.setItem(demoPrintOrdersStorageKey, JSON.stringify(nextOrders))
    } catch (error) {
      console.error('Could not save the updated demo print order status.', error)
      return 'ذخیرهٔ وضعیت انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.'
    }

    setDemoPrintOrders(nextOrders)
    return null
  }

  const saveDemoPrintOrder = async (draft: DemoPrintOrderDraft, files: File[]): Promise<string | null> => {
    if (!accountUser) {
      openLoginPage()
      throw new Error('برای ثبت سفارش چاپ ابتدا وارد حساب کاربری شوید.')
    }
    if (!Number.isSafeInteger(draft.quantity) || draft.quantity < minimumPrintOrderQuantity || draft.quantity > maximumPrintOrderQuantity) {
      throw new Error(`تعداد سفارش باید بین ${minimumPrintOrderQuantity} تا ${maximumPrintOrderQuantity} برگ باشد.`)
    }
    const uploadedFileIds: string[] = []
    let order: { id: string; orderNumber: string } | null = null
    try {
      for (const file of files) {
        const formData = new FormData()
        formData.append('file', file)
        const uploaded = await apiRequest<{ id: string }>('/files', { method: 'POST', body: formData })
        uploadedFileIds.push(uploaded.id)
      }
      const created = await apiRequest<{ id: string; orderNumber: string }>('/print-orders', {
        method: 'POST',
        body: JSON.stringify({
          mode: draft.printType === 'bw' ? 'BLACK_AND_WHITE' : 'COLOR',
          paperSize: draft.paperSize,
          sides: draft.printSides === 'single' ? 'SINGLE' : 'DOUBLE',
          content: draft.printContent === 'text' ? 'TEXT' : draft.printContent === 'image' ? 'IMAGE' : 'COMBINED',
          quantity: draft.quantity,
          deliveryMethod: draft.deliveryMethod === 'post' ? 'POST' : 'COURIER',
          paymentMethod: draft.paymentMethod === 'wallet' ? 'WALLET' : 'CARD',
          notes: draft.notes,
          fileIds: uploadedFileIds,
        }),
      })
      order = created
    } catch (error) {
      console.error('Could not create the print order through the API.', error)
      if (!order) {
        await Promise.all(uploadedFileIds.map((id) => apiRequest<void>(`/files/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch((cleanupError: unknown) => {
          console.error('Could not remove an unused print-order upload.', cleanupError)
        })))
      }
      throw error
    }

    if (draft.paymentMethod === 'bankCard') {
      try {
        const payment = await apiRequest<{ startUrl?: string }>('/payments', {
          method: 'POST',
          body: JSON.stringify({ purpose: 'ORDER', orderId: order.id, idempotencyKey: crypto.randomUUID() }),
        })
        if (!payment.startUrl) throw new Error('درگاه پرداخت نشانی شروع پرداخت را برنگرداند.')
        window.location.assign(payment.startUrl)
      } catch (error) {
        console.error('The print order was created, but its card payment could not be started.', error)
        setPaymentNotice(`سفارش ${order.orderNumber} ثبت شد؛ پرداخت آغاز نشد. از صفحهٔ سفارش‌های چاپ پرداخت را ادامه دهید. ${error instanceof Error ? error.message : ''}`)
        setActivePage('سفارشات چاپ')
        setActiveNav('حساب کاربری')
      }
    } else {
      void apiRequest<{ balanceRial: string }>('/wallet').then((wallet) => setApiWalletBalance(Number(wallet.balanceRial))).catch((error: unknown) => {
        console.error('Could not refresh wallet after a print order.', error)
      })
    }
    return order.orderNumber
  }

  const markPendingDemoPrintOrdersAsSeen = () => {
    const newlySeenIds = demoPrintOrders
      .filter((order) => order.status === 'در انتظار بررسی' && !seenDemoPrintOrderIds.includes(order.id))
      .map((order) => order.id)
    if (newlySeenIds.length === 0) return

    const nextSeenIds = [...new Set([...seenDemoPrintOrderIds, ...newlySeenIds])]
    try {
      localStorage.setItem(demoPrintOrdersSeenStorageKey, JSON.stringify(nextSeenIds))
    } catch (error) {
      console.error('Could not mark the demo print orders as viewed.', error)
      return
    }

    setSeenDemoPrintOrderIds(nextSeenIds)
  }

  const saveSupportPageCode = async (code: string): Promise<boolean> => {
    try {
      await saveAdminSetting('site.supportPageCode', code)
    } catch (error) {
      console.error('Could not save the support page code to the server.', error)
      setPaymentNotice(error instanceof Error ? error.message : 'ذخیرهٔ کد پشتیبانی انجام نشد.')
      return false
    }

    setSupportPageCode(code)
    return true
  }

  const saveSocialNetworks = async (networks: SocialNetwork[]): Promise<boolean> => {
    try {
      await saveAdminSetting('site.socialNetworks', networks)
    } catch (error) {
      console.error('Could not save social network settings to the server.', error)
      setPaymentNotice(error instanceof Error ? error.message : 'ذخیرهٔ شبکه‌های اجتماعی انجام نشد.')
      return false
    }

    setSocialNetworks(networks)
    return true
  }

  const saveContactInfo = async (info: ContactInfo): Promise<boolean> => {
    try {
      await saveAdminSetting('site.contactInfo', info)
    } catch (error) {
      console.error('Could not save contact information to the server.', error)
      setPaymentNotice(error instanceof Error ? error.message : 'ذخیرهٔ اطلاعات تماس انجام نشد.')
      return false
    }

    setContactInfo(info)
    setContactInfoRevision((revision) => revision + 1)
    return true
  }

  const updateSiteStyle = (style: SiteStyle) => {
    setSiteStyle(style)
    if (accountUser?.role !== 'ADMIN') return
    void saveAdminSetting('site.style', style).catch((error: unknown) => {
      console.error('Could not save site appearance to the server.', error)
      setPaymentNotice(error instanceof Error ? error.message : 'ذخیرهٔ ظاهر سایت انجام نشد.')
    })
  }

  const updateProfileImage = (image: string | null): boolean => {
    const nextImages = { ...profileImages }
    if (image) nextImages[role] = image
    else delete nextImages[role]

    try {
      localStorage.setItem(profileImagesStorageKey, JSON.stringify(nextImages))
      setProfileImages(nextImages)
      return true
    } catch (error) {
      console.error('Could not save the profile image.', error)
      return false
    }
  }

  const openLoginPage = () => {
    setLoginNotice('')
    setLoginState((current) => ({ ...current, pageOpen: true }))
  }

  const openAccountPage = () => {
    if (!accountUser) {
      openLoginPage()
      return
    }
    setActivePage('داشبورد')
    setActiveNav('حساب کاربری')
  }

  const handleLogin = (session: AuthSession) => {
    setAccountUser(session.user)
    setRole(roleFromAccountRole(session.user.role))
    setLoginNotice('')
    setLoginState({ pageOpen: false })
    setActivePage('داشبورد')
    setActiveNav('حساب کاربری')
  }

  const handleLogout = async () => {
    try {
      await logoutFromApi()
    } catch (error) {
      console.error('The server could not revoke the current session.', error)
      setLoginNotice('سرور خروج را تأیید نکرد؛ نشست این دستگاه ممکن است هنوز روی سرور معتبر باشد.')
      setAccountUser(null)
      setRole('user')
      setLoginState({ pageOpen: true })
      setActiveNav('خدمات')
      return
    }
    setAccountUser(null)
    setRole('user')
    setLoginState({ pageOpen: false })
    setActiveNav('خدمات')
  }

  useEffect(() => {
    try {
      localStorage.setItem(cartStorageKey, JSON.stringify(cart))
    } catch (error) {
      console.error('Could not save the shopping cart.', error)
    }
  }, [cart])

  useEffect(() => {
    try {
      localStorage.setItem(demoOrdersStorageKey, JSON.stringify(demoOrders))
    } catch (error) {
      console.error('Could not save the demo orders.', error)
    }
  }, [demoOrders])

  useEffect(() => {
    try {
      localStorage.setItem(themeStorageKey, theme)
    } catch (error) {
      console.error('Could not save the theme preference.', error)
    }
  }, [theme])

  useEffect(() => {
    try {
      localStorage.setItem(siteStyleStorageKey, siteStyle)
    } catch (error) {
      console.error('Could not save the site style.', error)
    }
  }, [siteStyle])

  useEffect(() => {
    if (!supportMenuOpen) return

    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && ![compactSupportMenuRef.current, desktopSupportMenuRef.current].some((ref) => ref?.contains(target))) {
        setSupportMenuOpen(false)
      }
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSupportMenuOpen(false)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [supportMenuOpen])

  const addCategory = async (category: CatalogCategory): Promise<CatalogCategory> => {
    const created = await apiRequest<{ id: string }>('/admin/service-categories', {
      method: 'POST',
      body: JSON.stringify({
        name: category.name,
        description: category.description,
        icon: category.icon ?? '',
        sortOrder: catalog.categories.length,
      }),
    })
    if (!created.id) throw new Error('سرور دسته‌بندی را ایجاد کرد اما شناسهٔ آن را برنگرداند.')
    await reloadCatalog()
    return { ...category, id: created.id }
  }

  const updateCategory = async (updatedCategory: CatalogCategory): Promise<void> => {
    await apiRequest(`/admin/service-categories/${encodeURIComponent(updatedCategory.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: updatedCategory.name,
        description: updatedCategory.description,
        icon: updatedCategory.icon ?? '',
      }),
    })
    await reloadCatalog()
  }

  const deleteCategory = async (categoryId: string): Promise<void> => {
    const serviceIds = new Set(catalog.services.filter((service) => service.categoryId === categoryId).map((service) => service.id))
    await apiRequest(`/admin/service-categories/${encodeURIComponent(categoryId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })
    await reloadCatalog()
    setCart((current) => current.filter((item) => !serviceIds.has(item.serviceId)))
  }

  const addService = async (service: CatalogService): Promise<void> => {
    await apiRequest('/admin/services', {
      method: 'POST',
      body: JSON.stringify({
        categoryId: service.categoryId,
        name: service.name,
        description: service.description,
        priceRial: String(service.price),
        icon: service.icon ?? '',
        isActive: true,
      }),
    })
    await reloadCatalog()
  }

  const addEvent = async (event: AppEvent): Promise<void> => {
    await apiRequest('/admin/events', {
      method: 'POST',
      body: JSON.stringify({
        title: event.title,
        startAt: `${event.startDate}T00:00:00.000Z`,
        endAt: `${event.endDate}T23:59:59.999Z`,
        ...(event.categoryId ? { categoryId: event.categoryId } : {}),
        ...(event.serviceId ? { serviceId: event.serviceId } : {}),
      }),
    })
    await reloadEvents()
  }

  const deleteEvent = async (eventId: string): Promise<void> => {
    await apiRequest(`/admin/events/${encodeURIComponent(eventId)}`, { method: 'DELETE' })
    await reloadEvents()
  }

  const updateService = async (updatedService: CatalogService): Promise<void> => {
    await apiRequest(`/admin/services/${encodeURIComponent(updatedService.id)}`, {
      method: 'PATCH',
      body: JSON.stringify({
        categoryId: updatedService.categoryId,
        name: updatedService.name,
        description: updatedService.description,
        priceRial: String(updatedService.price),
        icon: updatedService.icon ?? '',
      }),
    })
    await reloadCatalog()
    const categoryName = catalog.categories.find((category) => category.id === updatedService.categoryId)?.name
    setCart((current) => current.map((item) => item.serviceId === updatedService.id
      ? { ...item, name: updatedService.name, description: updatedService.description, price: updatedService.price, ...(categoryName ? { categoryName } : {}) }
      : item))
  }

  const deleteService = async (serviceId: string): Promise<void> => {
    await apiRequest(`/admin/services/${encodeURIComponent(serviceId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: false }),
    })
    await reloadCatalog()
    setCart((current) => current.filter((item) => item.serviceId !== serviceId))
  }

  const addToCart = (service: CatalogService, categoryName: string) => {
    setCart((current) => {
      const existing = current.find((item) => item.serviceId === service.id)
      if (existing) {
        return current.map((item) => item.serviceId === service.id ? { ...item, quantity: item.quantity + 1 } : item)
      }

      return [...current, {
        serviceId: service.id,
        categoryName,
        name: service.name,
        description: service.description,
        price: service.price,
        quantity: 1,
      }]
    })
    setCartNotice(`«${service.name}» به سبد خرید اضافه شد.`)
  }

  const changeCartQuantity = (serviceId: string, change: number) => {
    setCart((current) => current.flatMap((item) => {
      if (item.serviceId !== serviceId) return [item]
      const quantity = item.quantity + change
      return quantity > 0 ? [{ ...item, quantity }] : []
    }))
  }

  const removeFromCart = (serviceId: string) => {
    setCart((current) => current.filter((item) => item.serviceId !== serviceId))
  }

  const saveOperatorBlockedServices = (nextBlockedServices: OperatorBlockedServices): boolean => {
    try {
      localStorage.setItem(operatorBlockedServicesStorageKey, JSON.stringify(nextBlockedServices))
    } catch (error) {
      console.error('Could not save operator service access.', error)
      return false
    }

    setBlockedServicesByOperator(nextBlockedServices)
    return true
  }

  const completeDemoPayment = async (paymentMethod: PaymentMethod): Promise<void> => {
    if (!accountUser) {
      openLoginPage()
      throw new Error('برای ثبت سفارش ابتدا وارد حساب کاربری شوید.')
    }
    if (cart.length === 0) throw new Error('سبد خرید خالی است.')
    try {
      if (paymentMethod === 'bankCard') {
        const checkout = await apiRequest<{ startUrl?: string }>('/payments/order-checkout', {
          method: 'POST',
          body: JSON.stringify({
            items: cart.map((item) => ({ serviceId: item.serviceId, quantity: item.quantity })),
            idempotencyKey: crypto.randomUUID(),
          }),
        })
        if (!checkout.startUrl) throw new Error('درگاه پرداخت نشانی شروع پرداخت را برنگرداند.')
        setCart([])
        window.location.assign(checkout.startUrl)
        return
      }

      const order = await apiRequest<{ id: string }>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod: 'WALLET',
          items: cart.map((item) => ({ serviceId: item.serviceId, quantity: item.quantity })),
        }),
      })
      setCart([])
      void apiRequest<{ balanceRial: string }>('/wallet').then((wallet) => setApiWalletBalance(Number(wallet.balanceRial))).catch((error: unknown) => {
        console.error('Could not refresh wallet after a service order.', error)
      })
      try {
        await openPaidOrderConversation(order.id)
      } catch (error) {
        console.error('Wallet payment succeeded, but the service conversation could not be opened.', error)
        setPaymentNotice('پرداخت با کیف پول ثبت شد، اما بازکردن گفتگوی اختصاصی انجام نشد. سفارش را از بخش سفارشات پیگیری کنید.')
        setActivePage('سفارشات')
        setActiveNavState('حساب کاربری')
      }
    } catch (error) {
      console.error('Could not complete the service checkout through the API.', error)
      throw error
    }
  }

  const updateDemoOrder = (orderId: string, update: (order: DemoOrder) => DemoOrder): boolean => {
    if (!demoOrders.some((order) => order.id === orderId)) {
      console.error(`Could not update missing demo order ${orderId}.`)
      return false
    }

    const nextOrders = demoOrders.map((order) => order.id === orderId ? update(order) : order)
    try {
      localStorage.setItem(demoOrdersStorageKey, JSON.stringify(nextOrders))
    } catch (error) {
      console.error('Could not save the updated demo order.', error)
      return false
    }

    setDemoOrders(nextOrders)
    return true
  }

  const closeDemoConversation = (orderId: string): boolean => {
    const order = demoOrders.find((item) => item.id === orderId)
    if (!order) {
      console.error(`Could not close missing demo conversation ${orderId}.`)
      return false
    }

    if (order.conversationStatus === 'closed') return true

    return updateDemoOrder(orderId, (currentOrder) => ({
      ...currentOrder,
      conversationStatus: 'closed',
    }))
  }

  const deferDemoConversation = (orderId: string, deferred: boolean): boolean => {
    const order = demoOrders.find((item) => item.id === orderId)
    if (!order || order.conversationStatus === 'closed') {
      console.error(`Could not ${deferred ? 'defer' : 'resume'} demo conversation ${orderId}.`)
      return false
    }

    const conversationStatus = deferred ? 'deferred' : 'open'
    if ((order.conversationStatus ?? 'open') === conversationStatus) return true

    return updateDemoOrder(orderId, (currentOrder) => ({
      ...currentOrder,
      conversationStatus,
    }))
  }

  const acknowledgeOperatorAlert = (): boolean => {
    if (!operatorAlertOrderId) {
      console.error('Could not acknowledge an operator alert without an active order.')
      return false
    }

    const order = demoOrders.find((item) => item.id === operatorAlertOrderId)
    if (!order) {
      console.error(`Could not acknowledge missing demo order ${operatorAlertOrderId}.`)
      return false
    }

    if (order.operatorConnectionStatus !== 'connected' && !updateDemoOrder(order.id, (currentOrder) => ({
      ...currentOrder,
      operatorConnectionStatus: 'connected',
    }))) return false

    setOperatorAlertOrderId(null)
    return true
  }

  const acknowledgeApiOperatorAlert = async (conversationId: string): Promise<boolean> => {
    if (!accountUser || role !== 'operator' || accountUser.role !== 'OPERATOR') {
      console.error('Could not acknowledge an API operator alert without an active operator account.')
      setOperatorChatJoinError('حساب اپراتور برای اتصال به این گفتگو در دسترس نیست.')
      dismissApiOperatorAlert(conversationId)
      return true
    }
    try {
      await apiRequest(`/chat/conversations/${encodeURIComponent(conversationId)}/join`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      setOperatorChatJoinError('')
      setRequestedConversationId(conversationId)
      setApiOperatorAlert((current) => current?.conversationId === conversationId ? null : current)
      setActivePage('گفتگوها')
      setActiveNavState('حساب کاربری')
      return true
    } catch (error) {
      console.error('Could not join the incoming API conversation.', error)
      dismissedApiOperatorConversationIds.current.add(conversationId)
      setOperatorChatJoinError(error instanceof Error ? error.message : 'پیوستن به گفتگوی تازه انجام نشد.')
      setApiOperatorAlert((current) => current?.conversationId === conversationId ? null : current)
      return true
    }
  }

  const dismissApiOperatorAlert = (conversationId: string) => {
    dismissedApiOperatorConversationIds.current.add(conversationId)
    setApiOperatorAlert((current) => current?.conversationId === conversationId ? null : current)
  }

  const submitDemoOperatorRating = (orderId: string, ratingDetails: Omit<DemoOperatorRating, 'createdAt'>): boolean => {
    const order = demoOrders.find((item) => item.id === orderId)
    if (role !== 'user' || !order || order.userId !== demoUserId || order.conversationStatus !== 'closed' || order.operatorRating) {
      console.error(`Could not submit an operator rating for demo conversation ${orderId}.`)
      return false
    }

    const rating: DemoOperatorRating = { ...ratingDetails, createdAt: new Date().toISOString() }
    if (!isDemoOperatorRating(rating)) {
      console.error(`The operator rating for demo conversation ${orderId} is invalid.`)
      return false
    }

    return updateDemoOrder(orderId, (currentOrder) => ({
      ...currentOrder,
      operatorRating: rating,
    }))
  }

  const cancelDemoOrder = (orderId: string): number | null => {
    const order = demoOrders.find((item) => item.id === orderId)
    if (!order || order.status !== 'در حال انجام') {
      console.error(`Could not cancel inactive demo order ${orderId}.`)
      return null
    }

    const cancellationFee = Math.round(order.totalPrice * 0.25)
    const refundAmount = order.totalPrice - cancellationFee
    if (!Number.isSafeInteger(cancellationFee) || !Number.isSafeInteger(refundAmount) || !Number.isSafeInteger(demoWalletBalance + refundAmount)) {
      console.error('The demo order refund exceeds the supported range.')
      return null
    }

    const saved = updateDemoOrder(orderId, (currentOrder) => ({
      ...currentOrder,
      status: 'انصراف توسط کاربر',
      cancellationFee,
      refundAmount,
      additionalServices: (currentOrder.additionalServices ?? []).map((service) => (
        service.status === 'pending' || service.status === 'processing'
          ? { ...service, status: 'cancelled' }
          : service
      )),
    }))
    return saved ? refundAmount : null
  }

  const sendDemoMessage = (orderId: string, text: string, senderRole: 'user' | 'operator', attachment?: DemoAttachment, replyTo?: DemoMessageReply): boolean => {
    const normalizedText = text.trim()
    if (!normalizedText && !attachment) return false

    const order = demoOrders.find((item) => item.id === orderId)
    if (senderRole === 'user' && order?.conversationStatus === 'closed') {
      console.error(`Could not send a user message to closed demo conversation ${orderId}.`)
      return false
    }

    return updateDemoOrder(orderId, (order) => ({
      ...order,
      messages: [...order.messages, {
        id: `message-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
        senderRole,
        senderName: senderRole === 'user' ? demoUserName : order.operatorName,
        text: normalizedText,
        createdAt: new Date().toISOString(),
        ...(attachment ? { attachment } : {}),
        ...(replyTo ? { replyTo } : {}),
      }],
    }))
  }

  const editDemoMessage = (orderId: string, messageId: string, text: string, senderRole: 'user' | 'operator'): boolean => {
    const normalizedText = text.trim()
    const order = demoOrders.find((item) => item.id === orderId)
    const message = order?.messages.find((item) => item.id === messageId)
    if (!normalizedText || !message || message.senderRole !== senderRole) {
      console.error(`Could not edit message ${messageId} in demo conversation ${orderId}.`)
      return false
    }

    return updateDemoOrder(orderId, (currentOrder) => ({
      ...currentOrder,
      messages: currentOrder.messages.map((item) => item.id === messageId ? { ...item, text: normalizedText } : item),
    }))
  }

  const offerDemoAdditionalService = (orderId: string, item: CartItem): boolean => {
    if (!isCartItem(item)) {
      console.error('Could not add an invalid service to the demo order.')
      return false
    }

    if (!demoOrders.some((order) => order.id === orderId && order.status === 'در حال انجام')) {
      console.error(`Could not add a service to inactive demo order ${orderId}.`)
      return false
    }

    const additionalService: DemoAdditionalService = {
      id: `extra-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      orderId: createDemoOrderId(),
      item: { ...item },
      status: 'pending',
      createdAt: new Date().toISOString(),
    }

    return updateDemoOrder(orderId, (order) => ({
      ...order,
      additionalServices: [...(order.additionalServices ?? []), additionalService],
    }))
  }

  const startDemoAdditionalServicePayment = (orderId: string, serviceId: string): boolean => {
    const order = demoOrders.find((item) => item.id === orderId)
    const service = order?.additionalServices?.find((item) => item.id === serviceId)
    if (!order || order.status !== 'در حال انجام' || !service || (service.status !== 'pending' && service.status !== 'failed')) {
      console.error(`Could not start the additional service payment for order ${orderId}.`)
      return false
    }

    return updateDemoOrder(orderId, (currentOrder) => ({
      ...currentOrder,
      additionalServices: (currentOrder.additionalServices ?? []).map((item) => item.id === serviceId
        ? { ...item, status: 'processing' }
        : item),
    }))
  }

  const completeDemoAdditionalServicePayment = (orderId: string, serviceId: string, successful: boolean): boolean => {
    const order = demoOrders.find((item) => item.id === orderId)
    const service = order?.additionalServices?.find((item) => item.id === serviceId)
    if (!order || order.status !== 'در حال انجام' || !service || service.status !== 'processing') {
      console.error(`Could not finish the additional service payment for order ${orderId}.`)
      return false
    }

    if (!successful) {
      return updateDemoOrder(orderId, (currentOrder) => ({
        ...currentOrder,
        additionalServices: (currentOrder.additionalServices ?? []).map((item) => item.id === serviceId
          ? { ...item, status: 'failed' }
          : item),
      }))
    }

    const price = service.item.price * service.item.quantity
    if (!Number.isSafeInteger(price) || price <= 0) {
      console.error('The additional service price exceeds the supported range.')
      return false
    }
    const additionalOrderId = service.orderId ?? createDemoOrderId()
    if (demoOrders.some((item) => item.id === additionalOrderId)) {
      console.error(`Could not create duplicate additional service order ${additionalOrderId}.`)
      return false
    }

    const additionalOrder: DemoOrder = {
      id: additionalOrderId,
      parentOrderId: order.id,
      additionalServiceId: service.id,
      userId: order.userId,
      userName: order.userName,
      operatorId: order.operatorId,
      operatorName: order.operatorName,
      items: [{ ...service.item }],
      totalPrice: price,
      status: 'در حال انجام',
      createdAt: new Date().toISOString(),
      messages: [],
    }
    const nextOrders = [
      additionalOrder,
      ...demoOrders.map((currentOrder) => currentOrder.id === orderId
        ? {
            ...currentOrder,
            additionalServices: (currentOrder.additionalServices ?? []).map((item) => item.id === serviceId
              ? { ...item, orderId: additionalOrderId, status: 'paid' as const }
              : item),
          }
        : currentOrder),
    ]
    try {
      localStorage.setItem(demoOrdersStorageKey, JSON.stringify(nextOrders))
    } catch (error) {
      console.error('Could not save the additional service order.', error)
      return false
    }

    setDemoOrders(nextOrders)
    return true
  }

  const openEventService = (serviceId: string) => {
    setRequestedServiceId(serviceId)
    setServiceView('all')
    setServiceSearch('')
    setActiveNav('خدمات')
  }

  const switchRole = (nextRole: Role) => {
    if (accountUser?.role !== 'ADMIN') return
    setRole(nextRole)
    setActivePage('داشبورد')
    setActiveNav('حساب کاربری')
    setActiveDemoOrderId(null)
  }

  const openSupportConversations = () => {
    setActiveNav('حساب کاربری')
    setActivePage('گفتگوها')
    setSupportMenuOpen(false)
  }

  const openOnlineSupport = () => {
    setSupportMenuOpen(false)
    setSupportWidgetError('')
    void loadGoftinoWidget()
      .then((api) => {
        hideGoftinoLauncher(api)
        setMobileSupportFullScreen(window.matchMedia('(max-width: 1120px)').matches)
        api.open()
      })
      .catch((error: unknown) => {
        console.error('Could not open the Goftino support widget.', error)
        setMobileSupportFullScreen(false)
        setSupportWidgetError('پشتیبانی آنلاین بارگذاری نشد؛ اتصال اینترنت و مجاز بودن دامنه را بررسی کنید.')
      })
  }

  const closeMobileSupport = () => {
    getGoftinoWidgetApi()?.close()
    setMobileSupportFullScreen(false)
  }

  const openCustomSupportPreview = () => {
    setActiveNav('حساب کاربری')
    setActivePage('پشتیبانی آنلاین')
    setSupportMenuOpen(false)
  }

  const openAiAssistant = () => {
    setActiveNav('حساب کاربری')
    setActivePage('دستیار هوش مصنوعی')
    setSupportMenuOpen(false)
  }

  const toggleTheme = () => setTheme((current) => current === 'light' ? 'dark' : 'light')

  const isCustomerChatLocked = accountUser?.role === 'CUSTOMER' && Boolean(activeCustomerConversationId)
  const displayedActivePage = isCustomerChatLocked
    ? 'گفتگوها'
    : !colleagueChatSettings.enabled && activePage === 'چت همکاران' ? 'داشبورد' : activePage
  const contentTitle = activeNav === 'خانه' || activeNav === 'حساب کاربری'
    ? displayedActivePage
    : activeNav
  const customerConversationLockGateVisible = accountUser?.role === 'CUSTOMER'
    && !activeCustomerConversationId
    && (customerConversationLockCheckedUserId !== accountUser.id || customerConversationLockChecking || Boolean(customerConversationLockError))
  const isCustomerConversationLockCheckPending = accountUser?.role === 'CUSTOMER'
    && customerConversationLockCheckedUserId !== accountUser.id
  const isServices = activeNav === 'خدمات' || activeNav === 'خدمات چاپ و تکثیر'
  const isCart = activeNav === 'سبد خرید'
  const isEmptyCart = isCart && cart.length === 0
  const isSidebarlessPage = ['رویدادها', 'درباره ما', 'تماس با ما'].includes(activeNav)
  const visibleSidebarItems = colleagueChatSettings.enabled
    ? sidebarItems[role]
    : sidebarItems[role].filter((item) => item.label !== 'چت همکاران')
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0)
  const conversationCount = demoOrders.filter((order) => !order.parentOrderId && (role === 'operator'
    ? operatorIds.includes(order.operatorId)
    : role === 'user'
      ? order.userId === demoUserId
      : true)).length
  const pendingPrintOrderCount = role === 'admin'
    ? demoPrintOrders.filter((order) => order.status === 'در انتظار بررسی' && !seenDemoPrintOrderIds.includes(order.id)).length
    : 0
  const supportMenuItems = (
    <>
      <button type="button" role="menuitem" onClick={openAiAssistant}><Icon name="sparkle" size={17} /> دستیار هوش مصنوعی</button>
      <button type="button" role="menuitem" onClick={openOnlineSupport}><Icon name="chat" size={17} /> پشتیبانی آنلاین</button>
    </>
  )

  useEffect(() => {
    if (!customerConversationLockGateVisible) return
    const panel = document.querySelector<HTMLElement>('.customer-chat-lock-panel')
    if (!panel) return
    const getFocusableElements = () => Array.from(panel.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )).filter((element) => element.getClientRects().length > 0 && !element.hasAttribute('disabled'))
    getFocusableElements()[0]?.focus()
    const trapGateFocus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (event.key !== 'Tab') return
      const focusableElements = getFocusableElements()
      if (!focusableElements.length) {
        event.preventDefault()
        panel.focus()
        return
      }
      const first = focusableElements[0]
      const last = focusableElements[focusableElements.length - 1]
      const activeElement = document.activeElement
      if (!panel.contains(activeElement)) {
        event.preventDefault()
        first?.focus()
      } else if (event.shiftKey && activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    document.addEventListener('keydown', trapGateFocus, true)
    return () => document.removeEventListener('keydown', trapGateFocus, true)
  }, [customerConversationLockChecking, customerConversationLockGateVisible])

  const mobileLoginRequired = isMobileApp && authSessionReady && !accountUser
  if (isMobileApp && !authSessionReady) {
    return (
      <div className="app-shell login-shell auth-restore-shell" data-theme={theme} data-site-style={siteStyle} dir="rtl">
        <div className="auth-session-splash" role="status" aria-live="polite">
          <img src="/kafinet-x-logo.png" alt="" />
          <span>در حال بررسی وضعیت ورود…</span>
        </div>
      </div>
    )
  }

  if (loginState.pageOpen || (!accountUser && activeNav === 'حساب کاربری') || mobileLoginRequired) {
    return (
      <div className="app-shell login-shell" data-theme={theme} data-site-style={siteStyle} dir="rtl">
        <LoginPage
          theme={theme}
          onToggleTheme={toggleTheme}
          notice={loginNotice}
          canReturn={!mobileLoginRequired}
          onBack={() => {
            setLoginState((current) => ({ ...current, pageOpen: false }))
            if (!accountUser) setActiveNav('خدمات')
          }}
          onLogin={handleLogin}
        />
      </div>
    )
  }

  return (
    <div className={`app-shell ${isServices ? 'service-mode' : ''} ${isCart ? 'cart-mode' : ''} ${isEmptyCart ? 'empty-cart-mode' : ''}`} data-theme={theme} data-site-style={siteStyle} dir="rtl">
      {customerConversationLockGateVisible && <div className="customer-chat-lock-backdrop" role="dialog" aria-modal="true" aria-labelledby="customer-chat-lock-title">
        <section className="customer-chat-lock-panel" tabIndex={-1}>
          <span className="customer-chat-lock-icon"><Icon name="chat" size={22} /></span>
          <h2 id="customer-chat-lock-title">بررسی گفتگوی فعال</h2>
          <p>{customerConversationLockChecking || isCustomerConversationLockCheckPending
            ? 'در حال بررسی وضعیت گفتگوهای شما...'
            : 'برای حفظ دسترسی گفتگوی فعال، ابتدا وضعیت آن از سرور بررسی شود.'}</p>
          {customerConversationLockError && <p className="customer-chat-lock-error" role="alert">{customerConversationLockError}</p>}
          <button type="button" disabled={customerConversationLockChecking || isCustomerConversationLockCheckPending} onClick={() => {
            setCustomerConversationLockChecking(true)
            setCustomerConversationLockError('')
            setCustomerConversationLockRetry((retry) => retry + 1)
          }}>
            {customerConversationLockChecking || isCustomerConversationLockCheckPending ? 'در حال بررسی...' : 'تلاش دوباره'}
          </button>
        </section>
      </div>}
      <header className="topbar">
        <div className="topbar-inner">
          <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setActiveNav(isMobileApp ? 'خدمات' : 'خانه') }} aria-label={`کافی‌نت ایکس، ${isMobileApp ? 'خدمات' : 'خانه'}`}>
            <img className="brand-wordmark" src="/kafinet-x-wordmark.webp" alt="" />
          </a>
          <button className="mobile-menu-button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label="باز کردن منو"><Icon name="grid" /></button>
          <div className="topbar-actions">
              {socialNetworks.length > 0 && (
                <nav className="header-social-links" aria-label="شبکه‌های اجتماعی">
                  {socialNetworks.map((network) => {
                    const label = getSocialNetworkLabel(network.url)
                    return (
                      <a
                        key={network.id}
                        className="header-social-link"
                        href={network.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`باز کردن ${label} در برگهٔ جدید`}
                        title={label}
                      >
                        <img src={network.icon} alt="" />
                      </a>
                    )
                  })}
                </nav>
              )}
              <label className="search-box">
                <Icon name="search" size={18} />
                <input aria-label="جستجو" placeholder="جستجو در کافی‌نت ایکس..." value={search} onChange={(event) => setSearch(event.target.value)} />
                <kbd>/</kbd>
              </label>
              <div className="notification-wrap">
                <button className={`icon-button notification-button ${noticeOpen ? 'selected' : ''}`} aria-label="اعلان‌ها" onClick={() => setNoticeOpen(!noticeOpen)}>
                  <Icon name="bell" size={19} /><i />
                </button>
                {noticeOpen && <div className="notification-popover"><strong>اعلان‌ها</strong><p>سفارش طراحی شما با موفقیت تکمیل شد.</p><span>۱۲ دقیقه پیش</span></div>}
              </div>
              <button
                type="button"
                className={`icon-button desktop-cart-button ${isCart ? 'selected' : ''}`}
                aria-label={cartCount > 0 ? `سبد خرید، ${cartCount} مورد` : 'سبد خرید'}
                title="سبد خرید"
                onClick={() => setActiveNav('سبد خرید')}
              >
                <Icon name="cart" size={19} />
                {cartCount > 0 && <span className="cart-count">{new Intl.NumberFormat('fa-IR').format(cartCount)}</span>}
              </button>
              <button type="button" className="profile-chip" onClick={openAccountPage} aria-label="حساب کاربری">
                <span className={`avatar avatar-${role}`}>{profileImages[role] ? <img src={profileImages[role]} alt="" /> : accountUser?.fullName?.trim().charAt(0) || 'ح'}</span>
                <span className="profile-copy"><strong>{accountUser?.fullName || 'حساب کاربری'}</strong></span>
                <span className="chevron">⌄</span>
              </button>
          </div>
        </div>
        <nav className={`main-nav ${mobileMenuOpen ? 'is-open' : ''}`} aria-label="ناوبری اصلی">
          {desktopNavItems.filter((item) => !isMobileApp || item.label !== 'خانه').map((item) => (
            <button
              key={item.label}
              className={`nav-link${item.label === 'خانه' ? ' nav-link-desktop-home' : ''} ${activeNav === item.label ? 'active' : ''}`}
              onClick={() => { setActiveNav(item.label); setMobileMenuOpen(false) }}
              aria-label={item.label === 'سبد خرید' && cartCount > 0 ? `سبد خرید، ${cartCount} مورد` : item.label}
            >
              <Icon name={item.icon} size={17} />
              <span>{item.label}</span>
              {item.label === 'سبد خرید' && cartCount > 0 && <span className="cart-count">{new Intl.NumberFormat('fa-IR').format(cartCount)}</span>}
            </button>
          ))}
          <HeaderLiveClock />
        </nav>
      </header>
      <header className="compact-header">
        <a className="brand compact-brand" href="#" onClick={(event) => { event.preventDefault(); setActiveNav('خدمات') }} aria-label="کافی‌نت ایکس، خدمات">
          <img className="brand-wordmark" src="/kafinet-x-wordmark.webp" alt="" />
        </a>
        <div className="compact-header-actions">
          <button type="button" className="compact-login-button" onClick={openAccountPage}><Icon name="user" size={16} /><span>حساب کاربری</span></button>
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <div className="compact-support-wrap" ref={compactSupportMenuRef}>
            <button className="compact-support-button" type="button" aria-label="پشتیبانی" aria-haspopup="menu" aria-expanded={supportMenuOpen} onClick={() => setSupportMenuOpen((current) => !current)}>
              <Icon name="support" size={18} />
            </button>
            {supportMenuOpen && <div className="compact-support-menu" role="menu">{supportMenuItems}</div>}
          </div>
        </div>
      </header>

      {paymentNotice && <p ref={paymentNoticeRef} className="catalog-feedback" role="status">{paymentNotice}<button type="button" className="text-button" onClick={() => setPaymentNotice('')}>بستن</button></p>}
      {operatorChatQueueError && role === 'operator' && <p className="catalog-feedback error" role="alert">{operatorChatQueueError}</p>}
      {operatorChatJoinError && role === 'operator' && <p className="catalog-feedback error" role="alert">{operatorChatJoinError}<button type="button" className="text-button" onClick={() => setOperatorChatJoinError('')}>بستن</button></p>}
      {apiOperatorAlert && apiOperatorAlert.userId === accountUser?.id && role === 'operator' && <DemoIncomingOrderAlert customerName={apiOperatorAlert.customerName} onStop={() => acknowledgeApiOperatorAlert(apiOperatorAlert.conversationId)} onDismiss={() => dismissApiOperatorAlert(apiOperatorAlert.conversationId)} />}
      {publicDataLoading && <p className="catalog-feedback" role="status">در حال دریافت خدمات و رویدادها از سرور…</p>}
      {publicDataError && <p className="catalog-feedback error" role="alert">{publicDataError}</p>}

      {isServices ? (
        <>
          <main className="service-main">
            {activeNav === 'خدمات چاپ و تکثیر' ? (
              <PrintCopyPage
                settings={printSettings}
                userId={demoUserId}
                userName={demoUserName}
                onSubmitOrder={saveDemoPrintOrder}
                onViewOrders={() => {
                  setActivePage('سفارشات چاپ')
                  setActiveNav('حساب کاربری')
                }}
              />
            ) : (
              <ServiceCatalog catalog={catalog} view={serviceView} setView={setServiceView} search={serviceSearch} setSearch={setServiceSearch} onAddToCart={addToCart} notice={cartNotice} openServiceId={requestedServiceId} onServiceRequestHandled={() => setRequestedServiceId(null)} onOpenPrintCopy={() => setActiveNav('خدمات چاپ و تکثیر')} />
            )}
          </main>
        </>
      ) : isCart ? (
        <main className="cart-main page-wrap">
          <div className="breadcrumb"><span>کافی‌نت ایکس</span><b>/</b><strong>سبد خرید</strong></div>
          <CartPage items={cart} walletBalance={apiWalletBalance} onChangeQuantity={changeCartQuantity} onRemove={removeFromCart} onBrowse={() => { setCartNotice(''); setActiveNav('خدمات') }} onCheckout={completeDemoPayment} />
        </main>
      ) : activeNav === 'خانه' ? (
        <HomeLandingPage catalog={catalog} onNavigate={setActiveNav} />
      ) : <main className="page-wrap">
        <div className="breadcrumb">
          <span>کافی‌نت ایکس</span><b>/</b>
          {activeNav !== contentTitle && <><span>{activeNav}</span><b>/</b></>}
          <strong>{contentTitle}</strong>
        </div>
        <div className={`workspace ${isSidebarlessPage ? 'workspace-no-sidebar' : sidebarCollapsed ? 'sidebar-collapsed' : 'sidebar-expanded'}`}>
          {!isSidebarlessPage && <aside className={`sidebar ${role === 'admin' ? 'sidebar-admin' : ''} ${sidebarCollapsed ? 'sidebar-collapsed' : 'sidebar-expanded'}`} id="account-sidebar">
            <div className="account-card">
              <div className="account-topline">
                <div className="account-avatar-wrap">
                  <span className={`avatar account-avatar avatar-${role}`} title={roleLabels[role]}>{profileImages[role] ? <img src={profileImages[role]} alt="" /> : role === 'admin' ? 'ا' : role === 'operator' ? 'س' : 'ن'}</span>
                  <span className="online-dot" />
                </div>
              </div>
              <div className="account-name">{accountUser?.fullName || accountUser?.phone || 'حساب کاربری'}</div>
              <div className="account-email">{accountUser?.email || accountUser?.phone || roleLabels[role]}</div>
              {accountUser?.role === 'ADMIN' && (
                <div className="role-switcher" aria-label="انتخاب پنل">
                  {(['user', 'operator', 'admin'] as Role[]).map((item) => (
                    <button key={item} type="button" className={role === item ? 'selected' : ''} aria-label={roleLabels[item]} title={roleLabels[item]} onClick={() => switchRole(item)}>
                      <Icon name={item === 'user' ? 'user' : item === 'operator' ? 'support' : 'users'} size={16} />
                      <span>{roleLabels[item]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="button"
              className={`sidebar-toggle ${sidebarCollapsed ? '' : 'expanded'}`}
              aria-label={sidebarCollapsed ? 'باز کردن سایدبار' : 'بستن سایدبار'}
              aria-expanded={!sidebarCollapsed}
              aria-controls="account-sidebar"
              title={sidebarCollapsed ? 'باز کردن سایدبار' : 'بستن سایدبار'}
              onClick={() => setCollapsedSidebars((collapsed) => ({ ...collapsed, [role]: !collapsed[role] }))}
            ><Icon name="chevron" size={18} /></button>
            <div className="sidebar-label">منوی {roleLabels[role]}</div>
            <nav className="side-nav" id="account-sidebar-nav" aria-label={`منوی ${roleLabels[role]}`}>
              {visibleSidebarItems.map((item) => (
              <button
                key={item.label}
                type="button"
                className={`side-link ${displayedActivePage === item.label && activeNav === 'حساب کاربری' ? 'active' : ''}`}
                aria-label={item.label === 'سفارشات چاپ' && pendingPrintOrderCount > 0
                  ? `سفارشات چاپ، ${new Intl.NumberFormat('fa-IR').format(pendingPrintOrderCount)} سفارش در انتظار بررسی`
                  : item.label === 'کیف پول' && role === 'admin' && pendingWithdrawalCount > 0
                    ? `کیف پول، ${new Intl.NumberFormat('fa-IR').format(pendingWithdrawalCount)} درخواست برداشت در انتظار بررسی`
                    : item.label}
                title={item.label}
                onClick={() => {
                  if (role === 'admin' && item.label === 'سفارشات چاپ') markPendingDemoPrintOrdersAsSeen()
                  setActivePage(item.label)
                  setActiveNav('حساب کاربری')
                }}
              >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                  {role === 'admin' && item.label === 'کیف پول' && pendingWithdrawalCount > 0 && (
                    <span className="wallet-request-alert wallet-sidebar-alert" aria-hidden="true"><span className="wallet-alert-mark">!</span></span>
                  )}
                  {item.label === 'گفتگوها' && conversationCount > 0 && <span className="side-count">{new Intl.NumberFormat('fa-IR').format(conversationCount)}</span>}
                  {item.label === 'سفارشات چاپ' && pendingPrintOrderCount > 0 && (
                    <span className="side-count side-count-new-order" aria-live="polite">{new Intl.NumberFormat('fa-IR').format(pendingPrintOrderCount)}</span>
                  )}
                </button>
              ))}
            </nav>
            <div className="sidebar-bottom">
              <div className="logout-animation-container">
                <AnimatedLogoutButton onLogout={handleLogout} label={isMobileApp ? 'خروج از حساب' : 'خروج از سایت'} />
              </div>
              <div className="sidebar-footer">ساخته‌شده با <span>♥</span> برای شما <b>نسخه ۱.۴.۰</b></div>
            </div>
          </aside>}

          <section className="dashboard">
            {activeNav !== 'خانه' && activeNav !== 'حساب کاربری' ? (
              <SectionPage section={activeNav} role={role} events={events} catalog={catalog} onOpenService={openEventService} onOpenContact={openSupportConversations} contactInfo={contactInfo} walletBalance={demoWalletBalance} />
            ) : displayedActivePage === 'داشبورد' && accountUser ? (
              <ApiWorkspace key={accountUser.id} page="داشبورد" accountUser={accountUser} catalog={catalog} search={search} onNavigate={setActivePage} onProfileUpdated={(profile) => setAccountUser((current) => current ? { ...current, ...profile } : current)} requestedConversationId={requestedConversationId} onConversationOpened={handleApiConversationOpened} WalletAccountsManager={WalletAccountsManager} />
            ) : displayedActivePage === 'داشبورد' ? (
              <Dashboard role={role} range={range} setRange={setRange} search={search} setActivePage={setActivePage} setActiveNav={setActiveNav} walletBalance={demoWalletBalance} demoOrders={demoOrders} />
            ) : ['سفارشات', 'سفارشات چاپ', 'کیف پول', 'گفتگوها', 'کاربران', 'اپراتورها', 'مدیران'].includes(displayedActivePage)
              || displayedActivePage === 'چت همکاران' ? (
              <ApiWorkspace key={accountUser!.id} page={displayedActivePage} accountUser={accountUser!} catalog={catalog} search={search} onNavigate={setActivePage} onProfileUpdated={(profile) => setAccountUser((current) => current ? { ...current, ...profile } : current)} requestedConversationId={requestedConversationId} onConversationOpened={handleApiConversationOpened} WalletAccountsManager={WalletAccountsManager} />
            ) : (
              <PanelPage page={displayedActivePage} role={role} profileImage={profileImages[role] ?? ''} onProfileImageChange={updateProfileImage} search={search} catalog={catalog} events={events} siteStyle={siteStyle} setSiteStyle={updateSiteStyle} colleagueChatSettings={colleagueChatSettings} onSaveColleagueChatSettings={saveColleagueChatSettings} supportPageCode={supportPageCode} onSaveSupportPageCode={saveSupportPageCode} onPreviewSupport={openCustomSupportPreview} onOpenGoftinoSupport={openOnlineSupport} socialNetworks={socialNetworks} socialNetworksRevision={socialNetworksRevision} onSaveSocialNetworks={saveSocialNetworks} contactInfo={contactInfo} contactInfoRevision={contactInfoRevision} onSaveContactInfo={saveContactInfo} printSettings={printSettings} onSavePrintSettings={savePrintSettings} addCategory={addCategory} addService={addService} updateCategory={updateCategory} deleteCategory={deleteCategory} updateService={updateService} deleteService={deleteService} addEvent={addEvent} deleteEvent={deleteEvent} demoOrders={demoOrders} demoPrintOrders={demoPrintOrders} onGetDemoPrintOrderFile={getDemoPrintOrderFile} onUpdateDemoPrintOrderStatus={updateDemoPrintOrderStatus} activeDemoOrderId={activeDemoOrderId} operatorAlertOrderId={operatorAlertOrderId} onStopOperatorAlert={acknowledgeOperatorAlert} onOpenDemoOrder={setActiveDemoOrderId} onSendDemoMessage={sendDemoMessage} onEditDemoMessage={editDemoMessage} onOfferAdditionalService={offerDemoAdditionalService} onStartAdditionalServicePayment={startDemoAdditionalServicePayment} onCompleteAdditionalServicePayment={completeDemoAdditionalServicePayment} onCloseDemoConversation={closeDemoConversation} onDeferDemoConversation={deferDemoConversation} onRateDemoConversation={submitDemoOperatorRating} onCancelDemoOrder={cancelDemoOrder} walletBalance={demoWalletBalance} operatorIds={operatorIds} adminOperators={adminOperators} setAdminOperators={setAdminOperators} blockedServicesByOperator={blockedServicesByOperator} onSaveOperatorBlockedServices={saveOperatorBlockedServices} />
            )}
          </section>
        </div>
      </main>}
      <SiteFooter contactInfo={contactInfo} socialNetworks={socialNetworks} onNavigate={setActiveNav} />
      <footer className={`mobile-bottom-nav ${isServices ? 'service-bottom-nav' : ''}`} aria-label="ناوبری اصلی پایین صفحه">
        <button className={`mobile-service-launch ${activeNav === 'خدمات' ? 'active' : ''}`} type="button" onClick={() => setActiveNav('خدمات')} aria-label="خدمات" title="خدمات">
          <Icon name="grid" size={21} />
        </button>
        <div className="mobile-bottom-nav-links">
          {navItems.filter((item) => item.label !== 'خدمات' && item.label !== 'کیف پول' && item.label !== 'حساب کاربری').map((item) => <button key={item.label} className={activeNav === item.label ? 'active' : ''} onClick={() => setActiveNav(item.label)} aria-label={item.label === 'سبد خرید' && cartCount > 0 ? `سبد خرید، ${cartCount} مورد` : item.label}><span className="bottom-nav-icon"><Icon name={item.icon} size={19} />{item.label === 'سبد خرید' && cartCount > 0 && <span className="cart-count">{new Intl.NumberFormat('fa-IR').format(cartCount)}</span>}</span><span>{item.label}</span></button>)}
          <button type="button" className={activeNav === 'خدمات چاپ و تکثیر' ? 'active' : ''} onClick={() => setActiveNav('خدمات چاپ و تکثیر')} aria-label="خدمات چاپ و تکثیر" title="خدمات چاپ و تکثیر">
            <span className="bottom-nav-icon"><Icon name="printer" size={19} /></span>
            <span>چاپ و تکثیر</span>
          </button>
          <button type="button" className={activeNav === 'حساب کاربری' ? 'active' : ''} onClick={openAccountPage} aria-label="حساب کاربری">
            <span className="bottom-nav-icon"><Icon name="user" size={19} /></span>
            <span>حساب کاربری</span>
          </button>
        </div>
      </footer>
      <div className="desktop-support-wrap" ref={desktopSupportMenuRef}>
        <button className="desktop-support-button" type="button" aria-label="پشتیبانی" aria-haspopup="menu" aria-expanded={supportMenuOpen} onClick={() => setSupportMenuOpen((current) => !current)}>
          <Icon name="support" size={19} />
        </button>
        {supportMenuOpen && <div className="desktop-support-menu" role="menu">{supportMenuItems}</div>}
      </div>
      <div className="desktop-theme-toggle">
        <ThemeToggle theme={theme} onToggle={toggleTheme} />
      </div>
      {supportWidgetError && (
        <div className="support-widget-error" role="alert">
          <span>{supportWidgetError}</span>
          <button type="button" aria-label="بستن پیام خطا" onClick={() => setSupportWidgetError('')}><Icon name="close" size={16} /></button>
        </div>
      )}
      {mobileSupportFullScreen && (
        <button className="mobile-support-fullscreen-close" type="button" onClick={closeMobileSupport}>
          <Icon name="close" size={17} />
          <span>بازگشت</span>
        </button>
      )}
    </div>
  )
}

function Dashboard({
  role,
  range,
  setRange,
  search,
  setActivePage,
  setActiveNav,
  walletBalance,
  demoOrders,
}: {
  role: Role
  range: string
  setRange: (range: string) => void
  search: string
  setActivePage: (page: string) => void
  setActiveNav: (nav: string) => void
  walletBalance: number
  demoOrders: DemoOrder[]
}) {
  const isAdmin = role === 'admin'
  const isOperator = role === 'operator'
  const walletLedger = useWalletLedger()
  const displayedWalletBalance = walletBalance + walletLedger.balanceAdjustment
  const operatorRatings = demoOrders.flatMap((order) => (
    !order.parentOrderId && order.operatorId === demoOperators[0].id && order.conversationStatus === 'closed' && order.operatorRating
      ? [order.operatorRating]
      : []
  ))
  const averageOperatorRating = operatorRatings.length > 0
    ? new Intl.NumberFormat('fa-IR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(operatorRatings.reduce((total, rating) => total + rating.stars, 0) / operatorRatings.length)
    : '—'
  const [openOrderMenuId, setOpenOrderMenuId] = useState<string | null>(null)
  const [selectedDashboardOrder, setSelectedDashboardOrder] = useState<(typeof orders)[number] | null>(null)
  const title = isAdmin ? 'آرمان عزیز، خوش آمدی 👋' : isOperator ? 'سلام سارا، روزت بخیر 👋' : 'صبح بخیر نگار جان 👋'
  const subtitle = isAdmin ? 'اینجا می‌تونی همه‌چیز رو زیر نظر داشته باشی.' : isOperator ? 'آماده‌ای امروز به چند نفر کمک کنی؟' : 'از اینجا همه‌چیز در دسترس توئه. امروز چطور می‌تونیم کمکت کنیم؟'
  const filteredOrders = orders.filter((order) => `${order.id} ${order.service} ${order.status}`.includes(search.trim()))

  useEffect(() => {
    if (!openOrderMenuId && !selectedDashboardOrder) return

    const closeMenuOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.dashboard-order-actions')) return
      setOpenOrderMenuId(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (selectedDashboardOrder) setSelectedDashboardOrder(null)
      else setOpenOrderMenuId(null)
    }

    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openOrderMenuId, selectedDashboardOrder])

  return (
    <>
      <div className="welcome-row">
        <div><div className="eyebrow"><span className="eyebrow-dot" /> پنج‌شنبه، ۲۹ آبان ۱۴۰۴</div><h1>{title}</h1><p>{subtitle}</p></div>
        <button className="primary-button" onClick={() => setActiveNav('خدمات')}><Icon name="plus" size={17} /> {isOperator ? 'مشاهده گفتگوها' : isAdmin ? 'مدیریت کاربران' : 'ثبت سفارش جدید'}</button>
      </div>
      <div className="metric-grid">
        <MetricCard title={isAdmin ? 'درآمد کل' : isOperator ? 'گفتگوهای امروز' : 'موجودی کیف پول'} value={isOperator ? '۱۲' : isAdmin ? '۸۴۲,۵۰۰,۰۰۰' : new Intl.NumberFormat('fa-IR').format(displayedWalletBalance)} unit={isOperator ? 'گفتگو' : 'ریال'} change="+۱۲.۸٪" icon={isOperator ? 'chat' : 'wallet'} tone="purple" note={isOperator ? '۳ گفتگوی جدید' : 'نسبت به ماه گذشته'} />
        <MetricCard title={isAdmin ? 'کاربران فعال' : isOperator ? 'میانگین امتیاز' : 'سفارش‌های فعال'} value={isOperator ? averageOperatorRating : isAdmin ? '۱,۲۸۴' : '۳'} unit={isOperator ? 'از ۵' : 'عدد'} change={isOperator ? `${new Intl.NumberFormat('fa-IR').format(operatorRatings.length)} رأی` : '+۸.۲٪'} changeIcon={isOperator ? 'users' : 'arrow'} icon={isAdmin ? 'users' : isOperator ? 'sparkle' : 'receipt'} tone="mint" note={isOperator ? operatorRatings.length ? 'از گفتگوهای بسته‌شده' : 'هنوز امتیازی ثبت نشده' : 'نسبت به ماه گذشته'} />
        <MetricCard title={isAdmin ? 'سفارش‌های امروز' : isOperator ? 'سفارش تکمیل‌شده' : 'سفارش‌های تکمیل‌شده'} value={isOperator ? '۲۸' : isAdmin ? '۳۶' : '۱۸'} unit="عدد" change="+۴.۵٪" icon="check" tone="orange" note="نسبت به ماه گذشته" />
        <MetricCard title={isAdmin ? 'اپراتورهای آنلاین' : isOperator ? 'میانگین پاسخ‌گویی' : 'امتیاز شما'} value={isOperator ? '۲' : isAdmin ? '۸' : '۴.۹'} unit={isOperator ? 'دقیقه' : isAdmin ? 'نفر' : 'از ۵'} change={isOperator ? '−۱.۲٪' : '+۰.۶٪'} icon={isOperator ? 'clock' : isAdmin ? 'support' : 'sparkle'} tone="blue" note={isOperator ? 'سریع‌تر از هفته قبل' : 'بر اساس بازخوردها'} />
      </div>

      <div className="main-grid">
        <section className="panel chart-panel">
          <div className="panel-heading">
            <div><h2>{isAdmin ? 'گزارش درآمد' : isOperator ? 'عملکرد گفتگوها' : 'آمار سفارش‌ها'}</h2><p>{isAdmin ? 'روند درآمد کسب‌وکار شما' : isOperator ? 'تعداد گفتگوهای پاسخ‌داده‌شده' : 'نگاهی به فعالیت‌های اخیرت'}</p></div>
            <select className="range-select" value={range} onChange={(event) => setRange(event.target.value)} aria-label="بازه نمودار">
              <option>این هفته</option><option>این ماه</option><option>امسال</option>
            </select>
          </div>
          <div className="chart-summary"><strong>{isAdmin ? '۸۴۲,۵۰۰,۰۰۰' : isOperator ? '۱۲۸' : '۵۵,۳۰۰,۰۰۰'} <small>{isOperator ? 'گفتگو' : 'ریال'}</small></strong><span className="chart-trend"><Icon name="arrow" size={13} /> ۱۲.۸٪</span><span className="summary-caption">در مقایسه با بازهٔ قبل</span></div>
          <div className="chart-area">
            <div className="chart-y-labels"><span>۱۰۰ م</span><span>۷۵ م</span><span>۵۰ م</span><span>۲۵ م</span><span>۰</span></div>
            <svg className="chart-svg" viewBox="0 0 650 180" preserveAspectRatio="none" role="img" aria-label="نمودار روند فعالیت در طول هفته">
              <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#7058f4" stopOpacity=".19" /><stop offset="100%" stopColor="#7058f4" stopOpacity="0" /></linearGradient></defs>
              <path className="grid-line" d="M0 10H650M0 50H650M0 90H650M0 130H650M0 170H650" />
              <path d="M0 132 C35 128 50 112 82 117 S134 136 166 104 S214 92 248 100 S294 115 330 75 S375 62 412 80 S463 95 493 51 S542 70 575 42 S620 47 650 17 L650 170 L0 170Z" fill="url(#chartFill)" />
              <path className="chart-line" d="M0 132 C35 128 50 112 82 117 S134 136 166 104 S214 92 248 100 S294 115 330 75 S375 62 412 80 S463 95 493 51 S542 70 575 42 S620 47 650 17" />
              <circle cx="493" cy="51" r="5" className="chart-point-halo" /><circle cx="493" cy="51" r="3" className="chart-point" />
            </svg>
          </div>
          <div className="chart-x-labels"><span>شنبه</span><span>یکشنبه</span><span>دوشنبه</span><span>سه‌شنبه</span><span>چهارشنبه</span><span>پنج‌شنبه</span><span>جمعه</span></div>
        </section>

        <section className="panel balance-panel">
          <div className="panel-heading"><div><h2>{isAdmin ? 'خلاصه کیف پول' : isOperator ? 'وضعیت امروز' : 'کیف پول من'}</h2><p>{isAdmin ? 'موجودی حساب پلتفرم' : isOperator ? 'گزارش فعالیت روزانه' : 'موجودی قابل استفاده'}</p></div><button className="more-button" aria-label="گزینه‌های بیشتر"><Icon name="more" /></button></div>
          <div className="balance-card">
            <div className="balance-top"><span>{isOperator ? 'گفتگوهای پاسخ‌داده‌شده' : 'موجودی فعلی'}</span><span className="balance-card-icon"><Icon name={isOperator ? 'chat' : 'wallet'} size={18} /></span></div>
            <div className="balance-amount">{isOperator ? '۲۸' : new Intl.NumberFormat('fa-IR').format(isAdmin ? demoAdminWalletBalance : displayedWalletBalance)} <small>{isOperator ? 'گفتگو' : 'ریال'}</small></div>
            <div className="balance-footer"><span><i /> {isOperator ? '۴ گفتگوی تازه' : 'به‌روز در همین لحظه'}</span><Icon name="arrow" size={15} /></div>
          </div>
          <div className="balance-actions">
            <button onClick={() => setActiveNav('کیف پول')}><span><Icon name="plus" size={17} /></span>{isOperator ? 'مشاهده گفتگوها' : 'افزایش موجودی'}</button>
            {!isOperator && <button onClick={() => setActiveNav('کیف پول')}><span className="outline-icon"><Icon name="receipt" size={17} /></span>تاریخچه تراکنش‌ها</button>}
          </div>
          <div className="balance-note"><span className="note-icon"><Icon name="sparkle" size={16} /></span><span>{isOperator ? 'تا اینجا فوق‌العاده بودی؛ ادامه بده!' : 'با هر سفارش، تجربه‌ای تازه بساز.'}</span></div>
        </section>
      </div>

      <section className="panel orders-panel">
        <div className="panel-heading orders-heading">
          <div><h2>{isAdmin ? 'آخرین سفارش‌ها' : isOperator ? 'گفتگوهای اخیر' : 'آخرین سفارش‌ها'}</h2><p>{isOperator ? 'گفتگوهایی که اخیراً پیگیری کردی' : 'آخرین فعالیت‌های ثبت‌شده در حساب تو'}</p></div>
          <button className="text-button" onClick={() => { setActivePage(isOperator ? 'گفتگوها' : 'سفارشات'); setActiveNav('حساب کاربری') }}>مشاهده همه <Icon name="arrow" size={15} /></button>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>{isOperator ? 'مشتری' : 'عنوان سفارش'}</th><th>کد سفارش</th><th>تاریخ ثبت</th><th>مبلغ</th><th>وضعیت</th><th /></tr></thead>
            <tbody>{filteredOrders.length ? filteredOrders.map((order) => (
              <tr key={order.id}>
                <td><div className="service-cell"><span className={`service-icon ${order.tone}`}>{isOperator ? order.initials : <Icon name="grid" size={17} />}</span><strong>{isOperator ? 'مریم کریمی' : order.service}<small>{isOperator ? order.service : 'خدمات کافی‌نت ایکس'}</small></strong></div></td>
                <td className="order-id">{order.id}</td><td>{formatPersianDateTime(order.createdAt)}</td><td className="amount-cell">{order.amount} <small>ریال</small></td>
                <td><span className={`status-pill ${order.tone === 'purple' ? 'in-progress' : 'complete'}`}><i />{isOperator && order.tone === 'purple' ? 'پاسخ جدید' : order.status}</span></td>
                <td>{isAdmin ? (
                  <div className="dashboard-order-actions">
                    <button
                      type="button"
                      className="row-more"
                      aria-label={`گزینه‌های ${order.id}`}
                      aria-haspopup="menu"
                      aria-expanded={openOrderMenuId === order.id}
                      onClick={() => setOpenOrderMenuId((current) => current === order.id ? null : order.id)}
                    ><Icon name="more" size={18} /></button>
                    {openOrderMenuId === order.id && <div className="dashboard-order-menu" role="menu">
                      <button type="button" role="menuitem" onClick={() => {
                        setOpenOrderMenuId(null)
                        setSelectedDashboardOrder(order)
                      }}><Icon name="receipt" size={15} /> مشاهده جزئیات</button>
                    </div>}
                  </div>
                ) : <button className="row-more" aria-label={`گزینه‌های ${order.id}`}><Icon name="more" size={18} /></button>}</td>
              </tr>
            )) : <tr><td className="empty-row" colSpan={6}>سفارشی با این عبارت پیدا نشد.</td></tr>}</tbody>
          </table>
        </div>
      </section>
      <div className="dashboard-bottom-note"><Icon name="sparkle" size={15} /> به جمع <strong>۱۲,۰۰۰+</strong> کاربر خوش‌سلیقهٔ کافی‌نت ایکس خوش اومدی!</div>
      {selectedDashboardOrder && <div className="public-service-details-backdrop" onMouseDown={(event) => {
        if (event.target === event.currentTarget) setSelectedDashboardOrder(null)
      }}>
        <section className="public-service-details-dialog dashboard-order-details-dialog" role="dialog" aria-modal="true" aria-labelledby="dashboard-order-details-title">
          <div className="public-service-details-heading">
            <div>
              <span className="service-category-label">سفارش {selectedDashboardOrder.id}</span>
              <h2 id="dashboard-order-details-title">{selectedDashboardOrder.service}</h2>
            </div>
            <button type="button" className="close-category-dialog" aria-label="بستن جزئیات سفارش" onClick={() => setSelectedDashboardOrder(null)}>×</button>
          </div>
          <dl className="dashboard-order-details-list">
            <div><dt>کد سفارش</dt><dd>{selectedDashboardOrder.id}</dd></div>
            <div><dt>تاریخ ثبت</dt><dd>{formatPersianDateTime(selectedDashboardOrder.createdAt)}</dd></div>
            <div><dt>مبلغ</dt><dd>{selectedDashboardOrder.amount} ریال</dd></div>
            <div><dt>وضعیت</dt><dd><span className={`status-pill ${selectedDashboardOrder.tone === 'purple' ? 'in-progress' : 'complete'}`}><i />{selectedDashboardOrder.status}</span></dd></div>
          </dl>
        </section>
      </div>}
    </>
  )
}

function MetricCard({ title, value, unit, change, changeIcon = 'arrow', icon, tone, note }: { title: string; value: string; unit: string; change?: string; changeIcon?: IconName; icon: IconName; tone: string; note: string }) {
  return (
    <article className="metric-card">
      <div className="metric-top"><span className={`metric-icon ${tone}`}><Icon name={icon} size={19} /></span>{change && <span className="metric-change"><Icon name={changeIcon} size={12} />{change}</span>}</div>
      <div className="metric-title">{title}</div>
      <div className="metric-value">{value}<small>{unit}</small></div>
      <div className="metric-note">{note}</div>
    </article>
  )
}

function PrintCopyPage({
  settings,
  userId,
  userName,
  onSubmitOrder,
  onViewOrders,
}: {
  settings: PrintSettings
  userId: string
  userName: string
  onSubmitOrder: (order: DemoPrintOrderDraft, files: File[]) => Promise<string | null>
  onViewOrders: () => void
}) {
  const [printType, setPrintType] = useState<'bw' | 'color'>('bw')
  const [paperSize, setPaperSize] = useState<'A3' | 'A4' | 'A5'>('A4')
  const [printSides, setPrintSides] = useState<'single' | 'double'>('single')
  const [printContent, setPrintContent] = useState<'text' | 'image' | 'combined'>('text')
  const [deliveryMethod, setDeliveryMethod] = useState<'post' | 'courier' | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null)
  const [termsOpen, setTermsOpen] = useState(false)
  const [fileRequirementsOpen, setFileRequirementsOpen] = useState(false)
  const [quantity, setQuantity] = useState('300')
  const [quantityWarning, setQuantityWarning] = useState<'minimum' | 'maximum' | null>(null)
  const [files, setFiles] = useState<File[]>([])
  const [fileError, setFileError] = useState('')
  const [orderNotice, setOrderNotice] = useState('')
  const [submittedOrderId, setSubmittedOrderId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [notes, setNotes] = useState('')
  const fileInputRef = useRef<HTMLInputElement>(null)
  const termsLinkRef = useRef<HTMLButtonElement>(null)
  const termsCloseRef = useRef<HTMLButtonElement>(null)
  const fileRequirementsTriggerRef = useRef<HTMLButtonElement>(null)
  const fileRequirementsCloseRef = useRef<HTMLButtonElement>(null)
  const quantityValue = Number(normalizeDigits(quantity))
  const isQuantityValid = Number.isSafeInteger(quantityValue)
    && quantityValue >= minimumPrintOrderQuantity
    && quantityValue <= maximumPrintOrderQuantity
  const updateQuantity = (value: string) => {
    const normalizedValue = normalizeDigits(value)
    const nextQuantity = Number(normalizedValue)
    setQuantity(normalizedValue)
    setQuantityWarning(
      nextQuantity > maximumPrintOrderQuantity
        ? 'maximum'
        : !Number.isSafeInteger(nextQuantity) || nextQuantity < minimumPrintOrderQuantity
          ? 'minimum'
          : null,
    )
    setOrderNotice('')
  }

  useEffect(() => {
    if (!termsOpen) return

    const termsTrigger = termsLinkRef.current
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setTermsOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    termsCloseRef.current?.focus()

    return () => {
      document.body.style.overflow = previousBodyOverflow
      window.removeEventListener('keydown', closeOnEscape)
      termsTrigger?.focus()
    }
  }, [termsOpen])

  useEffect(() => {
    if (!fileRequirementsOpen) return

    const trigger = fileRequirementsTriggerRef.current
    const previousBodyOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFileRequirementsOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    fileRequirementsCloseRef.current?.focus()

    return () => {
      document.body.style.overflow = previousBodyOverflow
      window.removeEventListener('keydown', closeOnEscape)
      trigger?.focus()
    }
  }, [fileRequirementsOpen])

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.currentTarget.files ?? [])
    if (selectedFiles.length === 0) return

    if (files.length + selectedFiles.length > 5) {
      setFileError('حداکثر ۵ فایل برای هر سفارش قابل ارسال است.')
      event.currentTarget.value = ''
      return
    }
    if (selectedFiles.some((selectedFile) => selectedFile.size > 10 * 1024 * 1024)) {
      setFileError('حجم هر فایل نباید بیشتر از ۱۰ مگابایت باشد.')
      event.currentTarget.value = ''
      return
    }
    const invalidFiles = selectedFiles.filter((selectedFile) => {
      const extension = selectedFile.name.split('.').pop()?.toLocaleLowerCase('en-US')
      return !extension || !['pdf', 'jpg', 'jpeg', 'png'].includes(extension)
    })
    if (invalidFiles.length > 0) {
      setFileError('فقط فایل‌های PDF، JPG و PNG پذیرفته می‌شوند.')
      event.currentTarget.value = ''
      return
    }

    setFiles((current) => [...current, ...selectedFiles])
    setFileError('')
    setOrderNotice('')
    event.currentTarget.value = ''
  }

  const removeFile = (fileIndex: number) => {
    setFiles((current) => current.filter((_, index) => index !== fileIndex))
    setFileError('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isQuantityValid) {
      setOrderNotice(quantityValue > maximumPrintOrderQuantity
        ? `حداکثر تعداد سفارش چاپ ${new Intl.NumberFormat('fa-IR').format(maximumPrintOrderQuantity)} برگ است.`
        : `حداقل تعداد سفارش چاپ ${new Intl.NumberFormat('fa-IR').format(minimumPrintOrderQuantity)} برگ است.`)
      return
    }

    if (files.length === 0 || !deliveryMethod) {
      setOrderNotice('برای ثبت سفارش، دست‌کم یک فایل و روش ارسال را انتخاب کن.')
      return
    }

    if (!paymentMethod) {
      setOrderNotice('لطفاً روش پرداخت را انتخاب کن.')
      return
    }

    setIsSubmitting(true)
    try {
      const orderId = await onSubmitOrder({
        userId,
        userName,
        printType,
        paperSize,
        printSides,
        printContent,
        quantity: quantityValue,
        deliveryMethod,
        paymentMethod,
        files: files.map(({ name, size }) => ({ name, size })),
        notes: notes.trim(),
        totalPrice: orderTotal,
      }, files)
      if (!orderId) {
        setOrderNotice('ثبت سفارش از سرور انجام نشد؛ دوباره تلاش کن.')
        return
      }

      setSubmittedOrderId(orderId)
      setOrderNotice(paymentMethod === 'wallet'
        ? `سفارش ${orderId} ثبت شد و پرداخت آن از کیف پول انجام شد.`
        : `سفارش ${orderId} ثبت شد؛ در صورت تکمیل‌نشدن پرداخت، از صفحهٔ سفارش‌های چاپ ادامه دهید.`)
    } catch (error) {
      console.error('Could not submit the print order.', error)
      setOrderNotice(error instanceof Error ? error.message : 'ثبت سفارش از سرور انجام نشد؛ دوباره تلاش کن.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const paperSizes: { value: 'A3' | 'A4' | 'A5'; label: string; detail: string }[] = [
    { value: 'A3', label: 'A3', detail: 'سایز برگ: ۲۹٫۷ × ۴۲ سانتی‌متر' },
    { value: 'A4', label: 'A4', detail: 'سایز برگ: ۲۱ × ۲۹٫۷ سانتی‌متر' },
    { value: 'A5', label: 'A5', detail: 'سایز برگ: ۱۴٫۸ × ۲۱ سانتی‌متر' },
  ]
  const paperIdBySize: Record<'A3' | 'A4' | 'A5', PrintPaperId> = { A3: 'a3', A4: 'a4', A5: 'a5' }
  const selectedRates = settings[printType === 'bw' ? 'blackAndWhite' : 'color'][paperIdBySize[paperSize]]
  const textRate = printSides === 'single' ? selectedRates.oneSidedTextPrice : selectedRates.twoSidedTextPrice
  const imageRate = printSides === 'single' ? selectedRates.oneSidedImagePrice : selectedRates.twoSidedImagePrice
  const textAndImageRate = printSides === 'single'
    ? selectedRates.oneSidedTextAndImagePrice
    : selectedRates.twoSidedTextAndImagePrice
  const selectedPriceComponents = printContent === 'text'
    ? [textRate]
    : printContent === 'image'
      ? [imageRate]
      : [textAndImageRate]
  const hasSelectedRates = selectedPriceComponents.every((rate) => rate > 0)
  const calculatedPricePerSheet = hasSelectedRates
    ? selectedPriceComponents.reduce((total, rate) => total + rate, 0)
    : null
  const pricePerSheet = calculatedPricePerSheet !== null && Number.isSafeInteger(calculatedPricePerSheet)
    ? calculatedPricePerSheet
    : null
  const calculatedOrderTotal = pricePerSheet !== null && Number.isSafeInteger(quantityValue) && quantityValue >= 0
    ? pricePerSheet * quantityValue
    : null
  const orderTotal = calculatedOrderTotal !== null && Number.isSafeInteger(calculatedOrderTotal)
    ? calculatedOrderTotal
    : null
  const formatPrintPrice = (price: number) => `${new Intl.NumberFormat('fa-IR').format(price)} ریال`
  const orderSteps: { title: string; detail: string; icon: IconName }[] = [
    { title: 'ثبت سفارش', detail: 'فایل و مشخصات را ارسال کن', icon: 'receipt' },
    { title: 'بررسی و تأیید', detail: 'فایل و هزینه بررسی می‌شود', icon: 'check' },
    { title: 'چاپ', detail: 'سفارش با دقت چاپ می‌شود', icon: 'printer' },
    { title: 'آماده‌سازی', detail: 'سفارش بسته‌بندی می‌شود', icon: 'cart' },
    { title: 'ارسال', detail: 'سفارش به دستت می‌رسد', icon: 'truck' },
  ]

  return (
    <div className="print-copy-page">
      <section className="print-hero" aria-labelledby="print-hero-title">
        <div className="print-hero-visual" aria-hidden="true">
          <div className="print-hero-video-box">
            <picture className="print-hero-animation">
              <source
                srcSet="/printer_animated_fixed.gif"
                type="image/gif"
                media="(prefers-reduced-motion: no-preference)"
              />
              <img src="/print-copy-printer.png" alt="" />
            </picture>
          </div>
        </div>
        <div className="print-hero-copy">
          <h1 id="print-hero-title"><Icon name="printer" size={36} /> چاپ و تکثیر</h1>
          <p><strong>فایل داری؟ چاپش با ما! ✨</strong><br />هر چی برای چاپ نیاز داری، همین‌جا سفارش بده؛ راحت، سریع و بدون دردسر.</p>
        </div>
        <div className="print-hero-benefits" aria-label="ویژگی‌های خدمات چاپ">
          <div><span><Icon name="check" size={16} /></span><p><strong>انتخاب آسان</strong></p></div>
          <div><span><Icon name="clock" size={16} /></span><p><strong>پیگیری سفارش</strong></p></div>
          <div><span><Icon name="truck" size={16} /></span><p><strong>ارسال به سراسر کشور</strong></p></div>
        </div>
      </section>

      <div className="print-order-layout">
        <form className="print-order-form" id="print-copy-order-form" onSubmit={handleSubmit}>
          <section className="panel print-panel" aria-labelledby="print-type-heading">
            <div className="print-panel-heading">
              <div><span className="eyebrow">مرحلهٔ اول</span><h2 id="print-type-heading">انتخاب نوع چاپ</h2></div>
              <span>یک گزینه را انتخاب کن</span>
            </div>
            <div className="print-choice-grid print-type-grid" role="radiogroup" aria-labelledby="print-type-heading">
              <label className={`print-choice-card ${printType === 'bw' ? 'selected' : ''}`}>
                <input type="radio" name="print-type" value="bw" checked={printType === 'bw'} onChange={() => setPrintType('bw')} />
                <span className="print-choice-icon monochrome"><img src="/print-copy-printer.png" alt="" /></span>
                <span className="print-choice-copy"><strong>چاپ سیاه و سفید</strong><small>سریع، باکیفیت و اقتصادی</small></span>
                {printType === 'bw' && <Icon className="print-choice-check" name="check" size={17} />}
              </label>
              <label className={`print-choice-card ${printType === 'color' ? 'selected' : ''}`}>
                <input type="radio" name="print-type" value="color" checked={printType === 'color'} onChange={() => setPrintType('color')} />
                <span className="print-choice-icon color"><img src="/print-copy-printer.png" alt="" /></span>
                <span className="print-choice-copy"><strong>چاپ رنگی</strong><small>مناسب فایل‌های رنگی و تصویری</small></span>
                {printType === 'color' && <Icon className="print-choice-check" name="check" size={17} />}
              </label>
            </div>
          </section>

          <section className="panel print-panel" aria-labelledby="print-size-heading">
            <div className="print-panel-heading">
              <div><span className="eyebrow">اندازهٔ کاغذ</span><h2 id="print-size-heading">انتخاب سایز کاغذ</h2></div>
              <span>اندازهٔ موردنظر را انتخاب کن</span>
            </div>
            <div className="print-size-grid" role="radiogroup" aria-labelledby="print-size-heading">
              {paperSizes.map((size) => (
                <label className={`print-size-option ${paperSize === size.value ? 'selected' : ''}`} key={size.value}>
                  <input type="radio" name="paper-size" value={size.value} checked={paperSize === size.value} onChange={() => setPaperSize(size.value)} />
                  <Icon name="receipt" size={17} />
                  <strong>{size.label}</strong>
                  <small>{size.detail}</small>
                </label>
              ))}
            </div>
          </section>

          <section className="panel print-panel" aria-labelledby="print-sides-heading">
            <div className="print-panel-heading">
              <div><span className="eyebrow">تنظیمات چاپ</span><h2 id="print-sides-heading">قابلیت چاپ</h2></div>
              <span>یک یا دوطرفه</span>
            </div>
            <div className="print-sides-grid" role="radiogroup" aria-labelledby="print-sides-heading">
              <label className={`print-sides-option ${printSides === 'single' ? 'selected' : ''}`}>
                <input type="radio" name="print-sides" value="single" checked={printSides === 'single'} onChange={() => setPrintSides('single')} />
                <span><strong>یک‌رو</strong><small>چاپ یک‌طرفه</small></span>
                {printSides === 'single' && <Icon name="check" size={16} />}
              </label>
              <label className={`print-sides-option ${printSides === 'double' ? 'selected' : ''}`}>
                <input type="radio" name="print-sides" value="double" checked={printSides === 'double'} onChange={() => setPrintSides('double')} />
                <span><strong>دو‌رو</strong><small>چاپ دوطرفه</small></span>
                {printSides === 'double' && <Icon name="check" size={16} />}
              </label>
            </div>

            <div className="print-content-heading">
              <strong id="print-content-heading">محتوای فایل</strong>
              <span>یک گزینه را انتخاب کن</span>
            </div>
            <div className="print-sides-grid print-content-grid" role="radiogroup" aria-labelledby="print-content-heading">
              <label className={`print-sides-option ${printContent === 'text' ? 'selected' : ''}`}>
                <input type="radio" name="print-content" value="text" checked={printContent === 'text'} onChange={() => setPrintContent('text')} />
                <span><strong>متن</strong><small>چاپ محتوای متنی</small></span>
                {printContent === 'text' && <Icon name="check" size={16} />}
              </label>
              <label className={`print-sides-option ${printContent === 'image' ? 'selected' : ''}`}>
                <input type="radio" name="print-content" value="image" checked={printContent === 'image'} onChange={() => setPrintContent('image')} />
                <span><strong>تصویر</strong><small>چاپ محتوای تصویری</small></span>
                {printContent === 'image' && <Icon name="check" size={16} />}
              </label>
              <label className={`print-sides-option ${printContent === 'combined' ? 'selected' : ''}`}>
                <input type="radio" name="print-content" value="combined" checked={printContent === 'combined'} onChange={() => setPrintContent('combined')} />
                <span><strong>متن و تصویر (ترکیبی)</strong><small>چاپ متن همراه با تصویر</small></span>
                {printContent === 'combined' && <Icon name="check" size={16} />}
              </label>
            </div>
          </section>

          <div className="print-file-quantity-grid">
            <section className="panel print-panel print-file-panel" aria-labelledby="print-file-heading">
              <div className="print-panel-heading">
                <div><span className="eyebrow">فایل موردنظر</span><h2 id="print-file-heading">فایل سفارش</h2></div>
                <button
                  ref={fileRequirementsTriggerRef}
                  type="button"
                  className="print-file-conditions-button"
                  aria-haspopup="dialog"
                  aria-expanded={fileRequirementsOpen}
                  onClick={() => setFileRequirementsOpen(true)}
                >شرایط فایل ارسالی</button>
              </div>
              {files.length > 0 && (
                <div className="print-selected-files" aria-label="فایل‌های انتخاب‌شده">
                  {files.map((selectedFile, index) => (
                    <div className="print-selected-file" key={`${selectedFile.name}-${selectedFile.lastModified}-${index}`}>
                      <span className="print-file-icon"><Icon name="receipt" size={19} /></span>
                      <span className="print-file-name"><strong>{selectedFile.name}</strong></span>
                      <button type="button" className="print-file-remove" aria-label={`حذف فایل ${selectedFile.name}`} onClick={() => removeFile(index)}><Icon name="close" size={17} /></button>
                    </div>
                  ))}
                </div>
              )}
              <label className="print-file-drop">
                <input ref={fileInputRef} className="print-file-input" type="file" multiple accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" aria-label="انتخاب فایل‌های سفارش" onChange={handleFileChange} />
                <span className="print-file-icon"><Icon name="download" size={19} /></span>
                <span><strong>{files.length > 0 ? 'افزودن فایل‌های بیشتر' : 'آپلود فایل سفارش'}</strong><small>یک یا چند فایل PDF، JPG یا PNG انتخاب کن</small></span>
              </label>
              {fileError && <p className="print-file-error" role="alert">{fileError}</p>}
            </section>

            <section className="panel print-panel print-quantity-panel" aria-labelledby="print-quantity-heading">
              <div className="print-panel-heading">
                <div><span className="eyebrow">حداقل ۳۰۰ برگ</span><h2 id="print-quantity-heading">تعداد برگ</h2></div>
              </div>
              <div className="print-quantity-control">
                <button type="button" aria-label="افزایش تعداد برگ" disabled={!Number.isSafeInteger(quantityValue) || quantityValue >= maximumPrintOrderQuantity} onClick={() => {
                  const current = Number(normalizeDigits(quantity))
                  if (Number.isSafeInteger(current) && current < maximumPrintOrderQuantity) updateQuantity(String(current + 1))
                }}>
                  <Icon name="plus" size={17} />
                </button>
                <input
                  aria-label="تعداد برگ"
                  aria-invalid={!isQuantityValid}
                  aria-describedby={quantityWarning ? 'print-quantity-warning' : undefined}
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={1}
                  value={quantity}
                  onChange={(event) => updateQuantity(event.currentTarget.value)}
                  onFocus={() => {
                    if (isQuantityValid) setQuantityWarning(null)
                  }}
                  onBlur={() => {
                    if (!isQuantityValid) {
                      const exceededMaximum = quantityValue > maximumPrintOrderQuantity
                      setQuantity(String(exceededMaximum ? maximumPrintOrderQuantity : minimumPrintOrderQuantity))
                      setQuantityWarning(exceededMaximum ? 'maximum' : 'minimum')
                      setOrderNotice('')
                    }
                  }}
                />
                <button type="button" aria-label="کاهش تعداد برگ" disabled={!Number.isSafeInteger(quantityValue) || quantityValue <= minimumPrintOrderQuantity} onClick={() => {
                  if (Number.isSafeInteger(quantityValue)) updateQuantity(String(Math.max(minimumPrintOrderQuantity, quantityValue - 1)))
                }}><Icon name="minus" size={17} /></button>
              </div>
              {quantityWarning === 'minimum' && <p className="print-quantity-error" id="print-quantity-warning" role="alert">حداقل تعداد سفارش ۳۰۰ برگ است؛ لطفاً ۳۰۰ یا بیشتر وارد کنید.</p>}
              {quantityWarning === 'maximum' && <p className="print-quantity-error" id="print-quantity-warning" role="alert">حداکثر تعداد سفارش ۱۰۰٬۰۰۰ برگ است؛ لطفاً ۱۰۰٬۰۰۰ یا کمتر وارد کنید.</p>}
            </section>
          </div>

          <section className="panel print-panel print-notes-panel" aria-labelledby="print-notes-heading">
            <div className="print-panel-heading">
              <div><span className="eyebrow">توضیحات تکمیلی</span><h2 id="print-notes-heading">توضیحات سفارش</h2></div>
              <span>در صورت نیاز، توضیحاتت را بنویس</span>
            </div>
            <textarea name="print-notes" rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.currentTarget.value)} placeholder="مثلاً ترتیب صفحات، نوع چاپ یا نکتهٔ خاصی دربارهٔ فایل..." />
          </section>

          {orderNotice && (
            <div className="print-order-feedback" role="status">
              <p className="print-order-notice">{orderNotice}</p>
              {submittedOrderId && <button className="text-button" type="button" onClick={onViewOrders}>مشاهدهٔ سفارشات چاپ <Icon name="arrow" size={15} /></button>}
            </div>
          )}
        </form>

        <aside className="print-order-sidebar" aria-label="خلاصه و ارسال سفارش">
          <section className="panel print-summary-card">
            <div className="print-sidebar-heading"><span className="print-sidebar-icon"><Icon name="receipt" size={18} /></span><div><h2>محاسبه قیمت</h2></div></div>
            <dl className="print-summary-list">
              <div><dt>نوع چاپ</dt><dd>{printType === 'bw' ? 'سیاه و سفید' : 'رنگی'}</dd></div>
              <div><dt>اندازه کاغذ</dt><dd>{paperSize}</dd></div>
              <div><dt>قابلیت چاپ</dt><dd>{printSides === 'single' ? 'یک‌رو' : 'دو‌رو'}</dd></div>
              <div><dt>نوع محتوا</dt><dd>{printContent === 'text' ? 'متن' : printContent === 'image' ? 'تصویر' : 'متن و تصویر (ترکیبی)'}</dd></div>
              <div><dt>قیمت هر برگ</dt><dd>{pricePerSheet !== null ? formatPrintPrice(pricePerSheet) : 'نرخ ثبت نشده'}</dd></div>
              <div><dt>تعداد برگ</dt><dd>{new Intl.NumberFormat('fa-IR').format(quantityValue)}</dd></div>
              <div><dt>روش ارسال</dt><dd>{deliveryMethod === 'post' ? 'پست (پس‌کرایه)' : deliveryMethod === 'courier' ? 'پیک (مخصوص شهر اصفهان)' : 'انتخاب نشده'}</dd></div>
            </dl>
            <div className="print-summary-total"><span>مبلغ کل</span><strong>{orderTotal !== null ? formatPrintPrice(orderTotal) : pricePerSheet === null ? 'پس از ثبت نرخ' : 'قیمت قابل محاسبه نیست'}</strong></div>
          </section>

          <section className="panel print-delivery-card">
            <div className="print-sidebar-heading"><span className="print-sidebar-icon"><Icon name="cart" size={18} /></span><div><h2>ارسال سفارش</h2><p>روش ارسال سفارش را انتخاب کن</p></div></div>
            <div className="print-sides-grid print-delivery-options" role="radiogroup" aria-label="روش ارسال سفارش">
              <label className={`print-sides-option ${deliveryMethod === 'post' ? 'selected' : ''}`}>
                <input type="radio" name="delivery-method" form="print-copy-order-form" value="post" required checked={deliveryMethod === 'post'} onChange={() => setDeliveryMethod('post')} />
                <span><strong>پست (پس‌کرایه)</strong><small>هزینهٔ ارسال هنگام تحویل دریافت می‌شود.</small></span>
                {deliveryMethod === 'post' && <Icon name="check" size={16} />}
              </label>
              <label className={`print-sides-option ${deliveryMethod === 'courier' ? 'selected' : ''}`}>
                <input type="radio" name="delivery-method" form="print-copy-order-form" value="courier" required checked={deliveryMethod === 'courier'} onChange={() => setDeliveryMethod('courier')} />
                <span><strong>پیک (مخصوص شهر اصفهان)</strong><small>ویژهٔ سفارش‌های داخل شهر اصفهان.</small></span>
                {deliveryMethod === 'courier' && <Icon name="check" size={16} />}
              </label>
            </div>
          </section>

          <section className="panel print-submit-card">
            <div className="print-payment-section">
              <h3>روش پرداخت</h3>
              <div className="print-payment-options" role="radiogroup" aria-label="روش پرداخت">
                <label className={`print-payment-option ${paymentMethod === 'wallet' ? 'selected' : ''}`}>
                  <input type="radio" name="print-payment-method" form="print-copy-order-form" value="wallet" required checked={paymentMethod === 'wallet'} onChange={() => setPaymentMethod('wallet')} />
                  <Icon name="wallet" size={18} />
                  <strong>کیف پول</strong>
                  {paymentMethod === 'wallet' && <Icon className="print-payment-check" name="check" size={15} />}
                </label>
                <label className={`print-payment-option ${paymentMethod === 'bankCard' ? 'selected' : ''}`}>
                  <input type="radio" name="print-payment-method" form="print-copy-order-form" value="bankCard" required checked={paymentMethod === 'bankCard'} onChange={() => setPaymentMethod('bankCard')} />
                  <Icon name="creditCard" size={18} />
                  <strong>کارت بانکی</strong>
                  {paymentMethod === 'bankCard' && <Icon className="print-payment-check" name="check" size={15} />}
                </label>
              </div>
            </div>
            <div className="print-terms">
              <label className="print-terms-accept">
                <input type="checkbox" form="print-copy-order-form" required />
                <span>پذیرش قوانین و شرایط</span>
              </label>
              <button ref={termsLinkRef} className="print-terms-link" type="button" onClick={() => setTermsOpen(true)}>مطالعهٔ قوانین</button>
            </div>
            <button className="primary-button print-submit-button" type="submit" form="print-copy-order-form" disabled={submittedOrderId !== null || isSubmitting}>
              <Icon name={submittedOrderId ? 'check' : 'arrow'} size={16} />
              {submittedOrderId ? 'سفارش ثبت شد' : isSubmitting ? 'در حال ثبت سفارش...' : 'ثبت و پرداخت سفارش'}
            </button>
            <p><Icon name="lock" size={13} /> فایل‌ها به‌صورت امن بارگذاری و قیمت نهایی توسط سرور محاسبه می‌شود.</p>
          </section>
        </aside>
      </div>

      <section className="panel print-process" aria-labelledby="print-process-heading">
        <div className="print-process-heading"><span className="eyebrow">از ثبت تا تحویل</span><h2 id="print-process-heading">مراحل انجام سفارش</h2></div>
        <ol className="print-process-steps">
          {orderSteps.map((step, index) => (
            <li className="print-process-step" key={index}>
              <span className="print-process-art"><Icon name={step.icon} size={29} /></span>
              <span className="print-step-number">{new Intl.NumberFormat('fa-IR', { minimumIntegerDigits: 2 }).format(index + 1)}</span>
              <strong>{step.title}</strong>
              <small>{step.detail}</small>
            </li>
          ))}
        </ol>
      </section>

      {termsOpen && (
        <div className="print-terms-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setTermsOpen(false)
        }}>
          <section className="print-terms-dialog" role="dialog" aria-modal="true" aria-labelledby="print-terms-title" aria-describedby="print-terms-description">
            <header className="print-terms-dialog-header">
              <div>
                <h2 id="print-terms-title">قوانین و شرایط خدمات چاپ</h2>
                <p id="print-terms-description">لطفاً پیش از ثبت سفارش، موارد زیر را با دقت مطالعه کنید.</p>
              </div>
              <button ref={termsCloseRef} className="print-terms-close" type="button" aria-label="بستن قوانین چاپ" onClick={() => setTermsOpen(false)}>×</button>
            </header>
            <div className="print-terms-dialog-body">
              <article className="print-terms-introduction">
                <h3>مقدمه</h3>
                <p>با سلام و احترام به شما کاربر گرامی، استفاده از وب‌سایت کافی‌نت ایکس و ثبت هرگونه سفارش در این سایت، به منزلهٔ مطالعهٔ کامل، آگاهی کامل و پذیرش تمامی قوانین و مقررات زیر از سوی شماست. لطفاً پیش از ثبت سفارش، این موارد را با دقت مطالعه فرمایید.</p>
              </article>
              {printTermsSections.map((section) => (
                <article className="print-terms-section" key={section.title}>
                  <h3>{section.title}</h3>
                  <ul>{section.items.map((item) => <li key={item}>{item}</li>)}</ul>
                  {section.note && <p className="print-terms-note">{section.note}</p>}
                </article>
              ))}
            </div>
            <footer className="print-terms-dialog-footer">
              <span>با ثبت سفارش، پذیرش این قوانین و شرایط الزامی است.</span>
              <button className="primary-button" type="button" onClick={() => setTermsOpen(false)}>متوجه شدم</button>
            </footer>
          </section>
        </div>
      )}
      {fileRequirementsOpen && (
        <div className="print-terms-modal-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setFileRequirementsOpen(false)
        }}>
          <section className="print-terms-dialog" role="dialog" aria-modal="true" aria-labelledby="file-requirements-title" aria-describedby="file-requirements-description">
            <header className="print-terms-dialog-header">
              <div>
                <h2 id="file-requirements-title">شرایط فایل ارسالی</h2>
                <p id="file-requirements-description">برای دریافت بهترین کیفیت چاپ، مشخصات فنی زیر را در نظر بگیر.</p>
              </div>
              <button ref={fileRequirementsCloseRef} className="print-terms-close" type="button" aria-label="بستن شرایط فایل ارسالی" onClick={() => setFileRequirementsOpen(false)}>×</button>
            </header>
            <div className="print-terms-dialog-body">
              <article className="print-terms-section">
                <h3>{printFileDesignRequirements.title}</h3>
                <ul>{printFileDesignRequirements.items.map((item) => <li key={item}>{item}</li>)}</ul>
                {printFileDesignRequirements.note && <p className="print-terms-note">{printFileDesignRequirements.note}</p>}
              </article>
            </div>
            <footer className="print-terms-dialog-footer">
              <span>یک یا چند فایل را انتخاب و برای سفارش ارسال کن.</span>
              <button className="primary-button" type="button" onClick={() => setFileRequirementsOpen(false)}>متوجه شدم</button>
            </footer>
          </section>
        </div>
      )}
    </div>
  )
}

function ServiceCatalog({
  catalog,
  view,
  setView,
  search,
  setSearch,
  onAddToCart,
  notice,
  openServiceId,
  onServiceRequestHandled,
  onOpenPrintCopy,
}: {
  catalog: ServiceCatalogData
  view: ServiceView
  setView: (view: ServiceView) => void
  search: string
  setSearch: (search: string) => void
  onAddToCart: (service: CatalogService, categoryName: string) => void
  notice: string
  openServiceId: string | null
  onServiceRequestHandled: () => void
  onOpenPrintCopy: () => void
}) {
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [localSelectedServiceId, setLocalSelectedServiceId] = useState<string | null>(null)
  const selectedServiceId = openServiceId ?? localSelectedServiceId
  const query = search.trim().toLocaleLowerCase('fa-IR')
  const visibleServices = catalog.services.filter((service) => {
    const category = catalog.categories.find((item) => item.id === service.categoryId)
    const matchesSearch = `${service.name} ${service.description} ${category?.name ?? ''}`
      .toLocaleLowerCase('fa-IR')
      .includes(query)

    return matchesSearch
  })
  const selectedCategory = catalog.categories.find((category) => category.id === selectedCategoryId)
  const selectedService = catalog.services.find((service) => service.id === selectedServiceId)
  const selectedServiceCategory = selectedService
    ? catalog.categories.find((category) => category.id === selectedService.categoryId)
    : undefined
  const categoryServices = selectedCategory
    ? catalog.services.filter((service) => service.categoryId === selectedCategory.id)
    : []

  const closeSelectedService = () => {
    if (openServiceId) onServiceRequestHandled()
    else setLocalSelectedServiceId(null)
  }

  useEffect(() => {
    if (!selectedCategoryId && !selectedServiceId) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (selectedServiceId) {
        if (openServiceId) onServiceRequestHandled()
        else setLocalSelectedServiceId(null)
      }
      else setSelectedCategoryId(null)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onServiceRequestHandled, openServiceId, selectedCategoryId, selectedServiceId])

  return (
    <>
      <section className="catalog-print-promo" aria-label="خدمات چاپ و تکثیر">
        <span className="catalog-print-promo-icon"><Icon name="printer" size={20} /></span>
        <div><strong>چاپ و تکثیر</strong><small>ثبت سفارش چاپ از صفحهٔ اختصاصی</small></div>
        <button type="button" onClick={onOpenPrintCopy}>ورود به صفحه <Icon name="arrow" size={14} /></button>
      </section>
      <div className="service-tabs" role="tablist" aria-label="نمایش خدمات">
        <button role="tab" aria-selected={view === 'categories'} className={view === 'categories' ? 'active' : ''} onClick={() => { setView('categories'); setSelectedCategoryId(null) }}>دسته‌بندی</button>
        <button role="tab" aria-selected={view === 'all'} className={view === 'all' ? 'active' : ''} onClick={() => { setView('all'); setSelectedCategoryId(null) }}>همه خدمات</button>
      </div>
      {view === 'all' && <label className="service-search">
          <Icon name="search" size={18} />
          <input aria-label="جست‌وجو در خدمات" placeholder="جست‌وجو در خدمات و دسته‌بندی‌ها..." value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>}
      {notice && <p className="cart-notice" role="status" aria-live="polite">{notice}</p>}
      {view === 'categories' ? (
        <div className="service-grid category-grid">
          {catalog.categories.map((category, index) => {
            const count = catalog.services.filter((service) => service.categoryId === category.id).length
            const tone = ['violet', 'blue', 'mint'][index % 3]

            return <article className="service-card category-service-card" key={category.id}>
              <div className="service-card-title-row">
                <span className={`feature-icon ${tone}`}>{category.icon ? <img className="catalog-icon-image" src={category.icon} alt="" /> : <Icon name="grid" size={22} />}</span>
                <h2>{category.name}</h2>
              </div>
              <div className="category-card-footer">
                <span>{new Intl.NumberFormat('fa-IR').format(count)} خدمت</span>
                <button type="button" aria-haspopup="dialog" onClick={() => setSelectedCategoryId(category.id)}>دیدن خدمات <Icon name="arrow" size={15} /></button>
              </div>
            </article>
          })}
        </div>
      ) : (
        <div className="service-grid">
          {visibleServices.map((service, index) => {
            const category = catalog.categories.find((item) => item.id === service.categoryId)
            const tone = ['violet', 'blue', 'mint'][index % 3]

            return <PublicServiceCard
              key={service.id}
              service={service}
              categoryName={category?.name ?? 'خدمات'}
              tone={tone}
              onSelect={() => setLocalSelectedServiceId(service.id)}
            />
          })}
          {visibleServices.length === 0 && <p className="catalog-empty">خدمتی با این عبارت پیدا نشد.</p>}
        </div>
      )}
      {selectedCategory && <div className="public-service-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setSelectedCategoryId(null) }}>
        <section className="public-service-dialog" role="dialog" aria-modal="true" aria-labelledby="public-category-services-title">
          <div className="public-service-dialog-heading">
            <div className="public-category-heading">
              <span className="feature-icon violet">{selectedCategory.icon ? <img className="catalog-icon-image" src={selectedCategory.icon} alt="" /> : <Icon name="grid" size={20} />}</span>
              <h2 id="public-category-services-title">{selectedCategory.name}</h2>
            </div>
            <button type="button" className="close-category-dialog" aria-label="بستن خدمات" onClick={() => setSelectedCategoryId(null)}>×</button>
          </div>
          {notice && <p className="cart-notice" role="status" aria-live="polite">{notice}</p>}
          <div className="public-service-dialog-grid">
            {categoryServices.map((service, index) => {
              const tone = ['violet', 'blue', 'mint'][index % 3]

              return <PublicServiceCard
                key={service.id}
                service={service}
                categoryName={selectedCategory.name}
                tone={tone}
                onSelect={() => setLocalSelectedServiceId(service.id)}
              />
            })}
          </div>
          {categoryServices.length === 0 && <p className="catalog-empty">هنوز خدمتی در این دسته ثبت نشده است.</p>}
        </section>
      </div>}
      {selectedService && <div className="public-service-details-backdrop" onClick={(event) => { if (event.target === event.currentTarget) closeSelectedService() }}>
        <section className="public-service-details-dialog" role="dialog" aria-modal="true" aria-labelledby="public-service-details-title">
          <div className="public-service-details-heading">
            <div className="public-service-details-title-row">
              <span className="feature-icon violet">{selectedService.icon ? <img className="catalog-icon-image" src={selectedService.icon} alt="" /> : <Icon name="sparkle" size={22} />}</span>
              <div>
                <span className="service-category-label">{selectedServiceCategory?.name ?? 'خدمات'}</span>
                <h2 id="public-service-details-title">{selectedService.name}</h2>
              </div>
            </div>
            <button type="button" className="close-category-dialog" aria-label="بستن جزئیات خدمت" onClick={closeSelectedService}>×</button>
          </div>
          <p className="public-service-details-description">{selectedService.description || 'توضیحی برای این خدمت ثبت نشده است.'}</p>
          <div className="public-service-details-footer">
            <strong>{new Intl.NumberFormat('fa-IR').format(selectedService.price)} <small>ریال</small></strong>
            <button type="button" className="primary-button add-to-cart-button" onClick={() => {
              onAddToCart(selectedService, selectedServiceCategory?.name ?? 'خدمات')
              closeSelectedService()
            }}><Icon name="cart" size={16} /> افزودن به سبد خرید</button>
          </div>
        </section>
      </div>}
    </>
  )
}

function PublicServiceCard({ service, categoryName, tone, onSelect }: {
  service: CatalogService
  categoryName: string
  tone: string
  onSelect: () => void
}) {
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect()
  }

  return (
    <article className="service-card service-card-selectable" role="button" tabIndex={0} aria-label={`مشاهده جزئیات ${service.name}`} onClick={onSelect} onKeyDown={handleKeyDown}>
      <span className="service-category-label">{categoryName}</span>
      <div className="service-card-title-row">
        <span className={`feature-icon ${tone}`}>{service.icon ? <img className="catalog-icon-image" src={service.icon} alt="" /> : <Icon name="sparkle" size={22} />}</span>
        <h2>{service.name}</h2>
      </div>
      <div className="service-card-footer">
        <strong>{new Intl.NumberFormat('fa-IR').format(service.price)} <small>ریال</small></strong>
        <span className="service-card-details-link">جزئیات <Icon name="arrow" size={14} /></span>
      </div>
    </article>
  )
}

function CartPage({
  items,
  walletBalance,
  onChangeQuantity,
  onRemove,
  onBrowse,
  onCheckout,
}: {
  items: CartItem[]
  walletBalance: number
  onChangeQuantity: (serviceId: string, change: number) => void
  onRemove: (serviceId: string) => void
  onBrowse: () => void
  onCheckout: (paymentMethod: PaymentMethod) => Promise<void>
}) {
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false)
  const [paymentError, setPaymentError] = useState('')
  const [checkoutError, setCheckoutError] = useState('')
  const [paymentChoiceError, setPaymentChoiceError] = useState('')
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const totalQuantity = items.reduce((total, item) => total + item.quantity, 0)
  const totalPrice = items.reduce((total, item) => total + item.price * item.quantity, 0)
  const formatPrice = (price: number) => new Intl.NumberFormat('fa-IR').format(price)
  const submitCheckout = (method: PaymentMethod) => {
    setIsSubmitting(true)
    void onCheckout(method).then(() => {
      if (method === 'wallet') setPaymentDialogOpen(false)
    }).catch((error: unknown) => {
      console.error('Could not complete the order checkout.', error)
      const message = error instanceof Error ? error.message : 'ثبت سفارش انجام نشد؛ دوباره تلاش کنید.'
      if (method === 'wallet') setPaymentError(message)
      else setCheckoutError(message)
    }).finally(() => setIsSubmitting(false))
  }

  return (
    <section className="cart-page">
      <div className="cart-page-heading">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> خرید شما</span>
          <h1>سبد خرید</h1>
          <p>{new Intl.NumberFormat('fa-IR').format(totalQuantity)} خدمت در سبد خرید شما</p>
        </div>
        {items.length > 0 && <button className="text-button" onClick={onBrowse}><Icon name="plus" size={16} /> افزودن خدمات بیشتر</button>}
      </div>

      {items.length === 0 ? (
        <div className="cart-empty panel">
          <span className="cart-empty-icon"><Icon name="cart" size={29} /></span>
          <h2>سبد خریدت هنوز خالیه</h2>
          <p>خدمات موردنظرت رو انتخاب کن تا اینجا ببینیشون.</p>
          <button className="primary-button" onClick={onBrowse}><Icon name="grid" size={16} /> دیدن خدمات</button>
        </div>
      ) : (
        <div className="cart-layout">
          <div className="cart-items panel">
            {items.map((item, index) => (
              <article className="cart-item" key={item.serviceId}>
                <span className={`cart-item-icon tone-${index % 3}`}><Icon name="sparkle" size={20} /></span>
                <div className="cart-item-info">
                  <span>{item.categoryName}</span>
                  <h2>{item.name}</h2>
                  <p>{item.description}</p>
                  <strong className="cart-mobile-price">{formatPrice(item.price)} <small>ریال</small></strong>
                </div>
                <strong className="cart-unit-price">{formatPrice(item.price)} <small>ریال</small></strong>
                <div className="quantity-control" aria-label={`تعداد ${item.name}`}>
                  <button aria-label={`افزایش تعداد ${item.name}`} onClick={() => onChangeQuantity(item.serviceId, 1)}><Icon name="plus" size={14} /></button>
                  <span>{new Intl.NumberFormat('fa-IR').format(item.quantity)}</span>
                  <button aria-label={`کاهش تعداد ${item.name}`} onClick={() => onChangeQuantity(item.serviceId, -1)}><Icon name="minus" size={14} /></button>
                </div>
                <strong className="cart-line-price">{formatPrice(item.price * item.quantity)} <small>ریال</small></strong>
                <button className="cart-remove-button" aria-label={`حذف ${item.name} از سبد`} onClick={() => onRemove(item.serviceId)}><Icon name="trash" size={17} /></button>
              </article>
            ))}
          </div>
          <aside className="cart-summary-stack">
            <section className="cart-summary panel">
              <h2>خلاصه سفارش</h2>
              <div><span>تعداد خدمات</span><strong>{new Intl.NumberFormat('fa-IR').format(totalQuantity)}</strong></div>
            </section>
            <section className="cart-summary cart-payment-summary panel">
              <h2>پرداخت</h2>
              <div className="payment-method-section cart-payment-method-section">
                <p className="payment-method-instruction">لطفاً یکی از روش‌های زیر را انتخاب کنید.</p>
                <div className="payment-method-options" role="radiogroup" aria-label="روش پرداخت" aria-required="true">
                  <label className={`payment-method-option cart-payment-method-option ${paymentMethod === 'wallet' ? 'selected' : ''}`}>
                    <input type="radio" name="cart-payment-method" value="wallet" required checked={paymentMethod === 'wallet'} disabled={isSubmitting} onChange={() => { setPaymentMethod('wallet'); setPaymentChoiceError(''); setCheckoutError('') }} />
                    <Icon name="wallet" size={18} />
                    <strong>کیف پول</strong>
                    {paymentMethod === 'wallet' && <small className="cart-payment-wallet-balance">موجودی: {new Intl.NumberFormat('fa-IR').format(walletBalance)} ریال</small>}
                    {paymentMethod === 'wallet' && <Icon className="payment-method-check" name="check" size={15} />}
                  </label>
                  <label className={`payment-method-option cart-payment-method-option ${paymentMethod === 'bankCard' ? 'selected' : ''}`}>
                    <input type="radio" name="cart-payment-method" value="bankCard" required checked={paymentMethod === 'bankCard'} disabled={isSubmitting} onChange={() => { setPaymentMethod('bankCard'); setPaymentChoiceError(''); setCheckoutError('') }} />
                    <Icon name="creditCard" size={18} />
                    <strong>پرداخت آنلاین</strong>
                    {paymentMethod === 'bankCard' && <Icon className="payment-method-check" name="check" size={15} />}
                  </label>
                </div>
                {paymentChoiceError && <p className="user-form-error" role="alert">{paymentChoiceError}</p>}
              </div>
              <div className="cart-total"><span>مبلغ کل</span><strong>{formatPrice(totalPrice)} <small>ریال</small></strong></div>
              <p>مبلغ نهایی از قیمت‌های سرور محاسبه می‌شود. سفارش پرداخت آنلاین پس از پذیرش درخواست به زرین‌پال منتقل می‌شود.</p>
              {checkoutError && <p className="user-form-error" role="alert">{checkoutError}</p>}
              <button className="primary-button cart-pay-button" type="button" disabled={isSubmitting} onClick={() => {
                if (!paymentMethod) {
                  setPaymentChoiceError('لطفاً روش پرداخت را انتخاب کنید.')
                  return
                }
                setPaymentChoiceError('')
                if (paymentMethod === 'bankCard') {
                  setCheckoutError('')
                  submitCheckout(paymentMethod)
                  return
                }
                setPaymentError('')
                setPaymentDialogOpen(true)
              }}><Icon name={paymentMethod === 'bankCard' ? 'creditCard' : 'wallet'} size={16} /> {paymentMethod === 'bankCard' ? 'پرداخت آنلاین' : 'پرداخت'}</button>
            </section>
          </aside>
        </div>
      )}
      {paymentDialogOpen && (
        <div className="category-dialog-backdrop user-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPaymentDialogOpen(false)
        }}>
          <section className="category-delete-dialog payment-unavailable-dialog" role="dialog" aria-modal="true" aria-labelledby="payment-unavailable-title">
            <span className="feature-icon violet payment-unavailable-icon"><Icon name="wallet" size={21} /></span>
            <h3 id="payment-unavailable-title">تأیید سفارش و پرداخت</h3>
            <p>با تأیید، سفارش در سرور ثبت و مبلغ از موجودی واقعی کیف پول شما کسر می‌شود.</p>
            <p>روش انتخاب‌شده: کیف پول</p>
            {paymentError && <p className="user-form-error" role="alert">{paymentError}</p>}
            <div className="category-dialog-actions">
              <button type="button" className="cancel-delete-button" disabled={isSubmitting} onClick={() => { setPaymentError(''); setPaymentDialogOpen(false) }}>انصراف</button>
              <button type="button" className="confirm-delete-button demo-payment-confirm" disabled={isSubmitting} onClick={() => {
                setPaymentError('')
                submitCheckout('wallet')
              }}>{isSubmitting ? 'در حال ثبت…' : 'تأیید و پرداخت از کیف پول'}</button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}

function IconUploadField({ label, value, onUpload, onRemove }: {
  label: string
  value: string
  onUpload: (file: File) => void
  onRemove: () => void
}) {
  return (
    <div className="settings-field icon-upload-field">
      <span>{label}</span>
      <div className="icon-upload-row">
        <label className="icon-upload-button">
          <input type="file" accept="image/*" aria-label={label} onChange={(event) => {
            const file = event.currentTarget.files?.[0]
            if (file) onUpload(file)
            event.currentTarget.value = ''
          }} />
          {value ? <img src={value} alt="" /> : <Icon name="plus" size={17} />}
          <span>{value ? 'تغییر آیکن' : 'افزودن آیکن'}</span>
        </label>
        {value && <button type="button" className="icon-upload-remove" onClick={onRemove}>حذف آیکن</button>}
      </div>
      <small className="icon-upload-hint">تصویر تا ۵ مگابایت؛ برای ذخیره سبک‌سازی می‌شود.</small>
    </div>
  )
}

function CatalogManager({
  catalog,
  addCategory,
  addService,
  updateCategory,
  deleteCategory,
  updateService,
  deleteService,
}: {
  catalog: ServiceCatalogData
  addCategory: (category: CatalogCategory) => Promise<CatalogCategory>
  addService: (service: CatalogService) => Promise<void>
  updateCategory: (category: CatalogCategory) => Promise<void>
  deleteCategory: (categoryId: string) => Promise<void>
  updateService: (service: CatalogService) => Promise<void>
  deleteService: (serviceId: string) => Promise<void>
}) {
  const [categoryName, setCategoryName] = useState('')
  const [categoryDescription, setCategoryDescription] = useState('')
  const [categoryIcon, setCategoryIcon] = useState('')
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null)
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null)
  const [openCategoryMenuId, setOpenCategoryMenuId] = useState<string | null>(null)
  const [openServiceMenuId, setOpenServiceMenuId] = useState<string | null>(null)
  const [pendingDeleteCategory, setPendingDeleteCategory] = useState<CatalogCategory | null>(null)
  const [pendingDeleteService, setPendingDeleteService] = useState<CatalogService | null>(null)
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null)
  const [serviceName, setServiceName] = useState('')
  const [serviceDescription, setServiceDescription] = useState('')
  const [servicePrice, setServicePrice] = useState('')
  const [serviceIcon, setServiceIcon] = useState('')
  const [serviceCategoryId, setServiceCategoryId] = useState(catalog.categories[0]?.id ?? '')
  const [editServiceName, setEditServiceName] = useState('')
  const [editServiceDescription, setEditServiceDescription] = useState('')
  const [editServicePrice, setEditServicePrice] = useState('')
  const [editServiceCategoryId, setEditServiceCategoryId] = useState('')
  const [editServiceIcon, setEditServiceIcon] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const longPressTimer = useRef<number | null>(null)
  const longPressTriggered = useRef(false)

  const uploadIcon = (file: File, setIcon: (icon: string) => void) => {
    void createCatalogIcon(file).then(setIcon).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'آیکن بارگذاری نشد.')
      setSuccess('')
    })
  }

  const clearLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const startLongPress = (onLongPress: () => void) => (event: ReactPointerEvent<HTMLElement>) => {
    longPressTriggered.current = false
    clearLongPress()
    if (event.pointerType === 'mouse') return

    longPressTimer.current = window.setTimeout(() => {
      longPressTriggered.current = true
      onLongPress()
    }, 500)
  }

  const openMenuFromContext = (event: ReactMouseEvent<HTMLElement>, onLongPress: () => void) => {
    event.preventDefault()
    clearLongPress()
    longPressTriggered.current = true
    onLongPress()
  }

  useEffect(() => () => {
    if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current)
  }, [])

  useEffect(() => {
    if (!openCategoryMenuId && !openServiceMenuId) return

    const closeMenusOutside = (event: PointerEvent) => {
      if (!(event.target instanceof Element)) return
      if (!event.target.closest('.category-menu-wrap')) setOpenCategoryMenuId(null)
      if (!event.target.closest('.service-menu-wrap')) setOpenServiceMenuId(null)
    }

    document.addEventListener('pointerdown', closeMenusOutside)
    return () => document.removeEventListener('pointerdown', closeMenusOutside)
  }, [openCategoryMenuId, openServiceMenuId])

  const handleAddCategory = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = categoryName.trim()
    if (!name) {
      setError('نام دسته‌بندی را وارد کنید.')
      setSuccess('')
      return
    }
    if (catalog.categories.some((category) => category.id !== editingCategoryId && category.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      setError('این دسته‌بندی قبلاً ساخته شده است.')
      setSuccess('')
      return
    }

    try {
      if (editingCategoryId) {
        await updateCategory({ id: editingCategoryId, name, description: categoryDescription.trim(), icon: categoryIcon || undefined })
        setSuccess(`دسته‌بندی «${name}» ویرایش شد.`)
      } else {
        const category = await addCategory({ id: createCatalogId('category'), name, description: '', icon: categoryIcon || undefined })
        setServiceCategoryId(category.id)
        setSuccess(`دسته‌بندی «${name}» ساخته شد.`)
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ذخیرهٔ دسته‌بندی انجام نشد.')
      setSuccess('')
      return
    }

    setCategoryName('')
    setCategoryDescription('')
    setCategoryIcon('')
    setEditingCategoryId(null)
    setError('')
  }

  const beginCategoryEdit = (category: CatalogCategory) => {
    setCategoryName(category.name)
    setCategoryDescription(category.description)
    setCategoryIcon(category.icon ?? '')
    setEditingCategoryId(category.id)
    setOpenCategoryMenuId(null)
    setError('')
    setSuccess('')
  }

  const cancelCategoryEdit = () => {
    setCategoryName('')
    setCategoryDescription('')
    setCategoryIcon('')
    setEditingCategoryId(null)
    setError('')
  }

  useEffect(() => {
    if (!selectedCategoryId && !pendingDeleteCategory && !pendingDeleteService && !openCategoryMenuId && !openServiceMenuId) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (pendingDeleteCategory) setPendingDeleteCategory(null)
      else if (pendingDeleteService) setPendingDeleteService(null)
      else if (openServiceMenuId) setOpenServiceMenuId(null)
      else if (openCategoryMenuId) setOpenCategoryMenuId(null)
      else setSelectedCategoryId(null)
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [selectedCategoryId, pendingDeleteCategory, pendingDeleteService, openCategoryMenuId, openServiceMenuId])

  const confirmCategoryDelete = async () => {
    if (!pendingDeleteCategory) return

    try {
      await deleteCategory(pendingDeleteCategory.id)
      setSelectedCategoryId((current) => current === pendingDeleteCategory.id ? null : current)
      setOpenCategoryMenuId(null)
      setServiceCategoryId((current) => current === pendingDeleteCategory.id
        ? catalog.categories.find((category) => category.id !== pendingDeleteCategory.id)?.id ?? ''
        : current)
      if (editingCategoryId === pendingDeleteCategory.id) cancelCategoryEdit()
      setSuccess(`دسته‌بندی «${pendingDeleteCategory.name}» و خدماتش حذف شد.`)
      setError('')
      setPendingDeleteCategory(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'حذف دسته‌بندی انجام نشد.')
      setSuccess('')
    }
  }

  const handleAddService = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const name = serviceName.trim()
    const price = Number(servicePrice)
    const category = catalog.categories.find((item) => item.id === serviceCategoryId)

    if (!category) {
      setError('ابتدا یک دسته‌بندی بسازید یا انتخاب کنید.')
      setSuccess('')
      return
    }
    if (!name) {
      setError('نام خدمت را وارد کنید.')
      setSuccess('')
      return
    }
    if (!Number.isSafeInteger(price) || price <= 0) {
      setError('قیمت باید یک عدد صحیح بزرگ‌تر از صفر باشد.')
      setSuccess('')
      return
    }
    if (catalog.services.some((service) => service.categoryId === category.id && service.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      setError('این خدمت در دسته‌بندی انتخاب‌شده وجود دارد.')
      setSuccess('')
      return
    }

    try {
      await addService({
        id: createCatalogId('service'),
        categoryId: category.id,
        name,
        description: serviceDescription.trim(),
        price,
        icon: serviceIcon || undefined,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت خدمت انجام نشد.')
      setSuccess('')
      return
    }
    setServiceName('')
    setServiceDescription('')
    setServicePrice('')
    setServiceIcon('')
    setError('')
    setSuccess(`خدمت «${name}» به «${category.name}» اضافه شد.`)
  }

  const beginServiceEdit = (service: CatalogService) => {
    setEditingServiceId(service.id)
    setEditServiceName(service.name)
    setEditServiceDescription(service.description)
    setEditServicePrice(String(service.price))
    setEditServiceCategoryId(service.categoryId)
    setEditServiceIcon(service.icon ?? '')
    setOpenServiceMenuId(null)
  }

  const cancelServiceEdit = () => {
    setEditingServiceId(null)
    setEditServiceName('')
    setEditServiceDescription('')
    setEditServicePrice('')
    setEditServiceCategoryId('')
    setEditServiceIcon('')
    setError('')
  }

  const handleUpdateService = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!editingServiceId) return

    const name = editServiceName.trim()
    const price = Number(editServicePrice)
    const category = catalog.categories.find((item) => item.id === editServiceCategoryId)
    if (!category) {
      setError('یک دسته‌بندی برای خدمت انتخاب کنید.')
      return
    }
    if (!name) {
      setError('نام خدمت را وارد کنید.')
      return
    }
    if (!Number.isSafeInteger(price) || price <= 0) {
      setError('قیمت باید یک عدد صحیح بزرگ‌تر از صفر باشد.')
      return
    }
    if (catalog.services.some((service) => service.id !== editingServiceId
      && service.categoryId === category.id
      && service.name.toLocaleLowerCase('fa-IR') === name.toLocaleLowerCase('fa-IR'))) {
      setError('این خدمت در دسته‌بندی انتخاب‌شده وجود دارد.')
      return
    }

    try {
      await updateService({
        id: editingServiceId,
        categoryId: category.id,
        name,
        description: editServiceDescription.trim(),
        price,
        icon: editServiceIcon || undefined,
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ویرایش خدمت انجام نشد.')
      setSuccess('')
      return
    }
    cancelServiceEdit()
    setError('')
    setSuccess(`خدمت «${name}» ویرایش شد.`)
  }

  const confirmServiceDelete = async () => {
    if (!pendingDeleteService) return

    try {
      await deleteService(pendingDeleteService.id)
      if (editingServiceId === pendingDeleteService.id) cancelServiceEdit()
      setOpenServiceMenuId(null)
      setSuccess(`خدمت «${pendingDeleteService.name}» حذف شد.`)
      setError('')
      setPendingDeleteService(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'حذف خدمت انجام نشد.')
      setSuccess('')
    }
  }

  const selectedCategory = catalog.categories.find((category) => category.id === selectedCategoryId)
  const selectedCategoryServices = selectedCategory
    ? catalog.services.filter((service) => service.categoryId === selectedCategory.id)
    : []

  return (
    <section className="catalog-manager">
      <div className="catalog-manager-heading">
        <span className="metric-icon purple"><Icon name="grid" size={19} /></span>
        <div><h2>مدیریت دسته‌بندی و خدمات</h2><p>دسته‌بندی بسازید، خدمت و قیمت آن را ثبت کنید.</p></div>
      </div>
      <div className="catalog-manager-forms">
        <form className="catalog-form" onSubmit={handleAddCategory}>
          <h3>{editingCategoryId ? 'ویرایش دسته‌بندی' : 'دسته‌بندی جدید'}</h3>
          <label className="settings-field"><span>نام دسته‌بندی</span><input value={categoryName} onChange={(event) => setCategoryName(event.target.value)} placeholder="مثلاً طراحی و برندینگ" required /></label>
          <IconUploadField label="آیکن دسته‌بندی" value={categoryIcon} onUpload={(file) => uploadIcon(file, setCategoryIcon)} onRemove={() => setCategoryIcon('')} />
          <div className="catalog-form-actions">
            <button className="primary-button catalog-submit" type="submit"><Icon name={editingCategoryId ? 'check' : 'plus'} size={16} /> {editingCategoryId ? 'ذخیره ویرایش' : 'ساخت دسته‌بندی'}</button>
            {editingCategoryId && <button className="catalog-cancel-edit" type="button" onClick={cancelCategoryEdit}>انصراف</button>}
          </div>
        </form>

        <form className="catalog-form" onSubmit={handleAddService}>
          <h3>خدمت جدید</h3>
          <label className="settings-field"><span>دسته‌بندی</span><select value={serviceCategoryId} onChange={(event) => setServiceCategoryId(event.target.value)} required disabled={catalog.categories.length === 0}><option value="" disabled>انتخاب دسته‌بندی</option>{catalog.categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
          <label className="settings-field"><span>نام خدمت</span><input value={serviceName} onChange={(event) => setServiceName(event.target.value)} placeholder="مثلاً طراحی لوگو" required /></label>
          <label className="settings-field"><span>توضیحات خدمت (اختیاری)</span><input value={serviceDescription} onChange={(event) => setServiceDescription(event.target.value)} placeholder="شرح کوتاه خدمت" /></label>
          <label className="settings-field"><span>قیمت (ریال)</span><GroupedMoneyInput min="1" step="1" value={servicePrice} onValueChange={setServicePrice} placeholder="مثلاً ۵٬۰۰۰٬۰۰۰" required /></label>
          <IconUploadField label="آیکن خدمت" value={serviceIcon} onUpload={(file) => uploadIcon(file, setServiceIcon)} onRemove={() => setServiceIcon('')} />
          <button className="primary-button catalog-submit" type="submit" disabled={catalog.categories.length === 0}><Icon name="plus" size={16} /> ثبت خدمت</button>
        </form>
      </div>
      {error && <p className="catalog-feedback error" role="alert">{error}</p>}
      {success && <p className="catalog-feedback success" role="status">{success}</p>}
      <div className="managed-categories">
        <h3>دسته‌بندی‌های ثبت‌شده <span>{new Intl.NumberFormat('fa-IR').format(catalog.categories.length)}</span></h3>
        <div className="managed-category-grid">
          {catalog.categories.map((category) => {
            const categoryServices = catalog.services.filter((service) => service.categoryId === category.id)
            const menuOpen = openCategoryMenuId === category.id
            const openCategoryMenu = () => setOpenCategoryMenuId(category.id)

            return <article className="managed-category" key={category.id}>
              <button
                className="managed-category-toggle"
                type="button"
                aria-haspopup="dialog"
                aria-expanded={selectedCategoryId === category.id}
                onPointerDown={startLongPress(openCategoryMenu)}
                onPointerUp={clearLongPress}
                onPointerLeave={clearLongPress}
                onPointerCancel={clearLongPress}
                onContextMenu={(event) => openMenuFromContext(event, openCategoryMenu)}
                onKeyDown={(event) => {
                  if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
                    event.preventDefault()
                    openCategoryMenu()
                  }
                }}
                onClick={() => {
                  if (longPressTriggered.current) {
                    longPressTriggered.current = false
                    return
                  }
                  setOpenCategoryMenuId(null)
                  setOpenServiceMenuId(null)
                  setSelectedCategoryId(category.id)
                }}
              >
                <span className="feature-icon violet">{category.icon ? <img className="catalog-icon-image" src={category.icon} alt="" /> : <Icon name="grid" size={18} />}</span>
                <span className="managed-category-copy"><strong>{category.name}</strong><small>{category.description || 'بدون توضیحات'}</small></span>
                <span className="category-service-count">{new Intl.NumberFormat('fa-IR').format(categoryServices.length)} خدمت</span>
                <Icon className="category-expander" name="arrow" size={15} />
              </button>
              <div className="category-menu-wrap">
                <button className="category-menu-trigger" type="button" aria-label={`عملیات ${category.name}`} aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setOpenCategoryMenuId((current) => current === category.id ? null : category.id)}>
                  <Icon className="vertical-more-icon" name="more" size={19} />
                </button>
                {menuOpen && <div className="category-actions-menu" role="menu">
                  <button type="button" role="menuitem" onClick={() => beginCategoryEdit(category)}><Icon name="settings" size={15} /> ویرایش</button>
                  <button type="button" role="menuitem" className="delete-category-action" onClick={() => { setOpenCategoryMenuId(null); setPendingDeleteCategory(category) }}><Icon name="trash" size={15} /> حذف دسته‌بندی</button>
                </div>}
              </div>
            </article>
          })}
        </div>
        {catalog.categories.length === 0 && <p className="managed-empty">هنوز دسته‌بندی‌ای نساخته‌اید.</p>}
      </div>
      {selectedCategory && <div className="category-dialog-backdrop service-dialog-backdrop" onClick={(event) => { if (event.target === event.currentTarget) setSelectedCategoryId(null) }}>
        <section className="category-services-dialog" role="dialog" aria-modal="true" aria-labelledby="category-services-title">
          <div className="category-services-heading">
            <div className="category-services-heading-title">
              <span className="feature-icon violet">{selectedCategory.icon ? <img className="catalog-icon-image" src={selectedCategory.icon} alt="" /> : <Icon name="grid" size={20} />}</span>
              <h3 id="category-services-title">{selectedCategory.name}</h3>
            </div>
            <button type="button" className="close-category-dialog" aria-label="بستن خدمات" onClick={() => setSelectedCategoryId(null)}>×</button>
          </div>
          {error && <p className="catalog-feedback error" role="alert">{error}</p>}
          <div className="managed-service-grid">
            {selectedCategoryServices.map((service) => {
              const serviceMenuOpen = openServiceMenuId === service.id
              const serviceLongPress = () => setOpenServiceMenuId(service.id)

              return <article
                className={`managed-service-card ${editingServiceId === service.id ? 'editing' : ''}`}
                key={service.id}
                tabIndex={editingServiceId === service.id ? undefined : 0}
                aria-label={editingServiceId === service.id ? undefined : `عملیات خدمت ${service.name}`}
                aria-haspopup={editingServiceId === service.id ? undefined : 'menu'}
                aria-expanded={editingServiceId === service.id ? undefined : serviceMenuOpen}
                onPointerDown={editingServiceId === service.id ? undefined : startLongPress(serviceLongPress)}
                onPointerUp={clearLongPress}
                onPointerLeave={clearLongPress}
                onPointerCancel={clearLongPress}
                onContextMenu={editingServiceId === service.id ? undefined : (event) => openMenuFromContext(event, serviceLongPress)}
                onKeyDown={(event) => {
                  if (editingServiceId !== service.id && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) {
                    event.preventDefault()
                    serviceLongPress()
                  }
                }}
              >
                {editingServiceId === service.id ? (
                  <form className="managed-service-edit-form" onSubmit={handleUpdateService}>
                    <label className="settings-field"><span>دسته‌بندی</span><select value={editServiceCategoryId} onChange={(event) => setEditServiceCategoryId(event.target.value)} required>{catalog.categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>
                    <label className="settings-field"><span>نام خدمت</span><input value={editServiceName} onChange={(event) => setEditServiceName(event.target.value)} required /></label>
                    <label className="settings-field"><span>توضیحات</span><input value={editServiceDescription} onChange={(event) => setEditServiceDescription(event.target.value)} /></label>
                    <label className="settings-field"><span>قیمت (ریال)</span><GroupedMoneyInput min="1" step="1" value={editServicePrice} onValueChange={setEditServicePrice} required /></label>
                    <IconUploadField label="آیکن خدمت" value={editServiceIcon} onUpload={(file) => uploadIcon(file, setEditServiceIcon)} onRemove={() => setEditServiceIcon('')} />
                    <div className="managed-service-edit-actions">
                      <button className="primary-button" type="submit">ذخیره</button>
                      <button className="catalog-cancel-edit" type="button" onClick={cancelServiceEdit}>انصراف</button>
                    </div>
                  </form>
                ) : (
                  <>
                    <div className="managed-service-info">
                      <span className="managed-service-icon">{service.icon ? <img className="catalog-icon-image" src={service.icon} alt="" /> : <Icon name="sparkle" size={17} />}</span>
                      <div className="managed-service-copy"><strong>{service.name}</strong><small>{service.description || 'بدون توضیحات'}</small></div>
                    </div>
                    <strong className="managed-service-price">{new Intl.NumberFormat('fa-IR').format(service.price)} <small>ریال</small></strong>
                    <div className="service-menu-wrap">
                      <button className="service-menu-trigger" type="button" aria-label={`عملیات خدمت ${service.name}`} aria-haspopup="menu" aria-expanded={serviceMenuOpen} onClick={() => setOpenServiceMenuId((current) => current === service.id ? null : service.id)}>
                        <Icon className="vertical-more-icon" name="more" size={18} />
                      </button>
                      {serviceMenuOpen && <div className="category-actions-menu service-actions-menu" role="menu">
                        <button type="button" role="menuitem" onClick={() => beginServiceEdit(service)}><Icon name="settings" size={15} /> ویرایش</button>
                        <button type="button" role="menuitem" className="delete-category-action" onClick={() => { setOpenServiceMenuId(null); setPendingDeleteService(service) }}><Icon name="trash" size={15} /> حذف خدمت</button>
                      </div>}
                    </div>
                  </>
                )}
              </article>
            })}
          </div>
          {selectedCategoryServices.length === 0 && <p className="managed-empty">هنوز خدمتی در این دسته ثبت نشده است.</p>}
        </section>
      </div>}
      {pendingDeleteCategory && <div className="category-dialog-backdrop">
        <section className="category-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-category-title" aria-describedby="delete-category-description">
          <span className="delete-warning-icon"><Icon name="trash" size={21} /></span>
          <h3 id="delete-category-title">حذف دسته‌بندی؟</h3>
          <p id="delete-category-description">دستهٔ «{pendingDeleteCategory.name}» و همهٔ {new Intl.NumberFormat('fa-IR').format(catalog.services.filter((service) => service.categoryId === pendingDeleteCategory.id).length)} خدمت آن حذف می‌شوند. این کار قابل بازگشت نیست.</p>
          <div className="category-dialog-actions">
            <button type="button" className="cancel-delete-button" onClick={() => setPendingDeleteCategory(null)}>انصراف</button>
            <button type="button" className="confirm-delete-button" onClick={confirmCategoryDelete}>حذف دسته‌بندی</button>
          </div>
        </section>
      </div>}
      {pendingDeleteService && <div className="category-dialog-backdrop service-delete-backdrop">
        <section className="category-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-service-title" aria-describedby="delete-service-description">
          <span className="delete-warning-icon"><Icon name="trash" size={21} /></span>
          <h3 id="delete-service-title">حذف خدمت؟</h3>
          <p id="delete-service-description">خدمت «{pendingDeleteService.name}» از دسته‌بندی و سبد خرید حذف می‌شود. این کار قابل بازگشت نیست.</p>
          <div className="category-dialog-actions">
            <button type="button" className="cancel-delete-button" onClick={() => setPendingDeleteService(null)}>انصراف</button>
            <button type="button" className="confirm-delete-button" onClick={confirmServiceDelete}>حذف خدمت</button>
          </div>
        </section>
      </div>}
    </section>
  )
}

function SectionPage({
  section,
  role,
  walletBalance,
  events = [],
  catalog,
  onOpenService,
  onOpenContact,
  contactInfo,
}: {
  section: string
  role: Role
  walletBalance: number
  events?: AppEvent[]
  catalog?: ServiceCatalogData
  onOpenService?: (serviceId: string) => void
  onOpenContact?: () => void
  contactInfo: ContactInfo
}) {
  const isServices = section === 'خدمات'
  const isEvents = section === 'رویدادها'
  const isWallet = section === 'کیف پول'
  const isAbout = section === 'درباره ما'
  const isContact = section === 'تماس با ما'
  const isAdminWallet = isWallet && role === 'admin'
  const walletLedger = useWalletLedger()
  const displayedWalletBalance = isAdminWallet ? demoAdminWalletBalance : walletBalance + walletLedger.balanceAdjustment
  const pendingWithdrawalAmount = walletLedger.withdrawals
    .filter((request) => request.status === 'pending')
    .reduce((total, request) => total + request.amount, 0)
  const userWithdrawalHistory = role === 'user'
    ? [...walletLedger.withdrawals]
      .filter((request) => request.userId === demoUserId)
      .sort((first, second) => second.createdAt.localeCompare(first.createdAt))
    : []
  const availableWalletBalance = Math.max(0, displayedWalletBalance - pendingWithdrawalAmount)
  const pendingWithdrawalCount = walletLedger.withdrawals.filter((request) => request.status === 'pending').length
  const [walletDialog, setWalletDialog] = useState<'topup' | 'checkout' | 'withdrawal' | null>(null)
  const [walletAmount, setWalletAmount] = useState('')
  const [withdrawalAccountId, setWithdrawalAccountId] = useState('')
  const [withdrawalAccounts, setWithdrawalAccounts] = useState<WalletBankAccount[]>([])
  const [walletNotice, setWalletNotice] = useState('')
  const [walletError, setWalletError] = useState('')
  const [showWithdrawalRequests, setShowWithdrawalRequests] = useState(false)
  const [walletOperationBusy, setWalletOperationBusy] = useState(false)
  const [withdrawalDecisionError, setWithdrawalDecisionError] = useState('')
  const walletAmountValue = Number(normalizeDigits(walletAmount).replace(/\D/g, ''))
  const isTopUpAmountValid = Number.isSafeInteger(walletAmountValue) && walletAmountValue >= 600_000 && walletAmountValue <= 50_000_000
  const closeWalletDialog = () => {
    setWalletDialog(null)
    setWalletError('')
    setWalletOperationBusy(false)
  }
  const openWithdrawalDialog = () => {
    const accounts = loadWalletBankAccounts('user')
    setWithdrawalAccounts(accounts)
    setWithdrawalAccountId(accounts[0]?.id ?? '')
    setWalletAmount('')
    setWalletNotice('')
    setWalletError('')
    setWalletDialog('withdrawal')
  }
  const continueToDemoPayment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!isTopUpAmountValid) {
      setWalletError('مبلغ شارژ باید بین ۶۰۰٬۰۰۰ تا ۵۰٬۰۰۰٬۰۰۰ ریال باشد.')
      return
    }
    setWalletError('')
    setWalletDialog('checkout')
  }
  const completeDemoTopUp = () => {
    setWalletOperationBusy(true)
    try {
      updateWalletLedger((current) => ({ ...current, balanceAdjustment: current.balanceAdjustment + walletAmountValue }))
      setWalletDialog(null)
      setWalletAmount('')
      setWalletNotice('پرداخت آزمایشی با موفقیت ثبت شد و موجودی کیف پول افزایش یافت.')
    } catch (error) {
      console.error('Could not complete the demo wallet top-up.', error)
      setWalletError('ثبت افزایش موجودی انجام نشد. ذخیره‌سازی مرورگر را بررسی و دوباره تلاش کنید.')
      setWalletOperationBusy(false)
    }
  }
  const submitWithdrawalRequest = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const account = withdrawalAccounts.find((item) => item.id === withdrawalAccountId)
    if (!account) {
      setWalletError('ابتدا یک حساب بانکی معتبر ثبت کنید.')
      return
    }
    if (!Number.isSafeInteger(walletAmountValue) || walletAmountValue < 1000) {
      setWalletError('مبلغ را به‌صورت عدد صحیح و حداقل ۱٬۰۰۰ ریال وارد کنید.')
      return
    }
    if (walletAmountValue > availableWalletBalance) {
      setWalletError('مبلغ درخواست از موجودی قابل برداشت بیشتر است.')
      return
    }
    const request: WalletWithdrawalRequest = {
      id: `WD-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      userId: demoUserId,
      userName: demoUserName,
      account,
      amount: walletAmountValue,
      status: 'pending',
      createdAt: new Date().toISOString(),
    }
    setWalletOperationBusy(true)
    try {
      updateWalletLedger((current) => ({ ...current, withdrawals: [request, ...current.withdrawals] }))
      setWalletDialog(null)
      setWalletAmount('')
      setWalletNotice('درخواست برداشت برای بررسی مدیر ارسال شد.')
    } catch (error) {
      console.error('Could not save the wallet withdrawal request.', error)
      setWalletError('ارسال درخواست برداشت انجام نشد. ذخیره‌سازی مرورگر را بررسی و دوباره تلاش کنید.')
      setWalletOperationBusy(false)
    }
  }
  const decideWithdrawalRequest = (request: WalletWithdrawalRequest, decision: 'approved' | 'rejected') => {
    setWithdrawalDecisionError('')
    try {
      let insufficientBalance = false
      updateWalletLedger((current) => {
        const currentRequest = current.withdrawals.find((item) => item.id === request.id)
        if (!currentRequest || currentRequest.status !== 'pending') return current
        if (decision === 'approved' && walletBalance + current.balanceAdjustment < currentRequest.amount) {
          insufficientBalance = true
          return current
        }
        return {
          balanceAdjustment: current.balanceAdjustment - (decision === 'approved' ? currentRequest.amount : 0),
          withdrawals: current.withdrawals.map((item) => item.id === request.id ? { ...item, status: decision } : item),
        }
      })
      if (insufficientBalance) setWithdrawalDecisionError('موجودی کاربر برای تأیید این درخواست کافی نیست.')
    } catch (error) {
      console.error('Could not update the wallet withdrawal request.', error)
      setWithdrawalDecisionError('به‌روزرسانی درخواست انجام نشد. لطفاً دوباره تلاش کنید.')
    }
  }
  const title = isServices
    ? 'خدماتی برای یک تجربه بهتر'
    : isEvents
      ? 'رویدادهای پیشِ رو'
      : isWallet
        ? 'کیف پول و تراکنش‌ها'
        : isAbout
          ? 'دربارهٔ کافی‌نت ایکس'
          : isContact
            ? 'با ما در تماس باش'
            : 'به خانه خوش آمدی'
  const description = isServices
    ? 'هر چیزی که برای رشد و ساختن نیاز داری، همین‌جاست.'
    : isEvents
      ? 'ببین چی بازه و چقدر وقت داری!'
      : isWallet
        ? isAdminWallet
          ? 'موجودی حساب پلتفرم و گردش مالی را یک‌جا بررسی کنید.'
          : 'موجودی و گردش حساب خودت را یک‌جا مدیریت کن.'
        : isAbout
          ? 'اینجا دربارهٔ فضای کافی‌نت ایکس و کاری که انجام می‌دهیم بیشتر بدان.'
          : isContact
            ? 'برای پرسش یا پیگیری سفارش، از گفت‌وگوی پشتیبانی همین‌جا استفاده کن.'
            : 'فضای شخصی تو برای تجربهٔ خدمات بهتر.'
  return (
    <>
      <div className="welcome-row section-welcome">
        <div><div className="eyebrow"><span className="eyebrow-dot" /> {section}</div><h1>{title}</h1><p>{description}</p></div>
        {!isAbout && !isContact && !isEvents && !isWallet && <button className="primary-button"><Icon name="sparkle" size={17} />شروع کن</button>}
      </div>
      {isWallet ? (
        <div className="wallet-view">
          <section className="wallet-highlight" aria-labelledby="wallet-balance-heading">
            <div className="wallet-card-top">
              <div className="wallet-card-brand">
                <span className="wallet-art"><Icon name="wallet" size={20} /></span>
                <div><span>{isAdminWallet ? 'حساب مدیریت' : 'حساب کاربری'}</span><strong>کیف پول</strong></div>
              </div>
              <span className="wallet-card-status"><i /> فعال</span>
            </div>
            <div className="wallet-balance-copy">
              <span id="wallet-balance-heading">{isAdminWallet ? 'موجودی حساب پلتفرم' : 'موجودی قابل استفاده'}</span>
              <strong>{new Intl.NumberFormat('fa-IR').format(displayedWalletBalance)} <small>ریال</small></strong>
            </div>
            <div className="wallet-card-footer">
              <span><Icon name="check" size={14} /> {isAdminWallet ? 'موجودی حساب پلتفرم' : 'قابل استفاده برای سفارش‌های شما'}</span>
              <span>کافی‌نت ایکس</span>
            </div>
          </section>
          <aside className="panel wallet-actions-card" aria-label="عملیات کیف پول">
            <div className="wallet-actions-heading">
              <span className="wallet-actions-icon"><Icon name="plus" size={18} /></span>
              <div><h2>مدیریت موجودی</h2><p>{isAdminWallet ? 'موجودی و تراکنش‌های حساب پلتفرم را مدیریت کنید.' : 'اعتبار کیف پولت را برای سفارش‌ها مدیریت کن.'}</p></div>
            </div>
            {role === 'user' && <div className="wallet-action-buttons">
              <button className="primary-button wallet-topup-button" type="button" onClick={() => {
                setWalletNotice('')
                setWalletError('')
                setWalletAmount('')
                setWalletDialog('topup')
              }}><Icon name="plus" size={16} /> افزایش موجودی</button>
              <button className="wallet-history-link" type="button" onClick={openWithdrawalDialog}><Icon name="minus" size={16} /> برداشت موجودی</button>
            </div>}
            {walletNotice && <p className="wallet-operation-notice" role="status">{walletNotice}</p>}
            {role === 'user' && pendingWithdrawalAmount > 0 && <p className="wallet-reserved-note">مبلغ {new Intl.NumberFormat('fa-IR').format(pendingWithdrawalAmount)} ریال تا بررسی درخواست برداشت، قابل درخواست مجدد نیست.</p>}
            <WalletAccountsManager key={role} role={role} />
          </aside>
          <section className="panel wallet-transaction" id="wallet-transactions" aria-labelledby="wallet-transactions-heading">
            <div className="wallet-transaction-header">
              <div><h2 id="wallet-transactions-heading">گردش کیف پول</h2><p>{isAdminWallet ? 'تراکنش‌های ثبت‌شده و وضعیت سفارش‌های پلتفرم' : 'پرداخت‌های ثبت‌شده و وضعیت سفارش‌ها'}</p></div>
              <div className="wallet-transaction-header-actions">
                {isAdminWallet && <button type="button" className="wallet-withdrawal-requests-button" onClick={() => {
                  setShowWithdrawalRequests((current) => !current)
                  setWithdrawalDecisionError('')
                }}>درخواست‌های برداشت{pendingWithdrawalCount > 0 && <span className="wallet-request-alert" aria-label={`${pendingWithdrawalCount} درخواست در انتظار`}>!</span>}</button>}
                <span className="wallet-transaction-count"><Icon name="receipt" size={15} /> {new Intl.NumberFormat('fa-IR').format(orders.length + userWithdrawalHistory.length)} تراکنش</span>
              </div>
            </div>
            {isAdminWallet && showWithdrawalRequests && <div className="wallet-withdrawal-requests">
              {withdrawalDecisionError && <p className="wallet-operation-error" role="alert">{withdrawalDecisionError}</p>}
              {walletLedger.withdrawals.length === 0 ? <p className="wallet-withdrawal-empty">درخواستی برای برداشت ثبت نشده است.</p> : [...walletLedger.withdrawals].sort((first, second) => Number(second.status === 'pending') - Number(first.status === 'pending') || second.createdAt.localeCompare(first.createdAt)).map((request) => (
                <article className="wallet-withdrawal-request" key={request.id}>
                  <div className="wallet-withdrawal-request-details">
                    <strong>{request.userName}</strong>
                    <span className="wallet-withdrawal-card-number" dir="ltr" aria-label={`شماره کارت کامل ${formatWalletCardNumber(request.account.cardNumber)}`}>{formatWalletCardNumber(request.account.cardNumber)}</span>
                    <span>{new Intl.NumberFormat('fa-IR').format(request.amount)} <small>ریال</small></span>
                    <time dateTime={request.createdAt}>{formatPersianDateTime(request.createdAt)}</time>
                    <span className={`wallet-withdrawal-status ${request.status}`}>{request.status === 'pending' ? 'در انتظار بررسی' : request.status === 'approved' ? 'تأیید شده' : 'رد شده توسط مدیر'}</span>
                  </div>
                  {request.status === 'pending' && <div className="wallet-withdrawal-actions">
                    <button type="button" className="wallet-withdrawal-approve" onClick={() => decideWithdrawalRequest(request, 'approved')}>تأیید و کسر از کیف پول</button>
                    <button type="button" className="wallet-withdrawal-reject" onClick={() => decideWithdrawalRequest(request, 'rejected')}>رد درخواست</button>
                  </div>}
                </article>
              ))}
            </div>}
            <div className="wallet-transaction-columns" aria-hidden="true">
              <span>شرح تراکنش</span><span>تاریخ</span><span>وضعیت</span><span>مبلغ</span>
            </div>
            <div className="wallet-transaction-list">
              {orders.map((order) => (
                <article className="wallet-transaction-row" key={order.id}>
                  <div className="wallet-transaction-service">
                    <span className={`wallet-transaction-icon ${order.tone}`}><Icon name="receipt" size={17} /></span>
                    <div><strong>{order.service}</strong><small>شماره سفارش {order.id}</small></div>
                  </div>
                  <time className="wallet-transaction-date">{formatPersianDateTime(order.createdAt)}</time>
                  <span className={`wallet-transaction-status ${order.status === 'تکمیل شده' ? 'complete' : 'in-progress'}`}><i />{order.status}</span>
                  <div className="wallet-transaction-amount" dir="ltr"><strong>− {order.amount}</strong><small>ریال</small></div>
                </article>
              ))}
              {userWithdrawalHistory.map((request) => (
                <article className="wallet-transaction-row wallet-withdrawal-history-row" key={request.id}>
                  <div className="wallet-transaction-service">
                    <span className="wallet-transaction-icon purple"><Icon name="minus" size={17} /></span>
                    <div><strong>درخواست برداشت</strong><small>{request.account.bankName} · {formatWalletCardNumber(request.account.cardNumber)}</small></div>
                  </div>
                  <time className="wallet-transaction-date" dateTime={request.createdAt}>{formatPersianDateTime(request.createdAt)}</time>
                  <span className={`wallet-transaction-status ${request.status === 'approved' ? 'complete' : request.status === 'rejected' ? 'rejected' : 'in-progress'}`}><i />{request.status === 'pending' ? 'در انتظار بررسی' : request.status === 'approved' ? 'تأیید شده' : 'رد شده توسط مدیر'}</span>
                  <div className="wallet-transaction-amount" dir="ltr"><strong>{request.status === 'approved' ? '− ' : ''}{new Intl.NumberFormat('fa-IR').format(request.amount)}</strong><small>ریال</small></div>
                </article>
              ))}
            </div>
          </section>
          {walletDialog && <div className="wallet-account-dialog-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget && !walletOperationBusy) closeWalletDialog()
          }}>
            <section className="wallet-account-dialog wallet-operation-dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-operation-title">
              <header className="wallet-account-dialog-header">
                <div>
                  <span className="wallet-account-dialog-kicker">کیف پول کاربری</span>
                  <h2 id="wallet-operation-title">{walletDialog === 'topup' ? 'افزایش موجودی' : walletDialog === 'checkout' ? 'پرداخت آزمایشی' : 'درخواست برداشت موجودی'}</h2>
                  <p>{walletDialog === 'withdrawal' ? 'حساب مقصد و مبلغ را مشخص کنید؛ پس از بررسی مدیر، مبلغ از کیف پول کسر می‌شود.' : 'این گردش در نسخهٔ فعلی نمایشی است و به درگاه بانکی واقعی متصل نیست.'}</p>
                </div>
                <button type="button" className="wallet-account-dialog-close" aria-label="بستن" onClick={closeWalletDialog} disabled={walletOperationBusy}><Icon name="close" size={18} /></button>
              </header>
              {walletDialog === 'checkout' ? (
                <div className="wallet-demo-checkout">
                  <div><span>مبلغ پرداخت</span><strong>{new Intl.NumberFormat('fa-IR').format(walletAmountValue)} <small>ریال</small></strong></div>
                  <p>برای اتصال به درگاه واقعی و تأیید تراکنش، پیاده‌سازی امن سمت سرور و اطلاعات پذیرنده لازم است. دکمهٔ زیر فقط پرداخت آزمایشی را شبیه‌سازی می‌کند.</p>
                  {walletError && <p className="wallet-operation-error" role="alert">{walletError}</p>}
                  <div className="wallet-operation-actions">
                    <button type="button" className="wallet-withdrawal-reject" onClick={() => setWalletDialog('topup')} disabled={walletOperationBusy}>بازگشت</button>
                    <button type="button" className="primary-button" onClick={completeDemoTopUp} disabled={walletOperationBusy}>پرداخت آزمایشی</button>
                  </div>
                </div>
              ) : (
                <form className="wallet-operation-form" onSubmit={walletDialog === 'topup' ? continueToDemoPayment : submitWithdrawalRequest}>
                  {walletDialog === 'withdrawal' && (withdrawalAccounts.length > 0 ? (
                    <label className="wallet-operation-field"><span>حساب مقصد</span>
                      <select value={withdrawalAccountId} onChange={(event) => setWithdrawalAccountId(event.target.value)} required>
                        {withdrawalAccounts.map((account) => <option key={account.id} value={account.id}>{account.bankName} · {formatWalletCardNumber(account.cardNumber)} · {account.accountName}</option>)}
                      </select>
                    </label>
                  ) : <p className="wallet-operation-error" role="alert">برای ثبت درخواست، ابتدا حساب بانکی خود را در بخش «حساب‌ها» اضافه کنید.</p>)}
                  <label className="wallet-operation-field"><span>مبلغ (ریال)</span>
                    <GroupedMoneyInput value={walletAmount} onValueChange={setWalletAmount} placeholder="مثلاً ۵۰۰٬۰۰۰" required />
                  </label>
                  {walletDialog === 'topup' && <p className="wallet-topup-limits">حداقل مبلغ برای شارژ ۶۰۰٬۰۰۰ ریال و حداکثر ۵۰٬۰۰۰٬۰۰۰ ریال می‌باشد.</p>}
                  {walletDialog === 'withdrawal' && <>
                    <p className="wallet-operation-balance">موجودی قابل درخواست: {new Intl.NumberFormat('fa-IR').format(availableWalletBalance)} ریال</p>
                    <p className="wallet-withdrawal-processing-note">توجه: بررسی و واریز مبلغ برداشت ممکن است بین ۲۴ تا ۷۲ ساعت زمان ببرد.</p>
                  </>}
                  {walletError && <p className="wallet-operation-error" role="alert">{walletError}</p>}
                  <div className="wallet-operation-actions">
                    <button type="button" className="wallet-withdrawal-reject" onClick={closeWalletDialog} disabled={walletOperationBusy}>انصراف</button>
                    <button type="submit" className="primary-button" disabled={walletOperationBusy || (walletDialog === 'topup' ? !isTopUpAmountValid : withdrawalAccounts.length === 0)}>{walletDialog === 'topup' ? 'پرداخت' : 'ارسال درخواست به مدیر'}</button>
                  </div>
                </form>
              )}
            </section>
          </div>}
        </div>
      ) : isEvents ? (
        <div className="event-grid" id="events-list">
          {events.length === 0 ? (
            <section className="panel event-empty">
              <span className="event-empty-icon"><Icon name="calendar" size={24} /></span>
              <h2>هنوز رویدادی ثبت نشده است</h2>
              <p>رویدادهای تازه پس از ثبت در پنل مدیریت، اینجا نمایش داده می‌شوند.</p>
            </section>
          ) : [...events].sort((first, second) => first.startDate.localeCompare(second.startDate)).map((event) => {
            const service = catalog?.services.find((item) => item.id === event.serviceId)
            const category = catalog?.categories.find((item) => item.id === event.categoryId)
              ?? catalog?.categories.find((item) => item.id === service?.categoryId)
            return (
              <AppEventCard
                key={event.id}
                event={event}
                category={category}
                service={service}
                onOpenService={onOpenService}
              />
            )
          })}
        </div>
      ) : isAbout ? (
        <AboutUsPage />
      ) : isContact ? (
        <ContactUsPage contactInfo={contactInfo} onOpenContact={onOpenContact} />
      ) : (
        <div className="feature-grid">{(isServices ? [
          ['طراحی و برندینگ', 'از ایده تا هویت بصری ماندگار', 'sparkle', 'violet'],
          ['توسعه وب‌سایت', 'تجربه‌ای حرفه‌ای برای کسب‌وکار تو', 'grid', 'blue'],
          ['مشاوره و پشتیبانی', 'همراهی در تمام قدم‌های مسیر', 'support', 'mint'],
        ] as [string, string, IconName, string][] : [
          ['سفارش‌های من', 'پیگیری وضعیت و جزئیات سفارش‌ها', 'receipt', 'violet'],
          ['گفتگو با پشتیبانی', 'پاسخ‌گویی سریع، همیشه کنار تو', 'chat', 'blue'],
          [`پنل ${roleLabels[role]}`, 'مدیریت حساب و تنظیمات', 'user', 'mint'],
        ] as [string, string, IconName, string][]).map(([name, text, icon, tone]) => <article className="feature-card" key={name}><span className={`feature-icon ${tone}`}><Icon name={icon} size={22} /></span><h2>{name}</h2><p>{text}</p><button>مشاهده جزئیات <Icon name="arrow" size={15} /></button></article>)}</div>
      )}
    </>
  )
}

function WalletAccountsManager({ role, storageKey }: { role: Role; storageKey?: string }) {
  const accountStorageKey = storageKey ?? getWalletBankAccountsStorageKey(role)
  const [accounts, setAccounts] = useState(() => loadWalletBankAccounts(role, accountStorageKey))
  const [dialog, setDialog] = useState<'list' | 'form' | null>(null)
  const [formReturnTo, setFormReturnTo] = useState<'list' | 'closed'>('closed')
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null)
  const [openMenuId, setOpenMenuId] = useState<string | null>(null)
  const [bankName, setBankName] = useState('')
  const [cardParts, setCardParts] = useState(['', '', '', ''])
  const [accountName, setAccountName] = useState('')
  const [formError, setFormError] = useState('')
  const [listNotice, setListNotice] = useState('')
  const cardPartRefs = useRef<Array<HTMLInputElement | null>>([])
  const selectedBank = iranianBanks.find((bank) => bank.name === bankName)

  useEffect(() => {
    if (!dialog) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      setOpenMenuId(null)
      setDialog((current) => current === 'form' && formReturnTo === 'list' ? 'list' : null)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [dialog, formReturnTo])

  useEffect(() => {
    if (!openMenuId) return

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.wallet-account-card-menu-wrap')) return
      setOpenMenuId(null)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  }, [openMenuId])

  const persistAccounts = (nextAccounts: WalletBankAccount[]) => {
    try {
      localStorage.setItem(accountStorageKey, JSON.stringify(nextAccounts))
    } catch (error) {
      console.error('Could not save wallet bank accounts.', error)
      return false
    }

    setAccounts(nextAccounts)
    return true
  }

  const resetForm = () => {
    setEditingAccountId(null)
    setBankName('')
    setCardParts(['', '', '', ''])
    setAccountName('')
    setFormError('')
  }

  const openAccountList = () => {
    setListNotice('')
    setOpenMenuId(null)
    setDialog('list')
  }

  const openAddAccountForm = (returnTo: 'list' | 'closed') => {
    resetForm()
    setFormReturnTo(returnTo)
    setDialog('form')
  }

  const openEditAccountForm = (account: WalletBankAccount) => {
    setEditingAccountId(account.id)
    setBankName(account.bankName)
    setCardParts([0, 1, 2, 3].map((index) => account.cardNumber.slice(index * 4, (index + 1) * 4)))
    setAccountName(account.accountName)
    setFormError('')
    setFormReturnTo('list')
    setListNotice('')
    setOpenMenuId(null)
    setDialog('form')
  }

  const cancelAccountForm = () => {
    setDialog(formReturnTo === 'list' ? 'list' : null)
    resetForm()
  }

  const handleCardPartChange = (index: number, value: string) => {
    const digits = normalizeDigits(value).replace(/\D/g, '').slice(0, 4)
    setCardParts((current) => current.map((part, partIndex) => partIndex === index ? digits : part))
    setFormError('')
    if (digits.length === 4 && index < 3) cardPartRefs.current[index + 1]?.focus()
  }

  const handleCardPartKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>, index: number) => {
    if (event.key === 'Backspace' && !event.currentTarget.value && index > 0) {
      const previousPart = cardPartRefs.current[index - 1]
      previousPart?.focus()
      previousPart?.setSelectionRange(previousPart.value.length, previousPart.value.length)
    }
  }

  const handleCardPaste = (event: ReactClipboardEvent<HTMLInputElement>) => {
    const digits = normalizeDigits(event.clipboardData.getData('text')).replace(/\D/g, '').slice(0, 16)
    if (!digits) return

    event.preventDefault()
    const nextParts = [0, 1, 2, 3].map((index) => digits.slice(index * 4, (index + 1) * 4))
    setCardParts(nextParts)
    setFormError('')
    cardPartRefs.current[Math.min(Math.floor(digits.length / 4), 3)]?.focus()
  }

  const saveAccount = () => {
    const cardNumber = cardParts.join('')
    const normalizedName = accountName.trim()
    const bank = iranianBanks.find((item) => item.name === bankName)

    if (!bank) {
      setFormError('ابتدا بانک را انتخاب کنید.')
      return
    }
    if (!/^\d{16}$/.test(cardNumber)) {
      setFormError('شماره کارت باید دقیقاً ۱۶ رقم باشد.')
      return
    }
    if (bank.prefixes.length > 0 && !bank.prefixes.some((prefix) => cardNumber.startsWith(prefix))) {
      setFormError('شماره کارت با بانک انتخاب‌شده مطابقت ندارد. لطفاً بانک صحیح را انتخاب کنید.')
      return
    }
    if (!normalizedName) {
      setFormError('نام و نام خانوادگی صاحب کارت را وارد کنید.')
      return
    }
    if (accounts.some((account) => account.cardNumber === cardNumber && account.id !== editingAccountId)) {
      setFormError('این شماره کارت قبلاً ثبت شده است.')
      return
    }

    const nextAccounts = editingAccountId
      ? accounts.map((account) => account.id === editingAccountId
        ? { ...account, bankName, cardNumber, accountName: normalizedName }
        : account)
      : [{
          id: `wallet-account-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
          bankName,
          cardNumber,
          accountName: normalizedName,
        }, ...accounts]

    if (!persistAccounts(nextAccounts)) {
      setFormError('ذخیرهٔ حساب انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.')
      return
    }

    setListNotice(editingAccountId ? 'اطلاعات کارت بانکی ویرایش شد.' : 'کارت بانکی با موفقیت اضافه شد.')
    resetForm()
    setDialog('list')
  }

  const deleteAccount = (account: WalletBankAccount) => {
    setOpenMenuId(null)
    if (!window.confirm(`آیا از حذف کارت «${account.bankName}» با شمارهٔ ${formatWalletCardNumber(account.cardNumber)} مطمئن هستید؟`)) return

    const nextAccounts = accounts.filter((item) => item.id !== account.id)
    if (!persistAccounts(nextAccounts)) {
      setListNotice('حذف حساب انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.')
      return
    }
    setListNotice('کارت بانکی حذف شد.')
  }

  return (
    <>
      <div className="wallet-account-actions">
        <button className="wallet-account-button" type="button" onClick={openAccountList}><Icon name="receipt" size={16} /> حساب‌ها</button>
        <button className="wallet-account-button wallet-account-button-primary" type="button" onClick={() => openAddAccountForm('closed')}><Icon name="plus" size={16} /> افزودن حساب</button>
      </div>
      {dialog && (
        <div className="wallet-account-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setDialog(null)
        }}>
          {dialog === 'list' ? (
            <section className="wallet-account-dialog wallet-account-list-dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-account-list-title" onMouseDown={(event) => event.stopPropagation()}>
              <header className="wallet-account-dialog-header">
                <div>
                  <h2 id="wallet-account-list-title">حساب‌های بانکی من</h2>
                  <p>کارت‌های بانکی را برای حساب {role === 'admin' ? 'مدیریت' : 'کاربری'} خود مدیریت کنید.</p>
                </div>
                <button type="button" className="wallet-account-dialog-close" aria-label="بستن" onClick={() => setDialog(null)}><Icon name="close" size={18} /></button>
              </header>
              {listNotice && <p className="wallet-account-list-notice" role="status">{listNotice}</p>}
              {accounts.length === 0 ? (
                <div className="wallet-account-empty">
                  <span><Icon name="wallet" size={22} /></span>
                  <strong>هنوز حساب بانکی ثبت نکرده‌اید</strong>
                  <p>برای مدیریت کارت‌های بانکی، اولین حساب خود را اضافه کنید.</p>
                  <button type="button" className="primary-button" onClick={() => openAddAccountForm('list')}><Icon name="plus" size={16} /> افزودن حساب</button>
                </div>
              ) : (
                <>
                  <div className="wallet-account-list">
                    {accounts.map((account) => {
                      const bank = iranianBanks.find((item) => item.name === account.bankName)
                      return (
                        <article className="wallet-bank-account-card" key={account.id}>
                          {bank && (
                            <div className="wallet-bank-account-watermark" aria-hidden="true">
                              <img src={`${iranianBankLogoBase}${bank.logo}`} alt="" onError={(event) => { event.currentTarget.hidden = true }} />
                            </div>
                          )}
                          <div className="wallet-bank-account-card-top">
                            <div className="wallet-bank-account-brand">
                              <span className="wallet-bank-account-logo">
                                {bank && <img src={`${iranianBankLogoBase}${bank.logo}`} alt="" onError={(event) => { event.currentTarget.hidden = true }} />}
                                <span aria-hidden="true">🏦</span>
                              </span>
                              <strong>{account.bankName}</strong>
                            </div>
                            <div className="wallet-account-card-menu-wrap">
                              <button type="button" className="wallet-account-card-menu-trigger" aria-label={`عملیات کارت ${account.bankName}`} aria-haspopup="menu" aria-expanded={openMenuId === account.id} onClick={() => setOpenMenuId((openId) => openId === account.id ? null : account.id)}><Icon name="more" size={18} /></button>
                              {openMenuId === account.id && (
                                <div className="wallet-account-card-menu" role="menu">
                                  <button type="button" role="menuitem" onClick={() => openEditAccountForm(account)}><Icon name="settings" size={15} /> ویرایش کارت</button>
                                  <button type="button" role="menuitem" className="delete" onClick={() => deleteAccount(account)}><Icon name="trash" size={15} /> حذف کارت</button>
                                </div>
                              )}
                            </div>
                          </div>
                          <span className="wallet-bank-account-label">شماره کارت</span>
                          <strong className="wallet-bank-account-number" dir="ltr">{formatWalletCardNumber(account.cardNumber)}</strong>
                          <div className="wallet-bank-account-fields">
                            <div><small>نام و نام خانوادگی</small><strong>{account.accountName}</strong></div>
                            <div><small>بانک</small><strong>{account.bankName}</strong></div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                  <button type="button" className="wallet-account-add-another" onClick={() => openAddAccountForm('list')}><Icon name="plus" size={16} /> افزودن حساب جدید</button>
                </>
              )}
              <p className="wallet-account-storage-note">حساب‌ها در این نمونه به‌صورت محلی در همین مرورگر ذخیره می‌شوند.</p>
            </section>
          ) : (
            <section className="wallet-account-dialog wallet-account-form-dialog" role="dialog" aria-modal="true" aria-labelledby="wallet-account-form-title" onMouseDown={(event) => event.stopPropagation()}>
              <header className="wallet-account-dialog-header">
                <div>
                  <h2 id="wallet-account-form-title">{editingAccountId ? 'ویرایش کارت بانکی' : 'افزودن کارت بانکی'}</h2>
                  <p>بانک را انتخاب کنید و مشخصات کارت بانکی را وارد کنید.</p>
                </div>
                <button type="button" className="wallet-account-dialog-close" aria-label="بستن" onClick={cancelAccountForm}><Icon name="close" size={18} /></button>
              </header>
              <div className="wallet-bank-preview">
                <span className="wallet-bank-preview-logo">
                  {selectedBank && <img src={`${iranianBankLogoBase}${selectedBank.logo}`} alt="" onError={(event) => { event.currentTarget.hidden = true }} />}
                  <span aria-hidden="true">🏦</span>
                </span>
                <div>
                  <strong>{selectedBank?.name ?? 'انتخاب بانک'}</strong>
                  <small>{selectedBank ? 'لوگوی بانک انتخاب‌شده' : 'پس از انتخاب بانک، لوگوی آن نمایش داده می‌شود'}</small>
                </div>
              </div>
              <form className="wallet-bank-account-form" onSubmit={(event) => { event.preventDefault(); saveAccount() }}>
                <label htmlFor="wallet-bank-select">بانک</label>
                <select id="wallet-bank-select" value={bankName} onChange={(event) => { setBankName(event.currentTarget.value); setFormError('') }}>
                  <option value="">انتخاب بانک</option>
                  {iranianBanks.map((bank) => <option value={bank.name} key={bank.name}>{bank.name}</option>)}
                </select>
                <label id="wallet-card-number-label">شماره کارت</label>
                <div className="wallet-card-number-inputs" dir="ltr" role="group" aria-labelledby="wallet-card-number-label">
                  {cardParts.map((part, index) => (
                    <Fragment key={index}>
                      {index > 0 && <span className="wallet-card-part-separator" aria-hidden="true">-</span>}
                      <input
                        ref={(element) => { cardPartRefs.current[index] = element }}
                        className="wallet-card-part"
                        inputMode="numeric"
                        autoComplete={index === 0 ? 'cc-number' : 'off'}
                        maxLength={4}
                        value={part}
                        placeholder="----"
                        aria-label={`چهار رقم ${index + 1} شماره کارت`}
                        onChange={(event) => handleCardPartChange(index, event.currentTarget.value)}
                        onKeyDown={(event) => handleCardPartKeyDown(event, index)}
                        onPaste={handleCardPaste}
                      />
                    </Fragment>
                  ))}
                </div>
                <label htmlFor="wallet-account-owner">نام و نام خانوادگی صاحب کارت</label>
                <input id="wallet-account-owner" type="text" maxLength={100} value={accountName} placeholder="نام و نام خانوادگی صاحب کارت" onChange={(event) => { setAccountName(event.currentTarget.value); setFormError('') }} />
                {formError && <p className="wallet-account-form-error" role="alert">{formError}</p>}
                <div className="wallet-account-form-actions">
                  <button type="submit" className="primary-button"><Icon name="check" size={16} /> {editingAccountId ? 'ذخیره تغییرات' : 'ذخیره کارت'}</button>
                  <button type="button" className="wallet-account-cancel-button" onClick={cancelAccountForm}>انصراف</button>
                </div>
              </form>
            </section>
          )}
        </div>
      )}
    </>
  )
}

function ContactUsPage({ contactInfo, onOpenContact }: { contactInfo: ContactInfo; onOpenContact?: () => void }) {
  const topics: { title: string; description: string; icon: IconName; tone: string }[] = [
    { title: 'پیگیری سفارش', description: 'وضعیت یا جزئیات سفارش ثبت‌شده', icon: 'receipt', tone: 'violet' },
    { title: 'راهنمایی خدمات', description: 'انتخاب خدمت متناسب با نیازت', icon: 'grid', tone: 'blue' },
    { title: 'حساب کاربری', description: 'پرسش دربارهٔ حساب و دسترسی‌ها', icon: 'user', tone: 'mint' },
  ]

  return (
    <div className="contact-page">
      <div className="contact-content-grid">
        <section className="panel contact-support-card" aria-labelledby="contact-support-title">
          <div className="contact-support-topline">
            <span className="contact-support-icon"><Icon name="support" size={21} /></span>
            <span className="contact-support-label">راه ارتباط با ما</span>
          </div>
          <div className="contact-support-copy">
            <span className="eyebrow">پشتیبانی کافی‌نت ایکس</span>
            <h2 id="contact-support-title">گفت‌وگو را شروع کنیم؟</h2>
            <p>درخواستت را در گفت‌وگوی پشتیبانی مطرح کن تا همکاران بتوانند راهنمایی‌ات کنند.</p>
            <button className="primary-button" type="button" onClick={onOpenContact}>
              <Icon name="chat" size={17} />
              گفتگو با پشتیبانی
              <Icon name="arrow" size={15} />
            </button>
          </div>
          <div className="contact-support-decoration" aria-hidden="true">
            <span className="contact-orbit contact-orbit-one" />
            <span className="contact-orbit contact-orbit-two" />
            <span className="contact-decoration-icon"><Icon name="chat" size={32} /></span>
          </div>
        </section>

        <section className="panel contact-topics" aria-labelledby="contact-topics-title">
          <div className="contact-topics-heading">
            <span className="eyebrow">کنارت هستیم</span>
            <h2 id="contact-topics-title">برای چه موضوعی راهنمایی می‌خواهی؟</h2>
            <p>موضوع درخواستت را مشخص کن تا گفت‌وگو را راحت‌تر پیش ببری.</p>
          </div>
          <div className="contact-topic-list">
            {topics.map((topic) => (
              <article className="contact-topic" key={topic.title}>
                <span className={`feature-icon ${topic.tone}`}><Icon name={topic.icon} size={19} /></span>
                <div>
                  <h3>{topic.title}</h3>
                  <p>{topic.description}</p>
                </div>
              </article>
            ))}
          </div>
          <p className="contact-order-note"><Icon name="check" size={15} /> اگر دربارهٔ سفارشی پیام می‌دهی، شمارهٔ سفارش را هم بنویس.</p>
        </section>
      </div>
      <section className="contact-office-grid" aria-label="اطلاعات دفتر">
        <article className="panel contact-office-card">
          <span className="contact-office-icon"><Icon name="mapPin" size={20} /></span>
          <div>
            <h2>آدرس دفتر</h2>
            <p>{contactInfo.address}</p>
          </div>
        </article>
        <article className="panel contact-office-card">
          <span className="contact-office-icon"><Icon name="phone" size={19} /></span>
          <div>
            <h2>شماره دفتر</h2>
            <a href={`tel:${normalizeDigits(contactInfo.phone).replace(/[^\d+]/g, '')}`} dir="ltr">{contactInfo.phone}</a>
          </div>
        </article>
        <article className="panel contact-office-card">
          <span className="contact-office-icon"><Icon name="globe" size={19} /></span>
          <div>
            <h2>موقعیت دفتر</h2>
            {contactInfo.mapUrl.trim() ? (
              <a href={contactInfo.mapUrl} target="_blank" rel="noopener noreferrer">مشاهده روی نقشه</a>
            ) : (
              <p className="contact-map-placeholder">نقشهٔ موقعیت مکانی به‌زودی اضافه می‌شود.</p>
            )}
          </div>
        </article>
      </section>
    </div>
  )
}

function AboutUsPage() {
  const values: { title: string; description: string; icon: IconName }[] = [
    { title: 'یکپارچه', description: 'همه مراحل در خود سایت', icon: 'grid' },
    { title: 'گفت‌وگوی اختصاصی', description: 'ارتباط مستقیم با اپراتور', icon: 'support' },
    { title: 'قابل‌پیگیری', description: 'از ثبت تا نتیجهٔ نهایی', icon: 'clock' },
    { title: 'بدون پیام‌رسان واسطه', description: 'بی‌نیاز از تماس و پیام‌رسان دیگر', icon: 'lock' },
  ]

  return (
    <div className="about-page">
      <section className="panel about-intro" aria-labelledby="about-intro-title">
        <div className="about-intro-copy">
          <span className="about-intro-eyebrow"><Icon name="sparkle" size={15} /> آشنایی با کافی‌نت ایکس</span>
          <h2 id="about-intro-title">خدمات کافی‌نت، <span>ساده‌تر و در دسترس‌تر</span></h2>
          <p>کافی‌نت ایکس با هدف ساده‌تر کردن دسترسی به خدمات اینترنتی، اداری و چاپ و تکثیر شکل گرفته است. خدمات متنوع را در یک بستر آنلاین گرد آورده‌ایم تا در زمان و هزینهٔ شما صرفه‌جویی کنیم و تجربه‌ای آسان، سریع و مطمئن فراهم شود.</p>
          <p>از ثبت‌نام‌های اینترنتی و خدمات سامانهٔ سخا تا امور مالیاتی، خدمات خودرو و دیگر کارهای آنلاین و اداری را می‌توانید همین‌جا سفارش دهید و پیگیری کنید.</p>
          <p className="about-intro-tagline">کافی‌نت ایکس؛ خدمات متنوع، سفارش آسان و پشتیبانی اختصاصی، همراه شما در سراسر ایران.</p>
          <div className="about-intro-points">
            <span><Icon name="check" size={15} /> ارتباط با اپراتور در گفت‌وگوی اختصاصی</span>
            <span><Icon name="check" size={15} /> انجام مراحل داخل سایت</span>
            <span><Icon name="check" size={15} /> ارسال پستی به سراسر ایران</span>
          </div>
        </div>
        <div className="about-brand-art" aria-hidden="true">
          <span className="about-brand-orb" />
          <img className="brand-wordmark" src="/kafinet-x-wordmark.webp" alt="" />
          <div><small>همراه کارهای روزمرهٔ دیجیتال شما</small></div>
        </div>
      </section>

      <div className="about-values" aria-label="ویژگی‌های کافی‌نت ایکس">
        {values.map((value) => (
          <article className="panel about-value-card" key={value.title}>
            <span className="about-value-icon"><Icon name={value.icon} size={19} /></span>
            <div>
              <strong>{value.title}</strong>
              <small>{value.description}</small>
            </div>
          </article>
        ))}
      </div>

      <section className="panel about-mission" aria-labelledby="about-mission-title">
        <span className="about-mission-icon"><Icon name="sparkle" size={20} /></span>
        <div>
          <span className="eyebrow">چشم‌انداز ما</span>
          <h2 id="about-mission-title">ماموریت ما</h2>
          <p>فراهم‌کردن تجربه‌ای یکپارچه و شفاف؛ از ثبت درخواست تا انجام خدمت، با همراهی اپراتور در گفت‌وگوی اختصاصی داخل سایت.</p>
        </div>
      </section>
    </div>
  )
}

const homeHeroSlides: { icon: IconName; title: string; description: string }[] = [
  { icon: 'grid', title: 'انتخاب خدمت', description: 'خدمت مناسب خود را پیدا کنید.' },
  { icon: 'wallet', title: 'پرداخت هزینه', description: 'پرداخت را با آرامش انجام دهید.' },
  { icon: 'support', title: 'اتصال به اپراتور', description: 'برای انجام خدمت همراه شماست.' },
  { icon: 'check', title: 'پیگیری تا نتیجه', description: 'وضعیت سفارش را دنبال کنید.' },
]

function HomeLandingPage({
  catalog,
  onNavigate,
}: {
  catalog: ServiceCatalogData
  onNavigate: (section: string) => void
}) {
  const [activeHeroSlide, setActiveHeroSlide] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const intervalId = window.setInterval(() => {
      setActiveHeroSlide((current) => (current + 1) % homeHeroSlides.length)
    }, 4200)
    return () => window.clearInterval(intervalId)
  }, [])

  const benefits: { title: string; description: string; icon: IconName }[] = [
    { title: 'همه‌چیز یک‌جا', description: 'خدمات موردنیاز را در یک مسیر ساده پیدا و ثبت کنید.', icon: 'grid' },
    { title: 'پیگیری روشن', description: 'جزئیات و وضعیت سفارش را از پنل خود دنبال کنید.', icon: 'receipt' },
    { title: 'گفت‌وگوی اختصاصی', description: 'در همین سایت با اپراتور در ارتباط باشید؛ نیازی به تماس یا پیام‌رسان دیگر نیست.', icon: 'support' },
    { title: 'شروع آسان', description: 'خدمت را انتخاب کنید و قدم‌به‌قدم پیش بروید.', icon: 'check' },
  ]
  const steps = [
    { title: 'خدمت را انتخاب کنید', description: 'دسته‌بندی‌ها را ببینید و گزینهٔ مناسب را پیدا کنید.', icon: 'search' as const },
    { title: 'سفارش را ثبت کنید', description: 'اطلاعات لازم را وارد کنید تا درخواست شما ثبت شود.', icon: 'receipt' as const },
    { title: 'وضعیت را پیگیری کنید', description: 'گفت‌وگو با اپراتور و روند سفارش را در حساب کاربری دنبال کنید.', icon: 'clock' as const },
  ]
  const faqs = [
    { question: 'چطور سفارش ثبت کنم؟', answer: 'از بخش خدمات، دسته‌بندی و خدمت موردنیاز را انتخاب کنید و مراحل ثبت سفارش را پیش ببرید.' },
    { question: 'از کجا وضعیت سفارشم را ببینم؟', answer: 'پس از ورود به حساب کاربری، بخش سفارشات وضعیت و جزئیات سفارش‌های شما را نشان می‌دهد.' },
    { question: 'برای انجام سفارش باید تماس بگیرم یا از پیام‌رسان استفاده کنم؟', answer: 'خیر؛ از ثبت درخواست تا انجام و پیگیری خدمت، همه‌چیز داخل همین سایت انجام می‌شود. اپراتور از طریق گفت‌وگوی اختصاصی حساب کاربری با شما در ارتباط خواهد بود.' },
  ]
  const categoryIcons: IconName[] = ['browser', 'sparkle', 'support', 'printer']
  const activeSlide = homeHeroSlides[activeHeroSlide]

  return (
    <main className="home-landing page-wrap">
      <section className="home-hero" aria-labelledby="home-hero-title">
        <div className="home-hero-copy">
          <span className="home-eyebrow"><Icon name="sparkle" size={15} /> کافی‌نت ایکس؛ دنیایی از خدمات، فقط با چند کلیک</span>
          <h1 id="home-hero-title">ثبت‌نام‌های خود را <span>با خیال راحت</span> به کافی‌نت ایکس بسپارید</h1>
          <p>از ثبت درخواست تا انجام و پیگیری نهایی، همه‌چیز داخل همین سایت پیش می‌رود. اپراتور از طریق گفت‌وگوی اختصاصی همراه شماست؛ نیازی به تماس تلفنی یا پیام‌رسان‌های دیگر ندارید.</p>
          <div className="home-hero-actions">
            <button type="button" className="home-primary-action" onClick={() => onNavigate('خدمات')}>
              مشاهدهٔ خدمات <Icon name="arrow" size={17} />
            </button>
          </div>
          <div className="home-hero-points">
            <span><Icon name="check" size={15} /> انتخاب خدمت</span>
            <span><Icon name="check" size={15} /> پرداخت هزینه</span>
            <span><Icon name="check" size={15} /> اتصال به اپراتور برای انجام خدمت</span>
          </div>
        </div>
        <div className="home-hero-art" role="img" aria-label={`${activeSlide.title}: ${activeSlide.description}`}>
          <span className="home-art-orbit home-art-orbit-one" />
          <span className="home-art-orbit home-art-orbit-two" />
          <div className="home-art-icon-card" key={activeHeroSlide}>
            <span className="home-art-icon-glow" />
            <Icon name={activeSlide.icon} size={48} />
          </div>
          <div className={`home-art-card home-art-card-corner-${activeHeroSlide}`}>
            <span><Icon name={activeSlide.icon} size={17} /></span>
            <div key={activeHeroSlide}><strong>{activeSlide.title}</strong><small>{activeSlide.description}</small></div>
            <i><Icon name="check" size={13} /></i>
          </div>
          <span className="home-art-sparkle"><Icon name="sparkle" size={22} /></span>
        </div>
      </section>

      <section className="home-section" aria-labelledby="home-benefits-title">
        <div className="home-section-heading">
          <span className="home-section-kicker">تجربه‌ای ساده و مطمئن</span>
          <h2 id="home-benefits-title">چرا کافی‌نت ایکس؟</h2>
          <p>از انتخاب خدمت تا پیگیری سفارش، مسیر را برای شما روشن و راحت کرده‌ایم.</p>
        </div>
        <div className="home-benefit-grid">
          {benefits.map((benefit, index) => (
            <article className="home-benefit-card" key={benefit.title}>
              <span className={`home-benefit-icon home-benefit-icon-${index}`}><Icon name={benefit.icon} size={21} /></span>
              <h3>{benefit.title}</h3>
              <p>{benefit.description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="home-section home-services-section" aria-labelledby="home-services-title">
        <div className="home-section-heading">
          <div>
            <span className="home-section-kicker">خدمات پرکاربرد</span>
            <h2 id="home-services-title">خدماتی که دیگران بیشتر انجام داده‌اند</h2>
          </div>
        </div>
        {catalog.categories.length > 0 ? (
          <div className="home-service-grid">
            {catalog.categories.slice(0, 4).map((category, index) => (
              <button type="button" className="home-service-card" key={category.id} onClick={() => onNavigate('خدمات')}>
                <span className={`home-service-icon home-service-icon-${index % 4}`}><Icon name={categoryIcons[index % categoryIcons.length]} size={21} /></span>
                <strong>{category.name}</strong>
                <span>{category.description}</span>
                <i><Icon name="arrow" size={15} /></i>
              </button>
            ))}
          </div>
        ) : (
          <p className="home-empty-services">دسته‌بندی خدمات به‌زودی در این بخش نمایش داده می‌شود.</p>
        )}
        <div className="home-services-more">
          <button type="button" className="home-text-link" onClick={() => onNavigate('خدمات')}>همهٔ خدمات <Icon name="arrow" size={16} /></button>
        </div>
      </section>

      <section className="home-how-section" id="home-how-it-works" aria-labelledby="home-how-title">
        <div className="home-how-copy">
          <span className="home-section-kicker">سه قدم ساده</span>
          <h2 id="home-how-title">از درخواست تا پیگیری، کنار شما هستیم</h2>
          <p>بدون سردرگمی، خدمت را انتخاب کنید و مسیر سفارش را در حساب کاربری‌تان دنبال کنید.</p>
          <button type="button" className="home-text-link" onClick={() => onNavigate('خدمات')}>شروع سفارش <Icon name="arrow" size={16} /></button>
        </div>
        <div className="home-steps">
          {steps.map((step, index) => (
            <article className="home-step" key={step.title}>
              <span className="home-step-number">{new Intl.NumberFormat('fa-IR').format(index + 1)}</span>
              <span className="home-step-icon"><Icon name={step.icon} size={19} /></span>
              <div><h3>{step.title}</h3><p>{step.description}</p></div>
            </article>
          ))}
        </div>
      </section>

      <section className="home-about-strip" aria-label="دربارهٔ کافی‌نت ایکس">
        <div className="home-about-mark"><img src="/kafinet-x-wordmark.webp" alt="" /></div>
        <div>
          <span className="home-section-kicker">کافی‌نت ایکس</span>
          <h2>وقت شما ارزشمند است</h2>
          <p>کارهای ثبت‌نامی و سفارش‌های چاپ را از ابتدا تا نتیجه، در خود سایت و با همراهی اپراتور در گفت‌وگوی اختصاصی، ساده و شفاف پیش ببرید.</p>
        </div>
        <button type="button" className="home-text-link" onClick={() => onNavigate('درباره ما')}>بیشتر دربارهٔ ما <Icon name="arrow" size={16} /></button>
      </section>

      <section className="home-faq-section" aria-labelledby="home-faq-title">
        <div className="home-section-heading">
          <span className="home-section-kicker">پاسخ پرسش‌های شما</span>
          <h2 id="home-faq-title">سؤالات متداول</h2>
          <p>اگر پاسخ پرسشتان را پیدا نکردید، تیم پشتیبانی همراه شماست.</p>
        </div>
        <div className="home-faq-list">
          {faqs.map((faq, index) => (
            <details className="home-faq-item" key={faq.question} open={index === 0}>
              <summary>{faq.question}<span aria-hidden="true"><Icon name="plus" size={17} /></span></summary>
              <p>{faq.answer}</p>
            </details>
          ))}
        </div>
        <button type="button" className="home-faq-contact" onClick={() => onNavigate('تماس با ما')}>
          هنوز سؤالی دارید؟ با ما در تماس باشید <Icon name="arrow" size={16} />
        </button>
      </section>
    </main>
  )
}

function AppEventCard({
  event,
  category,
  service,
  onOpenService,
}: {
  event: AppEvent
  category?: CatalogCategory
  service?: CatalogService
  onOpenService?: (serviceId: string) => void
}) {
  const remainingDays = daysUntil(event.endDate)
  const countdownState = remainingDays < 0 ? 'ended' : remainingDays === 0 ? 'last-day' : 'remaining'
  const countdownText = remainingDays < 0
    ? 'پایان‌یافته'
    : remainingDays === 0
      ? 'آخرین روز'
      : `${new Intl.NumberFormat('fa-IR').format(remainingDays)} روز مانده`
  const headingContent = (
    <>
      <span className="feature-icon violet"><Icon name="calendar" size={21} /></span>
      <h2>{event.title}</h2>
      {service && onOpenService && <span className="event-card-view-service">مشاهده خدمت</span>}
    </>
  )
  const content = (
    <>
      <div className="event-card-content">
        {service && onOpenService ? (
          <button
            type="button"
            className="event-card-heading event-card-heading-actionable"
            aria-label={`مشاهده خدمت ${service.name} در رویداد ${event.title}`}
            onClick={() => onOpenService(service.id)}
          >
            {headingContent}
          </button>
        ) : (
          <div className="event-card-heading">{headingContent}</div>
        )}
        <div className="event-date-grid">
          <div className="event-date-box">
            <div className="event-date-line">
              <span className="event-date-caption">تاریخ شروع</span>
              <time dateTime={event.startDate}>{formatPersianDate(event.startDate)}</time>
            </div>
          </div>
          <div className={`event-date-box event-date-box-end ${countdownState}`}>
            <span className={`event-countdown ${countdownState}`}>{countdownText}</span>
            <div className="event-date-line">
              <span className="event-date-caption">تاریخ پایان</span>
              <time dateTime={event.endDate}>{formatPersianDate(event.endDate)}</time>
            </div>
          </div>
        </div>
      </div>
      <div className="event-card-links">
        {category && <span className="event-category-action">دسته‌بندی: {category.name}</span>}
        {service ? (
          <span className="event-service-name">خدمات: {service.name}</span>
        ) : (
          <span className="event-unlinked-service">بدون خدمات</span>
        )}
      </div>
    </>
  )

  return <article className="event-card">{content}</article>
}

function DemoConversationPage({
  role,
  search,
  orders: demoOrders,
  activeOrder,
  operatorAlertOrderId,
  onStopOperatorAlert,
  onOpenOrder,
  onSendMessage,
  onEditMessage,
  catalog,
  onOfferAdditionalService,
  onStartAdditionalServicePayment,
  onCompleteAdditionalServicePayment,
  onCloseDemoConversation,
  onDeferDemoConversation,
  onRateDemoConversation,
  onCancelDemoOrder,
}: {
  role: Role
  search: string
  orders: DemoOrder[]
  activeOrder: DemoOrder | null
  operatorAlertOrderId: string | null
  onStopOperatorAlert: () => boolean
  onOpenOrder: (orderId: string | null) => void
  onSendMessage: (orderId: string, text: string, senderRole: 'user' | 'operator', attachment?: DemoAttachment, replyTo?: DemoMessageReply) => boolean
  onEditMessage: (orderId: string, messageId: string, text: string, senderRole: 'user' | 'operator') => boolean
  catalog: ServiceCatalogData
  onOfferAdditionalService: (orderId: string, item: CartItem) => boolean
  onStartAdditionalServicePayment: (orderId: string, serviceId: string) => boolean
  onCompleteAdditionalServicePayment: (orderId: string, serviceId: string, successful: boolean) => boolean
  onCloseDemoConversation: (orderId: string) => boolean
  onDeferDemoConversation: (orderId: string, deferred: boolean) => boolean
  onRateDemoConversation: (orderId: string, rating: Omit<DemoOperatorRating, 'createdAt'>) => boolean
  onCancelDemoOrder: (orderId: string) => number | null
}) {
  const isOperatorView = role !== 'user'
  const isOperator = role === 'operator'
  const [operatorConversationFilter, setOperatorConversationFilter] = useState<'open' | 'deferred' | 'closed'>('open')
  const [openConversationMenuId, setOpenConversationMenuId] = useState<string | null>(null)
  const filteredOrders = demoOrders.filter((order) => {
    if (order.parentOrderId) return false
    if (isOperator && (order.conversationStatus ?? 'open') !== operatorConversationFilter) return false
    const searchable = `${order.userName} ${order.operatorName} ${order.items.map((item) => item.name).join(' ')}`
    return searchable.includes(search.trim())
  })
  const operatorConversationFilters = [
    { status: 'open', label: 'گفتگوهای جاری', icon: 'chat' },
    { status: 'deferred', label: 'گفتگوهای موکول‌شده', icon: 'clock' },
    { status: 'closed', label: 'گفتگوهای بسته‌شده', icon: 'check' },
  ] as const
  const operatorConversationCounts = {
    open: demoOrders.filter((order) => !order.parentOrderId && (order.conversationStatus ?? 'open') === 'open').length,
    deferred: demoOrders.filter((order) => !order.parentOrderId && order.conversationStatus === 'deferred').length,
    closed: demoOrders.filter((order) => !order.parentOrderId && order.conversationStatus === 'closed').length,
  }

  useEffect(() => {
    if (!openConversationMenuId) return

    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.demo-conversation-actions')) return
      setOpenConversationMenuId(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenConversationMenuId(null)
    }

    document.addEventListener('pointerdown', closeOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openConversationMenuId])

  return (
    <>
      <div className={`demo-conversation-page ${isOperator ? 'operator-conversation-page' : ''}`}>
        {isOperator && (
          <aside className="panel operator-conversation-sidebar" aria-label="دسته‌بندی گفتگوها">
            <h2>گفتگوها</h2>
            <nav aria-label="وضعیت گفتگوها">
              {operatorConversationFilters.map(({ status, label, icon }) => (
                <button
                  type="button"
                  key={status}
                  aria-pressed={operatorConversationFilter === status}
                  className={operatorConversationFilter === status ? 'active' : ''}
                  onClick={() => setOperatorConversationFilter(status)}
                >
                  <Icon name={icon} size={17} />
                  <span>{label}</span>
                  <small>{new Intl.NumberFormat('fa-IR').format(operatorConversationCounts[status])}</small>
                </button>
              ))}
            </nav>
          </aside>
        )}
        <section className="panel demo-conversation-list">
          {filteredOrders.length === 0 ? (
            <div className="downloads-empty">
              <span className="downloads-empty-icon"><Icon name="chat" size={24} /></span>
              <h3>{search ? 'گفتگویی پیدا نشد' : isOperator ? `گفتگویی در ${operatorConversationFilters.find((item) => item.status === operatorConversationFilter)?.label ?? 'این بخش'} نیست` : 'هنوز گفتگویی نداری'}</h3>
              <p>{search ? 'عبارت جست‌وجو را تغییر بده.' : 'بعد از ثبت آزمایشی یک سفارش، نام شخص و خدمات اینجا نمایش داده می‌شوند.'}</p>
            </div>
          ) : (
            <div className="demo-conversation-rows">
              {filteredOrders.map((order) => {
                const isClosed = order.conversationStatus === 'closed'
                return (
                  isOperatorView || !isClosed ? (
                    <button type="button" className="demo-conversation-row" key={order.id} onClick={() => onOpenOrder(order.id)}>
                      <span className="demo-conversation-copy">
                        <strong>{isOperatorView
                          ? order.userName
                          : order.operatorConnectionStatus === 'connecting'
                            ? 'در حال اتصال به اپراتور'
                            : order.operatorName}</strong>
                        {!isOperatorView && order.operatorConnectionStatus === 'connecting' && <small className="demo-operator-connecting-label">لطفاً منتظر بمانید</small>}
                        <span>{order.items.map((item) => `${item.name} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')}</span>
                        {isClosed && <small className="demo-conversation-closed">گفتگو بسته شده</small>}
                        {order.conversationStatus === 'deferred' && <small className="demo-conversation-deferred">گفتگو موکول شده</small>}
                      </span>
                      <Icon name="arrow" size={16} />
                    </button>
                  ) : (
                    <div className="demo-conversation-row demo-conversation-row-readonly" key={order.id}>
                      <span className="demo-conversation-copy">
                        <strong>{order.operatorName}</strong>
                        <span>{order.items.map((item) => `${item.name} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')}</span>
                        {isClosed && <small className="demo-conversation-closed">گفتگو بسته شده</small>}
                      </span>
                      <div className="demo-conversation-actions">
                        <button
                          type="button"
                          className="demo-conversation-menu-trigger"
                          aria-label={`گزینه‌های گفتگوی ${order.operatorName}`}
                          aria-haspopup="menu"
                          aria-expanded={openConversationMenuId === order.id}
                          onClick={() => setOpenConversationMenuId((openId) => openId === order.id ? null : order.id)}
                        ><Icon name="more" size={18} /></button>
                        {openConversationMenuId === order.id && (
                          <div className="demo-conversation-actions-menu" role="menu" aria-label="گزینه‌های گفتگو">
                            <button type="button" role="menuitem" onClick={() => {
                              setOpenConversationMenuId(null)
                              onOpenOrder(order.id)
                            }}>نمایش گفتگو</button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                )
              })}
            </div>
          )}
        </section>
      </div>
      {activeOrder && (
        <DemoChatDialog
          key={activeOrder.id}
          order={activeOrder}
          role={role}
          incomingAlert={operatorAlertOrderId === activeOrder.id}
          onStopIncomingAlert={onStopOperatorAlert}
          readOnly={role === 'user' && activeOrder.conversationStatus === 'closed'}
          catalog={catalog}
          onClose={() => {
            if (operatorAlertOrderId === activeOrder.id) return
            onOpenOrder(null)
          }}
          onSendMessage={onSendMessage}
          onEditMessage={onEditMessage}
          onOfferAdditionalService={onOfferAdditionalService}
          onStartAdditionalServicePayment={onStartAdditionalServicePayment}
          onCompleteAdditionalServicePayment={onCompleteAdditionalServicePayment}
          onCloseDemoConversation={onCloseDemoConversation}
          onDeferDemoConversation={onDeferDemoConversation}
          onRateDemoConversation={onRateDemoConversation}
          onCancelDemoOrder={onCancelDemoOrder}
        />
      )}
    </>
  )
}

function ColleagueChatPage({ role, settings }: { role: Role; settings: ColleagueChatSettings }) {
  const [activeConversation, setActiveConversation] = useState<'manager' | 'team'>(role === 'operator' ? 'manager' : 'team')
  const [messagesByConversation, setMessagesByConversation] = useState(() => ({
    team: pruneColleagueChatMessages(loadColleagueChatMessages(), settings.retentionHours),
    manager: pruneColleagueChatMessages(loadColleagueChatMessages(managerPrivateChatMessagesStorageKey), settings.retentionHours),
  }))
  const [draft, setDraft] = useState('')
  const [error, setError] = useState('')
  const [replyingTo, setReplyingTo] = useState<ColleagueChatMessage | null>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [openMessageMenuId, setOpenMessageMenuId] = useState<string | null>(null)
  const [messageActionNotice, setMessageActionNotice] = useState('')
  const messageAreaRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messageInputRef = useRef<HTMLInputElement>(null)
  const senderRole = role === 'admin' ? 'admin' : 'operator'
  const senderName = role === 'admin' ? 'آرمان رضایی' : 'سارا احمدی'
  const isManagerConversation = activeConversation === 'manager'
    && (role === 'operator' || messagesByConversation.manager.length > 0)
  const messages = isManagerConversation ? messagesByConversation.manager : messagesByConversation.team
  const lastTeamMessage = messagesByConversation.team[messagesByConversation.team.length - 1]
  const lastManagerMessage = messagesByConversation.manager[messagesByConversation.manager.length - 1]
  const firstOperatorMessage = messagesByConversation.manager.find((message) => message.senderRole === 'operator')
  const managerPrivateTitle = role === 'admin'
    ? firstOperatorMessage?.senderName ?? 'اپراتور'
    : 'مدیر سایت'
  const formatMessagePreview = (message: ColleagueChatMessage | undefined, emptyLabel: string) => {
    if (!message) return emptyLabel
    return `${message.senderName}: ${message.text || `فایل ${message.attachment?.name ?? ''}`}`
  }

  useEffect(() => {
    const loadRetainedMessages = (storageKey: string) => {
      const loaded = loadColleagueChatMessages(storageKey)
      const retained = pruneColleagueChatMessages(loaded, settings.retentionHours)
      if (retained.length !== loaded.length) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(retained))
        } catch (storageError) {
          console.error('Could not clean up expired colleague chat messages.', storageError)
          setError('پاک‌سازی پیام‌های قدیمی انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.')
        }
      }
      return retained
    }

    const syncMessages = () => {
      const nextMessages = {
        team: loadRetainedMessages(colleagueChatMessagesStorageKey),
        manager: loadRetainedMessages(managerPrivateChatMessagesStorageKey),
      }
      setMessagesByConversation((current) => {
        const sameMessages = (currentMessages: ColleagueChatMessage[], next: ColleagueChatMessage[]) =>
          currentMessages.length === next.length
          && currentMessages.every((message, index) => (
            message.id === next[index].id
            && message.createdAt === next[index].createdAt
            && message.text === next[index].text
            && message.replyTo?.messageId === next[index].replyTo?.messageId
            && message.replyTo?.text === next[index].replyTo?.text
          ))

        return sameMessages(current.team, nextMessages.team) && sameMessages(current.manager, nextMessages.manager)
          ? current
          : nextMessages
      })
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === colleagueChatMessagesStorageKey
        || event.key === managerPrivateChatMessagesStorageKey
        || event.key === null) {
        syncMessages()
      }
    }
    const handleCleanup = () => syncMessages()

    syncMessages()
    const cleanupInterval = window.setInterval(syncMessages, 60_000)
    window.addEventListener('storage', handleStorage)
    window.addEventListener(colleagueChatCleanupEvent, handleCleanup)
    return () => {
      window.clearInterval(cleanupInterval)
      window.removeEventListener('storage', handleStorage)
      window.removeEventListener(colleagueChatCleanupEvent, handleCleanup)
    }
  }, [settings.retentionHours])

  useLayoutEffect(() => {
    const messageArea = messageAreaRef.current
    if (messageArea) messageArea.scrollTop = messageArea.scrollHeight
  }, [messages])

  const persistMessages = (nextMessages: ColleagueChatMessage[], failureMessage: string) => {
    const storageKey = isManagerConversation ? managerPrivateChatMessagesStorageKey : colleagueChatMessagesStorageKey
    try {
      localStorage.setItem(storageKey, JSON.stringify(nextMessages))
    } catch (storageError) {
      console.error('Could not save the colleague chat messages.', storageError)
      setError(failureMessage)
      return false
    }

    setMessagesByConversation((current) => ({
      ...current,
      [isManagerConversation ? 'manager' : 'team']: nextMessages,
    }))
    setError('')
    return true
  }

  const saveMessage = (text: string, attachment?: DemoAttachment, replyTo?: DemoMessageReply) => {
    if (!text.trim() && !attachment) return false
    const newMessage: ColleagueChatMessage = {
      id: `colleague-message-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
      senderRole,
      senderName,
      text,
      createdAt: new Date().toISOString(),
      ...(attachment ? { attachment } : {}),
      ...(replyTo ? { replyTo } : {}),
    }
    const nextMessages = [...messages, newMessage]
    if (!persistMessages(nextMessages, 'ارسال پیام انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.')) return false
    if (text.trim()) setDraft('')
    return true
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.trim()) return

    if (editingMessageId) {
      const messageToEdit = messages.find((message) => message.id === editingMessageId)
      if (!messageToEdit || messageToEdit.senderRole !== senderRole || messageToEdit.attachment) {
        setError('ویرایش این پیام امکان‌پذیر نیست.')
        return
      }

      const nextMessages = messages.map((message) => (
        message.id === editingMessageId ? { ...message, text: draft.trim() } : message
      ))
      if (persistMessages(nextMessages, 'ویرایش پیام انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.')) {
        setDraft('')
        setEditingMessageId(null)
        setMessageActionNotice('پیام ویرایش شد.')
      }
      return
    }

    const replyTo = replyingTo
      ? {
          messageId: replyingTo.id,
          senderName: replyingTo.senderName,
          text: replyingTo.text || replyingTo.attachment?.name || 'پیوست',
        }
      : undefined
    if (saveMessage(draft.trim(), undefined, replyTo)) {
      setReplyingTo(null)
      setMessageActionNotice('')
    }
  }

  const handleReplyToMessage = (message: ColleagueChatMessage) => {
    setReplyingTo(message)
    setEditingMessageId(null)
    setOpenMessageMenuId(null)
    setMessageActionNotice('')
    setError('')
    messageInputRef.current?.focus()
  }

  const handleEditMessage = (message: ColleagueChatMessage) => {
    if (message.senderRole !== senderRole || !message.text || message.attachment) return
    setReplyingTo(null)
    setEditingMessageId(message.id)
    setDraft(message.text)
    setOpenMessageMenuId(null)
    setMessageActionNotice('')
    setError('')
    messageInputRef.current?.focus()
  }

  const handleCopyMessage = async (message: ColleagueChatMessage) => {
    if (!message.text) return
    try {
      await navigator.clipboard.writeText(message.text)
      setMessageActionNotice('متن پیام کپی شد.')
      setOpenMessageMenuId(null)
      setError('')
    } catch (copyError) {
      console.error(`Could not copy colleague chat message ${message.id}.`, copyError)
      setError('کپی متن پیام انجام نشد؛ دسترسی کلیپ‌بورد را بررسی کنید.')
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    if (file.size > settings.maxFileSizeMb * 1024 * 1024) {
      setError(`حجم فایل باید حداکثر ${new Intl.NumberFormat('fa-IR').format(settings.maxFileSizeMb)} مگابایت باشد.`)
      return
    }

    setError('')
    const replyTo = replyingTo
      ? {
          messageId: replyingTo.id,
          senderName: replyingTo.senderName,
          text: replyingTo.text || replyingTo.attachment?.name || 'پیوست',
        }
      : undefined
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setError('خواندن فایل انجام نشد. دوباره تلاش کنید.')
        return
      }

      if (saveMessage('', {
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl: reader.result,
      }, replyTo)) {
        setReplyingTo(null)
        setMessageActionNotice('')
      }
    }
    reader.onerror = () => {
      console.error('Could not read the colleague chat attachment.', reader.error)
      setError('خواندن فایل انجام نشد. دوباره تلاش کنید.')
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="colleague-chat-layout">
      <aside className="panel colleague-chat-list">
        <header className="colleague-chat-list-header">
          <h2>گفتگوها</h2>
          <span>همکاران</span>
        </header>
        {role === 'operator' && (
          <button
            type="button"
            className={`colleague-chat-room ${isManagerConversation ? 'active' : ''}`}
            aria-current={isManagerConversation ? 'page' : undefined}
            onClick={() => {
              setActiveConversation('manager')
              setDraft('')
              setReplyingTo(null)
              setEditingMessageId(null)
              setOpenMessageMenuId(null)
              setMessageActionNotice('')
              setError('')
            }}
          >
            <span className="colleague-chat-room-avatar manager"><Icon name="user" size={18} /></span>
            <span className="colleague-chat-room-copy">
              <strong>مدیر سایت</strong>
              <small>{formatMessagePreview(lastManagerMessage, 'پیام خصوصی با مدیر سایت')}</small>
            </span>
            {lastManagerMessage && <time dateTime={lastManagerMessage.createdAt}>{new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(lastManagerMessage.createdAt))}</time>}
          </button>
        )}
        <button
          type="button"
          className={`colleague-chat-room ${!isManagerConversation ? 'active' : ''}`}
          aria-current={!isManagerConversation ? 'page' : undefined}
          onClick={() => {
            setActiveConversation('team')
            setDraft('')
            setReplyingTo(null)
            setEditingMessageId(null)
            setOpenMessageMenuId(null)
            setMessageActionNotice('')
            setError('')
          }}
        >
          <span className="colleague-chat-room-avatar"><Icon name="users" size={19} /></span>
          <span className="colleague-chat-room-copy">
            <strong>گروه همکاران</strong>
            <small>{formatMessagePreview(lastTeamMessage, 'گفتگوی داخلی تیم')}</small>
          </span>
          {lastTeamMessage && <time dateTime={lastTeamMessage.createdAt}>{new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(lastTeamMessage.createdAt))}</time>}
        </button>
        {role === 'admin' && messagesByConversation.manager.length > 0 && (
          <button
            type="button"
            className={`colleague-chat-room ${isManagerConversation ? 'active' : ''}`}
            aria-current={isManagerConversation ? 'page' : undefined}
            onClick={() => {
              setActiveConversation('manager')
              setDraft('')
              setReplyingTo(null)
              setEditingMessageId(null)
              setOpenMessageMenuId(null)
              setMessageActionNotice('')
              setError('')
            }}
          >
            <span className="colleague-chat-room-avatar manager"><Icon name="support" size={18} /></span>
            <span className="colleague-chat-room-copy">
              <strong>{managerPrivateTitle}</strong>
            </span>
          </button>
        )}
      </aside>
      <section className="demo-chat-main colleague-chat-main" aria-label={isManagerConversation ? managerPrivateTitle : 'گفتگوی همکاران'}>
        <header className="demo-chat-header">
          <div className="demo-chat-header-person">
            <span className="demo-chat-avatar"><Icon name={isManagerConversation ? 'user' : 'users'} size={19} /></span>
            <div>
              <h2>{isManagerConversation ? managerPrivateTitle : 'گروه همکاران'}</h2>
              <p>{isManagerConversation
                ? `${role === 'admin' ? 'پیام خصوصی با اپراتور' : 'پیام خصوصی با مدیر سایت'} · آزمایشی`
                : 'گفتگوی داخلی مدیران و اپراتورها · آزمایشی'}</p>
            </div>
          </div>
        </header>
        <div className="demo-chat-message-area" aria-live="polite" ref={messageAreaRef} onClick={(event) => {
          if (event.target === event.currentTarget) setOpenMessageMenuId(null)
        }}>
          <div className="demo-chat-day-separator"><span>{isManagerConversation ? managerPrivateTitle : 'گفتگوی همکاران'}</span></div>
          {messages.length === 0 ? (
            <p className="demo-chat-empty">{isManagerConversation
              ? role === 'admin' ? 'هنوز پیامی از اپراتور دریافت نشده است.' : 'هنوز پیامی برای مدیر سایت نفرستاده‌اید.'
              : 'هنوز پیامی در گروه نیست. گفتگو را شروع کنید.'}</p>
          ) : messages.map((message) => {
            const isOwnMessage = message.senderRole === senderRole
            const messageBubble = (
              <article
                className={`demo-chat-bubble colleague-chat-message ${isOwnMessage ? 'mine' : ''} ${openMessageMenuId === message.id ? 'menu-open' : ''}`}
                key={message.id}
                aria-label={`پیام ${message.senderName}`}
                onClick={() => setOpenMessageMenuId((openId) => openId === message.id ? null : message.id)}
              >
                <button
                  type="button"
                  className="demo-chat-message-menu-trigger"
                  aria-label={`گزینه‌های پیام ${message.senderName}`}
                  aria-haspopup="menu"
                  aria-expanded={openMessageMenuId === message.id}
                  onClick={(event) => {
                    event.stopPropagation()
                    setOpenMessageMenuId((openId) => openId === message.id ? null : message.id)
                  }}
                ><Icon name="more" size={16} /></button>
                <strong>{message.senderName}</strong>
                {message.replyTo && (
                  <div className="demo-chat-reply-quote">
                    <strong>پاسخ به {message.replyTo.senderName}</strong>
                    <span>{message.replyTo.text}</span>
                  </div>
                )}
                {message.attachment && (
                  <div className="colleague-chat-file-row">
                    <div className="demo-chat-file colleague-chat-file">
                      <span><Icon name="receipt" size={19} /></span>
                      <div><b>{message.attachment.name}</b><small>{formatDemoFileSize(message.attachment.size)} · پیوست</small></div>
                    </div>
                    <a
                      className="colleague-chat-file-download"
                      href={message.attachment.dataUrl}
                      download={message.attachment.name}
                      aria-label={`دانلود ${message.attachment.name}`}
                      title="دانلود فایل"
                      onClick={(event) => event.stopPropagation()}
                    ><Icon name="download" size={17} /></a>
                  </div>
                )}
                {message.text && <p>{message.text}</p>}
                <time dateTime={message.createdAt}>{new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(message.createdAt))}</time>
                {openMessageMenuId === message.id && (
                  <div className="demo-chat-message-menu" role="menu" aria-label="گزینه‌های پیام" onClick={(event) => event.stopPropagation()}>
                    <button type="button" role="menuitem" onClick={() => handleReplyToMessage(message)}>پاسخ</button>
                    {!message.attachment && message.text && (
                      <button type="button" role="menuitem" onClick={() => { void handleCopyMessage(message) }}>کپی متن</button>
                    )}
                    {!message.attachment && isOwnMessage && message.text && (
                      <button type="button" role="menuitem" onClick={() => handleEditMessage(message)}>ویرایش</button>
                    )}
                  </div>
                )}
              </article>
            )

            if (isManagerConversation) return messageBubble
            return (
              <div className={`colleague-chat-message-row ${isOwnMessage ? 'mine' : ''}`} key={message.id}>
                <span className={`colleague-chat-message-avatar ${message.senderRole}`} aria-label={message.senderName} title={message.senderName}>
                  {message.senderName.trim().charAt(0)}
                </span>
                {messageBubble}
              </div>
            )
          })}
          {messageActionNotice && <p className="demo-chat-action-notice" role="status">{messageActionNotice}</p>}
        </div>
        {error && <p className="colleague-chat-error" role="alert">{error}</p>}
        {(replyingTo || editingMessageId) && (
          <div className="demo-chat-composer-context">
            <div>
              <strong>{editingMessageId ? 'در حال ویرایش پیام' : `پاسخ به ${replyingTo?.senderName ?? ''}`}</strong>
              <span>{editingMessageId
                ? messages.find((message) => message.id === editingMessageId)?.text ?? draft
                : replyingTo?.text || replyingTo?.attachment?.name || 'پیوست'}</span>
            </div>
            <button type="button" aria-label="لغو پاسخ یا ویرایش" onClick={() => {
              setReplyingTo(null)
              setEditingMessageId(null)
              setDraft('')
              setError('')
            }}><Icon name="close" size={16} /></button>
          </div>
        )}
        <form className="demo-chat-composer" onSubmit={handleSubmit}>
          <input ref={fileInputRef} className="demo-chat-file-input" type="file" aria-label="انتخاب فایل برای ارسال" onChange={handleFileChange} />
          <button type="button" className="demo-chat-attach" aria-label="ارسال فایل" title="ارسال فایل" onClick={() => fileInputRef.current?.click()}><Icon name="paperclip" size={20} /></button>
          <input
            ref={messageInputRef}
            aria-label="پیام همکاران"
            value={draft}
            onChange={(event) => setDraft(event.currentTarget.value)}
            placeholder={editingMessageId ? 'متن پیام را ویرایش کنید...' : replyingTo ? 'پاسخ خود را بنویس...' : 'پیام بنویس...'}
            maxLength={2000}
          />
          <button className="demo-chat-send" type="submit" disabled={!draft.trim()} aria-label={editingMessageId ? 'ذخیرهٔ ویرایش پیام' : 'ارسال پیام'}><Icon name="send" size={18} /></button>
        </form>
      </section>
    </div>
  )
}

function DemoIncomingOrderAlert({ customerName, onStop, onDismiss }: {
  customerName: string
  onStop: () => boolean | Promise<boolean>
  onDismiss?: () => void
}) {
  const audioContextRef = useRef<AudioContext | null>(null)
  const [audioPlaying, setAudioPlaying] = useState(false)
  const [stopError, setStopError] = useState('')
  const [isStopping, setIsStopping] = useState(false)

  const activateAudio = () => {
    let audioContext = audioContextRef.current
    try {
      if (!audioContext || audioContext.state === 'closed') {
        audioContext = new AudioContext()
        audioContextRef.current = audioContext
      }
    } catch (error) {
      console.error('Could not initialize the operator alert sound.', error)
      return
    }

    void audioContext.resume().then(() => {
      setAudioPlaying(true)
    }).catch((error: unknown) => {
      console.error('Could not play the operator alert sound.', error)
      setAudioPlaying(false)
    })
  }

  useEffect(() => {
    let isMounted = true
    try {
      const audioContext = new AudioContext()
      audioContextRef.current = audioContext
      audioContext.addEventListener('statechange', () => {
        if (isMounted) setAudioPlaying(audioContext.state === 'running')
      })
      void audioContext.resume().then(() => {
        if (isMounted) setAudioPlaying(true)
      }).catch((error: unknown) => {
        console.error('Could not play the operator alert sound.', error)
      })
    } catch (error) {
      console.error('Could not initialize the operator alert sound.', error)
    }

    return () => {
      isMounted = false
      if (audioContextRef.current?.state !== 'closed' && audioContextRef.current) {
        void audioContextRef.current.close().catch((error: unknown) => {
          console.error('Could not close the operator alert audio context.', error)
        })
      }
    }
  }, [])

  useEffect(() => {
    if (!audioPlaying) return
    const audioContext = audioContextRef.current
    if (!audioContext || audioContext.state !== 'running') return

    const playTone = () => {
      const now = audioContext.currentTime
      const oscillator = audioContext.createOscillator()
      const gain = audioContext.createGain()
      oscillator.type = 'sine'
      oscillator.frequency.setValueAtTime(880, now)
      gain.gain.setValueAtTime(0.0001, now)
      gain.gain.exponentialRampToValueAtTime(0.16, now + 0.025)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32)
      oscillator.connect(gain)
      gain.connect(audioContext.destination)
      oscillator.start(now)
      oscillator.stop(now + 0.33)
    }

    playTone()
    const intervalId = window.setInterval(playTone, 950)
    return () => window.clearInterval(intervalId)
  }, [audioPlaying])

  return (
    <div className="demo-incoming-order-alert-backdrop" role="alertdialog" aria-modal="true" aria-labelledby="demo-incoming-order-title" aria-live="assertive">
      <section className="demo-incoming-order-alert">
        <span className="demo-incoming-order-icon"><Icon name="chat" size={24} /></span>
        <h2 id="demo-incoming-order-title">گفتگوی جدید؛ کاربر منتظر شماست</h2>
        <p>{customerName} پس از پرداخت، منتظر پاسخ اپراتور است.</p>
        {!audioPlaying && <><p className="demo-incoming-order-audio-hint">اگر صدا خودکار پخش نشد، اجازهٔ مرورگر را فعال کنید.</p><button type="button" className="demo-incoming-order-enable" onClick={activateAudio}>فعال‌کردن صدای هشدار</button></>}
        {stopError && <p className="demo-incoming-order-error" role="alert">{stopError}</p>}
        <button type="button" className="demo-incoming-order-stop" autoFocus disabled={isStopping} onClick={async () => {
          setStopError('')
          setIsStopping(true)
          try {
            if (!await onStop()) setStopError('ثبت اتصال اپراتور انجام نشد. دوباره تلاش کنید.')
          } catch (error) {
            console.error('Could not acknowledge the incoming operator alert.', error)
            setStopError(error instanceof Error ? error.message : 'ثبت اتصال اپراتور انجام نشد. دوباره تلاش کنید.')
          } finally {
            setIsStopping(false)
          }
        }}>{isStopping ? 'در حال اتصال…' : 'قطع هشدار'}</button>
        {onDismiss && <button type="button" className="demo-incoming-order-dismiss" onClick={onDismiss}>بستن هشدار بدون اتصال</button>}
      </section>
    </div>
  )
}

function DemoChatDialog({
  order,
  role,
  incomingAlert,
  onStopIncomingAlert,
  readOnly,
  catalog,
  onClose,
  onSendMessage,
  onEditMessage,
  onOfferAdditionalService,
  onStartAdditionalServicePayment,
  onCompleteAdditionalServicePayment,
  onCloseDemoConversation,
  onDeferDemoConversation,
  onRateDemoConversation,
  onCancelDemoOrder,
}: {
  order: DemoOrder
  role: Role
  incomingAlert: boolean
  onStopIncomingAlert: () => boolean
  readOnly: boolean
  catalog: ServiceCatalogData
  onClose: () => void
  onSendMessage: (orderId: string, text: string, senderRole: 'user' | 'operator', attachment?: DemoAttachment, replyTo?: DemoMessageReply) => boolean
  onEditMessage: (orderId: string, messageId: string, text: string, senderRole: 'user' | 'operator') => boolean
  onOfferAdditionalService: (orderId: string, item: CartItem) => boolean
  onStartAdditionalServicePayment: (orderId: string, serviceId: string) => boolean
  onCompleteAdditionalServicePayment: (orderId: string, serviceId: string, successful: boolean) => boolean
  onCloseDemoConversation: (orderId: string) => boolean
  onDeferDemoConversation: (orderId: string, deferred: boolean) => boolean
  onRateDemoConversation: (orderId: string, rating: Omit<DemoOperatorRating, 'createdAt'>) => boolean
  onCancelDemoOrder: (orderId: string) => number | null
}) {
  const [draft, setDraft] = useState('')
  const [composerError, setComposerError] = useState('')
  const [operatorActionError, setOperatorActionError] = useState('')
  const [operatorActionNotice, setOperatorActionNotice] = useState('')
  const [paymentNotice, setPaymentNotice] = useState('')
  const [servicePickerOpen, setServicePickerOpen] = useState(false)
  const [cancellationWarningOpen, setCancellationWarningOpen] = useState(false)
  const [mobileOrderDetailsOpen, setMobileOrderDetailsOpen] = useState(false)
  const [mobileOperatorToolsOpen, setMobileOperatorToolsOpen] = useState(false)
  const [cancellationNotice, setCancellationNotice] = useState('')
  const [cancellationError, setCancellationError] = useState('')
  const [replyingTo, setReplyingTo] = useState<DemoMessage | null>(null)
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null)
  const [openMessageMenuId, setOpenMessageMenuId] = useState<string | null>(null)
  const [messageActionNotice, setMessageActionNotice] = useState('')
  const [ratingStars, setRatingStars] = useState(0)
  const [ratingReasons, setRatingReasons] = useState<string[]>([])
  const [ratingComment, setRatingComment] = useState('')
  const [ratingError, setRatingError] = useState('')
  const [connectionNoticeDismissed, setConnectionNoticeDismissed] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const operatorDocumentInputRef = useRef<HTMLInputElement>(null)
  const messageInputRef = useRef<HTMLInputElement>(null)
  const isReadOnly = readOnly
  const canInteract = !isReadOnly
  const isOperatorView = role !== 'user'
  const isConnectingToOperator = role === 'user' && order.operatorConnectionStatus === 'connecting'
  const showConnectionNotice = role === 'user'
    && (order.operatorConnectionStatus === 'connecting' || order.operatorConnectionStatus === 'connected')
    && !connectionNoticeDismissed
  const senderRole = isOperatorView ? 'operator' : 'user'
  const formatPrice = (price: number) => new Intl.NumberFormat('fa-IR').format(price)
  const paymentMethodLabel = order.paymentMethod === 'wallet'
    ? 'کیف پول (آزمایشی)'
    : order.paymentMethod === 'bankCard'
      ? 'کارت بانکی (آزمایشی)'
      : 'آزمایشی'

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (cancellationWarningOpen) setCancellationWarningOpen(false)
        else if (servicePickerOpen) setServicePickerOpen(false)
        else if (mobileOperatorToolsOpen) setMobileOperatorToolsOpen(false)
        else if (openMessageMenuId) setOpenMessageMenuId(null)
        else onClose()
      }
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [cancellationWarningOpen, mobileOperatorToolsOpen, onClose, openMessageMenuId, servicePickerOpen])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!draft.trim()) return
    if (editingMessageId) {
      if (onEditMessage(order.id, editingMessageId, draft, senderRole)) {
        setDraft('')
        setEditingMessageId(null)
        setComposerError('')
        setMessageActionNotice('پیام ویرایش شد.')
      } else {
        setComposerError('ویرایش پیام انجام نشد. دوباره تلاش کنید.')
      }
      return
    }

    const replyTo = replyingTo
      ? {
          messageId: replyingTo.id,
          senderName: replyingTo.senderName,
          text: replyingTo.text || replyingTo.attachment?.name || 'پیوست',
        }
      : undefined
    if (onSendMessage(order.id, draft, senderRole, undefined, replyTo)) {
      setDraft('')
      setReplyingTo(null)
      setComposerError('')
      setMessageActionNotice('')
    } else {
      setComposerError('ارسال پیام انجام نشد. دوباره تلاش کنید.')
    }
  }

  const handleReplyToMessage = (message: DemoMessage) => {
    setReplyingTo(message)
    setEditingMessageId(null)
    setOpenMessageMenuId(null)
    setMessageActionNotice('')
    setComposerError('')
    messageInputRef.current?.focus()
  }

  const handleEditMessage = (message: DemoMessage) => {
    if (message.senderRole !== senderRole || !message.text) return
    setReplyingTo(null)
    setEditingMessageId(message.id)
    setDraft(message.text)
    setOpenMessageMenuId(null)
    setMessageActionNotice('')
    setComposerError('')
    messageInputRef.current?.focus()
  }

  const handleCopyMessage = async (message: DemoMessage) => {
    if (!message.text) return
    try {
      await navigator.clipboard.writeText(message.text)
      setMessageActionNotice('متن پیام کپی شد.')
      setOpenMessageMenuId(null)
    } catch (error) {
      console.error(`Could not copy demo message ${message.id}.`, error)
      setComposerError('کپی متن پیام انجام نشد؛ دسترسی کلیپ‌بورد را بررسی کنید.')
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    if (!file) return
    if (!onSendMessage(order.id, '', senderRole, { name: file.name, type: file.type || 'application/octet-stream', size: file.size })) {
      setComposerError('ارسال پیوست انجام نشد. دوباره تلاش کنید.')
    } else {
      setComposerError('')
    }
    event.currentTarget.value = ''
  }

  const handleOperatorDocumentChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    setOperatorActionError('')
    setOperatorActionNotice('')
    if (file.size > maxDemoDocumentSize) {
      setOperatorActionError('حجم هر مدرک باید حداکثر ۲ مگابایت باشد.')
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        setOperatorActionError('خواندن فایل انجام نشد. دوباره تلاش کنید.')
        return
      }

      const saved = onSendMessage(order.id, `${file.name} برای شما ارسال شد.`, 'operator', {
        name: file.name,
        type: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl: reader.result,
      })
      if (saved) {
        setOperatorActionNotice('مدرک در بخش دانلودهای کاربر قرار گرفت.')
      } else {
        setOperatorActionError('ذخیرهٔ مدرک انجام نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کنید.')
      }
    }
    reader.onerror = () => {
      console.error('Could not read the operator document.', reader.error)
      setOperatorActionError('خواندن فایل انجام نشد. دوباره تلاش کنید.')
    }
    reader.readAsDataURL(file)
  }

  const handleOfferService = (service: CatalogService) => {
    const categoryName = catalog.categories.find((category) => category.id === service.categoryId)?.name ?? 'خدمات'
    const item: CartItem = {
      serviceId: service.id,
      categoryName,
      name: service.name,
      description: service.description,
      price: service.price,
      quantity: 1,
    }
    if (onOfferAdditionalService(order.id, item)) {
      setServicePickerOpen(false)
      setOperatorActionError('')
      setOperatorActionNotice(`«${service.name}» برای پرداخت به چت اضافه شد.`)
    } else {
      setOperatorActionError('افزودن خدمت انجام نشد. دوباره تلاش کنید.')
    }
  }

  const handleStartAdditionalServicePayment = (serviceId: string) => {
    setPaymentNotice('')
    if (onStartAdditionalServicePayment(order.id, serviceId)) {
      setComposerError('')
      setPaymentNotice('فرآیند پرداخت آغاز شد؛ نتیجهٔ پرداخت آزمایشی را انتخاب کنید.')
    } else {
      setComposerError('شروع پرداخت انجام نشد. دوباره تلاش کنید.')
    }
  }

  const handleCompleteAdditionalServicePayment = (serviceId: string, successful: boolean) => {
    setPaymentNotice('')
    if (onCompleteAdditionalServicePayment(order.id, serviceId, successful)) {
      setComposerError('')
      setPaymentNotice(successful
        ? 'پرداخت موفق بود؛ گفتگو را همین‌جا ادامه دهید.'
        : 'پرداخت ناموفق بود. می‌توانید دوباره تلاش کنید.')
    } else {
      setComposerError('ثبت نتیجهٔ پرداخت انجام نشد. دوباره تلاش کنید.')
    }
  }

  const handleCloseDemoConversation = () => {
    setOperatorActionError('')
    if (onCloseDemoConversation(order.id)) {
      onClose()
    } else {
      setOperatorActionError('بستن گفتگو ثبت نشد. دوباره تلاش کنید.')
    }
  }

  const handleToggleDemoConversationDeferred = () => {
    const deferred = order.conversationStatus !== 'deferred'
    setOperatorActionError('')
    if (onDeferDemoConversation(order.id, deferred)) {
      onClose()
    } else {
      setComposerError(deferred ? 'موکول کردن گفتگو ثبت نشد. دوباره تلاش کنید.' : 'بازگرداندن گفتگو انجام نشد. دوباره تلاش کنید.')
    }
  }

  const handleSubmitOperatorRating = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setRatingError('')
    if (ratingStars < 1 || ratingStars > 5) {
      setRatingError('لطفاً امتیاز خود را از ۱ تا ۵ ستاره انتخاب کنید.')
      return
    }
    if (!onRateDemoConversation(order.id, {
      stars: ratingStars,
      reasons: ratingReasons,
      comment: ratingComment.trim(),
    })) {
      setRatingError('ثبت امتیاز انجام نشد. گفتگو قبلاً امتیازدهی شده یا ذخیره‌سازی در دسترس نیست.')
    }
  }

  const handleConfirmDemoOrderCancellation = () => {
    setCancellationError('')
    const refundAmount = onCancelDemoOrder(order.id)
    if (refundAmount === null) {
      setCancellationError('انصراف از خدمت ثبت نشد. دوباره تلاش کنید.')
      return
    }

    setCancellationWarningOpen(false)
    setCancellationNotice(`انصراف ثبت شد؛ ${formatPrice(refundAmount)} ریال به کیف پول آزمایشی شما برگشت داده شد.`)
  }

  const displayName = isOperatorView
    ? order.userName
    : isConnectingToOperator
      ? 'در حال اتصال به اپراتور'
      : order.operatorName
  const displayInitial = displayName.trim().charAt(0)
  const completedServices = [
    ...order.items.map((item, index) => ({ id: `order-${item.serviceId}-${index}`, item })),
    ...(order.additionalServices ?? [])
      .filter((service) => service.status === 'paid')
      .map((service) => ({ id: service.id, item: service.item })),
  ]

  return (
    <div className="demo-chat-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className={`demo-chat-dialog ${isOperatorView ? 'operator-chat-layout' : 'user-chat-layout'}`} role="dialog" aria-modal="true" aria-labelledby="demo-chat-title" onMouseDown={(event) => event.stopPropagation()}>
        <aside className="demo-chat-sidebar">
          {isOperatorView && <header className="demo-sidebar-header">امکانات و جزئیات</header>}
          {isOperatorView && (
            <>
              <div className="demo-sidebar-actions">
                <button type="button" onClick={() => operatorDocumentInputRef.current?.click()}><Icon name="paperclip" size={16} /> ارسال مدارک برای مشتری</button>
                <button type="button" onClick={() => { setOperatorActionError(''); setOperatorActionNotice(''); setServicePickerOpen(true) }}><Icon name="plus" size={16} /> خدمات اضافه</button>
              </div>
              <small className="demo-sidebar-action-hint">حداکثر حجم هر مدرک: ۲ مگابایت</small>
              {operatorActionError && <p className="demo-sidebar-action-error" role="alert">{operatorActionError}</p>}
              {operatorActionNotice && <p className="demo-sidebar-action-notice" role="status">{operatorActionNotice}</p>}
            </>
          )}
          <section className="demo-sidebar-section">
            <h3>جزئیات سفارش</h3>
            <ul className="demo-sidebar-services">
              {order.items.map((item) => (
                <li key={item.serviceId}>
                  <span>{item.name}</span>
                  <small>تعداد: {new Intl.NumberFormat('fa-IR').format(item.quantity)}</small>
                </li>
              ))}
            </ul>
          </section>
          <section className="demo-sidebar-section">
            <h3>{isOperatorView ? 'مشخصات فرد' : 'اطلاعات سفارش'}</h3>
            <dl className="demo-sidebar-details">
              {isOperatorView ? (
                <>
                  <div><dt>نام و نام خانوادگی</dt><dd>{order.userName}</dd></div>
                  <div><dt>شماره همراه</dt><dd>{demoUserPhone}</dd></div>
                  <div><dt>کد ملی</dt><dd>ثبت نشده</dd></div>
                  <div><dt>تاریخ تولد</dt><dd>ثبت نشده</dd></div>
                </>
              ) : (
                <>
                  <div><dt>کد سفارش</dt><dd>{order.id}</dd></div>
                  <div><dt>وضعیت</dt><dd>{order.status}</dd></div>
                  <div><dt>وضعیت گفتگو</dt><dd>{order.conversationStatus === 'closed' ? 'بسته شده' : 'باز'}</dd></div>
                  <div><dt>مبلغ</dt><dd>{formatPrice(order.totalPrice)} ریال</dd></div>
                  <div><dt>پرداخت</dt><dd>{paymentMethodLabel}</dd></div>
                  {(order.status === 'انصراف توسط کاربر' || order.status === 'لغو شده') && (
                    <>
                      <div><dt>خسارت کسرشده</dt><dd>{formatPrice(order.cancellationFee ?? 0)} ریال</dd></div>
                      <div><dt>بازگشت به کیف پول</dt><dd>{formatPrice(order.refundAmount ?? 0)} ریال</dd></div>
                    </>
                  )}
                </>
              )}
            </dl>
          </section>
          {!isOperatorView && order.conversationStatus === 'closed' && (
            <section className="demo-sidebar-section demo-sidebar-completed-services">
              <h3>خدمت‌های انجام‌شده</h3>
              <ul className="demo-sidebar-services">
                {completedServices.map(({ id, item }) => (
                  <li key={id}>
                    <span>{item.name}</span>
                    <small>تعداد: {new Intl.NumberFormat('fa-IR').format(item.quantity)}</small>
                  </li>
                ))}
              </ul>
            </section>
          )}
            {canInteract && role === 'user' && order.status === 'در حال انجام' && (
              <button type="button" className="demo-sidebar-cancel" onClick={() => {
                setCancellationError('')
                setCancellationWarningOpen(true)
              }}>انصراف از خدمت</button>
            )}
          {role === 'operator' && order.conversationStatus !== 'closed' && (
            <div className="demo-sidebar-conversation-actions">
              <button type="button" className="demo-sidebar-defer" onClick={handleToggleDemoConversationDeferred}>
                {order.conversationStatus === 'deferred' ? 'بازگرداندن به گفتگوهای جاری' : 'موکول کردن گفتگو'}
              </button>
              {order.conversationStatus !== 'deferred' && <button type="button" className="demo-sidebar-complete" onClick={handleCloseDemoConversation}>اتمام خدمت و بستن</button>}
            </div>
          )}
          {isOperatorView && order.conversationStatus === 'closed' && (
            <p className="demo-sidebar-closed">گفتگو بسته شده</p>
          )}
        </aside>
        <div className="demo-chat-main" onClick={(event) => {
          if (!(event.target instanceof Element) || !event.target.closest('.demo-chat-bubble')) setOpenMessageMenuId(null)
        }}>
          <header className="demo-chat-header">
            <div className="demo-chat-header-person">
              <span className="demo-chat-avatar">{displayInitial}</span>
              <div><h2 id="demo-chat-title">{displayName}</h2><p>{isOperatorView ? 'گفتگوی کاربر' : isConnectingToOperator ? 'در حال برقراری ارتباط' : 'اپراتور خدمات'}</p></div>
            </div>
            <button type="button" className="demo-chat-close" aria-label="بستن گفتگو" onClick={onClose}><Icon name="close" size={19} /></button>
          </header>
          {isReadOnly && (
            <>
              <div className="demo-chat-mobile-actions readonly">
                <button
                  type="button"
                  aria-expanded={mobileOrderDetailsOpen}
                  aria-controls="demo-mobile-order-details"
                  onClick={() => setMobileOrderDetailsOpen((open) => !open)}
                >{mobileOrderDetailsOpen ? 'بستن جزئیات سفارش' : 'جزئیات سفارش'}</button>
              </div>
              {mobileOrderDetailsOpen && (
                <section className="demo-chat-mobile-details" id="demo-mobile-order-details" aria-label="جزئیات سفارش">
                  <dl className="demo-sidebar-details">
                    <div><dt>کد سفارش</dt><dd>{order.id}</dd></div>
                    <div><dt>وضعیت</dt><dd>{order.status}</dd></div>
                    <div><dt>وضعیت گفتگو</dt><dd>{order.conversationStatus === 'closed' ? 'بسته شده' : 'باز'}</dd></div>
                    <div><dt>مبلغ</dt><dd>{formatPrice(order.totalPrice)} ریال</dd></div>
                    <div><dt>پرداخت</dt><dd>{paymentMethodLabel}</dd></div>
                    {(order.status === 'انصراف توسط کاربر' || order.status === 'لغو شده') && (
                      <>
                        <div><dt>خسارت کسرشده</dt><dd>{formatPrice(order.cancellationFee ?? 0)} ریال</dd></div>
                        <div><dt>بازگشت به کیف پول</dt><dd>{formatPrice(order.refundAmount ?? 0)} ریال</dd></div>
                      </>
                    )}
                  </dl>
                  {order.conversationStatus === 'closed' && (
                    <section className="demo-sidebar-section demo-sidebar-completed-services">
                      <h3>خدمت‌های انجام‌شده</h3>
                      <ul className="demo-sidebar-services">
                        {completedServices.map(({ id, item }) => (
                          <li key={id}>
                            <span>{item.name}</span>
                            <small>تعداد: {new Intl.NumberFormat('fa-IR').format(item.quantity)}</small>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}
                </section>
              )}
            </>
          )}
          {role === 'operator' && order.conversationStatus !== 'closed' && (
            <div className="demo-chat-mobile-operator-actions">
              <button type="button" className="demo-chat-mobile-defer" onClick={handleToggleDemoConversationDeferred}>
                {order.conversationStatus === 'deferred' ? 'بازگرداندن' : 'موکول کردن'}
              </button>
              {order.conversationStatus !== 'deferred' && <button type="button" className="demo-chat-mobile-complete" onClick={handleCloseDemoConversation}>اتمام خدمت و بستن</button>}
            </div>
          )}
          {canInteract && role === 'user' && order.status === 'در حال انجام' && (
            <div className="demo-chat-mobile-actions">
              <button type="button" className="cancel" onClick={() => {
                setCancellationError('')
                setCancellationWarningOpen(true)
              }}>انصراف از خدمت</button>
            </div>
          )}
          <div className="demo-chat-message-area" aria-live="polite" onClick={(event) => {
            if (event.target === event.currentTarget) setOpenMessageMenuId(null)
          }}>
            <div className="demo-chat-day-separator"><span>گفتگوی سفارش</span></div>
            {order.messages.length === 0 ? (
              <p className="demo-chat-empty">{isReadOnly
                ? 'هنوز پیامی در این گفتگو ثبت نشده است.'
                : isConnectingToOperator
                  ? 'پس از اتصال اپراتور، می‌توانید گفتگو را شروع کنید.'
                  : `گفتگوی شما با ${order.operatorName} آماده است. برای شروع پیام یا مدرک بفرستید.`}</p>
            ) : order.messages.map((message) => (
              <article
                className={`demo-chat-bubble ${message.senderRole === senderRole ? 'mine' : ''} ${openMessageMenuId === message.id ? 'menu-open' : ''}`}
                key={message.id}
                aria-label={`پیام ${message.senderName}`}
                onClick={isOperatorView ? () => setOpenMessageMenuId((openId) => openId === message.id ? null : message.id) : undefined}
              >
                {isOperatorView && (
                  <button
                    type="button"
                    className="demo-chat-message-menu-trigger"
                    aria-label={`گزینه‌های پیام ${message.senderName}`}
                    aria-haspopup="menu"
                    aria-expanded={openMessageMenuId === message.id}
                    onClick={(event) => {
                      event.stopPropagation()
                      setOpenMessageMenuId((openId) => openId === message.id ? null : message.id)
                    }}
                  ><Icon name="more" size={16} /></button>
                )}
                <strong>{message.senderName}</strong>
                {message.replyTo && (
                  <div className="demo-chat-reply-quote">
                    <strong>پاسخ به {message.replyTo.senderName}</strong>
                    <span>{message.replyTo.text}</span>
                  </div>
                )}
                {message.attachment && (
                  <div className="demo-chat-file">
                    <span><Icon name="receipt" size={19} /></span>
                    <div><b>{message.attachment.name}</b><small>{formatDemoFileSize(message.attachment.size)} · پیوست آزمایشی</small></div>
                  </div>
                )}
                {message.text && <p>{message.text}</p>}
                <time dateTime={message.createdAt}>{new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(message.createdAt))}</time>
                {isOperatorView && openMessageMenuId === message.id && (
                  <div className="demo-chat-message-menu" role="menu" aria-label="گزینه‌های پیام" onClick={(event) => event.stopPropagation()}>
                    <button type="button" role="menuitem" onClick={() => handleReplyToMessage(message)}>پاسخ</button>
                    {message.text && <button type="button" role="menuitem" onClick={() => { void handleCopyMessage(message) }}>کپی متن</button>}
                    {message.senderRole === senderRole && message.text && (
                      <button type="button" role="menuitem" onClick={() => handleEditMessage(message)}>ویرایش</button>
                    )}
                  </div>
                )}
              </article>
            ))}
            {messageActionNotice && <p className="demo-chat-action-notice" role="status">{messageActionNotice}</p>}
            {paymentNotice && <p className="demo-chat-action-notice" role="status">{paymentNotice}</p>}
            {composerError && <p className="demo-chat-action-error" role="alert">{composerError}</p>}
            {cancellationNotice && <p className="demo-chat-action-notice" role="status">{cancellationNotice}</p>}
          </div>
          {(order.additionalServices ?? []).length > 0 && (
            <section className="demo-chat-service-area" aria-label="خدمات اضافه">
              {(order.additionalServices ?? []).map((service) => (
                <article className="demo-chat-service-offer" key={service.id}>
                  <div>
                    <strong>{service.item.name}</strong>
                    <span>{service.item.categoryName} · {formatPrice(service.item.price * service.item.quantity)} ریال</span>
                  </div>
                  <div className="demo-chat-service-controls">
                    <span className={`demo-chat-service-status ${service.status}`}>وضعیت: {service.status === 'pending'
                      ? 'منتظر پرداخت'
                      : service.status === 'processing'
                        ? 'در حال انجام'
                        : service.status === 'paid'
                          ? 'پرداخت شد'
                          : service.status === 'failed'
                            ? 'پرداخت ناموفق'
                            : 'لغو شده'}</span>
                    {canInteract && role === 'user' && order.status === 'در حال انجام' && service.status === 'pending' && (
                      <button type="button" onClick={() => handleStartAdditionalServicePayment(service.id)}>پرداخت</button>
                    )}
                    {canInteract && role === 'user' && order.status === 'در حال انجام' && service.status === 'processing' && (
                      <div className="demo-chat-payment-actions">
                        <button type="button" onClick={() => handleCompleteAdditionalServicePayment(service.id, true)}>پرداخت موفق (آزمایشی)</button>
                        <button type="button" className="failed" onClick={() => handleCompleteAdditionalServicePayment(service.id, false)}>پرداخت ناموفق (آزمایشی)</button>
                      </div>
                    )}
                    {canInteract && role === 'user' && order.status === 'در حال انجام' && service.status === 'failed' && (
                      <button type="button" onClick={() => handleStartAdditionalServicePayment(service.id)}>تلاش مجدد</button>
                    )}
                  </div>
                </article>
              ))}
            </section>
          )}
          {isOperatorView && (replyingTo || editingMessageId) && (
            <div className="demo-chat-composer-context">
              <div>
                <strong>{editingMessageId ? 'در حال ویرایش پیام' : `پاسخ به ${replyingTo?.senderName ?? ''}`}</strong>
                <span>{editingMessageId
                  ? order.messages.find((message) => message.id === editingMessageId)?.text ?? draft
                  : replyingTo?.text || replyingTo?.attachment?.name || 'پیوست'}</span>
              </div>
              <button type="button" aria-label="لغو پاسخ یا ویرایش" onClick={() => {
                setReplyingTo(null)
                setEditingMessageId(null)
                setDraft('')
                setComposerError('')
              }}><Icon name="close" size={16} /></button>
            </div>
          )}
          {role === 'user' && order.conversationStatus === 'closed' && (
            <section className="demo-chat-rating" aria-labelledby="demo-chat-rating-title">
              {order.operatorRating ? (
                <div className="demo-chat-rating-saved" role="status">
                  <div>
                    <strong id="demo-chat-rating-title">ممنون از ثبت امتیاز شما</strong>
                    <span>امتیاز شما برای {order.operatorName}</span>
                  </div>
                  <div className="demo-chat-rating-stars saved" aria-label={`امتیاز شما ${order.operatorRating.stars} از ۵`}>
                    {[1, 2, 3, 4, 5].map((star) => <span key={star} className={star <= (order.operatorRating?.stars ?? 0) ? 'selected' : ''}>★</span>)}
                  </div>
                  {order.operatorRating.reasons.length > 0 && <p>{order.operatorRating.reasons.join('، ')}</p>}
                  {order.operatorRating.comment && <blockquote>{order.operatorRating.comment}</blockquote>}
                </div>
              ) : (
                <form onSubmit={handleSubmitOperatorRating}>
                  <div className="demo-chat-rating-heading">
                    <strong id="demo-chat-rating-title">از گفتگوی خود با {order.operatorName} راضی بودید؟</strong>
                    <span>امتیاز شما به بهبود کیفیت پشتیبانی کمک می‌کند.</span>
                  </div>
                  <div className="demo-chat-rating-stars" role="radiogroup" aria-label="امتیاز از یک تا پنج ستاره">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button key={star} type="button" role="radio" aria-checked={ratingStars === star} aria-label={`${star} از ۵ ستاره`} className={star <= ratingStars ? 'selected' : ''} onClick={() => {
                        setRatingStars(star)
                        setRatingError('')
                      }}>★</button>
                    ))}
                  </div>
                  <div className="demo-chat-rating-reasons" aria-label="دلیل امتیاز">
                    {operatorRatingReasonOptions.map((reason) => {
                      const selected = ratingReasons.includes(reason)
                      return <button key={reason} type="button" role="checkbox" aria-checked={selected} className={selected ? 'selected' : ''} onClick={() => setRatingReasons((current) => selected ? current.filter((item) => item !== reason) : [...current, reason])}>{reason}</button>
                    })}
                  </div>
                  <label className="demo-chat-rating-comment">
                    <span>نظر شما (اختیاری)</span>
                    <textarea value={ratingComment} maxLength={500} onChange={(event) => setRatingComment(event.currentTarget.value)} placeholder="اگر نکته‌ای دارید برای ما بنویسید..." />
                  </label>
                  {ratingError && <p className="demo-chat-rating-error" role="alert">{ratingError}</p>}
                  <button type="submit" className="demo-chat-rating-submit" disabled={ratingStars === 0}>ثبت امتیاز</button>
                </form>
              )}
            </section>
          )}
          {isReadOnly ? (
            <div className="demo-chat-readonly-notice" role="note">این گفتگو فقط برای نمایش است.</div>
          ) : <form className="demo-chat-composer" onSubmit={handleSubmit}>
            <input ref={fileInputRef} className="demo-chat-file-input" type="file" aria-label="انتخاب مدرک" onChange={handleFileChange} />
            {isOperatorView && <input ref={operatorDocumentInputRef} className="demo-chat-file-input" type="file" aria-label="انتخاب مدرک برای مشتری" onChange={handleOperatorDocumentChange} />}
            {isOperatorView ? (
              <div className={`demo-chat-mobile-tools ${mobileOperatorToolsOpen ? 'open' : ''}`}>
                <div className="demo-chat-mobile-tool-options" aria-hidden={!mobileOperatorToolsOpen}>
                  <button type="button" tabIndex={mobileOperatorToolsOpen ? 0 : -1} onClick={() => {
                    setMobileOperatorToolsOpen(false)
                    operatorDocumentInputRef.current?.click()
                  }}><Icon name="paperclip" size={16} /> ارسال مدارک</button>
                  <button type="button" tabIndex={mobileOperatorToolsOpen ? 0 : -1} onClick={() => {
                    setMobileOperatorToolsOpen(false)
                    setOperatorActionError('')
                    setOperatorActionNotice('')
                    setServicePickerOpen(true)
                  }}><Icon name="plus" size={16} /> افزودن خدمات</button>
                </div>
                <button
                  type="button"
                  className="demo-chat-mobile-tools-toggle"
                  aria-label={mobileOperatorToolsOpen ? 'بستن ابزارهای گفتگو' : 'باز کردن ابزارهای گفتگو'}
                  aria-expanded={mobileOperatorToolsOpen}
                  onClick={() => setMobileOperatorToolsOpen((open) => !open)}
                ><Icon name={mobileOperatorToolsOpen ? 'close' : 'plus'} size={19} /></button>
                <button type="button" className="demo-chat-attach" aria-label="پیوست مدرک" title="پیوست مدرک" onClick={() => fileInputRef.current?.click()}><Icon name="paperclip" size={20} /></button>
              </div>
            ) : (
              <button type="button" className="demo-chat-attach" aria-label="پیوست مدرک" title="پیوست مدرک" onClick={() => fileInputRef.current?.click()}><Icon name="paperclip" size={20} /></button>
            )}
            <input ref={messageInputRef} aria-label="پیام شما" value={draft} onChange={(event) => setDraft(event.currentTarget.value)} placeholder={editingMessageId ? 'متن پیام را ویرایش کنید...' : replyingTo ? 'پاسخ خود را بنویس...' : 'پیام بنویس...'} />
            <button className="demo-chat-send" type="submit" disabled={!draft.trim()} aria-label={editingMessageId ? 'ذخیرهٔ ویرایش پیام' : 'ارسال پیام'}><Icon name="arrow" size={17} /></button>
          </form>}
        </div>
        {servicePickerOpen && (
          <div className="demo-service-picker-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setServicePickerOpen(false)
          }}>
            <section className="demo-service-picker" role="dialog" aria-modal="true" aria-labelledby="demo-service-picker-title" onMouseDown={(event) => event.stopPropagation()}>
              <header>
                <h2 id="demo-service-picker-title">افزودن خدمات به گفتگو</h2>
                <button type="button" aria-label="بستن فهرست خدمات" onClick={() => setServicePickerOpen(false)}><Icon name="close" size={18} /></button>
              </header>
              {catalog.services.length === 0 ? (
                <p className="demo-service-picker-empty">خدمتی برای افزودن وجود ندارد.</p>
              ) : (
                <div className="demo-service-picker-list">
                  {catalog.services.map((service) => (
                    <article key={service.id}>
                      <div><strong>{service.name}</strong><small>{catalog.categories.find((category) => category.id === service.categoryId)?.name ?? 'خدمات'}</small><p>{service.description}</p></div>
                      <strong>{formatPrice(service.price)} ریال</strong>
                      <button type="button" onClick={() => handleOfferService(service)}>افزودن به گفتگو</button>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
        {cancellationWarningOpen && (
          <div className="demo-cancel-warning-backdrop" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setCancellationWarningOpen(false)
          }}>
            <section className="demo-cancel-warning" role="alertdialog" aria-modal="true" aria-labelledby="demo-cancel-warning-title" aria-describedby="demo-cancel-warning-message" onMouseDown={(event) => event.stopPropagation()}>
              <h2 id="demo-cancel-warning-title">هشدار انصراف از خدمت</h2>
              <p id="demo-cancel-warning-message">در صورت انصراف از خدمت، ۲۵٪ از مبلغ پرداختی بابت خسارت کسر می‌شود و مابقی وجه به کیف پول شما بازگردانده خواهد شد.</p>
              {cancellationError && <p className="demo-chat-action-error" role="alert">{cancellationError}</p>}
              <div>
                <button type="button" className="demo-cancel-continue" autoFocus onClick={() => setCancellationWarningOpen(false)}>ادامه می‌دم</button>
                <button type="button" className="demo-cancel-confirm" onClick={handleConfirmDemoOrderCancellation}>انصراف از انجام</button>
              </div>
            </section>
          </div>
        )}
        {incomingAlert && role === 'operator' && (
          <DemoIncomingOrderAlert customerName={order.userName} onStop={onStopIncomingAlert} />
        )}
        {showConnectionNotice && (
          <div className="demo-operator-connection-backdrop" role="dialog" aria-modal="true" aria-labelledby="demo-operator-connection-title" aria-live="polite">
            <section className="demo-operator-connection-notice">
              <span className={`demo-operator-connection-icon ${isConnectingToOperator ? 'connecting' : 'connected'}`}>
                {isConnectingToOperator ? <i aria-hidden="true" /> : <Icon name="check" size={24} />}
              </span>
              <h2 id="demo-operator-connection-title">{isConnectingToOperator ? 'در حال اتصال به اپراتور' : 'اپراتور به گفتگو پیوست'}</h2>
              <p>{isConnectingToOperator
                ? 'لطفاً تا پاسخ‌گویی اپراتور منتظر بمانید.'
                : `${order.operatorName} اکنون آمادهٔ پاسخ‌گویی است.`}</p>
              {!isConnectingToOperator && (
                <button type="button" className="demo-operator-connection-start" autoFocus onClick={() => setConnectionNoticeDismissed(true)}>شروع گفتگو</button>
              )}
            </section>
          </div>
        )}
      </section>
    </div>
  )
}

function PanelPage({
  page,
  role,
  profileImage,
  onProfileImageChange,
  search,
  catalog,
  events,
  siteStyle,
  setSiteStyle,
  colleagueChatSettings,
  onSaveColleagueChatSettings,
  supportPageCode,
  onSaveSupportPageCode,
  onPreviewSupport,
  onOpenGoftinoSupport,
  socialNetworks,
  socialNetworksRevision,
  onSaveSocialNetworks,
  contactInfo,
  contactInfoRevision,
  onSaveContactInfo,
  printSettings,
  onSavePrintSettings,
  addCategory,
  addService,
  updateCategory,
  deleteCategory,
  updateService,
  deleteService,
  addEvent,
  deleteEvent,
  demoOrders,
  demoPrintOrders,
  onGetDemoPrintOrderFile,
  onUpdateDemoPrintOrderStatus,
  activeDemoOrderId,
  operatorAlertOrderId,
  onStopOperatorAlert,
  onOpenDemoOrder,
  onSendDemoMessage,
  onEditDemoMessage,
  onOfferAdditionalService,
  onStartAdditionalServicePayment,
  onCompleteAdditionalServicePayment,
  onCloseDemoConversation,
  onDeferDemoConversation,
  onRateDemoConversation,
  onCancelDemoOrder,
  walletBalance,
  operatorIds,
  adminOperators,
  setAdminOperators,
  blockedServicesByOperator,
  onSaveOperatorBlockedServices,
}: {
  page: string
  role: Role
  profileImage: string
  onProfileImageChange: (image: string | null) => boolean
  search: string
  catalog: ServiceCatalogData
  events: AppEvent[]
  siteStyle: SiteStyle
  setSiteStyle: (siteStyle: SiteStyle) => void
  colleagueChatSettings: ColleagueChatSettings
  onSaveColleagueChatSettings: (settings: ColleagueChatSettings) => boolean | Promise<boolean>
  supportPageCode: string
  onSaveSupportPageCode: (code: string) => boolean | Promise<boolean>
  onPreviewSupport: () => void
  onOpenGoftinoSupport: () => void
  socialNetworks: SocialNetwork[]
  socialNetworksRevision: number
  onSaveSocialNetworks: (networks: SocialNetwork[]) => boolean | Promise<boolean>
  contactInfo: ContactInfo
  contactInfoRevision: number
  onSaveContactInfo: (info: ContactInfo) => boolean | Promise<boolean>
  printSettings: PrintSettings
  onSavePrintSettings: (settings: PrintSettings) => boolean | Promise<boolean>
  addCategory: (category: CatalogCategory) => Promise<CatalogCategory>
  addService: (service: CatalogService) => Promise<void>
  updateCategory: (category: CatalogCategory) => Promise<void>
  deleteCategory: (categoryId: string) => Promise<void>
  updateService: (service: CatalogService) => Promise<void>
  deleteService: (serviceId: string) => Promise<void>
  addEvent: (event: AppEvent) => Promise<void>
  deleteEvent: (eventId: string) => Promise<void>
  demoOrders: DemoOrder[]
  demoPrintOrders: DemoPrintOrder[]
  onGetDemoPrintOrderFile: (orderId: string) => Promise<Blob[] | null>
  onUpdateDemoPrintOrderStatus: (orderId: string, status: DemoPrintOrderStatus) => string | null
  activeDemoOrderId: string | null
  operatorAlertOrderId: string | null
  onStopOperatorAlert: () => boolean
  onOpenDemoOrder: (orderId: string | null) => void
  onSendDemoMessage: (orderId: string, text: string, senderRole: 'user' | 'operator', attachment?: DemoAttachment, replyTo?: DemoMessageReply) => boolean
  onEditDemoMessage: (orderId: string, messageId: string, text: string, senderRole: 'user' | 'operator') => boolean
  onOfferAdditionalService: (orderId: string, item: CartItem) => boolean
  onStartAdditionalServicePayment: (orderId: string, serviceId: string) => boolean
  onCompleteAdditionalServicePayment: (orderId: string, serviceId: string, successful: boolean) => boolean
  onCloseDemoConversation: (orderId: string) => boolean
  onDeferDemoConversation: (orderId: string, deferred: boolean) => boolean
  onRateDemoConversation: (orderId: string, rating: Omit<DemoOperatorRating, 'createdAt'>) => boolean
  onCancelDemoOrder: (orderId: string) => number | null
  walletBalance: number
  operatorIds: string[]
  adminOperators: AdminUser[]
  setAdminOperators: Dispatch<SetStateAction<AdminUser[]>>
  blockedServicesByOperator: OperatorBlockedServices
  onSaveOperatorBlockedServices: (blockedServices: OperatorBlockedServices) => boolean
}) {
  const [adminSettingsSection, setAdminSettingsSection] = useState<AdminSettingsSection>('profile')
  const [adminUsers, setAdminUsers] = useState(() => loadAdminPeople(adminUsersStorageKey, 'admin users'))
  const [adminManagers, setAdminManagers] = useState(() => loadAdminPeople(adminManagersStorageKey, 'admin managers'))
  const [operatorServiceAccessDialogOpen, setOperatorServiceAccessDialogOpen] = useState(false)
  const [addAdminPersonDialogOpen, setAddAdminPersonDialogOpen] = useState(false)
  const [editingAdminPerson, setEditingAdminPerson] = useState<AdminUser | null>(null)
  const [pendingDeleteAdminPerson, setPendingDeleteAdminPerson] = useState<AdminUser | null>(null)
  const [reportingAdminPerson, setReportingAdminPerson] = useState<AdminUser | null>(null)
  const [adminPeopleActionError, setAdminPeopleActionError] = useState('')
  const [openAdminUserMenuId, setOpenAdminUserMenuId] = useState<string | null>(null)
  const adminUserMenuButtonRef = useRef<HTMLButtonElement | null>(null)
  const [adminUserMenuPosition, setAdminUserMenuPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null)
  const [selectedAdminPersonDetails, setSelectedAdminPersonDetails] = useState<AdminUser | null>(null)
  const [openDemoPrintOrderMenuId, setOpenDemoPrintOrderMenuId] = useState<string | null>(null)
  const demoPrintOrderMenuButtonRef = useRef<HTMLButtonElement | null>(null)
  const [demoPrintOrderMenuPosition, setDemoPrintOrderMenuPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null)
  const [openAdminServiceOrderMenuId, setOpenAdminServiceOrderMenuId] = useState<string | null>(null)
  const adminServiceOrderMenuButtonRef = useRef<HTMLButtonElement | null>(null)
  const [adminServiceOrderMenuPosition, setAdminServiceOrderMenuPosition] = useState<{ top: number; left: number; maxHeight: number } | null>(null)
  const [selectedAdminServiceOrder, setSelectedAdminServiceOrder] = useState<DemoOrder | null>(null)
  const [selectedDemoPrintOrder, setSelectedDemoPrintOrder] = useState<DemoPrintOrder | null>(null)
  const [selectedDemoPrintTrackingOrder, setSelectedDemoPrintTrackingOrder] = useState<DemoPrintOrder | null>(null)
  const [demoPrintOrderDownloadUrl, setDemoPrintOrderDownloadUrl] = useState<{ name: string; url: string }[] | null>(null)
  const [isLoadingDemoPrintOrderFile, setIsLoadingDemoPrintOrderFile] = useState(false)
  const [demoPrintOrderDownloadError, setDemoPrintOrderDownloadError] = useState('')
  const [selectedDemoPrintOrderStatusOrder, setSelectedDemoPrintOrderStatusOrder] = useState<DemoPrintOrder | null>(null)
  const [demoPrintOrderStatusSelection, setDemoPrintOrderStatusSelection] = useState('')
  const [demoPrintOrderStatusError, setDemoPrintOrderStatusError] = useState('')

  const saveDemoPrintOrderStatus = () => {
    if (!selectedDemoPrintOrderStatusOrder) {
      throw new Error('No print order is selected for a status update.')
    }

    const status = demoPrintOrderStatuses.find((option) => option === demoPrintOrderStatusSelection)
    if (!status) {
      setDemoPrintOrderStatusError('لطفاً یک وضعیت معتبر برای سفارش انتخاب کنید.')
      return
    }

    const error = onUpdateDemoPrintOrderStatus(selectedDemoPrintOrderStatusOrder.id, status)
    if (error) {
      setDemoPrintOrderStatusError(error)
      return
    }

    setSelectedDemoPrintOrderStatusOrder(null)
    setDemoPrintOrderStatusError('')
  }

  useEffect(() => {
    if (!openAdminUserMenuId) return

    const closeMenuOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.admin-user-actions, .admin-user-menu')) return
      setOpenAdminUserMenuId(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenAdminUserMenuId(null)
    }
    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openAdminUserMenuId])

  useLayoutEffect(() => {
    if (!openAdminUserMenuId) return

    const updateMenuPosition = () => {
      const button = adminUserMenuButtonRef.current
      if (!button) return
      const actions = button.parentElement
      if (!actions) throw new Error('Could not find the admin user actions container.')
      const buttonRect = button.getBoundingClientRect()
      const actionsRect = actions.getBoundingClientRect()
      const menuHeight = 144
      const top = window.innerHeight - buttonRect.bottom < menuHeight + 8
        ? Math.max(8, buttonRect.top - menuHeight - 6)
        : buttonRect.bottom + 6
      setAdminUserMenuPosition({
        top,
        left: Math.max(8, Math.min(actionsRect.left, window.innerWidth - 162)),
        maxHeight: Math.max(80, window.innerHeight - top - 8),
      })
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)
    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [openAdminUserMenuId])

  useEffect(() => {
    if (!selectedAdminPersonDetails) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedAdminPersonDetails(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedAdminPersonDetails])

  useEffect(() => {
    if (!openDemoPrintOrderMenuId) return

    const closeMenuOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.demo-print-order-actions, .demo-print-order-menu')) return
      setOpenDemoPrintOrderMenuId(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenDemoPrintOrderMenuId(null)
    }
    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openDemoPrintOrderMenuId])

  useEffect(() => {
    if (!openAdminServiceOrderMenuId) return

    const closeMenuOnOutsideClick = (event: PointerEvent) => {
      if (!(event.target instanceof Element) || event.target.closest('.admin-service-order-actions, .admin-service-order-menu')) return
      setOpenAdminServiceOrderMenuId(null)
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenAdminServiceOrderMenuId(null)
    }
    document.addEventListener('pointerdown', closeMenuOnOutsideClick)
    window.addEventListener('keydown', closeOnEscape)
    return () => {
      document.removeEventListener('pointerdown', closeMenuOnOutsideClick)
      window.removeEventListener('keydown', closeOnEscape)
    }
  }, [openAdminServiceOrderMenuId])

  useLayoutEffect(() => {
    if (!openAdminServiceOrderMenuId) return

    const updateMenuPosition = () => {
      const button = adminServiceOrderMenuButtonRef.current
      if (!button) return
      const actions = button.parentElement
      if (!actions) throw new Error('Could not find the admin service order actions container.')
      const buttonRect = button.getBoundingClientRect()
      const actionsRect = actions.getBoundingClientRect()
      const menuHeight = 48
      const top = window.innerHeight - buttonRect.bottom < menuHeight + 8
        ? Math.max(8, buttonRect.top - menuHeight - 6)
        : buttonRect.bottom + 6
      setAdminServiceOrderMenuPosition({
        top,
        left: Math.max(8, Math.min(actionsRect.left, window.innerWidth - 162)),
        maxHeight: Math.max(80, window.innerHeight - top - 8),
      })
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)
    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [openAdminServiceOrderMenuId])

  useEffect(() => {
    if (!selectedAdminServiceOrder) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedAdminServiceOrder(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedAdminServiceOrder])

  useLayoutEffect(() => {
    if (!openDemoPrintOrderMenuId) return

    const updateMenuPosition = () => {
      const button = demoPrintOrderMenuButtonRef.current
      if (!button) return
      const actions = button.parentElement
      if (!actions) throw new Error('Could not find the print order actions container.')
      const buttonRect = button.getBoundingClientRect()
      const actionsRect = actions.getBoundingClientRect()
      const top = buttonRect.bottom + 6
      setDemoPrintOrderMenuPosition({
        top,
        left: Math.max(8, Math.min(actionsRect.left, window.innerWidth - 162)),
        maxHeight: Math.max(80, window.innerHeight - top - 8),
      })
    }

    updateMenuPosition()
    window.addEventListener('resize', updateMenuPosition)
    window.addEventListener('scroll', updateMenuPosition, true)
    return () => {
      window.removeEventListener('resize', updateMenuPosition)
      window.removeEventListener('scroll', updateMenuPosition, true)
    }
  }, [openDemoPrintOrderMenuId])

  useEffect(() => {
    if (!selectedDemoPrintOrder) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedDemoPrintOrder(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedDemoPrintOrder])

  useEffect(() => {
    if (!selectedDemoPrintTrackingOrder) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedDemoPrintTrackingOrder(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedDemoPrintTrackingOrder])

  useEffect(() => {
    if (!selectedDemoPrintOrderStatusOrder) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelectedDemoPrintOrderStatusOrder(null)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedDemoPrintOrderStatusOrder])

  useEffect(() => {
    if (role !== 'admin' || !selectedDemoPrintOrder) return

    let active = true
    let downloadUrls: string[] = []
    onGetDemoPrintOrderFile(selectedDemoPrintOrder.id)
      .then((files) => {
        if (!active) return
        if (!files || files.length === 0) {
          setDemoPrintOrderDownloadError('فایل‌های این سفارش در مرورگر موجود نیستند. سفارش‌های قدیمی‌تر از ذخیره‌سازی فایل، فایل دانلودی ندارند.')
          return
        }
        if (files.length !== selectedDemoPrintOrder.files.length) {
          setDemoPrintOrderDownloadError('تعداد فایل‌های ذخیره‌شده با اطلاعات سفارش مطابقت ندارد.')
          return
        }

        const downloadItems = files.map((file, index) => {
          const url = URL.createObjectURL(file)
          downloadUrls.push(url)
          return { name: selectedDemoPrintOrder.files[index].name, url }
        })
        setDemoPrintOrderDownloadUrl(downloadItems)
      })
      .catch((error: unknown) => {
        console.error('Could not load the demo print order files for download.', error)
        if (active) setDemoPrintOrderDownloadError('آماده‌سازی فایل‌های سفارش برای دانلود انجام نشد. دوباره تلاش کن.')
      })
      .finally(() => {
        if (active) setIsLoadingDemoPrintOrderFile(false)
      })

    return () => {
      active = false
      downloadUrls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [role, selectedDemoPrintOrder, onGetDemoPrintOrderFile])

  const isAdminUsersPage = role === 'admin' && page === 'کاربران'
  const isAdminOperatorsPage = role === 'admin' && page === 'اپراتورها'
  const isAdminManagersPage = role === 'admin' && page === 'مدیران'
  const isAdminPeoplePage = isAdminUsersPage || isAdminOperatorsPage || isAdminManagersPage
  const operatorsForAssignment = adminOperators.length > 0 ? adminOperators : demoOperators
  const adminPersonLabel = isAdminUsersPage ? 'کاربر' : isAdminOperatorsPage ? 'اپراتور' : 'مدیر'
  const adminPersonPlural = isAdminUsersPage ? 'کاربران' : isAdminOperatorsPage ? 'اپراتورها' : 'مدیران'
  const adminPeopleStorageKey = isAdminUsersPage ? adminUsersStorageKey : isAdminOperatorsPage ? adminOperatorsStorageKey : adminManagersStorageKey
  const adminPeople = isAdminUsersPage ? adminUsers : isAdminOperatorsPage ? adminOperators : adminManagers
  const setAdminPeople = isAdminUsersPage ? setAdminUsers : isAdminOperatorsPage ? setAdminOperators : setAdminManagers
  const pageDescriptions: Record<string, string> = {
    'کیف پول': 'موجودی و تراکنش‌های حساب خود را مدیریت کنید.',
    'مدیران': 'مدیران پنل را تعریف و اطلاعات آن‌ها را مدیریت کنید.',
    'کاربران': 'فهرست اعضا و وضعیت حساب‌های کافی‌نت ایکس.',
    'اپراتورها': 'مدیریت تیم پشتیبانی و اپراتورهای آنلاین.',
    'گفتگوها': 'پیام‌های تازه را بررسی و به گفتگوها پاسخ دهید.',
    'چت همکاران': 'گفتگوی گروهی همکاران و پیام خصوصی اپراتورها با مدیر سایت.',
    'فیش حقوقی': 'فیش‌های حقوقی و دریافتی‌های خود را مشاهده کنید.',
    'درخواست مرخصی': 'درخواست مرخصی ثبت کنید و وضعیت آن را پیگیری کنید.',
    'قرارداد': 'اطلاعات و وضعیت قرارداد خود را مشاهده کنید.',
    'گزارشات': 'گزارش عملکرد و آمار سایت را بررسی کنید.',
    'پشتیبانی آنلاین': 'از اینجا می‌توانید با تیم پشتیبانی گفت‌وگو کنید.',
    'دستیار هوش مصنوعی': 'راهنمای هوشمند کافی‌نت ایکس.',
    'تنظیمات': 'تنظیمات حساب و ترجیحات پنل را تغییر دهید.',
    'سفارشات انجام‌شده': 'فهرست سفارش‌هایی که با موفقیت تکمیل شده‌اند.',
    'سفارشات': role === 'admin' ? 'پیگیری سفارش‌های خدمات ثبت‌شده توسط کاربران.' : 'وضعیت و جزئیات سفارش‌های خود را پیگیری کنید.',
    'سفارشات چاپ': role === 'admin' ? 'بررسی سفارش‌های چاپ و تکثیر کاربران.' : 'پیگیری سفارش‌های چاپ و تکثیر ثبت‌شده.',
    'دانلودها': 'فایل‌های آمادهٔ سفارش‌های شما در این بخش قرار می‌گیرند.',
    'حساب من': 'اطلاعات شخصی و تنظیمات حساب کاربری.',
    'تنظیمات ظاهری': 'ظاهر سایت را مطابق سلیقهٔ خود انتخاب کنید.',
  }
  const list = orders
  const searchQuery = search.trim().toLocaleLowerCase()
  const matching = list.filter((item) => `${item.id} ${item.service} ${item.status}`.includes(search.trim()))
  const userDemoOrders = demoOrders.filter((order) => role === 'user' && order.userId === demoUserId)
  const matchingUserDemoOrders = userDemoOrders.filter((order) => (
    `${order.id} ${order.status} ${order.items.map((item) => item.name).join(' ')}`
      .toLocaleLowerCase()
      .includes(searchQuery)
  ))
  const matchingAdminServiceOrders = demoOrders.filter((order) => (
    `${order.id} ${order.userName} ${order.items.map((item) => item.name).join(' ')} ${order.status}`
      .toLocaleLowerCase()
      .includes(searchQuery)
  ))
  const visibleDemoPrintOrders = demoPrintOrders.filter((order) => role === 'admin'
    || (role === 'user' && order.userId === demoUserId))
  const demoPrintOrderNumberById = new Map(
    [...visibleDemoPrintOrders]
      .sort((left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt))
      .map((order, index) => [order.id, index + 1] as const),
  )
  const matchingDemoPrintOrders = visibleDemoPrintOrders.filter((order) => (
    `${order.id} ${order.userName} ${formatPersianDateTime(order.createdAt)} ${order.status}`
      .toLocaleLowerCase()
      .includes(searchQuery)
  ))
  const selectedDemoPrintTrackingStep = selectedDemoPrintTrackingOrder
    ? demoPrintOrderTrackingStepByStatus[selectedDemoPrintTrackingOrder.status]
    : undefined
  const visibleDemoOrders = demoOrders.filter((order) => !order.parentOrderId && (role === 'operator'
    ? operatorIds.includes(order.operatorId)
    : role === 'user'
      ? order.userId === demoUserId
      : true))
  const downloadableDemoFiles = role === 'user'
    ? demoOrders.flatMap((order) => order.userId === demoUserId
      ? order.messages.flatMap((message) => {
          const attachment = message.attachment
          return message.senderRole === 'operator' && attachment?.dataUrl
            ? [{ id: message.id, orderId: order.id, name: attachment.name, size: attachment.size, dataUrl: attachment.dataUrl }]
            : []
        })
      : [])
    : []
  const selectedDemoOrder = visibleDemoOrders.find((order) => order.id === activeDemoOrderId) ?? null
  const activeDemoOrder = selectedDemoOrder
  const matchingAdminPeople = adminPeople.filter((person) => `${person.fullName} ${person.phone} ${person.nationalCode} ${person.email ?? ''} ${person.address ?? ''} ${person.postalCode ?? ''}`.includes(search.trim()))
  const persistAdminPeople = (nextPeople: AdminUser[], errorMessage: string): boolean => {
    try {
      localStorage.setItem(adminPeopleStorageKey, JSON.stringify(nextPeople))
    } catch (error) {
      console.error(`Could not save ${adminPersonLabel}s.`, error)
      setAdminPeopleActionError(errorMessage)
      return false
    }

    setAdminPeople(nextPeople)
    setAdminPeopleActionError('')
    return true
  }
  const handleCreateAdminPerson = (person: NewAdminUser): string | null => {
    const nationalCode = normalizeDigits(person.nationalCode)
    if (adminPeople.some((existingPerson) => normalizeDigits(existingPerson.nationalCode) === nationalCode)) {
      return 'این کد ملی قبلاً ثبت شده است.'
    }

    const nextPeople = [{
      ...person,
      id: createAdminUserId(),
      nationalCode: toPersianDigits(nationalCode),
      isOnline: false,
    }, ...adminPeople]

    if (!persistAdminPeople(nextPeople, `ذخیرهٔ ${adminPersonLabel} انجام نشد. دوباره تلاش کنید.`)) {
      return `ذخیرهٔ ${adminPersonLabel} انجام نشد. دوباره تلاش کنید.`
    }
    return null
  }
  const handleUpdateAdminPerson = (personId: string, person: NewAdminUser): string | null => {
    const nationalCode = normalizeDigits(person.nationalCode)
    if (adminPeople.some((existingPerson) => existingPerson.id !== personId && normalizeDigits(existingPerson.nationalCode) === nationalCode)) {
      return `این کد ملی قبلاً برای ${adminPersonLabel} دیگری ثبت شده است.`
    }
    if (!adminPeople.some((existingPerson) => existingPerson.id === personId)) return `${adminPersonLabel} موردنظر پیدا نشد.`

    const nextPeople = adminPeople.map((existingPerson) => existingPerson.id === personId
      ? { ...existingPerson, ...person, nationalCode: toPersianDigits(nationalCode) }
      : existingPerson)
    if (!persistAdminPeople(nextPeople, `ذخیرهٔ تغییرات ${adminPersonLabel} انجام نشد. دوباره تلاش کنید.`)) {
      return `ذخیرهٔ تغییرات ${adminPersonLabel} انجام نشد. دوباره تلاش کنید.`
    }
    return null
  }
  const handleConfirmDeleteAdminPerson = () => {
    if (!pendingDeleteAdminPerson) return
    const nextPeople = adminPeople.filter((person) => person.id !== pendingDeleteAdminPerson.id)
    if (persistAdminPeople(nextPeople, `حذف ${adminPersonLabel} انجام نشد. دوباره تلاش کنید.`)) {
      setPendingDeleteAdminPerson(null)
    }
  }

  return (
    <>
      {page !== 'کیف پول' && (
        <div className="welcome-row section-welcome">
          <div>
            <div className="eyebrow"><span className="eyebrow-dot" /> پنل {roleLabels[role]}</div>
            <h1>{page}</h1>
            <p>{pageDescriptions[page] ?? 'خلاصهٔ فعالیت‌ها و اطلاعات حساب شما.'}</p>
          </div>
          <div className="section-welcome-actions">
            {isAdminOperatorsPage && (
              <button
                className="operator-access-trigger"
                type="button"
                aria-haspopup="dialog"
                onClick={() => setOperatorServiceAccessDialogOpen(true)}
              >
                <Icon name="lock" size={16} />
                دسترسی اپراتورها به خدمات
              </button>
            )}
            {page !== 'دانلودها' && page !== 'تنظیمات' && page !== 'تنظیمات ظاهری' && page !== 'گفتگوها' && page !== 'چت همکاران' && page !== 'گزارشات' && page !== 'فیش حقوقی' && page !== 'درخواست مرخصی' && page !== 'قرارداد' && page !== 'سفارشات' && page !== 'سفارشات چاپ' && (
              <button className="primary-button" type="button" onClick={isAdminPeoplePage ? () => { setAdminPeopleActionError(''); setAddAdminPersonDialogOpen(true) } : undefined}>
                <Icon name="plus" size={17} />{isAdminPeoplePage ? `افزودن ${adminPersonLabel} جدید` : 'افزودن مورد جدید'}
              </button>
            )}
          </div>
        </div>
      )}
      {page === 'تنظیمات' && role === 'admin' ? (
        <AdminSettingsPage
          section={adminSettingsSection}
          setSection={setAdminSettingsSection}
          siteStyle={siteStyle}
          setSiteStyle={setSiteStyle}
          colleagueChatSettings={colleagueChatSettings}
          onSaveColleagueChatSettings={onSaveColleagueChatSettings}
          supportPageCode={supportPageCode}
          onSaveSupportPageCode={onSaveSupportPageCode}
          onPreviewSupport={onPreviewSupport}
          onOpenGoftinoSupport={onOpenGoftinoSupport}
          socialNetworks={socialNetworks}
          socialNetworksRevision={socialNetworksRevision}
          onSaveSocialNetworks={onSaveSocialNetworks}
          contactInfo={contactInfo}
          contactInfoRevision={contactInfoRevision}
          onSaveContactInfo={onSaveContactInfo}
          printSettings={printSettings}
          onSavePrintSettings={onSavePrintSettings}
          role={role}
          profileImage={profileImage}
          onProfileImageChange={onProfileImageChange}
          catalog={catalog}
          events={events}
          addCategory={addCategory}
          addService={addService}
          updateCategory={updateCategory}
          deleteCategory={deleteCategory}
          updateService={updateService}
          deleteService={deleteService}
          addEvent={addEvent}
          deleteEvent={deleteEvent}
        />
      ) : page === 'تنظیمات' || page === 'حساب من' ? (
        <div className="settings-stack">
          <ProfileSettings role={role} avatarImage={profileImage} onAvatarChange={onProfileImageChange} />
        </div>
      ) : page === 'تنظیمات ظاهری' ? (
        <AppearanceSettings siteStyle={siteStyle} setSiteStyle={setSiteStyle} />
      ) : page === 'کیف پول' ? (
        <SectionPage section="کیف پول" role={role} walletBalance={walletBalance} contactInfo={contactInfo} />
      ) : page === 'گفتگوها' ? (
        <DemoConversationPage
          role={role}
          search={search}
          orders={visibleDemoOrders}
          activeOrder={activeDemoOrder}
          operatorAlertOrderId={operatorAlertOrderId}
          onStopOperatorAlert={onStopOperatorAlert}
          onOpenOrder={onOpenDemoOrder}
          onSendMessage={onSendDemoMessage}
          onEditMessage={onEditDemoMessage}
          catalog={catalog}
          onOfferAdditionalService={onOfferAdditionalService}
          onStartAdditionalServicePayment={onStartAdditionalServicePayment}
          onCompleteAdditionalServicePayment={onCompleteAdditionalServicePayment}
          onCloseDemoConversation={onCloseDemoConversation}
          onDeferDemoConversation={onDeferDemoConversation}
          onRateDemoConversation={onRateDemoConversation}
          onCancelDemoOrder={onCancelDemoOrder}
        />
      ) : page === 'چت همکاران' ? colleagueChatSettings.enabled ? (
        <ColleagueChatPage role={role} settings={colleagueChatSettings} />
      ) : (
        <AdminSettingsNoticePage
          icon="chat"
          title="چت همکاران غیرفعال است"
          description="مدیر سایت دسترسی چت همکاران را غیرفعال کرده است."
          notice="برای فعال‌سازی دوباره، مدیر سایت باید این قابلیت را از تنظیمات مدیریت روشن کند."
        />
      ) : page === 'فیش حقوقی' && role === 'operator' ? (
        <OperatorPayslipPage />
      ) : page === 'درخواست مرخصی' && role === 'operator' ? (
        <OperatorLeaveRequestsPage />
      ) : page === 'قرارداد' && role === 'operator' ? (
        <AdminSettingsNoticePage
          icon="receipt"
          title="قرارداد"
          description="اطلاعات و وضعیت قرارداد خود را مشاهده کنید."
          notice="اطلاعات قرارداد شما در این بخش نمایش داده می‌شود."
        />
      ) : page === 'گزارشات' && role === 'admin' ? (
        <AdminReportsPage />
      ) : page === 'پشتیبانی آنلاین' ? (
        <SandboxedSupportChat source={supportPageCode} />
      ) : page === 'دستیار هوش مصنوعی' ? (
        <AdminSettingsNoticePage
          icon="sparkle"
          title="دستیار هوش مصنوعی"
          description="راهنمای هوشمند برای پاسخ به پرسش‌های شما."
          notice="دستیار هوش مصنوعی هنوز به سرویس پاسخ‌گویی متصل نشده است."
        />
      ) : page === 'سفارشات چاپ' ? (
        <section className="panel orders-panel panel-list">
          <div className="panel-heading">
            <div>
              <h2>سفارشات چاپ</h2>
              <p>{new Intl.NumberFormat('fa-IR').format(matchingDemoPrintOrders.length)} سفارش برای نمایش</p>
            </div>
          </div>
          {matchingDemoPrintOrders.length === 0 ? (
            <div className="downloads-empty">
              <span className="downloads-empty-icon"><Icon name="printer" size={24} /></span>
              <h3>{visibleDemoPrintOrders.length === 0 ? 'هنوز سفارش چاپی برای نمایش وجود ندارد' : 'سفارشی با این جست‌وجو پیدا نشد'}</h3>
              <p>{visibleDemoPrintOrders.length === 0
                ? 'سفارش‌های آزمایشی چاپ و تکثیر ثبت‌شده در این بخش نمایش داده می‌شوند.'
                : 'عبارت جست‌وجو را تغییر بده و دوباره تلاش کن.'}</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{role === 'user' ? 'شماره سفارش' : 'نام کاربر'}</th>
                    <th>کد سفارش</th>
                    <th>تاریخ و ساعت ثبت</th>
                    <th>وضعیت</th>
                    <th>عملیات</th>
                  </tr>
                </thead>
                <tbody>{matchingDemoPrintOrders.map((order) => {
                  const orderNumber = demoPrintOrderNumberById.get(order.id)
                  if (orderNumber === undefined) throw new Error(`Could not find a display number for print order ${order.id}.`)
                  return (
                    <tr key={order.id}>
                      <td>{role === 'user' ? new Intl.NumberFormat('fa-IR').format(orderNumber) : order.userName}</td>
                      <td className="order-id">{order.id}</td>
                      <td>{formatPersianDateTime(order.createdAt)}</td>
                      <td><span className={`status-pill ${order.status === 'تکمیل شده' ? 'complete' : 'in-progress'}`}><i />{order.status}</span></td>
                      <td>
                        <div className="dashboard-order-actions demo-print-order-actions">
                          <button
                            type="button"
                            className="row-more"
                            aria-label={`عملیات سفارش ${order.id}`}
                            aria-haspopup="menu"
                            aria-expanded={openDemoPrintOrderMenuId === order.id}
                            onClick={(event) => {
                              if (openDemoPrintOrderMenuId === order.id) {
                                demoPrintOrderMenuButtonRef.current = null
                                setOpenDemoPrintOrderMenuId(null)
                                return
                              }
                              demoPrintOrderMenuButtonRef.current = event.currentTarget
                              setOpenDemoPrintOrderMenuId(order.id)
                            }}
                          ><Icon name="more" size={18} /></button>
                          {openDemoPrintOrderMenuId === order.id && demoPrintOrderMenuPosition && createPortal(
                            <div
                              className="dashboard-order-menu demo-print-order-menu"
                              role="menu"
                              style={{
                                top: demoPrintOrderMenuPosition.top,
                                left: demoPrintOrderMenuPosition.left,
                                maxHeight: demoPrintOrderMenuPosition.maxHeight,
                              }}
                            >
                              <button type="button" role="menuitem" onClick={() => {
                                setOpenDemoPrintOrderMenuId(null)
                                setSelectedDemoPrintTrackingOrder(null)
                                setDemoPrintOrderDownloadUrl(null)
                                setIsLoadingDemoPrintOrderFile(role === 'admin')
                                setDemoPrintOrderDownloadError('')
                                setSelectedDemoPrintOrder(order)
                              }}><Icon name="receipt" size={15} /> جزئیات بیشتر</button>
                              {role === 'admin' && (
                                <button type="button" role="menuitem" onClick={() => {
                                  setOpenDemoPrintOrderMenuId(null)
                                  setSelectedDemoPrintOrderStatusOrder(order)
                                  setDemoPrintOrderStatusSelection(order.status)
                                  setDemoPrintOrderStatusError('')
                                }}><Icon name="settings" size={15} /> تغییر وضعیت</button>
                              )}
                              {role === 'user' && (
                                <button type="button" role="menuitem" onClick={() => {
                                  setOpenDemoPrintOrderMenuId(null)
                                  setSelectedDemoPrintOrder(null)
                                  setDemoPrintOrderDownloadUrl(null)
                                  setIsLoadingDemoPrintOrderFile(false)
                                  setDemoPrintOrderDownloadError('')
                                  setSelectedDemoPrintTrackingOrder(order)
                                }}><Icon name="truck" size={15} /> پیگیری سفارش</button>
                              )}
                            </div>,
                            getDemoPrintOrderMenuPortalTarget(),
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          )}
        </section>
      ) : role === 'admin' && page === 'سفارشات' ? (
        <>
          <section className="panel orders-panel panel-list">
            <div className="panel-heading">
              <div>
                <h2>سفارشات خدمات کاربران</h2>
                <p>{new Intl.NumberFormat('fa-IR').format(matchingAdminServiceOrders.length)} سفارش برای نمایش</p>
              </div>
            </div>
            {matchingAdminServiceOrders.length === 0 ? (
              <div className="downloads-empty">
                <span className="downloads-empty-icon"><Icon name="receipt" size={24} /></span>
                <h3>{demoOrders.length === 0 ? 'هنوز سفارش خدماتی ثبت نشده' : 'سفارشی با این جست‌وجو پیدا نشد'}</h3>
                <p>{demoOrders.length === 0 ? 'سفارش‌های خدماتی ثبت‌شده توسط کاربران در این بخش نمایش داده می‌شوند.' : 'عبارت جست‌وجو را تغییر بده و دوباره تلاش کن.'}</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead><tr><th>کاربر</th><th>خدمات سفارش</th><th>کد سفارش</th><th>تاریخ ثبت</th><th>مبلغ کل</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                  <tbody>{matchingAdminServiceOrders.map((order) => (
                    <tr key={order.id}>
                      <td>{order.userName}</td>
                      <td>{order.items.map((item) => `${item.name} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')}</td>
                      <td className="order-id">{order.id}</td>
                      <td>{formatPersianDateTime(order.createdAt)}</td>
                      <td className="amount-cell">{new Intl.NumberFormat('fa-IR').format(order.totalPrice)} ریال</td>
                      <td><span className={`status-pill ${order.status === 'تکمیل شده' ? 'complete' : 'in-progress'}`}><i />{order.status}</span></td>
                      <td>
                        <div className="dashboard-order-actions admin-service-order-actions">
                          <button
                            ref={adminServiceOrderMenuButtonRef}
                            type="button"
                            className="row-more"
                            aria-label={`عملیات سفارش ${order.id}`}
                            aria-haspopup="menu"
                            aria-expanded={openAdminServiceOrderMenuId === order.id}
                            onClick={(event) => {
                              if (openAdminServiceOrderMenuId === order.id) {
                                adminServiceOrderMenuButtonRef.current = null
                                setOpenAdminServiceOrderMenuId(null)
                                return
                              }
                              adminServiceOrderMenuButtonRef.current = event.currentTarget
                              setOpenAdminServiceOrderMenuId(order.id)
                            }}
                          ><Icon name="more" size={18} /></button>
                          {openAdminServiceOrderMenuId === order.id && adminServiceOrderMenuPosition && createPortal(
                            <div
                              className="dashboard-order-menu demo-print-order-menu admin-service-order-menu"
                              role="menu"
                              style={{
                                top: adminServiceOrderMenuPosition.top,
                                left: adminServiceOrderMenuPosition.left,
                                maxHeight: adminServiceOrderMenuPosition.maxHeight,
                              }}
                            >
                              <button type="button" role="menuitem" onClick={() => {
                                setOpenAdminServiceOrderMenuId(null)
                                setSelectedAdminServiceOrder(order)
                              }}><Icon name="receipt" size={15} /> جزئیات</button>
                            </div>,
                            getDemoPrintOrderMenuPortalTarget(),
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </section>
          {selectedAdminServiceOrder && (
            <div className="public-service-details-backdrop" onMouseDown={(event) => {
              if (event.target === event.currentTarget) setSelectedAdminServiceOrder(null)
            }}>
              <section className="public-service-details-dialog dashboard-order-details-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-service-order-details-title">
                <div className="public-service-details-heading">
                  <div>
                    <span className="service-category-label">سفارش {selectedAdminServiceOrder.id}</span>
                    <h2 id="admin-service-order-details-title">جزئیات سفارش</h2>
                  </div>
                  <button type="button" className="close-category-dialog" aria-label="بستن جزئیات سفارش" onClick={() => setSelectedAdminServiceOrder(null)}>×</button>
                </div>
                <dl className="dashboard-order-details-list">
                  <div><dt>کد سفارش</dt><dd>{selectedAdminServiceOrder.id}</dd></div>
                  <div><dt>نام کاربر</dt><dd>{selectedAdminServiceOrder.userName}</dd></div>
                  <div><dt>اپراتور مسئول</dt><dd>{selectedAdminServiceOrder.operatorName || 'تعیین نشده'}</dd></div>
                  <div><dt>خدمات</dt><dd>{selectedAdminServiceOrder.items.map((item) => `${item.name} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')}</dd></div>
                  <div><dt>تاریخ و ساعت ثبت</dt><dd>{formatPersianDateTime(selectedAdminServiceOrder.createdAt)}</dd></div>
                  <div><dt>مبلغ کل</dt><dd>{new Intl.NumberFormat('fa-IR').format(selectedAdminServiceOrder.totalPrice)} ریال</dd></div>
                  <div><dt>وضعیت</dt><dd><span className={`status-pill ${selectedAdminServiceOrder.status === 'تکمیل شده' ? 'complete' : 'in-progress'}`}><i />{selectedAdminServiceOrder.status}</span></dd></div>
                </dl>
              </section>
            </div>
          )}
        </>
      ) : isAdminPeoplePage ? (
        <section className="panel orders-panel panel-list admin-people-panel">
          <div className="panel-heading">
            <div>
              <h2>{isAdminUsersPage ? 'کاربران ثبت‌شده' : isAdminOperatorsPage ? 'اپراتورهای ثبت‌شده' : 'مدیران ثبت‌شده'}</h2>
              <p>{new Intl.NumberFormat('fa-IR').format(adminPeople.length)} {adminPersonLabel}</p>
            </div>
          </div>
          <p className="admin-people-presence-note">{isAdminManagersPage ? 'ثبت مدیر در این نسخهٔ آزمایشی فقط در همین مرورگر ذخیره می‌شود و هنوز دسترسی ورود ایجاد نمی‌کند.' : `وضعیت ${adminPersonPlural} پس از راه‌اندازی ورود و خروج واقعی به‌روزرسانی می‌شود.`}</p>
          {adminPeopleActionError && !pendingDeleteAdminPerson && <p className="user-form-error admin-people-action-error" role="alert">{adminPeopleActionError}</p>}
          {adminPeople.length === 0 ? (
            <div className="downloads-empty admin-users-empty">
              <span className="downloads-empty-icon"><Icon name={isAdminUsersPage || isAdminManagersPage ? 'users' : 'support'} size={24} /></span>
              <h3>هنوز {adminPersonLabel}ی ثبت نشده</h3>
              <p>برای شروع، اولین {adminPersonLabel} را ثبت کن.</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="admin-people-table">
                <thead><tr><th>نام و نام خانوادگی</th><th>شماره همراه</th><th>کد ملی</th><th>تاریخ تولد</th><th>جنسیت</th><th>وضعیت</th><th>عملیات</th></tr></thead>
                <tbody>{matchingAdminPeople.length ? matchingAdminPeople.map((person) => (
                  <tr key={person.id}>
                    <td>{person.fullName}</td>
                    <td>{person.phone}</td>
                    <td>{person.nationalCode}</td>
                    <td>{person.birthDate ? formatPersianDate(person.birthDate) : '—'}</td>
                    <td>{person.gender === 'female' ? 'زن' : person.gender === 'male' ? 'مرد' : person.gender === 'undisclosed' ? 'ترجیح می‌دهد نگوید' : '—'}</td>
                    <td><span className="status-pill admin-user-offline"><i />آفلاین</span></td>
                    <td>
                      {isAdminPeoplePage ? (
                        <div className="admin-user-actions">
                          <button
                            ref={adminUserMenuButtonRef}
                            type="button"
                            className="row-more"
                            aria-label={`عملیات ${person.fullName}`}
                            aria-haspopup="menu"
                            aria-expanded={openAdminUserMenuId === person.id}
                            onClick={(event) => {
                              if (openAdminUserMenuId === person.id) {
                                adminUserMenuButtonRef.current = null
                                setOpenAdminUserMenuId(null)
                                return
                              }
                              adminUserMenuButtonRef.current = event.currentTarget
                              setOpenAdminUserMenuId(person.id)
                            }}
                          ><Icon name="more" size={18} /></button>
                          {openAdminUserMenuId === person.id && adminUserMenuPosition && createPortal(
                            <div
                              className="dashboard-order-menu demo-print-order-menu admin-user-menu"
                              role="menu"
                              style={{
                                top: adminUserMenuPosition.top,
                                left: adminUserMenuPosition.left,
                                maxHeight: adminUserMenuPosition.maxHeight,
                              }}
                            >
                              <button type="button" role="menuitem" onClick={() => {
                                setOpenAdminUserMenuId(null)
                                setSelectedAdminPersonDetails(person)
                              }}><Icon name="receipt" size={15} /> جزئیات</button>
                              {!isAdminManagersPage && <button type="button" role="menuitem" onClick={() => {
                                setOpenAdminUserMenuId(null)
                                setReportingAdminPerson(person)
                              }}><Icon name="chart" size={15} /> گزارش کار</button>}
                              <button type="button" role="menuitem" onClick={() => {
                                setOpenAdminUserMenuId(null)
                                setAdminPeopleActionError('')
                                setEditingAdminPerson(person)
                              }}><Icon name="settings" size={15} /> ویرایش</button>
                              <button type="button" role="menuitem" className="delete-user-action" onClick={() => {
                                setOpenAdminUserMenuId(null)
                                setAdminPeopleActionError('')
                                setPendingDeleteAdminPerson(person)
                              }}><Icon name="trash" size={15} /> حذف</button>
                            </div>,
                            getDemoPrintOrderMenuPortalTarget(),
                          )}
                        </div>
                      ) : (
                        <div className="admin-user-actions">
                          {!isAdminManagersPage && <button
                            type="button"
                            className="admin-user-action report-user-action"
                            onClick={() => setReportingAdminPerson(person)}
                          ><Icon name="receipt" size={14} /><span>گزارش کار</span></button>}
                          <button
                            type="button"
                            className="admin-user-action"
                            onClick={() => {
                              setAdminPeopleActionError('')
                              setEditingAdminPerson(person)
                            }}
                          >ویرایش</button>
                          <button
                            type="button"
                            className="admin-user-action delete-user-action"
                            aria-label={`حذف ${person.fullName}`}
                            onClick={() => {
                              setAdminPeopleActionError('')
                              setPendingDeleteAdminPerson(person)
                            }}
                          ><Icon name="trash" size={14} /><span>حذف</span></button>
                        </div>
                      )}
                    </td>
                  </tr>
                )) : <tr><td className="empty-row" colSpan={7}>{adminPersonLabel}ی با این عبارت پیدا نشد.</td></tr>}</tbody>
              </table>
            </div>
          )}
        </section>
      ) : page === 'سفارشات' && role === 'user' ? (
        <section className="panel orders-panel panel-list">
          <div className="panel-heading">
            <div><h2>سفارش‌های من</h2><p>{new Intl.NumberFormat('fa-IR').format(userDemoOrders.length)} سفارش ثبت‌شده</p></div>
          </div>
          {matchingUserDemoOrders.length === 0 ? (
            <div className="downloads-empty">
              <span className="downloads-empty-icon"><Icon name="receipt" size={24} /></span>
              <h3>{userDemoOrders.length === 0 ? 'هنوز سفارشی ثبت نکرده‌ای' : 'سفارشی با این جست‌وجو پیدا نشد'}</h3>
              <p>{userDemoOrders.length === 0
                ? 'پس از ثبت سفارش و پرداخت خدمت‌های پیشنهادی در گفتگو، سفارش‌هایت اینجا نمایش داده می‌شوند.'
                : 'عبارت جست‌وجو را تغییر بده و دوباره تلاش کن.'}</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead><tr><th>خدمات سفارش</th><th>شماره سفارش</th><th>تاریخ ثبت</th><th>مبلغ کل</th><th>وضعیت</th></tr></thead>
                <tbody>{matchingUserDemoOrders.map((order) => {
                  const serviceNames = order.items.map((item) => `${item.name} × ${new Intl.NumberFormat('fa-IR').format(item.quantity)}`).join('، ')
                  const statusTone = order.status === 'تکمیل شده'
                    ? 'complete'
                    : order.status === 'انصراف توسط کاربر' || order.status === 'لغو شده'
                      ? 'cancelled'
                      : 'in-progress'
                  return (
                    <tr key={order.id}>
                      <td><div className="service-cell"><span className="service-icon purple"><Icon name="receipt" size={15} /></span><strong>{serviceNames}<small>{order.operatorName ? `اپراتور: ${order.operatorName}` : 'کافی‌نت ایکس'}</small></strong></div></td>
                      <td className="order-id">{order.id}</td>
                      <td>{formatPersianDateTime(order.createdAt)}</td>
                      <td className="amount-cell">{new Intl.NumberFormat('fa-IR').format(order.totalPrice)} ریال</td>
                      <td><span className={`status-pill ${statusTone}`}><i />{order.status}</span></td>
                    </tr>
                  )
                })}</tbody>
              </table>
            </div>
          )}
        </section>
      ) : page === 'دانلودها' ? (
        <section className="panel downloads-panel">
          <div className="panel-heading">
            <div><h2>فایل‌های قابل دانلود</h2><p>مدارک ارسال‌شده برای سفارش‌های شما</p></div>
          </div>
          {downloadableDemoFiles.length === 0 ? (
            <div className="downloads-empty">
              <span className="downloads-empty-icon"><Icon name="download" size={24} /></span>
              <h3>هنوز فایلی برای دانلود نداری</h3>
              <p>مدارکی که اپراتور برایت می‌فرستد، در این بخش قرار می‌گیرند.</p>
            </div>
          ) : (
            <div className="demo-download-list">
              {downloadableDemoFiles.map((file) => (
                <article className="demo-download-card" key={file.id}>
                  <div className="demo-download-copy">
                    <span className="downloads-empty-icon"><Icon name="receipt" size={19} /></span>
                    <div><strong>{file.name}</strong><small>سفارش {file.orderId} · {formatDemoFileSize(file.size)}</small></div>
                  </div>
                  <a className="demo-download-button" href={file.dataUrl} download={file.name}><Icon name="download" size={16} /> دانلود</a>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="panel orders-panel panel-list">
          <div className="panel-heading">
            <div><h2>{page === 'گفتگوها' ? 'گفتگوهای اخیر' : 'فهرست موارد'}</h2><p>{matching.length} مورد برای نمایش</p></div>
            <button className="text-button"><Icon name="grid" size={16} /> فیلترها</button>
          </div>
          <div className="table-scroll">
            <table>
              <thead><tr><th>{page === 'گفتگوها' ? 'موضوع گفتگو' : 'عنوان'}</th><th>شناسه</th><th>تاریخ</th><th>جزئیات</th><th>وضعیت</th><th /></tr></thead>
              <tbody>{matching.map((item) => (
                <tr key={item.id}>
                  <td><div className="service-cell"><span className={`service-icon ${item.tone}`}>{item.initials}</span><strong>{item.service}<small>کافی‌نت ایکس</small></strong></div></td>
                  <td className="order-id">{item.id}</td><td>{formatPersianDateTime(item.createdAt)}</td><td className="amount-cell">{item.amount}</td>
                  <td><span className={`status-pill ${item.tone === 'purple' ? 'in-progress' : 'complete'}`}><i />{item.status}</span></td>
                  <td><button className="row-more" aria-label="گزینه‌ها"><Icon name="more" size={18} /></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}
      {page === 'سفارشات چاپ' && selectedDemoPrintOrder && (
        <div className="public-service-details-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            setSelectedDemoPrintOrder(null)
            setDemoPrintOrderDownloadUrl(null)
            setIsLoadingDemoPrintOrderFile(false)
          }
        }}>
          <section className="public-service-details-dialog dashboard-order-details-dialog demo-print-order-details-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-print-order-details-title">
            <div className="public-service-details-heading">
              <div>
                <span className="service-category-label">جزئیات سفارش چاپ</span>
                <h2 id="demo-print-order-details-title">{selectedDemoPrintOrder.id}</h2>
              </div>
              <button type="button" className="close-category-dialog" aria-label="بستن جزئیات سفارش" onClick={() => {
                setSelectedDemoPrintOrder(null)
                setDemoPrintOrderDownloadUrl(null)
                setIsLoadingDemoPrintOrderFile(false)
              }}>×</button>
            </div>
            <dl className="dashboard-order-details-list">
              <div><dt>نام کاربر</dt><dd>{selectedDemoPrintOrder.userName}</dd></div>
              <div><dt>کد سفارش</dt><dd>{selectedDemoPrintOrder.id}</dd></div>
              <div><dt>تاریخ و ساعت ثبت</dt><dd>{formatPersianDateTime(selectedDemoPrintOrder.createdAt)}</dd></div>
              <div><dt>وضعیت</dt><dd><span className={`status-pill ${selectedDemoPrintOrder.status === 'تکمیل شده' ? 'complete' : 'in-progress'}`}><i />{selectedDemoPrintOrder.status}</span></dd></div>
              <div className="demo-print-order-files-row">
                <dt>فایل‌های سفارش</dt>
                <dd><ul>{selectedDemoPrintOrder.files.map((file, index) => <li key={`${file.name}-${index}`}>{file.name}</li>)}</ul></dd>
              </div>
              <div><dt>نوع چاپ</dt><dd>{selectedDemoPrintOrder.printType === 'color' ? 'رنگی' : 'سیاه‌وسفید'}</dd></div>
              <div><dt>اندازه کاغذ</dt><dd>{selectedDemoPrintOrder.paperSize}</dd></div>
              <div><dt>قابلیت چاپ</dt><dd>{selectedDemoPrintOrder.printSides === 'single' ? 'یک‌رو' : 'دورو'}</dd></div>
              <div><dt>محتوای فایل</dt><dd>{selectedDemoPrintOrder.printContent === 'text' ? 'متن' : selectedDemoPrintOrder.printContent === 'image' ? 'تصویر' : 'متن و تصویر'}</dd></div>
              <div><dt>تعداد برگ</dt><dd>{new Intl.NumberFormat('fa-IR').format(selectedDemoPrintOrder.quantity)}</dd></div>
              <div><dt>روش ارسال</dt><dd>{selectedDemoPrintOrder.deliveryMethod === 'post' ? 'پست' : 'پیک'}</dd></div>
              <div><dt>مبلغ تخمینی</dt><dd>{selectedDemoPrintOrder.totalPrice === null ? 'پس از بررسی' : `${new Intl.NumberFormat('fa-IR').format(selectedDemoPrintOrder.totalPrice)} ریال`}</dd></div>
              {selectedDemoPrintOrder.notes && <div><dt>توضیحات</dt><dd>{selectedDemoPrintOrder.notes}</dd></div>}
            </dl>
            {role === 'admin' && (
              <div className="public-service-details-footer demo-print-order-downloads">
                {demoPrintOrderDownloadError && <p className="user-form-error" role="alert">{demoPrintOrderDownloadError}</p>}
                {demoPrintOrderDownloadUrl?.length ? demoPrintOrderDownloadUrl.map((file, index) => (
                  <a className="primary-button" key={`${file.name}-${index}`} href={file.url} download={file.name}>
                    <Icon name="download" size={16} />
                    {demoPrintOrderDownloadUrl.length > 1 ? `دانلود فایل ${new Intl.NumberFormat('fa-IR').format(index + 1)}` : 'دانلود فایل سفارش'}
                  </a>
                )) : (
                  <button className="primary-button" type="button" disabled>
                    <Icon name="download" size={16} />
                    {isLoadingDemoPrintOrderFile ? 'در حال آماده‌سازی فایل‌ها...' : 'فایل قابل دانلود نیست'}
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
      {page === 'سفارشات چاپ' && role === 'admin' && selectedDemoPrintOrderStatusOrder && (
        <div className="public-service-details-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedDemoPrintOrderStatusOrder(null)
        }}>
          <section className="public-service-details-dialog demo-print-order-details-dialog demo-print-order-status-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-print-order-status-title">
            <div className="public-service-details-heading">
              <div>
                <span className="service-category-label">مدیریت سفارش چاپ</span>
                <h2 id="demo-print-order-status-title">تغییر وضعیت سفارش</h2>
              </div>
              <button type="button" className="close-category-dialog" aria-label="بستن تغییر وضعیت" onClick={() => setSelectedDemoPrintOrderStatusOrder(null)}>×</button>
            </div>
            <p className="demo-print-order-status-id">کد سفارش: {selectedDemoPrintOrderStatusOrder.id}</p>
            <p className="demo-print-order-status-current">وضعیت فعلی: <strong>{selectedDemoPrintOrderStatusOrder.status}</strong></p>
            <label className="demo-print-order-status-field" htmlFor="demo-print-order-status-select">وضعیت جدید</label>
            <select
              id="demo-print-order-status-select"
              className="demo-print-order-status-select"
              value={demoPrintOrderStatusSelection}
              onChange={(event) => {
                setDemoPrintOrderStatusSelection(event.target.value)
                setDemoPrintOrderStatusError('')
              }}
            >
              {!demoPrintOrderStatuses.some((status) => status === selectedDemoPrintOrderStatusOrder.status) && (
                <option value={selectedDemoPrintOrderStatusOrder.status}>{selectedDemoPrintOrderStatusOrder.status} (وضعیت فعلی)</option>
              )}
              {demoPrintOrderStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
            </select>
            {demoPrintOrderStatusError && <p className="user-form-error" role="alert">{demoPrintOrderStatusError}</p>}
            <div className="demo-print-order-status-actions">
              <button type="button" className="demo-print-order-status-cancel" onClick={() => setSelectedDemoPrintOrderStatusOrder(null)}>انصراف</button>
              <button type="button" className="primary-button" onClick={saveDemoPrintOrderStatus}>
                <Icon name="check" size={15} />
                ذخیره وضعیت
              </button>
            </div>
          </section>
        </div>
      )}
      {page === 'سفارشات چاپ' && role === 'user' && selectedDemoPrintTrackingOrder && (
        <div className="public-service-details-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedDemoPrintTrackingOrder(null)
        }}>
          <section className="public-service-details-dialog demo-print-order-details-dialog demo-print-tracking-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-print-tracking-title">
            <div className="public-service-details-heading">
              <div>
                <span className="service-category-label">پیگیری سفارش چاپ</span>
                <h2 id="demo-print-tracking-title">{selectedDemoPrintTrackingOrder.id}</h2>
              </div>
              <button type="button" className="close-category-dialog" aria-label="بستن پیگیری سفارش" onClick={() => setSelectedDemoPrintTrackingOrder(null)}>×</button>
            </div>
            <dl className="dashboard-order-details-list demo-print-tracking-summary">
              <div><dt>تاریخ ثبت</dt><dd>{formatPersianDateTime(selectedDemoPrintTrackingOrder.createdAt)}</dd></div>
              <div><dt>وضعیت فعلی</dt><dd><span className={`status-pill ${selectedDemoPrintTrackingOrder.status === 'تکمیل شده' ? 'complete' : 'in-progress'}`}><i />{selectedDemoPrintTrackingOrder.status}</span></dd></div>
            </dl>
            {selectedDemoPrintTrackingStep === undefined ? (
              <p className="demo-print-tracking-unknown" role="status">این وضعیت هنوز به یکی از مراحل پیگیری سفارش وصل نشده است.</p>
            ) : (
              <ol className="demo-print-tracking-steps">
                {demoPrintOrderTrackingSteps.map((step, index) => {
                  const isComplete = index < selectedDemoPrintTrackingStep
                  const isCurrent = index === selectedDemoPrintTrackingStep
                  const stepState = isComplete ? 'complete' : isCurrent ? 'current' : 'upcoming'
                  return (
                    <li
                      className={`demo-print-tracking-step ${stepState}`}
                      key={step.title}
                      aria-current={isCurrent ? 'step' : undefined}
                      style={{ animationDelay: `${index * 100}ms` }}
                    >
                      <span className="demo-print-tracking-marker"><Icon name={isComplete ? 'check' : step.icon} size={15} /></span>
                      <div>
                        <div className="demo-print-tracking-step-title">
                          <strong>{step.title}</strong>
                          <small>{isComplete ? 'انجام‌شده' : isCurrent ? 'مرحلهٔ فعلی' : 'در انتظار'}</small>
                        </div>
                        <p>{step.detail}</p>
                      </div>
                    </li>
                  )
                })}
              </ol>
            )}
          </section>
        </div>
      )}
      {isAdminPeoplePage && (addAdminPersonDialogOpen || editingAdminPerson) && (
        <AdminUserDialog
          key={editingAdminPerson?.id ?? 'new'}
          entityLabel={adminPersonLabel}
          initialUser={editingAdminPerson}
          onClose={() => {
            setAddAdminPersonDialogOpen(false)
            setEditingAdminPerson(null)
          }}
          onSave={(person) => editingAdminPerson ? handleUpdateAdminPerson(editingAdminPerson.id, person) : handleCreateAdminPerson(person)}
        />
      )}
      {role === 'admin' && isAdminOperatorsPage && operatorServiceAccessDialogOpen && (
        <OperatorServiceAccessDialog
          operators={operatorsForAssignment}
          catalog={catalog}
          blockedServicesByOperator={blockedServicesByOperator}
          onSave={onSaveOperatorBlockedServices}
          onClose={() => setOperatorServiceAccessDialogOpen(false)}
        />
      )}
      {isAdminPeoplePage && pendingDeleteAdminPerson && (
        <div className="category-dialog-backdrop user-delete-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setPendingDeleteAdminPerson(null)
        }}>
          <section className="category-delete-dialog" role="alertdialog" aria-modal="true" aria-labelledby="delete-user-title" aria-describedby="delete-user-description">
            <span className="delete-warning-icon"><Icon name="trash" size={21} /></span>
            <h3 id="delete-user-title">حذف {adminPersonLabel}؟</h3>
            <p id="delete-user-description">{adminPersonLabel} «{pendingDeleteAdminPerson.fullName}» حذف می‌شود. این کار قابل بازگشت نیست.</p>
            {adminPeopleActionError && <p className="user-form-error" role="alert">{adminPeopleActionError}</p>}
            <div className="category-dialog-actions">
              <button type="button" className="cancel-delete-button" onClick={() => setPendingDeleteAdminPerson(null)}>انصراف</button>
              <button type="button" className="confirm-delete-button" onClick={handleConfirmDeleteAdminPerson}>حذف {adminPersonLabel}</button>
            </div>
          </section>
        </div>
      )}
      {isAdminPeoplePage && selectedAdminPersonDetails && (
        <div className="category-dialog-backdrop user-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedAdminPersonDetails(null)
        }}>
          <section className="create-user-dialog user-details-dialog" role="dialog" aria-modal="true" aria-labelledby="admin-user-details-title">
            <div className="create-user-dialog-heading">
              <div>
                <span className="feature-icon violet"><Icon name="user" size={21} /></span>
                <div>
                  <h2 id="admin-user-details-title">جزئیات {adminPersonLabel}</h2>
                  <p>{selectedAdminPersonDetails.fullName}</p>
                </div>
              </div>
              <button type="button" className="close-category-dialog" aria-label={`بستن جزئیات ${adminPersonLabel}`} onClick={() => setSelectedAdminPersonDetails(null)}>×</button>
            </div>
            <dl className="dashboard-order-details-list">
              <div><dt>نام و نام خانوادگی</dt><dd>{selectedAdminPersonDetails.fullName}</dd></div>
              <div><dt>شماره همراه</dt><dd dir="ltr">{selectedAdminPersonDetails.phone}</dd></div>
              <div><dt>ایمیل</dt><dd dir="ltr">{selectedAdminPersonDetails.email || 'ثبت نشده'}</dd></div>
              <div><dt>کد ملی</dt><dd>{selectedAdminPersonDetails.nationalCode}</dd></div>
              <div><dt>نشانی</dt><dd>{selectedAdminPersonDetails.address || 'ثبت نشده'}</dd></div>
              <div><dt>کد پستی</dt><dd>{selectedAdminPersonDetails.postalCode || 'ثبت نشده'}</dd></div>
              <div><dt>تاریخ تولد</dt><dd>{selectedAdminPersonDetails.birthDate ? formatPersianDate(selectedAdminPersonDetails.birthDate) : 'ثبت نشده'}</dd></div>
              <div><dt>جنسیت</dt><dd>{selectedAdminPersonDetails.gender === 'female' ? 'زن' : selectedAdminPersonDetails.gender === 'male' ? 'مرد' : selectedAdminPersonDetails.gender === 'undisclosed' ? 'ترجیح می‌دهد نگوید' : 'ثبت نشده'}</dd></div>
            </dl>
          </section>
        </div>
      )}
      {isAdminPeoplePage && reportingAdminPerson && (
        <div className="category-dialog-backdrop user-dialog-backdrop" onMouseDown={(event) => {
          if (event.target === event.currentTarget) setReportingAdminPerson(null)
        }}>
          <section className="create-user-dialog user-activity-dialog" role="dialog" aria-modal="true" aria-labelledby="user-activity-title">
            <div className="create-user-dialog-heading">
              <div>
                <span className="feature-icon violet"><Icon name="receipt" size={21} /></span>
                <div>
                  <h2 id="user-activity-title">گزارش {adminPersonLabel}</h2>
                  <p>{reportingAdminPerson.fullName}</p>
                </div>
              </div>
              <button type="button" className="close-category-dialog" aria-label="بستن پنجره" onClick={() => setReportingAdminPerson(null)}>×</button>
            </div>
            <div className="user-activity-sections">
              <section>
                <h3>{isAdminUsersPage ? 'خدمات انتخاب‌شده' : 'خدمات انجام‌شده'}</h3>
                <p>{isAdminUsersPage ? 'ثبت خدمات انتخاب‌شده هنوز به فعالیت‌های این کاربر متصل نشده است.' : 'ثبت خدمات انجام‌شده هنوز به فعالیت‌های این اپراتور متصل نشده است.'}</p>
              </section>
              <section>
                <h3>{isAdminUsersPage ? 'گفتگو با اپراتورها' : 'گفتگو با کاربران'}</h3>
                <p>ثبت گفتگوها هنوز به سامانهٔ گفتگو متصل نشده است.</p>
              </section>
            </div>
          </section>
        </div>
      )}
    </>
  )
}

function OperatorServiceAccessDialog({ operators, catalog, blockedServicesByOperator, onSave, onClose }: {
  operators: { id: string; fullName: string }[]
  catalog: ServiceCatalogData
  blockedServicesByOperator: OperatorBlockedServices
  onSave: (blockedServices: OperatorBlockedServices) => boolean
  onClose: () => void
}) {
  const [selectedOperatorId, setSelectedOperatorId] = useState(operators[0]?.id ?? '')
  const [saveError, setSaveError] = useState('')
  const selectedOperator = operators.find((operator) => operator.id === selectedOperatorId)
  const blockedServiceIds = new Set(blockedServicesByOperator[selectedOperatorId] ?? [])
  const categoriesById = new Map(catalog.categories.map((category) => [category.id, category.name]))

  const toggleServiceAccess = (serviceId: string) => {
    if (!selectedOperator) return

    const nextBlockedServiceIds = new Set(blockedServiceIds)
    if (nextBlockedServiceIds.has(serviceId)) nextBlockedServiceIds.delete(serviceId)
    else nextBlockedServiceIds.add(serviceId)

    const nextBlockedServices = {
      ...blockedServicesByOperator,
      [selectedOperator.id]: [...nextBlockedServiceIds],
    }
    if (onSave(nextBlockedServices)) setSaveError('')
    else setSaveError('ذخیرهٔ دسترسی انجام نشد؛ فضای ذخیره‌سازی مرورگر را بررسی کنید.')
  }

  return (
    <div className="category-dialog-backdrop user-dialog-backdrop operator-service-access-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="create-user-dialog operator-service-access-dialog" role="dialog" aria-modal="true" aria-labelledby="operator-service-access-title">
        <div className="create-user-dialog-heading">
          <div>
            <span className="feature-icon"><Icon name="lock" size={19} /></span>
            <div>
              <h2 id="operator-service-access-title">دسترسی اپراتورها به خدمات</h2>
              <p>سوییچ روشن یعنی اپراتور می‌تواند آن خدمت را دریافت کند.</p>
            </div>
          </div>
          <button type="button" className="close-category-dialog" aria-label="بستن پنجره" onClick={onClose}><Icon name="close" size={18} /></button>
        </div>

        {operators.length > 1 ? (
          <label className="operator-service-access-select">
            <span>انتخاب اپراتور</span>
            <select aria-label="انتخاب اپراتور" value={selectedOperatorId} onChange={(event) => {
              setSelectedOperatorId(event.target.value)
              setSaveError('')
            }}>
              {operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.fullName}</option>)}
            </select>
          </label>
        ) : selectedOperator ? (
          <div className="operator-service-access-selected">
            <span>اپراتور انتخاب‌شده</span>
            <strong>{selectedOperator.fullName}</strong>
            {operators[0]?.id === demoOperators[0].id && <small>اپراتور پیش‌فرض آزمایشی</small>}
          </div>
        ) : (
          <p className="user-form-error" role="alert">برای تنظیم دسترسی، ابتدا یک اپراتور ثبت کنید.</p>
        )}

        <div className="operator-service-access-list">
          {catalog.services.length > 0 ? catalog.services.map((service) => {
            const isAllowed = !blockedServiceIds.has(service.id)
            return (
              <div className="operator-service-access-row" key={service.id}>
                <div>
                  <strong>{service.name}</strong>
                  <small>{categoriesById.get(service.categoryId) ?? 'خدمات'}</small>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isAllowed}
                  aria-label={`${service.name} برای ${selectedOperator?.fullName ?? 'اپراتور'}`}
                  className={`payment-switch ${isAllowed ? 'on' : ''}`}
                  disabled={!selectedOperator}
                  onClick={() => toggleServiceAccess(service.id)}
                ><i /></button>
              </div>
            )
          }) : (
            <div className="operator-service-access-empty">هنوز خدمتی در فهرست ثبت نشده است.</div>
          )}
        </div>

        <div className="operator-service-access-footer">
          {saveError ? <p role="alert">{saveError}</p> : <p role="status">تغییرات بلافاصله در همین مرورگر ذخیره می‌شوند.</p>}
          <button type="button" className="primary-button" onClick={onClose}>بستن</button>
        </div>
      </section>
    </div>
  )
}

function AdminUserDialog({ onClose, onSave, initialUser, entityLabel }: {
  onClose: () => void
  onSave: (user: NewAdminUser) => string | null
  initialUser: AdminUser | null
  entityLabel: string
}) {
  const [fullName, setFullName] = useState(initialUser?.fullName ?? '')
  const [phone, setPhone] = useState(initialUser?.phone ?? '')
  const [nationalCode, setNationalCode] = useState(initialUser?.nationalCode ?? '')
  const [birthDate, setBirthDate] = useState(initialUser?.birthDate ?? '')
  const [gender, setGender] = useState<AdminUserGender | ''>(initialUser?.gender ?? '')
  const [email, setEmail] = useState(initialUser?.email ?? '')
  const [address, setAddress] = useState(initialUser?.address ?? '')
  const [postalCode, setPostalCode] = useState(initialUser?.postalCode ?? '')
  const [error, setError] = useState('')

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [onClose])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const cleanName = fullName.trim()
    const cleanPhone = phone.trim()
    const cleanNationalCode = normalizeDigits(nationalCode.trim())
    const cleanEmail = email.trim()
    const cleanPostalCode = normalizeDigits(postalCode.trim())

    if (!cleanName || !cleanPhone || !cleanNationalCode) {
      setError('نام، شماره همراه و کد ملی را وارد کنید.')
      return
    }
    if (!/^\d{10}$/.test(cleanNationalCode)) {
      setError('کد ملی باید ۱۰ رقم باشد.')
      return
    }
    if (cleanPostalCode && !/^\d{10}$/.test(cleanPostalCode)) {
      setError('کد پستی باید ۱۰ رقم باشد.')
      return
    }

    const saveError = onSave({
      fullName: cleanName,
      phone: cleanPhone,
      nationalCode: cleanNationalCode,
      birthDate: birthDate || undefined,
      gender: gender || undefined,
      email: cleanEmail || undefined,
      address: address.trim() || undefined,
      postalCode: cleanPostalCode ? toPersianDigits(cleanPostalCode) : undefined,
    })
    if (saveError) {
      setError(saveError)
      return
    }
    onClose()
  }

  return (
    <div className="category-dialog-backdrop user-dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="create-user-dialog" role="dialog" aria-modal="true" aria-labelledby="create-user-title">
        <div className="create-user-dialog-heading">
          <div>
            <span className="feature-icon violet"><Icon name={entityLabel === 'اپراتور' ? 'support' : 'users'} size={21} /></span>
            <div>
              <h2 id="create-user-title">{initialUser ? `ویرایش ${entityLabel}` : `افزودن ${entityLabel}`}</h2>
              <p>{initialUser ? `اطلاعات ${entityLabel} را ویرایش کنید.` : `اطلاعات ${entityLabel} جدید را وارد کنید.`}</p>
            </div>
          </div>
          <button type="button" className="close-category-dialog" aria-label="بستن پنجره" onClick={onClose}>×</button>
        </div>
        <form className="create-user-form" onSubmit={handleSubmit}>
          <label className="settings-field">
            <span>نام و نام خانوادگی</span>
            <input autoFocus autoComplete="name" value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={100} />
          </label>
          <label className="settings-field">
            <span>شماره همراه</span>
            <input type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} required maxLength={20} />
          </label>
          <label className="settings-field">
            <span>کد ملی</span>
            <input inputMode="numeric" autoComplete="off" value={nationalCode} onChange={(event) => setNationalCode(event.target.value)} required maxLength={10} />
          </label>
          <label className="settings-field">
            <span>تاریخ تولد <small>(اختیاری)</small></span>
            <DatePicker
              containerClassName="event-date-picker"
              calendar={persian}
              locale={persianFa}
              format="YYYY/MM/DD"
              calendarPosition="bottom-right"
              maxDate={maxBirthDate}
              onOpenPickNewDate={false}
              value={birthDate ? dateFromIso(birthDate) : ''}
              onChange={(date) => setBirthDate(date ? dateToIso(date.toDate()) : '')}
              render={(_, openCalendar) => (
                <input
                  type="text"
                  className="event-date-input"
                  aria-label="تاریخ تولد (شمسی، اختیاری)"
                  value={birthDate ? formatPersianDateInput(birthDate) : ''}
                  placeholder="انتخاب تاریخ شمسی"
                  onClick={openCalendar}
                  onFocus={openCalendar}
                  readOnly
                />
              )}
            />
          </label>
          <label className="settings-field">
            <span>جنسیت <small>(اختیاری)</small></span>
            <select value={gender} onChange={(event) => {
              const value = event.target.value
              setGender(value === 'female' || value === 'male' || value === 'undisclosed' ? value : '')
            }}>
              <option value="">انتخاب نشده</option>
              <option value="female">زن</option>
              <option value="male">مرد</option>
              <option value="undisclosed">ترجیح می‌دهم نگویم</option>
            </select>
          </label>
          <label className="settings-field">
            <span>ایمیل <small>(اختیاری)</small></span>
            <input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={254} />
          </label>
          <label className="settings-field">
            <span>کد پستی <small>(اختیاری، ۱۰ رقم)</small></span>
            <input inputMode="numeric" autoComplete="postal-code" value={postalCode} onChange={(event) => setPostalCode(event.target.value)} maxLength={10} />
          </label>
          <label className="settings-field create-user-address-field">
            <span>نشانی <small>(اختیاری)</small></span>
            <textarea autoComplete="street-address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={300} rows={3} />
          </label>
          {error && <p className="user-form-error" role="alert">{error}</p>}
          <div className="user-form-actions">
            <button type="submit" className="primary-button"><Icon name={initialUser ? 'check' : 'plus'} size={16} />{initialUser ? 'ذخیره تغییرات' : `ثبت ${entityLabel}`}</button>
            <button type="button" className="user-form-cancel" onClick={onClose}>انصراف</button>
          </div>
        </form>
      </section>
    </div>
  )
}

type EditableAccountProfile = {
  fullName: string | null
  phone: string
  email: string | null
  nationalCode: string | null
  birthDate: string | null
  gender: 'FEMALE' | 'MALE' | 'UNDISCLOSED' | null
  address: string | null
  postalCode: string | null
  createdAt?: string
}

function ProfileSettings({ role, avatarImage, onAvatarChange }: {
  role: Role
  avatarImage: string
  onAvatarChange: (image: string | null) => boolean
}) {
  const [profile, setProfile] = useState<EditableAccountProfile | null>(null)
  const [loadError, setLoadError] = useState('')
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [avatarError, setAvatarError] = useState('')
  const profileImageInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    let active = true
    void apiRequest<EditableAccountProfile>('/me').then((result) => {
      if (active) setProfile(result)
    }).catch((cause: unknown) => {
      console.error('Could not load the account profile.', cause)
      if (active) setLoadError(cause instanceof Error ? cause.message : 'دریافت اطلاعات حساب انجام نشد.')
    })
    return () => { active = false }
  }, [])

  const handleProfileImageChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return

    setAvatarError('')
    try {
      const image = await createProfileImage(file)
      if (!onAvatarChange(image)) setAvatarError('ذخیرهٔ عکس ناموفق بود. فضای ذخیره‌سازی مرورگر را بررسی کنید.')
    } catch (error) {
      console.error('Could not process the selected profile image.', error)
      setAvatarError(error instanceof Error ? error.message : 'آماده‌سازی عکس ناموفق بود.')
    }
  }

  const updateProfile = <K extends keyof EditableAccountProfile>(key: K, value: EditableAccountProfile[K]) => {
    setProfile((current) => current ? { ...current, [key]: value } : current)
    setFeedback(null)
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!profile) return
    setIsSaving(true)
    setFeedback(null)
    try {
      const updated = await apiRequest<EditableAccountProfile>('/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName: profile.fullName?.trim(),
          email: profile.email?.trim() || null,
          nationalCode: profile.nationalCode?.trim() || null,
          birthDate: profile.birthDate ? profile.birthDate.slice(0, 10) : null,
          gender: profile.gender,
          address: profile.address?.trim() || null,
          postalCode: profile.postalCode?.trim() || null,
        }),
      })
      setProfile(updated)
      setFeedback({ message: 'اطلاعات حساب در سرور ذخیره شد.', isError: false })
    } catch (cause) {
      console.error('Could not save the account profile.', cause)
      setFeedback({ message: cause instanceof Error ? cause.message : 'ذخیرهٔ اطلاعات حساب انجام نشد.', isError: true })
    } finally {
      setIsSaving(false)
    }
  }

  if (loadError) return <p className="catalog-feedback error" role="alert">{loadError}</p>
  if (!profile) return <p role="status">در حال دریافت اطلاعات حساب…</p>

  const initials = profile.fullName?.trim().charAt(0) || (role === 'admin' ? 'ا' : role === 'operator' ? 'س' : 'ح')
  const joinedDate = profile.createdAt ? new Date(profile.createdAt) : null
  const joinedLabel = joinedDate && Number.isFinite(joinedDate.getTime())
    ? new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'Asia/Tehran',
    }).format(joinedDate)
    : '—'

  return (
    <form className="panel settings-panel" onSubmit={(event) => void saveProfile(event)}>
      <div className="settings-avatar">
        <span className={`avatar avatar-${role}`}>{avatarImage ? <img src={avatarImage} alt="" /> : initials}</span>
        <div><strong>{profile.fullName || 'نام ثبت نشده'}</strong><small>عضو از {joinedLabel}</small></div>
        <div className="profile-avatar-actions">
          <input ref={profileImageInputRef} type="file" accept="image/jpeg,image/png,image/webp" aria-label="انتخاب عکس پروفایل" hidden onChange={handleProfileImageChange} />
          <button type="button" className="text-button" onClick={() => profileImageInputRef.current?.click()}>{avatarImage ? 'تغییر تصویر' : 'افزودن تصویر'}</button>
          {avatarImage && <button type="button" className="text-button" onClick={() => {
            setAvatarError('')
            if (!onAvatarChange(null)) setAvatarError('حذف عکس ذخیره نشد. دوباره تلاش کنید.')
          }}>حذف تصویر</button>}
        </div>
      </div>
      {avatarError && <p className="user-form-error" role="alert">{avatarError}</p>}
      <p className="colleague-chat-settings-note">اطلاعات متنی حساب در سرور ذخیره می‌شود؛ تصویر پروفایل فعلاً فقط در همین مرورگر نگهداری می‌شود.</p>
      <div className="profile-fields-grid">
        <label className="settings-field">
          <span>نام و نام خانوادگی</span>
          <input autoComplete="name" value={profile.fullName ?? ''} onChange={(event) => updateProfile('fullName', event.target.value)} required maxLength={120} />
        </label>
        <label className="settings-field">
          <span>شماره همراه</span>
          <input type="tel" inputMode="tel" autoComplete="tel" value={profile.phone} disabled />
        </label>
        <label className="settings-field">
          <span>کد ملی</span>
          <input inputMode="numeric" autoComplete="off" placeholder="۱۰ رقم" value={profile.nationalCode ?? ''} onChange={(event) => updateProfile('nationalCode', event.target.value || null)} maxLength={10} />
        </label>
        <label className="settings-field">
          <span>تاریخ تولد <small>(اختیاری)</small></span>
          <DatePicker
            containerClassName="event-date-picker"
            calendar={persian}
            locale={persianFa}
            format="YYYY/MM/DD"
            calendarPosition="bottom-right"
            maxDate={maxBirthDate}
            onOpenPickNewDate={false}
            value={profile.birthDate ? dateFromIso(profile.birthDate) : ''}
            onChange={(date) => updateProfile('birthDate', date ? dateToIso(date.toDate()) : null)}
            render={(_, openCalendar) => (
              <input
                type="text"
                className="event-date-input"
                aria-label="تاریخ تولد (شمسی، اختیاری)"
                value={profile.birthDate ? formatPersianDateInput(profile.birthDate) : ''}
                placeholder="انتخاب تاریخ شمسی"
                onClick={openCalendar}
                onFocus={openCalendar}
                readOnly
              />
            )}
          />
        </label>
        <label className="settings-field">
          <span>جنسیت <small>(اختیاری)</small></span>
          <select value={profile.gender ?? ''} onChange={(event) => {
            const value = event.target.value
            updateProfile('gender', value === 'FEMALE' || value === 'MALE' || value === 'UNDISCLOSED' ? value : null)
          }}>
            <option value="">انتخاب نشده</option>
            <option value="FEMALE">زن</option>
            <option value="MALE">مرد</option>
            <option value="UNDISCLOSED">ترجیح می‌دهم نگویم</option>
          </select>
        </label>
        <label className="settings-field">
          <span>ایمیل <small>(اختیاری)</small></span>
          <input type="email" autoComplete="email" value={profile.email ?? ''} onChange={(event) => updateProfile('email', event.target.value || null)} maxLength={254} />
        </label>
        <label className="settings-field profile-address-field">
          <span>نشانی</span>
          <textarea autoComplete="street-address" rows={3} value={profile.address ?? ''} onChange={(event) => updateProfile('address', event.target.value || null)} maxLength={1000} />
        </label>
        <label className="settings-field">
          <span>کد پستی</span>
          <input inputMode="numeric" autoComplete="postal-code" value={profile.postalCode ?? ''} onChange={(event) => updateProfile('postalCode', event.target.value || null)} maxLength={10} />
        </label>
      </div>
      <div className="sms-settings-actions">
        <button className="primary-button settings-save" type="submit" disabled={isSaving}><Icon name="check" size={16} />{isSaving ? 'در حال ذخیره…' : 'ذخیره تغییرات'}</button>
        {feedback && <p className={`catalog-feedback ${feedback.isError ? 'error' : 'success'}`} role={feedback.isError ? 'alert' : 'status'}>{feedback.message}</p>}
      </div>
    </form>
  )
}

function EventManager({
  events,
  catalog,
  addEvent,
  deleteEvent,
}: {
  events: AppEvent[]
  catalog: ServiceCatalogData
  addEvent: (event: AppEvent) => Promise<void>
  deleteEvent: (eventId: string) => Promise<void>
}) {
  const [title, setTitle] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const availableServices = categoryId
    ? catalog.services.filter((service) => service.categoryId === categoryId)
    : catalog.services

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const eventTitle = title.trim()
    if (!eventTitle) {
      setError('عنوان رویداد را وارد کنید.')
      return
    }
    if (!isDateOnly(startDate) || !isDateOnly(endDate)) {
      setError('تاریخ شروع و پایان را انتخاب کنید.')
      return
    }
    if (startDate > endDate) {
      setError('تاریخ پایان نمی‌تواند پیش از تاریخ شروع باشد.')
      return
    }
    if (categoryId && !catalog.categories.some((category) => category.id === categoryId)) {
      setError('دسته‌بندی انتخاب‌شده دیگر در دسترس نیست.')
      return
    }
    const linkedService = catalog.services.find((service) => service.id === serviceId)
    if (serviceId && (!linkedService || (categoryId && linkedService.categoryId !== categoryId))) {
      setError('خدمت انتخاب‌شده دیگر در دسترس نیست.')
      return
    }

    try {
      await addEvent({
        id: createEventId(),
        title: eventTitle,
        startDate,
        endDate,
        ...((categoryId || linkedService?.categoryId) ? { categoryId: categoryId || linkedService?.categoryId } : {}),
        ...(serviceId ? { serviceId } : {}),
      })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'ثبت رویداد انجام نشد.')
      setSuccess('')
      return
    }
    setTitle('')
    setStartDate('')
    setEndDate('')
    setCategoryId('')
    setServiceId('')
    setError('')
    setSuccess('رویداد با موفقیت ثبت شد.')
  }

  return (
    <section className="catalog-manager event-manager">
      <div className="catalog-manager-heading">
        <span className="metric-icon purple"><Icon name="calendar" size={19} /></span>
        <div><h2>مدیریت رویدادها</h2><p>رویداد بسازید، تاریخ شمسی تعیین کنید و در صورت نیاز دسته‌بندی و خدمات را انتخاب کنید.</p></div>
      </div>
      <form className="catalog-form event-form" onSubmit={handleSubmit}>
        <h3>رویداد جدید</h3>
        <label className="settings-field">
          <span>عنوان رویداد</span>
          <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="مثلاً جشنواره خدمات پاییزی" required />
        </label>
        <div className="event-date-fields">
          <label className="settings-field">
            <span>تاریخ شروع (شمسی)</span>
            <DatePicker
              containerClassName="event-date-picker"
              calendar={persian}
              locale={persianFa}
              format="YYYY/MM/DD"
              calendarPosition="bottom-right"
              onOpenPickNewDate={false}
              value={startDate ? dateFromIso(startDate) : ''}
              maxDate={endDate ? dateFromIso(endDate) : undefined}
              onChange={(date) => {
                const nextDate = date ? dateToIso(date.toDate()) : ''
                setStartDate(nextDate)
                if (nextDate && endDate && nextDate > endDate) setEndDate('')
              }}
              render={(_, openCalendar) => (
                <input
                  type="text"
                  className="event-date-input"
                  aria-label="تاریخ شروع (شمسی)"
                  value={startDate ? formatPersianDateInput(startDate) : ''}
                  placeholder="انتخاب تاریخ شمسی"
                  onClick={openCalendar}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      openCalendar()
                    }
                  }}
                  readOnly
                />
              )}
            />
          </label>
          <label className="settings-field">
            <span>تاریخ پایان (شمسی)</span>
            <DatePicker
              containerClassName="event-date-picker"
              calendar={persian}
              locale={persianFa}
              format="YYYY/MM/DD"
              calendarPosition="bottom-right"
              onOpenPickNewDate={false}
              value={endDate ? dateFromIso(endDate) : ''}
              minDate={startDate ? dateFromIso(startDate) : undefined}
              onChange={(date) => setEndDate(date ? dateToIso(date.toDate()) : '')}
              render={(_, openCalendar) => (
                <input
                  type="text"
                  className="event-date-input"
                  aria-label="تاریخ پایان (شمسی)"
                  value={endDate ? formatPersianDateInput(endDate) : ''}
                  placeholder="انتخاب تاریخ شمسی"
                  onClick={openCalendar}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      openCalendar()
                    }
                  }}
                  readOnly
                />
              )}
            />
          </label>
        </div>
        <label className="settings-field">
          <span>دسته‌بندی (اختیاری)</span>
          <select value={categoryId} onChange={(event) => { setCategoryId(event.target.value); setServiceId('') }}>
            <option value="">بدون دسته‌بندی</option>
            {catalog.categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}
          </select>
        </label>
        <label className="settings-field">
          <span>خدمات (اختیاری)</span>
          <select value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
            <option value="">بدون خدمات</option>
            {availableServices.map((service) => <option value={service.id} key={service.id}>{service.name}</option>)}
          </select>
        </label>
        {error && <p className="catalog-feedback error" role="alert">{error}</p>}
        {success && <p className="catalog-feedback success" role="status">{success}</p>}
        <button className="primary-button catalog-submit" type="submit"><Icon name="plus" size={16} /> ثبت رویداد</button>
      </form>
      <div className="event-admin-list">
        <h3>رویدادهای ثبت‌شده <span className="category-service-count">{new Intl.NumberFormat('fa-IR').format(events.length)}</span></h3>
        {events.length === 0 ? (
          <p className="managed-empty">هنوز رویدادی ثبت نکرده‌اید.</p>
        ) : [...events].sort((first, second) => first.startDate.localeCompare(second.startDate)).map((item) => {
          const linkedService = catalog.services.find((service) => service.id === item.serviceId)
          const linkedCategory = catalog.categories.find((category) => category.id === item.categoryId)
            ?? catalog.categories.find((category) => category.id === linkedService?.categoryId)
          return (
            <article className="panel event-admin-row" key={item.id}>
              <div>
                <h4>{item.title}</h4>
                <p>{formatPersianDate(item.startDate)} تا {formatPersianDate(item.endDate)}</p>
                <small>{linkedCategory ? `دسته‌بندی: ${linkedCategory.name}` : 'بدون دسته‌بندی'}</small>
                <small>{linkedService ? `خدمات: ${linkedService.name}` : 'بدون خدمات'}</small>
              </div>
              <button type="button" className="event-delete-button" aria-label={`حذف رویداد ${item.title}`} onClick={() => {
                void deleteEvent(item.id).then(() => {
                  setError('')
                  setSuccess('رویداد حذف شد.')
                }).catch((cause: unknown) => {
                  setError(cause instanceof Error ? cause.message : 'حذف رویداد انجام نشد.')
                  setSuccess('')
                })
              }}><Icon name="trash" size={17} /></button>
            </article>
          )
        })}
      </div>
    </section>
  )
}

function SocialNetworksSettingsPage({ networks, onSave }: {
  networks: SocialNetwork[]
  onSave: (networks: SocialNetwork[]) => boolean | Promise<boolean>
}) {
  const [drafts, setDrafts] = useState<SocialNetwork[]>(networks)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const updateNetwork = (id: string, updates: Partial<SocialNetwork>) => {
    setDrafts((current) => current.map((network) => network.id === id ? { ...network, ...updates } : network))
    setError('')
    setSuccess('')
  }

  const addNetwork = () => {
    const id = `social-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
    setDrafts((current) => [...current, { id, url: '', icon: '' }])
    setError('')
    setSuccess('')
  }

  const save = async () => {
    const normalized = drafts.map((network) => ({ ...network, url: network.url.trim() }))
    if (normalized.some((network) => !isHttpUrl(network.url))) {
      setError('برای هر شبکه، لینک معتبر با شروع http:// یا https:// وارد کنید.')
      setSuccess('')
      return
    }
    if (normalized.some((network) => !network.icon)) {
      setError('برای هر شبکه، یک آیکن بارگذاری کنید.')
      setSuccess('')
      return
    }
    if (!await onSave(normalized)) {
      setError('ذخیره‌سازی روی سرور انجام نشد؛ دوباره تلاش کنید.')
      setSuccess('')
      return
    }
    setDrafts(normalized)
    setError('')
    setSuccess('شبکه‌های اجتماعی ذخیره شدند.')
  }

  const uploadIcon = (id: string, file: File) => {
    void createCatalogIcon(file).then((icon) => updateNetwork(id, { icon })).catch((cause: unknown) => {
      setError(cause instanceof Error ? cause.message : 'آیکن بارگذاری نشد.')
      setSuccess('')
    })
  }

  return (
    <section className="settings-section social-settings-page">
      <div className="settings-section-heading">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> نمایش در هدر</span>
          <h2>شبکه‌های اجتماعی</h2>
          <p>برای هر شبکه، لینک و آیکن دلخواه را اضافه کنید تا کنار جست‌وجوی هدر نمایش داده شود.</p>
        </div>
        <button className="secondary-button" type="button" onClick={addNetwork}><Icon name="plus" size={16} /> افزودن شبکه</button>
      </div>
      {drafts.length === 0 ? (
        <div className="panel social-networks-empty">هنوز شبکه‌ای اضافه نشده است.</div>
      ) : (
        <div className="social-networks-list">
          {drafts.map((network, index) => (
            <article className="panel social-network-row" key={network.id}>
              <label className="settings-field">
                <span>لینک شبکهٔ {new Intl.NumberFormat('fa-IR').format(index + 1)}</span>
                <input type="url" dir="ltr" value={network.url} placeholder="https://example.com/your-page" onChange={(event) => updateNetwork(network.id, { url: event.target.value })} />
              </label>
              <IconUploadField
                label="آیکن شبکه"
                value={network.icon}
                onUpload={(file) => uploadIcon(network.id, file)}
                onRemove={() => updateNetwork(network.id, { icon: '' })}
              />
              <button className="icon-button social-network-delete" type="button" aria-label="حذف شبکه" onClick={() => {
                setDrafts((current) => current.filter((item) => item.id !== network.id))
                setError('')
                setSuccess('')
              }}><Icon name="trash" size={17} /></button>
            </article>
          ))}
        </div>
      )}
      {error && <p className="catalog-feedback error" role="alert">{error}</p>}
      {success && <p className="catalog-feedback success" role="status">{success}</p>}
      <button className="primary-button catalog-submit" type="button" onClick={save}><Icon name="check" size={16} /> ذخیره شبکه‌ها</button>
    </section>
  )
}

function ContactInfoSettingsPage({ info, onSave }: {
  info: ContactInfo
  onSave: (info: ContactInfo) => boolean | Promise<boolean>
}) {
  const [draft, setDraft] = useState<ContactInfo>(info)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const save = async () => {
    const normalized = {
      address: draft.address.trim(),
      phone: draft.phone.trim(),
      mapUrl: draft.mapUrl.trim(),
    }

    if (!normalized.address) {
      setError('آدرس دفتر را وارد کنید.')
      setSuccess('')
      return
    }
    if (!/^[+\d\s()-]+$/.test(normalizeDigits(normalized.phone)) || !/\d/.test(normalizeDigits(normalized.phone))) {
      setError('شماره دفتر را به‌صورت معتبر وارد کنید.')
      setSuccess('')
      return
    }
    if (normalized.mapUrl && !isHttpUrl(normalized.mapUrl)) {
      setError('لینک نقشه باید با http:// یا https:// شروع شود.')
      setSuccess('')
      return
    }
    if (!await onSave(normalized)) {
      setError('ذخیرهٔ اطلاعات تماس روی سرور انجام نشد؛ دوباره تلاش کنید.')
      setSuccess('')
      return
    }

    setDraft(normalized)
    setError('')
    setSuccess('اطلاعات دفتر ذخیره شد.')
  }

  return (
    <section className="settings-section contact-info-settings">
      <div className="settings-section-heading">
        <div>
          <span className="eyebrow"><span className="eyebrow-dot" /> نمایش در صفحهٔ تماس با ما</span>
          <h2>اطلاعات دفتر</h2>
          <p>آدرس، تلفن و لینک موقعیت مکانی که کاربران در صفحهٔ «تماس با ما» می‌بینند.</p>
        </div>
      </div>
      <div className="contact-info-settings-grid">
        <label className="settings-field">
          <span>آدرس دفتر</span>
          <input value={draft.address} onChange={(event) => { setDraft((current) => ({ ...current, address: event.target.value })); setError(''); setSuccess('') }} />
        </label>
        <label className="settings-field">
          <span>شماره دفتر</span>
          <input type="tel" dir="ltr" value={draft.phone} onChange={(event) => { setDraft((current) => ({ ...current, phone: event.target.value })); setError(''); setSuccess('') }} />
        </label>
        <label className="settings-field">
          <span>لینک موقعیت روی نقشه (اختیاری)</span>
          <input type="url" dir="ltr" value={draft.mapUrl} placeholder="https://maps.google.com/..." onChange={(event) => { setDraft((current) => ({ ...current, mapUrl: event.target.value })); setError(''); setSuccess('') }} />
          <small>تا وقتی لینک وارد نکنید، در صفحهٔ تماس وضعیت «به‌زودی» نمایش داده می‌شود.</small>
        </label>
      </div>
      {error && <p className="catalog-feedback error" role="alert">{error}</p>}
      {success && <p className="catalog-feedback success" role="status">{success}</p>}
      <button className="primary-button catalog-submit" type="button" onClick={save}><Icon name="check" size={16} /> ذخیره اطلاعات دفتر</button>
    </section>
  )
}

function AdminSettingsPage({
  section,
  setSection,
  siteStyle,
  setSiteStyle,
  colleagueChatSettings,
  onSaveColleagueChatSettings,
  supportPageCode,
  onSaveSupportPageCode,
  onPreviewSupport,
  onOpenGoftinoSupport,
  socialNetworks,
  socialNetworksRevision,
  onSaveSocialNetworks,
  contactInfo,
  contactInfoRevision,
  onSaveContactInfo,
  printSettings,
  onSavePrintSettings,
  role,
  profileImage,
  onProfileImageChange,
  catalog,
  events,
  addCategory,
  addService,
  updateCategory,
  deleteCategory,
  updateService,
  deleteService,
  addEvent,
  deleteEvent,
}: {
  section: AdminSettingsSection
  setSection: (section: AdminSettingsSection) => void
  siteStyle: SiteStyle
  setSiteStyle: (siteStyle: SiteStyle) => void
  colleagueChatSettings: ColleagueChatSettings
  onSaveColleagueChatSettings: (settings: ColleagueChatSettings) => boolean | Promise<boolean>
  supportPageCode: string
  onSaveSupportPageCode: (code: string) => boolean | Promise<boolean>
  onPreviewSupport: () => void
  onOpenGoftinoSupport: () => void
  socialNetworks: SocialNetwork[]
  socialNetworksRevision: number
  onSaveSocialNetworks: (networks: SocialNetwork[]) => boolean | Promise<boolean>
  contactInfo: ContactInfo
  contactInfoRevision: number
  onSaveContactInfo: (info: ContactInfo) => boolean | Promise<boolean>
  printSettings: PrintSettings
  onSavePrintSettings: (settings: PrintSettings) => boolean | Promise<boolean>
  role: Role
  profileImage: string
  onProfileImageChange: (image: string | null) => boolean
  catalog: ServiceCatalogData
  events: AppEvent[]
  addCategory: (category: CatalogCategory) => Promise<CatalogCategory>
  addService: (service: CatalogService) => Promise<void>
  updateCategory: (category: CatalogCategory) => Promise<void>
  deleteCategory: (categoryId: string) => Promise<void>
  updateService: (service: CatalogService) => Promise<void>
  deleteService: (serviceId: string) => Promise<void>
  addEvent: (event: AppEvent) => Promise<void>
  deleteEvent: (eventId: string) => Promise<void>
}) {
  const sections: { id: AdminSettingsSection; label: string; icon: IconName }[] = [
    { id: 'profile', label: 'مشخصات من', icon: 'user' },
    { id: 'catalog', label: 'دسته‌بندی و خدمات', icon: 'grid' },
    { id: 'events', label: 'رویدادها', icon: 'calendar' },
    { id: 'print', label: 'چاپ و تکثیر', icon: 'printer' },
    { id: 'analytics', label: 'آمار بازدید سایت', icon: 'chart' },
    { id: 'seo', label: 'سئو سایت', icon: 'globe' },
    { id: 'security', label: 'امنیت سایت', icon: 'lock' },
    { id: 'payment', label: 'درگاه پرداخت', icon: 'wallet' },
    { id: 'chat', label: 'چت همکاران', icon: 'chat' },
    { id: 'support', label: 'پشتیبانی', icon: 'support' },
    { id: 'sms', label: 'ورود پیامکی، ایمیل', icon: 'phone' },
    { id: 'social', label: 'شبکه‌های اجتماعی', icon: 'globe' },
    { id: 'contact', label: 'اطلاعات تماس', icon: 'phone' },
    { id: 'appearance', label: 'تنظیمات ظاهری', icon: 'settings' },
  ]

  return (
    <div className="admin-settings-layout">
      <nav className="admin-settings-sidebar" aria-label="بخش‌های تنظیمات مدیریت">
        {sections.map((item) => (
          <button key={item.id} type="button" className={`admin-settings-link ${section === item.id ? 'active' : ''}`} aria-current={section === item.id ? 'page' : undefined} onClick={() => setSection(item.id)}>
            <Icon name={item.icon} size={17} />
            <span>{item.label}</span>
          </button>
        ))}
      </nav>
      <div className="admin-settings-content">
        {section === 'profile' ? (
          <ProfileSettings role={role} avatarImage={profileImage} onAvatarChange={onProfileImageChange} />
        ) : section === 'catalog' ? (
          <CatalogManager catalog={catalog} addCategory={addCategory} addService={addService} updateCategory={updateCategory} deleteCategory={deleteCategory} updateService={updateService} deleteService={deleteService} />
        ) : section === 'events' ? (
          <EventManager events={events} catalog={catalog} addEvent={addEvent} deleteEvent={deleteEvent} />
        ) : section === 'print' ? (
          <PrintSettingsPage settings={printSettings} onSave={onSavePrintSettings} />
        ) : section === 'analytics' ? (
          <SiteTrafficAnalyticsPage />
        ) : section === 'seo' ? (
          <SeoToolsPage />
        ) : section === 'security' ? (
          <AdminSecurityDashboard />
        ) : section === 'payment' ? (
          <PaymentGatewaySettingsPage />
        ) : section === 'chat' ? (
          <ColleagueChatSettingsPage settings={colleagueChatSettings} onSave={onSaveColleagueChatSettings} />
        ) : section === 'support' ? (
          <SupportSettingsPage code={supportPageCode} onSave={onSaveSupportPageCode} onPreview={onPreviewSupport} onOpenGoftino={onOpenGoftinoSupport} />
        ) : section === 'sms' ? (
          <SmsOtpSettingsPage />
        ) : section === 'social' ? (
          <SocialNetworksSettingsPage key={socialNetworksRevision} networks={socialNetworks} onSave={onSaveSocialNetworks} />
        ) : section === 'contact' ? (
          <ContactInfoSettingsPage key={contactInfoRevision} info={contactInfo} onSave={onSaveContactInfo} />
        ) : (
          <AppearanceSettings siteStyle={siteStyle} setSiteStyle={setSiteStyle} />
        )}
      </div>
    </div>
  )
}

function PrintSettingsPage({ settings, onSave }: {
  settings: PrintSettings
  onSave: (settings: PrintSettings) => boolean | Promise<boolean>
}) {
  const [mode, setMode] = useState<PrintMode>('blackAndWhite')
  const [selectedPaperId, setSelectedPaperId] = useState<PrintPaperId | null>(null)
  const [draft, setDraft] = useState({
    oneSidedTextPrice: '',
    twoSidedTextPrice: '',
    oneSidedImagePrice: '',
    twoSidedImagePrice: '',
    oneSidedTextAndImagePrice: '',
    twoSidedTextAndImagePrice: '',
  })
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null)

  const selectedPaper = selectedPaperId
    ? settings[mode][selectedPaperId]
    : null
  const selectedPaperType = printPaperTypes.find((paper) => paper.id === selectedPaperId)

  const handleModeChange = (nextMode: PrintMode) => {
    setMode(nextMode)
    setSelectedPaperId(null)
    setDraft({
      oneSidedTextPrice: '',
      twoSidedTextPrice: '',
      oneSidedImagePrice: '',
      twoSidedImagePrice: '',
      oneSidedTextAndImagePrice: '',
      twoSidedTextAndImagePrice: '',
    })
    setFeedback(null)
  }

  const handlePaperSelect = (paperId: PrintPaperId) => {
    const paper = settings[mode][paperId]
    setSelectedPaperId(paperId)
    setDraft({
      oneSidedTextPrice: paper.oneSidedTextPrice > 0 ? String(paper.oneSidedTextPrice) : '',
      twoSidedTextPrice: paper.twoSidedTextPrice > 0 ? String(paper.twoSidedTextPrice) : '',
      oneSidedImagePrice: paper.oneSidedImagePrice > 0 ? String(paper.oneSidedImagePrice) : '',
      twoSidedImagePrice: paper.twoSidedImagePrice > 0 ? String(paper.twoSidedImagePrice) : '',
      oneSidedTextAndImagePrice: paper.oneSidedTextAndImagePrice > 0 ? String(paper.oneSidedTextAndImagePrice) : '',
      twoSidedTextAndImagePrice: paper.twoSidedTextAndImagePrice > 0 ? String(paper.twoSidedTextAndImagePrice) : '',
    })
    setFeedback(null)
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedPaperId) return

    const oneSidedTextPrice = Number(draft.oneSidedTextPrice)
    const twoSidedTextPrice = Number(draft.twoSidedTextPrice)
    const oneSidedImagePrice = Number(draft.oneSidedImagePrice)
    const twoSidedImagePrice = Number(draft.twoSidedImagePrice)
    const oneSidedTextAndImagePrice = Number(draft.oneSidedTextAndImagePrice)
    const twoSidedTextAndImagePrice = Number(draft.twoSidedTextAndImagePrice)
    if (!Number.isSafeInteger(oneSidedTextPrice) || oneSidedTextPrice < 1
      || !Number.isSafeInteger(twoSidedTextPrice) || twoSidedTextPrice < 1
      || !Number.isSafeInteger(oneSidedImagePrice) || oneSidedImagePrice < 1
      || !Number.isSafeInteger(twoSidedImagePrice) || twoSidedImagePrice < 1
      || !Number.isSafeInteger(oneSidedTextAndImagePrice) || oneSidedTextAndImagePrice < 1
      || !Number.isSafeInteger(twoSidedTextAndImagePrice) || twoSidedTextAndImagePrice < 1) {
      setFeedback({ message: 'هر شش قیمت باید عدد صحیح بزرگ‌تر از صفر باشد.', isError: true })
      return
    }

    const nextSettings: PrintSettings = {
      ...settings,
      [mode]: {
        ...settings[mode],
        [selectedPaperId]: {
          oneSidedTextPrice,
          twoSidedTextPrice,
          oneSidedImagePrice,
          twoSidedImagePrice,
          oneSidedTextAndImagePrice,
          twoSidedTextAndImagePrice,
        },
      },
    }
    let saved = false
    try {
      saved = await onSave(nextSettings)
    } catch (error) {
      console.error('Could not persist print prices.', error)
    }
    if (!saved) {
      setFeedback({ message: 'ذخیره تنظیمات انجام نشد. فضای ذخیره‌سازی مرورگر را بررسی کنید.', isError: true })
      return
    }

    setFeedback({ message: 'تنظیمات این برگه ذخیره شد.', isError: false })
  }

  const formatPrice = (price: number) => price > 0
    ? `${new Intl.NumberFormat('fa-IR').format(price)} ریال`
    : 'ثبت نشده'

  return (
    <section className="panel appearance-panel print-settings-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="printer" size={19} /></span>
          <div><h2>تنظیمات چاپ و تکثیر</h2><p>نوع چاپ و برگه را انتخاب کنید و قیمت‌های چاپ را ثبت کنید.</p></div>
        </div>
      </div>

      <div className="print-mode-buttons" role="group" aria-label="نوع چاپ">
        <button type="button" className={`print-mode-button ${mode === 'blackAndWhite' ? 'active' : ''}`} aria-pressed={mode === 'blackAndWhite'} onClick={() => handleModeChange('blackAndWhite')}>
          <Icon name="printer" size={18} />
          <span>چاپ سیاه و سفید</span>
        </button>
        <button type="button" className={`print-mode-button ${mode === 'color' ? 'active' : ''}`} aria-pressed={mode === 'color'} onClick={() => handleModeChange('color')}>
          <Icon name="printer" size={18} />
          <span>چاپ رنگی</span>
        </button>
      </div>

      <div className="print-paper-section">
        <h3>انواع برگه</h3>
        <div className="print-paper-grid" role="group" aria-label="انتخاب نوع برگه">
          {printPaperTypes.map((paper) => {
            const prices = settings[mode][paper.id]
            return (
              <button
                type="button"
                key={paper.id}
                className={`print-paper-button ${selectedPaperId === paper.id ? 'active' : ''}`}
                aria-pressed={selectedPaperId === paper.id}
                onClick={() => handlePaperSelect(paper.id)}
              >
                <span className="print-paper-size-mark">{paper.label}</span>
                <strong>{paper.label}</strong>
                <small>{paper.dimensions}</small>
                <span className="print-paper-price-status">{prices.oneSidedTextPrice > 0 && prices.twoSidedTextPrice > 0 && prices.oneSidedImagePrice > 0 && prices.twoSidedImagePrice > 0 && prices.oneSidedTextAndImagePrice > 0 && prices.twoSidedTextAndImagePrice > 0 ? 'قیمت ثبت شده' : 'قیمت ثبت نشده'}</span>
              </button>
            )
          })}
        </div>
      </div>

      {selectedPaperId && selectedPaperType && selectedPaper && (
        <form className="print-paper-form" onSubmit={handleSubmit}>
          <div className="print-paper-form-heading">
            <div>
              <h3>قیمت‌های برگه {selectedPaperType.label}</h3>
              <p>{mode === 'blackAndWhite' ? 'چاپ سیاه و سفید' : 'چاپ رنگی'} · قیمت هر نسخه بر حسب ریال</p>
            </div>
          </div>
          <div className="print-price-grid">
            <label className="settings-field">
              قیمت چاپ متن یک‌رو (ریال)
              <GroupedMoneyInput min="1" step="1" value={draft.oneSidedTextPrice} onValueChange={(value) => setDraft((current) => ({ ...current, oneSidedTextPrice: value }))} required />
              <small>فعلی: {formatPrice(selectedPaper.oneSidedTextPrice)}</small>
            </label>
            <label className="settings-field">
              قیمت چاپ متن دورو (ریال)
              <GroupedMoneyInput min="1" step="1" value={draft.twoSidedTextPrice} onValueChange={(value) => setDraft((current) => ({ ...current, twoSidedTextPrice: value }))} required />
              <small>فعلی: {formatPrice(selectedPaper.twoSidedTextPrice)}</small>
            </label>
            <label className="settings-field">
              قیمت چاپ تصویر یک‌رو (ریال)
              <GroupedMoneyInput min="1" step="1" value={draft.oneSidedImagePrice} onValueChange={(value) => setDraft((current) => ({ ...current, oneSidedImagePrice: value }))} required />
              <small>فعلی: {formatPrice(selectedPaper.oneSidedImagePrice)}</small>
            </label>
            <label className="settings-field">
              قیمت چاپ تصویر دورو (ریال)
              <GroupedMoneyInput min="1" step="1" value={draft.twoSidedImagePrice} onValueChange={(value) => setDraft((current) => ({ ...current, twoSidedImagePrice: value }))} required />
              <small>فعلی: {formatPrice(selectedPaper.twoSidedImagePrice)}</small>
            </label>
            <label className="settings-field">
              قیمت چاپ متن و تصویر ترکیبی یک‌رو (ریال)
              <GroupedMoneyInput min="1" step="1" value={draft.oneSidedTextAndImagePrice} onValueChange={(value) => setDraft((current) => ({ ...current, oneSidedTextAndImagePrice: value }))} required />
              <small>فعلی: {formatPrice(selectedPaper.oneSidedTextAndImagePrice)}</small>
            </label>
            <label className="settings-field">
              قیمت چاپ متن و تصویر ترکیبی دورو (ریال)
              <GroupedMoneyInput min="1" step="1" value={draft.twoSidedTextAndImagePrice} onValueChange={(value) => setDraft((current) => ({ ...current, twoSidedTextAndImagePrice: value }))} required />
              <small>فعلی: {formatPrice(selectedPaper.twoSidedTextAndImagePrice)}</small>
            </label>
          </div>
          <button className="primary-button print-settings-save" type="submit">ذخیره تنظیمات برگه</button>
        </form>
      )}
      {feedback && <p className={`catalog-feedback ${feedback.isError ? 'error' : 'success'}`} role={feedback.isError ? 'alert' : 'status'}>{feedback.message}</p>}
      <p className="print-settings-storage-note">قیمت‌های هر نوع چاپ در همین مرورگر ذخیره می‌شوند.</p>
    </section>
  )
}

function ColleagueChatSettingsPage({ settings, onSave }: {
  settings: ColleagueChatSettings
  onSave: (settings: ColleagueChatSettings) => boolean | Promise<boolean>
}) {
  const [draft, setDraft] = useState(settings)
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!await onSave(draft)) {
      setFeedback({ message: 'ذخیرهٔ تنظیمات روی سرور انجام نشد.', isError: true })
      return
    }

    setFeedback({ message: 'تنظیمات چت همکاران ذخیره شد.', isError: false })
  }

  return (
    <section className="panel appearance-panel colleague-chat-settings-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="chat" size={19} /></span>
          <div><h2>تنظیمات چت همکاران</h2><p>دسترسی، حجم فایل و زمان نگهداری پیام‌ها را مدیریت کنید.</p></div>
        </div>
      </div>
      <form className="colleague-chat-settings-form" onSubmit={handleSubmit}>
        <label className="colleague-chat-setting-toggle">
          <input
            type="checkbox"
            checked={draft.enabled}
            onChange={(event) => {
              const enabled = event.currentTarget.checked
              setDraft((current) => ({ ...current, enabled }))
              setFeedback(null)
            }}
          />
          <span className="colleague-chat-setting-switch" aria-hidden="true"><i /></span>
          <span className="colleague-chat-setting-copy">
            <strong>فعال بودن چت همکاران</strong>
            <small>با خاموش کردن این گزینه، دسترسی مدیران و اپراتورها به چت بسته می‌شود.</small>
          </span>
        </label>
        <label className="settings-field">
          حداکثر حجم فایل ارسالی
          <select
            value={draft.maxFileSizeMb}
            onChange={(event) => {
              const value = Number(event.currentTarget.value)
              if (value === 1 || value === 2) {
                setDraft((current) => ({ ...current, maxFileSizeMb: value }))
                setFeedback(null)
              }
            }}
          >
            <option value={1}>۱ مگابایت</option>
            <option value={2}>۲ مگابایت</option>
          </select>
        </label>
        <label className="settings-field">
          پاک‌سازی خودکار پیام‌های قدیمی
          <select
            value={draft.retentionHours}
            onChange={(event) => {
              const value = Number(event.currentTarget.value)
              if (value === 12 || value === 24) {
                setDraft((current) => ({ ...current, retentionHours: value }))
                setFeedback(null)
              }
            }}
          >
            <option value={12}>پس از ۱۲ ساعت</option>
            <option value={24}>پس از ۲۴ ساعت</option>
          </select>
        </label>
        <button className="primary-button settings-save" type="submit">ذخیره تنظیمات</button>
        <p className="colleague-chat-settings-note">تنظیمات و پیام‌ها در همین مرورگر ذخیره می‌شوند. تا وقتی برنامه باز است، پاک‌سازی هر دقیقه بررسی می‌شود.</p>
        {feedback && <p className={`catalog-feedback ${feedback.isError ? 'error' : 'success'}`} role={feedback.isError ? 'alert' : 'status'}>{feedback.message}</p>}
      </form>
    </section>
  )
}

function SupportSettingsPage({ code, onSave, onPreview, onOpenGoftino }: {
  code: string
  onSave: (code: string) => boolean | Promise<boolean>
  onPreview: () => void
  onOpenGoftino: () => void
}) {
  const [activeMode, setActiveMode] = useState<'online' | 'assistant'>('online')
  const [draft, setDraft] = useState(code)
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null)

  const saveDraft = async (): Promise<boolean> => {
    if (!await onSave(draft)) {
      setFeedback({ message: 'ذخیرهٔ کد روی سرور انجام نشد.', isError: true })
      return false
    }

    setFeedback({ message: 'کد صفحهٔ پشتیبانی ذخیره شد.', isError: false })
    return true
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await saveDraft()
  }

  const handlePreview = async () => {
    if (await saveDraft()) onPreview()
  }

  return (
    <section className="panel appearance-panel print-settings-panel support-settings-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="support" size={19} /></span>
          <div><h2>تنظیمات پشتیبانی</h2><p>پشتیبانی آنلاین را تنظیم کنید یا دستیار هوش مصنوعی را انتخاب کنید.</p></div>
        </div>
      </div>
      <div className="print-mode-buttons support-mode-buttons" role="group" aria-label="روش پشتیبانی">
        <button type="button" className={`print-mode-button ${activeMode === 'online' ? 'active' : ''}`} aria-pressed={activeMode === 'online'} onClick={() => { setActiveMode('online'); setFeedback(null); onOpenGoftino() }}>
          <Icon name="chat" size={18} />
          <span>پشتیبانی آنلاین</span>
        </button>
        <button type="button" className={`print-mode-button ${activeMode === 'assistant' ? 'active' : ''}`} aria-pressed={activeMode === 'assistant'} onClick={() => { setActiveMode('assistant'); setFeedback(null) }}>
          <Icon name="sparkle" size={18} />
          <span>دستیار هوش مصنوعی</span>
        </button>
      </div>
      {activeMode === 'online' ? (
        <form className="support-settings-form" onSubmit={handleSubmit}>
          <label className="settings-field support-code-field">
            کد کامپوننت React صفحهٔ پشتیبانی
            <textarea
              className="support-code-editor"
              dir="ltr"
              spellCheck={false}
              maxLength={50000}
              value={draft}
              onChange={(event) => { setDraft(event.target.value); setFeedback(null) }}
              placeholder={'function SupportPage() {\n  return (\n    <main dir="rtl">\n      <h1>پشتیبانی آنلاین</h1>\n      <p>چطور می‌تونم کمکتون کنم؟</p>\n    </main>\n  )\n}'}
              aria-label="کد React صفحه پشتیبانی آنلاین"
            />
            <small>یک کامپوننت با نام SupportPage و JSX وارد کنید؛ React در محیطی ایزوله اجرا می‌شود.</small>
          </label>
          <div className="support-settings-actions">
            <button className="primary-button settings-save" type="submit">ذخیره کد</button>
            <button className="print-mode-button support-preview-button" type="button" onClick={handlePreview}>ذخیره و پیش‌نمایش کد React</button>
          </div>
          <p className="colleague-chat-settings-note">این نسخه، کد را فقط در همین مرورگر ذخیره می‌کند. برای انتشار مشترک بین کاربران به بک‌اند نیاز است.</p>
          {feedback && <p className={`catalog-feedback ${feedback.isError ? 'error' : 'success'}`} role={feedback.isError ? 'alert' : 'status'}>{feedback.message}</p>}
        </form>
      ) : (
        <div className="support-ai-placeholder">
          <span className="metric-icon purple"><Icon name="sparkle" size={20} /></span>
          <div><strong>دستیار هوش مصنوعی</strong><p>این گزینه فعلاً آمادهٔ اتصال به سرویس هوش مصنوعی نیست.</p></div>
        </div>
      )}
    </section>
  )
}

type MessagingSettingsChannel = {
  provider: string
  enabled: boolean
  configured: boolean
  credentials: Record<string, string>
  configuredSecrets: Record<string, boolean>
}
type MessagingSettingsForm = { sms: MessagingSettingsChannel; email: MessagingSettingsChannel }
type MessagingField = { key: string; label: string; placeholder?: string; secret?: boolean; select?: string[] }

const messagingProviders = {
  sms: [
    { id: 'disabled', label: 'غیرفعال' },
    { id: 'melipayamak', label: 'ملی‌پیامک' },
    { id: 'kavenegar', label: 'کاوه‌نگار' },
    { id: 'smsir', label: 'SMS.ir' },
    { id: 'ippanel', label: 'IPPanel' },
    { id: 'ghasedak', label: 'قاصدک' },
  ],
  email: [
    { id: 'disabled', label: 'غیرفعال' },
    { id: 'resend', label: 'Resend' },
    { id: 'smtp', label: 'SMTP عمومی (Liara، Mailerino و سایر سرویس‌ها)' },
  ],
} as const

const messagingFields: Record<string, MessagingField[]> = {
  melipayamak: [
    { key: 'username', label: 'نام کاربری', secret: true },
    { key: 'password', label: 'رمز عبور یا API Key', secret: true },
    { key: 'sender', label: 'شماره فرستنده', placeholder: 'برای ارسال با خط اختصاصی' },
    { key: 'bodyId', label: 'شناسه الگوی OTP', placeholder: 'در صورت استفاده از خط خدماتی' },
  ],
  kavenegar: [
    { key: 'apiKey', label: 'کلید API', secret: true },
    { key: 'template', label: 'نام الگوی اعتبارسنجی' },
  ],
  smsir: [
    { key: 'apiKey', label: 'کلید API', secret: true },
    { key: 'templateId', label: 'شناسه قالب' },
    { key: 'parameterName', label: 'نام متغیر کد', placeholder: 'Code' },
  ],
  ippanel: [
    { key: 'apiKey', label: 'توکن API', secret: true },
    { key: 'sender', label: 'شماره فرستنده' },
    { key: 'patternCode', label: 'کد الگو' },
    { key: 'parameterName', label: 'نام متغیر کد', placeholder: 'code' },
  ],
  ghasedak: [
    { key: 'apiKey', label: 'کلید API', secret: true },
    { key: 'template', label: 'شناسه الگوی اعتبارسنجی' },
    { key: 'type', label: 'نوع الگو', placeholder: '1' },
  ],
  resend: [
    { key: 'apiKey', label: 'کلید API', secret: true },
    { key: 'from', label: 'نشانی فرستنده', placeholder: 'login@example.com' },
  ],
  smtp: [
    { key: 'host', label: 'نشانی SMTP', placeholder: 'smtp.example.com' },
    { key: 'port', label: 'درگاه', placeholder: '587' },
    { key: 'secure', label: 'اتصال امن', select: ['false', 'true'] },
    { key: 'username', label: 'نام کاربری', secret: true },
    { key: 'password', label: 'رمز عبور', secret: true },
    { key: 'from', label: 'نشانی فرستنده', placeholder: 'login@example.com' },
  ],
}

function SmsOtpSettingsPage() {
  const [settings, setSettings] = useState<MessagingSettingsForm | null>(null)
  const [tab, setTab] = useState<'sms' | 'email'>('sms')
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    void apiRequest<MessagingSettingsForm>('/admin/messaging-settings').then((result) => {
      if (active) setSettings(result)
    }).catch((cause: unknown) => {
      console.error('Could not load messaging settings.', cause)
      if (active) setError(cause instanceof Error ? cause.message : 'تنظیمات پیامک و ایمیل دریافت نشد.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const updateChannel = (channel: 'sms' | 'email', update: Partial<MessagingSettingsChannel>) => {
    setSettings((current) => current ? { ...current, [channel]: { ...current[channel], ...update } } : current)
  }

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!settings) return
    setSaving(true)
    setError('')
    setFeedback('')
    try {
      const saved = await apiRequest<MessagingSettingsForm>('/admin/messaging-settings', {
        method: 'PUT',
        body: JSON.stringify({
          sms: { provider: settings.sms.provider, enabled: settings.sms.enabled, credentials: settings.sms.credentials },
          email: { provider: settings.email.provider, enabled: settings.email.enabled, credentials: settings.email.credentials },
        }),
      })
      setSettings(saved)
      setFeedback('تنظیمات اتصال با موفقیت ذخیره شد.')
    } catch (cause) {
      console.error('Could not save messaging settings.', cause)
      setError(cause instanceof Error ? cause.message : 'ذخیرهٔ تنظیمات انجام نشد.')
    } finally {
      setSaving(false)
    }
  }

  const channel = settings?.[tab]
  const fields = channel ? messagingFields[channel.provider] ?? [] : []
  const providerChoices = messagingProviders[tab]
  const channelIsConfigured = Boolean(channel?.configured && channel.enabled)
  const setCredential = (key: string, value: string) => {
    if (!channel) return
    updateChannel(tab, { credentials: { ...channel.credentials, [key]: value } })
  }

  return (
    <section className="panel appearance-panel print-settings-panel messaging-settings-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name={tab === 'sms' ? 'phone' : 'send'} size={19} /></span>
          <div><h2>تنظیمات ورود پیامکی و ایمیل</h2><p>اطلاعات محرمانه در سرور رمزگذاری می‌شوند و مقدار ذخیره‌شده دوباره در پنل نمایش داده نمی‌شود.</p></div>
        </div>
      </div>
      <div className="messaging-settings-tabs" role="tablist" aria-label="روش ارسال کد ورود">
        <button type="button" role="tab" aria-selected={tab === 'sms'} className={tab === 'sms' ? 'active' : ''} onClick={() => { setTab('sms'); setError(''); setFeedback('') }}>
          <Icon name="phone" size={17} /> پیامک
        </button>
        <button type="button" role="tab" aria-selected={tab === 'email'} className={tab === 'email' ? 'active' : ''} onClick={() => { setTab('email'); setError(''); setFeedback('') }}>
          <Icon name="send" size={17} /> ایمیل
        </button>
      </div>
      {error && <p className="catalog-feedback error" role="alert">{error}</p>}
      {loading && <p role="status">در حال دریافت تنظیمات…</p>}
      {settings && channel && <form className="messaging-settings-form" onSubmit={(event) => void handleSave(event)}>
        <label className="messaging-settings-provider">
          <span>سرویس‌دهنده</span>
          <select value={channel.provider} onChange={(event) => updateChannel(tab, {
            provider: event.target.value,
            enabled: event.target.value === 'disabled' ? false : channel.enabled,
            credentials: event.target.value === 'smtp' ? { secure: 'false' }
              : event.target.value === 'smsir' ? { parameterName: 'Code' }
                : event.target.value === 'ippanel' ? { parameterName: 'code' }
                  : event.target.value === 'ghasedak' ? { type: '1' } : {},
            configuredSecrets: {},
            configured: false,
          })}>
            {providerChoices.map((provider) => <option key={provider.id} value={provider.id}>{provider.label}</option>)}
          </select>
        </label>
        {channel.provider !== 'disabled' && <label className="messaging-settings-toggle">
          <input type="checkbox" checked={channel.enabled} onChange={(event) => updateChannel(tab, { enabled: event.target.checked })} />
          <span>فعال‌کردن ارسال {tab === 'sms' ? 'پیامک' : 'ایمیل'} کد ورود</span>
        </label>}
        {fields.length > 0 && <div className="messaging-settings-fields">
          {fields.map((field) => <label key={field.key}>
            <span>{field.label}</span>
            {field.select ? (
              <select value={channel.credentials[field.key] ?? field.select[0]} onChange={(event) => setCredential(field.key, event.target.value)}>
                {field.select.map((value) => <option key={value} value={value}>{value === 'true' ? 'بله' : 'خیر'}</option>)}
              </select>
            ) : (
              <input
                type={field.secret ? 'password' : 'text'}
                autoComplete={field.secret ? 'new-password' : undefined}
                value={channel.credentials[field.key] ?? ''}
                placeholder={field.secret && channel.configuredSecrets[field.key] ? 'ذخیره شده؛ برای تغییر مقدار وارد کنید' : field.placeholder}
                onChange={(event) => setCredential(field.key, event.target.value)}
              />
            )}
          </label>)}
        </div>}
        {tab === 'sms' && channel.provider !== 'disabled' && <p className="messaging-settings-note">الگوی OTP را در پنل سرویس‌دهنده بسازید و نام متغیر کد را با تنظیمات همان الگو هماهنگ کنید.</p>}
        {tab === 'email' && channel.provider === 'smtp' && <p className="messaging-settings-note">این گزینه برای SMTP سرویس‌هایی مانند لیارا و میلرینو قابل استفاده است؛ اطلاعات پورت و TLS را مطابق پنل سرویس وارد کنید.</p>}
        <div className="messaging-settings-footer">
          <span className={channelIsConfigured ? 'configured' : 'not-configured'}>
            {channelIsConfigured ? 'اتصال پیکربندی شده' : 'اتصال پیکربندی نشده'}
          </span>
          <button className="primary-button settings-save" type="submit" disabled={saving || loading}>
            {saving ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}
          </button>
          {feedback && <p className="catalog-feedback success" role="status">{feedback}</p>}
        </div>
      </form>}
    </section>
  )
}

function OperatorPayslipPage() {
  const [year, setYear] = useState(currentPersianYear)
  const [month, setMonth] = useState(currentPersianMonth)
  const [previewPeriod, setPreviewPeriod] = useState<{ year: number; month: number } | null>(null)
  const [feedback, setFeedback] = useState('')

  const showPayslipPreview = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const normalizedYear = normalizeDigits(year).trim()
    if (!/^\d{4}$/.test(normalizedYear)) {
      setFeedback('سال را به‌صورت چهاررقمی وارد کنید.')
      setPreviewPeriod(null)
      return
    }

    const yearNumber = Number(normalizedYear)
    if (yearNumber < 1300 || yearNumber > Number(currentPersianYear)) {
      setFeedback(`سال باید بین ۱۳۰۰ و ${new Intl.NumberFormat('fa-IR').format(Number(currentPersianYear))} باشد.`)
      setPreviewPeriod(null)
      return
    }

    const monthNumber = Number(month)
    if (!Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > persianMonthNames.length) {
      setFeedback('ماه انتخاب‌شده معتبر نیست.')
      setPreviewPeriod(null)
      return
    }

    setPreviewPeriod({ year: yearNumber, month: monthNumber })
    setFeedback('')
  }

  const periodLabel = previewPeriod
    ? `${persianMonthNames[previewPeriod.month - 1]} ${new Intl.NumberFormat('fa-IR').format(previewPeriod.year)}`
    : ''

  const downloadPayslipPdf = () => {
    if (!previewPeriod) {
      setFeedback('ابتدا ماه و سال را انتخاب و پیش‌نمایش فیش را مشاهده کنید.')
      return
    }

    const printWindow = window.open('', '_blank')
    if (!printWindow) {
      setFeedback('پنجرهٔ دریافت PDF باز نشد؛ اجازهٔ بازشدن پنجره‌های جدید را فعال کنید.')
      return
    }

    const htmlEscapeMap: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    const escapedPeriodLabel = periodLabel.replace(/[&<>"']/g, (character) => htmlEscapeMap[character] ?? character)
    printWindow.document.open()
    printWindow.document.write(`<!doctype html>
<html lang="fa" dir="rtl">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>پیش‌نمایش فیش حقوقی</title>
  <style>
    @page { size: A4; margin: 18mm; }
    body { margin: 0; color: #34364b; font-family: Tahoma, Arial, sans-serif; direction: rtl; }
    main { padding: 28px; border: 1px solid #d1d3df; border-radius: 12px; }
    h1 { margin: 0 0 24px; font-size: 22px; }
    p { margin: 0; font-size: 15px; line-height: 2; }
    .period { margin-bottom: 18px; font-weight: 700; }
    .note { padding-top: 16px; border-top: 1px solid #d1d3df; color: #707589; }
  </style>
</head>
<body>
  <main>
    <h1>پیش‌نمایش فیش حقوقی</h1>
    <p class="period">دورهٔ فیش: ${escapedPeriodLabel}</p>
    <p class="note">ساختار و جزئیات فیش حقوقی در مرحلهٔ بعد طراحی می‌شود.</p>
  </main>
</body>
</html>`)
    printWindow.document.close()
    printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true })
    printWindow.focus()
    printWindow.print()
    setFeedback('برای دریافت PDF، در پنجرهٔ چاپ گزینهٔ «ذخیره به‌صورت PDF» را انتخاب کنید.')
  }

  const downloadPayslipImage = () => {
    if (!previewPeriod) {
      setFeedback('ابتدا ماه و سال را انتخاب و پیش‌نمایش فیش را مشاهده کنید.')
      return
    }

    const canvas = document.createElement('canvas')
    canvas.width = 1200
    canvas.height = 700
    const context = canvas.getContext('2d')
    if (!context) {
      setFeedback('ساخت تصویر پیش‌نمایش در این مرورگر ممکن نیست.')
      return
    }

    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.strokeStyle = '#d1d3df'
    context.lineWidth = 2
    context.strokeRect(36, 36, canvas.width - 72, canvas.height - 72)
    context.direction = 'rtl'
    context.textAlign = 'right'
    context.fillStyle = '#34364b'
    context.font = 'bold 38px Tahoma, Arial, sans-serif'
    context.fillText('پیش‌نمایش فیش حقوقی', canvas.width - 84, 125)
    context.font = 'bold 28px Tahoma, Arial, sans-serif'
    context.fillText(`دورهٔ فیش: ${periodLabel}`, canvas.width - 84, 205)
    context.strokeStyle = '#e2e3eb'
    context.beginPath()
    context.moveTo(84, 250)
    context.lineTo(canvas.width - 84, 250)
    context.stroke()
    context.fillStyle = '#707589'
    context.font = '24px Tahoma, Arial, sans-serif'
    context.fillText('ساختار و جزئیات فیش حقوقی در مرحلهٔ بعد طراحی می‌شود.', canvas.width - 84, 315)

    canvas.toBlob((blob) => {
      if (!blob) {
        setFeedback('ساخت تصویر پیش‌نمایش ناموفق بود.')
        return
      }

      const imageUrl = URL.createObjectURL(blob)
      const downloadLink = document.createElement('a')
      downloadLink.href = imageUrl
      downloadLink.download = `payslip-${previewPeriod.year}-${previewPeriod.month.toString().padStart(2, '0')}.png`
      downloadLink.click()
      window.setTimeout(() => URL.revokeObjectURL(imageUrl), 1000)
      setFeedback('تصویر پیش‌نمایش فیش دریافت شد.')
    }, 'image/png')
  }

  return (
    <div className="operator-payslip-page">
      <section className="panel appearance-panel operator-payslip-panel">
        <div className="panel-heading">
          <div className="catalog-manager-heading">
            <span className="metric-icon purple"><Icon name="wallet" size={19} /></span>
            <div><h2>فیش حقوقی</h2><p>سال و ماه فیش موردنظر را انتخاب کنید.</p></div>
          </div>
        </div>
        <form className="payslip-period-form" onSubmit={showPayslipPreview}>
          <div className="payslip-period-fields">
            <label className="settings-field">
              سال
              <input
                type="text"
                inputMode="numeric"
                dir="ltr"
                maxLength={4}
                value={year}
                onChange={(event) => {
                  setYear(event.target.value)
                  setPreviewPeriod(null)
                  setFeedback('')
                }}
              />
            </label>
            <label className="settings-field">
              ماه
              <select
                value={month}
                onChange={(event) => {
                  setMonth(event.target.value)
                  setPreviewPeriod(null)
                  setFeedback('')
                }}
              >
                {persianMonthNames.map((monthName, index) => (
                  <option value={index + 1} key={monthName}>{monthName}</option>
                ))}
              </select>
            </label>
            <button className="primary-button catalog-submit" type="submit"><Icon name="search" size={16} /> مشاهده فیش حقوقی</button>
          </div>
        </form>
      </section>
      {previewPeriod && (
        <>
          <section className="panel payslip-preview" aria-live="polite">
            <div className="payslip-preview-heading">
              <div>
                <span>کافی‌نت ایکس</span>
                <h2>پیش‌نمایش فیش حقوقی</h2>
              </div>
              <span className="payslip-preview-period">{periodLabel}</span>
            </div>
            <p>این پیش‌نمایش اولیه است؛ ساختار و جزئیات فیش حقوقی در مرحلهٔ بعد طراحی می‌شود.</p>
          </section>
          <div className="payslip-download-actions">
            <button className="primary-button" type="button" onClick={downloadPayslipPdf}><Icon name="download" size={16} /> دریافت به‌صورت PDF</button>
            <button className="secondary-button" type="button" onClick={downloadPayslipImage}><Icon name="download" size={16} /> دریافت به‌صورت تصویر</button>
          </div>
          {feedback && <p className="payslip-feedback" role="status">{feedback}</p>}
        </>
      )}
      {!previewPeriod && feedback && <p className="catalog-feedback error" role="alert">{feedback}</p>}
    </div>
  )
}

type OperatorLeaveRequest = {
  id: string
  startDate: string
  endDate: string
  description: string
}

function OperatorLeaveRequestsPage() {
  const [requests, setRequests] = useState<OperatorLeaveRequest[]>([])
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [description, setDescription] = useState('')
  const [formError, setFormError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const startDatePickerRef = useRef<DatePickerRef>(null)
  const endDatePickerRef = useRef<DatePickerRef>(null)

  const openDialog = () => {
    setStartDate('')
    setEndDate('')
    setDescription('')
    setFormError('')
    setSuccessMessage('')
    setIsDialogOpen(true)
  }

  const closeDialog = () => {
    setIsDialogOpen(false)
    setFormError('')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!startDate || !endDate) {
      setFormError('تاریخ شروع و پایان را انتخاب کنید.')
      return
    }
    if (startDate > endDate) {
      setFormError('تاریخ پایان نمی‌تواند قبل از تاریخ شروع باشد.')
      return
    }

    setRequests((current) => [{
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      startDate,
      endDate,
      description: description.trim(),
    }, ...current])
    setIsDialogOpen(false)
    setSuccessMessage('درخواست مرخصی ثبت شد و در انتظار بررسی است.')
  }

  return (
    <div className="operator-leave-page">
      <section className="panel appearance-panel operator-leave-panel">
        <div className="operator-leave-heading">
          <div className="catalog-manager-heading">
            <span className="metric-icon purple"><Icon name="calendar" size={19} /></span>
            <div><h2>درخواست مرخصی</h2><p>درخواست مرخصی خود را ثبت و وضعیت آن را پیگیری کنید.</p></div>
          </div>
          <button className="primary-button" type="button" onClick={openDialog}>
            <Icon name="plus" size={17} /> درخواست جدید
          </button>
        </div>
        {successMessage && <p className="payslip-feedback" role="status">{successMessage}</p>}
      </section>

      <section className="panel appearance-panel operator-leave-list-panel">
        <div className="panel-heading">
          <div><h2>درخواست‌های من</h2><p>درخواست‌های ثبت‌شدهٔ شما در این بخش نمایش داده می‌شود.</p></div>
        </div>
        {requests.length === 0 ? (
          <p className="admin-settings-info-message" role="status">هنوز درخواستی ثبت نکرده‌اید.</p>
        ) : (
          <div className="operator-leave-request-list">
            {requests.map((request) => (
              <article className="operator-leave-request-card" key={request.id}>
                <div className="operator-leave-request-heading">
                  <strong>{formatPersianDate(request.startDate)} تا {formatPersianDate(request.endDate)}</strong>
                  <span className="operator-leave-request-status">در انتظار بررسی</span>
                </div>
                <p>{request.description || 'بدون توضیحات'}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      {isDialogOpen && (
        <div
          className="category-dialog-backdrop user-dialog-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closeDialog()
          }}
        >
          <section
            className="create-user-dialog leave-request-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="leave-request-dialog-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="create-user-dialog-heading">
              <div>
                <span className="feature-icon violet"><Icon name="calendar" size={21} /></span>
                <div>
                  <h2 id="leave-request-dialog-title">ثبت درخواست مرخصی</h2>
                  <p>تاریخ‌ها را از تقویم شمسی انتخاب کنید.</p>
                </div>
              </div>
              <button type="button" className="close-category-dialog" aria-label="بستن پنجره" onClick={closeDialog}>×</button>
            </div>
            <form className="create-user-form leave-request-form" onSubmit={handleSubmit}>
              <div className="event-date-fields leave-request-date-fields">
                <label className="settings-field">
                  <span>تاریخ شروع (شمسی)</span>
                  <DatePicker
                    ref={startDatePickerRef}
                    containerClassName="event-date-picker"
                    calendar={persian}
                    locale={persianFa}
                    format="YYYY/MM/DD"
                    calendarPosition="top-right"
                    onOpenPickNewDate={false}
                    value={startDate ? dateFromIso(startDate) : ''}
                    maxDate={endDate ? dateFromIso(endDate) : undefined}
                    onChange={(date) => {
                      setStartDate(date ? dateToIso(date.toDate()) : '')
                      setFormError('')
                      startDatePickerRef.current?.closeCalendar()
                    }}
                    render={(_, openCalendar) => (
                      <input
                        type="text"
                        className="event-date-input"
                        aria-label="تاریخ شروع (شمسی)"
                        value={startDate ? formatPersianDateInput(startDate) : ''}
                        placeholder="انتخاب تاریخ شمسی"
                        onClick={openCalendar}
                        onFocus={openCalendar}
                        readOnly
                      />
                    )}
                  />
                </label>
                <label className="settings-field">
                  <span>تاریخ پایان (شمسی)</span>
                  <DatePicker
                    ref={endDatePickerRef}
                    containerClassName="event-date-picker"
                    calendar={persian}
                    locale={persianFa}
                    format="YYYY/MM/DD"
                    calendarPosition="top-right"
                    onOpenPickNewDate={false}
                    value={endDate ? dateFromIso(endDate) : ''}
                    minDate={startDate ? dateFromIso(startDate) : undefined}
                    onChange={(date) => {
                      setEndDate(date ? dateToIso(date.toDate()) : '')
                      setFormError('')
                      endDatePickerRef.current?.closeCalendar()
                    }}
                    render={(_, openCalendar) => (
                      <input
                        type="text"
                        className="event-date-input"
                        aria-label="تاریخ پایان (شمسی)"
                        value={endDate ? formatPersianDateInput(endDate) : ''}
                        placeholder="انتخاب تاریخ شمسی"
                        onClick={openCalendar}
                        onFocus={openCalendar}
                        readOnly
                      />
                    )}
                  />
                </label>
              </div>
              <label className="settings-field">
                <span>توضیحات <small>(اختیاری)</small></span>
                <textarea
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  maxLength={500}
                  rows={3}
                  placeholder="در صورت نیاز توضیحات خود را بنویسید"
                />
              </label>
              {formError && <p className="user-form-error" role="alert">{formError}</p>}
              <div className="user-form-actions">
                <button className="primary-button" type="submit"><Icon name="check" size={16} /> ثبت درخواست</button>
                <button className="user-form-cancel" type="button" onClick={closeDialog}>انصراف</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}

function AdminReportsPage() {
  const [period, setPeriod] = useState<'week' | 'month' | 'quarter'>('week')
  const [scope, setScope] = useState<'all' | 'services' | 'print'>('all')
  const [chartMetric, setChartMetric] = useState<'orders' | 'revenue'>('orders')
  const [feedback, setFeedback] = useState('')
  const [reportData, setReportData] = useState<AdminReportResponse | null>(null)
  const [reportError, setReportError] = useState('')
  const [reportLoading, setReportLoading] = useState(true)
  const [refreshKey, setRefreshKey] = useState(0)
  const numberFormat = new Intl.NumberFormat('fa-IR')
  const report = reportData?.period === period && reportData.scope === scope ? reportData : null
  const periodLabels = { week: '۷ روز گذشته', month: '۳۰ روز گذشته', quarter: '۹۰ روز گذشته' }
  const statusLabels: Record<string, { label: string; tone: string; badge: string }> = {
    AWAITING_PAYMENT: { label: 'در انتظار پرداخت', tone: 'orange', badge: 'waiting' },
    SUBMITTED: { label: 'ثبت‌شده', tone: 'blue', badge: 'waiting' },
    UNDER_REVIEW: { label: 'در انتظار بررسی', tone: 'orange', badge: 'waiting' },
    PROCESSING: { label: 'در حال انجام', tone: 'blue', badge: 'active' },
    READY_FOR_DELIVERY: { label: 'آمادهٔ تحویل', tone: 'blue', badge: 'active' },
    COMPLETED: { label: 'تکمیل‌شده', tone: 'mint', badge: 'complete' },
    CANCELLED: { label: 'لغوشده', tone: 'purple', badge: 'cancelled' },
  }
  const statuses = [...(report?.statuses ?? [])]
    .sort((left, right) => Object.keys(statusLabels).indexOf(left.status) - Object.keys(statusLabels).indexOf(right.status))
    .map((status) => ({ ...status, ...(statusLabels[status.status] ?? { label: status.status, tone: 'orange', badge: 'waiting' }) }))
  const statusBreakdownTotal = statuses.reduce((total, status) => total + status.count, 0)
  const categoryRows = report?.categories ?? []
  const topCategoryOrders = Math.max(...categoryRows.map((row) => row.orders), 1)
  const chartValues = report?.trend.map((point) => chartMetric === 'orders'
    ? point.orders
    : Math.max(0, Number(point.revenueRial) / 1_000_000)) ?? []
  const chartMaximum = Math.max(...chartValues, 0)
  const chartCoordinates = chartValues.map((value, index) => ({
    x: (index / (chartValues.length - 1)) * 650,
    y: chartMaximum > 0 ? 158 - (value / chartMaximum) * 132 : 158,
  }))
  const chartLinePath = chartCoordinates.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ')
  const chartAreaPath = chartLinePath ? `${chartLinePath} L 650 170 L 0 170 Z` : ''
  const formatMoney = (amountRial: string) => `${numberFormat.format(BigInt(amountRial))} ریال`
  const axisMaximum = chartMaximum === 0 ? 0 : chartMetric === 'orders'
    ? Math.ceil(chartMaximum / 4) * 4
    : Math.ceil(chartMaximum * 4) / 4
  const axisLabels = [1, .75, .5, .25, 0].map((fraction) => {
    const value = axisMaximum * fraction
    return chartMetric === 'orders' ? Math.round(value) : value
  })

  useEffect(() => {
    let active = true
    void apiRequest<AdminReportResponse>(`/admin/reports?period=${period}&scope=${scope}`).then((result) => {
      if (!active) return
      setReportData(result)
      setReportError('')
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not load live admin reports.', error)
      setReportError(error instanceof Error ? error.message : 'دریافت گزارش‌ها انجام نشد.')
    }).finally(() => {
      if (active) setReportLoading(false)
    })
    return () => { active = false }
  }, [period, scope, refreshKey])

  const exportReport = () => {
    if (!report) return
    const rows = [
      ['گزارش عملکرد سایت', periodLabels[period], scope === 'all' ? 'همهٔ سفارش‌ها' : scope === 'print' ? 'چاپ و تکثیر' : 'خدمات'],
      ['شاخص', 'مقدار'],
      ['تعداد سفارش‌ها', numberFormat.format(report.totals.orderCount)],
      ['درآمد پرداخت‌شده پس از بازپرداخت (ریال)', numberFormat.format(BigInt(report.totals.revenueRial))],
      ['کاربران جدید', numberFormat.format(report.totals.newUsers)],
      ['نرخ تکمیل سفارش', `${numberFormat.format(report.totals.completionRate)}٪`],
      [],
      ['وضعیت سفارش‌ها', 'تعداد'],
      ...statuses.map((status) => [status.label, numberFormat.format(status.count)]),
      [],
      ['بازه', 'تعداد سفارش', 'درآمد (ریال)'],
      ...report.trend.map((point) => [point.label, numberFormat.format(point.orders), numberFormat.format(BigInt(point.revenueRial))]),
      [],
      ['عنوان', 'نوع', 'تعداد سفارش', 'درآمد پرداخت‌شده (ریال)'],
      ...categoryRows.map((row) => [row.name, row.kind === 'print' ? 'چاپ و تکثیر' : 'خدمات آنلاین', numberFormat.format(row.orders), numberFormat.format(BigInt(row.revenueRial))]),
      [],
      ['کد سفارش', 'عنوان', 'نوع', 'مبلغ (ریال)', 'وضعیت', 'زمان ثبت'],
      ...report.recentOrders.map((order) => [
        order.id,
        order.title,
        order.kind === 'print' ? 'چاپ و تکثیر' : 'خدمات آنلاین',
        numberFormat.format(BigInt(order.amountRial)),
        statusLabels[order.status]?.label ?? order.status,
        new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(order.createdAt)),
      ]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')
    let fileUrl = ''
    let downloadLink: HTMLAnchorElement | null = null
    try {
      fileUrl = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
      downloadLink = document.createElement('a')
      downloadLink.href = fileUrl
      downloadLink.download = `xcafinet-report-${period}-${scope}.csv`
      document.body.appendChild(downloadLink)
      downloadLink.click()
      downloadLink.remove()
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000)
      setFeedback('خروجی گزارش واقعی دانلود شد.')
    } catch (error) {
      console.error('Could not export the admin report.', error)
      downloadLink?.remove()
      if (fileUrl) URL.revokeObjectURL(fileUrl)
      setFeedback('دانلود گزارش انجام نشد؛ دوباره تلاش کنید.')
    }
  }

  return (
    <section className="admin-reports-page" aria-labelledby="admin-reports-heading">
      <header className="admin-reports-heading">
        <div className="admin-reports-title">
          <span className="metric-icon purple"><Icon name="chart" size={19} /></span>
          <div><h2 id="admin-reports-heading">گزارشات مدیریتی</h2><p>نمای یکپارچهٔ عملکرد، سفارش‌ها و درآمد سایت</p></div>
        </div>
        <span className="admin-reports-demo-badge"><i /> گزارش زنده</span>
      </header>

      <div className="admin-reports-toolbar">
        <label className="admin-report-filter">
          <span>بازهٔ گزارش</span>
          <select aria-label="بازهٔ گزارش مدیریتی" value={period} onChange={(event) => {
            const value = event.target.value
            if (value === 'week' || value === 'month' || value === 'quarter') {
              setReportLoading(true)
              setPeriod(value)
            }
          }}>
            <option value="week">۷ روز گذشته</option>
            <option value="month">۳۰ روز گذشته</option>
            <option value="quarter">۹۰ روز گذشته</option>
          </select>
        </label>
        <label className="admin-report-filter">
          <span>نوع گزارش</span>
          <select aria-label="نوع گزارش مدیریتی" value={scope} onChange={(event) => {
            const value = event.target.value
            if (value === 'all' || value === 'services' || value === 'print') {
              setReportLoading(true)
              setScope(value)
            }
          }}>
            <option value="all">همهٔ فعالیت‌ها</option>
            <option value="services">خدمات آنلاین</option>
            <option value="print">چاپ و تکثیر</option>
          </select>
        </label>
        <button type="button" className="admin-report-export" disabled={reportLoading || !report} onClick={exportReport}><Icon name="download" size={15} /> خروجی CSV</button>
        <button type="button" className="admin-report-export" disabled={reportLoading} onClick={() => {
          setReportLoading(true)
          setReportError('')
          setRefreshKey((current) => current + 1)
        }}><Icon name="arrow" size={15} /> {reportLoading ? 'در حال دریافت' : 'به‌روزرسانی'}</button>
      </div>
      <div className="admin-report-feedback">
        <span>{report ? `${periodLabels[period]} · آخرین به‌روزرسانی ${new Intl.DateTimeFormat('fa-IR', { timeStyle: 'medium' }).format(new Date(report.sampledAt))}` : reportLoading ? 'در حال دریافت گزارش واقعی از پایگاه داده...' : 'گزارشی برای نمایش دریافت نشد.'}</span>
        {feedback && <span role="status">{feedback}</span>}
      </div>
      {reportError && <div className="site-traffic-error" role="alert"><span>دریافت گزارش از API ناموفق بود: {reportError}</span><button type="button" onClick={() => {
        setReportLoading(true)
        setReportError('')
        setRefreshKey((current) => current + 1)
      }}>تلاش دوباره</button></div>}

      <div className="metric-grid admin-report-metrics">
        <MetricCard title="تعداد سفارش‌ها" value={report ? numberFormat.format(report.totals.orderCount) : '—'} unit=" سفارش" icon="receipt" tone="purple" note="سفارش‌های ثبت‌شده در بازه" />
        <MetricCard title="درآمد وصول‌شده" value={report ? numberFormat.format(BigInt(report.totals.revenueRial)) : '—'} unit=" ریال" icon="wallet" tone="mint" note="پرداخت‌های موفق پس از بازپرداخت ثبت‌شده" />
        <MetricCard title="کاربران جدید" value={report ? numberFormat.format(report.totals.newUsers) : '—'} unit=" نفر" icon="users" tone="blue" note="حساب‌های ایجادشده در بازه" />
        <MetricCard title="نرخ تکمیل سفارش" value={report ? `${numberFormat.format(report.totals.completionRate)}٪` : '—'} unit="" icon="check" tone="orange" note="سفارش‌های تکمیل‌شده از کل بازه" />
      </div>

      <div className="admin-report-main-grid">
        <section className="panel admin-report-chart-panel" aria-labelledby="admin-report-chart-heading">
          <div className="admin-report-panel-heading">
            <div><h3 id="admin-report-chart-heading">روند عملکرد</h3><p>{periodLabels[period]} · تجمیع واقعی سفارش‌ها و پرداخت‌ها</p></div>
            <div className="admin-report-chart-toggle" role="group" aria-label="شاخص نمودار">
              <button type="button" className={chartMetric === 'orders' ? 'active' : ''} aria-pressed={chartMetric === 'orders'} onClick={() => setChartMetric('orders')}>سفارش‌ها</button>
              <button type="button" className={chartMetric === 'revenue' ? 'active' : ''} aria-pressed={chartMetric === 'revenue'} onClick={() => setChartMetric('revenue')}>درآمد</button>
            </div>
          </div>
          <div className="admin-report-chart-summary">
            <strong>{report ? chartMetric === 'orders' ? numberFormat.format(report.totals.orderCount) : formatMoney(report.totals.revenueRial) : '—'}</strong>
            <span>{chartMetric === 'orders' ? 'سفارش در این بازه' : 'درآمد وصول‌شده'}</span>
          </div>
          <div className="admin-report-chart-layout">
            <div className="admin-report-y-labels" aria-hidden="true">{axisLabels.map((label, index) => <span key={index}>{numberFormat.format(label)}</span>)}</div>
            <svg className="admin-report-chart" viewBox="0 0 650 180" preserveAspectRatio="none" role="img" aria-label={`نمودار ${chartMetric === 'orders' ? 'تعداد سفارش‌ها' : 'درآمد'} در ${periodLabels[period]}`}>
              <defs><linearGradient id="adminReportFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#7058f4" stopOpacity=".2" /><stop offset="100%" stopColor="#7058f4" stopOpacity="0" /></linearGradient></defs>
              <path className="admin-report-grid-lines" d="M0 20H650M0 55H650M0 90H650M0 125H650M0 160H650" />
              {chartValues.some((value) => value > 0) ? <>
                <path className="admin-report-chart-fill" d={chartAreaPath} />
                <path className="admin-report-chart-line" d={chartLinePath} />
                {chartCoordinates.map((point, index) => <circle key={index} cx={point.x} cy={point.y} r="3.5" className="admin-report-chart-point" />)}
              </> : null}
            </svg>
          </div>
          <div className="admin-report-x-labels">{(report?.trend ?? []).map((point) => <span key={point.label}>{point.label}</span>)}</div>
          <div className="admin-report-chart-legend"><span><i /> {chartMetric === 'orders' ? 'تعداد سفارش‌ها در بازه' : 'درآمد به میلیون ریال'}</span></div>
        </section>

        <section className="panel admin-report-status-panel">
          <div className="admin-report-panel-heading"><div><h3>وضعیت سفارش‌ها</h3><p>تفکیک بر اساس وضعیت فعلی</p></div></div>
          <div className="admin-report-status-total"><strong>{report ? numberFormat.format(report.totals.orderCount) : '—'}</strong><span>سفارش در بازه</span></div>
          <div className="admin-report-status-list">
            {statuses.map((status) => (
              <div className="admin-report-status-item" key={status.status}>
                <div><strong>{status.label}</strong><span>{numberFormat.format(status.count)} · {numberFormat.format(statusBreakdownTotal ? Math.round(status.count / statusBreakdownTotal * 100) : 0)}٪</span></div>
                <div className="admin-report-progress"><i className={status.tone} style={{ width: `${statusBreakdownTotal ? status.count / statusBreakdownTotal * 100 : 0}%` }} /></div>
              </div>
            ))}
          </div>
          {!statuses.length && <p className="admin-report-period-note">{report ? 'در این بازه سفارشی ثبت نشده است.' : 'در انتظار دریافت اطلاعات...'}</p>}
          {statuses.length > 0 && <p className="admin-report-period-note">گزارش براساس بازهٔ {periodLabels[period]} تهیه شده است.</p>}
        </section>
      </div>

      <div className="admin-report-detail-grid">
        <section className="panel admin-report-breakdown-panel">
          <div className="admin-report-panel-heading"><div><h3>{scope === 'print' ? 'عملکرد چاپ و تکثیر' : scope === 'services' ? 'عملکرد خدمات' : 'عملکرد خدمات و چاپ'}</h3><p>دسته‌بندی براساس سفارش‌ها و پرداخت‌های ثبت‌شده</p></div></div>
          <div className="admin-report-service-list">
            {categoryRows.map((row, index) => (
              <div className="admin-report-service-row" key={`${row.kind}-${row.name}`}>
                <div className="admin-report-service-copy"><strong>{row.name}</strong><span>{numberFormat.format(row.orders)} سفارش · {formatMoney(row.revenueRial)}</span></div>
                <div className="admin-report-progress"><i className={['purple', 'blue', 'mint', 'orange'][index % 4]} style={{ width: `${row.orders / topCategoryOrders * 100}%` }} /></div>
              </div>
            ))}
            {!categoryRows.length && <p className="admin-report-period-note">{report ? 'در این بازه دسته‌بندی سفارشی ثبت نشده است.' : 'در انتظار دریافت اطلاعات...'}</p>}
          </div>
        </section>

        <section className="panel admin-report-team-panel">
          <div className="admin-report-panel-heading"><div><h3>عملکرد تیم</h3><p>سفارش‌های تکمیل‌شده و امتیازهای واقعی</p></div></div>
          {(report?.operators ?? []).map((operator, index) => (
            <div className="admin-report-team-row" key={operator.id}>
              <span className={`admin-report-team-avatar ${index % 2 ? 'second' : ''}`}>{operator.name.trim().charAt(0) || '؟'}</span>
              <div><strong>{operator.name}</strong><small>اپراتور</small></div>
              <div className="admin-report-team-stat"><strong>{numberFormat.format(operator.completedOrders)}</strong><small>سفارش تکمیل‌شده</small></div>
              <div className="admin-report-team-stat"><strong>{operator.averageRating === null ? '—' : numberFormat.format(operator.averageRating)}</strong><small>{operator.ratingCount ? 'میانگین از ۵' : 'بدون امتیاز'}</small></div>
            </div>
          ))}
          {report && !report.operators.length && <p className="admin-report-period-note">در این بازه عملکرد یا امتیازی برای اپراتورها ثبت نشده است.</p>}
          {!report && <p className="admin-report-period-note">در انتظار دریافت اطلاعات...</p>}
          <div className="admin-report-team-note"><Icon name="clock" size={14} /> فقط اطلاعات ثبت‌شده در پایگاه داده نمایش داده می‌شود.</div>
        </section>
      </div>

      <section className="panel admin-report-recent-panel">
        <div className="admin-report-panel-heading"><div><h3>آخرین سفارش‌ها</h3><p>آخرین فعالیت‌های ثبت‌شده در بازهٔ انتخابی</p></div></div>
        <div className="table-scroll">
          <table className="admin-report-recent-table">
            <thead><tr><th>کد سفارش</th><th>عنوان</th><th>نوع</th><th>مبلغ</th><th>وضعیت</th><th>زمان ثبت</th></tr></thead>
            <tbody>
              {(report?.recentOrders ?? []).map((order) => (
                <tr key={order.id}>
                  <td><strong>{order.id}</strong></td>
                  <td>{order.title}</td>
                  <td>{order.kind === 'print' ? 'چاپ و تکثیر' : 'خدمات آنلاین'}</td>
                  <td>{formatMoney(order.amountRial)}</td>
                  <td><span className={`admin-report-order-status ${statusLabels[order.status]?.badge ?? 'waiting'}`}>{statusLabels[order.status]?.label ?? order.status}</span></td>
                  <td>{new Intl.DateTimeFormat('fa-IR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(order.createdAt))}</td>
                </tr>
              ))}
              {report && !report.recentOrders.length && <tr><td colSpan={6} className="admin-report-period-note">در این بازه سفارشی ثبت نشده است.</td></tr>}
              {!report && <tr><td colSpan={6} className="admin-report-period-note">در انتظار دریافت اطلاعات...</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      <p className="admin-report-demo-note" role="note">گزارش‌ها از سفارش‌ها، پرداخت‌های موفق، کاربران و امتیازهای ثبت‌شده در پایگاه داده تهیه می‌شوند. درآمد پس از کسر بازپرداخت‌های ثبت‌شده محاسبه شده است.</p>
    </section>
  )
}

function PaymentGatewaySettingsPage() {
  const [settings, setSettings] = useState<{
    provider: string
    enabled: boolean
    configured: boolean
    active: boolean
    updatedAt: string | null
    providers: Array<{ id: string; name: string }>
  } | null>(null)
  const [provider, setProvider] = useState('zarinpal')
  const [merchantId, setMerchantId] = useState('')
  const [enabled, setEnabled] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState('')

  useEffect(() => {
    let active = true
    void apiRequest<NonNullable<typeof settings>>('/admin/payment-gateway').then((nextSettings) => {
      if (!active) return
      setSettings(nextSettings)
      setProvider(nextSettings.provider)
      setEnabled(nextSettings.enabled)
    }).catch((cause: unknown) => {
      console.error('Could not load payment gateway settings.', cause)
      if (active) setError(cause instanceof Error ? cause.message : 'تنظیمات درگاه دریافت نشد.')
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [])

  const saveSettings = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setFeedback('')
    setIsSaving(true)
    try {
      const nextSettings = await apiRequest<NonNullable<typeof settings>>('/admin/payment-gateway', {
        method: 'PUT',
        body: JSON.stringify({
          provider,
          enabled,
          ...(merchantId.trim() ? { merchantId: merchantId.trim() } : {}),
        }),
      })
      setSettings(nextSettings)
      setProvider(nextSettings.provider)
      setEnabled(nextSettings.enabled)
      setMerchantId('')
      setFeedback('تنظیمات درگاه با موفقیت ذخیره شد.')
    } catch (cause) {
      console.error('Could not save payment gateway settings.', cause)
      setError(cause instanceof Error ? cause.message : 'ذخیرهٔ تنظیمات درگاه انجام نشد.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <section className="panel appearance-panel print-settings-panel payment-gateway-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="wallet" size={19} /></span>
          <div><h2>تنظیمات درگاه پرداخت</h2><p>درگاه را از پنل مدیریت کنید؛ اطلاعات پذیرنده به‌صورت رمزگذاری‌شده روی سرور ذخیره می‌شود.</p></div>
        </div>
      </div>
      {error && <p className="catalog-feedback error" role="alert">{error}</p>}
      {feedback && <p className="catalog-feedback success" role="status">{feedback}</p>}
      {isLoading ? <p role="status">در حال دریافت تنظیمات درگاه…</p> : settings ? (
        <form className="payment-gateway-form" onSubmit={saveSettings}>
          <label className="settings-field">
            <span>درگاه پرداخت</span>
            <select value={provider} onChange={(event) => setProvider(event.target.value)} disabled={settings?.providers.length === 1}>
              {settings?.providers.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}
            </select>
          </label>
          <label className="settings-field">
            <span>شناسهٔ پذیرندهٔ زرین‌پال</span>
            <input
              type="password"
              value={merchantId}
              onChange={(event) => setMerchantId(event.target.value)}
              placeholder={settings?.configured ? 'برای حفظ شناسهٔ ذخیره‌شده خالی بگذارید' : 'شناسهٔ پذیرنده را وارد کنید'}
              autoComplete="new-password"
              spellCheck={false}
            />
          </label>
          <label className="payment-gateway-toggle">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              disabled={!settings?.configured && !merchantId.trim()}
            />
            <span>فعال‌سازی درگاه زرین‌پال</span>
          </label>
          <button className="primary-button" type="submit" disabled={isSaving}>
            {isSaving ? 'در حال ذخیره…' : 'ذخیره تنظیمات'}
          </button>
        </form>
      ) : null}
      {settings && <div className={`payment-gateway-status-box ${settings.active ? 'active' : settings.configured ? 'inactive' : 'unconfigured'}`} role="status">
        <strong>{settings.active ? 'درگاه زرین‌پال فعال است' : settings.configured ? 'درگاه زرین‌پال غیرفعال است' : 'درگاه زرین‌پال پیکربندی نشده است'}</strong>
        <p>{settings.active
          ? 'پرداخت‌های جدید از طریق زرین‌پال قابل انجام هستند.'
          : settings.configured
            ? 'پرداخت‌های جدید غیرفعال هستند؛ اطلاعات پرداخت‌های در انتظار همچنان قابل تأیید است.'
            : 'برای فعال‌کردن پرداخت، شناسهٔ پذیرنده را وارد و درگاه را فعال کنید.'}</p>
      </div>}
      <p className="payment-gateway-future-note">در این نسخه فقط زرین‌پال پشتیبانی می‌شود. درگاه‌های دیگر پس از افزوده‌شدن اتصال فنی، از همین بخش قابل پیکربندی خواهند بود.</p>
    </section>
  )
}


function SeoToolsPage() {
  const [pages, setPages] = useState<SeoManagedPage[]>(defaultSeoManagedPages.map((page) => ({ ...page })))
  const [selectedPageId, setSelectedPageId] = useState('home')
  const [activeTab, setActiveTab] = useState<'overview' | 'pages' | 'technical' | 'keywords'>('overview')
  const [isDirty, setIsDirty] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [feedback, setFeedback] = useState('')
  const [lastScan, setLastScan] = useState<Date | null>(null)
  const [robotsText, setRobotsText] = useState(defaultSeoRobotsText)
  const [keywordSearch, setKeywordSearch] = useState('')
  const [keywordDraft, setKeywordDraft] = useState('')
  const [keywords, setKeywords] = useState<SeoKeyword[]>([])
  useEffect(() => {
    let active = true
    void apiRequest<SeoSettingsResponse>('/admin/seo-settings').then((settings) => {
      if (!active) return
      setPages(settings.pages)
      setRobotsText(settings.robotsText)
      setKeywords(settings.keywords.map((term) => ({ term })))
      setLoadError('')
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not load SEO settings from the API.', error)
      setLoadError(error instanceof Error ? error.message : 'دریافت تنظیمات سئو از سرور انجام نشد.')
    }).finally(() => {
      if (active) setIsLoading(false)
    })
    return () => { active = false }
  }, [])
  const numberFormat = new Intl.NumberFormat('fa-IR')
  const activePage = pages.find((page) => page.id === selectedPageId) ?? pages[0] ?? defaultSeoManagedPages[0]
  const pageChecks = getSeoPageChecks(activePage)
  const pageScore = Math.round((pageChecks.filter((check) => check.passed).length / pageChecks.length) * 100)
  const indexablePages = pages.filter((page) => page.indexable).length
  const filteredKeywords = keywords.filter((keyword) => keyword.term.toLocaleLowerCase('fa-IR').includes(keywordSearch.trim().toLocaleLowerCase('fa-IR')))
  const lastScanLabel = lastScan
    ? new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' }).format(lastScan)
    : 'هنوز اجرا نشده'
  const sitemapPages = pages.filter((page) => page.indexable && isSeoCanonicalValid(page.canonical))
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapPages.map((page) => `  <url><loc>${escapeSeoXml(page.canonical)}</loc></url>`).join('\n')}\n</urlset>`
  const robotsHasAgent = robotsText.includes('User-agent:')
  const robotsBlocksSite = /Disallow:\s*\/\s*(?:\r?\n|$)/m.test(robotsText)
  const robotsStatusIsGood = robotsHasAgent && !robotsBlocksSite
  const schemaJson = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: activePage.title,
    description: activePage.description,
    url: activePage.canonical,
    inLanguage: 'fa-IR',
    isPartOf: { '@type': 'WebSite', name: 'کافی‌نت ایکس', url: 'https://xcafinet.ir' },
  }, null, 2)

  const updateActivePage = (updates: Partial<SeoManagedPage>) => {
    setPages((current) => current.map((page) => page.id === selectedPageId ? { ...page, ...updates } : page))
    setIsDirty(true)
    setFeedback('')
  }

  const saveSettings = async () => {
    setIsSaving(true)
    try {
      const settings = await apiRequest<SeoSettingsResponse>('/admin/seo-settings', {
        method: 'PUT',
        body: JSON.stringify({
          pages: pages.map(({ id, title, description, focusKeyword, canonical, indexable, socialTitle, socialDescription }) => ({
            id,
            title,
            description,
            focusKeyword,
            canonical,
            indexable,
            socialTitle,
            socialDescription,
          })),
          robotsText,
          keywords: keywords.map((keyword) => keyword.term),
        }),
      })
      setPages(settings.pages)
      setRobotsText(settings.robotsText)
      setKeywords(settings.keywords.map((term) => ({ term })))
      setIsDirty(false)
      setFeedback('تنظیمات سئو در سرور ذخیره شد؛ تغییرات صفحه‌های عمومی اعمال شدند.')
      window.dispatchEvent(new Event('site-seo-settings-updated'))
    } catch (error) {
      console.error('Could not save SEO settings to the API.', error)
      setFeedback(error instanceof Error ? error.message : 'ذخیرهٔ تنظیمات سئو در سرور انجام نشد.')
    } finally {
      setIsSaving(false)
    }
  }

  const runSeoAudit = () => {
    setLastScan(new Date())
    setFeedback(`بررسی فنی فیلدهای صفحهٔ «${activePage.name}» انجام شد. رتبه و کلیک جست‌وجو نیازمند اتصال Search Console است.`)
  }

  const downloadTextFile = (content: string, filename: string, mimeType: string) => {
    let fileUrl = ''
    let downloadLink: HTMLAnchorElement | null = null
    try {
      fileUrl = URL.createObjectURL(new Blob([content], { type: mimeType }))
      downloadLink = document.createElement('a')
      downloadLink.href = fileUrl
      downloadLink.download = filename
      document.body.appendChild(downloadLink)
      downloadLink.click()
      downloadLink.remove()
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000)
      return true
    } catch (error) {
      console.error(`Could not download ${filename}.`, error)
      downloadLink?.remove()
      if (fileUrl) URL.revokeObjectURL(fileUrl)
      return false
    }
  }

  const exportSeoCsv = () => {
    const rows = [
      ['صفحه', 'نشانی', 'عنوان سئو', 'توضیحات متا', 'کلمهٔ کلیدی هدف', 'Canonical', 'امتیاز بررسی فنی', 'قابل ایندکس'],
      ...pages.map((page) => [
        page.name,
        `https://xcafinet.ir${page.path}`,
        page.title,
        page.description,
        page.focusKeyword,
        page.canonical,
        `${getSeoPageChecks(page).filter((check) => check.passed).length * 20}/100`,
        page.indexable ? 'بله' : 'خیر',
      ]),
    ]
    const csv = rows.map((row) => row.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(',')).join('\r\n')
    if (downloadTextFile(`\uFEFF${csv}`, 'xcafinet-seo-report.csv', 'text/csv;charset=utf-8')) {
      setFeedback('گزارش سئو دانلود شد.')
    } else {
      setFeedback('دانلود گزارش انجام نشد؛ دوباره تلاش کنید.')
    }
  }

  const addKeyword = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const term = keywordDraft.trim()
    if (!term) {
      setFeedback('برای افزودن، ابتدا کلمهٔ کلیدی را وارد کنید.')
      return
    }
    if (keywords.some((keyword) => keyword.term.toLocaleLowerCase('fa-IR') === term.toLocaleLowerCase('fa-IR'))) {
      setFeedback('این کلمهٔ کلیدی در فهرست وجود دارد.')
      return
    }

    setKeywords((current) => [...current, { term }])
    setKeywordDraft('')
    setIsDirty(true)
    setFeedback('کلیدواژه به فهرست پایش اضافه شد. برای دادهٔ رتبه و کلیک باید Search Console متصل شود.')
  }

  return (
    <section className="seo-tools-page" aria-labelledby="seo-tools-heading">
      <header className="seo-tools-heading">
        <div className="seo-tools-title">
          <span className="metric-icon purple"><Icon name="globe" size={19} /></span>
          <div>
            <h2 id="seo-tools-heading">ابزارهای سئو سایت</h2>
            <p>مدیریت سئو، بررسی فنی صفحات و ذخیرهٔ تنظیمات روی سرور</p>
          </div>
        </div>
        <span className="seo-demo-badge"><i /> اتصال API</span>
      </header>

      <div className="seo-demo-notice" role="note">
        <Icon name="globe" size={17} />
        <span>تنظیمات در API ذخیره و برای صفحات عمومی اعمال می‌شوند. ایندکس سایت فعلاً مسدود است؛ آمار رتبه و کلیک تا اتصال Search Console در دسترس نیست.</span>
      </div>
      {loadError && <p className="catalog-feedback error" role="alert">{loadError}</p>}

      <div className="seo-toolbar">
        <label className="seo-page-picker">
          <span>صفحهٔ مورد بررسی</span>
          <select aria-label="انتخاب صفحه برای بررسی سئو" value={selectedPageId} onChange={(event) => { setSelectedPageId(event.target.value); setFeedback('') }}>
            {pages.map((page) => <option key={page.id} value={page.id}>{page.name} · {page.path}</option>)}
          </select>
        </label>
        <div className="seo-toolbar-actions">
          <button type="button" className="seo-action-button" onClick={runSeoAudit} disabled={isLoading || Boolean(loadError)}><Icon name="chart" size={15} /> اجرای بررسی صفحه</button>
          <button type="button" className="seo-action-button primary" onClick={() => { void saveSettings() }} disabled={!isDirty || isLoading || isSaving || Boolean(loadError)}><Icon name="check" size={15} /> {isSaving ? 'در حال ذخیره...' : 'ذخیره تغییرات'}</button>
          <button type="button" className="seo-action-button" onClick={exportSeoCsv}><Icon name="download" size={15} /> گزارش CSV</button>
        </div>
      </div>
      <div className="seo-status-line">
        <span>{isLoading ? 'در حال دریافت تنظیمات از سرور...' : `آخرین بررسی فنی: ${lastScanLabel}`}</span>
        {isDirty && <span className="seo-unsaved">تغییر ذخیره‌نشده دارید</span>}
        {feedback && <span role="status">{feedback}</span>}
      </div>

      <div className="seo-metrics-grid">
        <article className="metric-card seo-metric-card">
          <div className="metric-top"><span className="metric-icon purple"><Icon name="chart" size={18} /></span><span className="seo-metric-tag">صفحهٔ انتخاب‌شده</span></div>
          <div className="metric-title">امتیاز سئوی داخلی</div>
          <div className="metric-value">{numberFormat.format(pageScore)}<small> از ۱۰۰</small></div>
          <div className="metric-note">بر اساس بررسی‌های فنی همین صفحه</div>
        </article>
        <article className="metric-card seo-metric-card">
          <div className="metric-top"><span className="metric-icon mint"><Icon name="check" size={18} /></span><span className="seo-metric-tag">از {numberFormat.format(pages.length)} صفحه</span></div>
          <div className="metric-title">صفحه‌های قابل ایندکس</div>
          <div className="metric-value">{numberFormat.format(indexablePages)}<small> صفحه</small></div>
          <div className="metric-note">وضعیت تنظیمات واقعی صفحه‌ها</div>
        </article>
        <article className="metric-card seo-metric-card">
          <div className="metric-top"><span className="metric-icon blue"><Icon name="search" size={18} /></span><span className="seo-metric-tag">فهرست هدف</span></div>
          <div className="metric-title">کلیدواژه‌های پایش‌شده</div>
          <div className="metric-value">{numberFormat.format(keywords.length)}<small> کلیدواژه</small></div>
          <div className="metric-note">آمار واقعی با اتصال Search Console</div>
        </article>
        <article className="metric-card seo-metric-card">
          <div className="metric-top"><span className="metric-icon orange"><Icon name="arrow" size={18} /></span><span className="seo-metric-tag">نیازمند اقدام</span></div>
          <div className="metric-title">موارد نیازمند بهبود</div>
          <div className="metric-value">{numberFormat.format(pageChecks.filter((check) => !check.passed).length)}<small> مورد</small></div>
          <div className="metric-note">در صفحهٔ انتخاب‌شده</div>
        </article>
      </div>

      <div className="seo-tabs" role="tablist" aria-label="ابزارهای سئو">
        {([
          { id: 'overview', label: 'نمای کلی', icon: 'chart' },
          { id: 'pages', label: 'سئوی صفحات', icon: 'browser' },
          { id: 'technical', label: 'سئوی فنی', icon: 'settings' },
          { id: 'keywords', label: 'کلیدواژه‌ها', icon: 'search' },
        ] as const).map((tab) => (
          <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} className={activeTab === tab.id ? 'active' : ''} onClick={() => { setActiveTab(tab.id); setFeedback('') }}>
            <Icon name={tab.icon} size={16} /> {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'overview' && (
        <div id="seo-panel-overview" className="seo-tab-content" role="tabpanel">
          <div className="seo-overview-grid">
            <section className="panel seo-score-panel">
              <div className="seo-panel-heading"><div><h3>سلامت سئوی صفحه</h3><p>{activePage.name} · امتیاز بر اساس فیلدهای قابل‌بررسی</p></div></div>
              <div className="seo-score-content">
                <div className="seo-score-ring" role="img" aria-label={`امتیاز سئو ${pageScore} از ۱۰۰`}>
                  <svg viewBox="0 0 100 100" aria-hidden="true">
                    <circle className="seo-score-track" cx="50" cy="50" r="40" />
                    <circle className="seo-score-progress" cx="50" cy="50" r="40" strokeDasharray={251.2} strokeDashoffset={251.2 - (251.2 * pageScore / 100)} />
                  </svg>
                  <div><strong>{numberFormat.format(pageScore)}</strong><span>از ۱۰۰</span></div>
                </div>
                <div className="seo-score-copy">
                  <strong>{pageScore >= 80 ? 'وضعیت خوب' : pageScore >= 60 ? 'نیازمند بهینه‌سازی' : 'نیازمند رسیدگی'}</strong>
                  <p>{numberFormat.format(pageChecks.filter((check) => check.passed).length)} مورد از {numberFormat.format(pageChecks.length)} بررسی پایهٔ صفحه تأیید شده است.</p>
                  <button type="button" className="seo-inline-button" onClick={() => setActiveTab('pages')}>بهینه‌سازی عنوان و توضیحات <Icon name="chevron" size={14} /></button>
                </div>
              </div>
              <div className="seo-scan-footnote"><Icon name="clock" size={14} /> آخرین بررسی فنی: {lastScanLabel}</div>
            </section>

            <section className="panel seo-checklist-panel">
              <div className="seo-panel-heading"><div><h3>چک‌لیست سئوی داخلی</h3><p>نتیجه بر اساس اطلاعات همین صفحه</p></div></div>
              <ul className="seo-checklist">
                {pageChecks.map((check) => (
                  <li key={check.id} className={check.passed ? 'passed' : 'needs-work'}>
                    <span className="seo-check-icon"><Icon name={check.passed ? 'check' : 'arrow'} size={14} /></span>
                    <div><strong>{check.label}</strong><small>{check.detail}</small></div>
                    <span className="seo-check-status">{check.passed ? 'مناسب' : 'بررسی شود'}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          <section className="panel seo-recommendations">
            <div className="seo-panel-heading"><div><h3>پیشنهادهای بهینه‌سازی</h3><p>اقدام‌های پیشنهادی برای صفحهٔ انتخاب‌شده</p></div></div>
            <div className="seo-recommendation-grid">
              {pageChecks.filter((check) => !check.passed).length === 0 ? (
                <p className="seo-all-clear"><Icon name="check" size={16} /> همهٔ بررسی‌های پایه برای این صفحه مناسب هستند.</p>
              ) : pageChecks.filter((check) => !check.passed).map((check) => (
                <article className="seo-recommendation-card" key={check.id}>
                  <span><Icon name="sparkle" size={16} /></span>
                  <div><strong>{check.label}</strong><p>{check.recommendation}</p></div>
                  <button type="button" onClick={() => setActiveTab('pages')}>ویرایش</button>
                </article>
              ))}
            </div>
          </section>
        </div>
      )}

      {activeTab === 'pages' && (
        <div id="seo-panel-pages" className="seo-tab-content" role="tabpanel">
          <div className="seo-pages-layout">
            <section className="panel seo-pages-list">
              <div className="seo-panel-heading"><div><h3>صفحه‌های سایت</h3><p>برای ویرایش، یک صفحه را انتخاب کنید.</p></div></div>
              <div className="seo-page-list-items">
                {pages.map((page) => {
                  const score = getSeoPageChecks(page).filter((check) => check.passed).length * 20
                  return (
                    <button type="button" key={page.id} className={`seo-page-list-item ${page.id === selectedPageId ? 'active' : ''}`} aria-pressed={page.id === selectedPageId} onClick={() => { setSelectedPageId(page.id); setFeedback('') }}>
                      <span className={`seo-page-score ${score >= 80 ? 'good' : 'needs-work'}`}>{numberFormat.format(score)}</span>
                      <span className="seo-page-list-copy"><strong>{page.name}</strong><small dir="ltr">{page.path}</small></span>
                      <span className={`seo-index-indicator ${page.indexable ? 'enabled' : ''}`}>{page.indexable ? 'آمادهٔ ایندکس' : 'noindex'}</span>
                    </button>
                  )
                })}
              </div>
            </section>

            <div className="seo-page-editor-column">
              <section className="panel seo-page-editor">
                <div className="seo-panel-heading"><div><h3>ویرایش اطلاعات متا</h3><p>پس از ذخیره، مقادیر روی صفحهٔ عمومی اعمال می‌شوند.</p></div></div>
                <label className="seo-field">
                  <span>عنوان صفحه <small>پیشنهاد: ۳۰ تا ۶۰ نویسه</small></span>
                  <input value={activePage.title} maxLength={70} onChange={(event) => updateActivePage({ title: event.target.value })} />
                  <small className={activePage.title.length >= 30 && activePage.title.length <= 60 ? 'seo-length-good' : 'seo-length-warning'}>{numberFormat.format(activePage.title.length)} نویسه</small>
                </label>
                <label className="seo-field">
                  <span>توضیحات متا <small>پیشنهاد: ۱۲۰ تا ۱۶۰ نویسه</small></span>
                  <textarea value={activePage.description} maxLength={180} rows={4} onChange={(event) => updateActivePage({ description: event.target.value })} />
                  <small className={activePage.description.length >= 120 && activePage.description.length <= 160 ? 'seo-length-good' : 'seo-length-warning'}>{numberFormat.format(activePage.description.length)} نویسه</small>
                </label>
                <label className="seo-field">
                  <span>کلمهٔ کلیدی هدف</span>
                  <input value={activePage.focusKeyword} maxLength={80} onChange={(event) => updateActivePage({ focusKeyword: event.target.value })} placeholder="مثلاً خدمات کافی‌نت اصفهان" />
                  <small>کلمهٔ کلیدی را طبیعی در عنوان و توضیحات به‌کار ببرید؛ از تکرار غیرطبیعی پرهیز کنید.</small>
                </label>
                <label className="seo-field">
                  <span>نشانی Canonical</span>
                  <input type="url" dir="ltr" value={activePage.canonical} onChange={(event) => updateActivePage({ canonical: event.target.value })} />
                  <small>نشانی اصلی این صفحه را مشخص کنید تا از محتوای تکراری جلوگیری شود.</small>
                </label>
                <div className="seo-index-setting">
                  <div><strong>آمادگی ایندکس صفحه</strong><small>{activePage.indexable ? 'در sitemap واقعی قرار می‌گیرد؛ ایندکس سراسری فعلاً مسدود است.' : 'در sitemap قرار نمی‌گیرد و برای صفحه noindex می‌ماند.'}</small></div>
                  <button type="button" role="switch" aria-checked={activePage.indexable} aria-label="اجازهٔ ایندکس صفحه" className={`seo-switch ${activePage.indexable ? 'on' : ''}`} onClick={() => updateActivePage({ indexable: !activePage.indexable })}><i /></button>
                </div>
              </section>

              <section className="panel seo-snippet-panel">
                <div className="seo-panel-heading"><div><h3>پیش‌نمایش نتیجهٔ جست‌وجو</h3><p>نمای تقریبی؛ نمایش نهایی را موتور جست‌وجو تعیین می‌کند.</p></div></div>
                <div className="seo-search-preview" dir="rtl">
                  <small dir="ltr">https://xcafinet.ir{activePage.path}</small>
                  <strong>{activePage.title || 'عنوان صفحه'}</strong>
                  <p>{activePage.description || 'توضیحات متا برای این صفحه وارد نشده است.'}</p>
                </div>
                <div className="seo-social-fields">
                  <label className="seo-field">
                    <span>عنوان اشتراک‌گذاری (Open Graph)</span>
                    <input value={activePage.socialTitle} maxLength={90} onChange={(event) => updateActivePage({ socialTitle: event.target.value })} />
                  </label>
                  <label className="seo-field">
                    <span>توضیحات اشتراک‌گذاری</span>
                    <textarea value={activePage.socialDescription} maxLength={180} rows={2} onChange={(event) => updateActivePage({ socialDescription: event.target.value })} />
                  </label>
                </div>
                <div className="seo-social-preview"><span className="seo-social-preview-image"><Icon name="globe" size={22} /></span><div><small>xcafinet.ir</small><strong>{activePage.socialTitle || activePage.title}</strong><p>{activePage.socialDescription || activePage.description}</p></div></div>
              </section>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'technical' && (
        <div id="seo-panel-technical" className="seo-tab-content" role="tabpanel">
          <div className="seo-technical-cards">
            <article className="panel seo-technical-card"><span className="metric-icon purple"><Icon name="lock" size={18} /></span><div><strong>HTTPS و Canonical</strong><small>{isSeoCanonicalValid(activePage.canonical) ? 'نشانی امن و معتبر در صفحهٔ انتخاب‌شده' : 'نشانی canonical را بررسی کنید'}</small></div><b className={isSeoCanonicalValid(activePage.canonical) ? 'good' : 'warning'}>{isSeoCanonicalValid(activePage.canonical) ? 'معتبر' : 'نیازمند بررسی'}</b></article>
            <article className="panel seo-technical-card"><span className="metric-icon blue"><Icon name="browser" size={18} /></span><div><strong>Sitemap XML</strong><small>{numberFormat.format(sitemapPages.length)} نشانی در خروجی زندهٔ سایت</small></div><b className="good">فعال</b></article>
            <article className="panel seo-technical-card"><span className="metric-icon mint"><Icon name="search" size={18} /></span><div><strong>Google Search Console</strong><small>دریافت کلیک و خطا هنوز وصل نشده است.</small></div><b className="warning">متصل نیست</b></article>
            <article className="panel seo-technical-card"><span className="metric-icon orange"><Icon name="grid" size={18} /></span><div><strong>Schema.org</strong><small>JSON-LD صفحه به‌صورت خودکار به سایت افزوده می‌شود.</small></div><b className="good">فعال</b></article>
          </div>

          <div className="seo-technical-grid">
            <section className="panel seo-code-panel">
              <div className="seo-panel-heading"><div><h3>robots.txt زنده</h3><p>این قواعد در نشانی عمومی سایت منتشر می‌شوند.</p></div><button type="button" className="seo-small-button" onClick={() => { setRobotsText(defaultSeoRobotsText); setIsDirty(true); setFeedback('قواعد مسدودکننده آمادهٔ ذخیره شدند.') }}>بازنشانی</button></div>
              <textarea className="seo-code-editor" dir="ltr" spellCheck={false} rows={6} value={robotsText} onChange={(event) => { setRobotsText(event.target.value); setIsDirty(true); setFeedback('') }} aria-label="محتوای robots.txt" />
              <div className="seo-code-actions">
                <span className={robotsStatusIsGood ? 'good' : 'warning'}>{!robotsHasAgent ? 'قانون User-agent وجود ندارد' : robotsBlocksSite ? 'قانون فعلی دسترسی کل سایت را می‌بندد' : 'قواعد پایه پیدا شدند'}</span>
                <a className="seo-action-button" href="/robots.txt" target="_blank" rel="noreferrer">مشاهدهٔ robots.txt زنده</a>
                <button type="button" className="seo-action-button primary" onClick={() => setFeedback(downloadTextFile(robotsText, 'robots.txt', 'text/plain;charset=utf-8') ? 'پیش‌نمایش robots.txt دانلود شد.' : 'دانلود robots.txt انجام نشد.')}><Icon name="download" size={15} /> دانلود پیش‌نمایش</button>
              </div>
            </section>

            <section className="panel seo-code-panel">
              <div className="seo-panel-heading"><div><h3>Sitemap XML زنده</h3><p>خروجی سرور بر اساس صفحه‌های آمادهٔ ایندکس</p></div><button type="button" className="seo-small-button" onClick={() => setActiveTab('pages')}>مدیریت صفحات</button></div>
              <pre className="seo-sitemap-preview" dir="ltr">{sitemapXml}</pre>
              <div className="seo-code-actions">
                <span>{numberFormat.format(sitemapPages.length)} نشانی در sitemap زنده</span>
                <a className="seo-action-button" href="/sitemap.xml" target="_blank" rel="noreferrer">مشاهدهٔ sitemap زنده</a>
                <button type="button" className="seo-action-button primary" onClick={() => setFeedback(downloadTextFile(sitemapXml, 'sitemap.xml', 'application/xml;charset=utf-8') ? 'پیش‌نمایش sitemap.xml دانلود شد.' : 'دانلود sitemap.xml انجام نشد.')}><Icon name="download" size={15} /> دانلود پیش‌نمایش</button>
              </div>
            </section>
            <section className="panel seo-code-panel seo-schema-panel">
              <div className="seo-panel-heading"><div><h3>Schema.org (JSON-LD)</h3><p>دادهٔ ساختاریافتهٔ صفحهٔ انتخاب‌شده</p></div></div>
              <pre className="seo-sitemap-preview" dir="ltr">{schemaJson}</pre>
              <div className="seo-code-actions">
                <span>پس از ذخیره، همین داده به صفحهٔ عمومی افزوده می‌شود.</span>
                <button type="button" className="seo-action-button primary" onClick={() => setFeedback(downloadTextFile(schemaJson, 'xcafinet-page-schema.jsonld', 'application/ld+json;charset=utf-8') ? 'دادهٔ ساختاریافته دانلود شد.' : 'دانلود دادهٔ ساختاریافته انجام نشد.')}><Icon name="download" size={15} /> دانلود JSON-LD</button>
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'keywords' && (
        <div id="seo-panel-keywords" className="seo-tab-content" role="tabpanel">
          <section className="panel seo-keywords-panel">
            <div className="seo-panel-heading">
            <div><h3>پایش کلیدواژه‌ها</h3><p>عبارت‌های هدف ذخیره می‌شوند؛ رتبه و حجم جست‌وجو تا اتصال Search Console خالی می‌ماند.</p></div>
              <span className="seo-keyword-count">{numberFormat.format(keywords.length)} مورد</span>
            </div>
            <form className="seo-keyword-add-form" onSubmit={addKeyword}>
              <label className="seo-keyword-search">
                <Icon name="search" size={16} />
                <input value={keywordSearch} onChange={(event) => setKeywordSearch(event.target.value)} placeholder="جست‌وجو در کلیدواژه‌ها" aria-label="جست‌وجو در کلیدواژه‌ها" />
              </label>
              <label className="seo-keyword-add">
                <input value={keywordDraft} onChange={(event) => setKeywordDraft(event.target.value)} maxLength={80} placeholder="افزودن کلیدواژه" aria-label="کلیدواژهٔ جدید" />
              </label>
              <button type="submit" className="seo-action-button primary"><Icon name="plus" size={15} /> افزودن</button>
            </form>
            <div className="table-scroll">
              <table className="seo-keyword-table">
                <thead><tr><th>کلیدواژهٔ هدف</th><th>رتبه</th><th>حجم جست‌وجو</th><th>قصد جست‌وجو</th><th>روند</th><th>حذف</th></tr></thead>
                <tbody>
                  {filteredKeywords.length === 0 ? (
                    <tr><td colSpan={6} className="seo-keyword-empty">کلیدواژه‌ای با این عبارت پیدا نشد.</td></tr>
                  ) : filteredKeywords.map((keyword) => (
                    <tr key={keyword.term}>
                      <td><strong>{keyword.term}</strong></td>
                      <td>—</td>
                      <td>—</td>
                      <td>—</td>
                      <td><span className="seo-keyword-trend stable">نیازمند اتصال</span></td>
                      <td><button type="button" className="seo-keyword-remove" aria-label={`حذف ${keyword.term}`} onClick={() => { setKeywords((current) => current.filter((item) => item.term !== keyword.term)); setIsDirty(true); setFeedback('کلیدواژه از فهرست ذخیره‌شده حذف شد.') }}><Icon name="trash" size={15} /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="seo-demo-footnote">برای دریافت رتبه، نمایش، کلیک و روند واقعی باید مالکیت دامنه در Google Search Console تأیید و اتصال آن جداگانه پیکربندی شود.</p>
          </section>
        </div>
      )}
    </section>
  )
}

function getSeoPageChecks(page: SeoManagedPage) {
  const titleLength = page.title.trim().length
  const descriptionLength = page.description.trim().length
  const keyword = page.focusKeyword.trim().toLocaleLowerCase('fa-IR')
  const keywordIncluded = keyword.length > 0
    && `${page.title} ${page.description}`.toLocaleLowerCase('fa-IR').includes(keyword)
  const canonicalValid = isSeoCanonicalValid(page.canonical)
  return [
    { id: 'title', label: 'عنوان صفحه', passed: titleLength >= 30 && titleLength <= 60, detail: `${titleLength} نویسه · محدودهٔ پیشنهادی ۳۰ تا ۶۰`, recommendation: 'عنوانی روشن و یکتا در محدودهٔ پیشنهادی بنویسید و موضوع صفحه را در ابتدای آن بیاورید.' },
    { id: 'description', label: 'توضیحات متا', passed: descriptionLength >= 120 && descriptionLength <= 160, detail: `${descriptionLength} نویسه · محدودهٔ پیشنهادی ۱۲۰ تا ۱۶۰`, recommendation: 'یک توضیح دقیق و اختصاصی بنویسید که ارزش صفحه را در یک یا دو جمله بیان کند.' },
    { id: 'keyword', label: 'کلیدواژهٔ هدف', passed: keywordIncluded, detail: keywordIncluded ? 'در عنوان یا توضیحات استفاده شده' : 'در عنوان و توضیحات پیدا نشد', recommendation: 'عبارت هدف را طبیعی و بدون تکرار مصنوعی در متن متا قرار دهید.' },
    { id: 'canonical', label: 'نشانی Canonical', passed: canonicalValid, detail: canonicalValid ? 'نشانی امن روی دامنهٔ xcafinet.ir' : 'نشانی باید HTTPS و روی دامنهٔ سایت باشد', recommendation: 'نشانی اصلی و یکتای همین صفحه را به‌عنوان canonical ثبت کنید.' },
    { id: 'indexable', label: 'قابلیت ایندکس', passed: page.indexable, detail: page.indexable ? 'در تنظیمات صفحه اجازهٔ ایندکس داده شده' : 'این صفحه noindex است', recommendation: 'اگر صفحه باید در جست‌وجو دیده شود، اجازهٔ ایندکس آن را فعال کنید.' },
  ]
}

function isSeoCanonicalValid(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname === 'xcafinet.ir'
  } catch {
    return false
  }
}

function escapeSeoXml(value: string) {
  return value.replace(/[<>&'"]/g, (character) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;',
  })[character] ?? character)
}

type PageViewReport = {
  from: string
  to: string
  totalViews: number
  totalVisitors: number
  daily: Array<{ date: string; views: number; visitors: number }>
  pages: Array<{ path: string; views: number; visitors: number }>
}

function SiteTrafficAnalyticsPage() {
  const [period, setPeriod] = useState<'week' | 'month' | 'quarter'>('week')
  const [chartMetric, setChartMetric] = useState<'visitors' | 'pageViews'>('visitors')
  const [report, setReport] = useState<PageViewReport | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
  const [refreshVersion, setRefreshVersion] = useState(0)
  const [feedback, setFeedback] = useState('')
  const numberFormat = new Intl.NumberFormat('fa-IR')
  const periodDays = period === 'week' ? 7 : period === 'month' ? 30 : 90
  const periodLabel = period === 'week' ? '۷ روز گذشته' : period === 'month' ? '۳۰ روز گذشته' : '۹۰ روز گذشته'
  const refreshReport = (nextPeriod?: typeof period) => {
    if (nextPeriod) setPeriod(nextPeriod)
    setIsLoading(true)
    setError('')
    setReport(null)
    setLastUpdated(null)
    setRefreshVersion((version) => version + 1)
  }

  useEffect(() => {
    let active = true
    const toDate = new Date()
    toDate.setUTCHours(0, 0, 0, 0)
    const fromDate = new Date(toDate)
    fromDate.setUTCDate(fromDate.getUTCDate() - (periodDays - 1))
    const from = fromDate.toISOString().slice(0, 10)
    const to = toDate.toISOString().slice(0, 10)

    void apiRequest<PageViewReport>(`/admin/analytics/page-views?from=${from}&to=${to}`)
      .then((nextReport) => {
        if (!active) return
        setReport(nextReport)
        setLastUpdated(new Date())
      })
      .catch((cause: unknown) => {
        if (!active) return
        console.error('Could not load page-view analytics.', cause)
        setError(cause instanceof Error ? cause.message : 'دریافت گزارش آمار بازدید انجام نشد.')
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => { active = false }
  }, [periodDays, refreshVersion])

  const dailyRows = Array.from({ length: periodDays }, (_, index) => {
    const date = new Date()
    date.setUTCHours(0, 0, 0, 0)
    date.setUTCDate(date.getUTCDate() - (periodDays - index - 1))
    const dateKey = date.toISOString().slice(0, 10)
    const row = report?.daily.find((item) => item.date === dateKey)
    return { date: dateKey, views: row?.views ?? 0, visitors: row?.visitors ?? 0 }
  })
  const bucketSize = Math.max(1, Math.ceil(dailyRows.length / 10))
  const chartBuckets = Array.from({ length: Math.ceil(dailyRows.length / bucketSize) }, (_, index) => {
    const rows = dailyRows.slice(index * bucketSize, (index + 1) * bucketSize)
    const firstDate = rows[0]?.date ?? ''
    const label = firstDate
      ? new Intl.DateTimeFormat('fa-IR', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${firstDate}T00:00:00Z`))
      : ''
    return {
      label,
      visitors: rows.reduce((total, row) => total + row.visitors, 0),
      pageViews: rows.reduce((total, row) => total + row.views, 0),
    }
  })
  const chartValues = chartBuckets.map((bucket) => chartMetric === 'visitors' ? bucket.visitors : bucket.pageViews)
  const chartMaximum = Math.max(1, ...chartValues)
  const chartCoordinates = chartValues.map((value, index) => ({
    x: chartValues.length < 2 ? 325 : (index / (chartValues.length - 1)) * 650,
    y: 158 - (value / chartMaximum) * 132,
  }))
  const chartLinePath = chartCoordinates
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ')
  const chartAreaPath = `${chartLinePath} L 650 170 L 0 170 Z`
  const chartAxisLabels = [chartMaximum, Math.round(chartMaximum * .75), Math.round(chartMaximum * .5), Math.round(chartMaximum * .25), 0]
  const updatedAtLabel = lastUpdated
    ? new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(lastUpdated)
    : '—'
  const pages = report?.pages ?? []

  const exportReport = () => {
    if (!report) return
    const rows = [
      ['گزارش واقعی آمار بازدید سایت', `${report.from} تا ${report.to}`],
      ['شاخص', 'مقدار'],
      ['بازدیدکنندگان یکتا', numberFormat.format(report.totalVisitors)],
      ['بازدید صفحه', numberFormat.format(report.totalViews)],
      [],
      ['مسیر صفحه', 'بازدید صفحه', 'بازدیدکننده یکتا'],
      ...pages.map((page) => [page.path, numberFormat.format(page.views), numberFormat.format(page.visitors)]),
      [],
      ['روز', 'بازدید صفحه', 'بازدیدکننده یکتا'],
      ...dailyRows.map((row) => [row.date, numberFormat.format(row.views), numberFormat.format(row.visitors)]),
    ]

    try {
      const csv = rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')
      const fileUrl = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }))
      const downloadLink = document.createElement('a')
      downloadLink.href = fileUrl
      downloadLink.download = `xcafinet-traffic-${period}.csv`
      document.body.appendChild(downloadLink)
      downloadLink.click()
      downloadLink.remove()
      window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000)
      setFeedback('گزارش واقعی دانلود شد.')
    } catch (cause) {
      console.error('Could not export the page-view report.', cause)
      setFeedback('دانلود گزارش انجام نشد؛ دوباره تلاش کنید.')
    }
  }

  return (
    <section className="site-traffic-analytics" aria-labelledby="site-traffic-heading" aria-busy={isLoading}>
      <header className="site-traffic-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="chart" size={19} /></span>
          <div>
            <h2 id="site-traffic-heading">آمار بازدید سایت</h2>
            <p>گزارش ثبت‌شده در سرور برای بازهٔ انتخاب‌شده</p>
          </div>
        </div>
        <span className="site-traffic-live-badge"><i /> آمار واقعی</span>
      </header>

      <div className="site-traffic-toolbar">
        <label className="site-traffic-period">
          <span>بازهٔ گزارش</span>
          <select aria-label="بازهٔ گزارش آمار بازدید" value={period} onChange={(event) => {
            const nextPeriod = event.target.value
            if (nextPeriod === 'week' || nextPeriod === 'month' || nextPeriod === 'quarter') refreshReport(nextPeriod)
            setFeedback('')
          }}>
            <option value="week">۷ روز گذشته</option>
            <option value="month">۳۰ روز گذشته</option>
            <option value="quarter">۹۰ روز گذشته</option>
          </select>
        </label>
        <div className="site-traffic-tools">
          <button type="button" className="site-traffic-tool-button" disabled={isLoading} onClick={() => refreshReport()}>
            <Icon name="clock" size={15} /> به‌روزرسانی
          </button>
          <button type="button" className="site-traffic-tool-button primary" disabled={!report || isLoading} onClick={exportReport}>
            <Icon name="download" size={15} /> خروجی CSV
          </button>
        </div>
      </div>
      <div className="site-traffic-updated">
        <span>آخرین دریافت از سرور: {updatedAtLabel}</span>
        {feedback && <span role="status">{feedback}</span>}
      </div>

      {error && (
        <div className="site-traffic-error" role="alert">
          <span>{error}</span>
          <button type="button" onClick={() => refreshReport()}>تلاش دوباره</button>
        </div>
      )}
      {isLoading && <p className="site-traffic-info-note" role="status">در حال دریافت آمار از سرور…</p>}

      <div className="metric-grid site-traffic-metrics">
        <article className="metric-card">
          <div className="metric-top"><span className="metric-icon purple"><Icon name="users" size={19} /></span></div>
          <div className="metric-title">بازدیدکنندگان یکتا</div>
          <div className="metric-value">{report ? numberFormat.format(report.totalVisitors) : '—'}<small> نفر</small></div>
          <div className="metric-note">{periodLabel}</div>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span className="metric-icon blue"><Icon name="chart" size={19} /></span></div>
          <div className="metric-title">بازدید صفحه</div>
          <div className="metric-value">{report ? numberFormat.format(report.totalViews) : '—'}<small> صفحه</small></div>
          <div className="metric-note">ثبت‌شده در بازهٔ انتخاب‌شده</div>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span className="metric-icon mint"><Icon name="clock" size={19} /></span></div>
          <div className="metric-title">میانگین بازدید روزانه</div>
          <div className="metric-value">{report ? numberFormat.format(Math.round(report.totalViews / periodDays)) : '—'}<small> صفحه</small></div>
          <div className="metric-note">بر اساس روزهای بازه</div>
        </article>
        <article className="metric-card">
          <div className="metric-top"><span className="metric-icon orange"><Icon name="browser" size={19} /></span></div>
          <div className="metric-title">صفحه‌های ثبت‌شده</div>
          <div className="metric-value">{report ? numberFormat.format(pages.length) : '—'}<small> مسیر</small></div>
          <div className="metric-note">دارای حداقل یک بازدید</div>
        </article>
      </div>

      <section className="panel site-traffic-chart-panel" aria-labelledby="site-traffic-chart-heading">
        <div className="site-traffic-panel-heading">
          <div>
            <h3 id="site-traffic-chart-heading">روند بازدیدها</h3>
            <p>{periodLabel} · داده‌های تجمیعی روزانه از سرور</p>
          </div>
          <div className="site-traffic-chart-switch" role="group" aria-label="نوع دادهٔ نمودار">
            <button type="button" aria-pressed={chartMetric === 'visitors'} className={chartMetric === 'visitors' ? 'active' : ''} onClick={() => setChartMetric('visitors')}>بازدیدکننده</button>
            <button type="button" aria-pressed={chartMetric === 'pageViews'} className={chartMetric === 'pageViews' ? 'active' : ''} onClick={() => setChartMetric('pageViews')}>بازدید صفحه</button>
          </div>
        </div>
        <div className="site-traffic-chart-summary">
          <strong>{report ? numberFormat.format(chartMetric === 'visitors' ? report.totalVisitors : report.totalViews) : '—'}</strong>
          <span>{chartMetric === 'visitors' ? 'بازدیدکنندهٔ یکتا در بازه' : 'بازدید صفحه در بازه'}</span>
        </div>
        <div className="site-traffic-chart-area">
          <div className="site-traffic-y-labels" aria-hidden="true">
            {chartAxisLabels.map((label, index) => <span key={index}>{numberFormat.format(label)}</span>)}
          </div>
          <svg className="site-traffic-chart" viewBox="0 0 650 180" preserveAspectRatio="none" role="img" aria-label={`نمودار ${chartMetric === 'visitors' ? 'بازدیدکنندگان روزانه' : 'بازدید صفحه'} در ${periodLabel}`}>
            <defs>
              <linearGradient id="siteTrafficChartFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#7058f4" stopOpacity=".2" />
                <stop offset="100%" stopColor="#7058f4" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path className="site-traffic-grid-lines" d="M0 20H650M0 55H650M0 90H650M0 125H650M0 160H650" />
            <path className="site-traffic-chart-area-fill" d={chartAreaPath} />
            <path className="site-traffic-chart-line" d={chartLinePath} />
            {chartCoordinates.map((point, index) => <circle key={index} className="site-traffic-chart-point" cx={point.x} cy={point.y} r="3.5" />)}
          </svg>
        </div>
        <div className="site-traffic-x-labels">
          {chartBuckets.map((bucket, index) => <span key={`${bucket.label}-${index}`}>{bucket.label}</span>)}
        </div>
      </section>

      <section className="panel site-traffic-pages-panel" aria-labelledby="top-pages-heading">
        <div className="site-traffic-panel-heading">
          <div><h3 id="top-pages-heading">صفحه‌های پربازدید</h3><p>مسیرها بر اساس تعداد واقعی مشاهده مرتب شده‌اند</p></div>
        </div>
        <div className="table-scroll">
          <table>
            <thead><tr><th>نشانی</th><th>بازدید صفحه</th><th>بازدیدکنندهٔ یکتا</th><th>سهم از کل</th></tr></thead>
            <tbody>
              {pages.map((page) => (
                <tr key={page.path}>
                  <td dir="ltr" className="site-traffic-page-path">{page.path}</td>
                  <td>{numberFormat.format(page.views)}</td>
                  <td>{numberFormat.format(page.visitors)}</td>
                  <td>{numberFormat.format(report?.totalViews ? Math.round(page.views / report.totalViews * 100) : 0)}٪</td>
                </tr>
              ))}
              {!isLoading && !error && pages.length === 0 && (
                <tr><td colSpan={4}>در این بازه هنوز بازدیدی ثبت نشده است.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="site-traffic-info-note" role="note">
        این گزارش فقط بازدید صفحه و شناسهٔ تصادفی مرورگر را ذخیره می‌کند؛ منبع ورودی، دستگاه، مدت حضور و نرخ خروج جمع‌آوری نمی‌شوند.
      </p>
    </section>
  )
}

function AdminSettingsNoticePage({ icon, title, description, notice }: {
  icon: IconName
  title: string
  description: string
  notice: string
}) {
  return (
    <section className="panel appearance-panel admin-settings-info-panel">
      <div className="panel-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name={icon} size={19} /></span>
          <div><h2>{title}</h2><p>{description}</p></div>
        </div>
      </div>
      <p className="admin-settings-info-message" role="status">{notice}</p>
    </section>
  )
}

function formatSystemBytes(value: number | null) {
  if (value === null || !Number.isFinite(value)) return 'نامشخص'
  const units = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت', 'ترابایت']
  let amount = value
  let unitIndex = 0
  while (amount >= 1024 && unitIndex < units.length - 1) {
    amount /= 1024
    unitIndex += 1
  }
  return `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(amount)} ${units[unitIndex]}`
}

function formatSystemRate(value: number | null) {
  return value === null ? 'در حال نمونه‌گیری' : `${formatSystemBytes(value)} / ثانیه`
}

function formatSystemPercent(value: number | null) {
  return value === null ? 'در حال نمونه‌گیری' : `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(value)}٪`
}

function formatSystemDuration(seconds: number) {
  const days = Math.floor(seconds / 86400)
  const hours = Math.floor((seconds % 86400) / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  return [days > 0 ? `${days} روز` : '', hours > 0 ? `${hours} ساعت` : '', `${minutes} دقیقه`].filter(Boolean).join(' و ')
}

function AdminSecurityDashboard() {
  const [activeTab, setActiveTab] = useState<'security' | 'server'>('security')
  const [securityStatus, setSecurityStatus] = useState<SecurityStatusResponse | null>(null)
  const [securityError, setSecurityError] = useState('')
  const [securityLoading, setSecurityLoading] = useState(true)
  const [securityRefresh, setSecurityRefresh] = useState(0)
  const [serverStatus, setServerStatus] = useState<ServerStatusResponse | null>(null)
  const [serverError, setServerError] = useState('')
  const [serverRefreshing, setServerRefreshing] = useState(false)
  const [serverRefresh, setServerRefresh] = useState(0)
  const [serverRoundTripMs, setServerRoundTripMs] = useState<number | null>(null)
  const [bandwidthSamples, setBandwidthSamples] = useState<BandwidthSample[]>([])
  const serverRequestInFlight = useRef(false)

  useEffect(() => {
    let active = true
    void apiRequest<SecurityStatusResponse>('/admin/security-status').then((result) => {
      if (!active) return
      setSecurityStatus(result)
      setSecurityError('')
    }).catch((error: unknown) => {
      if (!active) return
      console.error('Could not load active security controls.', error)
      setSecurityError(error instanceof Error ? error.message : 'دریافت وضعیت امنیت انجام نشد.')
    }).finally(() => {
      if (active) setSecurityLoading(false)
    })
    return () => { active = false }
  }, [securityRefresh])

  useEffect(() => {
    let active = true
    const refresh = async () => {
      if (serverRequestInFlight.current) return
      serverRequestInFlight.current = true
      const requestStartedAt = performance.now()
      setServerRefreshing(true)
      try {
        const result = await apiRequest<ServerStatusResponse>('/admin/server-status')
        if (!active) return
        setServerStatus(result)
        setServerError('')
        const receiveBytesPerSecond = result.network.receiveBytesPerSecond
        const sendBytesPerSecond = result.network.sendBytesPerSecond
        if (result.network.available && receiveBytesPerSecond !== null && sendBytesPerSecond !== null) {
          const sample: BandwidthSample = {
            sampledAt: result.sampledAt,
            receiveBytesPerSecond,
            sendBytesPerSecond,
          }
          setBandwidthSamples((samples) => [...samples, sample].slice(-60))
        }
      } catch (error) {
        if (!active) return
        console.error('Could not load server resource metrics.', error)
        setServerError(error instanceof Error ? error.message : 'دریافت وضعیت سرور انجام نشد.')
      } finally {
        serverRequestInFlight.current = false
        if (active) {
          setServerRoundTripMs(Math.round(performance.now() - requestStartedAt))
          setServerRefreshing(false)
        }
      }
    }
    void refresh()
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh()
    }, 5_000)
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => {
      active = false
      window.clearInterval(intervalId)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
    }
  }, [serverRefresh])

  const activeFeatures = securityStatus?.features.filter((feature) => feature.status === 'active') ?? []
  const attentionFeatures = securityStatus?.features.filter((feature) => feature.status === 'attention') ?? []
  const securityIcons: Record<string, IconName> = {
    https: 'lock',
    auth: 'user',
    'rate-limit': 'clock',
    'security-headers': 'check',
    cors: 'globe',
    'secret-encryption': 'lock',
  }
  const formatPercentValue = (value: number | null) => value === null ? null : Math.max(0, Math.min(100, value))
  const latestUpdated = serverStatus?.sampledAt
    ? new Intl.DateTimeFormat('fa-IR', { timeStyle: 'medium' }).format(new Date(serverStatus.sampledAt))
    : 'هنوز نمونه‌ای دریافت نشده'
  const loadAverage = serverStatus?.cpu.loadAverage ?? []
  const pressureSamples = [
    { value: serverStatus?.cpu.usagePercent, limit: 85 },
    { value: serverStatus?.memory.usagePercent, limit: 90 },
    { value: serverStatus?.storage.root.usagePercent, limit: 92 },
  ].filter((sample): sample is { value: number; limit: number } => typeof sample.value === 'number')
  const highPressure = pressureSamples.some((sample) => sample.value >= sample.limit)
  const pressureUnknown = pressureSamples.length === 0
  const serverOnline = serverStatus !== null && !serverError
  const apiConnectionLoading = !serverStatus && !serverError
  const bandwidthMaximum = Math.max(1, ...bandwidthSamples.map((sample) => Math.max(sample.receiveBytesPerSecond, sample.sendBytesPerSecond)))
  const bandwidthPath = (key: 'receiveBytesPerSecond' | 'sendBytesPerSecond') => bandwidthSamples
    .map((sample, index) => {
      const x = bandwidthSamples.length > 1 ? index / (bandwidthSamples.length - 1) * 640 : 0
      const y = 148 - sample[key] / bandwidthMaximum * 120
      return `${index === 0 ? 'M' : 'L'} ${x} ${y}`
    })
    .join(' ')
  const receivedPath = bandwidthPath('receiveBytesPerSecond')
  const sentPath = bandwidthPath('sendBytesPerSecond')
  const formatServerTime = (value: string) => new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(new Date(value))
  const resourceGauges = serverStatus ? [
    {
      id: 'cpu',
      title: 'مصرف CPU',
      usage: formatPercentValue(serverStatus.cpu.usagePercent),
      label: formatSystemPercent(serverStatus.cpu.usagePercent),
      details: `از ${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(serverStatus.cpu.effectiveCores)} هستهٔ مؤثر`,
    },
    {
      id: 'memory',
      title: 'مصرف حافظه',
      usage: formatPercentValue(serverStatus.memory.usagePercent),
      label: formatSystemPercent(serverStatus.memory.usagePercent),
      details: `از ${formatSystemBytes(serverStatus.memory.totalBytes)} RAM`,
    },
    {
      id: 'disk',
      title: 'مصرف دیسک',
      usage: formatPercentValue(serverStatus.storage.root.usagePercent),
      label: formatSystemPercent(serverStatus.storage.root.usagePercent),
      details: `از ${formatSystemBytes(serverStatus.storage.root.totalBytes)}`,
    },
  ] : []

  return (
    <section className="security-dashboard" aria-labelledby="admin-security-heading">
      <header className="site-traffic-heading">
        <div className="catalog-manager-heading">
          <span className="metric-icon purple"><Icon name="lock" size={19} /></span>
          <div>
            <h2 id="admin-security-heading">امنیت سایت و پایش سرور</h2>
            <p>کنترل‌های فعال امنیتی و منابع واقعی سرویس</p>
          </div>
        </div>
        <span className={`site-traffic-live-badge ${serverOnline ? '' : 'offline'}`}><i />{serverOnline ? 'سرور آنلاین' : apiConnectionLoading ? 'در حال اتصال' : 'سرور آفلاین'}</span>
      </header>

      <div className="security-tabs" role="tablist" aria-label="امنیت و وضعیت سرور">
        <button type="button" role="tab" aria-selected={activeTab === 'security'} className={activeTab === 'security' ? 'active' : ''} onClick={() => setActiveTab('security')}>
          <Icon name="lock" size={16} /> امنیت
        </button>
        <button type="button" role="tab" aria-selected={activeTab === 'server'} className={activeTab === 'server' ? 'active' : ''} onClick={() => setActiveTab('server')}>
          <Icon name="settings" size={16} /> وضعیت سرور
        </button>
      </div>

      {activeTab === 'security' ? (
        <div className="security-tab-content" role="tabpanel">
          {securityError && (
            <div className="site-traffic-error" role="alert">
              <span>{securityError}</span>
              <button type="button" onClick={() => { setSecurityLoading(true); setSecurityRefresh((current) => current + 1) }}>تلاش دوباره</button>
            </div>
          )}
          {securityLoading && !securityStatus ? (
            <div className="panel security-loading-state" role="status">در حال دریافت وضعیت امنیت از سرور...</div>
          ) : securityStatus ? (
            <>
              <div className="security-overview-grid">
                <article className="panel security-overview-card">
                  <div className="security-card-label"><Icon name="check" size={16} /><span>قابلیت‌های فعال</span></div>
                  <strong className="security-count-active">{new Intl.NumberFormat('fa-IR').format(activeFeatures.length)} مورد</strong>
                  <p>کنترل‌هایی که API از فعال‌بودنشان گزارش می‌دهد.</p>
                </article>
                <article className="panel security-overview-card">
                  <div className="security-card-label"><Icon name="bell" size={16} /><span>نیازمند توجه</span></div>
                  <strong>{new Intl.NumberFormat('fa-IR').format(attentionFeatures.length)} مورد</strong>
                  <p>تنظیمات ناقص یا مسیرهایی که در اتصال فعلی امن نیستند.</p>
                </article>
                <article className="panel security-overview-card">
                  <div className="security-card-label"><Icon name="browser" size={16} /><span>کنترل‌های بیرونی</span></div>
                  <strong>قابل مشاهده نیست</strong>
                  <p>وضعیت WAF و هشدارهای خارج از برنامه به این API گزارش نمی‌شود.</p>
                </article>
              </div>

              <section className="panel security-controls-panel" aria-labelledby="security-controls-heading">
                <div className="site-traffic-panel-heading">
                  <div>
                    <h3 id="security-controls-heading">قابلیت‌های امنیتی فعال</h3>
                    <p>وضعیت از پیکربندی و کنترل‌های واقعی بک‌اند خوانده شده است.</p>
                  </div>
                  <button type="button" className="site-traffic-tool-button" disabled={securityLoading} onClick={() => { setSecurityLoading(true); setSecurityRefresh((current) => current + 1) }}>
                    <Icon name="arrow" size={15} /> به‌روزرسانی
                  </button>
                </div>
                <div className="security-control-grid">
                  {securityStatus.features.map((feature) => (
                    <article className={`security-control-card ${feature.status === 'active' ? 'is-active' : 'needs-attention'}`} key={feature.id}>
                      <div className="security-control-title">
                        <span><Icon name={securityIcons[feature.id] ?? 'check'} size={16} />{feature.title}</span>
                        <span className={`security-state-pill ${feature.status}`}>{feature.status === 'active' ? 'فعال' : 'نیازمند توجه'}</span>
                      </div>
                      <p>{feature.details}</p>
                    </article>
                  ))}
                </div>
              </section>

              <section className="panel security-monitor-panel" aria-labelledby="security-external-heading">
                <div className="site-traffic-panel-heading">
                  <div>
                    <h3 id="security-external-heading">یکپارچگی‌های خارج از برنامه</h3>
                    <p>برای جلوگیری از نمایش وضعیت ساختگی، فقط دادهٔ قابل مشاهده از API نمایش داده می‌شود.</p>
                  </div>
                </div>
                <div className="security-control-grid">
                  {securityStatus.externalControls.map((control) => (
                    <article className="security-control-card needs-attention" key={control.id}>
                      <div className="security-control-title">
                        <span><Icon name={control.id === 'waf' ? 'browser' : 'bell'} size={16} />{control.title}</span>
                        <span className="security-state-pill">گزارش نمی‌شود</span>
                      </div>
                      <p>{control.details}</p>
                    </article>
                  ))}
                </div>
              </section>
            </>
          ) : null}
        </div>
      ) : (
        <div className="security-tab-content" role="tabpanel">
          <section className="panel security-server-summary">
            <div className="site-traffic-panel-heading">
              <div>
                <h3>مانیتورینگ زندهٔ منابع</h3>
                <p>نمونه‌گیری دوره‌ای از پردازنده، حافظه، دیسک، شبکه و پایگاه داده</p>
              </div>
              <div className="security-server-actions">
                <span className={`security-state-pill ${highPressure || pressureUnknown ? 'attention' : 'active'}`}>{highPressure ? 'فشار بالا' : pressureUnknown ? 'دادهٔ کافی نیست' : 'وضعیت عادی'}</span>
                <button type="button" className="site-traffic-tool-button" disabled={serverRefreshing} onClick={() => { setServerError(''); setServerRefresh((current) => current + 1) }}>
                  <Icon name="arrow" size={15} /> {serverRefreshing ? 'در حال به‌روزرسانی' : 'به‌روزرسانی'}
                </button>
              </div>
            </div>
            <div className="security-server-updated">
              <span><i className={serverError ? 'error' : ''} />{serverError ? 'دریافت اطلاعات ناموفق بود' : serverRefreshing ? 'در حال نمونه‌گیری...' : 'اتصال زنده'}</span>
              <span>آخرین نمونه: {latestUpdated}</span>
            </div>
          </section>

          {serverError && (
            <div className="site-traffic-error" role="alert">
              <span>{serverError}</span>
              <button type="button" onClick={() => { setServerError(''); setServerRefresh((current) => current + 1) }}>تلاش دوباره</button>
            </div>
          )}
          {!serverStatus && !serverError ? (
            <div className="panel security-loading-state" role="status">در حال دریافت اطلاعات منابع از سرور...</div>
          ) : serverStatus ? (
            <>
              <div className="security-server-capacity-grid">
                <article className="panel security-server-capacity-card">
                  <span className="metric-icon purple"><Icon name="chart" size={18} /></span>
                  <div><strong>{new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(serverStatus.cpu.effectiveCores)} vCPU</strong><small>هستهٔ مؤثر در کانتینر</small></div>
                </article>
                <article className="panel security-server-capacity-card">
                  <span className="metric-icon blue"><Icon name="grid" size={18} /></span>
                  <div><strong>{formatSystemBytes(serverStatus.memory.totalBytes)} RAM</strong><small>{serverStatus.memory.source === 'cgroup' ? 'سقف حافظهٔ کانتینر' : 'حافظهٔ قابل مشاهده'}</small></div>
                </article>
                <article className="panel security-server-capacity-card">
                  <span className="metric-icon orange"><Icon name="wallet" size={18} /></span>
                  <div><strong>{formatSystemBytes(serverStatus.storage.root.totalBytes)}</strong><small>سیستم‌فایل اصلی قابل مشاهده</small></div>
                </article>
                <article className="panel security-server-capacity-card">
                  <span className="metric-icon mint"><Icon name="arrow" size={18} /></span>
                  <div>
                    <strong>{serverStatus.network.available
                      ? formatSystemRate(
                        serverStatus.network.receiveBytesPerSecond !== null && serverStatus.network.sendBytesPerSecond !== null
                          ? serverStatus.network.receiveBytesPerSecond + serverStatus.network.sendBytesPerSecond
                          : null,
                      )
                      : 'نامشخص'}</strong>
                    <small>سرعت دریافت و ارسال فعلی</small>
                  </div>
                </article>
              </div>

              <div className="security-server-main-grid">
                <section className="panel security-server-overview">
                  <div className="security-server-section-heading">
                    <h3>نمای کلی سرور</h3>
                    <span className={`security-server-running ${serverOnline ? '' : 'offline'}`}><i />{serverOnline ? 'فعال' : 'قطع'}</span>
                  </div>
                  <div className="security-server-overview-list">
                    <div><span>شناسهٔ کانتینر API</span><strong dir="ltr">{serverStatus.runtime.hostname}</strong></div>
                    <div><span>سیستم‌عامل</span><strong dir="ltr">{serverStatus.runtime.platform} · {serverStatus.runtime.architecture}</strong></div>
                    <div><span>محدودهٔ پایش</span><strong>{serverStatus.memory.source === 'cgroup' ? 'منابع محدودشدهٔ کانتینر' : 'منابع قابل مشاهدهٔ کانتینر'}</strong></div>
                    <div><span>مدت فعالیت میزبان</span><strong>{formatSystemDuration(serverStatus.runtime.hostUptimeSeconds)}</strong></div>
                  </div>
                </section>

                <section className="panel security-server-resource-panel">
                  <div className="security-server-section-heading">
                    <div><h3>مصرف منابع</h3><p>نمونهٔ زنده از پردازنده، حافظه و دیسک</p></div>
                    <span className="security-server-live-select"><i /> زنده · ۵ ثانیه</span>
                  </div>
                  <div className="security-server-gauges">
                    {resourceGauges.map((resource) => (
                      <article className={`security-server-gauge ${resource.id}`} key={resource.id}>
                        <span>{resource.title}</span>
                        <div
                          className="security-server-gauge-ring"
                          role="meter"
                          aria-label={resource.title}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuenow={resource.usage ?? undefined}
                          style={{
                            background: resource.usage === null
                              ? 'var(--nm-border)'
                              : `conic-gradient(var(--nm-accent) ${resource.usage}%, var(--nm-border) 0)`,
                          }}
                        >
                          <div><strong>{resource.label}</strong><small>{resource.details}</small></div>
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              </div>

              <div className="security-server-bottom-grid">
                <section className="panel security-server-bandwidth-panel">
                  <div className="security-server-section-heading">
                    <div><h3>ترافیک شبکه</h3><p>نرخ دریافت و ارسال در ۵ دقیقهٔ اخیر</p></div>
                    <span className="security-server-live-select"><i /> نمونه‌گیری زنده</span>
                  </div>
                  {bandwidthSamples.length > 1 ? (
                    <div className="security-server-bandwidth-chart">
                      <div className="security-server-chart-y-labels">
                        <span>{formatSystemRate(bandwidthMaximum)}</span>
                        <span>{formatSystemRate(bandwidthMaximum / 2)}</span>
                        <span>۰</span>
                      </div>
                      <svg viewBox="0 0 640 170" preserveAspectRatio="none" role="img" aria-label="نمودار زندهٔ دریافت و ارسال شبکه">
                        <defs><linearGradient id="securityBandwidthFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="var(--nm-accent)" stopOpacity=".25" /><stop offset="100%" stopColor="var(--nm-accent)" stopOpacity="0" /></linearGradient></defs>
                        <path className="security-server-chart-grid" d="M0 25H640M0 85H640M0 145H640" />
                        {bandwidthSamples.some((sample) => sample.receiveBytesPerSecond > 0) && <path className="security-server-chart-fill" d={`${receivedPath} L 640 155 L 0 155 Z`} />}
                        <path className="security-server-chart-line receive" d={receivedPath} />
                        <path className="security-server-chart-line send" d={sentPath} />
                      </svg>
                    </div>
                  ) : (
                    <div className="security-server-bandwidth-empty" role="status">برای ترسیم نمودار، منتظر نمونه‌های بعدی ترافیک هستیم.</div>
                  )}
                  <div className="security-server-chart-time"><span>{bandwidthSamples[0] ? formatServerTime(bandwidthSamples[0].sampledAt) : '—'}</span><span>اکنون</span></div>
                  <div className="security-server-bandwidth-legend"><span><i className="receive" />دریافت</span><span><i className="send" />ارسال</span></div>
                  <div className="security-server-bandwidth-totals">
                    <div><span>دریافت تجمعی</span><strong>{formatSystemBytes(serverStatus.network.receivedBytes)}</strong></div>
                    <div><span>ارسال تجمعی</span><strong>{formatSystemBytes(serverStatus.network.sentBytes)}</strong></div>
                    <div><span>جمع ترافیک</span><strong>{formatSystemBytes(
                      serverStatus.network.receivedBytes !== null && serverStatus.network.sentBytes !== null
                        ? serverStatus.network.receivedBytes + serverStatus.network.sentBytes
                        : null,
                    )}</strong></div>
                  </div>
                  <p className="security-scope-note">شمارنده‌ها مربوط به فضای شبکهٔ کانتینر هستند؛ نمودار نرخ زنده است و آمار ماهانه یا سقف پهنای‌باند را نشان نمی‌دهد.</p>
                </section>

                <section className="panel security-server-status-panel">
                  <div className="security-server-section-heading"><div><h3>وضعیت سرویس‌ها</h3><p>سلامت اجزای قابل بررسی</p></div></div>
                  <div className="security-server-status-list">
                    <div><span><i className={serverOnline ? '' : 'offline'} />وضعیت سرور</span><strong className={serverOnline ? 'good' : 'warning'}>{serverOnline ? 'آنلاین' : 'آفلاین'}</strong></div>
                    <div><span><i className={serverStatus.database.ready ? '' : 'offline'} />پایگاه داده</span><strong className={serverStatus.database.ready ? 'good' : 'warning'}>{serverStatus.database.ready ? 'متصل' : 'در دسترس نیست'}</strong></div>
                    <div><span><i />پاسخ API</span><strong>{serverRoundTripMs === null ? 'در حال نمونه‌گیری' : `${new Intl.NumberFormat('fa-IR').format(serverRoundTripMs)} میلی‌ثانیه`}</strong></div>
                    <div><span><i className={serverStatus.database.ready ? '' : 'offline'} />پاسخ پایگاه داده</span><strong>{serverStatus.database.ready ? `${new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(serverStatus.database.responseTimeMs ?? 0)} میلی‌ثانیه` : 'نامشخص'}</strong></div>
                    <div><span><i />بار سیستم ۱ / ۵ / ۱۵ دقیقه</span><strong dir="ltr">{loadAverage.map((value) => new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(value)).join(' / ') || 'نامشخص'}</strong></div>
                    <div><span><i />فعالیت فرایند API</span><strong>{formatSystemDuration(serverStatus.runtime.processUptimeSeconds)}</strong></div>
                    <div><span><i />فضای فایل‌های بارگذاری</span><strong>{serverStatus.storage.uploads.available ? `${formatSystemPercent(serverStatus.storage.uploads.usagePercent)} · ${formatSystemBytes(serverStatus.storage.uploads.availableBytes)} آزاد` : 'نامشخص'}</strong></div>
                    <div><span><i />نسخهٔ Node.js</span><strong dir="ltr">{serverStatus.runtime.nodeVersion}</strong></div>
                  </div>
                  <p className="security-scope-note">{serverStatus.scope}</p>
                </section>
              </div>
            </>
          ) : null}
        </div>
      )}
    </section>
  )
}

function AppearanceSettings({ siteStyle, setSiteStyle }: { siteStyle: SiteStyle; setSiteStyle: (siteStyle: SiteStyle) => void }) {
  const [activeTab, setActiveTab] = useState<AppearanceTab>('site')
  const [activeStyleGroup, setActiveStyleGroup] = useState<AppearanceStyleGroup>(() => siteStyle === 'simple' || siteStyle === 'glass' || siteStyle === 'liquid' ? 'simple' : 'neumorphic')
  const activeStyle = siteStyleOptions.find((option) => option.id === siteStyle)
  const visibleStyleOptions = siteStyleOptions.filter((option) => activeStyleGroup === 'simple'
    ? option.id === 'simple' || option.id === 'glass' || option.id === 'liquid'
    : option.id !== 'simple' && option.id !== 'glass' && option.id !== 'liquid')

  return (
    <>
      <div className="appearance-tabs" role="tablist" aria-label="تنظیمات ظاهری">
        <button type="button" role="tab" aria-selected={activeTab === 'site'} className={activeTab === 'site' ? 'active' : ''} onClick={() => setActiveTab('site')}>حالت سایت</button>
        <button type="button" role="tab" aria-selected={activeTab === 'header'} className={activeTab === 'header' ? 'active' : ''} onClick={() => setActiveTab('header')}>هدر و تولبار</button>
      </div>
      {activeTab === 'site' && (
        <section className="panel appearance-panel" role="tabpanel">
          <div className="panel-heading">
            <div><h2>سبک ظاهری سایت</h2><p>هر سبک را انتخاب کنید تا ظاهر کل سایت همان لحظه تغییر کند.</p></div>
          </div>
          <div className="site-style-groups" role="group" aria-label="گروه‌های سبک سایت">
            <button type="button" className="site-style-group-button" aria-pressed={activeStyleGroup === 'simple'} onClick={() => setActiveStyleGroup('simple')}>حالت‌های بیشتر</button>
            <button type="button" className="site-style-group-button" aria-pressed={activeStyleGroup === 'neumorphic'} onClick={() => setActiveStyleGroup('neumorphic')}>حالت نئومورفیسم</button>
          </div>
          <div className="site-style-options" role="group" aria-label={activeStyleGroup === 'simple' ? 'حالت‌های بیشتر' : 'مدل‌های نئومورفیک'}>
            {visibleStyleOptions.map((option) => (
              <button key={option.id} type="button" className={`appearance-style-option ${siteStyle === option.id ? 'selected' : ''}`} aria-pressed={siteStyle === option.id} onClick={() => setSiteStyle(option.id)}>
                <span className={`site-style-preview preview-${option.id}`} aria-hidden="true"><i /><b /></span>
                <strong>{option.label}</strong>
                <small>{option.description}</small>
              </button>
            ))}
          </div>
          <p className="appearance-current" role="status">سبک فعال: <strong>{activeStyle?.label}</strong></p>
        </section>
      )}
    </>
  )
}

export default App
