'use client'

import { H1, Paragraph, SgCard, YStack } from '@sportgment/ui'
import { LoginForm } from '@/components/LoginForm'

export function LoginView() {
  return (
    <YStack gap="5" maxW={420} w="100%" mx="auto" py="6 max-sm:2">
      <YStack gap="2">
        <H1 fontSize="4xl">Sign in</H1>
        <Paragraph color="color-10">Members sign in to see team features.</Paragraph>
      </YStack>
      <SgCard p="5">
        <LoginForm />
      </SgCard>
    </YStack>
  )
}
