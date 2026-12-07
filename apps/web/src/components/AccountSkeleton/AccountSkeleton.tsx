'use client'

import { H1, SgCard, YStack } from '@sportgment/ui'

/** The account page's shape while the session is read. */
export function AccountSkeleton() {
  return (
    <YStack gap="5" maxW={640} aria-busy>
      <H1 fontSize="4xl">My account</H1>
      <SgCard gap="4">
        {[160, 220, 120].map((width, i) => (
          <YStack key={i} gap="2">
            <YStack h={14} w={60} rounded="sm" bg="color-3" />
            <YStack h={20} w={width} rounded="sm" bg="color-3" />
          </YStack>
        ))}
      </SgCard>
    </YStack>
  )
}
