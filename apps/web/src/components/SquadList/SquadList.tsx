'use client'

import type { Player } from '@sportgment/backend'
import { Section, SizableText, XStack, YStack } from '@sportgment/ui'
import type { SquadMember } from '@/lib/squad'
import styles from './SquadList.module.css'

const status: Record<Player['status'], { label: string; dot: 'green-600' | 'red-600' | 'orange-500' }> = {
  available: { label: 'Available', dot: 'green-600' },
  injured: { label: 'Injured', dot: 'red-600' },
  absent: { label: 'Absent', dot: 'orange-500' },
}

function SquadRow({ player }: { player: SquadMember }) {
  const shown = player.status ? status[player.status] : null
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
      {shown ? (
        <XStack items="center" gap="2" shrink={0}>
          <YStack w={8} h={8} rounded="full" bg={shown.dot} aria-hidden />
          <SizableText size="sm" color="color-10">
            {shown.label}
          </SizableText>
        </XStack>
      ) : null}
    </XStack>
  )
}

/**
 * The squad. Availability (the status dot) shows only for members who may read it;
 * everyone else gets names, numbers and positions.
 */
export function SquadList({ players }: { players: SquadMember[] }) {
  return (
    <Section title="Squad">
      <ul className={styles.list}>
        {players.map((p) => (
          <li key={p.id}>
            <SquadRow player={p} />
          </li>
        ))}
      </ul>
    </Section>
  )
}
