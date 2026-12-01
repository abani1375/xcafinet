import { UserRole, Prisma } from '@prisma/client'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { AppConfig } from '../config.js'
import { badRequest, serviceUnavailable } from '../errors.js'
import { decryptPrivateSetting, encryptPrivateSetting, type EncryptedSecret } from '../security/crypto.js'
import type { EmailMessagingSettings, EmailProviderId } from '../providers/email.js'
import type { SmsMessagingSettings, SmsProviderId } from '../providers/sms.js'

const messagingSettingKey = 'auth.messaging'
const encryptedSecretSchema = z.object({
  ciphertext: z.string(),
  iv: z.string(),
  authTag: z.string(),
}).strict()
const senderAddressSchema = z.string().trim().max(254).refine((value) => {
  const address = /<([^<>]+)>$/.exec(value)?.[1] ?? value
  return z.email().safeParse(address).success
})
const smsProviderSchema = z.enum(['disabled', 'melipayamak', 'kavenegar', 'smsir', 'ippanel', 'ghasedak'])
const emailProviderSchema = z.enum(['disabled', 'resend', 'smtp'])
const credentialsSchema = z.record(z.string(), z.string().max(1000))
const storedMessagingSchema = z.object({
  version: z.literal(1),
  sms: z.object({
    provider: smsProviderSchema,
    enabled: z.boolean(),
    credentials: encryptedSecretSchema,
  }).strict(),
  email: z.object({
    provider: emailProviderSchema,
    enabled: z.boolean(),
    credentials: encryptedSecretSchema,
  }).strict(),
}).strict()

const requestSchema = z.object({
  sms: z.object({
    provider: smsProviderSchema,
    enabled: z.boolean(),
    credentials: credentialsSchema,
  }).strict(),
  email: z.object({
    provider: emailProviderSchema,
    enabled: z.boolean(),
    credentials: credentialsSchema,
  }).strict(),
}).strict()

type ChannelSettings<Provider extends string> = {
  provider: Provider
  enabled: boolean
  credentials: Record<string, string>
}
type MessagingSettings = {
  sms: ChannelSettings<SmsProviderId>
  email: ChannelSettings<EmailProviderId>
}

const smsCredentialSchemas: Record<SmsProviderId, z.ZodTypeAny> = {
  disabled: z.object({}).strict(),
  melipayamak: z.object({
    username: z.string().trim().max(200).optional(),
    password: z.string().max(500).optional(),
    sender: z.string().trim().max(100).optional(),
    bodyId: z.string().trim().max(100).optional(),
  }).strict(),
  kavenegar: z.object({
    apiKey: z.string().trim().max(500).optional(),
    template: z.string().trim().max(100).optional(),
  }).strict(),
  smsir: z.object({
    apiKey: z.string().trim().max(500).optional(),
    templateId: z.string().trim().max(30).optional(),
    parameterName: z.string().trim().max(100).optional(),
  }).strict(),
  ippanel: z.object({
    apiKey: z.string().trim().max(500).optional(),
    sender: z.string().trim().max(100).optional(),
    patternCode: z.string().trim().max(100).optional(),
    parameterName: z.string().trim().max(100).optional(),
  }).strict(),
  ghasedak: z.object({
    apiKey: z.string().trim().max(500).optional(),
    template: z.string().trim().max(100).optional(),
    type: z.string().trim().max(20).optional(),
  }).strict(),
}

const emailCredentialSchemas: Record<EmailProviderId, z.ZodTypeAny> = {
  disabled: z.object({}).strict(),
  resend: z.object({
    apiKey: z.string().trim().max(500).optional(),
    from: senderAddressSchema.optional(),
  }).strict(),
  smtp: z.object({
    host: z.string().trim().max(255).optional(),
    port: z.string().trim().max(5).optional(),
    secure: z.enum(['true', 'false']).optional(),
    username: z.string().trim().max(254).optional(),
    password: z.string().max(500).optional(),
    from: senderAddressSchema.optional(),
  }).strict(),
}

const secretFields: Record<SmsProviderId | EmailProviderId, string[]> = {
  disabled: [],
  melipayamak: ['username', 'password'],
  kavenegar: ['apiKey'],
  smsir: ['apiKey'],
  ippanel: ['apiKey'],
  ghasedak: ['apiKey'],
  resend: ['apiKey'],
  smtp: ['username', 'password'],
}

function parseCredentials(provider: SmsProviderId | EmailProviderId, value: Record<string, string>) {
  const schema = provider === 'resend' || provider === 'smtp'
    ? emailCredentialSchemas[provider]
    : smsCredentialSchemas[provider]
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw badRequest('اطلاعات اتصال سرویس انتخاب‌شده معتبر نیست.')
  const credentials = credentialsSchema.safeParse(parsed.data)
  if (!credentials.success) throw badRequest('اطلاعات اتصال سرویس انتخاب‌شده معتبر نیست.')
  return credentials.data
}

function isConfigured(provider: SmsProviderId | EmailProviderId, enabled: boolean, credentials: Record<string, string>) {
  if (!enabled || provider === 'disabled') return false
  switch (provider) {
    case 'melipayamak':
      return Boolean(credentials.username && credentials.password && (credentials.bodyId || credentials.sender))
    case 'kavenegar':
      return Boolean(credentials.apiKey && credentials.template)
    case 'smsir':
      return Boolean(credentials.apiKey && /^\d+$/.test(credentials.templateId ?? ''))
    case 'ippanel':
      return Boolean(credentials.apiKey && credentials.sender && credentials.patternCode)
    case 'ghasedak':
      return Boolean(credentials.apiKey && credentials.template && credentials.type)
    case 'resend':
      return Boolean(credentials.apiKey && credentials.from)
    case 'smtp':
      return Boolean(
        credentials.host
        && credentials.port
        && Number(credentials.port) >= 1
        && Number(credentials.port) <= 65535
        && credentials.secure
        && credentials.username
        && credentials.password
        && credentials.from,
      )
  }
}

function validateEnabledSettings(settings: MessagingSettings) {
  if (settings.sms.enabled && !isConfigured(settings.sms.provider, true, settings.sms.credentials)) {
    throw badRequest('برای فعال‌کردن پیامک، همهٔ اطلاعات لازم سرویس انتخاب‌شده را وارد کنید.', 'SMS_CREDENTIALS_REQUIRED')
  }
  if (settings.email.enabled && !isConfigured(settings.email.provider, true, settings.email.credentials)) {
    throw badRequest('برای فعال‌کردن ایمیل، همهٔ اطلاعات لازم سرویس انتخاب‌شده را وارد کنید.', 'EMAIL_CREDENTIALS_REQUIRED')
  }
  if ((settings.sms.provider === 'disabled' && settings.sms.enabled)
    || (settings.email.provider === 'disabled' && settings.email.enabled)) {
    throw badRequest('برای سرویس غیرفعال، امکان فعال‌سازی وجود ندارد.')
  }
}

function parseStoredCredentials(value: string, provider: SmsProviderId | EmailProviderId) {
  let decoded: unknown
  try {
    decoded = JSON.parse(value)
  } catch {
    throw serviceUnavailable('تنظیمات سرویس پیامک یا ایمیل معتبر نیست.', 'MESSAGING_CONFIGURATION_INVALID')
  }
  const parsed = credentialsSchema.safeParse(decoded)
  if (!parsed.success) throw serviceUnavailable('تنظیمات سرویس پیامک یا ایمیل معتبر نیست.', 'MESSAGING_CONFIGURATION_INVALID')
  try {
    return parseCredentials(provider, parsed.data)
  } catch {
    throw serviceUnavailable('تنظیمات سرویس پیامک یا ایمیل معتبر نیست.', 'MESSAGING_CONFIGURATION_INVALID')
  }
}

export async function loadStoredMessagingSettings(app: FastifyInstance, config: AppConfig): Promise<MessagingSettings | null> {
  const setting = await app.prisma.adminSetting.findUnique({
    where: { key: messagingSettingKey },
    select: { value: true },
  })
  if (!setting) return null

  const stored = storedMessagingSchema.safeParse(setting.value)
  if (!stored.success) throw serviceUnavailable('تنظیمات سرویس پیامک یا ایمیل معتبر نیست.', 'MESSAGING_CONFIGURATION_INVALID')
  const decrypt = (secret: EncryptedSecret, provider: SmsProviderId | EmailProviderId) => (
    parseStoredCredentials(decryptPrivateSetting(secret, config.bankDataEncryptionKey), provider)
  )
  return {
    sms: {
      provider: stored.data.sms.provider,
      enabled: stored.data.sms.enabled,
      credentials: decrypt(stored.data.sms.credentials, stored.data.sms.provider),
    },
    email: {
      provider: stored.data.email.provider,
      enabled: stored.data.email.enabled,
      credentials: decrypt(stored.data.email.credentials, stored.data.email.provider),
    },
  }
}

function legacyMessagingSettings(config: AppConfig): MessagingSettings {
  const sms: MessagingSettings['sms'] = config.smsDriver === 'melipayamak'
    ? {
      provider: 'melipayamak',
      enabled: true,
      credentials: {
        username: config.melipayamakUsername,
        password: config.melipayamakPassword,
        sender: config.melipayamakSender,
        bodyId: config.melipayamakBodyId,
      },
    }
    : { provider: 'disabled', enabled: false, credentials: {} }
  const email: MessagingSettings['email'] = config.emailDriver === 'resend'
    ? {
      provider: 'resend',
      enabled: true,
      credentials: { apiKey: config.resendApiKey, from: config.emailFrom },
    }
    : { provider: 'disabled', enabled: false, credentials: {} }
  return { sms, email }
}

function publicChannel<Provider extends SmsProviderId | EmailProviderId>(settings: ChannelSettings<Provider>) {
  const hidden = new Set(secretFields[settings.provider])
  const credentials = Object.fromEntries(
    Object.entries(settings.credentials).filter(([name]) => !hidden.has(name)),
  )
  const configuredSecrets = Object.fromEntries(
    secretFields[settings.provider].map((name) => [name, Boolean(settings.credentials[name])]),
  )
  return {
    provider: settings.provider,
    enabled: settings.enabled,
    configured: isConfigured(settings.provider, settings.enabled, settings.credentials),
    credentials,
    configuredSecrets,
  }
}

export function publicMessagingSettings(settings: MessagingSettings) {
  return { sms: publicChannel(settings.sms), email: publicChannel(settings.email) }
}

export async function getPublicMessagingSettings(app: FastifyInstance, config: AppConfig) {
  const stored = await loadStoredMessagingSettings(app, config)
  return publicMessagingSettings(stored ?? legacyMessagingSettings(config))
}

function mergeCredentials(
  provider: SmsProviderId | EmailProviderId,
  requested: Record<string, string>,
  current: ChannelSettings<SmsProviderId | EmailProviderId>,
) {
  const merged = { ...requested }
  if (provider === current.provider) {
    for (const field of secretFields[provider]) {
      if (!merged[field]) {
        const existing = current.credentials[field]
        if (existing) merged[field] = existing
      }
    }
  }
  return parseCredentials(provider, merged)
}

export function registerMessagingSettingsRoutes(app: FastifyInstance, config: AppConfig) {
  app.get('/api/admin/messaging-settings', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async () => {
    return getPublicMessagingSettings(app, config)
  })

  app.put('/api/admin/messaging-settings', {
    preHandler: [app.authenticate, app.authorize([UserRole.ADMIN])],
  }, async (request) => {
    const body = requestSchema.parse(request.body)
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 20_000) {
      throw badRequest('حجم تنظیمات سرویس پیامک یا ایمیل بیشتر از حد مجاز است.')
    }
    const current = await loadStoredMessagingSettings(app, config) ?? legacyMessagingSettings(config)
    const settings: MessagingSettings = {
      sms: {
        provider: body.sms.provider,
        enabled: body.sms.enabled,
        credentials: mergeCredentials(body.sms.provider, body.sms.credentials, current.sms),
      },
      email: {
        provider: body.email.provider,
        enabled: body.email.enabled,
        credentials: mergeCredentials(body.email.provider, body.email.credentials, current.email),
      },
    }
    validateEnabledSettings(settings)

    const value = {
      version: 1,
      sms: {
        provider: settings.sms.provider,
        enabled: settings.sms.enabled,
        credentials: encryptPrivateSetting(JSON.stringify(settings.sms.credentials), config.bankDataEncryptionKey),
      },
      email: {
        provider: settings.email.provider,
        enabled: settings.email.enabled,
        credentials: encryptPrivateSetting(JSON.stringify(settings.email.credentials), config.bankDataEncryptionKey),
      },
    }
    await app.prisma.adminSetting.upsert({
      where: { key: messagingSettingKey },
      create: { key: messagingSettingKey, value: value as Prisma.InputJsonValue },
      update: { value: value as Prisma.InputJsonValue },
    })
    return publicMessagingSettings(settings)
  })
}
