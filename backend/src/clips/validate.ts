import { ALL_FORMATS, FilePathSource, Input } from 'mediabunny'
import { ClipInvalidError } from './errors'

/** First bytes of every JPEG. */
export function isJpeg(head: Uint8Array): boolean {
  return head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff
}

/** An MP4 starts with a box whose type is `ftyp` (bytes 4–7). */
export function isMp4(head: Uint8Array): boolean {
  return head.length >= 8 && head[4] === 0x66 && head[5] === 0x74 && head[6] === 0x79 && head[7] === 0x70
}

export type VideoFacts = { durationSeconds: number; width: number; height: number }

/**
 * Reads the uploaded clip with Mediabunny (container only, no decoding; confirmed in the
 * spike) and checks it's what the app produces: an H.264 MP4 without audio.
 */
export async function readVideoFacts(path: string): Promise<VideoFacts> {
  const input = new Input({ source: new FilePathSource(path), formats: ALL_FORMATS })
  try {
    const format = await input.getFormat()
    if (format.name !== 'MP4') throw new ClipInvalidError('The clip must be an MP4 file.')
    const video = await input.getPrimaryVideoTrack()
    if (!video || (await video.getCodec()) !== 'avc') throw new ClipInvalidError('The clip must be H.264 video.')
    if (await input.getPrimaryAudioTrack()) throw new ClipInvalidError('Clips are saved without sound.')
    return { durationSeconds: await input.computeDuration(), width: video.displayWidth, height: video.displayHeight }
  } catch (error) {
    if (error instanceof ClipInvalidError) throw error
    throw new ClipInvalidError('The clip could not be read as a video.')
  } finally {
    input.dispose()
  }
}

/** How far the measured duration may differ from the prepared one. */
export const DURATION_TOLERANCE_SECONDS = 0.5

const NAME_MAX = 100

/** Trims a clip or folder name and checks it; returns the trimmed name. */
export function cleanName(name: unknown, what: 'clip' | 'folder'): string {
  if (typeof name !== 'string') throw new ClipInvalidError(`The ${what} needs a name.`)
  const trimmed = name.trim().replace(/\s+/g, ' ')
  if (!trimmed) throw new ClipInvalidError(`The ${what} needs a name.`)
  if (trimmed.length > NAME_MAX) throw new ClipInvalidError(`The ${what} name can be at most ${NAME_MAX} characters.`)
  return trimmed
}

export const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'accent' }) === 0
