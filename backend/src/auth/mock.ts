/**
 * Mock of the ASP.NET Identity API (bearer mode + `GET /me`), for local development
 * and demos only. Loaded only when AUTH_BACKEND=mock (see ./index.ts).
 *
 * - Passwords: scrypt hashes in data/users.json, never plaintext.
 * - Tokens: HMAC-signed JSON keyed by MOCK_AUTH_SECRET (separate from the web app's
 *   SESSION_SECRET). Stateless, so login works on any instance. The web app treats them
 *   as opaque strings, as it will treat the real API's tokens.
 * - Refresh tokens are NOT single-use: the concurrency contract the real API must meet.
 * - Lockout mirrors Identity's defaults (5 failures → 5 minutes). The counter lives in
 *   this process's memory, so it is per instance and resets on restart.
 *
 * Test knobs (env): MOCK_AUTH_ACCESS_TTL_SECONDS, MOCK_AUTH_REFRESH_TTL_SECONDS,
 * MOCK_AUTH_MAX_FAILED, MOCK_AUTH_LOCKOUT_SECONDS, MOCK_AUTH_REFRESH_DELAY_MS.
 */
import { createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import usersData from '../../data/users.json'
import type { AccessTokenResponse, AuthUser, LoginResult, RefreshResult, Role } from '../types'
import type { AuthBackend } from './backend'

type MockUser = AuthUser & { emailConfirmed: boolean; passwordHash: string }

const users = usersData as MockUser[]

const secret = process.env.MOCK_AUTH_SECRET ?? ''
if (secret.length < 32) {
  throw new Error('MOCK_AUTH_SECRET must be set (at least 32 characters) when AUTH_BACKEND=mock.')
}

function envSeconds(name: string, fallback: number): number {
  const value = Number(process.env[name])
  return Number.isFinite(value) && value >= 0 ? value : fallback
}

const ACCESS_TTL_S = envSeconds('MOCK_AUTH_ACCESS_TTL_SECONDS', 60 * 60) // Identity: 1 h
const REFRESH_TTL_S = envSeconds('MOCK_AUTH_REFRESH_TTL_SECONDS', 14 * 24 * 60 * 60) // 14 days
const MAX_FAILED = envSeconds('MOCK_AUTH_MAX_FAILED', 5)
const LOCKOUT_S = envSeconds('MOCK_AUTH_LOCKOUT_SECONDS', 5 * 60)
const REFRESH_DELAY_MS = envSeconds('MOCK_AUTH_REFRESH_DELAY_MS', 0)

// --- passwords -------------------------------------------------------------

function scryptAsync(password: string, salt: Buffer, keyLength: number, N: number, r: number, p: number) {
  return new Promise<Buffer>((resolve, reject) =>
    scrypt(password, salt, keyLength, { N, r, p, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  )
}

/** Format: scrypt$N$r$p$<salt base64>$<key base64> */
async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, N, r, p, salt, key] = stored.split('$')
  if (scheme !== 'scrypt' || !salt || !key) return false
  const expected = Buffer.from(key, 'base64')
  const actual = await scryptAsync(password, Buffer.from(salt, 'base64'), expected.length, +N, +r, +p)
  return timingSafeEqual(actual, expected)
}

/** Hash checked for unknown emails, so they take as long as known ones. */
const DUMMY_HASH = users[0]?.passwordHash ?? ''

// --- tokens ----------------------------------------------------------------

type TokenPayload = { sub: string; typ: 'access' | 'refresh'; exp: number; jti: string }

function sign(body: string): string {
  return createHmac('sha256', secret).update(body).digest('base64url')
}

function issueToken(sub: string, typ: TokenPayload['typ'], ttlSeconds: number): string {
  const payload: TokenPayload = {
    sub,
    typ,
    exp: Date.now() + ttlSeconds * 1000,
    jti: randomBytes(8).toString('base64url'),
  }
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${body}.${sign(body)}`
}

function verifyToken(token: string, typ: TokenPayload['typ']): TokenPayload | null {
  const [body, signature] = token.split('.')
  if (!body || !signature) return null
  const expected = Buffer.from(sign(body))
  const actual = Buffer.from(signature)
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as TokenPayload
    return payload.typ === typ && payload.exp > Date.now() ? payload : null
  } catch {
    return null
  }
}

function issueTokens(userId: string): AccessTokenResponse {
  return {
    tokenType: 'Bearer',
    accessToken: issueToken(userId, 'access', ACCESS_TTL_S),
    expiresIn: ACCESS_TTL_S,
    refreshToken: issueToken(userId, 'refresh', REFRESH_TTL_S),
  }
}

// --- lockout ---------------------------------------------------------------

const lockouts = new Map<string, { failed: number; lockedUntil: number }>()

function findUserByEmail(email: string): MockUser | undefined {
  const normalized = email.trim().toLowerCase()
  return users.find((u) => u.email.toLowerCase() === normalized)
}

function toAuthUser({ id, email, displayName, roles, teamIds }: MockUser): AuthUser {
  return { id, email, displayName, roles: [...roles] as Role[], teamIds: [...teamIds] }
}

// --- API -------------------------------------------------------------------

export const mockAuthBackend: AuthBackend = {
  async login({ email, password }): Promise<LoginResult> {
    const user = findUserByEmail(email)
    if (!user) {
      await verifyPassword(password, DUMMY_HASH) // same timing as a known email
      return { ok: false, error: 'Failed' } // no lockout state for unknown emails
    }

    const state = lockouts.get(user.id) ?? { failed: 0, lockedUntil: 0 }
    if (state.lockedUntil > Date.now()) return { ok: false, error: 'LockedOut' }

    if (!(await verifyPassword(password, user.passwordHash))) {
      state.failed += 1
      if (state.failed >= MAX_FAILED) {
        state.failed = 0
        state.lockedUntil = Date.now() + LOCKOUT_S * 1000
        lockouts.set(user.id, state)
        return { ok: false, error: 'LockedOut' }
      }
      lockouts.set(user.id, state)
      return { ok: false, error: 'Failed' }
    }

    lockouts.delete(user.id)
    // Checked after the password, so an unconfirmed account isn't revealed to someone
    // who doesn't know its password.
    if (!user.emailConfirmed) return { ok: false, error: 'NotAllowed' }
    return { ok: true, tokens: issueTokens(user.id) }
  },

  async refresh(refreshToken): Promise<RefreshResult> {
    if (REFRESH_DELAY_MS > 0) await new Promise((resolve) => setTimeout(resolve, REFRESH_DELAY_MS))
    const payload = verifyToken(refreshToken, 'refresh')
    if (!payload || !users.some((u) => u.id === payload.sub)) return { ok: false, error: 'rejected' }
    return { ok: true, tokens: issueTokens(payload.sub) }
  },

  async getMe(accessToken) {
    const payload = verifyToken(accessToken, 'access')
    const user = payload && users.find((u) => u.id === payload.sub)
    return user ? toAuthUser(user) : null
  },
}
