import { authorize } from '@/lib/auth'
import { loadTraining, trainingView } from '@/lib/trainings'

/**
 * One training. A training the viewer may not read (a player who doesn't take part)
 * answers 404, exactly like an id that doesn't exist, so it doesn't reveal that it exists.
 */
export async function GET(_request: Request, { params }: RouteContext<'/api/trainings/[id]'>) {
  const { id } = await params
  const training = await loadTraining(id)
  const viewer = await authorize('trainings', { action: 'read', record: training })
  if (viewer instanceof Response) return viewer
  return Response.json(trainingView(viewer, training!))
}
