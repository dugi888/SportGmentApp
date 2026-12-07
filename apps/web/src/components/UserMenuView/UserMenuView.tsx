'use client'

import { Button, Paragraph, SizableText, type TamaguiElement, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useId, useRef, useState } from 'react'
import { logout } from '@/app/login/actions'
import type { AuthState, CurrentUser } from '@/lib/auth'
import { loginPath } from '@/lib/redirect'
import { rolesSummary } from '@/lib/roles'
import styles from './UserMenuView.module.css'

type UserMenuViewProps = {
  state: AuthState
  /** AUTH_BACKEND=mock: show that sign-in uses demo accounts. */
  demoMode: boolean
}

function DemoBadge() {
  return (
    <span title="Sign-in uses demo accounts (mock backend)">
      <XStack px="2" py="1" rounded="sm" borderWidth={1} borderStyle="dashed" borderColor="color-7">
        <SizableText size="sm" fontWeight="500" color="color-10">
          Demo<span className={styles.wide}> mode</span>
        </SizableText>
      </XStack>
    </span>
  )
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')
}

/** Name button that opens a small panel (a disclosure, not an ARIA menu). */
function SignedInMenu({ user }: { user: CurrentUser }) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<TamaguiElement>(null)
  const pathname = usePathname()

  // Close after navigating (e.g. "My account").
  const [lastPath, setLastPath] = useState(pathname)
  if (lastPath !== pathname) {
    setLastPath(pathname)
    setOpen(false)
  }

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        ;(buttonRef.current as HTMLElement | null)?.focus()
      }
    }
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onFocusIn = (event: FocusEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('focusin', onFocusIn)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('focusin', onFocusIn)
    }
  }, [open])

  return (
    <div ref={rootRef} className={styles.root}>
      <Button
        ref={buttonRef}
        size="sm"
        variant="quiet"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={`Account: ${user.displayName}`}
        onPress={() => setOpen((value) => !value)}
      >
        <XStack items="center" gap="2">
          <XStack w={30} h={30} rounded="full" bg="club-yellow" items="center" justify="center" aria-hidden>
            <SizableText size="sm" fontWeight="700" color="club-black">
              {initials(user.displayName)}
            </SizableText>
          </XStack>
          <SizableText className={styles.name} aria-hidden>
            {user.displayName}
          </SizableText>
          <SizableText aria-hidden>▾</SizableText>
        </XStack>
      </Button>

      <div id={panelId} className={styles.panel} hidden={!open}>
        <YStack
          gap="3"
          p="4"
          bg="background"
          borderWidth={1}
          borderColor="border-color"
          rounded="sm"
          shadowColor="shadow-4"
          shadowRadius={16}
        >
          <YStack gap="1">
            <SizableText fontFamily="heading" fontWeight="700" fontSize="2xl" lineHeight="2xl">
              {user.displayName}
            </SizableText>
            <Paragraph size="sm" color="color-10">
              {rolesSummary(user.roles)}
            </Paragraph>
          </YStack>
          <Link href="/account" className="sg-link" onClick={() => setOpen(false)}>
            <XStack px="2" py="2" rounded="sm" bg="background hover:color-2">
              <SizableText>My account</SizableText>
            </XStack>
          </Link>
          <form action={logout}>
            <Button type="submit" size="sm" variant="outlined" w="100%">
              Sign out
            </Button>
          </form>
        </YStack>
      </div>
    </div>
  )
}

/**
 * Right side of the top bar: "Sign in" for guests, the user's menu for members, and a
 * retry hint when the identity provider can't be reached (that is not a sign-out).
 */
export function UserMenuView({ state, demoMode }: UserMenuViewProps) {
  const pathname = usePathname()
  const router = useRouter()

  let content
  if (state.status === 'signed-in') {
    content = <SignedInMenu user={state.user} />
  } else if (state.status === 'unavailable') {
    content = (
      <XStack items="center" gap="2" role="status">
        <SizableText size="sm" color="color-10">
          Can&apos;t reach the server
        </SizableText>
        <Button size="sm" variant="outlined" onPress={() => router.refresh()}>
          Retry
        </Button>
      </XStack>
    )
  } else {
    const href = pathname.startsWith('/login') ? '/login' : loginPath(pathname)
    content = (
      <Link href={href} className="sg-link">
        <XStack px="4" py="2" rounded="sm" bg="color hover:color-10">
          <SizableText fontWeight="600" color="background">
            Sign in
          </SizableText>
        </XStack>
      </Link>
    )
  }

  return (
    <XStack items="center" gap="3">
      {demoMode ? <DemoBadge /> : null}
      {content}
    </XStack>
  )
}
