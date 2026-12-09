import 'server-only'
import {
  type Action,
  AuthUnavailableError,
  type Resource,
  type Role,
  type Target,
  can,
  canAll,
  canSome,
  getMe,
} from '@sportgment/backend'
import { cacheLife, cacheTag } from 'next/cache'
import { cookies } from 'next/headers'
import { forbidden, notFound, redirect } from 'next/navigation'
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
  /** Teams or categories the user belongs to (see the authorization plan). */
  teamIds: string[]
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
      user: { id: me.id, email: me.email, displayName: me.displayName, roles: me.roles, teamIds: me.teamIds },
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

// ---------------------------------------------------------------------------
// Authorization (docu/plans/202612091525-authorization.md). The policy itself is
// `can()` in @sportgment/backend; these helpers turn its answer into the response
// each entry point needs, in the order of the plan's "Response precedence" table:
//   identity API unavailable → guest without access → no grant → missing or hidden → refused
// Call them outside any `'use cache'` function: a shared cache would keep one user's answer.
// ---------------------------------------------------------------------------

/** A target whose record wasn't found: same answer as a record the user may not see. */
export type MissingRecord = { action: Exclude<Action, 'create'>; record: null | undefined }

/** How much of a resource the check needs: some records (own-only counts) or all of them. */
export type Scope = 'some' | 'all'

type Outcome =
  | { kind: 'ok'; user: CurrentUser | null }
  | { kind: 'unavailable' | 'sign-in' | 'forbidden' | 'not-found' }

function accessOutcome(state: AuthState, action: Action, resource: Resource, scope: Scope): Outcome {
  if (state.status === 'unavailable') return { kind: 'unavailable' }
  const user = state.status === 'signed-in' ? state.user : null
  const allowed = scope === 'all' ? canAll(user, action, resource) : canSome(user, action, resource)
  if (allowed) return { kind: 'ok', user }
  return user ? { kind: 'forbidden' } : { kind: 'sign-in' }
}

function recordOutcome<R extends Resource>(
  state: AuthState,
  resource: R,
  target: Target<R> | MissingRecord,
): Outcome {
  const access = accessOutcome(state, target.action, resource, 'some')
  if (access.kind !== 'ok') return access
  const { user } = access
  if (target.action !== 'create') {
    if (target.record == null) return { kind: 'not-found' }
    // A record the user may not read looks exactly like a missing one.
    const read = { ...target, action: 'read' } as Target<R>
    if (!can(user, resource, read)) return { kind: 'not-found' }
  }
  if (!can(user, resource, target as Target<R>)) return { kind: 'forbidden' }
  return { kind: 'ok', user }
}

function settle(outcome: Outcome, nextPath: string): CurrentUser | null {
  switch (outcome.kind) {
    case 'ok':
      return outcome.user
    case 'unavailable':
      throw new AuthUnavailableError()
    case 'sign-in':
      redirect(loginPath(nextPath))
    case 'forbidden':
      forbidden()
    case 'not-found':
      notFound()
  }
}

function respond(outcome: Outcome): CurrentUser | null | Response {
  switch (outcome.kind) {
    case 'ok':
      return outcome.user
    case 'unavailable':
      return Response.json({ error: 'Sign-in service unavailable' }, { status: 503, headers: { 'Retry-After': '5' } })
    case 'sign-in':
      return Response.json({ error: 'Sign in required' }, { status: 401 })
    case 'forbidden':
      return Response.json({ error: 'Forbidden' }, { status: 403 })
    case 'not-found':
      return Response.json({ error: 'Not found' }, { status: 404 })
  }
}

/**
 * Pages and Server Actions: may the viewer use this resource at all (e.g. open the
 * trainings page)? Returns the user (`null` for a guest when guests are allowed).
 * `scope: 'all'` needs the uppercase grant, e.g. a page that lists every user.
 */
export async function requireAccess(
  nextPath: string,
  action: Action,
  resource: Resource,
  scope: Scope = 'some',
): Promise<CurrentUser | null> {
  return settle(accessOutcome(await getCurrentUser(), action, resource, scope), nextPath)
}

/**
 * Pages and Server Actions: the check for one record (or a new one). Pass the record as
 * loaded, even if it's missing: missing and hidden records both end in `notFound()`.
 * Server Actions call it before changing anything.
 */
export async function requirePermission<R extends Resource>(
  nextPath: string,
  resource: R,
  target: Target<R> | MissingRecord,
): Promise<CurrentUser | null> {
  return settle(recordOutcome(await getCurrentUser(), resource, target), nextPath)
}

/** Route Handlers: like `requireAccess`, but a refusal is a JSON `Response` to return. */
export async function authorizeAccess(
  action: Action,
  resource: Resource,
  scope: Scope = 'some',
): Promise<CurrentUser | null | Response> {
  return respond(accessOutcome(await getCurrentUser(), action, resource, scope))
}

/** Route Handlers: like `requirePermission`, but a refusal is a JSON `Response` to return. */
export async function authorize<R extends Resource>(
  resource: R,
  target: Target<R> | MissingRecord,
): Promise<CurrentUser | null | Response> {
  return respond(recordOutcome(await getCurrentUser(), resource, target))
}

/**
 * Public pages: who is looking, if anyone. An unavailable identity API counts as a guest
 * here, so a public page degrades to its public content instead of failing.
 */
export async function getViewer(): Promise<CurrentUser | null> {
  const state = await getCurrentUser()
  return state.status === 'signed-in' ? state.user : null
}
