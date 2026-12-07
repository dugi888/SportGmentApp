'use client'

import type { NewsItem } from '@sportgment/backend'
import { H1, NewsCard, Paragraph, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { newsMeta } from '@/lib/format'

export function NewsFeedView({ news }: { news: NewsItem[] }) {
  return (
    <YStack gap="6">
      <YStack gap="2">
        <H1 fontSize="4xl">News</H1>
        <Paragraph color="color-10">Articles, interviews and match reports from the club.</Paragraph>
      </YStack>

      <YStack gap="4">
        {news.map((item) => (
          <Link key={item.id} href={`/news/${item.id}`} className="sg-link">
            <NewsCard
              meta={newsMeta(item)}
              title={item.title}
              summary={item.summary}
              imageSrc={item.image?.src}
            />
          </Link>
        ))}
      </YStack>
    </YStack>
  )
}
