import { canSome } from '@sportgment/backend'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ClipLibrary } from '@/components/ClipLibrary'
import { requireAccess } from '@/lib/auth'
import { activeTeam, loadClipLibrary } from '@/lib/clips'
import styles from './page.module.css'

export const metadata: Metadata = { title: 'Video clips' }

/**
 * The clip library: players of the team watch, coaches, staff and admins also manage.
 * proxy.ts redirects guests early; requireAccess is the real check, and the store lists
 * only the viewer's teams (rule 8).
 */
export default function ClipsPage() {
  return (
    <Suspense fallback={<div className={styles.skeleton} aria-busy aria-label="Loading clips" />}>
      <Clips />
    </Suspense>
  )
}

async function Clips() {
  const user = (await requireAccess('/clips', 'read', 'video-clips'))!
  const { storage, folders, clips } = await loadClipLibrary(user)
  return (
    <ClipLibrary
      folders={folders}
      clips={clips}
      storage={storage}
      canManage={canSome(user, 'update', 'video-clips')}
      canCut={canSome(user, 'create', 'video-clips')}
      teamId={activeTeam(user)}
    />
  )
}
