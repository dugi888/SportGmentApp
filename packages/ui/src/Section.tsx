import type { ReactNode } from 'react'
import { H2, YStack } from 'tamagui'

export type SectionProps = {
  title: string
  children: ReactNode
}

/** Titled block of content on a page. */
export function Section({ title, children }: SectionProps) {
  return (
    <YStack gap="3" w="100%">
      <H2 fontSize="2xl">{title}</H2>
      {children}
    </YStack>
  )
}
