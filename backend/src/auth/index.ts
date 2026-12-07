/**
 * Picks the identity provider from `AUTH_BACKEND` (required, no default, no fallback):
 * - `mock`: ./mock.ts, demo accounts for local development and demos
 * - `api`:  ./api.ts, the ASP.NET Core Identity API at `AUTH_API_URL`
 * The module that isn't selected is never loaded, so mock credentials can't act as a
 * fallback for the real API. Configuration is read on first use (not at import time),
 * so `next build` doesn't need runtime secrets; the web app checks it at startup.
 */
import type { AuthUser, LoginRequest, LoginResult, RefreshResult } from '../types'
import type { AuthBackend } from './backend'

export { AuthUnavailableError } from './errors'
export type { AuthBackend } from './backend'

export type AuthBackendKind = 'mock' | 'api'

export function authBackendKind(): AuthBackendKind {
  const kind = process.env.AUTH_BACKEND
  if (kind !== 'mock' && kind !== 'api') {
    throw new Error('AUTH_BACKEND must be set to "mock" or "api" (see apps/web/.env.example).')
  }
  return kind
}

/** Throws a descriptive error if the selected backend is not fully configured. */
export function assertAuthConfig(): void {
  const kind = authBackendKind()
  if (kind === 'mock') {
    if ((process.env.MOCK_AUTH_SECRET ?? '').length < 32) {
      throw new Error('MOCK_AUTH_SECRET must be set (at least 32 characters) when AUTH_BACKEND=mock.')
    }
  } else if (!process.env.AUTH_API_URL) {
    throw new Error('AUTH_API_URL must be set when AUTH_BACKEND=api.')
  }
}

let selected: Promise<AuthBackend> | undefined

function backend(): Promise<AuthBackend> {
  selected ??= (async () => {
    assertAuthConfig()
    return authBackendKind() === 'mock'
      ? (await import('./mock')).mockAuthBackend
      : (await import('./api')).apiAuthBackend
  })()
  return selected
}

export async function login(request: LoginRequest): Promise<LoginResult> {
  return (await backend()).login(request)
}

export async function refresh(refreshToken: string): Promise<RefreshResult> {
  return (await backend()).refresh(refreshToken)
}

export async function getMe(accessToken: string): Promise<AuthUser | null> {
  return (await backend()).getMe(accessToken)
}
