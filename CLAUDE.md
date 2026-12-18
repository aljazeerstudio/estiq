@AGENTS.md

# Estiq

Real estate CRM. Read README.md first. Key rules for working here:

- Next.js 16 + Hono 5. All data goes through the Hono API in `server/`; pages are client components using `useApi` / `useAction` from `lib/api.js`. Next 16 has breaking changes: check `node_modules/next/dist/docs/` before using an unfamiliar API (`proxy.js` replaces middleware).
- Hono 5 has no `hono/vercel`; the route handler calls `app.fetch(request)`.
- Workspace data only through `c.get("ctx").db` (tenantDb, row-level security). Check linked ids with `assertOwned` before writing. Never import `getAdminDb` outside auth, ops and `lib/db` (ESLint enforces it).
- New workspace tables need an RLS policy and grant in a migration (`npm run db:generate`, then a custom migration like `0001_row_level_security.sql`).
- Plans, limits and features live in `lib/plans.js`; enforce with `feature()` and the limit checks in routes.
- Design: tokens only (`app/globals.css`), square corners, hairlines, mono `label` class, numbered `(01)` section markers, accent used sparingly. Charts: accent for one series; categorical slots c1 to c4 always with a legend that prints numbers.
- React 19 lint rules are on: no setState in effects, no Date.now() during render (use `useInitial`), no ref writes in render. `?new=1` links use `useUrlFlag`.
- Verify with `npm run lint`, `npm run test:rls`, `npm run build`.
