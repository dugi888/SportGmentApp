'use client'

import { Button, ClubBadge, SizableText, XStack, YStack } from '@sportgment/ui'
import type { ReactNode } from 'react'
import { NavLink, NavLinkContext } from '@/components/NavLink'

type SideNavProps = {
  clubName: string
  /** Entries anyone may open (lib/nav.ts), part of the prerendered shell. */
  items: readonly { href: string; label: string }[]
  /** Entries that depend on the signed-in user; streams in (MemberNav). */
  memberSlot: ReactNode
  /** Closes the menu (✕ in the header, on every screen size). */
  onClose: () => void
  /** Called when a menu link is followed. */
  onNavigate: (href: string) => void
}

/** The menu, rendered on the black panel with Tamagui's dark theme (AppShell). */
export function SideNav({ clubName, items, memberSlot, onClose, onNavigate }: SideNavProps) {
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
        <NavLinkContext value={onNavigate}>
          {items.map((item) => (
            <NavLink key={item.href} href={item.href} label={item.label} />
          ))}
          {memberSlot}
        </NavLinkContext>
      </YStack>
    </YStack>
  )
}
