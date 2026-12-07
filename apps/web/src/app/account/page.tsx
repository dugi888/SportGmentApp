import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AccountSkeleton } from '@/components/AccountSkeleton'
import { AccountView } from '@/components/AccountView'
import { requireUser } from '@/lib/auth'

export const metadata: Metadata = { title: 'My account' }

/** Members only. proxy.ts redirects guests early; requireUser is the real check. */
export default function AccountPage() {
  return (
    <Suspense fallback={<AccountSkeleton />}>
      <Account />
    </Suspense>
  )
}

async function Account() {
  const user = await requireUser('/account')
  return <AccountView user={user} />
}
