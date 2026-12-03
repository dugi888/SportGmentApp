# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

SportGment: a club hub for fans, players, coaches and staff (news, trainings, squad, absences, injuries, video analysis and more; see README.md). It will ship as web and mobile apps from one codebase. **Only the web app is in scope for now.**

Requirements live in `docu/`. Read them before planning a feature:
- `docu/general.md`: rules for both platforms (Tamagui UI, Docker, GitHub Actions, branching)
- `docu/web.md`: web rules (Next.js frontend, mock backend in `/backend`, Vercel hosting)
- `docu/mobile.md`: mobile rules (TBD)

**Every feature needs a plan first:** write `docu/plans/{YYYYMMDDHHmm}-{feature-name}.md` before you implement it. Existing plans record past decisions and implementation notes.

## Branching

`main` is production and protected. `dev` is development. Work on `feature/*` branches cut from `dev` and merge through pull requests. Ignore the `master` branch.

**The user does all committing and pushing.** Do not run `git commit` or `git push`. Leave changes in the working tree.

## Commands

Use **pnpm only**: never npm or yarn, and don't create `package-lock.json` or `yarn.lock`. Run these from the repo root (pnpm workspaces in `pnpm-workspace.yaml`; Node >= 20.9; the pnpm version is pinned in `packageManager`):

```sh
pnpm install
pnpm dev            # Next dev server (Turbopack), http://localhost:3000
pnpm build          # production build (also type-checks)
pnpm start
pnpm lint           # ESLint (apps/web)
pnpm typecheck      # tsc in every workspace; web runs `next typegen` first
pnpm --filter @sportgment/web add <pkg>   # add a dependency to one workspace
docker compose up web                      # dev in a container, hot reload
docker compose --profile prod up web-prod  # standalone production image on :3001
```

There is no test framework yet.

## Architecture

pnpm workspaces monorepo. Internal packages are linked with `workspace:*`, and pnpm is strict: a package can import only the dependencies it declares.

- `apps/web` (`@sportgment/web`): Next.js 16 App Router. `cacheComponents` and `partialPrefetching` are on.
- `packages/ui` (`@sportgment/ui`): Tamagui config (`src/tamagui.config.ts`) and shared components. It re-exports all of `tamagui`, so import UI primitives from `@sportgment/ui`. This package will be shared with the future mobile app, so keep it free of web/Next-specific code.
- `backend` (`@sportgment/backend`): mock backend. JSON in `backend/data/` is imported statically and exposed through typed async functions in `backend/src/index.ts` (types in `src/types.ts`). It stands in for a real API, so keep the async signatures when a real backend replaces it.

Workspace packages are TypeScript-source only (no build step). Turbopack transpiles them automatically.

Data flow: Server Components (e.g. `apps/web/src/app/page.tsx`) call `@sportgment/backend` inside a `'use cache'` function and pass the results to Client Components in `apps/web/src/components/`. Route handlers in `src/app/api/*/route.ts` expose the same functions over HTTP. Under Cache Components, the `revalidate`, `dynamic` and `runtime` segment exports are not supported. Use `'use cache'` with `cacheLife` instead.

Tamagui components need React context, so files that use them must be Client Components (`'use client'`). `apps/web/src/app/TamaguiProviders.tsx` wraps the app: it injects `config.getCSS()` during SSR via `useServerInsertedHTML` and handles light/dark through `@tamagui/next-theme`. It runs in runtime mode, with no Tamagui compiler.

`next.config.ts` uses `output: 'standalone'` with `outputFileTracingRoot` at the repo root. The Docker `runner` stage depends on both.

## Tamagui 3 / v6 preset style grammar

This differs from most Tamagui examples online. The type checker does not catch everything, so check the dev-server log for `[tamagui]` warnings.

- Only shorthands are allowed: `p`, `px`, `m`, `mx`, `bg`, `rounded`, `w`, `h`, `maxW`, `minW`, `justify`, `items`, and others (full list in `@tamagui/config` `v6-base.d.ts`).
- Token values have no `$`: `p="4"`, `gap="2"`, `bg="background"`, `borderColor="border-color"`, `color="color-10"`, `fontSize="2xl"`, `rounded="lg"`. Palette colors look like `red-600`.
- Media queries and pseudo states are inline value clauses: `flexDirection="row max-md:column"`, `color="gray hover:blue"`. The old `$sm={{…}}`, `hoverStyle` and `pressStyle` props are removed.
- To set the HTML element, use `render="main"` (the old `tag` prop is gone).
- `tamagui` already exports `Card`; the project's card is `SgCard`.

## Next.js version caveat

`apps/web/AGENTS.md` warns that Next.js 16.5 differs from older versions. Before writing Next.js code, check the bundled docs in `node_modules/next/dist/docs/`, and heed any deprecation or upgrade notices that `next dev` or `next build` print.
