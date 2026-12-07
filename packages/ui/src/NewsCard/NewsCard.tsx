import { Image, Paragraph, SizableText, XStack, YStack } from 'tamagui'
import { SgCard } from '../SgCard'

export type NewsCardProps = {
  /** Pre-formatted line above the title, e.g. "Interview · 2 Dec 2026". */
  meta: string
  title: string
  summary: string
  /** Cover image URL. Shown as a thumbnail; decorative, since the title describes the post. */
  imageSrc?: string
  /** Heading level of the title, so it fits the page outline. */
  titleTag?: 'h2' | 'h3'
}

/**
 * Preview of a news post: thumbnail left of the text, stacked below `sm`.
 * It has no link of its own: the app wraps it in its router's link, so this
 * component stays platform-neutral.
 */
export function NewsCard({ meta, title, summary, imageSrc, titleTag = 'h2' }: NewsCardProps) {
  return (
    <SgCard
      render="article"
      bg="background hover:background-hover"
      borderColor="border-color hover:border-color-hover"
    >
      <XStack gap="4" flexDirection="row max-sm:column">
        {imageSrc ? (
          <Image
            src={imageSrc}
            alt=""
            objectFit="cover"
            w="38% max-sm:100%"
            aspectRatio={16 / 9}
            shrink={0}
            self="flex-start"
            rounded="md"
            bg="color-3"
          />
        ) : null}
        <YStack grow={1} shrink={1} minW={0} gap="2">
          <SizableText size="sm" color="color-10" textTransform="uppercase">
            {meta}
          </SizableText>
          <SizableText render={titleTag} size="lg" fontWeight="600" m="0">
            {title}
          </SizableText>
          <Paragraph>{summary}</Paragraph>
        </YStack>
      </XStack>
    </SgCard>
  )
}
