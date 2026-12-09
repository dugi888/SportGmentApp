import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * Upload tokens: proof that this browser prepared this upload. HMAC-SHA256 over a JSON
 * payload, `base64url(payload).base64url(mac)`. The upload routes also check the live
 * session; the token alone never authorizes (review point 1).
 */
export type UploadTokenPayload = {
  /** The pending upload's id. */
  id: string
  userId: string
  teamId: string
  folderId: string
  videoBytes: number
  thumbnailBytes: number
  /** Expiry, ms since the epoch. */
  exp: number
}

const mac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('base64url')

export function signUploadToken(payload: UploadTokenPayload, secret: string): string {
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url')
  return `${data}.${mac(secret, data)}`
}

export type TokenCheck = { ok: true; payload: UploadTokenPayload } | { ok: false; reason: 'malformed' | 'signature' | 'expired' }

export function verifyUploadToken(token: string, secret: string, now = Date.now()): TokenCheck {
  const [data, signature, extra] = token.split('.')
  if (!data || !signature || extra !== undefined) return { ok: false, reason: 'malformed' }
  const expected = Buffer.from(mac(secret, data))
  const given = Buffer.from(signature)
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: 'signature' }
  let payload: UploadTokenPayload
  try {
    payload = JSON.parse(Buffer.from(data, 'base64url').toString('utf8'))
  } catch {
    return { ok: false, reason: 'malformed' }
  }
  if (typeof payload.exp !== 'number' || payload.exp <= now) return { ok: false, reason: 'expired' }
  return { ok: true, payload }
}
