'use client'

import type { NewsItem, Player, Team, Training } from '@sportgment/backend'
import {
  H1,
  NewsCard,
  Paragraph,
  Section,
  SgCard as Card,
  SizableText,
  XStack,
  YStack,
} from '@sportgment/ui'
import Link from 'next/link'
import { dateTimeFormat as dateFormat, newsMeta } from '@/lib/format'

type HomeViewProps = {
  team: Team
  news: NewsItem[]
  trainings: Training[]
  players: Player[]
}

/** How many posts the home page previews. */
const LATEST_NEWS_COUNT = 3

const statusLabel: Record<Player['status'], string> = {
  available: 'Available',
  injured: 'Injured',
  absent: 'Absent',
}

export function HomeView({ team, news, trainings, players }: HomeViewProps) {
  return (
    <YStack gap="8">
      <YStack gap="2">
        <H1 fontSize="4xl">{team.name}</H1>
        <Paragraph color="color-10">
          {team.city} · {team.stadium} · Founded {team.founded}
        </Paragraph>
      </YStack>

      <XStack gap="8" flexWrap="wrap" flexDirection="row max-md:column">
        <YStack flex={2} minW={300} gap="8">
          <Section title="Latest news">
            {news.slice(0, LATEST_NEWS_COUNT).map((item) => (
              <Link key={item.id} href={`/news/${item.id}`} className="sg-link">
                <NewsCard
                  meta={newsMeta(item)}
                  title={item.title}
                  summary={item.summary}
                  imageSrc={item.image?.src}
                  titleTag="h3"
                />
              </Link>
            ))}
            <Link href="/news" className="sg-link" style={{ alignSelf: 'flex-start' }}>
              <SizableText fontWeight="600" color="color-10 hover:color">
                All news →
              </SizableText>
            </Link>
          </Section>
        </YStack>

        <YStack flex={1} minW={260} gap="8">
          <Section title="Upcoming trainings">
            {trainings.map((t) => (
              <Card key={t.id}>
                <SizableText fontWeight="600">{t.title}</SizableText>
                <SizableText size="sm" color="color-10">
                  {dateFormat.format(new Date(t.startsAt))} · {t.durationMinutes} min · {t.location}
                </SizableText>
              </Card>
            ))}
          </Section>

          <Section title="Squad">
            <Card gap="1">
              {players.map((p) => (
                <XStack key={p.id} justify="space-between" gap="3">
                  <SizableText>
                    #{p.number} {p.firstName} {p.lastName}
                  </SizableText>
                  <SizableText size="sm" color={p.status === 'available' ? 'color-10' : 'red-600'}>
                    {statusLabel[p.status]}
                  </SizableText>
                </XStack>
              ))}
            </Card>
          </Section>
        </YStack>
      </XStack>
    </YStack>
  )
}
