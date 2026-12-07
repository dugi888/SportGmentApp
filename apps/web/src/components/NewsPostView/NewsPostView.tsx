'use client'

import type { NewsItem } from '@sportgment/backend'
import { H1, Image, NewsGallery, Paragraph, Section, SizableText, YStack } from '@sportgment/ui'
import { BackToNewsLink } from '@/components/BackToNewsLink'
import { newsMeta } from '@/lib/format'

export function NewsPostView({ item }: { item: NewsItem }) {
  return (
    <YStack render="article" gap="5" maxW={720}>
      <BackToNewsLink />
      <YStack gap="2">
        <SizableText size="sm" color="color-10" textTransform="uppercase">
          {newsMeta(item)}
        </SizableText>
        <H1 fontSize="4xl">{item.title}</H1>
        <SizableText color="color-10">By {item.author}</SizableText>
      </YStack>
      {item.image ? (
        <Image
          src={item.image.src}
          alt={item.image.alt}
          objectFit="cover"
          w="100%"
          aspectRatio={16 / 9}
          rounded="lg"
          bg="color-3"
        />
      ) : null}
      <YStack gap="4">
        {item.body.map((paragraph, i) => (
          <Paragraph key={i} size="lg">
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
