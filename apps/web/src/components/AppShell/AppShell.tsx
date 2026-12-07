'use client'

import { Button, SizableText, type TamaguiElement, XStack, YStack } from '@sportgment/ui'
import { usePathname } from 'next/navigation'
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { SideNav } from '@/components/SideNav'

const SIDEBAR_ID = 'app-sidebar'
/** Same breakpoint as Tamagui's `max-md:` clause (md = 768px). */
const DRAWER_QUERY = '(max-width: 767.98px)'

function subscribeDrawerQuery(onChange: () => void) {
  const query = window.matchMedia(DRAWER_QUERY)
  query.addEventListener('change', onChange)
  return () => query.removeEventListener('change', onChange)
}

/** Where focus goes after the drawer closes. */
type FocusAfterClose = { to: 'toggle' } | { to: 'heading'; href: string } | null

function focusPageHeading() {
  const heading = document.querySelector<HTMLElement>('main h1')
  if (!heading) return
  heading.tabIndex = -1
  heading.focus()
}

type AppShellProps = {
  clubName: string
  children: ReactNode
}

/**
 * App layout: menu on the left (30%), page on the right (70%).
 * - ≥ md: inline sidebar, collapsible with the top-bar toggle.
 * - < md: the sidebar is a modal drawer (focus moves in, background is inert,
 *   focus returns to the toggle on close).
 * The first paint comes only from CSS media clauses, so it matches the server
 * HTML; the open/closed state is deliberately not persisted (see the plan).
 */
export function AppShell({ clubName, children }: AppShellProps) {
  // `false` on the server and during hydration, then the real value.
  const isDrawer = useSyncExternalStore(
    subscribeDrawerQuery,
    () => window.matchMedia(DRAWER_QUERY).matches,
    () => false,
  )
  const [collapsed, setCollapsed] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const pathname = usePathname()

  const toggleRef = useRef<TamaguiElement>(null)
  const sidebarRef = useRef<TamaguiElement>(null)
  const contentRef = useRef<TamaguiElement>(null)
  const focusAfterClose = useRef<FocusAfterClose>(null)

  const closeDrawer = useCallback((next: Exclude<FocusAfterClose, null>) => {
    focusAfterClose.current = next
    setDrawerOpen(false)
  }, [])

  // Close the drawer if the viewport grows past the breakpoint.
  useEffect(() => {
    const query = window.matchMedia(DRAWER_QUERY)
    const onChange = () => {
      if (!query.matches) setDrawerOpen(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  // Modal behaviour of the open drawer.
  useEffect(() => {
    const content = contentRef.current as HTMLElement | null
    if (content) content.inert = drawerOpen

    if (drawerOpen) {
      const sidebar = sidebarRef.current as HTMLElement | null
      sidebar?.querySelector<HTMLElement>('a[href]')?.focus()
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'Escape') closeDrawer({ to: 'toggle' })
      }
      document.addEventListener('keydown', onKeyDown)
      return () => document.removeEventListener('keydown', onKeyDown)
    }

    const next = focusAfterClose.current
    if (next?.to === 'toggle') {
      focusAfterClose.current = null
      ;(toggleRef.current as HTMLElement | null)?.focus()
    } else if (next?.to === 'heading' && next.href === pathname) {
      // Link to the page we are already on: no navigation will follow.
      focusAfterClose.current = null
      focusPageHeading()
    }
    // pathname is read, not watched: the effect below handles navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drawerOpen, closeDrawer])

  // After navigating from the drawer, focus the new page's heading.
  useEffect(() => {
    const next = focusAfterClose.current
    if (next?.to === 'heading' && next.href === pathname) {
      focusAfterClose.current = null
      focusPageHeading()
    }
  }, [pathname])

  const onToggle = () => {
    if (isDrawer) setDrawerOpen(true)
    else setCollapsed((c) => !c)
  }

  const sidebarOpen = isDrawer ? drawerOpen : !collapsed
  const toggleLabel = isDrawer ? 'Open menu' : collapsed ? 'Show menu' : 'Hide menu'
  const dialogProps =
    isDrawer && drawerOpen
      ? ({ role: 'dialog', 'aria-modal': true, 'aria-label': 'Menu' } as const)
      : {}

  return (
    <XStack minH="100vh" w="100%">
      {drawerOpen && (
        <YStack
          aria-hidden
          display="none max-md:flex"
          position="fixed"
          t={0}
          l={0}
          r={0}
          b={0}
          bg="shadow-6"
          z={30}
          onPress={() => closeDrawer({ to: 'toggle' })}
        />
      )}

      <YStack
        ref={sidebarRef}
        id={SIDEBAR_ID}
        {...dialogProps}
        display={`${collapsed ? 'none' : 'flex'} max-md:${drawerOpen ? 'flex' : 'none'}`}
        position="sticky max-md:fixed"
        t={0}
        l={0}
        h="100vh"
        w="30% max-md:85%"
        minW={220}
        maxW={320}
        shrink={0}
        overflowY="auto"
        overflowX="hidden"
        bg="color-2"
        borderRightWidth={1}
        borderColor="border-color"
        z={40}
      >
        <SideNav
          clubName={clubName}
          onClose={() => closeDrawer({ to: 'toggle' })}
          onNavigate={(href) => {
            if (drawerOpen) closeDrawer({ to: 'heading', href })
          }}
        />
      </YStack>

      <YStack ref={contentRef} flex={1} minW={0}>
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
          <Button
            ref={toggleRef}
            size="sm"
            variant="quiet"
            aria-controls={SIDEBAR_ID}
            aria-expanded={sidebarOpen}
            aria-label={toggleLabel}
            onPress={onToggle}
          >
            ☰
          </Button>
          <SizableText fontWeight="600" display="none max-md:flex">
            {clubName}
          </SizableText>
        </XStack>

        <YStack render="main" w="100%" maxW={1100} mx="auto" p="6 max-sm:4">
          {children}
        </YStack>
      </YStack>
    </XStack>
  )
}
