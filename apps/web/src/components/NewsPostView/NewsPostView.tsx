'use client'

import type { NewsItem } from '@sportgment/backend'
import {
  CategoryTag,
  H1,
  Image,
  NewsGallery,
  Paragraph,
  Section,
  SizableText,
  XStack,
  YStack,
} from '@sportgment/ui'
import { BackToNewsLink } from '@/components/BackToNewsLink'
import { categoryLabel, dateTimeFormat } from '@/lib/format'

export function NewsPostView({ item }: { item: NewsItem }) {
  return (
    <YStack render="article" gap="6" maxW={760}>
      <BackToNewsLink />
      <YStack gap="3">
        <XStack items="center" gap="3" flexWrap="wrap">
          <CategoryTag>{categoryLabel[item.category]}</CategoryTag>
          <SizableText size="sm" color="color-8">
            {dateTimeFormat.format(new Date(item.publishedAt))}
          </SizableText>
        </XStack>
        <H1 fontSize="6xl max-sm:5xl" lineHeight="6xl max-sm:5xl" fontWeight="800" m="0">
          {item.title}
        </H1>
        <SizableText size="lg" color="color-10">
          By {item.author}
        </SizableText>
      </YStack>
      {item.image ? (
        <Image
          src={item.image.src}
          alt={item.image.alt}
          objectFit="cover"
          w="100%"
          aspectRatio={16 / 9}
          rounded="sm"
          bg="color-3"
        />
      ) : null}
      <YStack gap="5" maxW={680}>
        {item.body.map((paragraph, i) => (
          <Paragraph key={i} size="lg" lineHeight="xl">
            {paragraph}
          </Paragraph>
        ))}
      </YStack>
      {item.gallery && item.gallery.length > 0 ? (
        <Section title="Photo gallery">
          <NewsGallery images={item.gallery} title={item.title} />
        </Section>
      ) : null}
    </YStack>
  )
}
