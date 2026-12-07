'use client'

import { SgCard, SizableText, YStack } from '@sportgment/ui'

/** The account page's shape while the session is read. */
export function AccountSkeleton() {
  return (
    <YStack gap="6" maxW={640} aria-busy>
      <YStack gap="1">
        <SizableText size="lg" color="color-10">
          My account
        </SizableText>
        <YStack h={56} w="60%" rounded="sm" bg="color-3" />
      </YStack>
      <SgCard gap="5" p="5">
        {[140, 220].map((width, i) => (
          <YStack key={i} gap="2">
            <YStack h={14} w={60} rounded="xs" bg="color-3" />
            <YStack h={22} w={width} rounded="xs" bg="color-3" />
          </YStack>
        ))}
      </SgCard>
    </YStack>
  )
}
