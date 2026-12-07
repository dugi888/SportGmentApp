import type { ReactNode } from 'react'
import { H2, YStack } from 'tamagui'

export type SectionProps = {
  title: string
  children: ReactNode
}

/** Titled block of content on a page. The title uses the condensed display face. */
export function Section({ title, children }: SectionProps) {
  return (
    <YStack gap="4" w="100%">
      <H2 fontSize="3xl" lineHeight="3xl" fontWeight="700" m="0">
        {title}
      </H2>
      {children}
    </YStack>
  )
}
