'use client'

import type { NewsItem, Player, Team, Training } from '@sportgment/backend'
import { NewsCard, Paragraph, Section, SizableText, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { dateBlock, newsCardMeta, timeFormat } from '@/lib/format'
import styles from './HomeView.module.css'

type HomeViewProps = {
  team: Team
  news: NewsItem[]
  trainings: Training[]
  players: Player[]
}

/** How many posts the home page previews (one lead + two). */
const LATEST_NEWS_COUNT = 3

const status: Record<Player['status'], { label: string; dot: 'green-600' | 'red-600' | 'orange-500' }> = {
  available: { label: 'Available', dot: 'green-600' },
  injured: { label: 'Injured', dot: 'red-600' },
  absent: { label: 'Absent', dot: 'orange-500' },
}

/** A training as a fixture-list row: date block, then what and where. */
function FixtureRow({ training }: { training: Training }) {
  const date = dateBlock(training.startsAt)
  return (
    <XStack gap="5" py="4" items="center">
      <YStack w={56} items="center" shrink={0}>
        <SizableText size="sm" color="color-8">
          {date.weekday}
        </SizableText>
        <SizableText fontFamily="heading" fontWeight="800" fontSize="4xl" lineHeight="4xl">
          {date.day}
        </SizableText>
        <SizableText size="sm" color="color-8">
          {date.month}
        </SizableText>
      </YStack>
      <YStack gap="1" shrink={1} minW={0}>
        <SizableText fontFamily="heading" fontWeight="700" fontSize="2xl" lineHeight="2xl">
          {training.title}
        </SizableText>
        <SizableText color="color-10">
          {timeFormat.format(new Date(training.startsAt))}, {training.durationMinutes} min, {training.location}
        </SizableText>
      </YStack>
    </XStack>
  )
}

function SquadRow({ player }: { player: Player }) {
  const { label, dot } = status[player.status]
  return (
    <XStack gap="4" py="2.5" items="center">
      <SizableText
        fontFamily="heading"
        fontWeight="800"
        fontSize="2xl"
        lineHeight="2xl"
        w={36}
        text="right"
        shrink={0}
        aria-label={`Number ${player.number}`}
      >
        {player.number}
      </SizableText>
      <SizableText grow={1} shrink={1} minW={0} fontWeight="500">
        {player.firstName} {player.lastName}
      </SizableText>
      <XStack items="center" gap="2" shrink={0}>
        <YStack w={8} h={8} rounded="full" bg={dot} aria-hidden />
        <SizableText size="sm" color="color-10">
          {label}
        </SizableText>
      </XStack>
    </XStack>
  )
}

export function HomeView({ team, news, trainings, players }: HomeViewProps) {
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
        <Section title="Next up">
          {trainings.length > 0 ? (
            <ul className={styles.list} aria-label="Upcoming trainings">
              {trainings.map((t) => (
                <li key={t.id}>
                  <FixtureRow training={t} />
                </li>
              ))}
            </ul>
          ) : (
            <Paragraph color="color-10">No trainings are scheduled yet.</Paragraph>
          )}
        </Section>

        <Section title="Squad">
          <ul className={styles.list}>
            {players.map((p) => (
              <li key={p.id}>
                <SquadRow player={p} />
              </li>
            ))}
          </ul>
        </Section>
      </div>
    </div>
  )
}
