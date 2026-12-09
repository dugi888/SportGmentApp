import { serveClipFile } from '@/lib/clip-file'

/** The clip's JPEG thumbnail. */
export async function GET(request: Request, { params }: RouteContext<'/api/clips/[id]/thumbnail'>) {
  const { id } = await params
  return serveClipFile(request, id, 'thumbnail')
}
