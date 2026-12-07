# How authentication works

This document explains how signing in works in the SportGment web app: what happens when
you sign in, how the app keeps you signed in, and where the code lives. It describes what
is built today, which is login, logout, a members-only page and roles.

- **Design decisions and their reasons:**
  [`docu/plans/202612071713-authentication.md`](../plans/202612071713-authentication.md)
- **Review of that plan:**
  [`docu/plans/review/202612071734-authentication-review.md`](../plans/review/202612071734-authentication-review.md)

## The short version

- **ASP.NET Identity API (planned):** the club's users and passwords will live there.
  Until that API exists, a **mock** in `backend/` behaves exactly like it.
- **Next.js as a middleman:** the web app is a *Backend-for-Frontend* (BFF). It signs in
  to the API on the user's behalf and keeps the API's tokens **on the server**.
- **One cookie in the browser:** it is encrypted and invisible to JavaScript. The browser
  never sees a token.
- **Same API for the mobile app:** the future mobile app will call the API directly, with
  the same tokens.

```
 Browser ── sg_session cookie (httpOnly, encrypted) ──▶ Next.js web app (BFF)
                                                          │  Authorization: Bearer <token>
                                                          ▼
                                               Identity API (mock today)
```

## Words used here

| Word | Meaning |
|---|---|
| **Access token** | A short-lived pass (1 hour). The web app sends it with every API call to prove who the user is. |
| **Refresh token** | A long-lived pass (14 days). Its only use is to get a new access token when the old one runs out. |
| **Session cookie** | The browser cookie that holds both tokens, encrypted. Its name is `__Host-sg_session` (`sg_session` in local development). |
| **Proxy** | `apps/web/src/proxy.ts`. Next.js runs it before every page request (it used to be called "middleware"). |
| **DAL** | Data Access Layer: `apps/web/src/lib/auth.ts`. It is the one place that turns the cookie into "who is this user?" |

## Signing in

1. The user fills in the form on `/login` (email, password and an optional "Remember me").
2. The form posts to a **Server Action**, `login` in `app/login/actions.ts`. It runs on
   the server, so the password never reaches any JavaScript in the page.
3. The action sends the email and password to the identity API (`POST /login`). The API
   answers in one of two ways:
   - **Success:** an access token and a refresh token.
   - **An error code:**
     - `Failed`: wrong email or password. The message is the same for both, so nobody
       can find out which emails have accounts.
     - `LockedOut`: 5 wrong passwords in a row lock the account for 5 minutes.
     - `NotAllowed`: the email address isn't confirmed yet.
4. On success the action asks the API who the user is (`GET /me`: name, email, roles).
5. It **encrypts** the tokens into the session cookie and redirects to the page the user
   wanted (the `?next=` value).
   - The redirect only goes to a page of this site. `?next=https://evil.example` is
     ignored, which prevents *open redirects*.

**"Remember me":**
- Unchecked (the default): the cookie disappears when the browser closes.
- Checked: the cookie lasts 14 days, the lifetime of the refresh token.

The form also works with JavaScript turned off, because it is a normal HTML form that
posts to the server.

## On every request: who is the user?

Pages don't read the cookie themselves. They ask the **DAL**:

| Function | What it does |
|---|---|
| `getCurrentUser()` | Returns one of three states:<br>`signed-in` with `{ id, email, displayName, roles }`<br>`guest`<br>`unavailable`: signed in, but the API can't be reached right now |
| `requireUser(path)` | Returns the user. A **guest** is sent to `/login?next=path`. **Unavailable** shows an error page with "Try again". |
| `requireRole(path, ...roles)` | Like `requireUser`, but the user also needs at least one of the roles. Otherwise the page shows "No access" (403). |

Three rules:

- **The tokens never leave the server.** `getCurrentUser()` returns only name, email and
  roles, never the tokens, so nothing secret ends up in the HTML.
- **Every protected page checks for itself, close to the data.** Hiding a menu item from
  someone is not security; the check in the page is.
- **The user's details are cached briefly in the browser** with Next.js's
  `'use cache: private'`, so moving between pages doesn't ask the API every time.

### Why the user slot loads separately

The top bar's right side shows "Sign in" or the user's menu. It is the **only** part of
a page that depends on the user, so it loads separately, inside a React `<Suspense>`
boundary.

Everything else, like the news feed, is prerendered once and served instantly to
everyone. The user's name streams in a moment later.

## Staying signed in: token refresh

The access token runs out after an hour. Before each request, the proxy (`proxy.ts`)
checks the cookie:

```
access token still valid for more than 5 minutes?
 ├─ yes → do nothing (the usual case: no network call)
 └─ no  → ask the API for new tokens (POST /refresh), waiting at most 1.5 seconds
          ├─ new tokens            → write a new cookie, continue as signed in
          ├─ API says "invalid"    → delete the cookie, the user is a guest
          └─ API slow or down      → keep the cookie unchanged
```

Why it is done in the proxy:

- Next.js doesn't allow pages to change cookies while they render.
- The proxy is the only code that runs before every page *and* can write a cookie.

**A server problem never signs anyone out.** If the API is down, the user stays signed
in.
- The top bar shows "Can't reach the server" with a **Retry** button.
- Members-only pages show an error with **Try again**.
- When the API is back, everything continues normally.

**Several tabs at once:** many requests may refresh the same token at the same moment,
for example a few tabs reloading together. That is safe because of a rule the real API
must follow: a refresh token can be used more than once until it expires. Whichever new
cookie the browser keeps last is valid.

## Signing out

**Sign out** in the user menu runs the `logout` Server Action. It deletes the cookie and
returns to the home page.

## Roles

A user has **one or more** of these roles: `fan`, `player`, `coach`, `staff`, `admin`.
- Every account is at least a `fan`.
- A person can have several roles, for example a player who is also on the staff.

The roles come from the API, which is the source of truth. The list lives in one place,
`ROLES` in `backend/src/types.ts`, so adding a role is a one-line change.

## Members-only pages

- **Proxy redirect:** paths listed in `PROTECTED_PREFIXES` in `proxy.ts` send visitors
  without a cookie to the login page straight away. Today that is only `/account`. This
  is just a fast redirect for convenience.
- **The real check:** the page itself calls `requireUser()` or `requireRole()`.

A new members-only page needs **both**.

## Security at a glance

| Protection | How |
|---|---|
| Scripts in the page can't steal the session | The cookie is `httpOnly`. |
| The cookie can't be read or forged | It is encrypted and signed with `SESSION_SECRET` (library: `iron-session`). |
| The cookie is only sent over HTTPS, to this site only | `Secure`, and the `__Host-` prefix (no subdomains). |
| Other websites can't send forms in the user's name (CSRF) | `SameSite=Lax`, and Next.js checks the `Origin` of Server Actions. |
| No guessing which emails have accounts | One error message for a wrong email or a wrong password. |
| Password guessing | Lockout after 5 failures. |
| No open redirects | `safeNextPath()` in `lib/redirect.ts`. |
| The mock can never replace the real API by accident | `AUTH_BACKEND` must be set explicitly; there is no default or fallback. |

## Demo mode: the mock identity API

The real ASP.NET Identity API isn't built yet. Until then, `AUTH_BACKEND=mock` uses
`backend/src/auth/mock.ts`:

- **Demo accounts** live in `backend/data/users.json`. The README lists them and their
  password. Passwords are stored only as **scrypt hashes**, never in plain text.
- **Tokens and lockout:**
  - The mock's tokens are signed with their own secret, `MOCK_AUTH_SECRET`.
  - The mock answers in exactly the same shapes as the real API, including the error
    codes and the lockout.
- **"Demo mode" badge:** the top bar shows it whenever the mock is in use.

Switching to the real API is a configuration change: `AUTH_BACKEND=api` and
`AUTH_API_URL=…`. No page or component changes.

## Configuration

Copy `apps/web/.env.example` to `apps/web/.env.local`. That file is never committed.

| Variable | Needed | Purpose |
|---|---|---|
| `AUTH_BACKEND` | always | `mock` or `api` |
| `SESSION_SECRET` | always | Encrypts the session cookie (at least 32 characters). |
| `MOCK_AUTH_SECRET` | with `mock` | Signs the mock's tokens (at least 32 characters, different from the session secret). |
| `AUTH_API_URL` | with `api` | Address of the identity API. |

When a value is missing, the server refuses to start serving and logs which variable is
missing (`src/instrumentation.ts`). Building the app (`pnpm build`) needs none of these
values, so CI and Docker builds contain no secrets.

## Where the code is

```
backend/
├─ data/users.json            demo accounts (hashed passwords)
└─ src/auth/
   ├─ index.ts                picks mock or api from AUTH_BACKEND
   ├─ backend.ts              the interface both implement: login, refresh, getMe
   ├─ mock.ts                 the mock identity API
   ├─ api.ts                  client for the real ASP.NET API
   └─ errors.ts               AuthUnavailableError ("server unreachable", not "signed out")
apps/web/src/
├─ proxy.ts                   token refresh + redirect from members-only pages
├─ instrumentation.ts         refuses to start without the auth settings
├─ lib/session.ts             encrypting/decrypting the cookie, cookie options
├─ lib/auth.ts                the DAL: getCurrentUser, requireUser, requireRole
├─ lib/redirect.ts            safe ?next= handling
├─ app/login/                 login page and the login/logout Server Actions
├─ app/account/               members-only page (example of requireUser)
├─ app/error.tsx              "Something went wrong" + Try again
├─ app/forbidden.tsx          "No access" (403)
└─ components/                LoginForm, UserMenu (server) + UserMenuView (client), …
```

## What's next

- **Phase 2:**
  - **Registration:** fans sign up themselves.
  - **Email confirmation and password reset.**
  - **Invitation codes:** players, coaches and staff get their roles with a code, which
    admins, staff and coaches can create.
- **Phase 3:** "Continue with Google".

The plans for both are in the plan document linked at the top.
