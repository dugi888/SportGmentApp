# Review: Authorization (roles, permissions and policies)

- **Reviewed:** 2026-12-09 16:06
- **Plan:** [Authorization](../202612091525-authorization.md)
- **Scope:** The RBAC matrix, ownership rules, DAL helpers, existing protected data and
  future resources.

## Assessment

The plan gives authorization a clear, auditable structure: an RBAC matrix for CRUD,
ownership rules for personal or team records, and server-side enforcement at each entry
point. It also keeps the proxy as a presence check and avoids using `requireRole` for
new authorization. Before implementation, make the permission API and mutation rules
precise enough to prevent inconsistent Page, Action and Route Handler behavior.

## Findings

1. **Add patches to `authorize()` (DAL helpers):** `requirePermission()` is described
   with `record` and `patch`, but `authorize()` is not. Route Handlers that change roles
   or close injuries must pass the submitted patch to the same permission rules.

2. **Define create and update inputs (Check functions):** `can()` is described with
   `record?` and `patch?`, but the plan does not state whether create authorization uses
   a candidate record, patch, or both. Use one explicit API shape for every action:
   `can(user, 'create', resource, candidate)` and
   `can(user, 'update', resource, record, patch)`, with read/delete receiving `record`.

3. **Enforce field allowlists (Role assignment; Closing an injury):** A role update must
   deny unknown fields and every role/field change outside the rules. A player closing
   their own injury must be limited to `status: 'recovered'`; treatment and recovery
   fields must require uppercase `U` and the medical/admin role matrix grant. Apply the
   same no-extra-fields behavior to each mutation.

4. **Specify list and record filtering (Lists; Existing data):** The plan needs a helper
   contract that covers matrix filtering and rule filtering. For example, players should
   receive only trainings in `participantIds`, analyses for their `teamIds`, and
   comments whose analysis is visible. Avoid trusting a list-wide role check alone.

5. **Distinguish missing records from denied records (DAL helpers):** Add a policy for
   unknown IDs and records hidden by ownership rules. The consistent default should be
   404 for Route Handlers and `notFound()` for pages unless the security boundary
   explicitly requires 403. Do not leak existence through one route and hide it through
   another.

6. **Define authorization response precedence (DAL helpers):** Guest requests to
   protected Route Handlers should return 401 JSON, signed-in users lacking permission
   should return 403 JSON, unavailable identity providers should preserve the
   authentication error behavior, and Server Components should keep using login
   redirection or `forbidden()` as planned.

7. **Add multi-role precedence tests (Several roles; Verification):** The union rule
   and uppercase-over-lowercase behavior need explicit tests beyond the captain
   examples. Add cases for conflicting grants, ownership plus global grants, and guest
   access against every resource.

8. **Prevent cache/user-state drift (Caching; Existing data):** Permission and
   team/role membership checks must remain outside `'use cache'` functions. Public
   loaders may stay shared, but viewer-specific player status, trainings and analyses
   need explicit DTO filtering outside the cache. Role or team changes must also
   invalidate the current-user cache consistently.

## Documentation consistency

The plan and explanation matrix currently agree on the listed resources and the medical
role. Keep one generated or tested source of truth for the matrix and retain the
explanation document as a rendered audit view. The implementation must also update
`ROLES`, `AuthUser.teamIds`, mock users and invitation data together; otherwise the
matrix type and runtime shape will drift.
