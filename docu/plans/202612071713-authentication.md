# Plan: Authentication (login)

- **Created:** 2026-12-07 17:13
- **Branch:** `feature/authentication` (from `dev`, after `feature/news-feed` is merged)
- **Stage:** 1 – Implement web app ([general.md](../general.md), [web.md](../web.md))
- **Review:** [202612071734-authentication-review.md](review/202612071734-authentication-review.md) (Phases 1–2, considered; see "Changes after review")
- **Status:** decisions agreed 2026-12-07 (see "Resolved questions"). **Phase 1 (login)
  implemented 2026-12-07** (see "Implementation notes"). Phase 2 (registration, email and invitation codes) and Phase 3
  (Google sign-in) are designed below.

## Goal

Users can sign in and sign out. Guests keep full access to public content (news). The
signed-in user is known on the server, so later features (absences, injuries, trainings,
video analysis) can check **who** the user is and **which role** they have (fan, player,
coach, staff).

The real identity provider will be an **ASP.NET Core API using ASP.NET Identity**, built
later. Until then, the mock backend imitates that API's contract, so replacing the mock
changes no UI code. This is the same rule as the rest of `backend/`.

## What ASP.NET Identity will give us

`app.MapIdentityApi<TUser>()` (.NET 8+) adds these JSON endpoints. Re-check them against
the .NET version the API ends up using.

| Endpoint | Use |
|---|---|
| `POST /login` | Body `{ email, password, twoFactorCode?, twoFactorRecoveryCode? }`. Returns `{ tokenType: "Bearer", accessToken, expiresIn, refreshToken }` (default 1 h access, 14 days refresh). With `?useCookies=true` it sets an auth cookie instead. On failure it returns 401 with ProblemDetails `detail`: `Failed`, `LockedOut`, `NotAllowed` or `RequiresTwoFactor`. |
| `POST /refresh` | `{ refreshToken }` → a new token pair. |
| `POST /register`, `GET /confirmEmail`, `POST /resendConfirmationEmail`, `POST /forgotPassword`, `POST /resetPassword` | Account lifecycle (later phases). |
| `GET/POST /manage/info`, `POST /manage/2fa` | The user's email and 2FA settings. |

What it does **not** give us, so the API team must add it:

- **`GET /me`**, returning `{ id, email, displayName, roles: string[] }`. `/manage/info` has
  no roles or name, and the access tokens are **opaque** (Data Protection), not JWTs, so
  the web app cannot read claims out of them, and must not try.
- **Refresh must be safe to call concurrently** (review Phase 1, point 2). Either refresh
  tokens are **not single-use** (each one stays valid until it expires or the security
  stamp changes; this is the expected behaviour of Identity's default bearer refresh,
  **to be verified** against the real API), or rotation has a **reuse grace period of at
  least 30 s** in which the old refresh token returns the same new pair. With either
  contract, parallel requests that each refresh and each write a cookie leave the browser
  with a valid pair, whichever write lands last. If the API can't offer either, the
  fallback is a server-side session store (cookie = session id only; tokens and a refresh
  lock in Redis/KV, coordinated across instances). It is not built now.
- **Token revocation on logout** (optional). Bearer tokens stay valid until they expire. A
  `POST /logout` that updates the user's security stamp would invalidate the refresh token.
- **Phase 2:** the registration and invitation endpoints listed under
  [Phase 2](#phase-2-registration-and-invitation-codes). Identity's `/register` only takes
  email and password, so it can't attach a display name or invitation roles.

## Architecture: Next.js as Backend-for-Frontend (BFF)

**Chosen (2026-12-07).** The browser never sees a token. Next.js calls `/login` in bearer
mode on the server, stores the token pair in an **encrypted, httpOnly session cookie** of
its own, and calls the API with `Authorization: Bearer …` from the server.

Why this fits the project:

- **Tokens stay on the server.** JavaScript can't read the cookie (httpOnly). Server
  Components and Server Actions call the API server-to-server, so there's no CORS and no
  token in the page.
- **One API contract for web and mobile.** The future mobile app uses the same bearer
  endpoints directly, storing tokens in the device's secure storage. Bearer mode serves
  both clients; cookie mode would serve only the web.
- **Hosting-agnostic.** Web on Vercel and API anywhere (e.g. Azure). The two don't need to
  share a domain.
- **It matches the Next.js 16 docs** (`guides/authentication.md`,
  `guides/authentication-with-cache-components.md`): stateless encrypted cookie session,
  a Data Access Layer, and `'use cache: private'` for the current user.

```
 Browser ── sg_session cookie (httpOnly, encrypted) ──▶ Next.js (Vercel) = BFF
                                                         ├ proxy.ts       refresh tokens near expiry,
                                                         │                optimistic redirects
                                                         ├ Server Actions login / logout (set cookie)
                                                         ├ lib/auth (DAL) getCurrentUser, requireRole
                                                         └ Server Components / Route Handlers
                                                                 │  Authorization: Bearer <access>
                                                                 ▼
 Mobile app (later) ──── Bearer ────────────────────▶ ASP.NET Core API
                                                       MapIdentityApi + GET /me (+ data endpoints)
                                                       + POST /auth/external/google (Phase 3)
 Google (Phase 3): Next.js runs the OAuth 2.0 code flow with Google (server-side, PKCE),
 gets Google's ID token, and exchanges it at the API for our own bearer tokens.
 The mobile app sends the ID token from the native Google SDK to the same endpoint.
```

## Decisions

| Topic | Decision | Reason |
|---|---|---|
| Session storage | **Stateless**: the token pair, its expiry and the user id sealed (encrypted + signed) into one cookie with `iron-session` (`sealData` / `unsealData`). There is no session store in Next.js. | No database on the web side. Vercel's serverless instances share nothing, so a stateless cookie works everywhere. `iron-session` is the library used in the bundled Cache Components auth guide. The cookie holds about 1–2 KB, under the 4 KB limit. |
| Cookie | Named `__Host-sg_session` in production (`sg_session` in dev over http). `httpOnly`, `secure`, `sameSite: 'lax'`, `path: '/'`, no domain. Lifetime: **"Remember me"** (**unchecked by default**) = the refresh token's lifetime (14 days); otherwise a session cookie (cleared when the browser closes). | The `__Host-` prefix forces `secure`, `path=/` and no domain, so a subdomain can't set it. `lax` blocks cross-site POSTs; Server Actions also check the Origin header. |
| Secret | `SESSION_SECRET` (≥ 32 random characters), from the environment: `apps/web/.env.local` (already gitignored), Vercel env vars, Docker compose `env_file`. The app fails at startup if it's missing. | Never in the repo. |
| Token refresh | **In `proxy.ts`, as a documented exception, kept cheap and fail-safe.** Why proxy: cookies can't be written during Server Component rendering (bundled `cookies.md`), and the proxy is the only place that runs before *every* render and can rewrite the cookie. A server-side session store (see the fallback below) would remove the need, but would add infrastructure.<ul><li>**Network only when needed:** the proxy unseals the cookie and checks `expiresAt` locally. It calls `/refresh` **only** if the access token expires within 5 minutes, which is about once per hour per user. The matcher excludes static assets, images and `/_next/*`.</li><li>**Strict timeout:** 1.5 s (`AbortSignal.timeout`).</li><li>**Outcomes:**<br>success → write the new cookie on the response and the forwarded request.<br>**definitive rejection** (401/400 for the refresh token) → delete the cookie → guest.<br>**transient failure** (timeout, network error, 5xx) → **keep the cookie unchanged**: the request continues with the still-valid access token if there is one. Otherwise the DAL reports the session as `unavailable` (see Data Access Layer). A transient error never signs the user out.</li><li>**Concurrency** is solved by the API contract below, not by dedupe in the web app.</li></ul> | Addresses review points 1 and 2. The common path makes no network call. The docs' warning about slow data fetching applies to the rare refresh call, which is bounded by the timeout and falls back safely. |
| Data Access Layer | `apps/web/src/lib/auth.ts` (`import 'server-only'`) has these functions:<ul><li>`getSession()`: reads and unseals the cookie.</li><li>`getCurrentUser()`: `'use cache: private'` + ``cacheTag(`user:${id}`)``. It calls `/me` and returns `{ status: 'signed-in', user: { id, displayName, roles } }`, `{ status: 'guest' }` or `{ status: 'unavailable' }` (when the API can't be reached).</li><li>`requireUser()` / `requireRole(...roles)`: a **guest** is redirected to `/login?next=…`. **unavailable** shows an error page with a retry, not a sign-in redirect. Missing role → 403 page.</li></ul>Every Server Action, Route Handler and protected page calls these, close to the data. Server Actions that change the user's roles or profile call **``updateTag(`user:${id}`)``**. That re-renders the current route and clears prefetched routes, so the user menu and pages show the new roles immediately (bundled `updateTag.md`). Login and logout set or delete the cookie inside a Server Action, which also re-renders. | This is the Next.js DAL pattern. `'use cache: private'` is the only cache scope allowed to read cookies, and it keeps the result in the browser only. The tag fixes stale roles after a change (review Phase 2, point 5). The `unavailable` state keeps API outages from looking like sign-outs. Cache keys and tags use the `userId` only, never tokens or emails (they are stored in plain text). |
| API client | `apps/web/src/lib/api.ts` (server-only), with `apiFetch(path, init)` that adds the bearer token from the session. The mock phase calls `@sportgment/backend` functions instead. | One place handles auth headers and 401 handling. |
| Backend selection | `AUTH_BACKEND=mock\|api` is **required**: the app fails at startup if it's missing, and there is no default and no fallback. `backend/src/auth/` contains `mock.ts` now and `api.ts` (a `fetch` to the ASP.NET API) later. `index.ts` selects one **at startup**, and with `api` the mock module is never loaded. If the real API is down, the app reports `unavailable`; it never quietly switches to the mock. A deployment running the mock (e.g. a Vercel preview) shows a visible "Demo mode" badge in the top bar. | Review point 3: mock credentials and tokens must never become a production fallback. Choosing explicitly makes that impossible by construction. |
| Mock backend | `backend/src/auth/mock.ts` provides `login`, `refresh` and `getMe` with exactly the Identity and `/me` shapes and error details.<ul><li>**Credentials:** `backend/data/users.json` holds demo accounts (one per role, plus the seeded admin) with **scrypt password hashes** (`node:crypto`), never plaintext. The demo passwords are documented in the README for local use only.</li><li>**Tokens:** HMAC-signed JSON (stateless). The signing key comes from **`MOCK_AUTH_SECRET`** (≥ 32 characters, separate from `SESSION_SECRET`), and the mock throws if it's missing. The web app treats the tokens as opaque strings.</li><li>**Lockout**, mirroring Identity's defaults: a server-side, per-account counter. 5 consecutive failures → `LockedOut` for 5 minutes (overridable by env for tests). A success resets it. Unknown emails always answer `Failed`, with no state. There are no client-side checks.</li><li>**Short access-token TTL:** an env variable shortens it so the refresh path can be tested.</li></ul> | Same rule as the rest of `backend/`: async signatures matching the real API. Review points 3 and 4: no plaintext passwords, a separate required secret, and lockout that is real server behaviour that can be checked. |
| Login page | `/login`:<ul><li>Fields: email, password and "Remember me".</li><li>The Server Action `login` (`useActionState`) validates on the server and calls the backend's `login`, then `/me`. It sets the cookie and redirects to `next`. `next` must be a **relative path**, otherwise it's ignored (prevents open redirects).</li><li>Errors: `Failed` → "Email or password is incorrect" (the same text whether or not the email exists). `LockedOut` → "Too many attempts, try again later". `NotAllowed` → "Please confirm your email first".</li><li>`RequiresTwoFactor` is out of scope.</li><li>The form works without JavaScript (progressive enhancement).</li></ul> | Standard, accessible and safe. Account lockout is handled by Identity on the API. |
| Logout | A Server Action that deletes the cookie (and calls the API's `/logout` once it exists), then redirects to `/`. | Clears the session cookie; tokens can't be revoked on the API until a `/logout` endpoint exists. |
| UI: who is signed in | **Only in the top bar** (not in the side menu). Its right side shows a **"Sign in"** link for guests, or a **user menu** for members (name, role, *My account*, *Sign out*). `AppShell` gets a `userSlot` prop. The root layout passes `<Suspense fallback={<UserMenuSkeleton/>}><UserMenu/></Suspense>`, where `UserMenu` is a Server Component that calls `getCurrentUser()`. | Reading the session outside `<Suspense>` is a build error under Cache Components. This keeps every public page's static shell prerendered, with only the user slot streaming in. |
| Protected routes | A proof page, `/account` (name, email, roles), calls `requireUser()`. `proxy.ts` also redirects guests from protected path prefixes to `/login?next=…`. This is an optimistic, cookie-presence-only check for UX; the DAL check is the real one. | Shows the mechanism that later member-only features will use. Proxy checks alone are not security (bundled docs). |
| Roles | `ROLES = ['fan', 'player', 'coach', 'staff', 'admin'] as const` in one place (`backend/src/types.ts`), so a new role is one line. A user has **one or more roles** (`roles: Role[]`), e.g. a player who is also staff. `requireRole(...roles)` passes if the user has **any** of them. The roles come from `/me`; the API is the source of truth. Menu items get `roles?: Role[]` and are hidden for others, but pages still enforce roles themselves. | Agreed: several roles per person, an admin role, and room for more roles. Hiding a menu item is not authorization. |
| Dependencies | `iron-session`, `server-only` (apps/web), plus `arctic` in Phase 3. Form validation is written by hand (two fields), so no `zod` for now. | Small footprint. |

## Folder structure (new/changed)

```
backend/
├─ data/users.json                    # demo users (one per role + admin), scrypt password hashes
└─ src/
   ├─ auth/
   │  ├─ index.ts                     # picks mock or api from AUTH_BACKEND at startup (required, no default)
   │  ├─ mock.ts                      # mock MapIdentityApi: login, refresh, getMe, lockout
   │  └─ api.ts                       # (later) fetch to the ASP.NET API, same signatures
   ├─ types.ts                        # AccessTokenResponse, LoginRequest, AuthUser, Role, AuthErrorDetail
   └─ index.ts                        # re-export auth functions
apps/web/
├─ .env.example                       # AUTH_BACKEND, SESSION_SECRET, MOCK_AUTH_SECRET (committed template)
└─ src/
   ├─ proxy.ts                        # token refresh + optimistic redirects
   ├─ lib/
   │  ├─ session.ts                   # seal/unseal, cookie name and options (server-only)
   │  ├─ auth.ts                      # DAL: getSession, getCurrentUser, requireUser, requireRole
   │  └─ api.ts                       # apiFetch with bearer token (server-only)
   ├─ app/
   │  ├─ login/page.tsx               # login page (static shell + form)
   │  ├─ login/actions.ts             # 'use server': login, logout
   │  └─ account/page.tsx             # protected proof page
   └─ components/
      ├─ LoginForm/                   # client, useActionState
      ├─ UserMenu/                    # client part of the user slot
      └─ UserMenuSkeleton/
```

## Steps

1. **Contracts:** add the auth types, `backend/src/auth/` (`index.ts` selector + `mock.ts`
   with lockout), and `users.json` with demo accounts (scrypt hashes). Add the startup
   checks for `AUTH_BACKEND` and `MOCK_AUTH_SECRET`.
2. **Session:** `lib/session.ts` + `SESSION_SECRET` handling, plus `.env.example` and README
   notes.
3. **DAL:** `lib/auth.ts` (`getCurrentUser` with `'use cache: private'`, `requireUser`,
   `requireRole`).
4. **Login and logout:** Server Actions, the `/login` page and `LoginForm`.
5. **User slot:** `AppShell` `userSlot` prop, `UserMenu` and the skeleton in the root layout
   behind `<Suspense>`.
6. **Proxy:** `proxy.ts` with refresh and optimistic redirects. `/account` page.
7. **Verify** (below), then update `CLAUDE.md` (auth conventions) and write the
   implementation notes here.

## Verification

- `pnpm lint`, `pnpm typecheck` and `pnpm build` pass. The build output shows `/news` and
  `/news/[id]` still prerendered, with only the user slot as a dynamic hole.
- A browser script (headless Chrome, like the earlier ones) checks:
  - A guest sees "Sign in", and the news pages work signed out.
  - A wrong password shows a generic error, and an unknown email shows the **same** error.
  - A correct login redirects to `next`. The user menu shows the name and role.
    `/account` works.
  - A guest opening `/account` is redirected to `/login?next=/account`, and back after
    login. `next=https://evil.example` is ignored.
  - The cookie is `httpOnly` and `SameSite=Lax` (and `__Host-` and `Secure` on
    `next start`).
  - **No token in the browser:** the access and refresh token strings don't appear in the
    HTML, the RSC payload or `document.cookie`.
  - **Refresh:** with a 10-second mock access-token TTL, a page load after expiry still
    shows the user, and the cookie was rewritten. A revoked or expired refresh token ends
    the session cleanly as a guest.
  - **Concurrent refresh:** 5 parallel requests with an expired access token all render
    signed in, and none ends as a guest.
  - **Transient API failure:** with the mock's refresh endpoint made to time out, a user
    whose access token is still valid stays signed in. A user whose token has expired sees
    the `unavailable` state, not the sign-in page. The cookie is unchanged in both cases.
    A definitively rejected refresh token signs the user out.
  - **Lockout:** 5 wrong passwords → `LockedOut` message. The right password is refused
    until the lockout ends, then accepted.
  - **Startup guards:** the app refuses to start without `AUTH_BACKEND`, `SESSION_SECRET`
    or (mock) `MOCK_AUTH_SECRET`. `users.json` contains no plaintext password.
  - Sign out clears the cookie, and protected pages redirect again.
  - The login form works with JavaScript disabled.
  - Keyboard: the form labels, the error announced via `aria-live`, and the user menu are
    all keyboard-operable.
- The earlier layout, gallery and grid scripts still pass.

## Phase 2: registration and invitation codes

Designed now, built after Phase 1. Agreed: **fans register themselves**. Players, coaches,
staff (and future roles) get their roles **through an invitation code**. There is an
**admin** role.

| Topic | Decision | Reason |
|---|---|---|
| Who gets what | **Every** account has the `fan` role as its baseline. Self-registration gives `fan` only. An invitation code adds its roles (one or more, e.g. `player` + `staff`) on top. Roles are never removed by redeeming a code. | A player is also a supporter of the club. A single baseline keeps "signed-in member" checks simple. |
| Redeeming a code | In two places, both calling the same API endpoint:<ul><li>an optional **"Invitation code"** field on `/register`</li><li>**"Redeem invitation code"** on `/account`, for people who already have a fan account</li></ul> | A fan who later joins the squad keeps their account and history. |
| Code format | 12 characters from an unambiguous alphabet (Crockford base32: no I, L, O, U), shown as `XXXX-XXXX-XXXX`. That's about 60 bits of randomness. Input is case-insensitive, and dashes and spaces are ignored. | Easy to read aloud or type from paper, and infeasible to guess (combined with rate limiting). |
| Code rules (API side) | Each code has:<ul><li>`roles[]`</li><li>`expiresAt` (default 14 days)</li><li>`maxUses` (default 1)</li><li>optional `email`, which locks the code to one address</li><li>`createdBy`</li><li>`revokedAt`</li><li>a redemption log of who redeemed it and when</li></ul>The API stores only a **hash** of the code. Redeeming is rate-limited per user and per IP. All failure reasons (expired, used up, revoked, wrong email) give one generic error: "This code is not valid".<br>**Atomicity invariant**, for both `/account/register` and `/invitations/redeem`: consuming a use, assigning the roles and recording the redemption happen in **one transaction**. A use is consumed with a conditional update (`… SET uses = uses + 1 WHERE id = @id AND uses < maxUses AND revokedAt IS NULL AND expiresAt > now`, which must affect exactly 1 row). Any failure rolls everything back. With an invalid or wrong-email code, **registration fails entirely**: no account is created, and no roles change. | Codes grant privileges, so they are treated like passwords. The conditional update makes two requests racing for the last use safe: exactly one wins (review Phase 2, point 1). |
| Who creates codes | **Admin, staff and coaches.** Each can grant only some roles (**grant matrix**, enforced by the API, mirrored in the UI):<br>**admin** → any role, including `admin`<br>**staff** → `player`, `coach`, `staff`<br>**coach** → `player`<br>Admins see and revoke **all** codes; staff and coaches see and revoke **their own**. Someone with several roles gets the union of what each role may grant. | Agreed that staff and coaches can invite; the matrix was **confirmed 2026-12-07**. It stops privilege escalation (a coach can't create an admin), and least privilege keeps a leaked coach account low-impact. |
| Managing codes | `/invitations` (requires `admin`, `staff` or `coach`) lists codes with their status, and supports **create** and **revoke**. Create takes: roles (limited by the grant matrix), expiry, max uses, and an optional email. With an email, the code is locked to that address **and sent by the API** in an invitation email. A new code is shown **once**, with a copy button; afterwards only its last 4 characters are shown. | The API sends email, so an emailed invitation is the easiest path for the invitee. Showing a code once matches how it is stored (hashed). |
| Registration form | `/register`:<ul><li>Fields: display name, email, password + confirmation, optional invitation code (prefilled from `?code=` when arriving from an invitation email).</li><li>Password rules mirror Identity's defaults (at least 6 characters, a digit, upper and lower case, a non-alphanumeric character). They are shown upfront, and the server's errors are mapped to fields.</li><li>After success: **"Check your email to confirm your account"** (with a resend link). Users don't sign in until they confirm.</li></ul> | The API sends email, so confirmation is required (agreed). |
| Email flows | All use Identity's existing endpoints:<ul><li>Confirmation **required** before first login (`RequireConfirmedEmail`). Signing in unconfirmed returns `NotAllowed` → "Please confirm your email first" + **Resend confirmation email**.</li><li>The confirmation link opens `/confirm-email?userId=…&code=…`, which calls `/confirmEmail` and then shows "Email confirmed, you can sign in".</li><li>`/forgot-password` (always answers "If the account exists, we sent an email", so it doesn't reveal accounts) and `/reset-password`.</li></ul>The API's email links point at the **web app's** URLs (a configured `WebBaseUrl`). | Built into Identity; the web app only needs forms. Uniform answers prevent account enumeration. |
| API endpoints (custom, for the API team) | <ul><li>`POST /account/register { email, password, displayName, invitationCode? }`: creates the user with `fan` + the code's roles, atomically, and sends the confirmation email.</li><li>`POST /invitations/redeem { code }` (authenticated)</li><li>`GET /invitations`, `POST /invitations { roles, expiresAt, maxUses, email? }`, `POST /invitations/{id}/revoke`. All three enforce the grant matrix and ownership; `POST` sends the invitation email when `email` is set.</li><li>`GET /me` includes the new roles right after redeeming.</li><li>The **first admin is created by the API's database seed** (agreed), so the web app needs no bootstrap path.</li></ul> | Identity's `/register` takes only email and password. Making registration and the code one transaction means a valid code can't be "lost" if a second call fails. |
| Mock | `backend/src/auth/mock.ts` gains `register`, `confirmEmail`, `resendConfirmation`, `forgotPassword`, `resetPassword`, `redeemInvitation` and `listInvitations` / `createInvitation` / `revokeInvitation`.<ul><li>**State is in memory**, seeded from `backend/data/users.json` and `backend/data/invitations.json` (demo codes per role, one expired and one used up).</li><li>**Atomicity:** each mock mutation runs its checks and writes **synchronously, with no `await` in between**. JavaScript is single-threaded, so it's a critical section, and the same invariant holds.</li><li>**Scope:** the mock is **only for a single local process** (`pnpm dev`, `next start`, `docker compose up web`). Its state is **ephemeral**: it is lost on restart and not shared between instances. Phase 2's mutations are therefore **disabled in a serverless "Demo mode" deployment**, where forms show "Not available in demo mode". Login with the seeded demo accounts still works there, because it is stateless.</li><li>**Outbox:** mock emails go to an in-memory outbox, readable at `/dev/outbox`. The page checks **on the server**, on every request, that `AUTH_BACKEND === 'mock'` and `NODE_ENV !== 'production'`, and calls `notFound()` otherwise. It never renders from a cached shell, and no link to it appears in the UI. With `AUTH_BACKEND=api` the outbox doesn't exist. Emails never contain passwords, only one-time links and codes.</li></ul> | Review Phase 2, points 2 and 4: an explicit single-process boundary instead of an implied one, and an outbox protected on the server, not just hidden. |

### BFF entry points (web side)

Every mutation is a **Server Action** (POST, CSRF-safe via the Origin check, re-renders
on success), apart from flows that must be GET redirects. Each one reads the session
through the DAL itself and never trusts the client. The **API stays authoritative** for
every mutation: the web checks are for UX and fail fast, and the API re-checks
everything.

| Flow | Page | Entry point | Session / role check on the web | Notes |
|---|---|---|---|---|
| Register | `/register` | Server Action `register` | must be a guest (a signed-in user is redirected to `/account`) | maps field errors; never signs in before the email is confirmed |
| Resend confirmation | `/login`, `/register` | Server Action `resendConfirmation` | none | same answer for every email |
| Confirm email | `/confirm-email?userId&code` | Server Action `confirmEmail`, triggered by a **"Confirm my email" button** | none | not done on GET, so link scanners and prefetching can't trigger it |
| Forgot password | `/forgot-password` | Server Action `forgotPassword` | none | same answer for every email |
| Reset password | `/reset-password?email&code` | Server Action `resetPassword` | none | the code is validated by the API |
| Redeem invitation | `/account` | Server Action `redeemInvitation` | `requireUser()` | ``updateTag(`user:${id}`)`` on success |
| List invitations | `/invitations` | Server Component (DAL read) | `requireRole('admin','staff','coach')` | the API filters by ownership |
| Create / revoke invitation | `/invitations` | Server Actions `createInvitation`, `revokeInvitation` | `requireRole('admin','staff','coach')`; the UI offers only roles the user may grant | the API enforces the grant matrix and ownership (403 otherwise) |
| Dev outbox | `/dev/outbox` | Server Component | server-side guard (see Mock) | 404 outside local mock |
| Google (Phase 3) | — | Route Handlers `/auth/google`, `/auth/google/callback` | none | GET redirects are required by OAuth |

**Phase 2 verification:**
- **Self-registration:** the account ends up with exactly `[fan]`.
- **Register with a `player` code:** the account ends up with `[fan, player]`.
- **Redeem on `/account`:** the new role shows up in the user menu and on role-gated pages
  **right away** (no sign-in, no reload), because the action calls `updateTag`.
- **Concurrent last use:** two simultaneous redemptions of a code with one use left →
  exactly one succeeds, and the other gets the generic error.
- Registering with an invalid or wrong-email code creates **no** account, and redeeming one
  changes **no** roles.
- `/dev/outbox` returns 404 under `next start` (production) and with `AUTH_BACKEND=api`.
- Expired, used-up, revoked and wrong-email codes all show the same generic error.
- Codes are case- and dash-insensitive.
- Non-admins get 403 or a redirect from `/admin/invitations`.
- A new code is shown once, then only masked.

Phase 2 verification, continued:
- Grant matrix: a coach can create only `player` codes, staff can't create `admin` codes,
  a coach sees only their own codes, and an admin sees all codes. A forged request for a
  forbidden role gets 403 from the (mock) API, not just a hidden checkbox.
- An unconfirmed user can't sign in, and gets the "confirm first" message with a resend
  link.
- The outbox confirmation link confirms the account, and the user can then sign in.
- Forgot password gives the same answer for unknown and known emails, and the reset link
  works.
- An invitation email links to `/register?code=…` with the code prefilled.

## Phase 3: Google sign-in (OAuth 2.0 / OpenID Connect)

Requested: sign in with a Google (Gmail) account, using the same users, roles and
invitation codes as password accounts.

### Options

| | Option | Verdict |
|---|---|---|
| **A** | **ID-token exchange.** Next.js runs Google's Authorization Code flow with PKCE on the server and receives Google's **ID token**. It posts the ID token to the API at `POST /auth/external/google`. The API validates it and returns **our own** bearer tokens, the same `AccessTokenResponse` as `/login`. | **Recommended** |
| B | The API runs the whole flow: ASP.NET `AddGoogle()` challenge → API callback → a custom one-time code redirect back to Next.js → the code is exchanged for tokens. | Works, but it needs cookie-based external sign-in plus a custom one-time-code mechanism on the API. `MapIdentityApi` has no external-login support, so all of that would be custom. It's also awkward for a native mobile app. |
| C | An auth library in Next.js (Auth.js Google provider) owns the session. | Two sources of truth (an Auth.js session and the API's users/roles), which conflicts with the chosen BFF architecture. |

Why A: the API stays a **token API** with one small external-login endpoint. The
**mobile app reuses it unchanged**: the native Google SDK returns an ID token, and the app
posts it to the same endpoint. Google's tokens never reach the browser's JavaScript, and
after the exchange the session is a normal SportGment session (refresh, roles and logout
work as in Phase 1).

### Flow (web)

```
1. User clicks "Continue with Google" on /login or /register
2. GET /auth/google (Route Handler)
   - creates state, PKCE code_verifier and nonce; stores them plus the validated `next`
     in a sealed, httpOnly, 10-minute cookie `sg_oauth`
   - redirects to Google: scope "openid email profile", code_challenge (S256), nonce,
     prompt=select_account
3. Google consent → GET /auth/google/callback?code&state (Route Handler)
   - checks state against the cookie (CSRF), then deletes the cookie
   - exchanges the code at Google's token endpoint (client secret + code_verifier) → id_token
   - POST {API}/auth/external/google { idToken, nonce }  → AccessTokenResponse
   - sets the session cookie (as with password login) → redirects to `next`
   - error=access_denied (user cancelled) or any failure → /login with a friendly message
```

### Decisions

| Topic | Decision | Reason |
|---|---|---|
| Library (web) | `arctic` (a small OAuth 2.0 client with a Google provider and PKCE helpers) for the authorize URL and the code exchange. | Security-sensitive protocol code; a focused, maintained library beats hand-rolled code, and it's much smaller than Auth.js. |
| API validation | `POST /auth/external/google` validates the ID token with `Google.Apis.Auth` (`GoogleJsonWebSignature.ValidateAsync`). It checks the signature, the `iss`, the `aud` against **all allowed client IDs** (web, Android, iOS), the expiry, `email_verified == true`, and the `nonce`. | The API is the trust boundary: it trusts nothing the web server claims, only Google's signed token. |
| Account matching | <ol><li>A user already linked to this Google `sub` → sign in.</li><li>Otherwise, a user with the same email **and a confirmed email** → link the Google login, then sign in.</li><li>A user with the same email that is **unconfirmed** → the Google proof confirms the email, the existing **password is removed** and that user is notified by email, then link.</li><li>No user → create one with role `fan`, `displayName` from Google's `name` and the email marked confirmed.</li></ol>Invitation codes are redeemed afterwards on `/account`, as for any fan. | Step 3 blocks **pre-account takeover**: someone who registered the victim's email with their own password, without being able to confirm it, loses that password. Google accounts have verified emails, so a separate confirmation step is unnecessary. |
| Google-only accounts | They have no password, and "Forgot password" can be used to set one later. | One user store, with either sign-in method. |
| Button | A "Continue with Google" button on `/login` and `/register` that follows Google's sign-in branding guidelines (official "G" mark and colours, light and dark variants). | Required by Google for the consent screen review. It's also what users recognise. |
| Config | Web: `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` (env only). Authorized redirect URIs in Google Cloud: `http://localhost:3000/auth/google/callback` and the production URL. API: the allowed client IDs list. | Secrets stay out of the repo. Redirect URIs must match exactly. |
| Mock | Without `GOOGLE_CLIENT_ID`, `/auth/google` redirects to a dev-only **mock consent page** (`/dev/google`) listing demo Google identities, including one that matches an existing user and one with an unconfirmed email. The mock backend's `exchangeGoogleIdToken` implements the matching rules above. | The whole flow (state, callback, linking rules, session) is testable without a Google Cloud project. Real Google is one env change. |

**Phase 3 verification:**
- A new Google user becomes a `fan` and is signed in.
- An existing confirmed email is linked, and the user keeps their roles.
- An unconfirmed same-email account loses its password and is linked.
- A tampered or missing `state` is rejected. A reused callback `code` fails.
- Cancelling at Google returns to `/login` with a message.
- No Google token appears in the browser (HTML, RSC payload, cookies readable by JS).
- `next` is honoured and validated as in Phase 1.
- One manual run against real Google once the Google Cloud OAuth client exists.

## Out of scope (later phases)

- **Phase 4:**
  - two-factor authentication (`RequiresTwoFactor`)
  - more external providers (Microsoft, Apple)
  - an "active sessions" view
  - admin user management (changing or removing roles of existing users)
- Role-specific features themselves (absences, injuries, …).
- The real ASP.NET Core API, its hosting, and adding it to Docker compose.

## Risks

- **Refresh in proxy:** a request that needs a refresh can wait up to 1.5 s. This happens
  about once per hour per user, and never on the common path.
- **Refresh concurrency depends on the API contract** (refresh tokens not single-use, or a
  reuse grace period). If the real API can't meet it, switch to the server-side session
  store fallback before going live. Verify this as soon as the API exists.
- **Cookie size:** the real Identity tokens are longer than mock ones. Check the sealed
  size once the API exists (limit 4 KB).
- **The `/me` endpoint is a dependency on the API team.** Record it as an API requirement.

## Resolved questions (2026-12-07)

1. **Registration:** fans register themselves. Players, coaches, staff and future roles
   get their roles by **invitation code**. See Phase 2.
2. **Roles:** `fan`, `player`, `coach`, `staff` and **`admin`**, and more can be added. One
   person can have **several roles**.
3. **"Remember me":** **unchecked** by default.
4. **Sign-in entry point:** the **top bar** only.

Second round:

5. **Invitation codes** can be created by **admin, staff and coaches** (with the grant
   matrix in Phase 2).
6. **Email:** the API sends email, so confirmation is **required** before the first login,
   and invitations can be emailed.
7. **The first admin** is created by the **API's database seed**.
8. **Google sign-in** (OAuth 2.0) is added as Phase 3.

9. **Architecture:** the Next.js BFF; the alternatives were removed from this plan.
10. **Grant matrix** confirmed: admin → any role; staff → player / coach / staff;
    coach → player.

## Deferred to Phase 3

These don't block Phases 1–2. Decide them before Phase 3 starts.

1. **Google Cloud project:** who creates the OAuth client (an account that owns the
   production domain), and what is the production URL for the redirect URI? The mock
   covers development until then.
2. **Phase order:** this plan builds login → registration/email/invitations → Google.
   Google sign-in could come earlier, but its "new user becomes a fan" rule overlaps with
   registration, so Phase 2 first is simpler.

## Changes after review

From [202612071734-authentication-review.md](review/202612071734-authentication-review.md)
(Phases 1–2):

Phase 1:

1. **Refresh in proxy:** kept, but now an explicit, documented exception. A local expiry
   check means no network call on the common path. There is a 1.5 s timeout. A
   **transient failure never clears the session**: the request continues with a valid
   token or gets the new `unavailable` state.
2. **Concurrent refresh:** solved by an **API contract** (refresh tokens not single-use, or
   a ≥ 30 s reuse grace period) instead of request-local dedupe. A server-side session
   store is documented as the fallback. The old "fall back to guest" was removed.
3. **Mock credentials:** scrypt-hashed demo passwords, a separate required
   `MOCK_AUTH_SECRET`, and a required `AUTH_BACKEND=mock|api` with no default or fallback,
   so the mock can never stand in for the real API.
4. **Mock lockout:** server-side, per account, mirroring Identity's defaults (5 failures →
   5 minutes), with tests.

Phase 2:

5. **Atomic redemption:** the invariant is written out (one transaction, a conditional use
   increment), and a failed code leaves no account or role changes. Added a concurrent
   last-use test.
6. **Mock state:** limited to a single local process, with ephemeral state. Phase 2
   mutations are disabled in a serverless demo deployment.
7. **BFF surface:** a table of every web entry point, saying whether it is a Server Action
   or a Route Handler and where it checks the session and role. Email confirmation moved
   from GET to a button-triggered Server Action.
8. **Outbox:** a server-side guard on every request (mock backend and not production),
   with tests.
9. **Fresh roles:** `getCurrentUser()` is tagged `user:${id}`, and role-changing actions
   call `updateTag`, so new roles appear immediately.

## Implementation notes

### Phase 1 (2026-12-07)

Implemented as planned. Differences and details worth knowing:

- **Folder structure:** as planned, plus:
  - `backend/src/auth/backend.ts`: the `AuthBackend` interface that `mock.ts` and `api.ts` implement
  - `backend/src/auth/errors.ts`: `AuthUnavailableError`, for transient failures
  - `apps/web/src/lib/redirect.ts`: `safeNextPath`, `loginPath`
  - `apps/web/src/lib/roles.ts`: role labels
  - `apps/web/src/instrumentation.ts`: the startup checks
  - `app/error.tsx` and `app/forbidden.tsx`
  - components `UserMenuView` (client), `LoginView`, `AccountView`, `AccountSkeleton` and `StatusView`

  `lib/api.ts` (`apiFetch`) was **not** needed yet: the auth calls go through
  `@sportgment/backend`. It comes with the first feature that calls a protected data
  endpoint.
- **`api.ts` is written** (`fetch` to `AUTH_API_URL`, 5 s timeout, 5xx/network →
  `AuthUnavailableError`, `/me` 401 → `null`), but it has never run against a real API.
  Re-check it once the API exists.
- **Startup checks:** `instrumentation.ts` `register()` calls `assertAuthConfig()` and
  checks `SESSION_SECRET`. `next build` doesn't run `register`, and config is read on
  first use, so builds (CI, Docker) need no secrets. A server with a missing or invalid
  value logs the reason and answers every request with 500.
- **`next` without JavaScript:**
  - The login page is fully prerendered. The hidden `next` field reads the URL with
    `useSearchParams` inside `<Suspense>`, so without JavaScript it isn't in the form.
  - In that case the action takes `next` from the `Referer` (the login page's own URL),
    validated by `safeNextPath` like the field.
- **Mock details:**
  - The password is checked **before** the confirmed-email check, so `NotAllowed` doesn't
    reveal an unconfirmed account to someone without its password. This is stricter
    than Identity's `PreSignInCheck` order.
  - Unknown emails run a dummy scrypt, so they take as long as known ones.
  - The 5th failure itself answers `LockedOut`, as Identity does.
- **Unavailable state:**
  - `getCurrentUser` returns `unavailable` in two cases: the access token has expired
    (the proxy kept the cookie after a transient refresh failure), or `/me` threw
    `AuthUnavailableError`.
  - That result uses `cacheLife('seconds')`, so the browser doesn't hold it for the
    default 5 minutes.
  - The top bar shows "Can't reach the server" with **Retry** (`router.refresh()`).
    `/account` shows `app/error.tsx` with **Try again**.
- **403:** `forbidden()` inside `<Suspense>` renders `app/forbidden.tsx`, but with HTTP 200.
  This is the same trade-off as the news soft 404.
- **Cookie deletion:** the cookie is overwritten with `Max-Age=0` plus the `__Host-`
  attributes (`clearedSessionCookieOptions`). A bare `cookies().delete()` doesn't clear a
  `__Host-` cookie.
- **Tamagui:**
  - `Button type="submit"` works.
  - The reset applies `all: unset` to native inputs, so the "Remember me" checkbox needs
    `appearance: auto`. It is native, so it works without JavaScript. Tamagui's
    `Checkbox` is a button.
- **User menu:** a disclosure (button + panel), not an ARIA `menu`. It closes on Escape
  (focus returns to the button), on an outside click, on focus leaving it, and on
  navigation.
- **Build:** every page is now ◐ (partial prerender). It is a static shell plus the user
  slot as the only dynamic hole; `/news/[id]` keeps its prerendered params.
- **Docker:** both compose services read `apps/web/.env.local` through `env_file`
  (optional). `.dockerignore` keeps `.env*` out of images.

**Verification (all passed):**
- `pnpm lint`, `pnpm typecheck`, `pnpm build`.
- Headless Chrome on `next start` with three server configurations: defaults, a 10 s
  access / 40 s refresh TTL, and a refresh slowed to 3 s. 59 checks cover every item in
  the Phase 1 Verification list:
  - guest, login errors, unconfirmed, `next`, three open-redirect variants
  - cookie flags, remember-me lifetime, no token in the HTML or RSC payload or
    `document.cookie`
  - keyboard menu, sign-out
  - lockout and unlock
  - login without JavaScript
  - rewrite near expiry, page after expiry, 5 concurrent refreshes (all 200 and every new
    cookie valid), expired refresh token → guest
  - timeout with a valid token (stays signed in, cookie unchanged), timeout with an
    expired token (the `unavailable` UI and an error page, not the login page)
- Startup guards: `AUTH_BACKEND=bogus` and an empty `SESSION_SECRET` both refuse to serve.
- `requireRole` (a temporary page, since removed): a fan gets 403, and player + staff
  passes with `staff`.
- The earlier layout, gallery and grid suites pass. The dev log shows no warnings.

Still open:
- Confirm the refresh-concurrency contract and the cookie size against the real API.
- Phases 2 and 3.
