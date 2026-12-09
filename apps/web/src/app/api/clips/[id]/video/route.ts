import { serveClipFile } from '@/lib/clip-file'

/** The clip's MP4, with HTTP Range for seeking. */
export async function GET(request: Request, { params }: RouteContext<'/api/clips/[id]/video'>) {
  const { id } = await params
  return serveClipFile(request, id, 'video')
}
