import { getNews, getPlayers, getTeam, getTrainings } from '@sportgment/backend'
import { HomeView } from '@/components/HomeView'

async function loadHome() {
  'use cache'
  const [team, news, trainings, players] = await Promise.all([
    getTeam(),
    getNews(),
    getTrainings(),
    getPlayers(),
  ])
  return { team, news, trainings, players }
}

export default async function HomePage() {
  const data = await loadHome()
  return <HomeView {...data} />
}
