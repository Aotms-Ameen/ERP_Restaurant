---
kind: build_system
name: Node.js Monorepo Build System (Vite + Prisma, no containerization)
category: build_system
scope:
    - '**'
source_files:
    - package.json
    - AOTMS/package.json
    - AOTMS/vite.config.js
    - biryanibox-frontend/package.json
    - biryanibox-frontend/vite.config.js
    - biryanibox-frontend/vercel.json
    - biryanibox-backend/package.json
    - biryanibox-backend/server.js
---

## What system/approach is used

The repository is a **Node.js monorepo** with three sibling projects and **no shared top-level build orchestrator**. Each project manages its own dependencies and build via npm scripts:

- `AOTMS/` — Vite + React marketing site (`vite build`)
- `biryanibox-frontend/` — Vite + React ordering/dashboard SPA (`vite build`, deployed to Vercel)
- `biryanibox-backend/` — Express server with Prisma migrations (`node server.js`, `prisma migrate`)

There is **no Makefile, no Dockerfile, no CI pipeline, and no top-level `package.json` script** that builds all three projects together. The root `package.json` only declares a single shared dependency (`@supabase/server`) and has no `scripts` field.

## Key files and packages

- `package.json` (root) — declares `@supabase/server`; no workspaces, no scripts.
- `AOTMS/package.json` — `dev: vite`, `build: vite build`, plus custom `frames` / `qr` scripts using Node ESM (`scripts/build-frames.mjs`, `scripts/generate-qr.mjs`).
- `AOTMS/vite.config.js` — sets `base` from `VITE_BASE_PATH` env var, port `5173`.
- `biryanibox-frontend/package.json` — `dev: vite`, `build: vite build`, `preview: vite preview`.
- `biryanibox-frontend/vite.config.js` — manual Rollup chunking: `vendor-react`, `vendor-ui`, `vendor`, plus per-page chunks (`dashboard`, `pos`, `home`, `auth`); `chunkSizeWarningLimit: 700`.
- `biryanibox-frontend/vercel.json` — SPA rewrite rule (`/(.*)` → `/index.html`) for client-side routing on Vercel.
- `biryanibox-backend/package.json` — `start: node server.js`, `dev: node --watch server.js`, `seed`, `db:migrate`, `db:deploy`, `db:generate`, `db:studio`, and a `postinstall` hook running `prisma generate || exit 0`.
- `biryanibox-backend/server.js` — boots Express, registers ~24 route modules under `/api/*`, starts two background schedulers (`startReservationJob` every 5 min, `startCateringReminderJob` every hour).

## Architecture and conventions

- **Per-project npm scripts**: each package defines its own `dev` / `build` / `preview` entry points; there is no cross-project orchestration.
- **Vite as the universal frontend builder**: both frontends use `@vitejs/plugin-react` and `vite`. Chunking strategy is explicit in `biryanibox-frontend/vite.config.js` via `rollupOptions.output.manualChunks`, grouping React core into `vendor-react`, UI libs (`framer-motion`, `lucide-react`) into `vendor-ui`, and other `node_modules` into `vendor`.
- **Prisma-driven backend build**: database schema lives in `prisma/schema.prisma` with timestamped migration directories under `prisma/migrations/`. Migrations are run via `npm run db:migrate` / `db:deploy`, and the generated client is produced by `prisma generate` (triggered automatically on `npm install`).
- **Environment configuration**: `.env` files exist per project (`AOTMS/.env.example`, `biryanibox-frontend/.env`, `biryanibox-backend/.env`). Backend reads `CLIENT_URL` (comma-separated origins), `PORT`, `RESEND_API_KEY`, etc.; AOTMS reads `VITE_BASE_PATH`.
- **Deployment surface**: the frontend targets Vercel (via `vercel.json` rewrite rules); the backend is a long-running Node process listening on `PORT` (default `5000`).

## Conventions and constraints

- No top-level `workspaces` or monorepo tooling (pnpm/npm workspaces, Turborepo, Nx) is configured — each subproject is independently bootstrapped with its own `node_modules`.
- Frontend builds are always invoked as `npm run build` inside the respective project directory, producing a Vite output bundle.
- Backend database changes require running `npm run db:migrate` (dev) or `db:deploy` (prod); the generated Prisma client is not committed and is regenerated on install via `postinstall`.
- CORS origins must be explicitly listed in `server.js`'s `ALLOWED_ORIGINS` array (plus any value in `CLIENT_URL`); Vercel deployment URLs matching `*.vercel.app` are accepted by regex.
- There is **no containerization** (no `Dockerfile` found) and **no CI/CD configuration** (no `.github/workflows`, no `.gitlab-ci.yml`, no Jenkins/GitHub Actions files). Artifacts are published directly from the built outputs (Vercel for the frontend, a Node process for the backend).
