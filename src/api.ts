export type AccountRole = 'CUSTOMER' | 'OPERATOR' | 'ADMIN'

export type AccountUser = {
  id: string
  role: AccountRole
  fullName: string | null
  phone: string | null
  email: string | null
}

export type AuthSession = {
  accessToken: string
  tokenType: 'Bearer'
  expiresIn: number
  user: AccountUser
}

export type OtpChallenge = {
  challengeId: string
  expiresAt: string
  resendAfterSeconds: number
}

export type LoginContactType = 'phone' | 'email'

export type RegistrationProfile = {
  fullName: string
  phone: string
  email?: string
  nationalCode?: string
  birthDate?: string
  gender?: 'FEMALE' | 'MALE' | 'UNDISCLOSED'
  address?: string
  postalCode?: string
}

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string

  constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
  }
}

let accessToken: string | null = null
let refreshInFlight: Promise<AuthSession | null> | null = null

export function clearAccessToken() {
  accessToken = null
}

async function errorFromResponse(response: Response) {
  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text) as unknown
    } catch {
      payload = null
    }
  }

  const error = typeof payload === 'object' && payload !== null && 'error' in payload
    ? payload.error
    : null
  const message = typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string'
    ? error.message
    : `درخواست با خطای ${response.status} انجام نشد.`
  const code = typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
    ? error.code
    : 'REQUEST_FAILED'
  return new ApiRequestError(message, response.status, code)
}

async function send(path: string, init: RequestInit) {
  const headers = new Headers(init.headers)
  headers.set('Accept', 'application/json')
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`)
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  return fetch(`/api${path}`, {
    ...init,
    credentials: 'same-origin',
    headers,
  })
}

export async function refreshAuthSession(): Promise<AuthSession | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const response = await send('/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({}),
      })
      if (response.status === 401) {
        clearAccessToken()
        return null
      }
      if (!response.ok) throw await errorFromResponse(response)

      const session = await response.json() as AuthSession
      accessToken = session.accessToken
      return session
    })()
  }

  try {
    return await refreshInFlight
  } finally {
    refreshInFlight = null
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response = await send(path, init)
  const canRefresh = path !== '/auth/refresh' && !path.startsWith('/auth/otp/')
  if (response.status === 401 && canRefresh) {
    const session = await refreshAuthSession()
    if (session) response = await send(path, init)
  }
  if (!response.ok) throw await errorFromResponse(response)
  if (response.status === 204) return undefined as T
  return await response.json() as T
}

export async function apiRequestBlob(path: string, init: RequestInit = {}): Promise<Blob> {
  let response = await send(path, init)
  const canRefresh = path !== '/auth/refresh' && !path.startsWith('/auth/otp/')
  if (response.status === 401 && canRefresh) {
    const session = await refreshAuthSession()
    if (session) response = await send(path, init)
  }
  if (!response.ok) throw await errorFromResponse(response)
  return response.blob()
}

function loginContactPayload(contact: string, type: LoginContactType) {
  return type === 'email' ? { email: contact } : { phone: contact }
}

export function requestLoginOtp(contact: string, type: LoginContactType = 'phone') {
  return apiRequest<OtpChallenge>('/auth/otp/request', {
    method: 'POST',
    body: JSON.stringify(loginContactPayload(contact, type)),
  })
}

export function requestRegistrationOtp(profile: RegistrationProfile) {
  return apiRequest<OtpChallenge>('/auth/otp/register', {
    method: 'POST',
    body: JSON.stringify(profile),
  })
}

export async function verifyLoginOtp(contact: string, challengeId: string, code: string, type: LoginContactType = 'phone') {
  const session = await apiRequest<AuthSession>('/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ ...loginContactPayload(contact, type), challengeId, code }),
  })
  accessToken = session.accessToken
  return session
}

export async function verifyRegistrationOtp(profile: RegistrationProfile, challengeId: string, code: string) {
  const session = await apiRequest<AuthSession>('/auth/otp/verify', {
    method: 'POST',
    body: JSON.stringify({ ...profile, challengeId, code, purpose: 'registration' }),
  })
  accessToken = session.accessToken
  return session
}

export async function logoutFromApi() {
  try {
    await apiRequest<void>('/auth/logout', { method: 'POST' })
  } finally {
    clearAccessToken()
  }
}
