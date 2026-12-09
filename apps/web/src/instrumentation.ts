/**
 * Runs once when a server instance starts: refuse to start with missing auth or clip
 * storage configuration instead of failing on the first sign-in or upload.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return
  const { assertAuthConfig } = await import('@sportgment/backend')
  assertAuthConfig()
  if ((process.env.SESSION_SECRET ?? '').length < 32) {
    throw new Error('SESSION_SECRET must be set (at least 32 characters, see apps/web/.env.example).')
  }
  const { assertClipStorageConfig, getClipStore } = await import('@sportgment/backend/clips')
  await assertClipStorageConfig()
  // Creates the folders and removes what an earlier run left behind (cleanup).
  await (await getClipStore()).cleanup()
}
