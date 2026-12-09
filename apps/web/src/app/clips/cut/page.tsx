import type { Metadata } from 'next'
import { Suspense } from 'react'
import { ClipCutter } from '@/components/ClipCutter'
import { StatusView } from '@/components/StatusView'
import { requireAccess } from '@/lib/auth'
import { clipStore, loadClipLibrary } from '@/lib/clips'
import styles from '../page.module.css'

export const metadata: Metadata = { title: 'Cut clips' }

/** The cutting page: coaches, staff and admins (create on video-clips) of a team. */
export default function CutClipsPage() {
  return (
    <Suspense fallback={<div className={styles.skeleton} aria-busy aria-label="Loading" />}>
      <CutClips />
    </Suspense>
  )
}

async function CutClips() {
  const user = (await requireAccess('/clips/cut', 'create', 'video-clips'))!
  if (user.teamIds.length === 0) {
    return (
      <StatusView
        title="No team yet"
        message="Clips belong to a team. Ask staff to add you to your team, then you can cut clips here."
        link={{ href: '/clips', label: 'Go to video clips' }}
      />
    )
  }
  const store = await clipStore()
  const { storage, folders, clips } = await loadClipLibrary(user)
  if (storage === 'disabled') {
    return (
      <StatusView
        title="Clip storage isn't set up"
        message="This deployment can't save clips. Use a server where clip storage is set up."
        link={{ href: '/clips', label: 'Go to video clips' }}
      />
    )
  }
  return (
    <ClipCutter
      teamIds={user.teamIds}
      folders={folders}
      clipNames={clips.map(({ folderId, name }) => ({ folderId, name }))}
      maxSeconds={store.limits().maxSeconds}
    />
  )
}
