'use client'

import { StatusView } from '@/components/StatusView'

/**
 * Errors while rendering a page, including "signed in, but the server can't be reached"
 * (requireUser throws then, instead of pretending the user is signed out).
 */
export default function Error({ retry }: { error: unknown; retry: () => void }) {
  return (
    <StatusView
      title="Something went wrong"
      message="We couldn't load this page. The server may be unreachable at the moment."
      onRetry={retry}
    />
  )
}
