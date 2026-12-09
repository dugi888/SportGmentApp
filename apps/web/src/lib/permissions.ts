import type { Resource, Subject } from '@sportgment/backend'
import { roleLabel } from './roles'

/** What each resource covers, as the explanation doc describes it (for the permission tables). */
export const resourceInfo: Record<Resource, { label: string; covers: string }> = {
  news: { label: 'News', covers: 'Articles, interviews, match reports' },
  club: { label: 'Club', covers: 'Club info: name, stadium, founded' },
  squad: { label: 'Squad', covers: 'Player list: names, numbers, positions' },
  availability: { label: 'Availability', covers: 'Whether a player is available, injured or absent' },
  trainings: { label: 'Trainings', covers: 'Training schedule and plans' },
  matches: { label: 'Matches', covers: 'Fixtures and results' },
  absences: { label: 'Absences', covers: 'Absence reports, with the reason' },
  injuries: { label: 'Injuries', covers: 'Injury reports, treatment and recovery' },
  'video-analyses': { label: 'Video analyses', covers: 'Match analyses, clips and annotations' },
  'analysis-comments': { label: 'Analysis comments', covers: 'Comments on an analysis' },
  'video-clips': { label: 'Video clips', covers: 'Short clips of match actions' },
  'clip-folders': { label: 'Clip folders', covers: 'The folders clips are sorted into' },
  tactics: { label: 'Tactics', covers: 'Tactic boards and formations' },
  users: { label: 'Users', covers: 'User accounts and their roles' },
  invitations: { label: 'Invitations', covers: 'Invitation codes that give a role' },
}

export const subjectLabel: Record<Subject, string> = { guest: 'Guest', ...roleLabel }
