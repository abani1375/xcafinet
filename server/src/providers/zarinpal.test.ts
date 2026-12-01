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

test('normalizes E.164 Iranian mobile numbers for optional gateway metadata', async (t) => {
  t.mock.method(globalThis, 'fetch', async (_input: RequestInfo | URL, init?: RequestInit) => {
    const body = JSON.parse(String(init?.body)) as { metadata?: { mobile?: string } }
    assert.equal(body.metadata?.mobile, '09123456789')
    return new Response(JSON.stringify({ data: { code: 100, authority: 'A000000000000000000000000000000001' } }), { status: 200 })
  })
  const gateway = new ZarinpalGateway({
    zarinpalMerchantId: '',
    zarinpalApiBaseUrl: 'https://payment.zarinpal.com/pg/v4/payment',
    zarinpalStartPayBaseUrl: 'https://payment.zarinpal.com/pg/StartPay',
  })

  await gateway.createPayment({
    amountRial: 10_000n,
    description: 'test',
    callbackUrl: 'https://xcafinet.ir/api/payments/zarinpal/callback',
    mobile: '+989123456789',
  }, 'test-merchant-id')
})

test('extracts only safe provider validation diagnostics from rejected requests', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response(JSON.stringify({
    errors: {
      code: -9,
      message: 'Sensitive provider response',
      validations: { 'metadata.mobile': ['+989123456789'], 'merchant_id': ['private-merchant-id'] },
    },
  }), { status: 422 }))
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
      && error.providerStatusCode === 422
      && error.providerErrorCode === '-9'
      && error.providerValidationFields.join(',') === 'metadata.mobile,merchant_id'
      && !error.message.includes('Sensitive provider response')
      && !JSON.stringify(error).includes('+989123456789'),
  )
})
