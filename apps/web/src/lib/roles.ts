import type { Role } from '@sportgment/backend'

export const roleLabel: Record<Role, string> = {
  fan: 'Fan',
  player: 'Player',
  coach: 'Coach',
  staff: 'Staff',
  medical: 'Medical',
  admin: 'Admin',
}

/** "Player, Staff": the roles that matter, without the `fan` baseline unless it's the only one. */
export function rolesSummary(roles: readonly Role[]): string {
  const shown = roles.length > 1 ? roles.filter((role) => role !== 'fan') : roles
  return shown.map((role) => roleLabel[role]).join(', ')
}
