# Review: News Feed and App Layout

- **Reviewed:** 2026-12-07 13:46
- **Plan:** [News Feed and App Layout](../202612071335-news-feed.md)

## Assessment

The plan fits the current app architecture and does not need a major scope change. Clarify these points before implementation:

1. **API caching (Step 3):** `generateStaticParams` is supported for Route Handlers. Specify that the `GET` handler calls a separate async helper containing `'use cache'` and `cacheLife`; Next.js does not allow the directive directly in the Route Handler body. See the [Route Handler caching guide](../../../apps/web/node_modules/next/dist/docs/app/getting-started/route-handlers.md) and [`generateStaticParams` reference](../../../apps/web/node_modules/next/dist/docs/app/api-reference/functions/generate-static-params.md).
2. **Sidebar persistence (Open/closed state):** Applying a saved `localStorage` preference after mount can visibly change the initial CSS default, so it conflicts with the no-flash claim. Either remove persistence or specify a hydration-safe approach. Add a check for first load with the sidebar saved as collapsed.
3. **Drawer focus behavior (Accessibility):** Specify returning focus to the hamburger when the drawer closes and, if it behaves as a modal, keeping keyboard focus inside while open. Include these behaviors in keyboard verification.
