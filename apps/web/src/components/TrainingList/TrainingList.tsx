'use client'

import { Paragraph, Section, SizableText, XStack, YStack } from '@sportgment/ui'
import Link from 'next/link'
import { dateBlock, timeFormat } from '@/lib/format'
import type { TrainingView } from '@/lib/trainings'
import styles from './TrainingList.module.css'

/** A training as a fixture-list row: date block, then what and where. */
function FixtureRow({ training }: { training: TrainingView }) {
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

type TrainingListProps =
  /** The trainings the viewer may read (all, or the ones they take part in). */
  | { trainings: TrainingView[] }
  /** A guest: the schedule is for team members, who can sign in. */
  | { signIn: true }
  /** While the viewer's trainings load. */
  | { loading: true }

/** The home page's "Next up" section. */
export function TrainingList(props: TrainingListProps) {
  return (
    <Section title="Next up">
      {'trainings' in props ? (
        props.trainings.length > 0 ? (
          <ul className={styles.list} aria-label="Upcoming trainings">
            {props.trainings.map((t) => (
              <li key={t.id}>
                <FixtureRow training={t} />
              </li>
            ))}
          </ul>
        ) : (
          <Paragraph color="color-10">No trainings are scheduled for you yet.</Paragraph>
        )
      ) : 'signIn' in props ? (
        <Paragraph color="color-10">
          The training schedule is for the team.{' '}
          <Link href="/login" className="sg-text-link">
            Sign in
          </Link>{' '}
          to see yours.
        </Paragraph>
      ) : (
        <YStack gap="5" py="4" aria-busy aria-label="Loading trainings">
          {[0, 1].map((i) => (
            <XStack key={i} gap="5" items="center">
              <YStack w={56} h={64} rounded="sm" bg="color-3" />
              <YStack gap="2" grow={1}>
                <YStack h={22} w="60%" rounded="xs" bg="color-3" />
                <YStack h={16} w="40%" rounded="xs" bg="color-3" />
              </YStack>
            </XStack>
          ))}
        </YStack>
      )}
    </Section>
  )
}
