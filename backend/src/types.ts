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

export type NewsImage = {
  /** Absolute URL or a path served by the app (e.g. /images/news/n1.svg). */
  src: string
  /** Describes the image for screen readers. */
  alt: string
  /** Visible text shown with the image (e.g. in a gallery). */
  caption?: string
}

export type NewsItem = {
  id: string
  title: string
  summary: string
  category: NewsCategory
  author: string
  /** ISO 8601 date-time */
  publishedAt: string
  /** Full text, one string per paragraph. */
  body: string[]
  image?: NewsImage
  /** Extra photos shown as a gallery on the post page. */
  gallery?: NewsImage[]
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
