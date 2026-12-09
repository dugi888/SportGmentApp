/**
 * Web Worker: reads the coach's match video and cuts clips from it with Mediabunny
 * (WebCodecs). Runs off the main thread so playback stays smooth. The calls are the ones
 * measured in the spike (docu/plans/202612091703-video-clips.md, "Spike results").
 *
 * Messages in:  { type: 'probe', file }  |  { type: 'cut', job, file, start, end }
 * Messages out: probe result | { type: 'progress', job, value } | { type: 'done', job, … } | { type: 'error', job, message }
 */
import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  CanvasSink,
  Conversion,
  Input,
  Mp4OutputFormat,
  Output,
  QUALITY_MEDIUM,
  canEncodeVideo,
} from 'mediabunny'
import type { CutterRequest, CutterResponse } from './clip-cutter-messages'

const worker = self as unknown as {
  postMessage(message: CutterResponse, transfer?: Transferable[]): void
  onmessage: ((event: MessageEvent<CutterRequest>) => void) | null
}

/** Clips are at most 1080 lines high (larger sources are scaled down). */
const MAX_HEIGHT = 1080
const THUMBNAIL_WIDTH = 640

function openInput(file: File) {
  return new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
}

async function probe(file: File): Promise<CutterResponse> {
  const input = openInput(file)
  try {
    if (!(await canEncodeVideo('avc'))) {
      return { type: 'probe', ok: false, message: "This browser can't create H.264 video. Use a current Chrome or Edge." }
    }
    const track = await input.getPrimaryVideoTrack()
    if (!track) return { type: 'probe', ok: false, message: 'This file has no video.' }
    if (!(await track.canDecode())) {
      const codec = (await track.getCodec()) ?? 'unknown'
      return { type: 'probe', ok: false, message: `This browser can't read the file's video format (${codec}).` }
    }
    return { type: 'probe', ok: true, duration: await input.computeDuration() }
  } catch {
    return { type: 'probe', ok: false, message: "This file can't be read as a video (MP4, MOV, WebM or MKV)." }
  } finally {
    input.dispose()
  }
}

async function cut(job: string, file: File, start: number, end: number) {
  const input = openInput(file)
  try {
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('This file has no video.')
    const target = new BufferTarget()
    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target })
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start, end },
      audio: { discard: true }, // clips are saved without sound
      video: {
        codec: 'avc',
        ...(track.displayHeight > MAX_HEIGHT ? { height: MAX_HEIGHT } : {}),
        quality: QUALITY_MEDIUM,
      },
      copy: false, // re-encode: frame-exact cuts
      showWarnings: false,
    })
    if (!conversion.isValid) throw new Error("This video can't be converted in this browser.")
    conversion.onProgress = (value) => worker.postMessage({ type: 'progress', job, value })
    await conversion.execute()
    const video = target.buffer
    if (!video) throw new Error('The cut produced no video.')

    // Read the result back: its real length and size are what the server will check.
    const result = new Input({ source: new BlobSource(new Blob([video])), formats: ALL_FORMATS })
    const outTrack = await result.getPrimaryVideoTrack()
    const duration = await result.computeDuration()
    const width = outTrack?.displayWidth ?? 0
    const height = outTrack?.displayHeight ?? 0
    const frame = outTrack ? await new CanvasSink(outTrack, { width: THUMBNAIL_WIDTH }).getCanvas(0) : null
    result.dispose()
    if (!frame) throw new Error('No thumbnail could be made.')
    const thumbnail = await (frame.canvas as OffscreenCanvas).convertToBlob({ type: 'image/jpeg', quality: 0.8 })

    worker.postMessage({ type: 'done', job, video, thumbnail, duration, width, height }, [video])
  } catch (error) {
    worker.postMessage({ type: 'error', job, message: error instanceof Error ? error.message : String(error) })
  } finally {
    input.dispose()
  }
}

worker.onmessage = async ({ data }) => {
  if (data.type === 'probe') worker.postMessage(await probe(data.file))
  else void cut(data.job, data.file, data.start, data.end)
}
