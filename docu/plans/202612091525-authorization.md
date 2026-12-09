# Plan: Authorization (roles, permissions and policies)

- **Created:** 2026-12-09 15:25
- **Branch:** `feature/authorization` (from `dev`)
- **Stage:** 1 – Implement web app ([general.md](../general.md), [web.md](../web.md))
- **Depends on:** [Authentication](202612071713-authentication.md) (Phase 1, implemented)
- **Explanation:** [docu/explanations/authorization.md](../explanations/authorization.md). It holds
  the **permission matrix** and the rules. The code copies them.
- **Review:** [202612091606-authorization-review.md](review/202612091606-authorization-review.md)
  (considered; see "Changes after review")
- **Status:** matrix filled in and open questions answered (2026-12-09, see "Resolved
  questions"). Review considered. **Implemented 2026-12-09** on `feature/authorization` (see
  "Implementation notes").

## Goal

Answer "may this user do this?" in one place, for every feature that follows (absences,
injuries, trainings, video analysis, tactics). Quizzes are dropped (decided 2026-12-09).

Today we can only ask "does the user have role X?" (`requireRole`). That is not enough:

- **Role checks are spread out.** Each page lists the roles it allows. Changing who may
  edit trainings would mean finding every `requireRole(..., 'coach', 'staff')`.
- **Roles don't answer ownership.** A player may edit *their own* absence, not someone
  else's. A player may delete *their own* comment.
- **Existing data has no rules.** The home page and `/api/trainings` and `/api/players`
  show trainings and the squad (with `injured` / `absent` status) to everyone, including
  guests. The matrix now says trainings and availability are members-only.

## Approach: a permission matrix plus a few rules

Two layers, checked in this order:

1. **Matrix (RBAC):** for each *resource* and each *role*, which of Create, Read,
   Update and Delete are allowed. This is the table in the explanation doc, and the code
   has the same table.
2. **Rules:** conditions that depend on the record or the change itself: ownership
   (lowercase letters) and the numbered rules below, such as "only an admin can make
   someone an admin". Rules can only take a permission away, never add one the matrix
   doesn't grant.

Why not a policy engine or a library (CASL, Casbin, Cerbos)? The rules fit in one file of
plain TypeScript, the real API (ASP.NET) will enforce its own copy anyway, and a table a
person can read and fill in is worth more here than a rule language. If the rules grow
past what a table and a handful of functions can express, revisit (see "Later").

### Matrix notation

Each cell holds a subset of `CRUD`, in that order:

| Letter | Meaning |
|---|---|
| `C` / `R` / `U` / `D` | Create / Read / Update / Delete **any** record of this resource |
| `c` / `r` / `u` / `d` | the same, but only **own** records (see "Resources") |
| `-` | nothing |

Example: `cRud` for a coach on *Absences* = report own absences, read all, edit and
withdraw only own.

### Decisions

| Topic | Decision | Reason |
|---|---|---|
| Source of truth | The matrix lives in code as `PERMISSIONS` in `backend/src/permissions.ts`, exported from `@sportgment/backend`. The explanation doc shows the same table. | The mock backend stands in for the API, and the API is what enforces permissions. The web app and the future mobile app import the same table, so the UI never disagrees with the backend. |
| Matrix type | Each cell is typed as a template literal over the allowed letters (`` `${'' \| 'C' \| 'c'}${'' \| 'R' \| 'r'}…` ``), plus `'-'`, so `'CRDU'` or `'X'` is a type error. Rows are `Record<Role \| 'guest', Grant>`, so a new role in `ROLES` breaks the build until every row has a cell for it. | The type checker keeps the table complete and well-formed. |
| Roles | Add **`medical`** to `ROLES` (`backend/src/types.ts`), with the label "Medical" in `lib/roles.ts` and a demo account `medic@sportgment.test` in `users.json` (scrypt hash, same demo password, documented in the README). | Injury reports are health data and need their own audience (resolved question 2). |
| Guests | `guest` (not signed in) is a column in the matrix, but not a role. | Public data (news) needs a rule too; "no session" is a real case. |
| Several roles | A user's permissions are the **union** of their roles' cells. Uppercase beats lowercase (`r` + `R` = `R`). | Matches `requireRole` today (any role passes) and the "player who is also staff" case. |
| Admin | **No implicit superuser.** The admin column is filled in like any other. | Every permission is visible in the table, so it can be audited. |
| What "own" means | One function per resource that uses lowercase letters, in a map `IS_OWN: { [resource]: (user, record) => boolean }`. Usually a field match (absences → `personId`, comments → `authorId`), but it can be membership: trainings → the user is in `participantIds`, video analyses → the user is in the analysis's team or category. A lowercase `c` means "create a record that is yours" (the action sets the owner from the session; the form can't choose). A resource with lowercase letters but no `IS_OWN` entry is a type error. | One definition of "yours" per resource, checked in one place. Membership fits the same notation, so the table stays the full picture. |
| Rules | In the same file, one function per rule (see "Rules"), called by `can()` with the target described below. | Role assignment and injury closing depend on *what* changes, not only on which record. |
| Check functions | Pure, in `backend/src/permissions.ts` (no Next.js imports, so mobile and the mock can use them). One explicit input shape per action (review 2), a discriminated union, so the type checker refuses an update without a patch:<ul><li>`can(user, resource, { action: 'create', candidate })`: the new record as it would be stored, with server-set fields (owner, ids) already filled in.</li><li>`can(user, resource, { action: 'read' \| 'delete', record })`</li><li>`can(user, resource, { action: 'update', record, patch })`: the stored record and the submitted change.</li><li>Every shape takes `parent` where a rule needs it; for `analysis-comments` it is **required** (the analysis, rule 7).</li><li>`canSome(user, action, resource)`: "allowed for at least some records" (lowercase counts). **Only for UI** (showing a button or menu item), never as the check before a change. A separate name makes that misuse visible in review.</li><li>`permissionsFor(user)` → the user's effective row per resource (for the account page and the menu).</li></ul>`user` is `{ id, roles, teamIds } \| null` (null = guest). | Pure functions are easy to test and reuse. With one shape per action, Pages, Actions and Route Handlers can't pass different things to the same rule. |
| Fields | Each resource that can be created or updated declares which fields each grant level may set, in `FIELDS[resource] = { create, own, any }` (e.g. injuries: own = `status` only; users: own = `displayName`, any = `displayName`, `roles`, …). `can()` refuses a patch or candidate with **any field not on the list** for the user's grant, including unknown fields. Field values are checked by the rules (`status` only to `recovered`, `roles` only as rule 1 allows). Input validation in the action (schema per form) runs first and rejects unknown keys too; the policy check doesn't rely on it. | Review 3. A deny-by-default field list closes the "send an extra field" hole for every mutation, not just the two rules that motivated it. |
| DAL helpers | In `apps/web/src/lib/auth.ts`, both with the same target shapes as `can()` (review 1):<ul><li>`requirePermission(nextPath, resource, target)` for pages and Server Actions.</li><li>`authorize(resource, target)` for Route Handlers: returns the user, or a JSON `Response`.</li><li>For a resource-level check before any record is loaded (opening `/trainings` at all): `requireAccess(nextPath, action, resource)` / `authorizeAccess(action, resource)`, based on `canSome`.</li></ul>Both follow the precedence table below. `requireRole` stays for now but new code uses these. | Same states and redirects as the existing DAL. The bundled `forbidden.md` confirms `forbidden()` works in Server Components, Server Functions and Route Handlers. API callers want a status code, not an HTML page. |
| Response precedence | See "Response precedence" below (review 5, 6). | A hidden record looks exactly like a missing one everywhere, so no route reveals that another team's analysis or a teammate's injury exists. A whole resource being off-limits is no secret (everyone knows the club has trainings), so 403 is honest there. Like `notFound()`, `forbidden()` inside `<Suspense>` returns HTTP 200 (CLAUDE.md); the page content is still correct. |
| Where to check | Every page, Server Action and Route Handler that reads or changes non-public data. Server Actions check **before** they change anything, and for update/delete, after loading the record (ownership needs it). | Next's auth guide: each entry point must check itself. A layout check doesn't protect nested routes or actions. |
| Lists | One helper, `filterReadable(user, resource, records, parent?)`, = `records.filter(r => can(user, resource, { action: 'read', record: r, parent }))`. It applies the matrix **and** the rules per record: a player gets the trainings in `participantIds`, analyses for their `teamIds`, and comments only of an analysis they can read. List pages and list Route Handlers use it; none checks only the role for the whole list. | Review 4. The list and the detail page can't disagree, because both go through `can()`. |
| Caching | The check runs **outside** `'use cache'` functions. Shared cached loaders return data that is the same for everyone who passes the check (e.g. all trainings). Viewer-specific results are made after the check, outside the shared cache: player status (`availability` DTO), a player's trainings, analyses per team (`filterReadable`). `getCurrentUser()` uses `'use cache: private'`, which per the bundled docs is **not stored on the server across requests in production**: every request's check uses a fresh `/me`, so a revoked role or team is enforced on the user's next request. The browser's router cache may still show the old menu for the route's `stale` time, which is UI only. `` updateTag(`user:${id}`) `` refreshes the acting user's own view; it can't reach another user's browser. | Review 8. A `'use cache'` result is shared between users, so a check inside it would cache one user's answer for everyone. Knowing what the private cache does and doesn't keep tells us that revocation is safe without extra work. (In dev, the private cache is kept in memory and refreshed in the background, so a revocation test should be run with `next start`.) |
| Proxy | `proxy.ts` stays a cookie-presence check. It does **not** check roles or permissions. | Roles aren't in the cookie; checking them there would mean an API call on every request. The page-level check is the real one. |
| Menu | Each nav item has `permission: [action, resource]`. Items for public resources render in the static shell. Member items stream in, like the user menu, from a Server Component inside `<Suspense>` that calls `getCurrentUser()` and `permissionsFor()`. The exact wiring into `AppShell`/`SideNav` (a slot like `userSlot`, with link clicks closing the menu through a small context) is settled during implementation. | Keeps public pages prerendered. Hiding a menu item is convenience only; the page still checks. |
| Existing data | Apply the matrix to what exists today:<ul><li>`/api/news`, `/api/team`: public, unchanged.</li><li>`/api/players`: public, but the `status` field is `availability` (members only). Guests and fans get the squad without `status`; players and up get it (a DTO).</li><li>`/api/trainings`: signed-in only. Players get the trainings they take part in, coach/staff/medical/admin get all.</li><li>Home page: the trainings and squad-status sections move behind `<Suspense>` with a skeleton and the check. Guests and fans see the public parts only.</li></ul>`trainings.json` gets `participantIds`. | This is the "fix" part: today everything is public by accident. |
| Proof of the mechanism | `/account` gets a "What you can do" section listing the user's effective permissions (from `permissionsFor`). A new page `/admin/permissions` shows the whole matrix and requires `R` on `users` (staff, admin). | Makes the union of several roles visible (try `captain@…`: player + staff) and gives a page that only some roles may open. |
| Real API | The matrix and rules are the contract for the ASP.NET API, which will enforce them with policy-based authorization (one policy per resource and action, plus handlers for the rules). The web check is a second gate and drives the UI. When the API exists, `/me` could return effective permissions so the two can't drift; until then both read this table. **Contract change:** `/me` now also returns `teamIds` (the authentication plan lists `{ id, email, displayName, roles }`). Like role changes, a change to a user's teams calls ``updateTag(`user:${id}`)``. The API returns the same 401/403/404 split as the precedence table. | The API must never trust the web app. One table, two enforcers. |
| Tests | Add **Vitest** to `backend/` (first test setup in the repo):<ul><li>A **table-driven test over the whole matrix**: for every resource, every column (guest included) and every action, `canSome` matches the cell. This covers guest access to every resource.</li><li>`can()` for each notation case: uppercase, lowercase with own and foreign records.</li><li>**Several roles** (review 7): lowercase + uppercase on the same action (player `r` + coach `R` on trainings → all trainings); an own-only grant plus a global grant from another role (player `cru` + medical `CRU` on injuries → may edit treatment of anyone's injury); two lowercase grants (player `crud` + medical `crud` on absences → still own only); a role with `-` plus a role with a grant (medical `-` + coach `CRUD` on tactics → allowed).</li><li>Fields: an unknown field in a patch or candidate is refused; an own-level patch with an any-level field is refused.</li><li>Every rule, with an allowed and a refused case (see Verification).</li><li>A consistency test: parse the matrix table in `docu/explanations/authorization.md` and compare it to `PERMISSIONS`, so the doc and the code can't drift.</li></ul>`pnpm test` at the root runs it. | Permission logic is pure, easy to get subtly wrong and cheap to test. The doc test turns the table you filled in into something the build checks. |

## Response precedence

What a refused or failed check returns. Checked in this order; the first match wins.

| Situation | Page | Server Action | Route Handler |
|---|---|---|---|
| identity API unavailable | throw → `error.tsx` (retry) | throw → error | 503 JSON, `Retry-After` |
| guest, resource not public | redirect to login | redirect to login | 401 JSON |
| no grant on the resource at all | `forbidden()` | `forbidden()` | 403 JSON |
| record doesn't exist, **or exists but isn't readable to this user** (not yours, other team, rule 7) | `notFound()` | not-found result | 404 JSON |
| record readable, but this action isn't allowed (or a field or rule refuses) | `forbidden()` | `forbidden()` | 403 JSON |

## Resources (rows of the matrix)

| Resource | Covers | "Own" (`IS_OWN`) |
|---|---|---|
| `news` | articles, interviews, match reports | `authorId` is the user |
| `club` | club info (name, stadium, founded) | none |
| `squad` | player list: names, numbers, positions | none |
| `availability` | whether a player is available, injured or absent (no reason); **calculated** from absences and injuries | none |
| `trainings` | training schedule and plans | user is in `participantIds` |
| `matches` | fixtures and results | none |
| `absences` | absence reports with reason | `personId` is the user (any role can be absent) |
| `injuries` | injury reports, treatment, recovery (medical) | `personId` is the user |
| `video-analyses` | analyses, clips and annotations | the analysis's `teamId` is one of the user's `teamIds` |
| `analysis-comments` | comments on an analysis | `authorId` is the user |
| `tactics` | tactic boards and formations | `authorId` is the user |
| `users` | user accounts and their roles | `id` is the user |
| `invitations` | invitation codes (authentication Phase 2) | `createdBy` is the user |

**Team membership** (`teamIds` on users, `teamId` on analyses) doesn't exist yet: the club
has one squad. This feature adds `teamIds` to the user shape (`/me`, mock users, one team
for now) so the rule can be written and tested. The video analysis feature adds `teamId`
to analyses and, if needed, real teams or categories.

## Rules

Each rule only narrows what the matrix grants.

1. **Role assignment** (`users`, create and update): staff may grant and revoke `fan`,
   `player`, `coach`, `staff` and `medical`. Granting or revoking `admin` needs the admin
   role. Staff may not update or delete a user who has the admin role.
2. **Nobody changes their own roles**, whatever their grant: not through `u` on their own
   account, and not through `U` (staff or admin editing themselves). Without this, a
   staff member could give themselves `medical` and read every injury. Another staff
   member or admin has to make the change. This also means an admin can't remove their
   own admin role, so the club can't lose its last admin by accident.
3. **Invitations** (`invitations`, create and redeem): the roles a code grants must be
   allowed for its creator: coach → `player` only; staff → up to `staff` (incl.
   `medical`); admin → any. **A user can't redeem a code they created** (otherwise rule 2
   could be bypassed with an invitation to yourself).
4. **Closing an injury** (`injuries`, update): a user whose grant is only `u` (the injured
   person) may change only `status`, and only to `recovered`. All other fields need `U`
   (medical, admin).
5. **Availability is read-only and calculated**: no create, update or delete exists for
   it; the matrix grants only `R`. The backend computes it from open absences and
   injuries **on the server's behalf**, not the viewer's (a player may not read a
   teammate's absence, but may see that they're out), and returns only the status, never
   the reason. Until absences and injuries exist, it is the stored `status` on players.
6. **Absences**: `c` sets `personId` to the current user. Only `C` (admin) may create an
   absence for someone else.
7. **Comments follow their analysis** (`analysis-comments`, all actions): a user may read,
   create or update a comment only on an analysis they may read. A player of another team
   can't read or post comments on it, even though `R` on comments looks global. Deleting
   for moderation (`D`) follows the same check.

## Folder structure (new/changed)

```
backend/
├─ data/users.json           # + medical demo user, teamIds
├─ data/trainings.json       # + participantIds
├─ src/types.ts              # + 'medical' in ROLES, teamIds on AuthUser
├─ src/permissions.ts        # PERMISSIONS, IS_OWN, rules, can(), permissionsFor()
├─ src/permissions.test.ts   # can() cases, rules, doc/code consistency test
├─ src/index.ts              # re-export permissions
├─ vitest.config.ts
└─ package.json              # vitest devDependency, "test" script
apps/web/src/
├─ lib/auth.ts               # + requirePermission(), authorize(); CurrentUser gets teamIds
├─ lib/roles.ts              # + Medical label
├─ app/api/*/route.ts        # authorize() / DTOs per the matrix
├─ app/page.tsx              # member-only sections behind Suspense + check
├─ app/account/page.tsx      # "What you can do"
├─ app/admin/permissions/    # matrix page (R on users)
├─ components/SideNav/       # nav items carry a permission
└─ components/PermissionTable/  # renders a matrix (shared by both pages)
package.json                 # root "test" script
README.md                    # medical demo account
```

## Steps

1. Roles and data: `medical` in `ROLES` and `roleLabel`, the medical demo user, `teamIds`
   on users and `/me`, `participantIds` on trainings.
2. `backend/src/permissions.ts`: types, `PERMISSIONS` copied from the explanation doc,
   `IS_OWN`, `FIELDS`, the seven rules, `can()` with one target shape per action,
   `canSome()`, `permissionsFor()`, `filterReadable()`.
3. Vitest in `backend/`: the table-driven matrix test, `can()`, several-roles, field and
   rule tests, and the doc consistency test. Root `pnpm test`.
4. DAL: `requirePermission()`, `authorize()`, `requireAccess()` and `authorizeAccess()` in
   `lib/auth.ts`, following the response precedence table.
5. Apply to existing data: API routes, home page sections. Add new member-only path
   prefixes to `PROTECTED_PREFIXES` if any.
6. Menu: permission per nav item, member items streamed in.
7. `/account` "What you can do" and `/admin/permissions`.
8. Verify (below), update `CLAUDE.md` (authorization conventions: "use
   `requirePermission`, check outside `'use cache'`, add rules in `permissions.ts`"),
   update the explanation doc from "planned" to "how it works", and write implementation
   notes here.

## Verification

- `pnpm lint`, `pnpm typecheck`, `pnpm build` and `pnpm test` pass. The build output shows
  public pages still prerendered.
- A typo in the matrix (`'CRDU'`), or a missing role column, fails `pnpm typecheck`.
- Changing one cell in the doc but not in the code fails `pnpm test`.
- Rule tests (each with an allowed and a refused case):
  - staff grants `coach` ✓, staff grants `admin` ✗, staff edits an admin's account ✗,
    admin grants `admin` ✓;
  - a fan updates their own display name ✓, their own roles ✗;
  - a coach's code with `player` ✓, with `staff` ✗; a staff code with `medical` ✓, with
    `admin` ✗;
  - a player closes their own injury ✓, edits its treatment ✗, closes someone else's ✗;
    medical edits any injury ✓, deletes one ✗;
  - a player reads a training they take part in ✓, another one ✗;
  - a player reads an analysis for their team ✓, for another team ✗;
  - a coach creates an absence for a player ✗, for themselves ✓;
  - the captain (player + staff) reads a teammate's injury ✗ (staff is `cru` there);
  - staff gives themselves `medical` ✗, gives another staff member `medical` ✓; an admin
    removes their own admin role ✗;
  - a staff member redeems their own invitation code ✗;
  - a player reads availability ✓ while reading the teammate's absence ✗, and the
    availability response has no reason;
  - a player comments on their team's analysis ✓, on another team's analysis ✗;
  - a coach deletes their own injury report ✗ (`cru`).
- In the browser, for each demo account (guest, fan, player, captain, coach, staff,
  medical, admin):
  - the menu shows only the entries the matrix allows;
  - `/account` opens for every signed-in user and lists exactly their matrix row;
  - `/admin/permissions` opens for staff and admin, and others get the 403 page;
  - the home page shows trainings and squad status only to those allowed, and a player
    sees only their own trainings.
- `curl` each `/api/*` route without a cookie and with each account's cookie: 401 for
  guests and 403 for signed-in users without the permission, 200 otherwise; `/api/players`
  has no `status` for guests and fans. With the mock identity API made to time out, a
  signed-in request returns 503, not 401.
- Hidden equals missing: a player asking for a training they don't take part in gets the
  same 404 as for an ID that doesn't exist, as a page and as a Route Handler.
- Revocation (with `next start`): in one browser, staff removes `coach` from the coach
  account; the coach's next Server Action or API call that needs it is refused, without
  signing out.
- No permission check sits inside a `'use cache'` function (grep).

## Resolved questions (2026-12-09)

1. **Admin:** an ordinary column, every permission written out.
2. **Medical staff:** a separate `medical` role. It gets full access to injuries (no
   delete) and only what else it needs. `staff` keeps only its own injuries.
3. **Analysis audience:** all players in the analysis's team or category can see it
   (player `r` with "own" = team membership). No per-player targeting for now.
4. **Drafts:** none for now.
5. **Matrix review:** staff can't grant `admin`; coaches invite only players; coaches and
   staff read all comments and may delete them (moderation); every signed-in user can open
   and edit their own account; availability is calculated and read-only; a player's
   trainings are the ones they take part in; players report injuries and may close their
   own (`cru` + rule 4); coaches can't report a player's absence; `-` means nothing.
6. **Consistency pass (2026-12-09):** coach and staff on `injuries` changed from `crud` to
   `cru`, like players: only admin deletes a medical record. Rules 2 (nobody changes their
   own roles), 3 (no redeeming your own code), 5 (availability computed on the server's
   behalf) and 7 (comments follow their analysis) were added or tightened after checking
   the rules against each other.

## Changes after review

Review: [202612091606-authorization-review.md](review/202612091606-authorization-review.md).
All eight points were checked against the plan and the bundled Next.js docs.

| # | Point | Outcome |
|---|---|---|
| 1 | `authorize()` lacks the patch | **Accepted.** Both DAL helpers take the same target shapes as `can()`. |
| 2 | One explicit input shape per action | **Accepted.** `can()` takes a discriminated union: `create` + `candidate`, `read`/`delete` + `record`, `update` + `record` + `patch`, with `parent` where a rule needs it (required for comments). The record-less question became a separate function, `canSome()`, for UI only. |
| 3 | Field allowlists | **Accepted and generalised.** `FIELDS[resource]` lists what each grant level may set; any other field, known or unknown, is refused, for every mutation. |
| 4 | List filtering | **Accepted.** The vague "filter helper" became `filterReadable()`, built on `can()`, so lists apply the matrix and every rule per record. |
| 5 | Missing vs denied records | **Accepted, with one refinement.** Missing and hidden records both give 404 / `notFound()`. A resource the user has no grant for at all gives 403, because its existence is no secret. See "Response precedence". |
| 6 | Response precedence | **Accepted.** New "Response precedence" section. Added 503 + `Retry-After` for Route Handlers when the identity API is unavailable (the plan only covered pages). |
| 7 | Several-roles tests | **Accepted and extended.** A table-driven test checks every cell of the matrix (incl. guest for every resource), plus explicit conflict cases. |
| 8 | Cache and user-state drift | **Mostly already covered**; made concrete. Checked the bundled `use-cache-private.md`: in production the private cache isn't stored on the server across requests, so a role or team change is enforced on the affected user's next request; only their browser's router cache may show a stale menu. `updateTag` only refreshes the acting user's view. Added a revocation test. |
| – | Keep `ROLES`, `teamIds`, mock users and invitation data in step | **Partly applicable.** Step 1 already changes `ROLES`, `teamIds` and the mock users together, and the matrix type breaks the build on a missing role. Invitation data doesn't exist yet (authentication Phase 2); rule 3 and `FIELDS.invitations` are written now, so Phase 2 builds against them. |

## Implementation notes (2026-12-09)

### What was built

As planned, with these additions and deviations:

- **`canAll()` and a `scope` on `requireAccess`/`authorizeAccess`.** `/admin/permissions`
  needs `R` on users, but fans have `ru`, so `canSome` would let them in. Pages that show
  *all* records of a resource ask for `scope: 'all'`. Nav items carry the same scope.
- **`notFound()` in Server Actions too.** The bundled `not-found.md` says it works in
  Server Functions, so the "not-found result" in the precedence table became `notFound()`,
  the same call as in pages.
- **`/api/trainings/[id]`** (not in the original folder list). Without a single-record
  route, "hidden equals missing" had nothing to check. It uses `authorize()` with the
  loaded record, so a missing id and a training you don't take part in both answer 404.
- **Home page:** `HomeView` takes two slots. "Next up" (`TrainingList`) and "Squad"
  (`SquadList`) stream in per viewer. The squad's fallback is the public list (names, no
  status), so the names stay in the prerendered shell. The page is still partial
  prerendered (`◐`).
- **Menu:** `NAV_ITEMS` in `lib/nav.ts` carry their permission. The root layout passes the
  public ones to `AppShell`. `MemberNav` (Server Component, in `<Suspense>`) streams in the
  rest. Links share one `NavLink` component; the drawer-closing callback reaches them
  through `NavLinkContext`, so server-rendered links work without a callback prop.
- **Participant lists** are visible only to viewers with `R` on trainings
  (`trainingView`). A player sees their trainings but not who else takes part.
- **`/account` keeps `requireUser`:** every role has `r` on its own account, so a separate
  check would always pass.
- **Vitest 3, not 5.** Vitest 5 failed to start on the local Node 20.11 (`styleText` from
  `node:util`), and the project supports Node ≥ 20.9. Vitest 3 supports Node 18 and 20.
- **Separate entry `@sportgment/backend/permissions`,** so Client Components
  (`PermissionsView`, `AccountView`) can import the policy without the backend's data and
  auth modules.

New files beyond the plan's list: `components/NavLink`, `components/MemberNav`,
`components/TrainingList`, `components/SquadList`, `components/PermissionsView`,
`lib/permissions.ts` (resource labels), `lib/squad.ts`, `lib/trainings.ts`, `lib/nav.ts`,
`app/api/trainings/[id]/route.ts`.

### Verified

- `pnpm typecheck`, `pnpm lint`, `pnpm build` and `pnpm test` (405 tests) pass. The build
  shows `/`, `/news`, `/account` and `/admin/permissions` as partial prerender, and
  `/api/players`, `/api/trainings` and `/api/trainings/[id]` as dynamic.
- Type errors appear for `'CRDU'`, for a lowercase letter on a resource without an owner,
  and for a missing `medical` cell (each tried, then reverted).
- Changing one doc cell (`tactics`, player `R` → `CR`) fails the doc test with a diff of
  the cell (tried, then reverted).
- With `next start`, signing in through the login form (without JavaScript) as each demo
  account:

  | Account | `/api/trainings` | `t1` / unknown id | `/api/players` status | `/admin/permissions` | Home "Next up" |
  |---|---|---|---|---|---|
  | guest | 401 | 401 / 401 | no | → login | sign-in hint |
  | fan | 403 | 403 / 403 | no | No access | none |
  | player | t2, t3, t4 | **404 / 404** | yes | No access | own trainings |
  | captain | all + participants | 200 / 404 | yes | matrix | all |
  | coach | all + participants | 200 / 404 | yes | No access | all |
  | staff | all + participants | 200 / 404 | yes | matrix | all |
  | medic | all + participants | 200 / 404 | yes | No access | all |
  | admin | all + participants | 200 / 404 | yes | matrix | all |

  The account page's "What you can do" matched each matrix row, including the captain's
  union (`CRUD` on trainings and users, `cRud` on absences, `cru` on injuries).
- In headless Chrome: the coach gets the "No access" page and no Permissions link; staff
  and the captain see the link; staff see the matrix. `forbidden()` inside `<Suspense>`
  returns HTTP 200 with a 403 marker in the stream, and the matrix is not in the HTML.
- No permission check sits inside a shared `'use cache'` function (grep; the only hit is
  `getCurrentUser()`, which uses the per-user `'use cache: private'`).

### Not verified

- **Revocation on the next request.** The mock's users are a static JSON import and there
  is no UI to change roles yet, so a role can't be removed while the server runs. The
  reasoning (no server-side private cache in production) is in the Caching decision. Test
  it with the user-management feature.
- **503 from Route Handlers** when the identity API is unavailable. The code path exists
  (`respond()` in `lib/auth.ts`), but it wasn't exercised: the mock has no switch to make
  `/me` fail. The DAL's response mapping has no unit tests; only the pure policy does.
- **Server Actions** with `requirePermission`: no action changes data yet. The first
  feature with a form (absences or injuries) exercises it.

### Found along the way

- ESLint crashes on Node < 20.12 when it has findings to print (`util.styleText` in its
  formatter), which hides the findings. `npx eslint -f json .` shows them. Noted in
  `CLAUDE.md`.
- The first CSS for the permission table used `var(--color10)`. Tamagui's variables are
  `--color-10`, and a wrong name fails silently. Caught in the screenshot; noted in
  `CLAUDE.md`.

## Later (not in this feature)

- `/me` returns effective permissions from the API, and the web uses them instead of the
  shared table.
- Real teams and categories (youth, women's team) with their own coaches: the matrix may
  then need to apply per team membership, not only globally.
- Notify medical staff when a player closes an injury, if they want to confirm it.
- Unit tests for the DAL's response mapping (`lib/auth.ts`), once the web app has a test
  setup, and a mock switch that makes `/me` time out, to test the 503 path.
- If rules outgrow a table and a few functions, evaluate a policy library (CASL) or a
  policy service (Cerbos).
