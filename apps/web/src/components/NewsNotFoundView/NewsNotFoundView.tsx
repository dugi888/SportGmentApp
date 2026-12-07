'use client'

import { H1, Paragraph, YStack } from '@sportgment/ui'
import { BackToNewsLink } from '@/components/BackToNewsLink'

export function NewsNotFoundView() {
  return (
    <YStack gap="4">
      <H1 fontSize="4xl">Post not found</H1>
      <Paragraph>This post does not exist or has been removed.</Paragraph>
      <BackToNewsLink />
    </YStack>
  )
}
