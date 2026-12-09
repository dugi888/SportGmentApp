import 'server-only'
import { type Action, type PolicyUser, type Resource, canAll, canSome } from '@sportgment/backend'

export type NavItem = {
  href: string
  label: string
  /** What the page behind the link needs. Hiding a link is convenience; the page checks again. */
  permission: { action: Action; resource: Resource; scope?: 'some' | 'all' }
}

/** Menu entries, in order. Add a line here when a new feature page exists. */
const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Home', permission: { action: 'read', resource: 'club' } },
  { href: '/news', label: 'News', permission: { action: 'read', resource: 'news' } },
  { href: '/clips', label: 'Video clips', permission: { action: 'read', resource: 'video-clips' } },
  {
    href: '/admin/permissions',
    label: 'Permissions',
    permission: { action: 'read', resource: 'users', scope: 'all' },
  },
]

function allows(viewer: PolicyUser | null, { permission }: NavItem): boolean {
  const { action, resource, scope = 'some' } = permission
  return scope === 'all' ? canAll(viewer, action, resource) : canSome(viewer, action, resource)
}

/** Entries a guest may open: rendered in the static shell. */
export const publicNavItems: NavItem[] = NAV_ITEMS.filter((item) => allows(null, item))

/** Entries only some members may open: streamed in per viewer (MemberNav). */
export function memberNavItems(viewer: PolicyUser | null): NavItem[] {
  return NAV_ITEMS.filter((item) => !allows(null, item) && allows(viewer, item))
}
