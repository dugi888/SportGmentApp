'use client'

import { YStack } from '@sportgment/ui'
import { BackToNewsLink } from '@/components/BackToNewsLink'

/** Placeholder with the post's shape (incl. the 16:9 image), shown while a post streams in. */
export function NewsPostSkeleton() {
  return (
    <YStack gap="5" maxW={720} aria-busy>
      <BackToNewsLink />
      <YStack gap="3">
        <YStack h={16} w={180} rounded="sm" bg="color-3" />
        <YStack h={40} w="80%" rounded="md" bg="color-3" />
        <YStack h={18} w={140} rounded="sm" bg="color-3" />
      </YStack>
      <YStack w="100%" aspectRatio={16 / 9} rounded="lg" bg="color-3" />
      <YStack gap="3">
        {[100, 95, 90, 97, 60].map((width, i) => (
          <YStack key={i} h={20} w={`${width}%`} rounded="sm" bg="color-2" />
        ))}
      </YStack>
    </YStack>
  )
}
