'use server'

import { randomUUID } from 'node:crypto'
import { ClipError } from '@sportgment/backend/clips'
import { refresh } from 'next/cache'
import { requireAccess, requirePermission } from '@/lib/auth'
import { type ClipFolder, type VideoClip, activeTeam, clipStore } from '@/lib/clips'

/**
 * Folder and clip changes (small JSON, so Server Actions). Each one checks the permission
 * for the record first (`requirePermission`); the store then checks the rest under its
 * lock: names, the tree, and that everything stays in one team.
 */

export type ActionResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string }

const NEXT = '/clips'

async function run<T>(change: () => Promise<T>): Promise<ActionResult<T>> {
  try {
    const value = await change()
    refresh()
    return { ok: true, value }
  } catch (error) {
    // Expected refusals (a name taken, a folder not empty) go back to the form; redirects,
    // 403 and 404 from the checks are rethrown so Next.js handles them.
    if (error instanceof ClipError) return { ok: false, error: error.message }
    throw error
  }
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')

export async function createFolder(input: {
  teamId?: string
  parentId: string | null
  name: string
}): Promise<ActionResult<ClipFolder>> {
  const user = await requireAccess(NEXT, 'create', 'clip-folders')
  if (!user) return { ok: false, error: 'Sign in required.' }
  const teamId = activeTeam(user, input.teamId)
  if (!teamId) return { ok: false, error: 'Choose one of your teams.' }
  const folder: ClipFolder = {
    id: randomUUID(),
    teamId,
    parentId: input.parentId ? text(input.parentId) : null,
    name: text(input.name),
    createdBy: user.id,
    createdAt: new Date().toISOString(),
  }
  await requirePermission(NEXT, 'clip-folders', { action: 'create', candidate: folder })
  const store = await clipStore()
  return run(() => store.createFolder(folder))
}

export async function updateFolder(
  id: string,
  patch: { name?: string; parentId?: string | null },
): Promise<ActionResult<ClipFolder>> {
  const store = await clipStore()
  const folder = await store.getFolder(text(id))
  const clean = {
    ...(patch.name !== undefined && { name: text(patch.name) }),
    ...(patch.parentId !== undefined && { parentId: patch.parentId ? text(patch.parentId) : null }),
  }
  await requirePermission(NEXT, 'clip-folders', { action: 'update', record: folder, patch: clean })
  return run(() => store.updateFolder(folder!.id, clean))
}

export async function deleteFolder(id: string): Promise<ActionResult> {
  const store = await clipStore()
  const folder = await store.getFolder(text(id))
  await requirePermission(NEXT, 'clip-folders', { action: 'delete', record: folder })
  return run(() => store.deleteFolder(folder!.id).then(() => undefined))
}

export async function updateClip(id: string, patch: { name?: string; folderId?: string }): Promise<ActionResult<VideoClip>> {
  const store = await clipStore()
  const clip = await store.getClip(text(id))
  const clean = {
    ...(patch.name !== undefined && { name: text(patch.name) }),
    ...(patch.folderId !== undefined && { folderId: text(patch.folderId) }),
  }
  await requirePermission(NEXT, 'video-clips', { action: 'update', record: clip, patch: clean })
  return run(() => store.updateClip(clip!.id, clean))
}

export async function deleteClip(id: string): Promise<ActionResult> {
  const store = await clipStore()
  const clip = await store.getClip(text(id))
  await requirePermission(NEXT, 'video-clips', { action: 'delete', record: clip })
  return run(() => store.deleteClip(clip!.id).then(() => undefined))
}
