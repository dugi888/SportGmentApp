'use client'

import { Input, Label, Paragraph, PrimaryButton, YStack } from '@sportgment/ui'
import { useSearchParams } from 'next/navigation'
import { Suspense, useActionState, useId } from 'react'
import { type LoginState, login } from '@/app/login/actions'
import styles from './LoginForm.module.css'

/**
 * Hidden `next` field from the URL. Reading search params needs a Suspense boundary
 * (the rest of the form is prerendered). Without JavaScript the field is missing and the
 * action falls back to the Referer header.
 */
function NextField() {
  const next = useSearchParams().get('next')
  return next ? <input type="hidden" name="next" value={next} /> : null
}

/**
 * Sign-in form. A plain <form> posting to a Server Action, so it also works without
 * JavaScript; with JavaScript, useActionState shows errors without a reload.
 */
export function LoginForm() {
  const [state, formAction, pending] = useActionState<LoginState, FormData>(login, null)
  const id = useId()
  const errorId = `${id}-error`
  const invalid = state?.error ? { 'aria-invalid': true, 'aria-describedby': errorId } : {}

  return (
    <form action={formAction} className={styles.form}>
      <Suspense fallback={null}>
        <NextField />
      </Suspense>

      {/* Always rendered, so screen readers announce the error when it appears. */}
      <div id={errorId} aria-live="polite" className={styles.error}>
        {state?.error ? (
          <YStack p="3" rounded="sm" bg="red-100" borderLeftWidth={4} borderColor="red-600">
            <Paragraph color="red-900">{state.error}</Paragraph>
          </YStack>
        ) : null}
      </div>

      <YStack gap="1">
        <Label htmlFor={`${id}-email`}>Email</Label>
        <Input
          rounded="sm"
          id={`${id}-email`}
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={state?.email ?? ''}
          {...invalid}
        />
      </YStack>

      <YStack gap="1">
        <Label htmlFor={`${id}-password`}>Password</Label>
        <Input
          rounded="sm"
          id={`${id}-password`}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          {...invalid}
        />
      </YStack>

      <label className={styles.checkbox}>
        <input type="checkbox" name="rememberMe" />
        Remember me
      </label>

      <PrimaryButton type="submit" size="lg" disabled={pending} aria-disabled={pending}>
        {pending ? 'Signing in…' : 'Sign in'}
      </PrimaryButton>
    </form>
  )
}
