/**
 * Clip storage on the local disk (the mock). See "Disk store contract" in
 * docu/plans/202612091703-video-clips.md. In short:
 *
 * - `index.json` is the only thing that publishes: a clip exists if and only if the index
 *   lists it, and it's listed only after both its files are complete under their final
 *   names. Files the index doesn't list are orphans, removed by `cleanup()`.
 * - Every change goes through `mutate()`: take the lock, read the index again, change it,
 *   write `index.json.tmp`, flush it and rename it over `index.json`.
 * - The lock is a lock file (`wx`), so two processes on the same disk are safe too. It's a
 *   local mock: not meant for several servers sharing a network disk.
 *
 * The file system is injectable (`fs` option) so the tests can make writes fail.
 */
import { randomBytes } from 'node:crypto'
import { createReadStream } from 'node:fs'
import * as nodeFs from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import {
  ClipConflictError,
  ClipError,
  ClipInvalidError,
  ClipNotFoundError,
  ClipStorageFullError,
  ClipStorageUnavailableError,
} from './errors'
import type {
  ByteRange,
  ClipFile,
  ClipFolder,
  ClipLimits,
  ClipStore,
  ClipStoreStatus,
  PendingUpload,
  PrepareRequest,
  VideoClip,
} from './types'
import { DURATION_TOLERANCE_SECONDS, cleanName, isJpeg, isMp4, readVideoFacts, sameName } from './validate'

export type Fs = Pick<typeof nodeFs, 'mkdir' | 'readFile' | 'open' | 'rename' | 'unlink' | 'readdir' | 'stat'>

export type DiskStoreOptions = {
  /** Absolute path of the storage directory. */
  dir: string
  limits: ClipLimits
  fs?: Fs
  /** Clock for expiry (tests move it forward). */
  now?: () => number
  /** How long a prepared upload stays valid. Default 10 minutes. */
  uploadTtlMs?: number
  /** A lock file older than this is taken over. Default 30 s. */
  lockStaleMs?: number
  /** Waiting longer than this for the lock fails with 503. Default 10 s. */
  lockWaitMs?: number
  /** Reads an uploaded MP4 (tests can replace it). Default: Mediabunny. */
  readVideo?: typeof readVideoFacts
}

type Index = {
  version: 1
  folders: ClipFolder[]
  clips: VideoClip[]
  pending: PendingUpload[]
}

const emptyIndex = (): Index => ({ version: 1, folders: [], clips: [], pending: [] })

const TMP_MAX_AGE_MS = 60 * 60 * 1000
const CLEANUP_EVERY_MS = 10 * 60 * 1000

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function errorCode(error: unknown): string | undefined {
  return typeof error === 'object' && error !== null && 'code' in error ? String(error.code) : undefined
}

/** Turns a file-system error into a typed clip error; our own errors pass through. */
function storageError(error: unknown): Error {
  if (error instanceof ClipError) return error
  const code = errorCode(error)
  if (code === 'ENOSPC' || code === 'EDQUOT') return new ClipStorageFullError()
  return new ClipStorageUnavailableError('Clip storage is unavailable.', { cause: error })
}

export class DiskClipStore implements ClipStore {
  private readonly dir: string
  private readonly fs: Fs
  private readonly now: () => number
  private readonly uploadTtlMs: number
  private readonly lockStaleMs: number
  private readonly lockWaitMs: number
  private readonly readVideo: typeof readVideoFacts
  private readonly maxLimits: ClipLimits
  /** In-process queue in front of the lock file, so callers in this process don't poll. */
  private chain: Promise<unknown> = Promise.resolve()
  private lastCleanup = 0
  private ready: Promise<void> | undefined

  constructor(options: DiskStoreOptions) {
    this.dir = options.dir
    this.fs = options.fs ?? nodeFs
    this.now = options.now ?? Date.now
    this.uploadTtlMs = options.uploadTtlMs ?? 10 * 60 * 1000
    this.lockStaleMs = options.lockStaleMs ?? 30_000
    this.lockWaitMs = options.lockWaitMs ?? 10_000
    this.readVideo = options.readVideo ?? readVideoFacts
    this.maxLimits = options.limits
  }

  status(): ClipStoreStatus {
    return { kind: 'ready' }
  }

  limits(): ClipLimits {
    return this.maxLimits
  }

  // --- paths ---------------------------------------------------------------

  private path(...parts: string[]) {
    return join(this.dir, ...parts)
  }

  private clipPath(id: string, kind: 'video' | 'thumbnail') {
    return this.path('clips', `${id}.${kind === 'video' ? 'mp4' : 'jpg'}`)
  }

  private tmpPath(id: string, ext: 'mp4' | 'jpg') {
    return this.path('tmp', `${id}.${ext}.${randomBytes(6).toString('hex')}`)
  }

  // --- setup, index, lock --------------------------------------------------

  /** Creates the directories and runs the first cleanup (once). */
  private init(): Promise<void> {
    this.ready ??= (async () => {
      try {
        for (const sub of ['clips', 'tmp', 'pending']) await this.fs.mkdir(this.path(sub), { recursive: true })
      } catch (error) {
        this.ready = undefined
        throw storageError(error)
      }
      await this.runCleanup()
    })()
    return this.ready
  }

  private async readIndex(): Promise<Index> {
    let text: string
    try {
      text = await this.fs.readFile(this.path('index.json'), 'utf8')
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return emptyIndex()
      throw storageError(error)
    }
    const index = JSON.parse(text) as Index
    if (index.version !== 1) throw new ClipStorageUnavailableError('Unknown clip index version.')
    return index
  }

  private async writeIndex(index: Index): Promise<void> {
    const tmp = this.path('index.json.tmp')
    const handle = await this.fs.open(tmp, 'w')
    try {
      await handle.writeFile(JSON.stringify(index, null, 2))
      await handle.sync()
    } finally {
      await handle.close()
    }
    await this.rename(tmp, this.path('index.json'))
  }

  /** Windows can refuse a rename for a moment while another process reads the file. */
  private async rename(from: string, to: string) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.fs.rename(from, to)
      } catch (error) {
        const code = errorCode(error)
        if ((code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') && attempt < 5) {
          await sleep(20 * (attempt + 1))
          continue
        }
        throw error
      }
    }
  }

  private withLock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.chain.then(() => this.withLockFile(fn))
    this.chain = run.catch(() => undefined)
    return run
  }

  private async withLockFile<T>(fn: () => Promise<T>): Promise<T> {
    const lockPath = this.path('index.lock')
    const deadline = Date.now() + this.lockWaitMs
    for (;;) {
      try {
        const handle = await this.fs.open(lockPath, 'wx')
        await handle.writeFile(JSON.stringify({ pid: process.pid, at: new Date().toISOString() }))
        await handle.close()
        break
      } catch (error) {
        if (errorCode(error) !== 'EEXIST') throw storageError(error)
        try {
          const stat = await this.fs.stat(lockPath)
          if (Date.now() - stat.mtimeMs > this.lockStaleMs) {
            await this.fs.unlink(lockPath).catch(() => undefined) // stale: its owner died
            continue
          }
        } catch {
          continue // released between our open and stat
        }
        if (Date.now() > deadline) throw new ClipStorageUnavailableError('Clip storage is busy. Try again.')
        await sleep(25)
      }
    }
    try {
      return await fn()
    } finally {
      await this.fs.unlink(lockPath).catch(() => undefined)
    }
  }

  /**
   * The only way to change the index: under the lock, read it from disk again, let `fn`
   * change it (it throws to refuse), then write it atomically. Nothing is written if `fn`
   * throws.
   */
  private async mutate<T>(fn: (index: Index) => T | Promise<T>): Promise<T> {
    await this.init()
    return this.withLock(async () => {
      try {
        const index = await this.readIndex()
        const result = await fn(index)
        await this.writeIndex(index)
        return result
      } catch (error) {
        throw storageError(error)
      }
    })
  }

  // --- reads -----------------------------------------------------------------

  private async snapshot(): Promise<Index> {
    await this.init()
    return this.readIndex()
  }

  async listFolders(teamIds: readonly string[]): Promise<ClipFolder[]> {
    const { folders } = await this.snapshot()
    return folders.filter((f) => teamIds.includes(f.teamId)).sort((a, b) => a.name.localeCompare(b.name))
  }

  async listClips(teamIds: readonly string[]): Promise<VideoClip[]> {
    const { clips } = await this.snapshot()
    return clips.filter((c) => teamIds.includes(c.teamId)).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  }

  async getFolder(id: string): Promise<ClipFolder | undefined> {
    return (await this.snapshot()).folders.find((f) => f.id === id)
  }

  async getClip(id: string): Promise<VideoClip | undefined> {
    return (await this.snapshot()).clips.find((c) => c.id === id)
  }

  async getPending(id: string): Promise<PendingUpload | undefined> {
    const { pending } = await this.snapshot()
    return pending.find((p) => p.id === id && this.isLive(p))
  }

  private isLive(pending: PendingUpload) {
    return Date.parse(pending.expiresAt) > this.now()
  }

  // --- invariants (run inside mutate, against the fresh index) -----------------

  private folderOf(index: Index, folderId: string, teamId: string): ClipFolder {
    const folder = index.folders.find((f) => f.id === folderId)
    if (!folder) throw new ClipNotFoundError('The folder no longer exists.')
    // Rule 8: a clip or folder is always filed under its own team.
    if (folder.teamId !== teamId) throw new ClipConflictError('That folder belongs to another team.')
    return folder
  }

  private assertFolderNameFree(index: Index, folder: Pick<ClipFolder, 'teamId' | 'parentId' | 'id'>, name: string) {
    const taken = index.folders.some(
      (f) => f.id !== folder.id && f.teamId === folder.teamId && f.parentId === folder.parentId && sameName(f.name, name),
    )
    if (taken) throw new ClipConflictError(`A folder named "${name}" already exists here.`)
  }

  /** Clip names are unique within a folder, counting uploads in progress. */
  private assertClipNameFree(index: Index, folderId: string, name: string, exceptId?: string) {
    const taken = [...index.clips, ...index.pending.filter((p) => this.isLive(p))].some(
      (c) => c.id !== exceptId && c.folderId === folderId && sameName(c.name, name),
    )
    if (taken) throw new ClipConflictError(`A clip named "${name}" already exists in this folder.`)
  }

  private usedBytes(index: Index) {
    const stored = index.clips.reduce((sum, c) => sum + c.sizeBytes + c.thumbnailBytes, 0)
    const reserved = index.pending
      .filter((p) => this.isLive(p))
      .reduce((sum, p) => sum + p.videoBytes + p.thumbnailBytes, 0)
    return stored + reserved
  }

  // --- folders ---------------------------------------------------------------

  async createFolder(folder: ClipFolder): Promise<ClipFolder> {
    const name = cleanName(folder.name, 'folder')
    return this.mutate((index) => {
      if (folder.parentId !== null) this.folderOf(index, folder.parentId, folder.teamId)
      this.assertFolderNameFree(index, folder, name)
      const created = { ...folder, name }
      index.folders.push(created)
      return created
    })
  }

  async updateFolder(id: string, patch: { name?: string; parentId?: string | null }): Promise<ClipFolder> {
    const name = patch.name === undefined ? undefined : cleanName(patch.name, 'folder')
    return this.mutate((index) => {
      const folder = index.folders.find((f) => f.id === id)
      if (!folder) throw new ClipNotFoundError('The folder no longer exists.')
      const next = { ...folder, ...(name !== undefined && { name }) }
      if (patch.parentId !== undefined) {
        if (patch.parentId !== null) {
          this.folderOf(index, patch.parentId, folder.teamId)
          // No moving a folder into itself or one of its subfolders.
          for (let at: string | null = patch.parentId; at; at = index.folders.find((f) => f.id === at)?.parentId ?? null) {
            if (at === id) throw new ClipConflictError("A folder can't be moved into itself or one of its subfolders.")
          }
        }
        next.parentId = patch.parentId
      }
      this.assertFolderNameFree(index, next, next.name)
      Object.assign(folder, next)
      return { ...folder }
    })
  }

  async deleteFolder(id: string): Promise<void> {
    await this.mutate((index) => {
      const at = index.folders.findIndex((f) => f.id === id)
      if (at < 0) throw new ClipNotFoundError('The folder no longer exists.')
      const busy =
        index.folders.some((f) => f.parentId === id) ||
        index.clips.some((c) => c.folderId === id) ||
        index.pending.some((p) => p.folderId === id && this.isLive(p))
      if (busy) throw new ClipConflictError('Only empty folders can be deleted. Move or delete what is in it first.')
      index.folders.splice(at, 1)
    })
  }

  // --- clips -----------------------------------------------------------------

  async updateClip(id: string, patch: { name?: string; folderId?: string }): Promise<VideoClip> {
    const name = patch.name === undefined ? undefined : cleanName(patch.name, 'clip')
    return this.mutate((index) => {
      const clip = index.clips.find((c) => c.id === id)
      if (!clip) throw new ClipNotFoundError('The clip no longer exists.')
      const folderId = patch.folderId ?? clip.folderId
      if (patch.folderId !== undefined) this.folderOf(index, folderId, clip.teamId)
      const nextName = name ?? clip.name
      this.assertClipNameFree(index, folderId, nextName, id)
      Object.assign(clip, { name: nextName, folderId })
      return { ...clip }
    })
  }

  async deleteClip(id: string): Promise<void> {
    // Index first, then the files: a crash in between leaves orphans, never a listed clip
    // without its files.
    await this.mutate((index) => {
      const at = index.clips.findIndex((c) => c.id === id)
      if (at < 0) throw new ClipNotFoundError('The clip no longer exists.')
      index.clips.splice(at, 1)
    })
    for (const kind of ['video', 'thumbnail'] as const) {
      await this.fs.unlink(this.clipPath(id, kind)).catch(() => undefined)
    }
  }

  // --- uploads ---------------------------------------------------------------

  async prepareUpload(request: PrepareRequest, replaces?: string): Promise<PendingUpload> {
    const limits = this.maxLimits
    const name = cleanName(request.name, 'clip')
    const isInt = (n: unknown, min: number, max: number) => Number.isInteger(n) && (n as number) >= min && (n as number) <= max
    if (!(request.durationSeconds > 0 && request.durationSeconds <= limits.maxSeconds + DURATION_TOLERANCE_SECONDS)) {
      throw new ClipInvalidError(`A clip can be at most ${limits.maxSeconds} seconds long.`)
    }
    if (!isInt(request.videoBytes, 1, limits.maxBytes)) {
      throw new ClipInvalidError(`A clip can be at most ${Math.round(limits.maxBytes / 1e6)} MB.`)
    }
    if (!isInt(request.thumbnailBytes, 1, limits.maxThumbnailBytes)) {
      throw new ClipInvalidError('The thumbnail is too large.')
    }
    if (!isInt(request.width, 16, 4096) || !isInt(request.height, 16, 4096)) {
      throw new ClipInvalidError('The clip has invalid dimensions.')
    }
    if (!(request.sourceStart >= 0 && request.sourceEnd > request.sourceStart)) {
      throw new ClipInvalidError('The clip needs a start before its end.')
    }
    await this.cleanupIfDue()
    return this.mutate((index) => {
      if (replaces) {
        // A retry: the same user's earlier upload of this clip gives up its reservation.
        index.pending = index.pending.filter((p) => !(p.id === replaces && p.createdBy === request.createdBy))
      }
      this.folderOf(index, request.folderId, request.teamId)
      this.assertClipNameFree(index, request.folderId, name)
      const size = request.videoBytes + request.thumbnailBytes
      if (this.usedBytes(index) + size > limits.maxStorageBytes) {
        throw new ClipStorageFullError('Clip storage is full. Delete clips you no longer need.')
      }
      const pending: PendingUpload = {
        ...request,
        name,
        thumbnailReceived: false,
        expiresAt: new Date(this.now() + this.uploadTtlMs).toISOString(),
      }
      index.pending.push(pending)
      return pending
    })
  }

  /** The pending upload, if it's still live: one-shot and bounded (review point 2). */
  private async livePending(id: string): Promise<PendingUpload> {
    const pending = await this.getPending(id)
    if (!pending) throw new ClipNotFoundError('This upload expired or was already saved. Prepare it again.')
    return pending
  }

  /**
   * Streams a request body into a new temporary file. Refuses more or fewer bytes than
   * prepared. Returns the file's path and first bytes; on failure, removes the file.
   */
  private async receive(body: ReadableStream<Uint8Array>, path: string, expected: number) {
    const head = new Uint8Array(16)
    let received = 0
    let handle: nodeFs.FileHandle | undefined
    try {
      handle = await this.fs.open(path, 'wx')
      const reader = body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (received < head.length) head.set(value.subarray(0, head.length - received), received)
        received += value.byteLength
        if (received > expected) {
          await reader.cancel().catch(() => undefined)
          throw new ClipInvalidError('The upload is larger than prepared.')
        }
        await handle.write(value)
      }
      if (received !== expected) throw new ClipInvalidError('The upload is incomplete.')
      await handle.sync()
      await handle.close()
      handle = undefined
      return head
    } catch (error) {
      await handle?.close().catch(() => undefined)
      await this.fs.unlink(path).catch(() => undefined)
      if (error instanceof ClipError) throw error
      const code = errorCode(error)
      if (code === 'ENOSPC' || code === 'EDQUOT' || code === 'EACCES' || code === 'EPERM' || code === 'ENOENT') {
        throw storageError(error)
      }
      // The connection broke midway: the browser retries.
      throw new ClipStorageUnavailableError('The upload was interrupted.', { cause: error })
    }
  }

  async receiveThumbnail(id: string, body: ReadableStream<Uint8Array>): Promise<void> {
    await this.init()
    const pending = await this.livePending(id)
    const tmp = this.tmpPath(id, 'jpg')
    const head = await this.receive(body, tmp, pending.thumbnailBytes)
    try {
      if (!isJpeg(head)) throw new ClipInvalidError('The thumbnail must be a JPEG image.')
      await this.mutate(async (index) => {
        const current = index.pending.find((p) => p.id === id && this.isLive(p))
        if (!current) throw new ClipNotFoundError('This upload expired or was already saved. Prepare it again.')
        await this.rename(tmp, this.path('pending', `${id}.jpg`))
        current.thumbnailReceived = true
      })
    } finally {
      await this.fs.unlink(tmp).catch(() => undefined)
    }
  }

  async receiveVideo(id: string, body: ReadableStream<Uint8Array>): Promise<VideoClip> {
    await this.init()
    const pending = await this.livePending(id)
    if (!pending.thumbnailReceived) throw new ClipConflictError('Send the thumbnail first.')
    const tmp = this.tmpPath(id, 'mp4')
    const head = await this.receive(body, tmp, pending.videoBytes)
    try {
      if (!isMp4(head)) throw new ClipInvalidError('The clip must be an MP4 file.')
      const facts = await this.readVideo(tmp)
      const limits = this.maxLimits
      if (Math.abs(facts.durationSeconds - pending.durationSeconds) > DURATION_TOLERANCE_SECONDS) {
        throw new ClipInvalidError('The clip is not as long as prepared.')
      }
      if (facts.durationSeconds > limits.maxSeconds + DURATION_TOLERANCE_SECONDS) {
        throw new ClipInvalidError(`A clip can be at most ${limits.maxSeconds} seconds long.`)
      }
      if (facts.width !== pending.width || facts.height !== pending.height) {
        throw new ClipInvalidError('The clip does not have the prepared size.')
      }
      return await this.mutate(async (index) => {
        const at = index.pending.findIndex((p) => p.id === id && this.isLive(p))
        if (at < 0) throw new ClipNotFoundError('This upload expired or was already saved. Prepare it again.')
        const current = index.pending[at]!
        if (!current.thumbnailReceived) throw new ClipConflictError('Send the thumbnail first.')
        this.folderOf(index, current.folderId, current.teamId)
        // Files into place first; the index write below is what publishes them.
        await this.rename(this.path('pending', `${id}.jpg`), this.clipPath(id, 'thumbnail'))
        await this.rename(tmp, this.clipPath(id, 'video'))
        const { videoBytes, thumbnailReceived: _r, expiresAt: _e, ...rest } = current
        const clip: VideoClip = { ...rest, sizeBytes: videoBytes, durationSeconds: Math.round(facts.durationSeconds * 1000) / 1000 }
        index.pending.splice(at, 1)
        index.clips.push(clip)
        return clip
      })
    } finally {
      await this.fs.unlink(tmp).catch(() => undefined)
    }
  }

  // --- files -----------------------------------------------------------------

  async openFile(id: string, kind: 'video' | 'thumbnail'): Promise<ClipFile | undefined> {
    const clip = await this.getClip(id)
    if (!clip) return undefined
    const path = this.clipPath(id, kind)
    let size: number
    try {
      size = (await this.fs.stat(path)).size
    } catch (error) {
      console.error(`[clips] ${kind} of clip ${id} is listed but its file is missing`, error)
      return undefined
    }
    return {
      size,
      stream: (range?: ByteRange) =>
        Readable.toWeb(createReadStream(path, range)) as unknown as ReadableStream<Uint8Array>,
    }
  }

  // --- cleanup ---------------------------------------------------------------

  private async cleanupIfDue() {
    await this.init()
    if (this.now() - this.lastCleanup > CLEANUP_EVERY_MS) await this.runCleanup()
  }

  async cleanup(): Promise<void> {
    await this.init()
    await this.runCleanup()
  }

  private async runCleanup(): Promise<void> {
    this.lastCleanup = this.now()
    await this.withLock(async () => {
      try {
        const index = await this.readIndex()
        const live = index.pending.filter((p) => this.isLive(p))
        if (live.length !== index.pending.length) {
          index.pending = live
          await this.writeIndex(index)
        }
        const clipIds = new Set(index.clips.map((c) => c.id))
        const pendingIds = new Set(live.map((p) => p.id))
        const idOf = (file: string) => file.split('.')[0] ?? ''
        for (const file of await this.fs.readdir(this.path('clips'))) {
          if (!clipIds.has(idOf(file))) await this.fs.unlink(this.path('clips', file)).catch(() => undefined)
        }
        for (const file of await this.fs.readdir(this.path('pending'))) {
          if (!pendingIds.has(idOf(file))) await this.fs.unlink(this.path('pending', file)).catch(() => undefined)
        }
        for (const file of await this.fs.readdir(this.path('tmp'))) {
          const stat = await this.fs.stat(this.path('tmp', file)).catch(() => undefined)
          if (stat && Date.now() - stat.mtimeMs > TMP_MAX_AGE_MS) {
            await this.fs.unlink(this.path('tmp', file)).catch(() => undefined)
          }
        }
      } catch (error) {
        throw storageError(error)
      }
    })
  }
}

/** Startup check: the directory exists (or can be created) and is writable. */
export async function assertWritableDir(dir: string): Promise<void> {
  try {
    await nodeFs.mkdir(dir, { recursive: true })
    const probe = join(dir, `.write-check-${process.pid}`)
    await nodeFs.writeFile(probe, 'ok')
    await nodeFs.unlink(probe)
  } catch (error) {
    throw new Error(`CLIP_STORAGE_DIR (${dir}) is not a writable directory.`, { cause: error })
  }
}
