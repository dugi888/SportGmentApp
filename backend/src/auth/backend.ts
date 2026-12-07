import type { AuthUser, LoginRequest, LoginResult, RefreshResult } from '../types'

/**
 * What the web app needs from the identity provider. `mock.ts` and `api.ts`
 * implement it with the same behaviour, so switching is one env change.
 * Transient failures throw `AuthUnavailableError`; definitive answers are returned.
 */
export interface AuthBackend {
  /** `POST /login` (bearer mode). */
  login(request: LoginRequest): Promise<LoginResult>
  /** `POST /refresh`. Must be safe to call concurrently with the same token. */
  refresh(refreshToken: string): Promise<RefreshResult>
  /** `GET /me`. `null` when the access token is rejected (401). */
  getMe(accessToken: string): Promise<AuthUser | null>
}
