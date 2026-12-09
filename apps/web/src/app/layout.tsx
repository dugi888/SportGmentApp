import { getTeam } from '@sportgment/backend'
import type { Metadata } from 'next'
import { Barlow, Barlow_Condensed } from 'next/font/google'
import { Suspense } from 'react'
import './globals.css'
import { AppShell } from '@/components/AppShell'
import { MemberNav } from '@/components/MemberNav'
import { UserMenu } from '@/components/UserMenu'
import { UserMenuSkeleton } from '@/components/UserMenuSkeleton'
import { APP_NAME } from '@/lib/app'
import { publicNavItems } from '@/lib/nav'
import { TamaguiProviders } from './TamaguiProviders'

// Club type: Barlow for text, Barlow Condensed for headlines, dates and shirt numbers.
// Tamagui's body/heading fonts read these variables (packages/ui tamagui.config.ts).
const bodyFont = Barlow({
  variable: '--font-body',
  subsets: ['latin', 'latin-ext'],
  weight: ['400', '500', '600', '700'],
})

const displayFont = Barlow_Condensed({
  variable: '--font-display',
  subsets: ['latin', 'latin-ext'],
  weight: ['600', '700', '800'],
})

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: 'Club hub for fans, players, coaches and staff.',
}

async function loadClubName() {
  'use cache'
  const team = await getTeam()
  return team.name
}

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const clubName = await loadClubName()
  return (
    <html
      lang="en"
      className={`${bodyFont.variable} ${displayFont.variable}`}
      suppressHydrationWarning
    >
      <body>
        <TamaguiProviders>
          <AppShell
            clubName={clubName}
            navItems={publicNavItems}
            memberNavSlot={
              // Reads the session like the user menu: streams in, the rest of the menu is prerendered.
              <Suspense fallback={null}>
                <MemberNav />
              </Suspense>
            }
            userSlot={
              // Reads the session: only this slot is dynamic, the rest stays prerendered.
              <Suspense fallback={<UserMenuSkeleton />}>
                <UserMenu />
              </Suspense>
            }
          >
            {children}
          </AppShell>
        </TamaguiProviders>
      </body>
    </html>
  )
}
