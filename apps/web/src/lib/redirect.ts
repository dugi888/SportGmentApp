/**
 * Returns `next` only if it is a path on this site; otherwise `/`.
 * Prevents open redirects such as `?next=https://evil.example` or `?next=//evil.example`.
 */
export function safeNextPath(next: unknown): string {
  if (typeof next !== 'string' || !next.startsWith('/')) return '/'
  // `//host` and `/\host` are protocol-relative URLs in browsers.
  if (next.startsWith('//') || next.startsWith('/\\')) return '/'
  try {
    const url = new URL(next, 'http://sportgment.invalid')
    if (url.origin !== 'http://sportgment.invalid') return '/'
    return `${url.pathname}${url.search}${url.hash}`
  } catch {
    return '/'
  }
}

/** `/login?next=…` for a page the visitor has to sign in for. */
export function loginPath(next: string): string {
  return next === '/' ? '/login' : `/login?next=${encodeURIComponent(next)}`
}
