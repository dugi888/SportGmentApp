# Copilot instructions

## Project and architecture

SportGment is a pnpm-workspace monorepo for a sports-club hub. The current scope is the web app; mobile is planned for later. For feature requests, do not implement features or edit plans. Read `docu/general.md` and `docu/web.md`, then review a relevant plan created by someone else under `docu/plans/` and suggest plan changes in your response if needed. If no suitable plan exists, ask the user to provide one.

- `apps/web` is a Next.js 16 App Router app. Pages are server-first; interactive Tamagui components belong in Client Components.
- `packages/ui` contains shared Tamagui components and configuration. Keep it free of Next.js/web-specific code. Import UI primitives from `@sportgment/ui`; the project card component is `SgCard`.
- `backend` is a mock API: JSON lives in `backend/data/`, with typed async access functions in `backend/src/index.ts` and types in `backend/src/types.ts`. Keep async signatures so a real backend can replace it.
- Pages call backend functions in `'use cache'` functions and pass data to client views. Route handlers under `apps/web/src/app/api/` expose the same backend functions.
- `apps/web/src/app/TamaguiProviders.tsx` provides Tamagui context, injects SSR CSS, and handles light/dark themes. The UI package and workspace packages are TypeScript source consumed directly by Turbopack.

## Commands

Use pnpm from the repository root (Node >= 20.9; pnpm 10, version pinned in `package.json`).

- `pnpm install`
- `pnpm dev` — start the web app at `http://localhost:3000`
- `pnpm build` — production build
- `pnpm start` — serve the production build
- `pnpm lint` — ESLint for the web app
- `pnpm typecheck` — type-check all workspaces
- `docker compose up web` — development container
- `docker compose --profile prod up web-prod` — production container at port 3001

There is currently no test framework or single-test command. The web typecheck runs `next typegen` before TypeScript; backend and UI have their own `typecheck` scripts.

## Conventions and constraints

- Use pnpm only; workspace packages must declare dependencies they import.
- Next.js 16.5 has breaking changes from older versions. Before changing Next.js code, read the relevant guide in `apps/web/node_modules/next/dist/docs/` and heed CLI deprecation or upgrade notices. `apps/web/AGENTS.md` is also maintained by Next.js; avoid removing its generated guidance.
- `cacheComponents` and `partialPrefetching` are enabled. Do not use route-segment `revalidate`, `dynamic`, or `runtime` exports; use `'use cache'` with `cacheLife`.
- Tamagui v6 style props use shorthand names and token values without `$` (for example `p="4"`, `bg="background"`). Media and pseudo-state clauses are inline values (for example `flexDirection="row max-md:column"`); use `render="main"` for the HTML element. Older `$sm`, `hoverStyle`, and `pressStyle` patterns are not supported. Check dev/build output for `[tamagui]` warnings.
- Keep shared UI platform-neutral; place Next.js routing and web-specific behavior in `apps/web`.
- Work on `feature/*` branches from `dev`; `main` is protected. Leave commits and pushes to the user.
