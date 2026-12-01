import assert from 'node:assert/strict'
import { test } from 'node:test'
import { decryptBankCard, decryptSecret, encryptBankCard, encryptSecret, hashOtp, safeEqualHex } from './crypto.js'

test('OTP hashes are bound to their challenge and identifier', () => {
  const hash = hashOtp('a'.repeat(32), 'challenge-a', '+989121234567', '1234')
  assert.equal(safeEqualHex(hash, hash), true)
  assert.equal(safeEqualHex(hash, hashOtp('a'.repeat(32), 'challenge-b', '+989121234567', '1234')), false)
  assert.equal(safeEqualHex('not-a-hash', 'not-a-hash'), false)
})

test('bank cards are encrypted and authenticated with AES-GCM', () => {
  const key = Buffer.alloc(32, 7).toString('base64')
  const encrypted = encryptBankCard('6037991234567890', key)
  assert.notEqual(encrypted.cardCiphertext, '6037991234567890')
  assert.equal(decryptBankCard(encrypted, key), '6037991234567890')
  assert.throws(() => decryptBankCard({ ...encrypted, cardAuthTag: Buffer.alloc(16).toString('base64') }, key))
})

test('server secrets are encrypted and authenticated with AES-GCM', () => {
  const key = Buffer.alloc(32, 9).toString('base64')
  const encrypted = encryptSecret('123e4567-e89b-42d3-a456-426614174000', key)
  assert.notEqual(encrypted.ciphertext, '123e4567-e89b-42d3-a456-426614174000')
  assert.equal(decryptSecret(encrypted, key), '123e4567-e89b-42d3-a456-426614174000')
  assert.throws(() => decryptSecret({ ...encrypted, authTag: Buffer.alloc(16).toString('base64') }, key))
})
