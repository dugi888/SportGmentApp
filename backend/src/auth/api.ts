/**
 * The real ASP.NET Core Identity API (`MapIdentityApi` in bearer mode + `GET /me`) at
 * AUTH_API_URL. Loaded only when AUTH_BACKEND=api (see ./index.ts).
 * Not yet exercised against a running API: re-check it once the API exists.
 */
import type { AccessTokenResponse, AuthErrorDetail, AuthUser, LoginResult, RefreshResult } from '../types'
import type { AuthBackend } from './backend'
import { AuthUnavailableError } from './errors'

const baseUrl = (process.env.AUTH_API_URL ?? '').replace(/\/+$/, '')
if (!baseUrl) throw new Error('AUTH_API_URL must be set when AUTH_BACKEND=api.')

const TIMEOUT_MS = 5000
const LOGIN_ERRORS: readonly AuthErrorDetail[] = ['Failed', 'LockedOut', 'NotAllowed', 'RequiresTwoFactor']

/** Network errors, timeouts and 5xx are transient: they throw AuthUnavailableError. */
async function call(path: string, init: RequestInit): Promise<Response> {
  let response: Response
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: { Accept: 'application/json', ...init.headers },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
  } catch (error) {
    throw new AuthUnavailableError(`Request to ${path} failed`, { cause: error })
  }
  if (response.status >= 500) throw new AuthUnavailableError(`${path} answered ${response.status}`)
  return response
}

function postJson(path: string, body: unknown) {
  return call(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

export const apiAuthBackend: AuthBackend = {
  async login(request): Promise<LoginResult> {
    const response = await postJson('/login', request)
    if (response.ok) return { ok: true, tokens: (await response.json()) as AccessTokenResponse }
    const problem = (await response.json().catch(() => ({}))) as { detail?: string }
    const error = LOGIN_ERRORS.find((e) => e === problem.detail) ?? 'Failed'
    return { ok: false, error }
  },

  async refresh(refreshToken): Promise<RefreshResult> {
    const response = await postJson('/refresh', { refreshToken })
    if (response.ok) return { ok: true, tokens: (await response.json()) as AccessTokenResponse }
    return { ok: false, error: 'rejected' }
  },

  async getMe(accessToken) {
    const response = await call('/me', { headers: { Authorization: `Bearer ${accessToken}` } })
    if (response.status === 401) return null
    if (!response.ok) throw new AuthUnavailableError(`/me answered ${response.status}`)
    return (await response.json()) as AuthUser
  },
}
