import { NavLink } from '@/components/NavLink'
import { getViewer } from '@/lib/auth'
import { memberNavItems } from '@/lib/nav'

/**
 * Menu entries that depend on who is signed in (Server Component). The root layout
 * renders it inside <Suspense>, like the user menu, so the rest of the menu stays in
 * the prerendered shell. Hiding an entry is convenience only: each page checks again.
 */
export async function MemberNav() {
  const items = memberNavItems(await getViewer())
  return items.map((item) => <NavLink key={item.href} href={item.href} label={item.label} />)
}
