import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  ACTIONS,
  type Action,
  PERMISSIONS,
  type PolicyUser,
  RESOURCES,
  type Resource,
  SUBJECTS,
  can,
  canAll,
  canRedeemInvitation,
  canSome,
  filterReadable,
  grantFor,
} from './permissions'
import type { Role } from './types'

// --- helpers ---------------------------------------------------------------------

const TEAM = 'sgfc'

function user(id: string, roles: Role[], teamIds: string[] = [TEAM]): PolicyUser {
  return { id, roles: ['fan', ...roles], teamIds }
}

const guest = null
const fan = user('u-fan', [], [])
const player = user('u-player', ['player'])
const otherPlayer = user('u-other', ['player'])
const captain = user('u-captain', ['player', 'staff'])
const coach = user('u-coach', ['coach'])
const staff = user('u-staff', ['staff'])
const otherStaff = user('u-staff2', ['staff'])
const medic = user('u-medic', ['medical'])
const admin = user('u-admin', ['admin'], [])
const otherAdmin = user('u-admin2', ['admin'], [])

const LETTER: Record<Action, string> = { create: 'C', read: 'R', update: 'U', delete: 'D' }

// --- the matrix ------------------------------------------------------------------

describe('matrix', () => {
  // Every cell, every action, guest included: canSome agrees with the table.
  for (const resource of RESOURCES) {
    for (const subject of SUBJECTS) {
      const cell = PERMISSIONS[resource][subject]
      const asUser = subject === 'guest' ? null : { id: 'u-x', roles: [subject], teamIds: [] }
      for (const action of ACTIONS) {
        const expected = cell.toUpperCase().includes(LETTER[action])
        it(`${subject} ${action} ${resource}: ${expected}`, () => {
          expect(canSome(asUser, action, resource)).toBe(expected)
        })
      }
    }
  }

  it('matches the table in docu/explanations/authorization.md', () => {
    const doc = readFileSync(new URL('../../docu/explanations/authorization.md', import.meta.url), 'utf8')
    const lines = doc.split(/\r?\n/)
    const header = lines.findIndex((line) => /^\|\s*Resource\s*\|/.test(line) && line.includes('guest'))
    expect(header, 'matrix table not found').toBeGreaterThan(-1)

    const cells = (line: string) => line.split('|').slice(1, -1).map((cell) => cell.trim())
    const columns = cells(lines[header]!)
    const subjectColumns = SUBJECTS.map((subject) => columns.indexOf(subject))
    expect(subjectColumns.every((index) => index > 0), `columns: ${columns.join(', ')}`).toBe(true)

    const fromDoc: Record<string, Record<string, string>> = {}
    for (const line of lines.slice(header + 2)) {
      if (!line.startsWith('|')) break
      const row = cells(line)
      const resource = row[0]!.replace(/`/g, '')
      fromDoc[resource] = Object.fromEntries(SUBJECTS.map((s, i) => [s, row[subjectColumns[i]!] || '-']))
    }
    expect(fromDoc).toEqual(PERMISSIONS)
  })
})

// --- notation and several roles --------------------------------------------------------

describe('notation', () => {
  const training = (participantIds: string[]) => ({ participantIds })

  it('uppercase: any record', () => {
    expect(can(coach, 'trainings', { action: 'read', record: training([]) })).toBe(true)
  })

  it('lowercase: only own records', () => {
    expect(can(player, 'trainings', { action: 'read', record: training(['u-player']) })).toBe(true)
    expect(can(player, 'trainings', { action: 'read', record: training(['u-other']) })).toBe(false)
  })

  it('a guest never has own records', () => {
    expect(can(guest, 'trainings', { action: 'read', record: training([]) })).toBe(false)
    expect(can(guest, 'news', { action: 'read', record: {} })).toBe(true)
  })
})

describe('canAll (uppercase only)', () => {
  it('a fan reads some users (their own account), not all of them', () => {
    expect(canSome(fan, 'read', 'users')).toBe(true)
    expect(canAll(fan, 'read', 'users')).toBe(false)
    expect(canAll(staff, 'read', 'users')).toBe(true)
  })
})

describe('several roles', () => {
  it('lowercase + uppercase on the same action → uppercase (player r + coach R on trainings)', () => {
    const playingCoach = user('u-pc', ['player', 'coach'])
    expect(grantFor(playingCoach, 'trainings')).toBe('CRUD')
    expect(can(playingCoach, 'trainings', { action: 'read', record: { participantIds: [] } })).toBe(true)
  })

  it('own-only plus a global grant (player cru + medical CRU on injuries)', () => {
    const playingMedic = user('u-pm', ['player', 'medical'])
    const someoneElses = { personId: 'u-other', status: 'open' as const }
    expect(can(playingMedic, 'injuries', { action: 'update', record: someoneElses, patch: { treatment: 'Ice' } })).toBe(
      true,
    )
  })

  it('two lowercase grants stay own-only (player crud + medical crud on absences)', () => {
    const playingMedic = user('u-pm', ['player', 'medical'])
    expect(grantFor(playingMedic, 'absences')).toBe('crud')
    expect(can(playingMedic, 'absences', { action: 'read', record: { personId: 'u-other' } })).toBe(false)
  })

  it('a role with - plus a role with a grant (medical - + coach CRUD on tactics)', () => {
    const coachingMedic = user('u-cm', ['medical', 'coach'])
    expect(canSome(coachingMedic, 'read', 'tactics')).toBe(true)
    expect(canSome(medic, 'read', 'tactics')).toBe(false)
  })

  it('the captain (player + staff) gets the union', () => {
    expect(grantFor(captain, 'absences')).toBe('cRud')
    expect(grantFor(captain, 'users')).toBe('CRUD')
    expect(grantFor(captain, 'injuries')).toBe('cru')
  })
})

// --- fields ----------------------------------------------------------------------

describe('fields', () => {
  it('refuses an unknown field in a patch', () => {
    const record = { participantIds: [] }
    expect(can(coach, 'trainings', { action: 'update', record, patch: { title: 'New' } })).toBe(true)
    expect(can(coach, 'trainings', { action: 'update', record, patch: { title: 'New', hacked: true } })).toBe(false)
  })

  it('refuses an unknown field in a new record', () => {
    const candidate = { id: 't9', participantIds: [], secret: 1 }
    expect(can(coach, 'trainings', { action: 'create', candidate })).toBe(false)
  })

  it('refuses an any-level field through an own-only grant', () => {
    const own = { id: 'u-fan', roles: ['fan'] as Role[] }
    expect(can(fan, 'users', { action: 'update', record: own, patch: { displayName: 'F' } })).toBe(true)
    expect(can(fan, 'users', { action: 'update', record: own, patch: { teamIds: [TEAM] } })).toBe(false)
  })

  it('a resource without a field list cannot be written, whatever the matrix says', () => {
    expect(canSome(coach, 'create', 'tactics')).toBe(true)
    expect(can(coach, 'tactics', { action: 'create', candidate: { authorId: 'u-coach' } })).toBe(false)
  })

  it('availability has no writes at all (rule 5)', () => {
    for (const action of ['create', 'update', 'delete'] as const) {
      expect(canSome(admin, action, 'availability')).toBe(false)
    }
  })
})

// --- rules -----------------------------------------------------------------------

describe('rule 1: giving roles', () => {
  const account = (id: string, roles: Role[]) => ({ id, roles })
  const grant = (actor: PolicyUser, target: { id: string; roles: Role[] }, roles: Role[]) =>
    can(actor, 'users', { action: 'update', record: target, patch: { roles } })

  it('staff gives coach ✓, admin ✗', () => {
    expect(grant(staff, account('u-player', ['fan', 'player']), ['fan', 'player', 'coach'])).toBe(true)
    expect(grant(staff, account('u-player', ['fan', 'player']), ['fan', 'player', 'admin'])).toBe(false)
  })

  it('staff edits an admin account ✗; deletes one ✗', () => {
    const anAdmin = account('u-admin', ['fan', 'admin'])
    expect(can(staff, 'users', { action: 'update', record: anAdmin, patch: { displayName: 'X' } })).toBe(false)
    expect(can(staff, 'users', { action: 'delete', record: anAdmin })).toBe(false)
  })

  it('admin gives admin ✓', () => {
    expect(grant(admin, account('u-staff', ['fan', 'staff']), ['fan', 'staff', 'admin'])).toBe(true)
  })

  it('staff creates an account with medical ✓, with admin ✗', () => {
    const candidate = (roles: Role[]) => ({ id: 'u-new', email: 'n@x', displayName: 'N', roles, teamIds: [] })
    expect(can(staff, 'users', { action: 'create', candidate: candidate(['fan', 'medical']) })).toBe(true)
    expect(can(staff, 'users', { action: 'create', candidate: candidate(['fan', 'admin']) })).toBe(false)
  })

  it('refuses a roles value that is not a role list', () => {
    expect(grant(admin, account('u-staff', ['fan', 'staff']), ['fan', 'owner' as Role])).toBe(false)
  })
})

describe('rule 2: nobody changes their own roles', () => {
  it('a fan updates their display name ✓, their roles ✗', () => {
    const own = { id: 'u-fan', roles: ['fan'] as Role[] }
    expect(can(fan, 'users', { action: 'update', record: own, patch: { displayName: 'Fiona' } })).toBe(true)
    expect(can(fan, 'users', { action: 'update', record: own, patch: { roles: ['fan', 'staff'] } })).toBe(false)
  })

  it('staff gives themselves medical ✗, another staff member ✓', () => {
    const self = { id: staff.id, roles: staff.roles }
    const other = { id: otherStaff.id, roles: otherStaff.roles }
    expect(can(staff, 'users', { action: 'update', record: self, patch: { roles: [...staff.roles, 'medical'] } })).toBe(
      false,
    )
    expect(
      can(staff, 'users', { action: 'update', record: other, patch: { roles: [...otherStaff.roles, 'medical'] } }),
    ).toBe(true)
  })

  it('an admin removes their own admin role ✗; another admin may', () => {
    const self = { id: admin.id, roles: admin.roles }
    expect(can(admin, 'users', { action: 'update', record: self, patch: { roles: ['fan'] } })).toBe(false)
    expect(can(otherAdmin, 'users', { action: 'update', record: self, patch: { roles: ['fan'] } })).toBe(true)
  })

  it('an unchanged role list is not a role change', () => {
    const own = { id: 'u-fan', roles: ['fan'] as Role[] }
    expect(can(admin, 'users', { action: 'update', record: { id: admin.id, roles: admin.roles }, patch: { roles: ['admin', 'fan'] } })).toBe(true)
    expect(can(fan, 'users', { action: 'update', record: own, patch: { roles: ['fan'] } })).toBe(false) // field not allowed via `u`
  })
})

describe('rule 3: invitations', () => {
  const code = (createdBy: string, roles: Role[]) => ({ id: 'i1', code: 'ABC', createdBy, roles })

  it("a coach's code with player ✓, with staff ✗", () => {
    expect(can(coach, 'invitations', { action: 'create', candidate: code(coach.id, ['player']) })).toBe(true)
    expect(can(coach, 'invitations', { action: 'create', candidate: code(coach.id, ['staff']) })).toBe(false)
  })

  it("a coach can't create a code in someone else's name", () => {
    expect(can(coach, 'invitations', { action: 'create', candidate: code('u-other', ['player']) })).toBe(false)
  })

  it('a staff code with medical ✓, with admin ✗; an admin code with admin ✓', () => {
    expect(can(staff, 'invitations', { action: 'create', candidate: code(staff.id, ['medical']) })).toBe(true)
    expect(can(staff, 'invitations', { action: 'create', candidate: code(staff.id, ['admin']) })).toBe(false)
    expect(can(admin, 'invitations', { action: 'create', candidate: code(admin.id, ['admin']) })).toBe(true)
  })

  it('redeeming your own code ✗, someone else’s ✓', () => {
    expect(canRedeemInvitation(staff, code(staff.id, ['medical']))).toBe(false)
    expect(canRedeemInvitation(player, code(staff.id, ['player']))).toBe(true)
  })
})

describe('rule 4: closing an injury', () => {
  const injury = (personId: string) => ({ personId, status: 'open' as const })

  it('a player closes their own injury ✓, edits its treatment ✗, closes someone else’s ✗', () => {
    expect(can(player, 'injuries', { action: 'update', record: injury(player.id), patch: { status: 'recovered' } })).toBe(
      true,
    )
    expect(can(player, 'injuries', { action: 'update', record: injury(player.id), patch: { status: 'open' } })).toBe(
      false,
    )
    expect(can(player, 'injuries', { action: 'update', record: injury(player.id), patch: { treatment: 'x' } })).toBe(
      false,
    )
    expect(
      can(player, 'injuries', { action: 'update', record: injury(otherPlayer.id), patch: { status: 'recovered' } }),
    ).toBe(false)
  })

  it('medical edits any injury ✓, deletes one ✗', () => {
    expect(can(medic, 'injuries', { action: 'update', record: injury(player.id), patch: { treatment: 'Rest' } })).toBe(
      true,
    )
    expect(can(medic, 'injuries', { action: 'delete', record: injury(player.id) })).toBe(false)
  })

  it('a coach deletes their own injury report ✗ (cru)', () => {
    expect(can(coach, 'injuries', { action: 'delete', record: injury(coach.id) })).toBe(false)
  })

  it('the captain (player + staff) reads a teammate’s injury ✗', () => {
    expect(can(captain, 'injuries', { action: 'read', record: injury(player.id) })).toBe(false)
  })
})

describe('rule 5 and lists', () => {
  it('a player reads availability ✓ but not the teammate’s absence', () => {
    expect(canSome(player, 'read', 'availability')).toBe(true)
    expect(can(player, 'absences', { action: 'read', record: { personId: otherPlayer.id } })).toBe(false)
  })

  it('filterReadable keeps only a player’s own trainings', () => {
    const trainings = [
      { id: 't1', participantIds: ['u-player'] },
      { id: 't2', participantIds: ['u-other'] },
    ]
    expect(filterReadable(player, 'trainings', trainings).map((t) => t.id)).toEqual(['t1'])
    expect(filterReadable(coach, 'trainings', trainings)).toHaveLength(2)
    expect(filterReadable(fan, 'trainings', trainings)).toHaveLength(0)
  })
})

describe('rule 6: absences', () => {
  const absence = (personId: string) => ({ id: 'a1', personId, reason: 'Sick' })

  it('a coach creates an absence for themselves ✓, for a player ✗; an admin for anyone ✓', () => {
    expect(can(coach, 'absences', { action: 'create', candidate: absence(coach.id) })).toBe(true)
    expect(can(coach, 'absences', { action: 'create', candidate: absence(player.id) })).toBe(false)
    expect(can(admin, 'absences', { action: 'create', candidate: absence(player.id) })).toBe(true)
  })
})

describe('video analyses and rule 7: comments', () => {
  const ourAnalysis = { teamId: TEAM }
  const theirAnalysis = { teamId: 'youth' }
  const comment = (authorId: string) => ({ id: 'c1', analysisId: 'a1', authorId, body: 'Good' })

  it('a player reads an analysis for their team ✓, another team’s ✗', () => {
    expect(can(player, 'video-analyses', { action: 'read', record: ourAnalysis })).toBe(true)
    expect(can(player, 'video-analyses', { action: 'read', record: theirAnalysis })).toBe(false)
  })

  it('a player comments on their team’s analysis ✓, another team’s ✗', () => {
    expect(can(player, 'analysis-comments', { action: 'create', candidate: comment(player.id), parent: ourAnalysis })).toBe(
      true,
    )
    expect(
      can(player, 'analysis-comments', { action: 'create', candidate: comment(player.id), parent: theirAnalysis }),
    ).toBe(false)
  })

  it('a coach reads every comment and deletes any (moderation)', () => {
    expect(can(coach, 'analysis-comments', { action: 'read', record: comment(player.id), parent: ourAnalysis })).toBe(true)
    expect(can(coach, 'analysis-comments', { action: 'delete', record: comment(player.id), parent: ourAnalysis })).toBe(
      true,
    )
  })

  it('a player deletes their own comment ✓, a teammate’s ✗', () => {
    expect(can(player, 'analysis-comments', { action: 'delete', record: comment(player.id), parent: ourAnalysis })).toBe(
      true,
    )
    expect(
      can(player, 'analysis-comments', { action: 'delete', record: comment(otherPlayer.id), parent: ourAnalysis }),
    ).toBe(false)
  })

  it('filterReadable on comments needs the analysis', () => {
    const comments = [comment(player.id), comment(otherPlayer.id)]
    expect(filterReadable(player, 'analysis-comments', comments, ourAnalysis)).toHaveLength(2)
    expect(filterReadable(player, 'analysis-comments', comments, theirAnalysis)).toHaveLength(0)
  })
})

describe('video clips and rule 8: clips stay in their team', () => {
  const ourClip = { teamId: TEAM }
  const theirClip = { teamId: 'youth' }
  const newClip = (teamId: string) => ({
    id: 'k1', teamId, folderId: 'f1', name: 'Press', durationSeconds: 12, width: 1920, height: 1080,
    sizeBytes: 1000, sourceFileName: 'match.mp4', sourceStart: 10, sourceEnd: 22, createdBy: coach.id,
    createdAt: '2026-12-09T18:00:00Z',
  })
  const clubAdmin = user('u-admin', ['admin'])

  it('a player reads their team’s clips ✓, another team’s ✗, changes nothing', () => {
    expect(can(player, 'video-clips', { action: 'read', record: ourClip })).toBe(true)
    expect(can(player, 'video-clips', { action: 'read', record: theirClip })).toBe(false)
    expect(can(player, 'video-clips', { action: 'create', candidate: newClip(TEAM) })).toBe(false)
    expect(can(player, 'clip-folders', { action: 'update', record: ourClip, patch: { name: 'x' } })).toBe(false)
  })

  it('a coach creates a clip for their team ✓, for another team ✗ (despite CRUD)', () => {
    expect(can(coach, 'video-clips', { action: 'create', candidate: newClip(TEAM) })).toBe(true)
    expect(can(coach, 'video-clips', { action: 'create', candidate: newClip('youth') })).toBe(false)
    expect(can(coach, 'video-clips', { action: 'read', record: theirClip })).toBe(false)
    expect(can(staff, 'clip-folders', { action: 'delete', record: theirClip })).toBe(false)
  })

  it('a clip can be renamed and moved, never given another team or source', () => {
    expect(can(coach, 'video-clips', { action: 'update', record: ourClip, patch: { name: 'x', folderId: 'f2' } })).toBe(
      true,
    )
    expect(can(coach, 'video-clips', { action: 'update', record: ourClip, patch: { teamId: TEAM } })).toBe(false)
    expect(can(coach, 'video-clips', { action: 'update', record: ourClip, patch: { sourceStart: 0 } })).toBe(false)
  })

  it('an admin needs a team too; medical and fans have no access', () => {
    expect(can(admin, 'video-clips', { action: 'read', record: ourClip })).toBe(false)
    expect(can(clubAdmin, 'video-clips', { action: 'delete', record: ourClip })).toBe(true)
    expect(can(user('u-medic', ['medical']), 'video-clips', { action: 'read', record: ourClip })).toBe(false)
    expect(can(fan, 'clip-folders', { action: 'read', record: ourClip })).toBe(false)
    expect(can(guest, 'video-clips', { action: 'read', record: ourClip })).toBe(false)
  })
})

describe('every resource is in the matrix', () => {
  it('has a row per resource', () => {
    expect(Object.keys(PERMISSIONS).sort()).toEqual([...RESOURCES].sort() as Resource[])
  })
})
