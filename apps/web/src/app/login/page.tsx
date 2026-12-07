import type { Metadata } from 'next'
import { LoginView } from '@/components/LoginView'

export const metadata: Metadata = { title: 'Sign in' }

/** Fully prerendered: `next` is read on the client (see LoginForm). */
export default function LoginPage() {
  return <LoginView />
}
