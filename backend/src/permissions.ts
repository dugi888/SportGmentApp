/**
 * Authorization policy: who may do what. Plan: docu/plans/202612091525-authorization.md.
 * Readable version (the source the user filled in): docu/explanations/authorization.md.
 *
 * Two layers:
 * 1. PERMISSIONS: a matrix of resource × role → CRUD letters. Uppercase = any record,
 *    lowercase = only your own (IS_OWN), `-` = nothing. Several roles: the union.
 * 2. FIELDS and RULES: they can only narrow what the matrix grants, never widen it.
 *
 * Pure TypeScript with no data or framework imports, so the web app, the future mobile
 * app and the mock backend can all use it (`@sportgment/backend/permissions`). The real
 * API enforces the same table on its side; this copy drives the BFF checks and the UI.
 */
import { ROLES, type Role } from './types'

// --- vocabulary ------------------------------------------------------------

export const RESOURCES = [
  'news',
  'club',
  'squad',
  'availability',
  'trainings',
  'matches',
  'absences',
  'injuries',
  'video-analyses',
  'analysis-comments',
  'video-clips',
  'clip-folders',
  'tactics',
  'users',
  'invitations',
] as const
export type Resource = (typeof RESOURCES)[number]

export const ACTIONS = ['create', 'read', 'update', 'delete'] as const
export type Action = (typeof ACTIONS)[number]

/** Matrix columns: every role, plus `guest` (not signed in), which isn't a role. */
export const SUBJECTS = ['guest', ...ROLES] as const
export type Subject = (typeof SUBJECTS)[number]

/** Resources where "your own" means something (see IS_OWN). Only these may use lowercase. */
export const OWNED_RESOURCES = [
  'news',
  'trainings',
  'absences',
  'injuries',
  'video-analyses',
  'analysis-comments',
  'video-clips',
  'clip-folders',
  'tactics',
  'users',
  'invitations',
] as const satisfies readonly Resource[]
type OwnedResource = (typeof OWNED_RESOURCES)[number]

// A cell is a subset of CRUD in that order, or '-'. 'CRDU' or 'X' is a type error.
type Opt<L extends string> = '' | L
type OwnedGrant =
  | Exclude<`${Opt<'C' | 'c'>}${Opt<'R' | 'r'>}${Opt<'U' | 'u'>}${Opt<'D' | 'd'>}`, ''>
  | '-'
type UnownedGrant = Exclude<`${Opt<'C'>}${Opt<'R'>}${Opt<'U'>}${Opt<'D'>}`, ''> | '-'
export type Grant = OwnedGrant

/** A row needs a cell for every subject: a new role in ROLES breaks the build until it has one. */
type Matrix = {
  [R in Resource]: Record<Subject, R extends OwnedResource ? OwnedGrant : UnownedGrant>
}

// --- 1. the matrix ---------------------------------------------------------
// Keep it identical to the table in docu/explanations/authorization.md:
// permissions.test.ts compares the two.

export const PERMISSIONS: Matrix = {
  news: { guest: 'R', fan: 'R', player: 'R', coach: 'R', staff: 'CRUD', medical: 'R', admin: 'CRUD' },
  club: { guest: 'R', fan: 'R', player: 'R', coach: 'R', staff: 'CRUD', medical: 'R', admin: 'CRUD' },
  squad: { guest: 'R', fan: 'R', player: 'R', coach: 'R', staff: 'CRUD', medical: 'R', admin: 'CRUD' },
  availability: { guest: '-', fan: '-', player: 'R', coach: 'R', staff: 'R', medical: 'R', admin: 'R' },
  trainings: { guest: '-', fan: '-', player: 'r', coach: 'CRUD', staff: 'CRUD', medical: 'R', admin: 'CRUD' },
  matches: { guest: 'R', fan: 'R', player: 'R', coach: 'R', staff: 'CRUD', medical: 'R', admin: 'CRUD' },
  absences: { guest: '-', fan: '-', player: 'crud', coach: 'cRud', staff: 'cRud', medical: 'crud', admin: 'CRUD' },
  injuries: { guest: '-', fan: '-', player: 'cru', coach: 'cru', staff: 'cru', medical: 'CRU', admin: 'CRUD' },
  'video-analyses': { guest: '-', fan: '-', player: 'r', coach: 'CRUD', staff: 'CRUD', medical: '-', admin: 'CRUD' },
  'analysis-comments': { guest: '-', fan: '-', player: 'cRud', coach: 'cRuD', staff: 'cRuD', medical: '-', admin: 'CRUD' },
  'video-clips': { guest: '-', fan: '-', player: 'r', coach: 'CRUD', staff: 'CRUD', medical: '-', admin: 'CRUD' },
  'clip-folders': { guest: '-', fan: '-', player: 'r', coach: 'CRUD', staff: 'CRUD', medical: '-', admin: 'CRUD' },
  tactics: { guest: '-', fan: '-', player: 'R', coach: 'CRUD', staff: 'CRUD', medical: '-', admin: 'CRUD' },
  users: { guest: '-', fan: 'ru', player: 'ru', coach: 'ru', staff: 'CRUD', medical: 'ru', admin: 'CRUD' },
  invitations: { guest: '-', fan: '-', player: '-', coach: 'crud', staff: 'CRUD', medical: '-', admin: 'CRUD' },
}

// --- who's asking, and about what ------------------------------------------

/** The user as the policy sees it. `null` = guest. `CurrentUser` from the web DAL fits. */
export type PolicyUser = {
  id: string
  roles: readonly Role[]
  teamIds: readonly string[]
}

export type InjuryStatus = 'open' | 'recovered'

/**
 * The fields of each resource that the policy reads. Real records carry more; they fit as
 * long as they have these. Resources that don't exist yet are sketched just far enough
 * for their rules; the feature that builds one completes it (and its FIELDS entry).
 */
export type PolicyRecords = {
  news: { authorId?: string }
  club: object
  squad: object
  availability: object
  trainings: { participantIds: readonly string[] }
  matches: object
  absences: { personId: string }
  injuries: { personId: string; status?: InjuryStatus }
  'video-analyses': { teamId: string }
  'analysis-comments': { authorId: string; analysisId: string }
  'video-clips': { teamId: string }
  'clip-folders': { teamId: string }
  tactics: { authorId: string }
  users: { id: string; roles: readonly Role[] }
  invitations: { createdBy: string; roles: readonly Role[] }
}

/** Submitted data: a new record's fields, or the fields an update changes. */
export type Fields = Readonly<Record<string, unknown>>

/** Comments are checked against their analysis (rule 7), so `parent` is required there. */
type ParentOf<R extends Resource> = R extends 'analysis-comments'
  ? { parent: PolicyRecords['video-analyses'] }
  : { parent?: undefined }

/**
 * What a check is about, one shape per action:
 * - create: the new record as it would be stored (server-set fields such as the owner
 *   already filled in from the session, never from the form)
 * - read / delete: the stored record
 * - update: the stored record and the submitted change
 */
export type Target<R extends Resource> =
  | ({ action: 'create'; candidate: PolicyRecords[R] & Fields } & ParentOf<R>)
  | ({ action: 'read'; record: PolicyRecords[R] } & ParentOf<R>)
  | ({ action: 'delete'; record: PolicyRecords[R] } & ParentOf<R>)
  | ({ action: 'update'; record: PolicyRecords[R]; patch: Fields } & ParentOf<R>)

// --- "your own" --------------------------------------------------------------

/** When a record counts as the user's own (what a lowercase letter allows). */
const IS_OWN: { [R in OwnedResource]: (user: PolicyUser, record: PolicyRecords[R]) => boolean } = {
  news: (user, r) => r.authorId === user.id,
  trainings: (user, r) => r.participantIds.includes(user.id),
  absences: (user, r) => r.personId === user.id,
  injuries: (user, r) => r.personId === user.id,
  'video-analyses': (user, r) => user.teamIds.includes(r.teamId),
  'analysis-comments': (user, r) => r.authorId === user.id,
  'video-clips': (user, r) => user.teamIds.includes(r.teamId),
  'clip-folders': (user, r) => user.teamIds.includes(r.teamId),
  tactics: (user, r) => r.authorId === user.id,
  users: (user, r) => r.id === user.id,
  invitations: (user, r) => r.createdBy === user.id,
}

// --- 2a. fields: deny by default ------------------------------------------------

type FieldLists = {
  /** Fields a new record may have (including server-set ones such as the owner). */
  create: readonly string[]
  /** Fields an update through an own-only grant (`u`) may change. */
  own: readonly string[]
  /** Fields an update through a full grant (`U`) may change. */
  any: readonly string[]
}

/**
 * Which fields may be set. A resource with no entry can't be created or updated by
 * anyone, whatever the matrix says: a feature has to list its fields first.
 */
const FIELDS: { [R in Resource]?: FieldLists } = {
  news: {
    create: ['id', 'title', 'summary', 'category', 'author', 'authorId', 'publishedAt', 'body', 'image', 'gallery'],
    own: [],
    any: ['title', 'summary', 'category', 'author', 'publishedAt', 'body', 'image', 'gallery'],
  },
  club: { create: [], own: [], any: ['name', 'sport', 'founded', 'city', 'stadium'] },
  squad: {
    // `status` is availability: calculated, never written (rule 5).
    create: ['id', 'firstName', 'lastName', 'number', 'position'],
    own: [],
    any: ['firstName', 'lastName', 'number', 'position'],
  },
  trainings: {
    create: ['id', 'title', 'type', 'location', 'startsAt', 'durationMinutes', 'participantIds'],
    own: [],
    any: ['title', 'type', 'location', 'startsAt', 'durationMinutes', 'participantIds'],
  },
  // Sketches until the absences and injuries features design these records.
  absences: {
    create: ['id', 'personId', 'reason', 'from', 'to'],
    own: ['reason', 'from', 'to'],
    any: ['reason', 'from', 'to'],
  },
  injuries: {
    create: ['id', 'personId', 'status', 'description', 'reportedAt'],
    own: ['status'], // rule 4: and only to 'recovered'
    any: ['status', 'description', 'treatment', 'expectedReturn'],
  },
  'analysis-comments': {
    create: ['id', 'analysisId', 'authorId', 'body', 'createdAt'],
    own: ['body'],
    any: ['body'],
  },
  // A clip's team and source never change; moving it changes `folderId` (same team, rule 8).
  'video-clips': {
    create: [
      'id', 'teamId', 'folderId', 'name', 'durationSeconds', 'width', 'height', 'sizeBytes', 'thumbnailBytes',
      'sourceFileName', 'sourceStart', 'sourceEnd', 'createdBy', 'createdAt',
    ],
    own: [],
    any: ['name', 'folderId'],
  },
  'clip-folders': {
    create: ['id', 'teamId', 'parentId', 'name', 'createdBy', 'createdAt'],
    own: [],
    any: ['name', 'parentId'],
  },
  users: {
    create: ['id', 'email', 'displayName', 'roles', 'teamIds'],
    own: ['displayName'], // rule 2: never your own roles
    any: ['displayName', 'roles', 'teamIds'],
  },
  invitations: {
    create: ['id', 'code', 'roles', 'createdBy', 'expiresAt', 'maxUses'],
    own: [],
    any: [],
  },
}

// --- 2b. rules -------------------------------------------------------------------

/**
 * Rule 8: clips and clip folders stay inside their team. Every action, even with an
 * uppercase grant, needs the user to be in the record's team. (That the clip's folder
 * belongs to the same team is checked by the clip store, which has the folder.)
 */
function sameTeam(user: PolicyUser | null, target: Target<'video-clips' | 'clip-folders'>): boolean {
  if (!user) return false
  const record = target.action === 'create' ? target.candidate : target.record
  return user.teamIds.includes(record.teamId)
}

/** Roles each role may give or take away on user accounts (rule 1). */
const ASSIGNABLE: Partial<Record<Role, readonly Role[]>> = {
  admin: ROLES,
  staff: ['fan', 'player', 'coach', 'staff', 'medical'],
}

/** Roles each role may hand out with an invitation code (rule 3). */
const INVITABLE: Partial<Record<Role, readonly Role[]>> = {
  admin: ROLES,
  staff: ['fan', 'player', 'coach', 'staff', 'medical'],
  coach: ['player'],
}

function allowedBy(user: PolicyUser, table: Partial<Record<Role, readonly Role[]>>): Set<Role> {
  return new Set(user.roles.flatMap((role) => table[role] ?? []))
}

function isRoleList(value: unknown): value is Role[] {
  return Array.isArray(value) && value.every((role) => (ROLES as readonly unknown[]).includes(role))
}

/** Roles present in exactly one of the two lists (added or removed). */
function changedRoles(before: readonly Role[], after: readonly Role[]): Role[] {
  return [...before.filter((r) => !after.includes(r)), ...after.filter((r) => !before.includes(r))]
}

type Level = 'none' | 'own' | 'any'
type Rule<R extends Resource> = (user: PolicyUser | null, target: Target<R>, level: Level) => boolean

const RULES: { [R in Resource]?: Rule<R> } = {
  users: (user, target) => {
    if (!user || target.action === 'read') return true
    const isAdmin = user.roles.includes('admin')
    if (target.action === 'create') {
      // Rule 1: only roles the creator may give.
      if (!isRoleList(target.candidate.roles)) return false
      const assignable = allowedBy(user, ASSIGNABLE)
      return target.candidate.roles.every((role) => assignable.has(role))
    }
    // Rule 1: only an admin may change or delete an admin's account.
    if (target.record.roles.includes('admin') && !isAdmin) return false
    if (target.action === 'delete' || !('roles' in target.patch)) return true
    const next = target.patch.roles
    if (!isRoleList(next)) return false
    const changed = changedRoles(target.record.roles, next)
    if (changed.length === 0) return true
    // Rule 2: nobody changes their own roles, whatever their grant.
    if (target.record.id === user.id) return false
    const assignable = allowedBy(user, ASSIGNABLE)
    return changed.every((role) => assignable.has(role))
  },

  invitations: (user, target) => {
    if (!user || target.action !== 'create') return true
    // Rule 3: a code may only give roles its creator may hand out.
    if (!isRoleList(target.candidate.roles) || target.candidate.roles.length === 0) return false
    const invitable = allowedBy(user, INVITABLE)
    return target.candidate.roles.every((role) => invitable.has(role))
  },

  injuries: (_user, target, level) => {
    // Rule 4: the injured person (own-only grant) may only close the report.
    if (target.action !== 'update' || level === 'any') return true
    return target.patch.status === 'recovered'
  },

  'analysis-comments': (user, target) =>
    // Rule 7: comments follow their analysis.
    can(user, 'video-analyses', { action: 'read', record: target.parent }),

  'video-clips': (user, target) => sameTeam(user, target),
  'clip-folders': (user, target) => sameTeam(user, target),
}

// --- checks ----------------------------------------------------------------------

const LETTER: Record<Action, 'C' | 'R' | 'U' | 'D'> = { create: 'C', read: 'R', update: 'U', delete: 'D' }

function cellLevel(cell: string, action: Action): Level {
  const letter = LETTER[action]
  if (cell.includes(letter)) return 'any'
  if (cell.includes(letter.toLowerCase())) return 'own'
  return 'none'
}

function subjectsOf(user: PolicyUser | null): readonly Subject[] {
  return user ? user.roles : ['guest']
}

/** The strongest grant any of the user's roles has for this action (several roles: union). */
function levelFor(user: PolicyUser | null, action: Action, resource: Resource): Level {
  let level: Level = 'none'
  for (const subject of subjectsOf(user)) {
    const cell = cellLevel(PERMISSIONS[resource][subject], action)
    if (cell === 'any') return 'any'
    if (cell === 'own') level = 'own'
  }
  return level
}

function fieldsAllowed<R extends Resource>(resource: R, target: Target<R>, level: Level): boolean {
  if (target.action === 'read' || target.action === 'delete') return true
  const lists = FIELDS[resource]
  if (!lists) return false
  const allowed = target.action === 'create' ? lists.create : level === 'any' ? lists.any : lists.own
  const submitted = target.action === 'create' ? target.candidate : target.patch
  return Object.keys(submitted).every((field) => allowed.includes(field))
}

/**
 * May `user` do this to this record? The check before every read of a protected record
 * and before every change. Matrix first, then ownership, fields and rules.
 */
export function can<R extends Resource>(user: PolicyUser | null, resource: R, target: Target<R>): boolean {
  const level = levelFor(user, target.action, resource)
  if (level === 'none') return false

  if (level === 'own') {
    if (!user) return false
    const isOwn = (IS_OWN as Partial<Record<Resource, (u: PolicyUser, r: unknown) => boolean>>)[resource]
    const subject = target.action === 'create' ? target.candidate : target.record
    if (!isOwn || !isOwn(user, subject)) return false
  }

  if (!fieldsAllowed(resource, target, level)) return false

  const rule = RULES[resource] as Rule<R> | undefined
  return rule ? rule(user, target, level) : true
}

/**
 * Is the action allowed for at least some records (an own-only grant counts)?
 * **For UI only**: showing a button, a menu item or a section. Never use it as the check
 * before a change; that needs `can()` with the record.
 */
export function canSome(user: PolicyUser | null, action: Action, resource: Resource): boolean {
  return levelFor(user, action, resource) !== 'none'
}

/**
 * Is the action allowed for every record (an uppercase grant)? For pages that show all
 * records of a resource, e.g. the permission overview needs `R` on users, not `r`.
 */
export function canAll(user: PolicyUser | null, action: Action, resource: Resource): boolean {
  return levelFor(user, action, resource) === 'any'
}

/** The records of a list that the user may read: the matrix and every rule, per record. */
export function filterReadable<R extends Resource, T extends PolicyRecords[R]>(
  user: PolicyUser | null,
  resource: R,
  records: readonly T[],
  ...parent: R extends 'analysis-comments' ? [parent: PolicyRecords['video-analyses']] : []
): T[] {
  return records.filter((record) =>
    can(user, resource, { action: 'read', record, parent: parent[0] } as Target<R>),
  )
}

/** The user's effective cell for one resource, e.g. `cRud` (union of their roles). */
export function grantFor(user: PolicyUser | null, resource: Resource): string {
  const letters = ACTIONS.map((action) => {
    const level = levelFor(user, action, resource)
    if (level === 'any') return LETTER[action]
    if (level === 'own') return LETTER[action].toLowerCase()
    return ''
  }).join('')
  return letters || '-'
}

/** The user's effective row: one cell per resource (for the account page and the menu). */
export function permissionsFor(user: PolicyUser | null): Record<Resource, string> {
  return Object.fromEntries(RESOURCES.map((resource) => [resource, grantFor(user, resource)])) as Record<
    Resource,
    string
  >
}

/** Rule 3: nobody redeems a code they created (that would bypass rule 2). */
export function canRedeemInvitation(user: PolicyUser, invitation: PolicyRecords['invitations']): boolean {
  return invitation.createdBy !== user.id
}
