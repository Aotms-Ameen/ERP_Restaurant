# Prisma Major-Version Upgrade Plan (6.x → 8.x)

Status: planning document only. No upgrade has been performed.
Prepared: 2026-12-23

## Why

`npm audit` on `biryanibox-backend` reports two high-severity advisories in the
Prisma toolchain:

- `deepmerge-ts < 8.0.0` (GHSA-ggr8-5vv4-36mx) — stack exhaustion on recursive
  object graphs, pulled in via `@prisma/config`.
- `effect <= 3.22.0` (GHSA-7589-6fvf-x4pw) — ReDoS in `Schema.TemplateLiteral`,
  pulled in via `@prisma/config`.

The only automated fix is `prisma@8.0.1`, which is a **breaking major upgrade**.
Because both packages sit under the Prisma CLI / config toolchain (not the
generated runtime client), the practical exposure is limited to build-time and
developer-time tooling. It is still tracked here so the upgrade happens in a
controlled way rather than through `npm audit fix --force`.

## Current State (verified 2026-12-23)

- `biryanibox-backend/package.json` pins `prisma: 6.19.3` and
  `@prisma/client: 6.19.3` (exact versions, listed under `dependencies`).
- Runtime: Node.js v24 (global `fetch`, `AbortSignal.timeout` available).
- Backend is CommonJS (`require`), entry `server.js`.
- Database: hosted Supabase Postgres, shared with production. Migrations are
  applied with `npx prisma migrate deploy` only — never `migrate dev` against
  the shared database.
- Prisma migrations: 37 applied and in sync at time of writing
  (`npx prisma migrate status` → "Database schema is up to date!").
- `postinstall` runs `prisma generate || exit 0`.
- Deploy: Render runs `node server.js`; no migration runs automatically on
  deploy, so schema and client are separate release steps.

## Constraints

- No destructive migrations (no `migrate reset`, no `db push --force-reset`, no
  column drops during the upgrade).
- Do not touch `biryanibox-backend/.env` values (hosted DB credentials).
- The upgrade must be proven on a **separate/disposable database** before it
  touches the shared Supabase database.
- Keep the frontend untouched; the Prisma client is backend-only.

## Phase 0 — Preparation (no code changes)

1. Create a branch: `chore/prisma-major-upgrade`.
2. Take a fresh database backup / confirm Supabase PITR is enabled for the
   window of the release.
3. Create a disposable Postgres database (local Docker or a dedicated Supabase
   project) and point a temporary env file at it. Never point test runs at the
   shared production `DATABASE_URL`.
4. Record the baseline:
   - `npx prisma validate`
   - `npx prisma migrate status`
   - `node --check server.js` and module-load smoke of every `routes/*.js`
   - `node scripts/smoke.js` against a local/dev API if available.
5. Read the official Prisma 7.0 and 8.0 upgrade guides and list every breaking
   change that affects this repo before changing versions. Items to verify
   explicitly:
   - config location/format (`prisma.config.ts` / config loading vs the current
     `schema.prisma` + `package.json` setup),
   - generated client output path / import path (`@prisma/client` vs
     `generator client { output = ... }`),
   - engine/driver-adapter defaults and whether a `PrismaClient` constructor
     option is now required,
   - Node.js runtime requirement,
   - environment variable loading (`.env` auto-loading behavior),
   - removed/deprecated APIs in `prisma/schema.prisma` and `prisma.*` calls.

## Phase 1 — Schema and Client Audit

Inventory everything the backend relies on:

1. Grep for Prisma-specific usage across the backend:
   - `prisma.$queryRaw`, `$queryRawUnsafe`, `$executeRaw`, `$transaction`
   - `Prisma.` namespace imports (enums, `Decimal`, error classes such as
     `PrismaClientKnownRequestError`, `P2002`, `P2025`)
   - `datasource db` / `directUrl` usage (Supabase pooler vs direct URL)
   - `generator client` block
   - `dbgenerated(...)` defaults and `@db.*` native type annotations
2. Confirm the generator output and client import strategy stay compatible with
   the CommonJS backend (or document the required change if Prisma 8 defaults
   to ESM-only output).
3. Confirm `DIRECT_URL` / `DATABASE_URL` behavior in `config/prisma.js`
   (pooler for runtime, direct for migrations).
4. Note any Prisma CLI scripts in `package.json`:
   `db:migrate`, `db:deploy`, `db:generate`, `db:studio`.

## Phase 2 — Upgrade on the Branch (against disposable DB)

1. Install the target versions explicitly (no `--force`):
   `npm install prisma@8 @prisma/client@8`
2. Apply only the breaking-change migrations required by the upgrade guide
   (for example config file, generator output, client import path).
3. Run `npx prisma validate`.
4. Run `npx prisma generate` and confirm it succeeds with a clean client.
5. Apply existing migrations to the disposable database:
   `npx prisma migrate deploy`.
6. Run `npx prisma migrate status` and confirm zero pending migrations and no
   drift report that would require a reset.
7. Do **not** create a new migration unless the upgrade guide requires schema
   changes; if it does, keep it additive and review the SQL by hand.

## Phase 3 — Application Verification (disposable DB)

1. `node --check` across all changed files and a smoke-require of `server.js`.
2. Start the backend locally against the disposable DB and run:
   - `GET /` and `GET /api/health` (must report `database: "up"`)
   - auth login (staff + customer OTP endpoints)
   - menu fetch, cart/order creation, order status update
   - a `$transaction` path (e.g. gift-card redeem / loyalty redeem)
   - a `findUnique`/`update` path that exercises error mapping (`P2025` → 404)
   - WhatsApp automation read endpoints (no outbound sends)
3. Confirm audit result: `npm audit --omit=dev` should no longer report the
   `deepmerge-ts` / `effect` advisories.
4. Confirm `package-lock.json` changes are limited to Prisma packages and their
   transitive dependencies.

## Phase 4 — Staging / Shared-DB Validation

1. Take a final Supabase backup.
2. Deploy the branch to a Render preview/staging service (if available) or run
   locally against a read-only copy; confirm migrations remain untouched and
   `prisma migrate status` still reports 37/37 in sync.
3. Only after Phase 3 and 4 pass, merge and deploy:
   - Render build installs the new client (`postinstall` → `prisma generate`).
   - No migration is required if none was added; otherwise run
     `npx prisma migrate deploy` manually and re-check `/api/health`.

## Rollback Plan

- No database schema changes are expected. If an additive migration is needed,
  it is rolled forward, not down.
- Code rollback: revert the upgrade commit and redeploy the previous commit
  (`prisma@6.19.3` + regenerated client). The generated client is versioned with
  the commit; do not leave a Prisma 8 client in `node_modules` while running
  Prisma 6 code.
- If the disposable DB reveals drift or data issues, stop; production is never
  touched.

## Acceptance Criteria

- `prisma validate` clean.
- `prisma generate` clean on Node 24.
- `prisma migrate deploy` + `migrate status` clean on disposable DB.
- Backend smoke routes pass (`/api/health`, auth, orders, transaction path).
- `npm audit --omit=dev` no longer reports the Prisma advisories.
- No changes to `.env`, no destructive migration, frontend build unaffected.

## Out of Scope / Follow-ups

- `nodemon` (devDependency) pulls in vulnerable `minimatch`; resolve with a
  separate dev-tooling update, not part of the Prisma upgrade.
- Frontend `react-router-dom` 6.x and `vite`/`esbuild` advisories require their
  own major upgrades (React Router 7, Vite 8) and should be planned separately.
