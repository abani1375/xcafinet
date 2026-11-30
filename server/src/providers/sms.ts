import type { FastifyBaseLogger } from 'fastify'
import type { AppConfig } from '../config.js'
import { serviceUnavailable } from '../errors.js'

export interface SmsGateway {
  sendOtp(phone: string, code: string): Promise<void>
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
  constructor(private readonly config: AppConfig) {}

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

    if (!response.ok) throw serviceUnavailable('سرویس ملی‌پیامک درخواست ارسال را نپذیرفت.', 'SMS_PROVIDER_ERROR')

    const rawResult = (await response.text()).trim()
    let result: unknown
    try {
      result = JSON.parse(rawResult)
    } catch {
      result = rawResult
    }

    const resultValue = typeof result === 'number' || typeof result === 'string'
      ? Number(result)
      : typeof result === 'object' && result !== null && 'Value' in result
        ? Number(result.Value)
        : Number.NaN

    if (!Number.isFinite(resultValue) || resultValue <= 0) {
      throw serviceUnavailable('ملی‌پیامک ارسال پیام را تأیید نکرد.', 'SMS_PROVIDER_REJECTED')
    }
  }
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
