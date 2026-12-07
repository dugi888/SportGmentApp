import 'server-only'
import { AuthUnavailableError, getMe, type Role } from '@sportgment/backend'
import { cacheLife, cacheTag } from 'next/cache'
import { cookies } from 'next/headers'
import { forbidden, redirect } from 'next/navigation'
import { loginPath } from './redirect'
import { SESSION_COOKIE, type SessionData, unsealSession } from './session'

/**
 * Data Access Layer: the only place that turns the session cookie into a user.
 * Call it close to the data, in every page, Server Action and Route Handler that needs
 * a user. Hiding a link or a menu item is not authorization.
 */

/** What the client may see about the current user (never the tokens). */
export type CurrentUser = {
  id: string
  email: string
  displayName: string
  roles: Role[]
}

export type AuthState =
  | { status: 'signed-in'; user: CurrentUser }
  | { status: 'guest' }
  /** Signed in, but the identity provider can't be reached right now. Not a sign-out. */
  | { status: 'unavailable' }

/** The raw session (with tokens). Server-only; don't pass it to Client Components. */
export async function getSession(): Promise<SessionData | null> {
  return unsealSession((await cookies()).get(SESSION_COOKIE)?.value)
}

/**
 * The signed-in user, from the API's `GET /me`.
 * `'use cache: private'` is the cache scope that may read cookies; the result is kept
 * in the browser only (never on the server). Tagged `user:<id>` so Server Actions that
 * change the user's roles can call `updateTag` and show them immediately.
 */
export async function getCurrentUser(): Promise<AuthState> {
  'use cache: private'
  const session = await getSession()
  if (!session) return { status: 'guest' }
  cacheTag(`user:${session.userId}`)

  // proxy.ts refreshes tokens before they expire. An expired token here means the
  // refresh failed transiently (API down or slow): the cookie was kept on purpose.
  if (session.accessExpiresAt <= Date.now()) {
    cacheLife('seconds')
    return { status: 'unavailable' }
  }

  try {
    const me = await getMe(session.accessToken)
    if (!me) return { status: 'guest' } // token rejected by the API (e.g. revoked)
    return {
      status: 'signed-in',
      user: { id: me.id, email: me.email, displayName: me.displayName, roles: me.roles },
    }
  } catch (error) {
    if (error instanceof AuthUnavailableError) {
      cacheLife('seconds')
      return { status: 'unavailable' }
    }
    throw error
  }
}

/**
 * The signed-in user, or: a guest is redirected to sign in (and back to `nextPath`
 * afterwards); `unavailable` throws, so the nearest error.tsx offers a retry.
 */
export async function requireUser(nextPath: string): Promise<CurrentUser> {
  const state = await getCurrentUser()
  if (state.status === 'guest') redirect(loginPath(nextPath))
  if (state.status === 'unavailable') throw new AuthUnavailableError()
  return state.user
}

/** Like `requireUser`, and the user must have at least one of `roles` (otherwise 403). */
export async function requireRole(nextPath: string, ...roles: Role[]): Promise<CurrentUser> {
  const user = await requireUser(nextPath)
  if (!user.roles.some((role) => roles.includes(role))) forbidden()
  return user
}
