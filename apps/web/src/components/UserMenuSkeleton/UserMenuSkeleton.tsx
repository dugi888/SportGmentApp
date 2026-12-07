'use client'

import { YStack } from '@sportgment/ui'

/** Placeholder with the user slot's size while the session is read. */
export function UserMenuSkeleton() {
  return <YStack w={96} h={32} rounded="md" bg="color-3" aria-hidden />
}
