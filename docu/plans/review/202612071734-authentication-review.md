# Review: Authentication, Phases 1–2

- **Reviewed:** 2026-12-07 17:34
- **Plan:** [Authentication](../202612071713-authentication.md)
- **Scope:** Phase 1 (login) and Phase 2 (registration and invitation codes); Phase 3 was not reviewed.

## Assessment

The plan has a coherent BFF boundary: the browser does not receive bearer tokens, server-side checks remain authoritative, and invitation roles are enforced by the API rather than only hidden in the UI. Before implementation, clarify the following operational and security details.

## Phase 1: login

1. **Token refresh in `proxy.ts` (Architecture, Token refresh; Risks):** Next.js documents Proxy as unsuitable for slow data fetching and recommends it for optimistic checks. Refreshing against an API on matched requests adds network latency to navigation. Prefer keeping Proxy to cookie-presence redirects and perform refresh in a server-side flow that can set the cookie, or explicitly document why the network call is necessary and its strict timeout/fallback behavior. A transient API timeout should not be treated as an invalid refresh token or clear a still-valid session.
2. **Concurrent refreshes (Token refresh; Risks):** Request-local deduplication does not coordinate parallel requests or separate serverless instances. If refresh tokens are single-use, concurrent requests can rotate the same token and overwrite each other's cookies. Specify a server/API contract that makes rotation concurrency-safe (for example, a short reuse grace period or idempotent refresh), or choose session storage that supports coordination. Do not silently turn a race into a guest session.
3. **Mock credential and signing-key handling (Mock backend; Folder structure):** `users.json` contains demo accounts, but the plan does not say whether passwords are stored as plaintext or hashes, nor how the mock HMAC signing key is supplied. Require hashed demo passwords, a separate non-production signing secret from the environment, and an explicit failure when that secret is absent. Ensure mock credentials and tokens cannot become a production authentication fallback.
4. **Mock lockout behavior (Login page; Mock backend):** The plan relies on API lockout and defines a `LockedOut` UI response, but does not state how mock login attempts produce that response. Define a bounded, server-side mock lockout/rate-limit behavior so the phase can verify it without implying that client-side checks protect credentials.

## Phase 2: registration and invitations

1. **Atomic invitation redemption (Code rules; API endpoints; Phase 2 verification):** The plan correctly calls for registration and invitation redemption in one transaction. Make the invariant explicit for both registration and `/invitations/redeem`: consuming a use, assigning roles, and recording redemption must be atomic, including when two requests race for the final use. Add a concurrent last-use test and require invalid or wrong-email codes to leave no partial account or role changes.
2. **Mock state lifetime (Mock):** Users, invitation usage, and the email outbox are described as in-memory. State will be lost on process restart and is not shared across instances, which can make a multi-request registration or email flow inconsistent. Either constrain this mock explicitly to a single-process local development/test environment and state that its data is ephemeral, or use durable shared storage for flows that must survive restarts or multiple instances.
3. **BFF implementation surface (Architecture; Phase 2 endpoints; Folder structure):** The API contracts and UI flows are described, but the web-side Phase 2 actions/routes and pages are not enumerated. Add the expected BFF entry points for registration, confirmation/resend, password reset, invitation redemption, and invitation management; state which are Server Actions versus Route Handlers and where each re-checks the session and role. Keep API authorization authoritative for every mutation.
4. **Development outbox boundary (Mock):** Specify that the `/dev/outbox` check is enforced by the server-side route in production, not merely by hiding a page or link. The outbox exposes confirmation, reset, and invitation links, so it must not be reachable in production or contain real credentials.
5. **Current-user refresh after role changes (Redeeming a code; Phase 2 verification):** Verification expects a redeemed role to appear without signing in again. Specify how the app refreshes the current-user view/cache after redemption so a previously cached `getCurrentUser()` result does not continue showing stale roles.

## Documentation checked

- Bundled Next.js authentication and Cache Components guides: [`authentication.md`](../../../apps/web/node_modules/next/dist/docs/app/guides/authentication.md) and [`authentication-with-cache-components.md`](../../../apps/web/node_modules/next/dist/docs/app/guides/authentication-with-cache-components.md).
- Bundled Next.js Proxy guide: [`proxy.md`](../../../apps/web/node_modules/next/dist/docs/app/getting-started/proxy.md).
