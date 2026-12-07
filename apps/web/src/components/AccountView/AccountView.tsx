'use client'

import { H1, Paragraph, SgCard, SizableText, XStack, YStack } from '@sportgment/ui'
import type { CurrentUser } from '@/lib/auth'
import { roleLabel } from '@/lib/roles'

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <YStack gap="1">
      <SizableText size="sm" color="color-10">
        {label}
      </SizableText>
      {children}
    </YStack>
  )
}

export function AccountView({ user }: { user: CurrentUser }) {
  return (
    <YStack gap="5" maxW={640}>
      <H1 fontSize="4xl">My account</H1>
      <SgCard gap="4">
        <Field label="Name">
          <Paragraph fontWeight="600">{user.displayName}</Paragraph>
        </Field>
        <Field label="Email">
          <Paragraph>{user.email}</Paragraph>
        </Field>
        <Field label="Roles">
          <XStack gap="2" flexWrap="wrap" render="ul" aria-label="Roles" m="0" p="0">
            {user.roles.map((role) => (
              <XStack key={role} render="li" px="2" py="1" rounded="md" bg="color-4" listStyleType="none">
                <SizableText size="sm" fontWeight="600">
                  {roleLabel[role]}
                </SizableText>
              </XStack>
            ))}
          </XStack>
        </Field>
      </SgCard>
    </YStack>
  )
}
