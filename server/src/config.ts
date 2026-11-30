import 'dotenv/config'
import { z } from 'zod'

const configSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  JWT_ACCESS_SECRET: z.string().min(32),
  OTP_PEPPER: z.string().min(32),
  ACCESS_TOKEN_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(90).default(30),
  OTP_TTL_MINUTES: z.coerce.number().int().min(1).max(10).default(2),
  OTP_RESEND_SECONDS: z.coerce.number().int().min(30).max(300).default(60),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
  EMAIL_DRIVER: z.enum(['disabled', 'resend']).default('disabled'),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().trim().optional().default(''),
  SMS_DRIVER: z.enum(['disabled', 'console', 'melipayamak']).default('disabled'),
  MELIPAYAMAK_API_USERNAME: z.string().optional().default(''),
  MELIPAYAMAK_API_PASSWORD: z.string().optional().default(''),
  MELIPAYAMAK_SENDER: z.string().optional().default(''),
  MELIPAYAMAK_BODY_ID: z.string().optional().default(''),
  ZARINPAL_MERCHANT_ID: z.string().optional().default(''),
  ZARINPAL_API_BASE_URL: z.string().url().default('https://payment.zarinpal.com/pg/v4/payment'),
  ZARINPAL_START_PAY_BASE_URL: z.string().url().default('https://payment.zarinpal.com/pg/StartPay'),
  PUBLIC_APP_URL: z.string().url(),
  API_PUBLIC_URL: z.string().url(),
  CORS_ORIGINS: z.string().default('http://localhost:5173'),
  UPLOAD_DIR: z.string().min(1).default('./data/uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().int().min(1).max(50).default(10),
  BANK_DATA_ENCRYPTION_KEY: z.string().optional().default(''),
  BOOTSTRAP_ADMIN_PHONE: z.string().optional().default(''),
  BOOTSTRAP_ADMIN_EMAIL: z.string().trim().email().max(254).or(z.literal('')).default(''),
})

export type AppConfig = {
  nodeEnv: 'development' | 'test' | 'production'
  databaseUrl: string
  port: number
  jwtAccessSecret: string
  otpPepper: string
  accessTokenMinutes: number
  refreshTokenDays: number
  otpTtlMinutes: number
  otpResendSeconds: number
  otpMaxAttempts: number
  emailDriver: 'disabled' | 'resend'
  resendApiKey: string
  emailFrom: string
  smsDriver: 'disabled' | 'console' | 'melipayamak'
  melipayamakUsername: string
  melipayamakPassword: string
  melipayamakSender: string
  melipayamakBodyId: string
  zarinpalMerchantId: string
  zarinpalApiBaseUrl: string
  zarinpalStartPayBaseUrl: string
  publicAppUrl: string
  apiPublicUrl: string
  corsOrigins: string[]
  uploadDir: string
  maxFileSizeBytes: number
  bankDataEncryptionKey: string
  bootstrapAdminPhone: string
  bootstrapAdminEmail: string
}

export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = configSchema.parse(source)
  if (parsed.EMAIL_DRIVER === 'resend' && (!parsed.RESEND_API_KEY || !parsed.EMAIL_FROM)) {
    throw new Error('RESEND_API_KEY and EMAIL_FROM are required when EMAIL_DRIVER=resend.')
  }
  if (parsed.NODE_ENV === 'production' && parsed.SMS_DRIVER === 'console') {
    throw new Error('SMS_DRIVER=console is not allowed in production.')
  }
  if (parsed.SMS_DRIVER === 'melipayamak'
    && (!parsed.MELIPAYAMAK_API_USERNAME || !parsed.MELIPAYAMAK_API_PASSWORD
      || (!parsed.MELIPAYAMAK_SENDER && !parsed.MELIPAYAMAK_BODY_ID))) {
    throw new Error('MelliPayamak credentials and a sender number or pattern ID are required.')
  }
  if (parsed.ZARINPAL_MERCHANT_ID && !z.string().uuid().safeParse(parsed.ZARINPAL_MERCHANT_ID).success) {
    throw new Error('ZARINPAL_MERCHANT_ID must be a UUID.')
  }

  return {
    nodeEnv: parsed.NODE_ENV,
    databaseUrl: parsed.DATABASE_URL,
    port: parsed.PORT,
    jwtAccessSecret: parsed.JWT_ACCESS_SECRET,
    otpPepper: parsed.OTP_PEPPER,
    accessTokenMinutes: parsed.ACCESS_TOKEN_MINUTES,
    refreshTokenDays: parsed.REFRESH_TOKEN_DAYS,
    otpTtlMinutes: parsed.OTP_TTL_MINUTES,
    otpResendSeconds: parsed.OTP_RESEND_SECONDS,
    otpMaxAttempts: parsed.OTP_MAX_ATTEMPTS,
    emailDriver: parsed.EMAIL_DRIVER,
    resendApiKey: parsed.RESEND_API_KEY,
    emailFrom: parsed.EMAIL_FROM,
    smsDriver: parsed.SMS_DRIVER,
    melipayamakUsername: parsed.MELIPAYAMAK_API_USERNAME,
    melipayamakPassword: parsed.MELIPAYAMAK_API_PASSWORD,
    melipayamakSender: parsed.MELIPAYAMAK_SENDER,
    melipayamakBodyId: parsed.MELIPAYAMAK_BODY_ID,
    zarinpalMerchantId: parsed.ZARINPAL_MERCHANT_ID,
    zarinpalApiBaseUrl: parsed.ZARINPAL_API_BASE_URL,
    zarinpalStartPayBaseUrl: parsed.ZARINPAL_START_PAY_BASE_URL,
    publicAppUrl: parsed.PUBLIC_APP_URL,
    apiPublicUrl: parsed.API_PUBLIC_URL,
    corsOrigins: parsed.CORS_ORIGINS.split(',').map((origin) => origin.trim()).filter(Boolean),
    uploadDir: parsed.UPLOAD_DIR,
    maxFileSizeBytes: parsed.MAX_FILE_SIZE_MB * 1024 * 1024,
    bankDataEncryptionKey: parsed.BANK_DATA_ENCRYPTION_KEY,
    bootstrapAdminPhone: parsed.BOOTSTRAP_ADMIN_PHONE,
    bootstrapAdminEmail: parsed.BOOTSTRAP_ADMIN_EMAIL.toLowerCase(),
  }
}
