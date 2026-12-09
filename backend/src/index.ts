/**
 * Mock backend. Data lives in ../data/*.json and is exposed through async
 * functions so callers already behave as if talking to a real API. Replace
 * the implementations here when a real backend exists.
 */
import newsData from '../data/news.json'
import playersData from '../data/players.json'
import teamData from '../data/team.json'
import trainingsData from '../data/trainings.json'
import type { NewsItem, Player, Team, Training } from './types'

export type * from './types'
export { ROLES } from './types'

const team = teamData as Team
const players = playersData as Player[]
const news = newsData as NewsItem[]
const trainings = trainingsData as Training[]

export async function getTeam(): Promise<Team> {
  return team
}

export async function getPlayers(): Promise<Player[]> {
  return [...players].sort((a, b) => a.number - b.number)
}

export async function getPlayer(id: string): Promise<Player | undefined> {
  return players.find((p) => p.id === id)
}

/** Newest first. */
export async function getNews(): Promise<NewsItem[]> {
  return [...news].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
}

export async function getNewsItem(id: string): Promise<NewsItem | undefined> {
  return news.find((n) => n.id === id)
}

/** Soonest first. */
export async function getTrainings(): Promise<Training[]> {
  return [...trainings].sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

/** Authentication (mock or real API, chosen by AUTH_BACKEND). */
export {
  AuthUnavailableError,
  assertAuthConfig,
  authBackendKind,
  getMe,
  login,
  refresh,
} from './auth'
export type { AuthBackend, AuthBackendKind } from './auth'

/** Authorization policy (also importable alone as `@sportgment/backend/permissions`). */
export * from './permissions'
