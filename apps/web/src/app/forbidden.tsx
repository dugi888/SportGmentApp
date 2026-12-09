'use client'

import { StatusView } from '@/components/StatusView'

/** Shown by `forbidden()` (requirePermission, requireAccess, requireRole) when the user may not do this. */
export default function Forbidden() {
  return (
    <StatusView
      title="No access"
      message="Your account doesn't have permission to open this page."
    />
  )
}
