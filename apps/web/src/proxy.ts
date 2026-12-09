import { refresh } from '@sportgment/backend'
import { type NextRequest, NextResponse } from 'next/server'
import { loginPath } from '@/lib/redirect'
import {
  REFRESH_WINDOW_MS,
  SESSION_COOKIE,
  type SessionData,
  clearedSessionCookieOptions,
  sealSession,
  sessionCookieOptions,
  sessionFromTokens,
  unsealSession,
} from '@/lib/session'

/**
 * Runs before every page, Server Action and Route Handler request (see `config`).
 *
 * 1. Token refresh. This is a deliberate exception to "no network calls in the proxy":
 *    cookies can't be written while a Server Component renders, and this is the only
 *    place that runs before every render and can rewrite the cookie. The proxy only
 *    calls the API when the access token expires within 5 minutes (about once an hour
 *    per user), with a 1.5 s timeout:
 *    - success → new cookie, for this request and the browser
 *    - definitive rejection → cookie deleted (guest)
 *    - transient failure (timeout, network, 5xx) → cookie kept unchanged, never a sign-out
 * 2. Optimistic redirects: a visitor without a session cookie who opens a protected page
 *    is sent to /login. This is UX only; pages check the session through the DAL.
 */

/** Path prefixes that need a signed-in user. */
const PROTECTED_PREFIXES = ['/account', '/admin', '/clips']

const REFRESH_TIMEOUT_MS = 1500

function isProtected(pathname: string) {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
}

type RefreshOutcome =
  | { kind: 'refreshed'; session: SessionData }
  | { kind: 'rejected' }
  | { kind: 'unavailable' }

async function refreshSession(session: SessionData): Promise<RefreshOutcome> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'timeout'>((resolve) => {
    timer = setTimeout(() => resolve('timeout'), REFRESH_TIMEOUT_MS)
  })
  try {
    const result = await Promise.race([refresh(session.refreshToken), timeout])
    if (result === 'timeout') return { kind: 'unavailable' }
    if (!result.ok) return { kind: 'rejected' }
    return {
      kind: 'refreshed',
      session: sessionFromTokens(session.userId, result.tokens, session.rememberMe),
    }
  } catch (error) {
    // AuthUnavailableError and anything unexpected: keep the session, don't sign out.
    console.warn('[auth] token refresh failed, keeping the session:', error)
    return { kind: 'unavailable' }
  } finally {
    clearTimeout(timer)
  }
}

/** Continue to the page, forwarding a changed Cookie header to it. */
function continueWith(request: NextRequest) {
  return NextResponse.next({ request: { headers: request.headers } })
}

/** Drop the session (for this request and the browser); protected pages go to /login. */
function signOut(request: NextRequest) {
  request.cookies.delete(SESSION_COOKIE)
  const { pathname, search } = request.nextUrl
  const response = isProtected(pathname)
    ? NextResponse.redirect(new URL(loginPath(`${pathname}${search}`), request.url))
    : continueWith(request)
  response.cookies.set(SESSION_COOKIE, '', clearedSessionCookieOptions())
  return response
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const raw = request.cookies.get(SESSION_COOKIE)?.value

  if (!raw) {
    return isProtected(pathname)
      ? NextResponse.redirect(new URL(loginPath(`${pathname}${search}`), request.url))
      : NextResponse.next()
  }

  const session = await unsealSession(raw)
  if (!session) return signOut(request) // tampered, expired or sealed with an old secret

  // Common path: the token is still fresh, no network call.
  if (session.accessExpiresAt - Date.now() > REFRESH_WINDOW_MS) return NextResponse.next()

  const outcome = await refreshSession(session)
  if (outcome.kind === 'unavailable') return NextResponse.next() // keep the cookie as is
  if (outcome.kind === 'rejected') return signOut(request)

  const sealed = await sealSession(outcome.session)
  request.cookies.set(SESSION_COOKIE, sealed)
  const response = continueWith(request)
  response.cookies.set(SESSION_COOKIE, sealed, sessionCookieOptions(outcome.session.rememberMe))
  return response
}

export const config = {
  matcher: [
    // Everything except build assets, images, static files in public/, and the clip
    // upload routes: the proxy buffers request bodies (10 MB), and those check the token
    // and the session themselves (docu/plans/202612091703-video-clips.md).
    '/((?!_next/static|_next/image|favicon.ico|images/|api/clips/upload/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
