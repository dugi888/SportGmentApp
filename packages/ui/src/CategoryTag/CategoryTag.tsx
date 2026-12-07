import { SizableText, XStack } from 'tamagui'

export type CategoryTagProps = {
  children: string
  /** `brand` (default): yellow fill, black text. `neutral`: quiet grey. */
  tone?: 'brand' | 'neutral'
}

/** Small label that says what kind of thing something is (a post's category, a role). */
export function CategoryTag({ children, tone = 'brand' }: CategoryTagProps) {
  const brand = tone === 'brand'
  return (
    <XStack
      self="flex-start"
      px="2"
      py="0.5"
      rounded="xs"
      bg={brand ? 'club-yellow' : 'color-3'}
    >
      <SizableText size="sm" fontWeight="600" color={brand ? 'club-black' : 'color'} lineHeight="sm">
        {children}
      </SizableText>
    </XStack>
  )
}
