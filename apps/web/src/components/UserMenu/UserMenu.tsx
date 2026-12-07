import { authBackendKind } from '@sportgment/backend'
import { UserMenuView } from '@/components/UserMenuView'
import { getCurrentUser } from '@/lib/auth'

/**
 * The top bar's user slot (Server Component). It reads the session, so the root layout
 * renders it inside <Suspense>: every page's static shell stays prerendered and only
 * this slot streams in.
 */
export async function UserMenu() {
  const state = await getCurrentUser()
  return <UserMenuView state={state} demoMode={authBackendKind() === 'mock'} />
}
