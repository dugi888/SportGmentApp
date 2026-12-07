import { SizableText, YStack } from 'tamagui'

export type ClubBadgeProps = {
  /** Two or three letters, e.g. "SG". */
  initials: string
  size?: number
}

/** The club's monogram: black letters on a yellow block. Decorative (the name sits next to it). */
export function ClubBadge({ initials, size = 36 }: ClubBadgeProps) {
  return (
    <YStack
      w={size}
      h={size}
      shrink={0}
      rounded="sm"
      bg="club-yellow"
      items="center"
      justify="center"
      aria-hidden
    >
      <SizableText
        fontFamily="heading"
        fontWeight="800"
        color="club-black"
        fontSize={Math.round(size * 0.5)}
        lineHeight={Math.round(size * 0.5)}
      >
        {initials}
      </SizableText>
    </YStack>
  )
}
