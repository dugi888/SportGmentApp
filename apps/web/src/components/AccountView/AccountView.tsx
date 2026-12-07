'use client'

import type { Role } from '@sportgment/backend'
import { CategoryTag, H1, Paragraph, SgCard, SizableText, XStack, YStack } from '@sportgment/ui'
import type { CurrentUser } from '@/lib/auth'
import { roleLabel } from '@/lib/roles'

/** Roles that carry team duties get the club colour; `fan` (everyone's baseline) stays neutral. */
const teamRoles: readonly Role[] = ['player', 'coach', 'staff', 'admin']

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <YStack gap="1.5">
      <SizableText size="sm" color="color-8">
        {label}
      </SizableText>
      {children}
    </YStack>
  )
}

export function AccountView({ user }: { user: CurrentUser }) {
  return (
    <YStack gap="6" maxW={640}>
      <YStack gap="1">
        <SizableText size="lg" color="color-10">
          My account
        </SizableText>
        <H1 fontSize="6xl max-sm:5xl" lineHeight="6xl max-sm:5xl" fontWeight="800" m="0">
          {user.displayName}
        </H1>
      </YStack>
      <SgCard gap="5" p="5">
        <Field label="Roles">
          <XStack gap="2" flexWrap="wrap" render="ul" aria-label="Roles" m="0" p="0">
            {user.roles.map((role) => (
              <YStack key={role} render="li" listStyleType="none">
                <CategoryTag tone={teamRoles.includes(role) ? 'brand' : 'neutral'}>{roleLabel[role]}</CategoryTag>
              </YStack>
            ))}
          </XStack>
        </Field>
        <Field label="Email">
          <Paragraph>{user.email}</Paragraph>
        </Field>
      </SgCard>
    </YStack>
  )
}
