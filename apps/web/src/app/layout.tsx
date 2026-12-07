import { getTeam } from '@sportgment/backend'
import type { Metadata } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import './globals.css'
import { AppShell } from '@/components/AppShell'
import { APP_NAME } from '@/lib/app'
import { TamaguiProviders } from './TamaguiProviders'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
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
      className={`${geistSans.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body>
        <TamaguiProviders>
          <AppShell clubName={clubName}>{children}</AppShell>
        </TamaguiProviders>
      </body>
    </html>
  )
}
