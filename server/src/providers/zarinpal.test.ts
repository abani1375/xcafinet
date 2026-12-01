import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ZarinpalGateway, ZarinpalHttpError } from './zarinpal.js'

test('preserves the provider HTTP status without exposing its response body', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('private provider response', { status: 403 }))
  const gateway = new ZarinpalGateway({
    zarinpalMerchantId: '',
    zarinpalApiBaseUrl: 'https://payment.zarinpal.com/pg/v4/payment',
    zarinpalStartPayBaseUrl: 'https://payment.zarinpal.com/pg/StartPay',
  })

  await assert.rejects(
    gateway.createPayment({
      amountRial: 10_000n,
      description: 'test',
      callbackUrl: 'https://xcafinet.ir/api/payments/zarinpal/callback',
    }, 'test-merchant-id'),
    (error: unknown) => error instanceof ZarinpalHttpError
      && error.providerStatusCode === 403
      && error.code === 'PAYMENT_PROVIDER_ERROR'
      && !error.message.includes('private provider response'),
  )
})
