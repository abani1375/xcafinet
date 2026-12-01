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

export type EncryptedSecret = {
  ciphertext: string
  iv: string
  authTag: string
}

function getEncryptionKey(keyBase64: string, code: string, message: string) {
  const key = Buffer.from(keyBase64, 'base64')
  if (key.length !== 32) throw new AppError(503, code, message)
  return key
}

function encryptValue(value: string, keyBase64: string, code: string, message: string): EncryptedSecret {
  const key = getEncryptionKey(keyBase64, code, message)
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return {
    ciphertext: ciphertext.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  }
}

function decryptValue(value: EncryptedSecret, keyBase64: string, code: string, message: string) {
  const key = getEncryptionKey(keyBase64, code, message)
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64'))
  decipher.setAuthTag(Buffer.from(value.authTag, 'base64'))
  return Buffer.concat([
    decipher.update(Buffer.from(value.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8')
}

export function encryptSecret(value: string, keyBase64: string) {
  return encryptValue(value, keyBase64, 'PAYMENT_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات محرمانهٔ درگاه روی سرور تنظیم نشده است.')
}

export function decryptSecret(value: EncryptedSecret, keyBase64: string) {
  return decryptValue(value, keyBase64, 'PAYMENT_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات محرمانهٔ درگاه روی سرور تنظیم نشده است.')
}

export function encryptPrivateSetting(value: string, keyBase64: string) {
  return encryptValue(value, keyBase64, 'MESSAGING_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات محرمانهٔ پیامک و ایمیل روی سرور تنظیم نشده است.')
}

export function decryptPrivateSetting(value: EncryptedSecret, keyBase64: string) {
  return decryptValue(value, keyBase64, 'MESSAGING_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات محرمانهٔ پیامک و ایمیل روی سرور تنظیم نشده است.')
}

export function encryptBankCard(value: string, keyBase64: string) {
  const encrypted = encryptValue(value, keyBase64, 'BANK_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات کارت بانکی روی سرور تنظیم نشده است.')
  return {
    cardCiphertext: encrypted.ciphertext,
    cardIv: encrypted.iv,
    cardAuthTag: encrypted.authTag,
  }
}

export function decryptBankCard(value: {
  cardCiphertext: string
  cardIv: string
  cardAuthTag: string
}, keyBase64: string) {
  return decryptValue({
    ciphertext: value.cardCiphertext,
    iv: value.cardIv,
    authTag: value.cardAuthTag,
  }, keyBase64, 'BANK_ENCRYPTION_NOT_CONFIGURED', 'رمزگذاری اطلاعات کارت بانکی روی سرور تنظیم نشده است.')
}
