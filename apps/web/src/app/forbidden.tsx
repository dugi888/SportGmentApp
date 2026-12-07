'use client'

import { StatusView } from '@/components/StatusView'

/** Shown by `forbidden()` (requireRole) when the user lacks the role. */
export default function Forbidden() {
  return (
    <StatusView
      title="No access"
      message="Your account doesn't have the role this page needs."
    />
  )
}
