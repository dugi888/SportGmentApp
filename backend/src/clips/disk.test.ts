import * as nodeFs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DiskClipStore, type DiskStoreOptions, type Fs } from './disk'
import {
  ClipConflictError,
  ClipInvalidError,
  ClipNotFoundError,
  ClipStorageFullError,
  ClipStorageUnavailableError,
} from './errors'
import { noneClipStore } from './none'
import { signUploadToken, verifyUploadToken } from './token'
import type { ClipFolder, ClipLimits, PrepareRequest } from './types'

// --- helpers ---------------------------------------------------------------------

const TEAM = 'sgfc'
const LIMITS: ClipLimits = { maxSeconds: 60, maxBytes: 1000, maxThumbnailBytes: 100, maxStorageBytes: 5000 }

const JPEG = (size = 20) => Uint8Array.from({ length: size }, (_, i) => [0xff, 0xd8, 0xff][i] ?? 1)
const MP4 = (size = 200) => Uint8Array.from({ length: size }, (_, i) => [0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70][i] ?? 2)

function body(bytes: Uint8Array): ReadableStream<Uint8Array> {
  return new ReadableStream({
    start(controller) {
      controller.enqueue(bytes)
      controller.close()
    },
  })
}

/** A body whose connection breaks after the first chunk. */
function brokenBody(first: Uint8Array): ReadableStream<Uint8Array> {
  let sent = false
  return new ReadableStream({
    pull(controller) {
      if (sent) controller.error(new Error('socket hang up'))
      else {
        sent = true
        controller.enqueue(first)
      }
    },
  })
}

let dir: string
let clock: number
const now = () => clock

/** What the fake reader says about every uploaded MP4 (the real one is Mediabunny). */
let facts = { durationSeconds: 12, width: 1920, height: 1080 }

function store(options: Partial<DiskStoreOptions> = {}) {
  return new DiskClipStore({ dir, limits: LIMITS, now, readVideo: async () => facts, ...options })
}

function folder(id: string, parentId: string | null = null, name = id, teamId = TEAM): ClipFolder {
  return { id, teamId, parentId, name, createdBy: 'u-coach', createdAt: '2026-12-09T18:00:00Z' }
}

function request(id: string, overrides: Partial<PrepareRequest> = {}): PrepareRequest {
  return {
    id,
    teamId: TEAM,
    folderId: 'f1',
    name: `Clip ${id}`,
    durationSeconds: 12,
    width: 1920,
    height: 1080,
    videoBytes: 200,
    thumbnailBytes: 20,
    sourceFileName: 'match.mp4',
    sourceStart: 100,
    sourceEnd: 112,
    createdBy: 'u-coach',
    createdAt: '2026-12-09T18:00:00Z',
    ...overrides,
  }
}

async function upload(s: DiskClipStore, id: string, overrides: Partial<PrepareRequest> = {}) {
  const r = request(id, overrides)
  await s.prepareUpload(r)
  await s.receiveThumbnail(id, body(JPEG(r.thumbnailBytes)))
  return s.receiveVideo(id, body(MP4(r.videoBytes)))
}

const files = async (sub: string) => (await nodeFs.readdir(join(dir, sub))).sort()

/** The real file system with some calls replaced. */
function faultyFs(overrides: Partial<Fs>): Fs {
  return { ...nodeFs, ...overrides } as Fs
}

const fsError = (code: string) => Object.assign(new Error(code), { code })

beforeEach(async () => {
  dir = await nodeFs.mkdtemp(join(tmpdir(), 'sg-clips-'))
  clock = Date.parse('2026-12-09T18:00:00Z')
  facts = { durationSeconds: 12, width: 1920, height: 1080 }
})

afterEach(async () => {
  await nodeFs.rm(dir, { recursive: true, force: true })
})

// --- folders -----------------------------------------------------------------------

describe('folders', () => {
  it('nests folders and keeps sibling names unique (case-insensitive)', async () => {
    const s = store()
    await s.createFolder(folder('f1', null, 'Attack'))
    await s.createFolder(folder('f2', 'f1', 'Pressing'))
    await s.createFolder(folder('f3', null, 'Pressing')) // same name, other parent: fine
    await expect(s.createFolder(folder('f4', 'f1', 'pressing'))).rejects.toBeInstanceOf(ClipConflictError)
    expect((await s.listFolders([TEAM])).map((f) => f.id).sort()).toEqual(['f1', 'f2', 'f3'])
  })

  it('refuses a parent from another team and an unknown parent', async () => {
    const s = store()
    await s.createFolder(folder('youth', null, 'Youth', 'youth'))
    await expect(s.createFolder(folder('f1', 'youth'))).rejects.toBeInstanceOf(ClipConflictError)
    await expect(s.createFolder(folder('f2', 'nope'))).rejects.toBeInstanceOf(ClipNotFoundError)
  })

  it('refuses moving a folder into itself or its subtree', async () => {
    const s = store()
    await s.createFolder(folder('a'))
    await s.createFolder(folder('b', 'a'))
    await s.createFolder(folder('c', 'b'))
    await expect(s.updateFolder('a', { parentId: 'c' })).rejects.toBeInstanceOf(ClipConflictError)
    await expect(s.updateFolder('a', { parentId: 'a' })).rejects.toBeInstanceOf(ClipConflictError)
    expect((await s.updateFolder('c', { parentId: null })).parentId).toBeNull()
  })

  it('refuses deleting a folder with subfolders, clips or uploads in progress', async () => {
    const s = store()
    await s.createFolder(folder('f1'))
    await s.createFolder(folder('f2', 'f1'))
    await expect(s.deleteFolder('f1')).rejects.toBeInstanceOf(ClipConflictError)
    await s.deleteFolder('f2')
    await s.prepareUpload(request('k1'))
    await expect(s.deleteFolder('f1')).rejects.toBeInstanceOf(ClipConflictError)
  })

  it('refuses a name that is empty or too long', async () => {
    const s = store()
    await expect(s.createFolder(folder('f1', null, '   '))).rejects.toBeInstanceOf(ClipInvalidError)
    await expect(s.createFolder(folder('f1', null, 'x'.repeat(101)))).rejects.toBeInstanceOf(ClipInvalidError)
  })
})

// --- the upload state machine ---------------------------------------------------------

describe('uploads', () => {
  beforeEach(async () => {
    await store().createFolder(folder('f1'))
  })

  it('prepare → thumbnail → video publishes the clip and consumes the upload', async () => {
    const s = store()
    const clip = await upload(s, 'k1')
    expect(clip).toMatchObject({ id: 'k1', folderId: 'f1', sizeBytes: 200, thumbnailBytes: 20 })
    expect(await s.listClips([TEAM])).toHaveLength(1)
    expect(await s.getPending('k1')).toBeUndefined()
    expect(await files('clips')).toEqual(['k1.jpg', 'k1.mp4'])
    expect(await files('tmp')).toEqual([])
    expect(await files('pending')).toEqual([])
    const file = await s.openFile('k1', 'video')
    expect(file?.size).toBe(200)
  })

  it('a published id is not accepted again', async () => {
    const s = store()
    await upload(s, 'k1')
    await expect(s.receiveVideo('k1', body(MP4()))).rejects.toBeInstanceOf(ClipNotFoundError)
    await expect(s.receiveThumbnail('k1', body(JPEG()))).rejects.toBeInstanceOf(ClipNotFoundError)
  })

  it('the video before the thumbnail is refused', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await expect(s.receiveVideo('k1', body(MP4()))).rejects.toBeInstanceOf(ClipConflictError)
  })

  it('an expired upload is refused and cleaned up', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await s.receiveThumbnail('k1', body(JPEG()))
    clock += 11 * 60 * 1000
    await expect(s.receiveVideo('k1', body(MP4()))).rejects.toBeInstanceOf(ClipNotFoundError)
    await s.cleanup()
    expect(await files('pending')).toEqual([])
    // The name is free again.
    await s.prepareUpload(request('k2', { name: 'Clip k1' }))
  })

  it('refuses bodies larger or smaller than prepared, leaving no file', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await expect(s.receiveThumbnail('k1', body(JPEG(21)))).rejects.toThrow('larger than prepared')
    await expect(s.receiveThumbnail('k1', body(JPEG(19)))).rejects.toThrow('incomplete')
    expect(await files('tmp')).toEqual([])
    expect(await files('pending')).toEqual([])
  })

  it('checks the content, not the name: a JPEG signature, an MP4 signature', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await expect(s.receiveThumbnail('k1', body(MP4(20)))).rejects.toThrow('JPEG')
    await s.receiveThumbnail('k1', body(JPEG()))
    await expect(s.receiveVideo('k1', body(JPEG(200)))).rejects.toThrow('MP4')
    expect(await files('tmp')).toEqual([])
    expect(await s.listClips([TEAM])).toEqual([])
  })

  it('refuses a video that is not as prepared (length, size) or over the limit', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await s.receiveThumbnail('k1', body(JPEG()))
    facts = { durationSeconds: 30, width: 1920, height: 1080 }
    await expect(s.receiveVideo('k1', body(MP4()))).rejects.toThrow('not as long as prepared')
    facts = { durationSeconds: 12, width: 1280, height: 720 }
    await expect(s.receiveVideo('k1', body(MP4()))).rejects.toThrow('prepared size')
    facts = { durationSeconds: 12, width: 1920, height: 1080 }
    await expect(s.prepareUpload(request('k2', { durationSeconds: 61 }))).rejects.toThrow('at most 60 seconds')
    await expect(s.prepareUpload(request('k3', { videoBytes: 1001 }))).rejects.toBeInstanceOf(ClipInvalidError)
    expect(await files('tmp')).toEqual([])
  })

  it('reserves the name while uploading: a second prepare with the same name is refused', async () => {
    const s = store()
    await s.prepareUpload(request('k1', { name: 'Press' }))
    await expect(s.prepareUpload(request('k2', { name: 'press ' }))).rejects.toBeInstanceOf(ClipConflictError)
  })

  it('a retry replaces the same user’s earlier upload (its name is free for it), not someone else’s', async () => {
    const s = store()
    await s.prepareUpload(request('k1', { name: 'Press' }))
    await expect(s.prepareUpload(request('k2', { name: 'Press', createdBy: 'u-other' }), 'k1')).rejects.toBeInstanceOf(
      ClipConflictError,
    )
    await s.prepareUpload(request('k2', { name: 'Press' }), 'k1')
    expect(await s.getPending('k1')).toBeUndefined()
    expect(await s.getPending('k2')).toBeDefined()
  })

  it('refuses a folder of another team', async () => {
    const s = store()
    await s.createFolder(folder('y1', null, 'Youth', 'youth'))
    await expect(s.prepareUpload(request('k1', { folderId: 'y1' }))).rejects.toBeInstanceOf(ClipConflictError)
  })

  it('counts stored clips and reservations against the quota (507)', async () => {
    const s = store({ limits: { ...LIMITS, maxStorageBytes: 500 } })
    await upload(s, 'k1') // 220
    await s.prepareUpload(request('k2')) // 220 reserved
    const full = s.prepareUpload(request('k3'))
    await expect(full).rejects.toBeInstanceOf(ClipStorageFullError)
    await s.deleteClip('k1')
    await s.prepareUpload(request('k3'))
  })

  it('an upload whose connection breaks leaves no file and can be sent again', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await expect(s.receiveThumbnail('k1', brokenBody(JPEG(10)))).rejects.toBeInstanceOf(ClipStorageUnavailableError)
    expect(await files('tmp')).toEqual([])
    await s.receiveThumbnail('k1', body(JPEG()))
  })
})

// --- clips -------------------------------------------------------------------------

describe('clips', () => {
  it('renames and moves within the team; refuses another team’s folder and taken names', async () => {
    const s = store()
    await s.createFolder(folder('f1'))
    await s.createFolder(folder('f2'))
    await s.createFolder(folder('y1', null, 'Youth', 'youth'))
    await upload(s, 'k1', { name: 'Press' })
    await upload(s, 'k2', { name: 'Counter', folderId: 'f2' })
    await expect(s.updateClip('k1', { folderId: 'y1' })).rejects.toBeInstanceOf(ClipConflictError)
    await expect(s.updateClip('k1', { folderId: 'f2', name: 'counter' })).rejects.toBeInstanceOf(ClipConflictError)
    expect(await s.updateClip('k1', { folderId: 'f2', name: 'Press high' })).toMatchObject({ folderId: 'f2' })
  })

  it('deleting removes the index entry and then the files', async () => {
    const s = store()
    await s.createFolder(folder('f1'))
    await upload(s, 'k1')
    await s.deleteClip('k1')
    expect(await s.getClip('k1')).toBeUndefined()
    expect(await files('clips')).toEqual([])
    await expect(s.deleteClip('k1')).rejects.toBeInstanceOf(ClipNotFoundError)
  })

  it('a listed clip whose file is missing opens as undefined (404)', async () => {
    const s = store()
    await s.createFolder(folder('f1'))
    await upload(s, 'k1')
    await nodeFs.unlink(join(dir, 'clips', 'k1.mp4'))
    expect(await s.openFile('k1', 'video')).toBeUndefined()
  })
})

// --- failures (file-system faults injected) ------------------------------------------

describe('failures', () => {
  beforeEach(async () => {
    await store().createFolder(folder('f1'))
  })

  it('a failed index write leaves the old index intact and the clip unpublished; cleanup removes the orphans', async () => {
    const good = store()
    await good.prepareUpload(request('k1'))
    await good.receiveThumbnail('k1', body(JPEG()))
    const before = await nodeFs.readFile(join(dir, 'index.json'), 'utf8')

    const failing = store({
      fs: faultyFs({
        rename: async (from, to) => {
          if (String(to).endsWith('index.json')) throw fsError('EIO')
          return nodeFs.rename(from, to)
        },
      }),
    })
    await expect(failing.receiveVideo('k1', body(MP4()))).rejects.toBeInstanceOf(ClipStorageUnavailableError)
    expect(await nodeFs.readFile(join(dir, 'index.json'), 'utf8')).toBe(before)
    expect(await good.getClip('k1')).toBeUndefined()
    // The files were renamed into clips/ before the index write: orphans now.
    expect(await files('clips')).toEqual(['k1.jpg', 'k1.mp4'])
    await good.cleanup()
    expect(await files('clips')).toEqual([])
    expect(await files('tmp')).toEqual([])
  })

  it('a failed rename of the clip file leaves no index entry', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await s.receiveThumbnail('k1', body(JPEG()))
    const failing = store({
      fs: faultyFs({
        rename: async (from, to) => {
          if (String(to).endsWith('k1.mp4')) throw fsError('EIO')
          return nodeFs.rename(from, to)
        },
      }),
    })
    await expect(failing.receiveVideo('k1', body(MP4()))).rejects.toBeInstanceOf(ClipStorageUnavailableError)
    expect(await s.getClip('k1')).toBeUndefined()
    expect(await files('tmp')).toEqual([])
  })

  it('a full disk while receiving → ClipStorageFullError, no temporary file left', async () => {
    const s = store({
      fs: faultyFs({
        open: async (path, flags) => {
          const handle = await nodeFs.open(path, flags)
          if (String(path).includes(`${join(dir, 'tmp')}`)) {
            handle.write = (async () => {
              throw fsError('ENOSPC')
            }) as typeof handle.write
          }
          return handle
        },
      }),
    })
    await s.prepareUpload(request('k1'))
    await expect(s.receiveThumbnail('k1', body(JPEG()))).rejects.toBeInstanceOf(ClipStorageFullError)
    expect(await files('tmp')).toEqual([])
  })

  it('an unwritable directory → ClipStorageUnavailableError', async () => {
    const s = new DiskClipStore({
      dir: join(dir, 'other'),
      limits: LIMITS,
      fs: faultyFs({
        mkdir: async () => {
          throw fsError('EACCES')
        },
      }),
    })
    await expect(s.listClips([TEAM])).rejects.toBeInstanceOf(ClipStorageUnavailableError)
  })

  it('a stale lock (its process died) is taken over; a fresh one makes callers wait, then 503', async () => {
    const s = store({ lockWaitMs: 200 })
    await s.listFolders([TEAM]) // init
    await nodeFs.writeFile(join(dir, 'index.lock'), '{}')
    await expect(s.createFolder(folder('f2'))).rejects.toBeInstanceOf(ClipStorageUnavailableError)
    const old = new Date(Date.now() - 60_000)
    await nodeFs.utimes(join(dir, 'index.lock'), old, old)
    await s.createFolder(folder('f2'))
    expect(await s.getFolder('f2')).toBeDefined()
  })
})

// --- concurrency ---------------------------------------------------------------------

describe('concurrency', () => {
  beforeEach(async () => {
    await store().createFolder(folder('f1'))
  })

  it('two prepares with the same name in the same folder → exactly one succeeds', async () => {
    const results = await Promise.allSettled([
      store().prepareUpload(request('k1', { name: 'Press' })),
      store().prepareUpload(request('k2', { name: 'Press' })),
    ])
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  })

  it('two changes to the same folder → both applied, no lost update', async () => {
    await store().createFolder(folder('f2'))
    await Promise.all([store().updateFolder('f1', { name: 'Renamed' }), store().updateFolder('f1', { parentId: 'f2' })])
    expect(await store().getFolder('f1')).toMatchObject({ name: 'Renamed', parentId: 'f2' })
  })

  it('deleting a folder while a clip is published into it → never a clip in a deleted folder', async () => {
    const s = store()
    await s.prepareUpload(request('k1'))
    await s.receiveThumbnail('k1', body(JPEG()))
    const results = await Promise.allSettled([store().deleteFolder('f1'), s.receiveVideo('k1', body(MP4()))])
    const folders = await s.listFolders([TEAM])
    const clips = await s.listClips([TEAM])
    expect(results.some((r) => r.status === 'rejected')).toBe(true)
    for (const clip of clips) expect(folders.map((f) => f.id)).toContain(clip.folderId)
  })

  it('many stores (like separate processes) creating folders at once → all kept', async () => {
    await Promise.all(Array.from({ length: 12 }, (_, i) => store().createFolder(folder(`p${i}`))))
    expect(await store().listFolders([TEAM])).toHaveLength(13)
  })
})

// --- none and tokens -------------------------------------------------------------------

describe('CLIP_STORAGE=none', () => {
  it('reads are empty, changes are refused with a typed error', async () => {
    const s = noneClipStore(LIMITS)
    expect(s.status()).toEqual({ kind: 'disabled' })
    expect(await s.listClips([TEAM])).toEqual([])
    await expect(s.createFolder(folder('f1'))).rejects.toMatchObject({ status: 503 })
  })
})

describe('upload tokens', () => {
  const secret = 'x'.repeat(32)
  const payload = { id: 'k1', userId: 'u', teamId: TEAM, folderId: 'f1', videoBytes: 1, thumbnailBytes: 1, exp: 2000 }

  it('verifies its own tokens; refuses tampered, foreign and expired ones', () => {
    const token = signUploadToken(payload, secret)
    expect(verifyUploadToken(token, secret, 1000)).toEqual({ ok: true, payload })
    expect(verifyUploadToken(token, secret, 2000)).toEqual({ ok: false, reason: 'expired' })
    expect(verifyUploadToken(token, 'y'.repeat(32), 1000)).toEqual({ ok: false, reason: 'signature' })
    const [data, mac] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ ...payload, id: 'k2' })).toString('base64url')
    expect(verifyUploadToken(`${forged}.${mac}`, secret, 1000).ok).toBe(false)
    expect(verifyUploadToken(`${data}`, secret, 1000)).toEqual({ ok: false, reason: 'malformed' })
  })
})
