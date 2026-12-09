'use client'

import type { NewsItem, Team } from '@sportgment/backend'
import { NewsCard, Section, SizableText } from '@sportgment/ui'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { newsCardMeta } from '@/lib/format'
import styles from './HomeView.module.css'

type HomeViewProps = {
  team: Team
  news: NewsItem[]
  /** "Next up": depends on the viewer, streams in (TrainingList). Renders nothing for fans. */
  trainingsSlot: ReactNode
  /** "Squad": public names, plus status for members, streams in (SquadList). */
  squadSlot: ReactNode
}

/** How many posts the home page previews (one lead + two). */
const LATEST_NEWS_COUNT = 3

export function HomeView({ team, news, trainingsSlot, squadSlot }: HomeViewProps) {
  return (
    <div className={styles.page}>
      <header className={styles.masthead}>
        <h1 className={styles.clubName}>{team.name}</h1>
        <p className={styles.clubLine}>
          {team.stadium}, {team.city}. Founded {team.founded}.
        </p>
      </header>

      <Section title="Latest news">
        <div className={styles.news}>
          {news.slice(0, LATEST_NEWS_COUNT).map((item, i) => (
            <Link key={item.id} href={`/news/${item.id}`} className="sg-link">
              <NewsCard
                {...newsCardMeta(item)}
                title={item.title}
                summary={item.summary}
                imageSrc={item.image?.src}
                titleTag="h3"
                orientation={i === 0 ? 'lead' : 'vertical'}
              />
            </Link>
          ))}
        </div>
        <Link href="/news" className="sg-text-link" style={{ alignSelf: 'flex-start' }}>
          <SizableText fontWeight="600">All news</SizableText>
        </Link>
      </Section>

      <div className={styles.columns}>
        {trainingsSlot}
        {squadSlot}
      </div>
    </div>
  )
}
