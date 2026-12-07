import { defaultConfig } from '@tamagui/config/v6'
import { createTamagui } from 'tamagui'

/**
 * SportGment club palette: primary yellow #ffe41c, secondary black #000000.
 * See docu/plans/202612071833-design-ui.md.
 *
 * Rule: yellow is a *fill* with black on it (16.4:1), or sits on black. Yellow text or
 * thin lines on a light background are unreadable (1.23:1).
 */
export const clubColors = {
  'club-yellow': '#ffe41c',
  /** Hover/press state of yellow fills. */
  'club-yellow-press': '#e6cb00',
  'club-black': '#000000',
  /** "Yellow" text on light backgrounds, when it can't be a fill (7.6:1 on paper). */
  'club-ink': '#5c5200',
  /** Muted text on the black menu (10.1:1). */
  'club-muted': '#b4b4b4',
} as const

/**
 * The v6 preset's themes are built from one neutral ramp (light: 1 → 11, dark: reversed)
 * and one blue accent ramp. Remapping those values in every theme recolours light, dark
 * and all sub-themes consistently, without hand-writing 200+ themes.
 */
const neutralFrom = ['#faf9fb', '#eceaee', '#dfdbe3', '#d1cdd7', '#bab7c3', '#a19faa', '#8a8794', '#6a6872', '#54515a', '#3d3a41', '#1c1b1e']
const neutralTo = ['#fafafa', '#f0f0f0', '#e2e2e2', '#d0d0d0', '#b4b4b4', '#979797', '#7a7a7a', '#5e5e5e', '#434343', '#262626', '#000000']
const accentFrom = ['#eff6ff', '#dbeafe', '#bedbff', '#8ec5ff', '#51a2ff', '#2b7fff', '#155dfc', '#1447e6', '#193cb8', '#1c398e', '#162456']
const accentTo = ['#fffdeb', '#fffbd1', '#fff7a3', '#fff275', '#ffed4d', '#ffe933', '#ffe41c', '#e6cb00', '#b39e00', '#7a6c00', '#3d3600']

const remap = new Map<string, string>([
  ...neutralFrom.map((from, i) => [from, neutralTo[i]] as const),
  ...accentFrom.map((from, i) => [from, accentTo[i]] as const),
])

type Theme = Record<string, string>

function toClubTheme(theme: Theme): Theme {
  const result: Theme = {}
  for (const [key, value] of Object.entries(theme)) {
    result[key] = remap.get(value.toLowerCase()) ?? value
  }
  // Text on the accent (yellow) is black in every theme.
  if ('accent-color' in result) result['accent-color'] = clubColors['club-black']
  return result
}

const themes = Object.fromEntries(
  Object.entries(defaultConfig.themes).map(([name, theme]) => [name, toClubTheme(theme as Theme)]),
) as typeof defaultConfig.themes

/**
 * Fonts: Barlow Condensed for headings, Barlow for body. On the web they are loaded by
 * next/font and exposed as CSS variables (apps/web/src/app/layout.tsx); the mobile app
 * will map these families to natively loaded fonts.
 */
const fonts = {
  ...defaultConfig.fonts,
  body: {
    ...defaultConfig.fonts.body,
    family: 'var(--font-body), system-ui, sans-serif',
  },
  heading: {
    ...defaultConfig.fonts.heading,
    family: 'var(--font-display), "Arial Narrow", system-ui, sans-serif',
  },
}

export const config = createTamagui({
  ...defaultConfig,
  themes,
  fonts,
  tokens: {
    ...defaultConfig.tokens,
    color: { ...defaultConfig.tokens.color, ...clubColors },
  },
})

export type AppConfig = typeof config

declare module 'tamagui' {
  interface TamaguiCustomConfig extends AppConfig {}
}

export default config
