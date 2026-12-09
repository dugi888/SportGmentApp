import type { ClipFolder } from '@sportgment/backend/clips'

/** 754.3 → "12:34.3" (tenths, for markers); with `whole`, "12:34". */
export function clipTime(seconds: number, whole = false): string {
  const safe = Math.max(0, seconds)
  const h = Math.floor(safe / 3600)
  const m = Math.floor((safe % 3600) / 60)
  const s = whole ? Math.floor(safe % 60) : Math.floor((safe % 60) * 10) / 10
  const sec = whole ? String(s).padStart(2, '0') : s.toFixed(1).padStart(4, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** A clip's length for people: "12 s", "1 min 5 s". */
export function clipLength(seconds: number): string {
  const total = Math.round(seconds)
  if (total < 60) return `${total} s`
  const rest = total % 60
  return rest ? `${Math.floor(total / 60)} min ${rest} s` : `${Math.floor(total / 60)} min`
}

export type FolderNode = ClipFolder & { depth: number }

/** The folders in tree order (parents before children, siblings by name), with depth. */
export function folderTree(folders: readonly ClipFolder[]): FolderNode[] {
  const byParent = new Map<string | null, ClipFolder[]>()
  for (const folder of folders) {
    const siblings = byParent.get(folder.parentId) ?? []
    siblings.push(folder)
    byParent.set(folder.parentId, siblings)
  }
  const out: FolderNode[] = []
  const walk = (parentId: string | null, depth: number) => {
    const children = [...(byParent.get(parentId) ?? [])].sort((a, b) => a.name.localeCompare(b.name))
    for (const child of children) {
      out.push({ ...child, depth })
      walk(child.id, depth + 1)
    }
  }
  walk(null, 0)
  return out
}

/** "Attack / Pressing": the folder's path, for selects and messages. */
export function folderPath(folders: readonly ClipFolder[], id: string | null): string {
  const names: string[] = []
  for (let at = folders.find((f) => f.id === id); at; at = folders.find((f) => f.id === at?.parentId)) {
    names.unshift(at.name)
  }
  return names.join(' / ')
}

/** The folder and all folders inside it (a folder can't be moved into these). */
export function subtreeIds(folders: readonly ClipFolder[], id: string): Set<string> {
  const ids = new Set([id])
  let grew = true
  while (grew) {
    grew = false
    for (const f of folders) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id)
        grew = true
      }
    }
  }
  return ids
}
