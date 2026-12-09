'use client'

import { PERMISSIONS, RESOURCES, SUBJECTS } from '@sportgment/backend/permissions'
import { H1, Paragraph, SizableText, YStack } from '@sportgment/ui'
import { PermissionTable } from '@/components/PermissionTable'
import { subjectLabel } from '@/lib/permissions'

const columns = SUBJECTS.map((subject) => ({ key: subject, label: subjectLabel[subject] }))
const rows = RESOURCES.map((resource) => ({ resource, cells: PERMISSIONS[resource] }))

/** The permission matrix for staff and admins. `loading` keeps the page's shape while access is checked. */
export function PermissionsView({ loading = false }: { loading?: boolean }) {
  return (
    <YStack gap="6">
      <YStack gap="2" maxW={720}>
        <SizableText size="lg" color="color-10">
          Administration
        </SizableText>
        <H1 fontSize="6xl max-sm:5xl" lineHeight="6xl max-sm:5xl" fontWeight="800" m="0">
          Permissions
        </H1>
        <Paragraph color="color-10">
          What each role may do. A person with several roles gets everything any of their roles allows. A few
          rules narrow this further: for example, nobody changes their own roles, and only an admin can make
          someone an admin.
        </Paragraph>
      </YStack>
      {loading ? (
        <YStack h={480} rounded="sm" bg="color-2" aria-busy aria-label="Loading permissions" />
      ) : (
        <PermissionTable caption="Permissions by role" columns={columns} rows={rows} />
      )}
    </YStack>
  )
}
