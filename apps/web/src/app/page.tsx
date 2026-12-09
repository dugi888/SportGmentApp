import { canSome, getNews, getTeam } from '@sportgment/backend'
import { Suspense } from 'react'
import { HomeView } from '@/components/HomeView'
import { SquadList } from '@/components/SquadList'
import { TrainingList } from '@/components/TrainingList'
import { getViewer } from '@/lib/auth'
import { loadPublicSquad, squadFor } from '@/lib/squad'
import { trainingsFor } from '@/lib/trainings'

/** Public content: the same for everyone, so it is cached and prerendered. */
async function loadHome() {
  'use cache'
  const [team, news, squad] = await Promise.all([getTeam(), getNews(), loadPublicSquad()])
  return { team, news, squad }
}

/**
 * "Next up" for this viewer (reads the session, so it renders inside <Suspense>):
 * players see the trainings they take part in, coach/staff/medical/admin see all,
 * guests get a sign-in hint and fans nothing (they can't read trainings).
 */
async function HomeTrainings() {
  const viewer = await getViewer()
  if (!canSome(viewer, 'read', 'trainings')) return viewer ? null : <TrainingList signIn />
  return <TrainingList trainings={await trainingsFor(viewer)} />
}

/** The squad with availability for members who may read it. */
async function HomeSquad() {
  return <SquadList players={await squadFor(await getViewer())} />
}

export default async function HomePage() {
  const { team, news, squad } = await loadHome()
  return (
    <HomeView
      team={team}
      news={news}
      trainingsSlot={
        <Suspense fallback={<TrainingList loading />}>
          <HomeTrainings />
        </Suspense>
      }
      squadSlot={
        // The public squad (no status) is the fallback, so names are in the prerendered shell.
        <Suspense fallback={<SquadList players={squad} />}>
          <HomeSquad />
        </Suspense>
      }
    />
  )
}
