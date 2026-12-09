import 'server-only'
import { type Player, type PolicyUser, canSome, getPlayers } from '@sportgment/backend'
import { cacheLife } from 'next/cache'

/**
 * The squad as one viewer may see it. Names, numbers and positions are public (`squad`);
 * whether a player is available, injured or absent is `availability`, members only.
 */
export type SquadMember = Omit<Player, 'status'> & { status?: Player['status'] }

/** Shared cache: the same for everyone. Never filter inside it (it can't see the viewer). */
async function loadPlayers() {
  'use cache'
  cacheLife('hours')
  return getPlayers()
}

/** The public squad, without status: safe to prerender and to show to anyone. */
export async function loadPublicSquad(): Promise<SquadMember[]> {
  'use cache'
  cacheLife('hours')
  return withoutStatus(await getPlayers())
}

function withoutStatus(players: Player[]): SquadMember[] {
  return players.map((player) => {
    const member: SquadMember = { ...player }
    delete member.status
    return member
  })
}

/** The squad for this viewer: with status only if they may read availability. */
export async function squadFor(viewer: PolicyUser | null): Promise<SquadMember[]> {
  const players = await loadPlayers()
  return canSome(viewer, 'read', 'availability') ? players : withoutStatus(players)
}
