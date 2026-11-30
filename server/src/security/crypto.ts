import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { AppError } from '../errors.js'

export function hashRefreshToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function hashOtp(pepper: string, challengeId: string, identifier: string, code: string) {
  return createHmac('sha256', pepper).update(`${challengeId}:${identifier}:${code}`).digest('hex')
}

export function safeEqualHex(left: string, right: string) {
  if (!/^[\da-f]{64}$/i.test(left) || !/^[\da-f]{64}$/i.test(right)) return false
  const leftBuffer = Buffer.from(left, 'hex')
  const rightBuffer = Buffer.from(right, 'hex')
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
}

export function generateRefreshToken() {
  return randomBytes(48).toString('base64url')
}

export function encryptBankCard(value: string, keyBase64: string) {
  const key = Buffer.from(keyBase64, 'base64')
  if (key.length !== 32) throw new AppError(503, 'BANK_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات کارت بانکی روی سرور تنظیم نشده است.')
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return {
    cardCiphertext: ciphertext.toString('base64'),
    cardIv: iv.toString('base64'),
    cardAuthTag: cipher.getAuthTag().toString('base64'),
  }
}

export function decryptBankCard(value: {
  cardCiphertext: string
  cardIv: string
  cardAuthTag: string
}, keyBase64: string) {
  const key = Buffer.from(keyBase64, 'base64')
  if (key.length !== 32) throw new AppError(503, 'BANK_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات کارت بانکی روی سرور تنظیم نشده است.')
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.cardIv, 'base64'))
  decipher.setAuthTag(Buffer.from(value.cardAuthTag, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(value.cardCiphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8')
}
