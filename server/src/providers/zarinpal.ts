import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { AppError, serviceUnavailable } from '../errors.js'

const requestResponseSchema = z.object({
  data: z.object({
    code: z.number(),
    authority: z.string().optional(),
  }).optional(),
  errors: z.unknown().optional(),
})

const verifyResponseSchema = z.object({
  data: z.object({
    code: z.number(),
    ref_id: z.union([z.string(), z.number()]).optional(),
  }).optional(),
  errors: z.unknown().optional(),
})

export type ZarinpalVerification = { code: number; refId: string | null }

export class ZarinpalHttpError extends AppError {
  constructor(public readonly providerStatusCode: number) {
    super(503, 'PAYMENT_PROVIDER_ERROR', 'زرین‌پال درخواست را نپذیرفت.')
  }
}

export class ZarinpalGateway {
  constructor(private readonly config: Pick<AppConfig, 'zarinpalMerchantId' | 'zarinpalApiBaseUrl' | 'zarinpalStartPayBaseUrl'>) {}

  async createPayment(input: {
    amountRial: bigint
    description: string
    callbackUrl: string
    mobile?: string
  }, merchantId = this.config.zarinpalMerchantId) {
    if (!merchantId) {
      throw serviceUnavailable('شناسهٔ پذیرندهٔ زرین‌پال روی سرور تنظیم نشده است.', 'PAYMENT_NOT_CONFIGURED')
    }
    const amount = Number(input.amountRial)
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw serviceUnavailable('مبلغ پرداخت خارج از محدودهٔ مجاز است.', 'PAYMENT_AMOUNT_INVALID')
    }

    const response = await this.request('request.json', {
      merchant_id: merchantId,
      amount,
      description: input.description.slice(0, 255),
      callback_url: input.callbackUrl,
      metadata: input.mobile ? { mobile: input.mobile } : {},
    })
    const parsed = requestResponseSchema.safeParse(response)
    if (!parsed.success || parsed.data.data?.code !== 100 || !parsed.data.data.authority) {
      throw serviceUnavailable('زرین‌پال نتوانست درخواست پرداخت را ایجاد کند.', 'PAYMENT_PROVIDER_REJECTED')
    }

    return {
      authority: parsed.data.data.authority,
      startUrl: `${this.config.zarinpalStartPayBaseUrl.replace(/\/+$/, '')}/${encodeURIComponent(parsed.data.data.authority)}`,
    }
  }

  async verifyPayment(amountRial: bigint, authority: string, merchantId = this.config.zarinpalMerchantId): Promise<ZarinpalVerification> {
    if (!merchantId) {
      throw serviceUnavailable('شناسهٔ پذیرندهٔ زرین‌پال روی سرور تنظیم نشده است.', 'PAYMENT_NOT_CONFIGURED')
    }
    const amount = Number(amountRial)
    if (!Number.isSafeInteger(amount) || amount <= 0) {
      throw serviceUnavailable('مبلغ پرداخت خارج از محدودهٔ مجاز است.', 'PAYMENT_AMOUNT_INVALID')
    }

    const response = await this.request('verify.json', {
      merchant_id: merchantId,
      amount,
      authority,
    })
    const parsed = verifyResponseSchema.safeParse(response)
    if (!parsed.success || !parsed.data.data) {
      throw serviceUnavailable('پاسخ تأیید زرین‌پال معتبر نیست.', 'PAYMENT_PROVIDER_INVALID_RESPONSE')
    }

    const refId = parsed.data.data.ref_id === undefined ? null : String(parsed.data.data.ref_id)
    return { code: parsed.data.data.code, refId }
  }

  private async request(path: string, body: Record<string, unknown>) {
    let response: Response
    try {
      response = await fetch(`${this.config.zarinpalApiBaseUrl.replace(/\/+$/, '')}/${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12_000),
      })
    } catch {
      throw serviceUnavailable('ارتباط با زرین‌پال برقرار نشد.', 'PAYMENT_PROVIDER_UNAVAILABLE')
    }
    if (!response.ok) throw new ZarinpalHttpError(response.status)
    return response.json() as Promise<unknown>
  }
}
