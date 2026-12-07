'use client'

import { Button, SizableText, XStack, YStack } from '@sportgment/ui'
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
  /** Closes the mobile drawer (the button is only visible below `md`). */
  onClose: () => void
  /** Called when a menu link is followed. */
  onNavigate: (href: string) => void
}

export function SideNav({ clubName, onClose, onNavigate }: SideNavProps) {
  const pathname = usePathname()

  return (
    <YStack gap="4" p="4">
      <XStack justify="space-between" items="center" gap="2" minH={40}>
        <SizableText size="lg" fontWeight="700">
          {clubName}
        </SizableText>
        <Button
          size="sm"
          variant="quiet"
          display="none max-md:flex"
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
              <XStack px="3" py="2" rounded="md" bg={active ? 'color-4' : 'color-2 hover:color-3'}>
                <SizableText fontWeight={active ? '600' : '400'}>{item.label}</SizableText>
              </XStack>
            </Link>
          )
        })}
      </YStack>
    </YStack>
  )
}
