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
pnpm test           # Vitest in every workspace that has tests (backend today)
pnpm --filter @sportgment/web add <pkg>   # add a dependency to one workspace
docker compose up web                      # dev in a container, hot reload
docker compose --profile prod up web-prod  # standalone production image on :3001
```

Tests: Vitest 3 in `backend/` (`src/*.test.ts`). Vitest 3, not newer: the project supports Node 20.9+, and Vitest 4+ needs a newer Node. On Node < 20.12, ESLint crashes in its output formatter when it has findings (`util.styleText`); run `npx eslint -f json .` in `apps/web` to read them.

## Architecture

pnpm workspaces monorepo. Internal packages are linked with `workspace:*`, and pnpm is strict: a package can import only the dependencies it declares.

- `apps/web` (`@sportgment/web`): Next.js 16 App Router. `cacheComponents` and `partialPrefetching` are on.
- `packages/ui` (`@sportgment/ui`): Tamagui config (`src/tamagui.config.ts`) and shared components. It re-exports all of `tamagui`, so import UI primitives from `@sportgment/ui`. This package will be shared with the future mobile app, so keep it free of web/Next-specific code.
- `backend` (`@sportgment/backend`): mock backend. JSON in `backend/data/` is imported statically and exposed through typed async functions in `backend/src/index.ts` (types in `src/types.ts`). It stands in for a real API, so keep the async signatures when a real backend replaces it.

Workspace packages are TypeScript-source only (no build step). Turbopack transpiles them automatically.

Data flow: Server Components (e.g. `apps/web/src/app/page.tsx`) call `@sportgment/backend` inside a `'use cache'` function and pass the results to Client Components in `apps/web/src/components/`. Shared cached loaders live in `apps/web/src/lib/` (e.g. `news.ts`). Route handlers in `src/app/api/*/route.ts` expose the same functions over HTTP. `'use cache'` is not allowed directly in a route handler body, so call a cached helper instead. Under Cache Components, the `revalidate`, `dynamic` and `runtime` segment exports are not supported. Use `'use cache'` with `cacheLife` instead.

Dynamic routes (`[id]`): Partial Prefetching expects `params` to be read inside `<Suspense>`, in a child component, with a fallback shaped like the content. Otherwise dev warns about instant navigation, even with `generateStaticParams`. See `apps/web/src/app/news/[id]/page.tsx`.

Components: one folder per component, in both `apps/web/src/components/` and `packages/ui/src/`. A folder holds `Name/Name.tsx` plus `Name/index.ts` with a named re-export, so `Name.stories.tsx` and tests can sit next to it later. Import through the folder (`@/components/Name`, or `@sportgment/ui`, whose `src/index.ts` re-exports every folder). Shared components use Tamagui's `Image`, not `next/image`. Static assets live in `apps/web/public/` (news covers: `public/images/news/{id}.svg`).

Layout: the root layout wraps every page in `AppShell` (`apps/web/src/components/`), which has a 30/70 sidebar and the page `<main>`. Pages render only their own content. Add menu entries in `lib/nav.ts`, with the permission their page needs (see Authorization).
- While the menu is open, the ✕ inside it closes it. While it's closed, ☰ plus `APP_NAME` (`src/lib/app.ts`) show at the top-left.
- Opening and closing animate. Sizes, positions and transitions live in `AppShell/AppShell.module.css`, driven by `data-*` attributes, including the delayed `visibility` that keeps hidden links untabbable and the reduced-motion rule. Tamagui styles only the visuals inside.
- Responsive layouts inside the content area should depend on the container's width, not the viewport, because the menu changes the available width. Use CSS grid `auto-fill` in a CSS Module, as in `NewsFeedView/NewsFeedView.module.css` (at most 3 columns, at least 260px each), or container queries (`container-type: inline-size` + `@container`, `cqi` units), as in `HomeView/HomeView.module.css`.
- Tamagui wraps `Button` in a `display: contents` theme `<span>`, so in DOM code use `closest()` rather than `parentElement`. Wrap Tamagui content in `next/link` with `className="sg-link"`.

Tamagui components need React context, so files that use them must be Client Components (`'use client'`). `apps/web/src/app/TamaguiProviders.tsx` wraps the app: it injects `config.getCSS()` during SSR via `useServerInsertedHTML` and handles light/dark through `@tamagui/next-theme`. It runs in runtime mode, with no Tamagui compiler.

`next.config.ts` uses `output: 'standalone'` with `outputFileTracingRoot` at the repo root. The Docker `runner` stage depends on both.

## Authentication

Plan and decisions: `docu/plans/202612071713-authentication.md`. Next.js is a Backend-for-Frontend: the browser never sees a token.

- **Env** (`apps/web/.env.local`, template `.env.example`): `AUTH_BACKEND=mock|api` (required, no default, no fallback), `SESSION_SECRET`, and `MOCK_AUTH_SECRET` (mock) or `AUTH_API_URL` (api). `src/instrumentation.ts` refuses to start without them. Config is read lazily, so `next build` needs none of it.
- **Backend** (`backend/src/auth/`): `index.ts` picks `mock.ts` or `api.ts` and dynamically imports only that one. Both implement `AuthBackend` and match ASP.NET Identity's shapes. Transient failures (timeout, network, 5xx) throw `AuthUnavailableError`; definitive answers are returned values.
- **Session** (`lib/session.ts`): the token pair is sealed with iron-session into one httpOnly cookie (`__Host-sg_session` in production, `sg_session` in dev). To delete it, set it with `clearedSessionCookieOptions()`. A bare `delete()` doesn't clear a `__Host-` cookie.
- **DAL** (`lib/auth.ts`): `getCurrentUser()` (`'use cache: private'`, tagged `user:<id>`) returns `signed-in | guest | unavailable`; `requireUser(nextPath)` / `requireRole(nextPath, ...roles)` (for permissions, see Authorization). Call them in every page, Server Action and Route Handler that needs a user. Read them inside `<Suspense>` (see `app/account/page.tsx`). Hiding UI is not authorization. A Server Action that changes the user's roles calls ``updateTag(`user:${id}`)``.
- **`unavailable` is not a sign-out:** `requireUser` throws, and `app/error.tsx` offers a retry. Never redirect to login on it.
- **`proxy.ts`** refreshes tokens within 5 minutes of expiry (1.5 s timeout; a transient failure keeps the cookie) and redirects guests away from `PROTECTED_PREFIXES`. Add new member-only path prefixes there **and** call the DAL in the page.
- Redirect targets from user input go through `safeNextPath()` (`lib/redirect.ts`).
- `forbidden()` (403 → `app/forbidden.tsx`) needs `experimental.authInterrupts`, which is on. Like `notFound()` inside `<Suspense>`, it returns HTTP 200.
- Demo accounts and their password: README.

## Authorization

Plan and decisions: `docu/plans/202612091525-authorization.md`. The matrix the user maintains: `docu/explanations/authorization.md`.

- **Policy** (`backend/src/permissions.ts`, also `@sportgment/backend/permissions` for Client Components): `PERMISSIONS` (resource × role → CRUD letters; lowercase = own records), `IS_OWN`, `FIELDS` (deny by default: a resource without a field list can't be created or updated), `RULES` (only narrow the matrix). A test compares `PERMISSIONS` with the doc's table, so change both together.
- **Checks:** `can(user, resource, target)` with one shape per action: `{ action: 'create', candidate }`, `{ action: 'read' | 'delete', record }`, `{ action: 'update', record, patch }`, plus `parent` for comments (the analysis). `canSome` / `canAll` are for UI and resource-level access only, never the check before a change. Lists go through `filterReadable`.
- **DAL** (`lib/auth.ts`): `requireAccess(nextPath, action, resource, scope?)` and `requirePermission(nextPath, resource, target)` in pages and Server Actions; `authorizeAccess` / `authorize` in Route Handlers (return the user, or a JSON `Response` to return as is). Order: unavailable (throw / 503) → guest (login / 401) → no grant (`forbidden()` / 403) → missing or hidden record (`notFound()` / 404, the same for both) → refused (403). Pass a missing record as `undefined`, not an early `notFound()`, so the order holds. New code uses these, not `requireRole`.
- **Public pages** use `getViewer()` (unavailable counts as a guest) and shape data per viewer after the check, e.g. `squadFor`, `trainingsFor`. Never check inside a `'use cache'` function; shared loaders return the same data for everyone.
- **Menu:** entries live in `lib/nav.ts` with the permission their page needs. Public ones render in the shell; member ones stream in via `MemberNav`.
- New role: add it to `ROLES`; the build fails until every matrix row has a cell for it.

## Video clips

Plan, spike results and decisions: `docu/plans/202612091703-video-clips.md`.

- **Cutting happens in the browser:** `apps/web/src/workers/clip-cutter.ts` (Mediabunny, WebCodecs) in a Web Worker created with `new Worker(new URL(...), { type: 'module' })`. Clips are H.264 MP4, no audio, ≤ 1080p, `QUALITY_MEDIUM`. The match video is never uploaded.
- **Queue** (`lib/clip-queue.ts`): a module-level store (`useSyncExternalStore`), one clip at a time, so it survives in-app navigation.
- **Upload:** `POST /api/clips/prepare` (through the proxy) records a pending upload and returns a token. Then two raw `PUT`s go to `/api/clips/upload/{id}/thumbnail` and `/video`. Those routes are excluded from the proxy matcher (it buffers bodies), so `checkUpload` (`lib/clips.ts`) checks the token **and** the live session.
- **Storage** (`backend/src/clips/`, imported as `@sportgment/backend/clips`, server only):
  - `CLIP_STORAGE=disk|none` (required).
  - `disk.ts`: `index.json` is the only thing that publishes a clip. Every change goes through `mutate()` under a lock file. Fault-injection tests are in `disk.test.ts`.
  - Store errors are typed (`ClipError.status`); `clipErrorResponse` maps them to HTTP.
- **Authorization:** `video-clips` and `clip-folders` rows plus rule 8 (team only, even with `CRUD`). The store also checks that a folder belongs to the clip's team.
- Next.js strips `Content-Length` from Route Handler responses (`send-response.js`). Range responses still carry the size in `Content-Range`.
- `mediabunny` is in `serverExternalPackages`. When bundled, each route got its own copy and Mediabunny warned that it was loaded twice.

## Design system (club palette)

Plan and reasoning: `docu/plans/202612071833-design-ui.md`.

- **Colours:** club yellow `#ffe41c` and black `#000000`, as tokens `club-yellow`, `club-yellow-press`, `club-black`, `club-ink` and `club-muted` (`packages/ui/src/tamagui.config.ts`).
  - The config remaps the v6 preset's neutral and blue ramps in **every** theme. `color-1…11`, `background` and the rest are a neutral ramp ending in `#000` (dark mode is true black), and `accent-background` is yellow. Prefer theme keys; use `club-*` tokens only for brand fills.
  - **Yellow is a fill, never text or thin lines on a light surface** (1.23:1). Put black on yellow (16.4:1), or yellow on black (the menu).
  - Status colours stay semantic: `red-600`, `orange-500` and `green-600`, never the brand yellow.
- **Type:** Barlow (body) and Barlow Condensed (headlines, dates, shirt numbers), loaded with `next/font` in the root layout as `--font-body` / `--font-display`. Tamagui's `body` / `heading` fonts point at those variables. Use `fontFamily="heading"` for display text.
- **Shared components:**
  - `PrimaryButton`: the one main action per view.
  - `CategoryTag`: tone `brand` or `neutral`.
  - `ClubBadge`
  - `NewsCard`: takes `category` and `date`, with `orientation` `horizontal`, `vertical` or `lead`. Get the props from `newsCardMeta(item)` in `lib/format.ts`.
- **Shapes:** corners are `rounded="sm"` (4 px) on cards, images and buttons, and `xs` on tags. `full` only for avatars and dots. No shadows on cards; hover darkens the border and underlines the title (`.sg-card-title` inside `.sg-link`).
- **Avoid template tells:**
  - meta strings joined with `·`
  - all-caps labels
  - arrows appended to link text
  - identical cards for everything (use lists with dividers where content is a list)
- **The menu** renders inside `<Theme name="dark" forceClassName>` on a `club-black` fill. Without `forceClassName`, dark-mode browsers get a hydration mismatch, because the server renders the root as light.
- Text links in content use the `.sg-text-link` class (globals.css).

## Tamagui 3 / v6 preset style grammar

This differs from most Tamagui examples online. The type checker does not catch everything, so check the dev-server log for `[tamagui]` warnings.

- Only shorthands are allowed: `p`, `px`, `m`, `mx`, `bg`, `rounded`, `w`, `h`, `maxW`, `minW`, `justify`, `items`, and others (full list in `@tamagui/config` `v6-base.d.ts`). This includes positioning: `t`, `l`, `r`, `b`, `z`, `shrink`, `grow`, `self` (`top`, `zIndex` are type errors).
- Theme color keys: `color-1`…`color-11`, `color`, `background`, `background-hover`, `border-color`, `border-color-hover`, `shadow-1`…`shadow-7`, `accent-background`.
- `Button` takes `size="xs|sm|md|lg|xl"` and `variant="outlined|quiet"`. There is no `chromeless` prop.
- For scrollable areas, use `overflowY="auto"` with `overflowX="hidden"`. `overflow="scroll"` always shows both scrollbars.
- `flex={1}` gives a 0 basis. In a container that switches to a column (e.g. `flexDirection="row max-sm:column"`), it collapses the child's height, so use `grow={1} shrink={1}` instead.
- Modals: use Tamagui `Dialog` (portal, focus trap, Escape). Focus callbacks such as `onCloseAutoFocus` receive a details object with `cancel()`, not a DOM event with `preventDefault()`. See `packages/ui/src/NewsGallery/`.
- Tamagui's reset CSS removes the outline from `button`. `apps/web/src/app/globals.css` restores it with `:focus-visible`. The reset also applies `all: unset` to native `input`s, so a native checkbox needs `appearance: auto` (see `LoginForm.module.css`), and a native `li` becomes inline: set `display: block` before giving it a border (see `HomeView.module.css`).
- `Button` accepts `type="submit"` for forms. Native form fields (`Input`, `Label htmlFor`) work with Server Actions.
- Token values have no `$`: `p="4"`, `gap="2"`, `bg="background"`, `borderColor="border-color"`, `color="color-10"`, `fontSize="2xl"`, `rounded="lg"`. Palette colors look like `red-600`. In CSS Modules, theme values are variables with the same names: `var(--color-10)`, `var(--border-color)` (not `--color10`, which doesn't exist and fails silently).
- Media queries and pseudo states are inline value clauses: `flexDirection="row max-md:column"`, `color="gray hover:blue"`. The old `$sm={{…}}`, `hoverStyle` and `pressStyle` props are removed.
- To set the HTML element, use `render="main"` (the old `tag` prop is gone).
- `tamagui` already exports `Card`; the project's card is `SgCard`.

## Next.js version caveat

`apps/web/AGENTS.md` warns that Next.js 16.5 differs from older versions. Before writing Next.js code, check the bundled docs in `node_modules/next/dist/docs/`, and heed any deprecation or upgrade notices that `next dev` or `next build` print.
