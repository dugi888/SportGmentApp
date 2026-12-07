/**
 * Runs once when a server instance starts: refuse to start with missing auth
 * configuration instead of failing on the first sign-in.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { assertAuthConfig } = await import('@sportgment/backend')
  assertAuthConfig()
  if ((process.env.SESSION_SECRET ?? '').length < 32) {
    throw new Error('SESSION_SECRET must be set (at least 32 characters, see apps/web/.env.example).')
  }
}
