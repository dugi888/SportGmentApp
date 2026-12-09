import { authorizeAccess } from '@/lib/auth'
import { trainingsFor } from '@/lib/trainings'

/**
 * Members only: 401 for guests, 403 for fans, 503 when sign-in can't be checked.
 * Players get the trainings they take part in, everyone with `R` gets all of them.
 */
export async function GET() {
  const viewer = await authorizeAccess('read', 'trainings')
  if (viewer instanceof Response) return viewer
  return Response.json(await trainingsFor(viewer))
}
