import type { AppConfig } from '../config.js'
import { serviceUnavailable } from '../errors.js'

export interface EmailGateway {
  sendOtp(email: string, code: string): Promise<void>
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

export function createEmailGateway(config: Pick<AppConfig, 'emailDriver' | 'resendApiKey' | 'emailFrom'>): EmailGateway {
  switch (config.emailDriver) {
    case 'resend':
      return new ResendEmailGateway(config)
    case 'disabled':
      return new DisabledEmailGateway()
  }
}
