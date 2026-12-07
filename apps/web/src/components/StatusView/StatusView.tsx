'use client'

import { Button, H1, Paragraph, YStack } from '@sportgment/ui'
import Link from 'next/link'

type StatusViewProps = {
  title: string
  message: string
  /** Shows a "Try again" button. */
  onRetry?: () => void
}

/** Full-page message: errors, 403 and similar states. */
export function StatusView({ title, message, onRetry }: StatusViewProps) {
  return (
    <YStack gap="4" maxW={560}>
      <H1 fontSize="4xl">{title}</H1>
      <Paragraph>{message}</Paragraph>
      <YStack items="flex-start" gap="3">
        {onRetry ? <Button onPress={onRetry}>Try again</Button> : null}
        <Link href="/" className="sg-link">
          <Paragraph textDecorationLine="underline">Go to the home page</Paragraph>
        </Link>
      </YStack>
    </YStack>
  )
}
