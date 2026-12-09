'use client'

import {
  Button,
  ClubBadge,
  SizableText,
  type TamaguiElement,
  Theme,
  XStack,
  YStack,
} from '@sportgment/ui'
import { usePathname } from 'next/navigation'
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { SideNav } from '@/components/SideNav'
import { APP_NAME } from '@/lib/app'
import styles from './AppShell.module.css'

const SIDEBAR_ID = 'app-sidebar'
/** Same breakpoint as Tamagui's `max-md:` clause and AppShell.module.css. */
const DRAWER_QUERY = '(max-width: 767.98px)'

function subscribeDrawerQuery(onChange: () => void) {
  const query = window.matchMedia(DRAWER_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Where focus goes once the menu has opened or closed. */
type PendingFocus = { to: 'toggle' } | { to: 'firstLink' } | { to: 'heading'; href: string } | null

function focusPageHeading() {
  const heading = document.querySelector<HTMLElement>('main h1')
  if (!heading) return
  heading.tabIndex = -1
  heading.focus()
}

type AppShellProps = {
  clubName: string
  /** Menu entries anyone may open (lib/nav.ts). */
  navItems: readonly { href: string; label: string }[]
  /** Menu entries that depend on the signed-in user (streams in, see layout). */
  memberNavSlot: ReactNode
  /** Right side of the top bar: "Sign in" or the user's menu (streams in, see layout). */
  userSlot: ReactNode
  children: ReactNode
}

/**
 * App layout: menu on the left (30%), page on the right (70%).
 * - Open menu: ✕ inside the sidebar closes it.
 * - Closed menu: ☰ + app name in the top-left corner open it.
 * - ≥ md the sidebar collapses to width 0; < md it is a modal drawer.
 * Opening and closing animate (AppShell.module.css). The first paint comes only
 * from CSS and the default state, so it matches the server HTML; the state is
 * deliberately not persisted (see the plan).
 */
export function AppShell({ clubName, navItems, memberNavSlot, userSlot, children }: AppShellProps) {
  // `false` on the server and during hydration, then the real value.
  const isDrawer = useSyncExternalStore(
    subscribeDrawerQuery,
    () => window.matchMedia(DRAWER_QUERY).matches,
    () => false,
  )
  const [desktopOpen, setDesktopOpen] = useState(true)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const pathname = usePathname()

  const toggleRef = useRef<TamaguiElement>(null)
  const sidebarRef = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<PendingFocus>(null)

  const menuOpen = isDrawer ? drawerOpen : desktopOpen

  const openMenu = () => {
    pendingFocus.current = { to: 'firstLink' }
    if (isDrawer) setDrawerOpen(true)
    else setDesktopOpen(true)
  }

  const closeMenu = (next: Exclude<PendingFocus, null> = { to: 'toggle' }) => {
    pendingFocus.current = next
    if (isDrawer) setDrawerOpen(false)
    else setDesktopOpen(false)
  }

  // Close the drawer if the viewport grows past the breakpoint.
  useEffect(() => {
    const query = window.matchMedia(DRAWER_QUERY)
    const onChange = () => {
      if (!query.matches) setDrawerOpen(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // The drawer is modal: Escape closes it.
  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        pendingFocus.current = { to: 'toggle' }
        setDrawerOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [drawerOpen])

  // Move focus after the control that had it disappeared (✕ ↔ ☰).
  useEffect(() => {
    const next = pendingFocus.current
    if (!next) return
    if (next.to === 'toggle') {
      pendingFocus.current = null
      ;(toggleRef.current as HTMLElement | null)?.focus()
    } else if (next.to === 'firstLink') {
      pendingFocus.current = null
      sidebarRef.current?.querySelector<HTMLElement>('a[href]')?.focus()
    } else if (next.href === pathname) {
      // Link to the page we are already on: no navigation will follow.
      pendingFocus.current = null
      focusPageHeading()
    }
    // pathname is read, not watched: the effect below handles navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desktopOpen, drawerOpen])

  // After navigating from the drawer, focus the new page's heading.
  useEffect(() => {
    const next = pendingFocus.current
    if (next?.to === 'heading' && next.href === pathname) {
      pendingFocus.current = null
      focusPageHeading()
    }
  }, [pathname])

  const dialogProps =
    isDrawer && drawerOpen
      ? ({ role: 'dialog', 'aria-modal': true, 'aria-label': 'Menu' } as const)
      : {}

  return (
    <div className={styles.shell}>
      <div
        className={styles.backdrop}
        data-open={drawerOpen}
        aria-hidden
        onClick={() => closeMenu()}
      />

      <div
        ref={sidebarRef}
        id={SIDEBAR_ID}
        className={styles.sidebar}
        data-desktop-open={desktopOpen}
        data-drawer-open={drawerOpen}
        {...dialogProps}
      >
        <div className={styles.panel}>
          {/* The menu is the club's black kit in both colour modes. */}
          <Theme name="dark" forceClassName>
            <YStack minH="100%" bg="club-black" borderRightWidth={1} borderColor="border-color">
              <SideNav
                clubName={clubName}
                items={navItems}
                memberSlot={memberNavSlot}
                onClose={() => closeMenu()}
                onNavigate={(href) => {
                  if (drawerOpen) closeMenu({ to: 'heading', href })
                }}
              />
            </YStack>
          </Theme>
        </div>
      </div>

      <div className={styles.content} inert={drawerOpen}>
        <XStack
          render="header"
          position="sticky"
          t={0}
          z={10}
          items="center"
          gap="3"
          px="4"
          h={56}
          bg="background"
          borderBottomWidth={1}
          borderColor="border-color"
        >
          <div className={styles.brand} data-visible={!desktopOpen}>
            <Button
              ref={toggleRef}
              size="sm"
              variant="quiet"
              aria-controls={SIDEBAR_ID}
              aria-expanded={menuOpen}
              aria-label="Open menu"
              onPress={openMenu}
            >
              ☰
            </Button>
            <ClubBadge initials="SG" size={28} />
            <SizableText fontFamily="heading" fontWeight="700" fontSize="2xl" lineHeight="2xl">
              {APP_NAME}
            </SizableText>
          </div>
          <XStack ml="auto" items="center">
            {userSlot}
          </XStack>
        </XStack>

        <YStack render="main" w="100%" maxW={1160} mx="auto" px="8 max-md:5 max-sm:4" py="8 max-sm:5">
          {children}
        </YStack>
      </div>
    </div>
  )
}
