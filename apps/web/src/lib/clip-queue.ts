/**
 * The cutting queue (browser only). Clips are cut and uploaded one at a time, in order:
 *   waiting → cutting → preparing → uploading → saved, or failed (with the stage).
 * It lives at module level, not in a component, so it keeps running when the coach opens
 * another page of the app. Closing or reloading the tab stops it: see `hasUnsaved`.
 * Plan: docu/plans/202612091703-video-clips.md ("Queue").
 */
import type { CutterRequest, CutterResponse } from '@/workers/clip-cutter-messages'

export type QueueState = 'waiting' | 'cutting' | 'preparing' | 'uploading' | 'saved' | 'failed'

export type QueueItem = {
  key: string
  name: string
  folderId: string
  teamId: string
  file: File
  start: number
  end: number
  state: QueueState
  /** 0–1 within the current stage. */
  progress: number
  /** Where it failed and why. */
  failedAt?: 'cutting' | 'uploading'
  error?: string
  /** Kept until saved or discarded, so a retry never cuts again. */
  cut?: { video: Blob; thumbnail: Blob; duration: number; width: number; height: number }
  /** The pending upload on the server, reused by a retry while its token is valid. */
  prepared?: { id: string; token: string; expiresAt: number }
}

const STALL_MS = 60_000
const RETRY_DELAYS_MS = [2000, 5000]

let items: QueueItem[] = []
const listeners = new Set<() => void>()
let running = false
let worker: Worker | undefined

function emit() {
  items = [...items]
  for (const listener of listeners) listener()
}

function update(key: string, patch: Partial<QueueItem>) {
  items = items.map((item) => (item.key === key ? { ...item, ...patch } : item))
  emit()
}

export function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const getSnapshot = () => items
const EMPTY: QueueItem[] = []
export const getServerSnapshot = () => EMPTY

/** Anything that would be lost if the tab closed now. */
export const hasUnsaved = () => items.some((item) => item.state !== 'saved')

// --- the worker ---------------------------------------------------------------

export function getWorker(): Worker {
  worker ??= new Worker(new URL('../workers/clip-cutter.ts', import.meta.url), { type: 'module' })
  return worker
}

function restartWorker() {
  worker?.terminate()
  worker = undefined
}

/** Opens a chosen file in the worker: can this browser cut it, and how long is it? */
export function probeFile(file: File): Promise<CutterResponse & { type: 'probe' }> {
  const w = getWorker()
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent<CutterResponse>) => {
      if (event.data.type !== 'probe') return
      w.removeEventListener('message', onMessage)
      resolve(event.data)
    }
    w.addEventListener('message', onMessage)
    w.postMessage({ type: 'probe', file } satisfies CutterRequest)
  })
}

function cutInWorker(item: QueueItem): Promise<NonNullable<QueueItem['cut']>> {
  const w = getWorker()
  return new Promise((resolve, reject) => {
    let stall: ReturnType<typeof setTimeout>
    const arm = () => {
      clearTimeout(stall)
      stall = setTimeout(() => {
        finish()
        restartWorker() // a stuck conversion: the next item gets a fresh worker
        reject(new Error('Cutting stopped making progress.'))
      }, STALL_MS)
    }
    const finish = () => {
      clearTimeout(stall)
      w.removeEventListener('message', onMessage)
      w.removeEventListener('error', onError)
    }
    const onMessage = ({ data }: MessageEvent<CutterResponse>) => {
      if (!('job' in data) || data.job !== item.key) return
      if (data.type === 'progress') {
        arm()
        update(item.key, { progress: data.value })
      } else if (data.type === 'done') {
        finish()
        const { video, thumbnail, duration, width, height } = data
        resolve({ video: new Blob([video], { type: 'video/mp4' }), thumbnail, duration, width, height })
      } else if (data.type === 'error') {
        finish()
        reject(new Error(data.message))
      }
    }
    const onError = (event: ErrorEvent) => {
      finish()
      restartWorker()
      reject(new Error(event.message || 'The cutting worker failed.'))
    }
    w.addEventListener('message', onMessage)
    w.addEventListener('error', onError)
    arm()
    w.postMessage({ type: 'cut', job: item.key, file: item.file, start: item.start, end: item.end } satisfies CutterRequest)
  })
}

// --- the upload -------------------------------------------------------------------

/** A failed request: `retry` for network errors and 5xx (503 included), not for other 4xx. */
class UploadError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
  get retry() {
    return this.status === 0 || this.status >= 500
  }
}

async function errorMessage(response: Response) {
  try {
    const body = (await response.json()) as { error?: string }
    return body.error ?? `Error ${response.status}`
  } catch {
    return `Error ${response.status}`
  }
}

async function prepare(item: QueueItem, cut: NonNullable<QueueItem['cut']>, replaces?: string) {
  let response: Response
  try {
    response = await fetch('/api/clips/prepare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        teamId: item.teamId,
        folderId: item.folderId,
        name: item.name,
        durationSeconds: cut.duration,
        width: cut.width,
        height: cut.height,
        videoBytes: cut.video.size,
        thumbnailBytes: cut.thumbnail.size,
        sourceFileName: item.file.name,
        sourceStart: item.start,
        sourceEnd: item.end,
        replaces,
      }),
    })
  } catch {
    throw new UploadError('No connection to the server.', 0)
  }
  if (!response.ok) throw new UploadError(await errorMessage(response), response.status)
  const { id, token, expiresAt } = (await response.json()) as { id: string; token: string; expiresAt: string }
  return { id, token, expiresAt: Date.parse(expiresAt) }
}

/** PUT with upload progress (fetch has none) and a stall timeout. */
function put(url: string, token: string, body: Blob, onProgress: (value: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    let stall: ReturnType<typeof setTimeout>
    const arm = () => {
      clearTimeout(stall)
      stall = setTimeout(() => xhr.abort(), STALL_MS)
    }
    xhr.open('PUT', url)
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (event) => {
      arm()
      if (event.lengthComputable) onProgress(event.loaded / event.total)
    }
    xhr.onload = () => {
      clearTimeout(stall)
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let message = `Error ${xhr.status}`
      try {
        message = (JSON.parse(xhr.responseText) as { error?: string }).error ?? message
      } catch {}
      reject(new UploadError(message, xhr.status))
    }
    xhr.onerror = xhr.onabort = () => {
      clearTimeout(stall)
      reject(new UploadError('The upload was interrupted.', 0))
    }
    arm()
    xhr.send(body)
  })
}

async function uploadOnce(item: QueueItem, cut: NonNullable<QueueItem['cut']>, fresh: boolean) {
  let { prepared } = item
  // Reuse the pending upload while its token is valid (a minute of margin), else prepare
  // again, replacing it. A fresh prepare also refreshes the session (it goes through proxy.ts).
  if (!prepared || fresh || prepared.expiresAt - Date.now() < 60_000) {
    update(item.key, { state: 'preparing', progress: 0 })
    prepared = await prepare(item, cut, prepared?.id)
    update(item.key, { prepared })
  }
  update(item.key, { state: 'uploading', progress: 0 })
  const base = `/api/clips/upload/${prepared.id}`
  const total = cut.thumbnail.size + cut.video.size
  await put(`${base}/thumbnail`, prepared.token, cut.thumbnail, (v) =>
    update(item.key, { progress: (v * cut.thumbnail.size) / total }),
  )
  await put(`${base}/video`, prepared.token, cut.video, (v) =>
    update(item.key, { progress: (cut.thumbnail.size + v * cut.video.size) / total }),
  )
}

async function upload(item: QueueItem, cut: NonNullable<QueueItem['cut']>) {
  for (let attempt = 0; ; attempt++) {
    try {
      // After a failure, prepare again: the session may have needed a refresh (503), or
      // the pending upload expired.
      await uploadOnce(item, cut, attempt > 0)
      return
    } catch (error) {
      const retryable = error instanceof UploadError && error.retry
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) throw error
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]))
      item = items.find((i) => i.key === item.key) ?? item
    }
  }
}

// --- the loop -------------------------------------------------------------------------

async function process() {
  if (running) return
  running = true
  try {
    for (;;) {
      const next = items.find((item) => item.state === 'waiting')
      if (!next) break
      let cut = next.cut
      if (!cut) {
        update(next.key, { state: 'cutting', progress: 0 })
        try {
          cut = await cutInWorker(next)
          update(next.key, { cut })
        } catch (error) {
          update(next.key, { state: 'failed', failedAt: 'cutting', error: (error as Error).message })
          continue
        }
      }
      try {
        await upload(items.find((i) => i.key === next.key) ?? next, cut)
        // Saved: drop the bytes, keep the line so the coach sees it.
        update(next.key, { state: 'saved', progress: 1, cut: undefined, prepared: undefined })
      } catch (error) {
        update(next.key, { state: 'failed', failedAt: 'uploading', error: (error as Error).message })
      }
    }
  } finally {
    running = false
  }
}

export function enqueue(clip: Pick<QueueItem, 'name' | 'folderId' | 'teamId' | 'file' | 'start' | 'end'>) {
  items = [...items, { ...clip, key: crypto.randomUUID(), state: 'waiting', progress: 0 }]
  emit()
  void process()
}

export function retry(key: string) {
  update(key, { state: 'waiting', progress: 0, failedAt: undefined, error: undefined })
  void process()
}

/** Removes an item that isn't being worked on (failed, waiting or saved). */
export function discard(key: string) {
  items = items.filter((item) => !(item.key === key && ['failed', 'waiting', 'saved'].includes(item.state)))
  emit()
}

export function clearSaved() {
  items = items.filter((item) => item.state !== 'saved')
  emit()
}
