'use client'

import { Button, ClubBadge, SizableText, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

/** Menu entries. Add a line here when a new feature page exists. */
const navItems = [
  { href: '/', label: 'Home' },
  { href: '/news', label: 'News' },
] as const

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

type SideNavProps = {
  clubName: string
  /** Closes the menu (✕ in the header, on every screen size). */
  onClose: () => void
  /** Called when a menu link is followed. */
  onNavigate: (href: string) => void
}

/**
 * The menu, rendered on the black panel with Tamagui's dark theme (AppShell).
 * The current page gets a yellow bar and yellow text: yellow on black is 16.4:1.
 */
export function SideNav({ clubName, onClose, onNavigate }: SideNavProps) {
  const pathname = usePathname()

  return (
    <YStack gap="6" py="5" px="4">
      <XStack justify="space-between" items="center" gap="2" minH={40}>
        <XStack items="center" gap="3" minW={0}>
          <ClubBadge initials="SG" />
          <SizableText fontFamily="heading" fontWeight="700" fontSize="2xl" lineHeight="2xl" color="white">
            {clubName}
          </SizableText>
        </XStack>
        <Button
          size="sm"
          variant="quiet"
          aria-controls="app-sidebar"
          aria-label="Close menu"
          onPress={onClose}
        >
          ✕
        </Button>
      </XStack>

      <YStack render="nav" aria-label="Main" gap="1">
        {navItems.map((item) => {
          const active = isActive(pathname, item.href)
          return (
            <Link
              key={item.href}
              href={item.href}
              className="sg-link"
              aria-current={active ? 'page' : undefined}
              onClick={() => onNavigate(item.href)}
            >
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
                  {item.label}
                </SizableText>
              </XStack>
            </Link>
          )
        })}
      </YStack>
    </YStack>
  )
}
