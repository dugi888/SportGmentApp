import { checkUpload, clipErrorResponse, noStore } from '@/lib/clips'

/**
 * Step 2: the thumbnail (raw JPEG body). Excluded from proxy.ts, so it checks the token
 * and the live session itself (checkUpload). Streams to disk; never buffered whole.
 */
export async function PUT(request: Request, { params }: RouteContext<'/api/clips/upload/[id]/thumbnail'>) {
  const { id } = await params
  const checked = await checkUpload(request, id, 'thumbnail')
  if (checked instanceof Response) return checked
  try {
    await checked.store.receiveThumbnail(id, request.body!)
    return new Response(null, { status: 204, headers: noStore })
  } catch (error) {
    return clipErrorResponse(error)
  }
}
