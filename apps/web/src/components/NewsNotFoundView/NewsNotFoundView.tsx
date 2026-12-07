'use client'

import { StatusView } from '@/components/StatusView'

export function NewsNotFoundView() {
  return (
    <StatusView
      title="Post not found"
      message="This post doesn't exist or has been removed. The news page lists everything the club has published."
      link={{ href: '/news', label: 'Go to all news' }}
    />
  )
}
