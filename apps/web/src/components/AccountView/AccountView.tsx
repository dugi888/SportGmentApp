'use client'

import type { Role } from '@sportgment/backend'
import { RESOURCES, type Resource } from '@sportgment/backend/permissions'
import { CategoryTag, H1, Paragraph, SgCard, SizableText, XStack, YStack } from '@sportgment/ui'
import { PermissionTable } from '@/components/PermissionTable'
import type { CurrentUser } from '@/lib/auth'
import { roleLabel } from '@/lib/roles'

/** Roles that carry team duties get the club colour; `fan` (everyone's baseline) stays neutral. */
const teamRoles: readonly Role[] = ['player', 'coach', 'staff', 'medical', 'admin']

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

type AccountViewProps = {
  user: CurrentUser
  /** The user's effective permissions: the union of their roles (permissionsFor). */
  permissions: Record<Resource, string>
}

export function AccountView({ user, permissions }: AccountViewProps) {
  // Only what the user can do at all: rows with nothing would just be noise here.
  const rows = RESOURCES.filter((resource) => permissions[resource] !== '-').map((resource) => ({
    resource,
    cells: { you: permissions[resource] },
  }))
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
      <YStack gap="3" render="section" aria-labelledby="what-you-can-do">
        <SizableText id="what-you-can-do" render="h2" fontFamily="heading" fontWeight="700" fontSize="3xl" lineHeight="3xl">
          What you can do
        </SizableText>
        <PermissionTable caption="Your permissions" columns={[{ key: 'you', label: 'You' }]} rows={rows} />
      </YStack>
    </YStack>
  )
}
