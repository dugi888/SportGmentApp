export type Team = {
  id: string
  name: string
  sport: string
  founded: number
  city: string
  stadium: string
}

export type PlayerPosition = 'goalkeeper' | 'defender' | 'midfielder' | 'forward'
export type PlayerStatus = 'available' | 'injured' | 'absent'

export type Player = {
  id: string
  firstName: string
  lastName: string
  number: number
  position: PlayerPosition
  status: PlayerStatus
}

export type NewsCategory = 'article' | 'interview' | 'match-report'

export type NewsItem = {
  id: string
  title: string
  summary: string
  category: NewsCategory
  /** ISO 8601 date-time */
  publishedAt: string
}

export type TrainingType = 'recovery' | 'tactical' | 'fitness' | 'video'

export type Training = {
  id: string
  title: string
  type: TrainingType
  location: string
  /** ISO 8601 date-time */
  startsAt: string
  durationMinutes: number
}
