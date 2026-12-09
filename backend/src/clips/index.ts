/**
 * Clip storage, chosen by `CLIP_STORAGE` (required, no default, like AUTH_BACKEND):
 * - `disk`: files and an index in `CLIP_STORAGE_DIR` (an absolute path), see ./disk.ts
 * - `none`: no storage (read-only hosting); the pages say so
 * Configuration is read on first use, so `next build` needs none of it; the web app
 * checks it at startup (instrumentation.ts).
 */
import { isAbsolute } from 'node:path'
import type { ClipLimits, ClipStore } from './types'

export * from './errors'
export type * from './types'
export { parseRange, type RangeResult } from './range'
export { signUploadToken, verifyUploadToken, type UploadTokenPayload } from './token'

export type ClipStorageKind = 'disk' | 'none'

export function clipStorageKind(): ClipStorageKind {
  const kind = process.env.CLIP_STORAGE
  if (kind !== 'disk' && kind !== 'none') {
    throw new Error('CLIP_STORAGE must be set to "disk" or "none" (see apps/web/.env.example).')
  }
  return kind
}

const MB = 1_000_000

function positive(name: string, fallback: number): number {
  const raw = process.env[name]
  if (raw === undefined || raw === '') return fallback
  const value = Number(raw)
  if (!Number.isFinite(value) || value <= 0) throw new Error(`${name} must be a positive number.`)
  return value
}

/** Limits from the spike's measurements (see the plan); each can be overridden. */
export function clipLimits(): ClipLimits {
  return {
    maxSeconds: positive('CLIP_MAX_SECONDS', 60),
    maxBytes: positive('CLIP_MAX_BYTES', 100 * MB),
    maxThumbnailBytes: positive('CLIP_THUMBNAIL_MAX_BYTES', 1 * MB),
    maxStorageBytes: positive('CLIP_STORAGE_MAX_BYTES', 20_000 * MB),
  }
}

/** The secret that signs upload tokens. */
export function clipUploadSecret(): string {
  const secret = process.env.CLIP_UPLOAD_SECRET ?? ''
  if (secret.length < 32) throw new Error('CLIP_UPLOAD_SECRET must be set (at least 32 characters).')
  return secret
}

/** Throws a descriptive error if clip storage isn't fully configured or usable. */
export async function assertClipStorageConfig(): Promise<void> {
  const kind = clipStorageKind()
  clipLimits()
  if (kind === 'none') return
  clipUploadSecret()
  const dir = process.env.CLIP_STORAGE_DIR ?? ''
  if (!isAbsolute(dir)) throw new Error('CLIP_STORAGE_DIR must be an absolute path when CLIP_STORAGE=disk.')
  const { assertWritableDir } = await import('./disk')
  await assertWritableDir(dir)
}

let selected: Promise<ClipStore> | undefined

/** The configured store (created once per server process). */
export function getClipStore(): Promise<ClipStore> {
  selected ??= (async () => {
    const limits = clipLimits()
    if (clipStorageKind() === 'none') return (await import('./none')).noneClipStore(limits)
    const { DiskClipStore } = await import('./disk')
    return new DiskClipStore({ dir: process.env.CLIP_STORAGE_DIR ?? '', limits })
  })()
  selected.catch(() => {
    selected = undefined
  })
  return selected
}
