'use client'

import { H1, Paragraph, PrimaryButton, SizableText, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'

type StatusViewProps = {
  title: string
  message: string
  /** Shows a "Try again" button. */
  onRetry?: () => void
  /** Where the secondary link goes (default: the home page). */
  link?: { href: string; label: string }
}

/** Full-page message: errors, 403, not found. Says what happened and what to do next. */
export function StatusView({ title, message, onRetry, link = { href: '/', label: 'Go to the home page' } }: StatusViewProps) {
  return (
    <YStack gap="5" maxW={600} py="6 max-sm:2">
      <H1 fontSize="6xl max-sm:5xl" lineHeight="6xl max-sm:5xl" fontWeight="800" m="0">
        {title}
      </H1>
      <Paragraph size="lg" color="color-10">
        {message}
      </Paragraph>
      <XStack items="center" gap="5" flexWrap="wrap">
        {onRetry ? <PrimaryButton onPress={onRetry}>Try again</PrimaryButton> : null}
        <Link href={link.href} className="sg-text-link">
          <SizableText fontWeight="600">{link.label}</SizableText>
        </Link>
      </XStack>
    </YStack>
  )
}
