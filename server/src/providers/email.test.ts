import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AppError } from '../errors.js'
import { createEmailGateway } from './email.js'

const gateway = createEmailGateway({
  emailDriver: 'resend',
  resendApiKey: 're_test_key',
  emailFrom: 'no-reply@example.com',
})

test('sends an OTP through Resend using the configured sender', async (t) => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    assert.equal(input, 'https://api.resend.com/emails')
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer re_test_key')
    assert.deepEqual(JSON.parse(String(init?.body)), {
      from: 'no-reply@example.com',
      to: ['user@example.com'],
      subject: 'کد ورود کافی‌نت ایکس',
      text: 'کد ورود شما: 1234\nاین کد برای مدت کوتاهی معتبر است.',
    })
    return new Response(JSON.stringify({ id: 'email_test_id' }), { status: 200 })
  })

  await gateway.sendOtp('user@example.com', '1234')
  assert.equal(fetchMock.mock.callCount(), 1)
})

test('surfaces a rejected Resend request without exposing provider response details', async (t) => {
  t.mock.method(globalThis, 'fetch', async () => new Response('private provider details', { status: 401 }))

  await assert.rejects(
    gateway.sendOtp('user@example.com', '1234'),
    (error: unknown) => error instanceof AppError
      && error.code === 'EMAIL_PROVIDER_ERROR'
      && !error.message.includes('private provider details'),
  )
})

test('reports when email sending is disabled instead of silently succeeding', async () => {
  const disabledGateway = createEmailGateway({
    emailDriver: 'disabled',
    resendApiKey: '',
    emailFrom: '',
  })

  await assert.rejects(
    disabledGateway.sendOtp('user@example.com', '1234'),
    (error: unknown) => error instanceof AppError && error.code === 'EMAIL_NOT_CONFIGURED',
  )
})
