# SportGmentApp

SportGment is a cross-platform app (web and mobile) for a sports club. For fans, it is the place for the classic club information: news, interviews, match reports, the squad and the schedule. Underneath, it is a central system for the people who run the team. Staff, coaches and players use it for game preparation, training planning, injury management and video analysis.

The goal is to replace the scattered group chats, spreadsheets and phone calls a club normally runs on. A player who can't make training reports it in the app with a reason. An injured player informs the medical staff, who then track the recovery. Coaches publish next week's trainings, share video analysis of the last match, and collect players' comments.

This is also a learning project. I am building it to learn **AI-assisted engineering**: working with an AI coding agent (Claude Code) as a pair programmer. I write requirements and review results; the agents plan and implement, with other models (provided by Copilot) I review plans for features. The process matters as much as the product: written requirements, a plan before every feature, small reviewable changes and keeping the agent's instructions (`CLAUDE.md`) up to date.

## Features (planned)

- **Absence reporting:** a player informs the coach and staff that they can't attend training, and why.
- **Injury management:** a player reports an injury so the staff can manage recovery and treatment.
- **Training management:** schedules and plans that make the next week easy to organize.
- **Video clips** (built): coaches and staff open a match video on their computer, mark actions with
  Space and save each as a short clip in folders; players of the team watch them. Only the clips are
  uploaded, never the whole match.
- **Video analysis:** coaches post match analysis and players comment.
- **News feed:** articles, interviews and match reports.
- **Match streaming:** a long-term goal.

## Tech stack

| Area              | Choice                                                                     |
| ----------------- | -------------------------------------------------------------------------- |
| Language          | TypeScript                                                                 |
| Web               | Next.js (App Router, React Server Components)                              |
| Mobile            | React Native, sharing code with web (later stage)                          |
| UI                | Tamagui: one component and styling system for web and mobile               |
| Backend           | Mock backend serving JSON data for now; to be replaced by a real API later |
| Package manager   | pnpm (workspaces monorepo)                                                 |
| Local environment | Docker and Docker Compose                                                  |
| CI/CD             | GitHub Actions                                                             |
| Hosting           | Vercel (web)                                                               |

## Design

- One design system in Tamagui (tokens, themes, components) shared by web and mobile, so both look and behave the same.
- Light and dark themes, following the system setting.
- Responsive layouts that work from phone to desktop.
- Each user role (fan, player, coach, staff) sees what is relevant to them.

## Architecture

- **Monorepo:** apps and shared packages live in one repository, so web and mobile reuse the same UI and types.
- **Shared UI package:** components and the Tamagui config live in a package the apps import, never inside one app.
- **Backend behind an interface:** the apps read data only through async functions and HTTP endpoints. A real backend can replace the mock without changing the UI.
- **Server-first web app:** pages load data on the server and send ready-made HTML, while interactive parts run in the browser.

### Project structure

```
apps/web/       Next.js web app
packages/ui/    Shared Tamagui config and components (web now, mobile later)
backend/        Mock backend: JSON data and typed access functions
docu/           Requirements (general.md, web.md, mobile.md), feature plans (docu/plans)
                and explanations of how features work (docu/explanations)
```

### How it works

Explanations of how individual features work, for readers of this repository:

- [Authentication](docu/explanations/authentication.md): signing in, sessions, token refresh, roles and demo accounts
- [Authorization](docu/explanations/authorization.md): what each role may do (permission matrix), the rules on top of it and where it's checked

## Development workflow

1. Requirements are written in `docu/` (`general.md` for both platforms, `web.md` and `mobile.md` per platform).
2. Before each feature, a plan is written to `docu/plans/{datetimestamp}-{feature-name}.md`.
3. The feature is implemented on a `feature/*` branch and checked with lint, type checks and a build.
4. Changes are reviewed, committed and merged into `dev`, then into `main` through pull requests.

Development stages: web app → CI/CD for web → mobile app → CI/CD for mobile.

## Getting started

Requirements: Node.js >= 20.9 (22 recommended), pnpm 10 (`corepack enable` picks up the version pinned in `package.json`).

Copy `apps/web/.env.example` to `apps/web/.env.local` and fill in the secrets (the file explains how to
generate them). The app refuses to start without `AUTH_BACKEND` and `SESSION_SECRET`, and without the clip
storage settings: `CLIP_STORAGE=disk` with `CLIP_STORAGE_DIR` (an absolute path, e.g. this repo's
`storage/clips`, which is gitignored) and `CLIP_UPLOAD_SECRET`, or `CLIP_STORAGE=none`.

```sh
pnpm install
pnpm dev           # http://localhost:3000
pnpm build         # production build
pnpm start         # serve the production build
pnpm lint
pnpm typecheck
pnpm test          # Vitest (backend: permission matrix and rules, clip storage)
```

### Docker

```sh
docker compose up web                      # dev server with hot reload on http://localhost:3000
docker compose --profile prod up web-prod  # production image on http://localhost:3001
```

Both services read `apps/web/.env.local` at runtime; it is never copied into an image. Compose sets
`CLIP_STORAGE_DIR` itself: the dev service keeps clips in the repo's `storage/clips` (bind mount), the
production service in the named volume `clips`.

### Demo accounts (`AUTH_BACKEND=mock`, local use only)

Until the ASP.NET Identity API exists, sign-in uses the mock in `backend/src/auth/mock.ts`. The top bar
shows a "Demo mode" badge. Every account uses the password `SportGment1!` (stored only as a scrypt hash
in `backend/data/users.json`).

| Email | Roles |
|---|---|
| `admin@sportgment.test` | fan, admin |
| `staff@sportgment.test` | fan, staff |
| `coach@sportgment.test` | fan, coach |
| `player@sportgment.test` | fan, player |
| `captain@sportgment.test` | fan, player, staff |
| `medic@sportgment.test` | fan, medical |
| `fan@sportgment.test` | fan |
| `unconfirmed@sportgment.test` | fan (email not confirmed: sign-in is refused) |

Five wrong passwords lock an account for 5 minutes (in memory; a restart clears it).

Video clips: the admin, staff, coach and captain accounts can cut clips (the admin is in the club team for
this); the player and captain watch them; fan and medic have no access. Cutting needs a current Chrome or
Edge on a computer.

## Branching

- `main`: production (protected)
- `dev`: development
- Feature work happens in `feature/*` branches and is merged through pull requests.
