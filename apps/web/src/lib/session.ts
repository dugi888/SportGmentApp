import 'server-only'
import { sealData, unsealData } from 'iron-session'

/**
 * The session cookie: the API's token pair sealed (encrypted + signed) with
 * SESSION_SECRET by iron-session. Stateless: there is no session store.
 * Used by the DAL (lib/auth.ts), the login/logout actions and proxy.ts.
 * Never send a SessionData to the client: it holds the tokens.
 */
export type SessionData = {
  userId: string
  accessToken: string
  refreshToken: string
  /** Epoch ms when the access token expires. */
  accessExpiresAt: number
  /** "Remember me": persistent cookie instead of a browser-session cookie. */
  rememberMe: boolean
}

const isProduction = process.env.NODE_ENV === 'production'

/** `__Host-` forces Secure, Path=/ and no Domain (production only: it needs https or localhost). */
export const SESSION_COOKIE = isProduction ? '__Host-sg_session' : 'sg_session'

/** The refresh token's lifetime (Identity default: 14 days). */
const SESSION_TTL_SECONDS = 14 * 24 * 60 * 60

/** Refresh the access token when it expires within this window. */
export const REFRESH_WINDOW_MS = 5 * 60 * 1000

function password(): string {
  const secret = process.env.SESSION_SECRET ?? ''
  if (secret.length < 32) {
    throw new Error('SESSION_SECRET must be set (at least 32 characters, see apps/web/.env.example).')
  }
  return secret
}

export function sessionFromTokens(
  userId: string,
  tokens: { accessToken: string; refreshToken: string; expiresIn: number },
  rememberMe: boolean,
): SessionData {
  return {
    userId,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    accessExpiresAt: Date.now() + tokens.expiresIn * 1000,
    rememberMe,
  }
}

export function sealSession(session: SessionData): Promise<string> {
  return sealData(session, { password: password(), ttl: SESSION_TTL_SECONDS })
}

/** `null` for a missing, tampered, expired or foreign cookie. */
export async function unsealSession(value: string | undefined): Promise<SessionData | null> {
  if (!value) return null
  try {
    const data = await unsealData<Partial<SessionData>>(value, {
      password: password(),
      ttl: SESSION_TTL_SECONDS,
    })
    return data.userId && data.accessToken && data.refreshToken ? (data as SessionData) : null
  } catch {
    return null
  }
}

export function sessionCookieOptions(rememberMe: boolean) {
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'lax' as const,
    path: '/',
    // Without maxAge it is a session cookie, cleared when the browser closes.
    ...(rememberMe ? { maxAge: SESSION_TTL_SECONDS } : {}),
  }
}

/**
 * Options that delete the cookie. A plain `delete(name)` is not enough: the browser
 * ignores a `__Host-` Set-Cookie without Secure and Path=/.
 */
export function clearedSessionCookieOptions() {
  return { ...sessionCookieOptions(false), maxAge: 0 }
}
