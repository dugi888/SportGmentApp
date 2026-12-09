import 'server-only'
import { type PolicyUser, type Training, canAll, filterReadable, getTrainings } from '@sportgment/backend'
import { cacheLife } from 'next/cache'

/** A training as one viewer may see it. Only those who see all trainings get the participant list. */
export type TrainingView = Omit<Training, 'participantIds'> & { participantIds?: string[] }

/** Shared cache: every training, the same for everyone. The check happens after it. */
async function loadTrainings() {
  'use cache'
  cacheLife('hours')
  return getTrainings()
}

/** One training as stored, or undefined. Check it with `authorize`/`requirePermission` before showing it. */
export async function loadTraining(id: string): Promise<Training | undefined> {
  return (await loadTrainings()).find((training) => training.id === id)
}

/** What a viewer sees of a training they may read: participants only with `R`. */
export function trainingView(viewer: PolicyUser | null, training: Training): TrainingView {
  if (canAll(viewer, 'read', 'trainings')) return training
  const view: TrainingView = { ...training }
  delete view.participantIds
  return view
}

/**
 * The trainings this viewer may read: all of them for `R` (coach, staff, medical, admin),
 * the ones they take part in for `r` (players), none otherwise.
 */
export async function trainingsFor(viewer: PolicyUser | null): Promise<TrainingView[]> {
  const readable = filterReadable(viewer, 'trainings', await loadTrainings())
  return readable.map((training) => trainingView(viewer, training))
}
