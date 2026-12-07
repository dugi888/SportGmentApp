'use server'

import { type AuthErrorDetail, AuthUnavailableError, getMe, login as backendLogin } from '@sportgment/backend'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { safeNextPath } from '@/lib/redirect'
import {
  SESSION_COOKIE,
  clearedSessionCookieOptions,
  sealSession,
  sessionCookieOptions,
  sessionFromTokens,
} from '@/lib/session'

export type LoginState = {
  error: string
  /** Echoed back so the field keeps its value (never the password). */
  email: string
} | null

const errorMessages: Record<AuthErrorDetail, string> = {
  // Same text whether or not the email exists, so accounts can't be discovered.
  Failed: 'Email or password is incorrect.',
  LockedOut: 'Too many attempts. Try again in a few minutes.',
  NotAllowed: 'Please confirm your email address first.',
  RequiresTwoFactor: 'Two-factor sign-in is not supported yet.',
}

const UNAVAILABLE = "We couldn't reach the server. Try again in a moment."

/**
 * Without JavaScript the hidden `next` field isn't in the form (it streams in), so take
 * `next` from the login page's own URL. It is validated like the field.
 */
async function nextFromReferer(): Promise<string | null> {
  const referer = (await headers()).get('referer')
  if (!referer) return null
  try {
    return new URL(referer).searchParams.get('next')
  } catch {
    return null
  }
}

/** Sign in: validate, call the identity provider, store its tokens in the sealed cookie. */
export async function login(_previous: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim()
  const password = String(formData.get('password') ?? '')
  const rememberMe = formData.get('rememberMe') === 'on'
  const next = safeNextPath(formData.get('next') ?? (await nextFromReferer()))

  if (!email || !password) return { error: 'Enter your email and password.', email }
  if (email.length > 256 || password.length > 256) return { error: errorMessages.Failed, email }

  let session
  try {
    const result = await backendLogin({ email, password })
    if (!result.ok) return { error: errorMessages[result.error], email }
    const me = await getMe(result.tokens.accessToken)
    if (!me) return { error: UNAVAILABLE, email }
    session = sessionFromTokens(me.id, result.tokens, rememberMe)
  } catch (error) {
    if (error instanceof AuthUnavailableError) return { error: UNAVAILABLE, email }
    throw error
  }

  // Setting a cookie in a Server Action re-renders the page with the new session.
  ;(await cookies()).set(SESSION_COOKIE, await sealSession(session), sessionCookieOptions(rememberMe))
  redirect(next)
}

/** Sign out: drop the session cookie. (Calls the API's /logout once it exists.) */
export async function logout(): Promise<void> {
  ;(await cookies()).set(SESSION_COOKIE, '', clearedSessionCookieOptions())
  redirect('/')
}
