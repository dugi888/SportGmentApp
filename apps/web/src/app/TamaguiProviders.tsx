'use client'

import '@tamagui/core/reset.css'

import { NextThemeProvider, useRootTheme } from '@tamagui/next-theme'
import { config, TamaguiProvider } from '@sportgment/ui'
import { useServerInsertedHTML } from 'next/navigation'
import type { ReactNode } from 'react'

/**
 * Wires Tamagui into the App Router:
 * - injects Tamagui's generated CSS during SSR (no compiler, runtime mode)
 * - light/dark theme handled by @tamagui/next-theme (follows system by default)
 */
export function TamaguiProviders({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useRootTheme()

  useServerInsertedHTML(() => (
    <style
      id="tamagui-css"
      dangerouslySetInnerHTML={{ __html: config.getCSS() }}
    />
  ))

  return (
    <NextThemeProvider
      skipNextHead
      onChangeTheme={(next) => setTheme(next as typeof theme)}
    >
      <TamaguiProvider config={config} defaultTheme={theme}>
        {children}
      </TamaguiProvider>
    </NextThemeProvider>
  )
}
