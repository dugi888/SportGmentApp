'use client'

import type { NewsItem } from '@sportgment/backend'
import { H1, NewsCard, Paragraph, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { newsCardMeta } from '@/lib/format'
import styles from './NewsFeedView.module.css'

export function NewsFeedView({ news }: { news: NewsItem[] }) {
  const [lead, ...rest] = news
  return (
    <YStack gap="8">
      <YStack gap="2">
        <H1 fontSize="6xl" lineHeight="6xl" fontWeight="800" m="0">
          News
        </H1>
        <Paragraph size="lg" color="color-10">
          Articles, interviews and match reports from the club.
        </Paragraph>
      </YStack>

      {lead ? (
        <Link href={`/news/${lead.id}`} className="sg-link">
          <NewsCard
            {...newsCardMeta(lead)}
            title={lead.title}
            summary={lead.summary}
            imageSrc={lead.image?.src}
            orientation="lead"
          />
        </Link>
      ) : (
        <Paragraph>No news yet. New posts appear here as soon as the club publishes them.</Paragraph>
      )}

      {rest.length > 0 ? (
        <div className={styles.grid}>
          {rest.map((item) => (
            <Link key={item.id} href={`/news/${item.id}`} className={`sg-link ${styles.item}`}>
              <NewsCard
                {...newsCardMeta(item)}
                title={item.title}
                summary={item.summary}
                imageSrc={item.image?.src}
                orientation="vertical"
              />
            </Link>
          ))}
        </div>
      ) : null}
    </YStack>
  )
}
