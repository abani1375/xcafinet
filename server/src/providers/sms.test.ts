import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSmsGatewayFromSettings, type SmsMessagingSettings } from './sms.js'

test('configured SMS providers use their documented OTP request formats', async (t) => {
  const originalFetch = globalThis.fetch
  t.after(() => { globalThis.fetch = originalFetch })

  const cases: Array<{
    provider: SmsMessagingSettings['provider']
    credentials: Record<string, string>
    response: unknown
    verify: (url: string, init: RequestInit) => void
  }> = [
    {
      provider: 'kavenegar',
      credentials: { apiKey: 'kavenegar-key', template: 'login' },
      response: { return: { status: 200 } },
      verify: (url, init) => {
        assert.match(url, /\/v1\/kavenegar-key\/verify\/lookup\.json$/)
        const body = new URLSearchParams(String(init.body))
        assert.equal(body.get('receptor'), '09121234567')
        assert.equal(body.get('token'), '1234')
        assert.equal(body.get('template'), 'login')
      },
    },
    {
      provider: 'smsir',
      credentials: { apiKey: 'smsir-key', templateId: '12345', parameterName: 'Code' },
      response: { status: 1 },
      verify: (url, init) => {
        assert.equal(url, 'https://api.sms.ir/v1/send/verify')
        assert.equal(new Headers(init.headers).get('X-API-KEY'), 'smsir-key')
        assert.deepEqual(JSON.parse(String(init.body)), {
          mobile: '09121234567',
          templateId: 12345,
          parameters: [{ name: 'Code', value: '1234' }],
        })
      },
    },
    {
      provider: 'ippanel',
      credentials: { apiKey: 'ippanel-key', sender: '+983000505', patternCode: 'pattern-1', parameterName: 'code' },
      response: { meta: { status: true } },
      verify: (url, init) => {
        assert.equal(url, 'https://edge.ippanel.com/v1/api/send')
        assert.equal(new Headers(init.headers).get('authorization'), 'ippanel-key')
        assert.deepEqual(JSON.parse(String(init.body)), {
          sending_type: 'pattern',
          from_number: '+983000505',
          code: 'pattern-1',
          recipients: ['+989121234567'],
          params: { code: '1234' },
        })
      },
    },
    {
      provider: 'ghasedak',
      credentials: { apiKey: 'ghasedak-key', template: 'login', type: '1' },
      response: { IsSuccess: true },
      verify: (url, init) => {
        assert.equal(url, 'https://api.ghasedak.me/v2/sms/send/verification')
        assert.equal(new Headers(init.headers).get('apikey'), 'ghasedak-key')
        const body = new URLSearchParams(String(init.body))
        assert.equal(body.get('receptor'), '09121234567')
        assert.equal(body.get('template'), 'login')
        assert.equal(body.get('type'), '1')
        assert.equal(body.get('param1'), '1234')
      },
    },
  ]

  for (const item of cases) {
    await t.test(item.provider, async () => {
      let requestUrl = ''
      let requestInit: RequestInit = {}
      globalThis.fetch = async (input, init) => {
        requestUrl = String(input)
        requestInit = init ?? {}
        return new Response(JSON.stringify(item.response), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      }
      const settings: SmsMessagingSettings = {
        provider: item.provider,
        enabled: true,
        credentials: item.credentials,
      }
      await createSmsGatewayFromSettings(settings).sendOtp('+989121234567', '1234')
      item.verify(requestUrl, requestInit)
    })
  }
})
