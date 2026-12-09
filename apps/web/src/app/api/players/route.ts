import { getViewer } from '@/lib/auth'
import { squadFor } from '@/lib/squad'

/** The squad is public; each player's status (availability) only for members who may read it. */
export async function GET() {
  return Response.json(await squadFor(await getViewer()))
}
