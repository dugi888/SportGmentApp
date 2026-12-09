import type { Metadata } from 'next'
import { Suspense } from 'react'
import { PermissionsView } from '@/components/PermissionsView'
import { requireAccess } from '@/lib/auth'

export const metadata: Metadata = { title: 'Permissions' }

/**
 * The whole permission matrix. Needs `R` on users (staff, admin): reading every account's
 * roles. proxy.ts redirects guests early; requireAccess is the real check.
 */
export default function PermissionsPage() {
  return (
    <Suspense fallback={<PermissionsView loading />}>
      <Permissions />
    </Suspense>
  )
}

async function Permissions() {
  await requireAccess('/admin/permissions', 'read', 'users', 'all')
  return <PermissionsView />
}
