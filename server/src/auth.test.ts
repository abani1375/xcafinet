import assert from 'node:assert/strict'
import { test } from 'node:test'
import { normalizeEmail, normalizeIranianPhone } from './auth.js'

test('normalizes Iranian mobile numbers written with Persian digits and common prefixes', () => {
  assert.equal(normalizeIranianPhone('۰۹۱۲۱۲۳۴۵۶۷'), '+989121234567')
  assert.equal(normalizeIranianPhone('00989121234567'), '+989121234567')
  assert.equal(normalizeIranianPhone('+98 912 123 4567'), '+989121234567')
  assert.equal(normalizeIranianPhone('02112345678'), null)
})

test('normalizes email addresses for case-insensitive account lookup', () => {
  assert.equal(normalizeEmail('  Admin@Example.COM  '), 'admin@example.com')
})
