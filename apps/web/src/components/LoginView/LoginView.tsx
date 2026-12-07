'use client'

import { H1, Paragraph, SgCard, YStack } from '@sportgment/ui'
import { LoginForm } from '@/components/LoginForm'

export function LoginView() {
  return (
    <YStack gap="6" maxW={440} w="100%" mx="auto" py="6 max-sm:0">
      <YStack gap="2">
        <H1 fontSize="6xl" lineHeight="6xl" fontWeight="800" m="0">
          Sign in
        </H1>
        <Paragraph size="lg" color="color-10">
          Players, coaches and staff see trainings and team news. Fans keep up with the club.
        </Paragraph>
      </YStack>
      <SgCard p="6 max-sm:5">
        <LoginForm />
      </SgCard>
    </YStack>
  )
}
