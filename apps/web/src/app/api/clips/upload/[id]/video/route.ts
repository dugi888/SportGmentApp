import { checkUpload, clipErrorResponse, noStore } from '@/lib/clips'

/**
 * Step 3: the clip (raw MP4 body). Same checks as the thumbnail; the store then reads
 * the MP4 (H.264, no audio, length and size as prepared) and publishes the clip.
 */
export async function PUT(request: Request, { params }: RouteContext<'/api/clips/upload/[id]/video'>) {
  const { id } = await params
  const checked = await checkUpload(request, id, 'video')
  if (checked instanceof Response) return checked
  try {
    const clip = await checked.store.receiveVideo(id, request.body!)
    return Response.json(clip, { status: 201, headers: noStore })
  } catch (error) {
    return clipErrorResponse(error)
  }
}
