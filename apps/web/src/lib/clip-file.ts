import 'server-only'
import { parseRange } from '@sportgment/backend/clips'
import { authorize } from './auth'
import { clipStore, noStore } from './clips'

/**
 * GET for a clip's video or thumbnail: the read check (another team's clip is a 404, like
 * a missing one), then the file, with single-range support so the player can seek.
 */
export async function serveClipFile(request: Request, id: string, kind: 'video' | 'thumbnail'): Promise<Response> {
  const store = await clipStore()
  const clip = await store.getClip(id)
  const viewer = await authorize('video-clips', { action: 'read', record: clip })
  if (viewer instanceof Response) return viewer

  const file = await store.openFile(id, kind)
  if (!file) return Response.json({ error: 'Not found' }, { status: 404, headers: noStore })

  const headers = {
    ...noStore,
    'Accept-Ranges': 'bytes',
    'Content-Type': kind === 'video' ? 'video/mp4' : 'image/jpeg',
  }
  const range = parseRange(request.headers.get('range'), file.size)
  if (range.kind === 'unsatisfiable') {
    return new Response(null, { status: 416, headers: { ...headers, 'Content-Range': `bytes */${file.size}` } })
  }
  if (range.kind === 'full') {
    return new Response(file.stream(), { headers: { ...headers, 'Content-Length': String(file.size) } })
  }
  const { start, end } = range
  return new Response(file.stream({ start, end }), {
    status: 206,
    headers: { ...headers, 'Content-Length': String(end - start + 1), 'Content-Range': `bytes ${start}-${end}/${file.size}` },
  })
}
