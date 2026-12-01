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

type ZarinpalErrorDetails = {
  providerErrorCode?: string
  providerValidationFields: string[]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function safeProviderErrorDetails(payload: unknown): ZarinpalErrorDetails {
  const errors = isRecord(payload) && isRecord(payload.errors) ? payload.errors : null
  if (!errors) return { providerValidationFields: [] }

  const rawCode = errors.code
  const providerErrorCode = typeof rawCode === 'number' && Number.isSafeInteger(rawCode)
    ? String(rawCode)
    : typeof rawCode === 'string' && /^[A-Z0-9_-]{1,32}$/i.test(rawCode)
      ? rawCode
      : undefined
  const validations = isRecord(errors.validations) ? errors.validations : {}
  const providerValidationFields = Object.keys(validations)
    .filter((field) => /^[A-Za-z][A-Za-z0-9_.-]{0,39}$/.test(field))
    .slice(0, 12)

  return { ...(providerErrorCode ? { providerErrorCode } : {}), providerValidationFields }
}

function normalizeIranianMobile(value: string) {
  let digits = value.replace(/\D/g, '')
  if (digits.startsWith('0098')) digits = digits.slice(4)
  else if (digits.startsWith('98')) digits = digits.slice(2)
  if (digits.startsWith('0')) digits = digits.slice(1)
  return /^9\d{9}$/.test(digits) ? `0${digits}` : undefined
}

export class ZarinpalHttpError extends AppError {
  constructor(
    public readonly providerStatusCode: number,
    details: ZarinpalErrorDetails = { providerValidationFields: [] },
  ) {
    super(503, 'PAYMENT_PROVIDER_ERROR', 'زرین‌پال درخواست را نپذیرفت.')
    this.providerErrorCode = details.providerErrorCode
    this.providerValidationFields = details.providerValidationFields
  }

  readonly providerErrorCode?: string
  readonly providerValidationFields: string[]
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

    const mobile = input.mobile ? normalizeIranianMobile(input.mobile) : undefined
    const response = await this.request('request.json', {
      merchant_id: merchantId,
      amount,
      description: input.description.slice(0, 255),
      callback_url: input.callbackUrl,
      ...(mobile ? { metadata: { mobile } } : {}),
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
    if (!response.ok) {
      let payload: unknown = null
      try {
        payload = await response.json() as unknown
      } catch {
        payload = null
      }
      throw new ZarinpalHttpError(response.status, safeProviderErrorDetails(payload))
    }
    return response.json() as Promise<unknown>
  }
}
