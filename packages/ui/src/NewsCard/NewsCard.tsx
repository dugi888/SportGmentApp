import { Image, Paragraph, SizableText, XStack, YStack } from 'tamagui'
import { CategoryTag } from '../CategoryTag'
import { SgCard } from '../SgCard'

export type NewsCardProps = {
  /** The kind of post, shown as a tag, e.g. "Interview". */
  category: string
  /** Pre-formatted publication date, e.g. "2 Dec 2026". */
  date: string
  title: string
  summary: string
  /** Cover image URL. Decorative here, since the title describes the post. */
  imageSrc?: string
  /** Heading level of the title, so it fits the page outline. */
  titleTag?: 'h2' | 'h3'
  /**
   * - `horizontal` (default): thumbnail left of the text, stacked below `sm`.
   * - `vertical`: image on top; the card fills its parent's height (grid cells).
   * - `lead`: the featured post. Large image and a large condensed title.
   */
  orientation?: 'horizontal' | 'vertical' | 'lead'
}

/**
 * Preview of a news post. It has no link of its own: the app wraps it in its router's
 * link (with the `sg-card-link` class on the web, which underlines the title on hover),
 * so this component stays platform-neutral.
 */
export function NewsCard({
  category,
  date,
  title,
  summary,
  imageSrc,
  titleTag = 'h2',
  orientation = 'horizontal',
}: NewsCardProps) {
  const vertical = orientation === 'vertical'
  const lead = orientation === 'lead'
  const imageWidth = vertical ? '100%' : lead ? '56% max-md:100%' : '38% max-sm:100%'
  return (
    <SgCard
      render="article"
      h={vertical ? '100%' : undefined}
      p="0"
      gap="0"
      overflow="hidden"
      borderColor="border-color hover:color-8"
    >
      <XStack
        flexDirection={vertical ? 'column' : lead ? 'row max-md:column' : 'row max-sm:column'}
        h={vertical ? '100%' : undefined}
      >
        {imageSrc ? (
          <Image
            src={imageSrc}
            alt=""
            objectFit="cover"
            w={imageWidth}
            aspectRatio={16 / 9}
            shrink={0}
            self="flex-start"
            bg="color-3"
          />
        ) : null}
        <YStack grow={1} shrink={1} minW={0} gap={lead ? '3' : '2'} p={lead ? '6 max-sm:4' : '4'} justify={lead ? 'center' : undefined}>
          <XStack items="center" gap="3" flexWrap="wrap">
            <CategoryTag>{category}</CategoryTag>
            <SizableText size="sm" color="color-8">
              {date}
            </SizableText>
          </XStack>
          <SizableText
            render={titleTag}
            className="sg-card-title"
            fontFamily="heading"
            fontWeight="700"
            fontSize={lead ? '4xl' : '2xl'}
            lineHeight={lead ? '4xl' : '2xl'}
            m="0"
          >
            {title}
          </SizableText>
          <Paragraph color="color-10" size={lead ? 'lg' : undefined}>
            {summary}
          </Paragraph>
        </YStack>
      </XStack>
    </SgCard>
  )
}
