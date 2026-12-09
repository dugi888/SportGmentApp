import 'server-only'
import { type PolicyUser, filterReadable } from '@sportgment/backend'
import {
  ClipError,
  type ClipFolder,
  type ClipLimits,
  type ClipStore,
  type PendingUpload,
  type VideoClip,
  clipUploadSecret,
  getClipStore,
  verifyUploadToken,
} from '@sportgment/backend/clips'
import { authorize } from './auth'

/**
 * Video clips on the server: loaders per viewer, the upload checks and error responses.
 * Plan: docu/plans/202612091703-video-clips.md. Never call these inside `'use cache'`:
 * the results depend on the viewer.
 */

export type { ClipFolder, ClipLimits, VideoClip }

export function clipStore(): Promise<ClipStore> {
  return getClipStore()
}

/** What the library and the cutting page get: the viewer's team folders and clips. */
export type ClipLibraryData = {
  storage: 'ready' | 'disabled'
  folders: ClipFolder[]
  clips: VideoClip[]
}

export async function loadClipLibrary(viewer: PolicyUser): Promise<ClipLibraryData> {
  const store = await clipStore()
  const [folders, clips] = await Promise.all([store.listFolders(viewer.teamIds), store.listClips(viewer.teamIds)])
  return {
    storage: store.status().kind,
    folders: filterReadable(viewer, 'clip-folders', folders),
    clips: filterReadable(viewer, 'video-clips', clips),
  }
}

/** The team a change is for: the one asked for, if the user is in it; else their only team. */
export function activeTeam(user: PolicyUser, requested?: unknown): string | undefined {
  if (typeof requested === 'string' && requested) return user.teamIds.includes(requested) ? requested : undefined
  return user.teamIds.length === 1 ? user.teamIds[0] : undefined
}

/** A clip store error as the JSON response its status calls for; anything else is rethrown. */
export function clipErrorResponse(error: unknown): Response {
  if (error instanceof ClipError) {
    const headers: Record<string, string> = error.status === 503 ? { 'Retry-After': '5' } : {}
    return Response.json({ error: error.message }, { status: error.status, headers })
  }
  throw error
}

export const noStore = { 'Cache-Control': 'private, no-store' }

/** The clip a pending upload will become, as the policy sees it (for `authorize`). */
export function candidateOf(pending: PendingUpload): VideoClip {
  return {
    id: pending.id,
    teamId: pending.teamId,
    folderId: pending.folderId,
    name: pending.name,
    durationSeconds: pending.durationSeconds,
    width: pending.width,
    height: pending.height,
    sizeBytes: pending.videoBytes,
    thumbnailBytes: pending.thumbnailBytes,
    sourceFileName: pending.sourceFileName,
    sourceStart: pending.sourceStart,
    sourceEnd: pending.sourceEnd,
    createdBy: pending.createdBy,
    createdAt: pending.createdAt,
  }
}

/**
 * The checks every upload request runs before reading its body, in the plan's order:
 * the token (signature, expiry, id), the pending upload, the live session and
 * `authorize()` for the clip, and the declared size. Returns the pending upload, or the
 * response to send.
 */
export async function checkUpload(
  request: Request,
  id: string,
  part: 'video' | 'thumbnail',
): Promise<{ pending: PendingUpload; store: ClipStore } | Response> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7) : ''
  if (!token) return Response.json({ error: 'Upload token required' }, { status: 401, headers: noStore })
  const check = verifyUploadToken(token, clipUploadSecret())
  if (!check.ok || check.payload.id !== id) {
    return Response.json({ error: 'Invalid or expired upload token' }, { status: 403, headers: noStore })
  }

  const store = await clipStore()
  const pending = await store.getPending(id)
  const { payload } = check
  const matches =
    pending &&
    pending.createdBy === payload.userId &&
    pending.teamId === payload.teamId &&
    pending.folderId === payload.folderId &&
    pending.videoBytes === payload.videoBytes &&
    pending.thumbnailBytes === payload.thumbnailBytes
  if (!pending || !matches) {
    return Response.json({ error: 'This upload expired or was already saved' }, { status: 403, headers: noStore })
  }

  // The live check (review point 1): a role or team removed since prepare is refused now.
  const user = await authorize('video-clips', { action: 'create', candidate: candidateOf(pending) })
  if (user instanceof Response) return user
  if (!user || user.id !== pending.createdBy) {
    return Response.json({ error: 'Forbidden' }, { status: 403, headers: noStore })
  }

  const expected = part === 'video' ? pending.videoBytes : pending.thumbnailBytes
  if (Number(request.headers.get('content-length')) !== expected) {
    return Response.json({ error: 'Content-Length must equal the prepared size' }, { status: 422, headers: noStore })
  }
  if (!request.body) return Response.json({ error: 'Empty upload' }, { status: 422, headers: noStore })
  return { pending, store }
}
