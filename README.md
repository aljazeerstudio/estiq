# Estiq

The real estate CRM for developers and brokerages: leads, follow-ups, site visits, a live 3D digital twin of every project's inventory, bookings with payment schedules, collections, WhatsApp (demo), reports, employees, departments and roles, in light and dark themes.

Two products in one app, following the Lasan Grow / Lasan People pattern:

| | Who | Where |
| --- | --- | --- |
| **Estiq Ops** | the Estiq team | `/ops`: create client workspaces and their admin login, choose the plan, run 7-day free trials, activate and renew subscriptions, follow up expired trials, manage the Ops team |
| **Dashboard** | each client company | `/dashboard` and the rest: the CRM itself, one isolated workspace per company |
| **Website** | everyone | `/`: what Estiq is, the 3D demo, plans, and Sign in |

Powered by Lasan Labs.

## Stack

- **Next.js 16** (App Router) for pages, **Hono 5** for the whole API, mounted at `/api/*` (`app/api/[[...route]]/route.js` → `server/app.js`)
- **Postgres** (Railway) with **Drizzle ORM**; embedded **PGlite** locally when `DATABASE_URL` is unset
- **Row-level security** in Postgres keeps every workspace's rows apart (`drizzle/0001_row_level_security.sql`, `lib/db tenantDb`)
- **TanStack Query** on the client, **zod** validation, **jose** JWT cookies, **bcrypt** passwords
- **three.js** for the 3D twins and the website skyline; **recharts** for time series
- **Tailwind CSS 4**; design tokens in `app/globals.css` (ALJAZEER Studio language: graphite and paper, one cyan accent, Archivo wide display type, Geist Mono labels, hairlines, grain)

## Run locally

```bash
npm install
npm run ops:admin -- --email you@estiq.in --name "Your Name" --password "Choose-a-strong-1"
npm run dev
```

- Website: <http://localhost:3000>
- Ops console: <http://localhost:3000/ops/login>. Create a workspace there (tick "sample data" for a demo) and you get the client admin's sign-in details.
- Dashboard: <http://localhost:3000/login> with those details.

`ops:admin` and the dev server share the embedded database in `./.data`, so stop `npm run dev` before running the script.

## Plans and trials

Plans live in `lib/plans.js` (prices, user and project limits, features). Edit that file to change what each plan includes.

| Plan | Price / month | Users | Projects | Extras |
| --- | --- | --- | --- | --- |
| Essential | ₹1,299 | 5 | 2 | Core CRM, 3D inventory, bookings |
| Professional | ₹2,799 | 15 | 10 | + Reports, WhatsApp, custom roles & departments |
| Elite | ₹6,499 | Unlimited | Unlimited | Everything |

- Ops picks the plan when creating a workspace, either as a **7-day free trial** (today counts as day 1) or as paid for N months.
- When a trial ends, the workspace is **held**: users can sign in but see a "subscribe to continue" screen and the API refuses work (HTTP 402). Data is kept.
- In Ops the workspace shows as **Suspended · trial ended** and appears in **Follow-ups** with trials ending within 2 days, overdue payments, cancellations and any scheduled callback. Log each call there; **Activate plan** reopens the workspace at once.
- Plan limits (users, projects) and features (Reports, WhatsApp, custom roles) are enforced by the API and shown in the UI.

## 3D property views

Each project has a **layout** chosen by the workspace in the project form: high-rise towers, mid-rise apartments, villas, gated community, plotted development, or commercial / mixed use (with podium floors and units per row). `components/property-scene.js` builds the twin from the real units: every unit is a block coloured by availability. Drag to orbit, scroll to zoom, hover for details, click to open the unit and book it, slide to isolate a floor. The dashboard shows the same twins in its Portfolio panel.

### Basements and parking

- **Basement levels (cellars)** are set in the project's 3D settings and drawn below a see-through ground. **Ground / podium floors without flats** turns the ground floor into open stilts when it has parking.
- **Parking slots** are added per level from the project page (Parking → Add slots): cellar `B1-01…`, ground `G-01…`, podium decks `P1-01…`, with a type (covered, open, EV-ready, tandem, visitor) and a price. Adding slots to a deeper basement adds that basement to the 3D view.
- Slots are allotted in the **booking form** (ticking a slot adds its price to the agreement value) or later from the booking page, and are released automatically when a booking is cancelled. In 3D, free bays are painted outlines and allotted bays carry a parked car; the floor slider can isolate a cellar.

Example (a 5-floor block with 8 flats per floor, a cellar and ground-floor parking): layout **Mid-rise apartments**, ground floors without flats `1`, basement levels `1`; **Add units in bulk** floors 1 to 5 × 8 per floor; **Add slots** on Basement 1 and on Ground / stilt.

## Deploy: Railway (database) + Vercel (app)

1. In Railway, add a **PostgreSQL** service and copy **`DATABASE_PUBLIC_URL`**.
2. In Vercel, import the repo and set `DATABASE_URL` (that URL) and `SESSION_SECRET` (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
3. Deploy. `vercel-build` runs the migrations before `next build`.
4. Create the first Ops admin against Railway: put `DATABASE_URL` in `.env.local` and run `npm run ops:admin -- …`.
5. Optional: separate domains with `APP_HOST` (e.g. `app.estiq.in`) and `OPS_HOST` (e.g. `ops.estiq.in`). Ops then answers only on its own host. See `.env.example`.

After changing `lib/db/schema.js`: `npm run db:generate` and commit the new file in `drizzle/`. New workspace tables need an RLS policy and grant (see the RLS migration).

## Checks

```bash
npm run lint
npm run test:rls     # proves workspace isolation inside a rolled-back transaction (safe on production)
npm run build
```

## Project layout

```text
app/
  page.js              website (sign-in in the top nav)
  (auth)/              workspace sign-in, first-sign-in password change
  (app)/               the dashboard: leads, customers, follow-ups, site visits, properties,
                       bookings, whatsapp, reports, employees, departments, settings
  ops/                 Estiq Ops: login, password, (console)/ overview, workspaces, follow-ups, team
  api/[[...route]]/    hands every /api request to Hono
server/
  app.js               the Hono app: routing, CSRF guard, errors
  http.js              auth middleware (workspace, ops), permissions, plan gates, validation helpers
  routes/              auth, ops, leads, follow-ups, visits, customers, properties, bookings,
                       whatsapp, people, workspace, insights (dashboard + reports)
lib/
  db/                  Drizzle schema and connection (Postgres or PGlite), tenantDb with RLS
  plans.js             plans, trials, subscription state
  permissions.js       modules, levels and default roles
  layouts.js           3D layout types
  realestate.js        statuses, sources, payment plans, WhatsApp templates
  seed.js              default roles/departments and the sample-data workspace
components/            UI kit, charts, 3D scenes, forms, shell pieces
proxy.js               sign-in redirects and the app / ops domain split
scripts/               ops-admin.mjs, test-rls.mjs
drizzle/               SQL migrations
```

## Security notes

- Workspace code reaches data only through `tenantDb(org.id)`: each statement runs as the restricted role `estiq_app` with the workspace pinned, and RLS hides other workspaces' rows. Linked ids (project, unit, user…) are checked inside the workspace before writing, because Postgres checks foreign keys without RLS.
- The owner connection (`getAdminDb`) is limited by ESLint to sign-in, Ops and the database layer.
- 5 wrong passwords lock an account for 15 minutes; password changes sign out other sessions; bcrypt cost 12.
- Ops sessions use their own cookie and last 12 hours. Cross-site writes to the API are refused.
- Strict Content-Security-Policy, HSTS, nosniff and anti-framing headers on every page.
