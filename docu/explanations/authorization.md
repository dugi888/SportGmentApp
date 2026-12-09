# How authorization works

> The decisions and their reasons are in the plan,
> [202612091525-authorization.md](../plans/202612091525-authorization.md). The **permission
> matrix** below is the source: the code has the same table, and a test fails if the two
> differ.

[Authentication](authentication.md) answers **who** you are. Authorization answers **what
you may do**: read the training plan, report an absence, edit a video analysis, see an
injury report.

## The short version

- Every user has one or more **roles**: `fan`, `player`, `coach`, `staff`, `medical`,
  `admin`. A visitor who isn't signed in is a **guest**.
- For each kind of data (a **resource**) and each role, the matrix below says which of
  **C**reate, **R**ead, **U**pdate and **D**elete are allowed.
- A user with several roles gets everything any of their roles allows.
- Some permissions apply only to **your own** records, like your own absence or the
  trainings you take part in. Those are written in lowercase.
- A few **rules** narrow the matrix further, for example "staff can't make anyone an
  admin". Rules can only take permissions away, never add them.
- The check happens on the server, in every page, form action and API route. Hiding a
  button or a menu item is only for convenience; it doesn't protect anything.

## Permission matrix

### How to read a cell

The allowed letters, in the order `CRUD`:

| Letter          | Meaning                                                          |
| --------------- | ---------------------------------------------------------------- |
| `C`             | create new records                                               |
| `R`             | read all records                                                 |
| `U`             | update any record                                                |
| `D`             | delete any record                                                |
| `c` `r` `u` `d` | the same, but only for **your own** records (see the next table) |
| `-`             | nothing                                                          |

Examples: `R` = read only. `CRUD` = everything. `cRud` = create your own, read all, edit
and delete your own. `-` = no access.

### The matrix

| Resource            | What it covers                                                     | guest | fan | player | coach | staff | medical | admin |
| ------------------- | ------------------------------------------------------------------ | ----- | --- | ------ | ----- | ----- | ------- | ----- |
| `news`              | articles, interviews, match reports                                | R     | R   | R      | R     | CRUD  | R       | CRUD  |
| `club`              | club info: name, stadium, founded                                  | R     | R   | R      | R     | CRUD  | R       | CRUD  |
| `squad`             | player list: names, numbers, positions                             | R     | R   | R      | R     | CRUD  | R       | CRUD  |
| `availability`      | whether a player is available, injured or absent (no reason given) | -     | -   | R      | R     | R     | R       | R     |
| `trainings`         | training schedule and plans                                        | -     | -   | r      | CRUD  | CRUD  | R       | CRUD  |
| `matches`           | fixtures and results                                               | R     | R   | R      | R     | CRUD  | R       | CRUD  |
| `absences`          | absence reports, with the reason                                   | -     | -   | crud   | cRud  | cRud  | crud    | CRUD  |
| `injuries`          | injury reports, treatment and recovery (medical)                   | -     | -   | cru    | cru   | cru   | CRU     | CRUD  |
| `video-analyses`    | match analyses, clips and annotations                              | -     | -   | r      | CRUD  | CRUD  | -       | CRUD  |
| `analysis-comments` | players' comments on an analysis                                   | -     | -   | cRud   | cRuD  | cRuD  | -       | CRUD  |
| `video-clips`       | short clips of match actions, cut from a match video               | -     | -   | r      | CRUD  | CRUD  | -       | CRUD  |
| `clip-folders`      | the folders the clips are sorted into                              | -     | -   | r      | CRUD  | CRUD  | -       | CRUD  |
| `tactics`           | tactic boards and formations                                       | -     | -   | R      | CRUD  | CRUD  | -       | CRUD  |
| `users`             | user accounts and their roles                                      | -     | ru  | ru     | ru    | CRUD  | ru      | CRUD  |
| `invitations`       | invitation codes that give a role                                  | -     | -   | -      | crud  | CRUD  | -       | CRUD  |

### What "your own" means per resource

| Resource            | A record is yours when…        |
| ------------------- | ------------------------------ |
| `news`              | you wrote it                   |
| `trainings`         | you take part in it            |
| `absences`          | you are the one who is absent  |
| `injuries`          | you are the injured person     |
| `video-analyses`    | it's for your team or category |
| `analysis-comments` | you wrote it                   |
| `video-clips`       | it's for your team             |
| `clip-folders`      | it's for your team             |
| `tactics`           | you made it                    |
| `users`             | it's your own account          |
| `invitations`       | you created the code           |

`club`, `squad`, `availability` and `matches` have no owner, so they use only uppercase
letters.

### Rules on top of the matrix

1. **Giving roles.** Staff can give and take away the roles `fan`, `player`, `coach`,
   `staff` and `medical`. Only an admin can make someone an admin or remove the admin role,
   and staff can't change or delete an admin's account.
2. **Nobody changes their own roles.** Not even staff or an admin: another staff member or
   admin has to do it. So a staff member can't give themselves `medical` to read injuries,
   and an admin can't remove their own admin role by accident.
3. **Invitations.** A coach's invitation code can only give the `player` role. Staff codes
   can give roles up to `staff` (including `medical`), never `admin`. Only admins can invite
   admins. You can't redeem a code you created yourself.
4. **Closing an injury.** The injured person may update their own injury report only to
   **close** it (mark it recovered). Treatment and recovery details are written by medical
   staff.
5. **Availability is calculated.** Nobody writes it directly: the server works it out from
   absences and injuries, and shows only "available", "injured" or "absent", never the
   reason. That's why a player can see that a teammate is out without being allowed to
   read the teammate's absence or injury report.
6. **Absences.** You report only your own absence. Coaches and staff can't report one for a
   player; only an admin can (`C`).
7. **Comments follow their analysis.** You can read or write comments only on an analysis
   you're allowed to see. A player from another team sees neither.
8. **Clips stay in their team.** Clips and clip folders belong to one team. Even with
   `CRUD`, you can see and change only your team's clips and folders, and a clip can only
   be filed in a folder of its own team. Moving a clip or folder to another team isn't
   possible.

### Why the medical role

Injury reports are health data: they should be seen only by the injured person and the
people treating them. The `medical` role (physio, doctor) gets full access to injuries
but nothing it doesn't need: no video analyses, tactics, comments or invitations. Medical
staff can't delete medical records (no `D`); a mistake is corrected with an update.
Only an admin can delete an injury report. In return, `staff` only sees their own injuries. They still see who is out through
`availability`.

## What you get back when you're not allowed

The server checks in this order and stops at the first problem:

| Situation | A page shows | An API route answers |
| --- | --- | --- |
| The sign-in service can't be reached | an error page with "Try again" | 503 |
| You're not signed in, and the data isn't public | the sign-in page | 401 |
| None of your roles has access to this kind of data | "No access" | 403 |
| The record doesn't exist, **or it exists but isn't yours to see** | "Not found" | 404 |
| You may see the record, but not do this to it | "No access" | 403 |

A record you may not see gets the same answer as one that doesn't exist. So nobody can
find out that another team's analysis or a teammate's injury report exists by trying IDs.

## What changed for existing pages

- **Home page:** everyone sees the club, the news and the squad's names and numbers.
  Whether a player is available, injured or absent is shown only to players, coaches,
  staff, medical staff and admins. "Next up" lists all trainings for those who may read
  them all, a player's own trainings for players, a sign-in hint for guests, and nothing
  for fans.
- **`/api/trainings`:** 401 for guests, 403 for fans, and the list above for everyone else.
  `/api/trainings/{id}` answers 404 for a training a player doesn't take part in.
- **`/api/players`:** the squad for everyone, with each player's status only for members.
- **My account** has a "What you can do" table: your row of the matrix, combining all
  your roles.
- **Permissions** (`/admin/permissions`, in the menu for staff and admins) shows the whole
  matrix.

## Where the code is

```
backend/src/permissions.ts        the matrix (PERMISSIONS), "your own" (IS_OWN), allowed fields
                                  (FIELDS), the rules, and the checks: can(), canSome(), canAll(),
                                  filterReadable(), permissionsFor()
backend/src/permissions.test.ts   every matrix cell, every rule, and the comparison with this page
apps/web/src/lib/auth.ts          requireAccess() and requirePermission() for pages and form
                                  actions, authorizeAccess() and authorize() for API routes,
                                  getViewer() for public pages
apps/web/src/lib/nav.ts           menu entries and the permission each one needs
apps/web/src/lib/squad.ts         the squad per viewer (status only for members)
apps/web/src/lib/trainings.ts     trainings per viewer (all, or the ones you take part in)
```

The checks are pure functions without any Next.js code, so the future mobile app can use
them too. The real API will enforce the same table on its side; the web app's check is a
second gate and decides what the pages show.

## Changing a permission

1. Change the cell in the matrix on this page.
2. Change the same cell in `PERMISSIONS` in `backend/src/permissions.ts`.
3. Run `pnpm test`. It fails if the two tables differ.

A new role is a new entry in `ROLES` (`backend/src/types.ts`) plus a column here. The build
fails until every row in the code has a cell for it.
