import type { FastifyBaseLogger } from 'fastify'
import type { AppConfig } from '../config.js'
import { AppError, serviceUnavailable } from '../errors.js'

export interface SmsGateway {
  sendOtp(phone: string, code: string): Promise<void>
}

export type SmsProviderId = 'disabled' | 'melipayamak' | 'kavenegar' | 'smsir' | 'ippanel' | 'ghasedak'
export type SmsMessagingSettings = {
  provider: SmsProviderId
  enabled: boolean
  credentials: Record<string, string>
}

class DisabledSmsGateway implements SmsGateway {
  async sendOtp() {
    throw serviceUnavailable('ارسال پیامک هنوز روی سرور پیکربندی نشده است.', 'SMS_NOT_CONFIGURED')
  }
}

class ConsoleSmsGateway implements SmsGateway {
  constructor(private readonly logger: FastifyBaseLogger) {}

  async sendOtp(phone: string, code: string) {
    this.logger.warn({ phone: `${phone.slice(0, 5)}***${phone.slice(-2)}`, code }, 'Development-only OTP; no SMS was sent.')
  }
}

class MelliPayamakSmsGateway implements SmsGateway {
  constructor(private readonly config: Pick<AppConfig, 'melipayamakUsername' | 'melipayamakPassword' | 'melipayamakSender' | 'melipayamakBodyId'>) {}

  async sendOtp(phone: string, code: string) {
    const form = new URLSearchParams({
      username: this.config.melipayamakUsername,
      password: this.config.melipayamakPassword,
      to: phone.startsWith('+98') ? `0${phone.slice(3)}` : phone,
    })

    if (this.config.melipayamakBodyId) {
      form.set('text', code)
      form.set('bodyId', this.config.melipayamakBodyId)
    } else {
      form.set('from', this.config.melipayamakSender)
      form.set('text', `کد ورود کافی‌نت ایکس: ${code}`)
      form.set('isFlash', 'false')
    }

    let response: Response
    try {
      response = await fetch(
        this.config.melipayamakBodyId
          ? 'https://rest.payamak-panel.com/api/SendSMS/BaseServiceNumber'
          : 'https://rest.payamak-panel.com/api/SendSMS/SendSMS',
        {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
          body: form,
          signal: AbortSignal.timeout(10_000),
        },
      )
    } catch {
      throw serviceUnavailable('ارتباط با سرویس ملی‌پیامک برقرار نشد.', 'SMS_PROVIDER_UNAVAILABLE')
    }

    if (!response.ok) {
      throw serviceUnavailable(
        `سرویس ملی‌پیامک درخواست را با وضعیت HTTP ${response.status} نپذیرفت.`,
        'SMS_PROVIDER_ERROR',
      )
    }

    const rawResult = (await response.text()).trim()
    const resultValue = parseMelliPayamakResult(rawResult)
    if (!resultValue || !/^\d{16,}$/.test(resultValue)) {
      throw serviceUnavailable(
        melliPayamakRejectionMessage(resultValue),
        'SMS_PROVIDER_REJECTED',
      )
    }
  }
}

function parseMelliPayamakResult(rawResult: string): string | null {
  if (/^-?\d+$/.test(rawResult)) return rawResult

  let result: unknown
  try {
    result = JSON.parse(rawResult)
  } catch {
    const xmlResult = rawResult.match(/<(?:[\w:]*)(?:Result|ReturnValue|Value)\b[^>]*>([^<]*)<\//i)
    return xmlResult?.[1]?.trim() || null
  }

  return getMelliPayamakResultValue(result)
}

function getMelliPayamakResultValue(value: unknown): string | null {
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (!isRecord(value)) return null

  const resultKeys = new Set([
    'returnvalue',
    'value',
    'sendbybasenumberresult',
    'sendbybasenumber2result',
  ])
  const resultEntry = Object.entries(value).find(([key]) => resultKeys.has(key.toLowerCase()))
  return resultEntry ? getMelliPayamakResultValue(resultEntry[1]) : null
}

function melliPayamakRejectionMessage(resultValue: string | null): string {
  const errorMessages: Record<string, string> = {
    '-111': 'آی‌پی سرور برای استفاده از وب‌سرویس مجاز نیست.',
    '-110': 'این حساب به‌جای رمز عبور، استفاده از API Key را الزامی کرده است.',
    '-109': 'آی‌پی سرور باید در پنل ملی‌پیامک مجاز شود.',
    '-108': 'آی‌پی سرور به‌دلیل تلاش ناموفق مسدود شده است؛ با پشتیبانی ملی‌پیامک تماس بگیرید.',
    '-10': 'متن الگو شامل لینک است و ارسال آن مجاز نیست.',
    '-7': 'خط فرستنده در پنل ملی‌پیامک مشکل دارد.',
    '-6': 'ملی‌پیامک خطای داخلی گزارش کرده است.',
    '-5': 'تعداد یا ترتیب متغیرهای ارسالی با متن الگو هم‌خوانی ندارد.',
    '-4': 'شناسه الگو نادرست است یا الگو تأیید نشده است.',
    '-3': 'خط ارسال در سامانه تعریف نشده است.',
    '-2': 'هر درخواست الگو فقط می‌تواند یک شماره گیرنده داشته باشد.',
    '-1': 'دسترسی این وب‌سرویس برای حساب غیرفعال است.',
    '0': 'نام کاربری یا رمز عبور / API Key نادرست است.',
    '2': 'اعتبار پنل ملی‌پیامک کافی نیست.',
    '3': 'محدودیت روزانه ارسال پیامک پر شده است.',
    '4': 'محدودیت حجم ارسال پیامک پر شده است.',
    '5': 'شماره فرستنده معتبر نیست.',
    '6': 'سامانه ملی‌پیامک در حال به‌روزرسانی است.',
    '7': 'متن پیامک شامل واژه فیلترشده است.',
    '9': 'ارسال از این خط عمومی از طریق وب‌سرویس مجاز نیست.',
    '10': 'حساب ملی‌پیامک فعال نیست.',
    '11': 'پیامک ارسال نشده است.',
    '12': 'مدارک حساب ملی‌پیامک کامل نیست.',
    '14': 'متن پیامک شامل لینک است.',
    '15': 'طبق قوانین سرویس، عبارت لغو11 باید در انتهای پیامک باشد.',
    '16': 'شماره گیرنده در سامانه یافت نشد.',
    '17': 'متن ارسالی خالی است.',
    '18': 'شماره گیرنده معتبر نیست.',
    '19': 'محدودیت ساعتی ارسال رد شده است.',
    '35': 'شماره گیرنده در لیست سیاه مخابرات است.',
  }
  const message = resultValue ? errorMessages[resultValue] : undefined
  if (message) return `ملی‌پیامک ارسال را رد کرد (کد ${resultValue}): ${message}`
  return 'ملی‌پیامک پاسخ موفقِ قابل‌شناسایی برنگرداند؛ شناسه الگو، اطلاعات ورود و تنظیمات پنل را بررسی کنید.'
}

class PatternSmsGateway implements SmsGateway {
  constructor(private readonly settings: SmsMessagingSettings) {}

  async sendOtp(phone: string, code: string) {
    const credentials = this.settings.credentials
    const recipient = phone.startsWith('+98') ? `0${phone.slice(3)}` : phone

    switch (this.settings.provider) {
      case 'kavenegar': {
        const form = new URLSearchParams({
          receptor: recipient,
          token: code,
          template: credentials.template,
        })
        const response = await requestSmsProvider(
          `https://api.kavenegar.com/v1/${encodeURIComponent(credentials.apiKey)}/verify/lookup.json`,
          {
            method: 'POST',
            headers: { 'content-type': 'application/x-www-form-urlencoded' },
            body: form,
          },
          'کاوه‌نگار',
        )
        const result = await readSmsJson(response, 'کاوه‌نگار')
        if (!isRecord(result) || !isRecord(result.return) || Number(result.return.status) !== 200) {
          throw providerRejected('کاوه‌نگار')
        }
        return
      }
      case 'smsir': {
        const response = await requestSmsProvider('https://api.sms.ir/v1/send/verify', {
          method: 'POST',
          headers: {
            'X-API-KEY': credentials.apiKey,
            accept: 'application/json',
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            mobile: recipient,
            templateId: Number(credentials.templateId),
            parameters: [{ name: credentials.parameterName || 'Code', value: code }],
          }),
        }, 'SMS.ir')
        const result = await readSmsJson(response, 'SMS.ir')
        if (!isRecord(result) || Number(result.status) !== 1) {
          throw providerRejected('SMS.ir')
        }
        return
      }
      case 'ippanel': {
        const response = await requestSmsProvider('https://edge.ippanel.com/v1/api/send', {
          method: 'POST',
          headers: {
            Authorization: credentials.apiKey,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            sending_type: 'pattern',
            from_number: credentials.sender,
            code: credentials.patternCode,
            recipients: [phone],
            params: { [credentials.parameterName || 'code']: code },
          }),
        }, 'IPPanel')
        const result = await readSmsJson(response, 'IPPanel')
        if (!isRecord(result) || !isRecord(result.meta) || result.meta.status !== true) {
          throw providerRejected('IPPanel')
        }
        return
      }
      case 'ghasedak': {
        const body = new URLSearchParams({
          receptor: recipient,
          type: credentials.type,
          template: credentials.template,
          param1: code,
        })
        const response = await requestSmsProvider('https://api.ghasedak.me/v2/sms/send/verification', {
          method: 'POST',
          headers: {
            apikey: credentials.apiKey,
            accept: 'application/json',
            'content-type': 'application/x-www-form-urlencoded',
          },
          body,
        }, 'قاصدک')
        const result = await readSmsJson(response, 'قاصدک')
        if (!isRecord(result) || (
          result.IsSuccess !== true
          && Number(result.status) !== 1
          && Number(result.status) !== 200
          && Number(result.Code) !== 200
        )) {
          throw providerRejected('قاصدک')
        }
        return
      }
      case 'disabled':
      case 'melipayamak':
        throw serviceUnavailable('تنظیمات سرویس پیامکی معتبر نیست.', 'SMS_CONFIGURATION_INVALID')
    }
  }
}

async function requestSmsProvider(url: string, init: RequestInit, provider: string) {
  try {
    const response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw providerRejected(provider)
    return response
  } catch (error) {
    if (error instanceof AppError) throw error
    throw serviceUnavailable(`ارتباط با سرویس ${provider} برقرار نشد.`, 'SMS_PROVIDER_UNAVAILABLE')
  }
}

function providerRejected(provider: string) {
  return serviceUnavailable(`سرویس ${provider} درخواست ارسال را نپذیرفت.`, 'SMS_PROVIDER_REJECTED')
}

async function readSmsJson(response: Response, provider: string): Promise<unknown> {
  try {
    return await response.json() as unknown
  } catch {
    throw providerRejected(provider)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

export function createSmsGatewayFromSettings(
  settings: SmsMessagingSettings,
): SmsGateway {
  if (!settings.enabled || settings.provider === 'disabled') return new DisabledSmsGateway()
  if (settings.provider === 'melipayamak') {
    return new MelliPayamakSmsGateway({
      melipayamakUsername: settings.credentials.username,
      melipayamakPassword: settings.credentials.password,
      melipayamakSender: settings.credentials.sender ?? '',
      melipayamakBodyId: settings.credentials.bodyId ?? '',
    })
  }
  return new PatternSmsGateway(settings)
}

export function createSmsGateway(config: AppConfig, logger: FastifyBaseLogger): SmsGateway {
  switch (config.smsDriver) {
    case 'melipayamak':
      return new MelliPayamakSmsGateway(config)
    case 'console':
      return new ConsoleSmsGateway(logger)
    case 'disabled':
      return new DisabledSmsGateway()
  }
}
