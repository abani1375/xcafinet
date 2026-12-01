import nodemailer from 'nodemailer'
import type { AppConfig } from '../config.js'
import { serviceUnavailable } from '../errors.js'

export interface EmailGateway {
  sendOtp(email: string, code: string): Promise<void>
}

export type EmailProviderId = 'disabled' | 'resend' | 'smtp'
export type EmailMessagingSettings = {
  provider: EmailProviderId
  enabled: boolean
  credentials: Record<string, string>
}

class DisabledEmailGateway implements EmailGateway {
  async sendOtp() {
    throw serviceUnavailable('ارسال ایمیل هنوز روی سرور پیکربندی نشده است.', 'EMAIL_NOT_CONFIGURED')
  }
}

class ResendEmailGateway implements EmailGateway {
  constructor(private readonly config: Pick<AppConfig, 'resendApiKey' | 'emailFrom'>) {}

  async sendOtp(email: string, code: string) {
    let response: Response
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.config.resendApiKey}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: this.config.emailFrom,
          to: [email],
          subject: 'کد ورود کافی‌نت ایکس',
          text: `کد ورود شما: ${code}\nاین کد برای مدت کوتاهی معتبر است.`,
        }),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw serviceUnavailable('ارتباط با سرویس ارسال ایمیل برقرار نشد.', 'EMAIL_PROVIDER_UNAVAILABLE')
    }

    if (!response.ok) {
      throw serviceUnavailable('سرویس ارسال ایمیل درخواست را نپذیرفت.', 'EMAIL_PROVIDER_ERROR')
    }

    const rawResult = await response.text()
    let result: unknown
    try {
      result = JSON.parse(rawResult)
    } catch {
      throw serviceUnavailable('سرویس ارسال ایمیل پاسخ معتبری نداد.', 'EMAIL_PROVIDER_ERROR')
    }
    if (typeof result !== 'object' || result === null || !('id' in result) || typeof result.id !== 'string' || !result.id) {
      throw serviceUnavailable('سرویس ارسال ایمیل ارسال را تأیید نکرد.', 'EMAIL_PROVIDER_REJECTED')
    }
  }
}

class SmtpEmailGateway implements EmailGateway {
  private readonly transport: ReturnType<typeof nodemailer.createTransport>

  constructor(private readonly credentials: Record<string, string>) {
    this.transport = nodemailer.createTransport({
      host: credentials.host,
      port: Number(credentials.port),
      secure: credentials.secure === 'true',
      auth: { user: credentials.username, pass: credentials.password },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    })
  }

  async sendOtp(email: string, code: string) {
    try {
      await this.transport.sendMail({
        from: this.credentials.from,
        to: email,
        subject: 'کد ورود کافی‌نت ایکس',
        text: `کد ورود شما: ${code}\nاین کد برای مدت کوتاهی معتبر است.`,
      })
    } catch {
      throw serviceUnavailable('ارسال ایمیل از طریق SMTP انجام نشد.', 'EMAIL_PROVIDER_ERROR')
    }
  }
}

export function createEmailGatewayFromSettings(settings: EmailMessagingSettings): EmailGateway {
  if (!settings.enabled || settings.provider === 'disabled') return new DisabledEmailGateway()
  if (settings.provider === 'resend') {
    return new ResendEmailGateway({
      resendApiKey: settings.credentials.apiKey,
      emailFrom: settings.credentials.from,
    })
  }
  return new SmtpEmailGateway(settings.credentials)
}

export function createEmailGateway(config: Pick<AppConfig, 'emailDriver' | 'resendApiKey' | 'emailFrom'>): EmailGateway {
  switch (config.emailDriver) {
    case 'resend':
      return new ResendEmailGateway(config)
    case 'disabled':
      return new DisabledEmailGateway()
  }
}
