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
  /** User ids of the people taking part. A player reads only these trainings (lowercase `r`). */
  participantIds: string[]
}

// ---------------------------------------------------------------------------
// Authentication. Shapes mirror ASP.NET Identity's MapIdentityApi (bearer mode)
// plus the custom `GET /me` endpoint (see docu/plans/202612071713-authentication.md).
// ---------------------------------------------------------------------------

/** Every role in one place: a new role is one more entry here. */
export const ROLES = ['fan', 'player', 'coach', 'staff', 'medical', 'admin'] as const
export type Role = (typeof ROLES)[number]

export type LoginRequest = {
  email: string
  password: string
}

/** Identity's `AccessTokenResponse`. The tokens are opaque strings: never parse them. */
export type AccessTokenResponse = {
  tokenType: 'Bearer'
  accessToken: string
  /** Seconds until the access token expires. */
  expiresIn: number
  refreshToken: string
}

/** ProblemDetails `detail` values of a failed `POST /login`. */
export type AuthErrorDetail = 'Failed' | 'LockedOut' | 'NotAllowed' | 'RequiresTwoFactor'

export type LoginResult =
  | { ok: true; tokens: AccessTokenResponse }
  | { ok: false; error: AuthErrorDetail }

/** `rejected`: the refresh token is invalid or expired (a definitive answer: sign out). */
export type RefreshResult = { ok: true; tokens: AccessTokenResponse } | { ok: false; error: 'rejected' }

/** `GET /me` */
export type AuthUser = {
  id: string
  email: string
  displayName: string
  /** One or more roles; every account has at least `fan`. */
  roles: Role[]
  /** Teams or categories the user belongs to (video analyses are visible per team). */
  teamIds: string[]
}
