'use client'

import { SizableText, XStack } from '@sportgment/ui'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { createContext, useContext } from 'react'

/**
 * Called when a menu link is followed (AppShell closes the drawer). A context, so links
 * rendered by a Server Component (MemberNav) get it without a callback prop.
 */
export const NavLinkContext = createContext<(href: string) => void>(() => {})

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

/** One menu entry. The current page gets a yellow bar and yellow text: yellow on black is 16.4:1. */
export function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname()
  const onNavigate = useContext(NavLinkContext)
  const active = isActive(pathname, href)
  return (
    <Link href={href} className="sg-link" aria-current={active ? 'page' : undefined} onClick={() => onNavigate(href)}>
      <XStack
        pl="3"
        pr="3"
        py="2.5"
        rounded="xs"
        borderLeftWidth={4}
        borderColor={active ? 'club-yellow' : 'transparent'}
        bg={active ? 'color-2' : 'club-black hover:color-2'}
      >
        <SizableText
          fontFamily="heading"
          fontSize="xl"
          lineHeight="xl"
          fontWeight={active ? '700' : '600'}
          color={active ? 'club-yellow' : 'club-muted hover:white'}
        >
          {label}
        </SizableText>
      </XStack>
    </Link>
  )
}
