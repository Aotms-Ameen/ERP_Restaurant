---
kind: configuration_system
name: Environment-Based Configuration Across Three Vite/Express Projects
category: configuration_system
scope:
    - '**'
source_files:
    - biryanibox-backend/server.js
    - biryanibox-backend/config/prisma.js
    - biryanibox-backend/config/supabase.js
    - biryanibox-backend/prisma/schema.prisma
    - biryanibox-backend/.env
    - biryanibox-frontend/src/services/api.js
    - biryanibox-frontend/.env
    - biryanibox-frontend/vite.config.js
    - AOTMS/src/config/siteConfig.js
    - AOTMS/vite.config.js
    - AOTMS/.env.example
---

## What system/approach is used

The monorepo has no shared configuration framework. Each of the three sibling projects loads its own runtime configuration exclusively from `.env` files via `dotenv` (backend) and Vite's `import.meta.env` (frontends). There is no YAML/TOML/JSON config loader, no feature-flag service, and no centralized secrets store — secrets live in per-project `.env` files that are committed to the repo (see `biryanibox-backend/.env`).

- **Backend (`biryanibox-backend`)**: `server.js` calls `dotenv.config()` at process start; every route/middleware reads values directly from `process.env`. Prisma reads `DATABASE_URL` / `DIRECT_URL` from env via `env()` in `prisma/schema.prisma`.
- **Frontend (`biryanibox-frontend`)**: Build-time variables prefixed with `VITE_` are injected into `import.meta.env`; `src/services/api.js` reads `VITE_API_URL` to build the API base URL.
- **Marketing site (`AOTMS`)**: Uses `import.meta.env.VITE_PUBLIC_SITE_URL` and `VITE_BASE_PATH`, both declared in `AOTMS/.env.example`.

## Key files and packages

- `biryanibox-backend/server.js` — calls `dotenv.config()`, builds CORS origin list from `CLIENT_URL`, reads `PORT`, `RESEND_API_KEY`, `RESEND_FROM`, `NODE_ENV`.
- `biryanibox-backend/config/prisma.js` — single-process Prisma client instance cached on `globalThis`, log level toggled by `NODE_ENV`.
- `biryanibox-backend/config/supabase.js` — empty placeholder file (no active code).
- `biryanibox-backend/prisma/schema.prisma` — datasource block reads `DATABASE_URL` and `DIRECT_URL` via `env()`.
- `biryanibox-backend/.env` — contains all backend secrets (JWT secret, SMTP credentials, Supabase keys, DB connection strings).
- `biryanibox-frontend/src/services/api.js` — reads `import.meta.env.VITE_API_URL` as the API base URL.
- `biryanibox-frontend/.env` — declares `VITE_API_URL=http://localhost:5000/api`.
- `biryanibox-frontend/vite.config.js` — build chunking config only; no env loading.
- `AOTMS/src/config/siteConfig.js` — validates and resolves the public HTTPS site URL from `import.meta.env.VITE_PUBLIC_SITE_URL` or a hard-coded fallback.
- `AOTMS/vite.config.js` — sets `base` from `process.env.VITE_BASE_PATH`.
- `AOTMS/.env.example` — documents the two Vite env vars required for production QR generation.

## Architecture and conventions

**1. Per-project `.env` isolation.** Each project owns its own environment file. The backend's `.env` holds secrets; the frontends hold only public build-time URLs. There is no cross-project env sharing.

**2. Backend env is loaded once at boot.** `server.js` is the single entry point that calls `dotenv.config()` before any module runs. All other modules access `process.env` directly rather than importing a config module.

**3. Vite env var prefix convention.** Only variables prefixed with `VITE_` are exposed to the browser. Frontend code reads them through `import.meta.env.VITE_*`; the marketing site uses `VITE_PUBLIC_SITE_URL` and `VITE_BASE_PATH`, the ordering frontend uses `VITE_API_URL`.

**4. Hard-coded fallbacks coexist with env overrides.** `siteConfig.js` defines `PUBLIC_URL_PLACEHOLDER` and `VERIFIED_DEPLOYED_URL` as compile-time defaults, then falls back to `import.meta.env.VITE_PUBLIC_SITE_URL`, then to the current `window.location.origin`, then to the hard-coded value. This means the app works locally without any env file.

**5. Prisma reads env directly.** `schema.prisma` uses `url = env("DATABASE_URL")` and `directUrl = env("DIRECT_URL")`, so the backend does not need to pass the connection string through JS.

**6. Feature toggles are plain env flags.** `ALLOW_PRIVILEGED_SIGNUP === 'true'` gates privileged signup in `routes/auth.js`; `NODE_ENV` controls logging verbosity in `config/prisma.js` and behavior in `routes/auth.js`.

**7. CORS origins are layered.** `server.js` merges a static allowlist with `CLIENT_URL` (comma-separated), strips trailing slashes, and additionally whitelasts any `*.vercel.app` hostname.

**8. Secrets are read inline where used.** Routes import `Resend(process.env.RESEND_API_KEY)` and use `process.env.RESEND_FROM` directly inside route handlers rather than through a central secrets module.

## Conventions and constraints

- **Env files are committed.** `biryanibox-backend/.env` and `biryanibox-frontend/.env` are present in the repository and contain real credentials (JWT secret, SMTP password, Supabase keys, database connection strings). `AOTMS/.gitignore` exists but `AOTMS/.env` is not listed there, so the marketing site's env file may also be tracked.
- **No schema validation of env vars.** Values are consumed raw: `Number(process.env.SMTP_PORT || 587)`, `String(process.env.CLIENT_URL || '').split(',')`, etc. Invalid values produce runtime errors rather than being rejected at load time.
- **Production vs development branching is done via `NODE_ENV`.** `config/prisma.js` switches Prisma log levels based on `NODE_ENV`; `routes/auth.js` branches behavior when `NODE_ENV === 'production'`.
- **Public URLs must be HTTPS.** `isValidPublicHttpsUrl()` in `AOTMS/src/config/siteConfig.js` rejects localhost, loopback, private IPv4 ranges, `.local` hosts, and non-HTTPS schemes — this is enforced at runtime whenever the deployed site URL is resolved.
- **Prisma datasource requires `DATABASE_URL` and `DIRECT_URL`.** Both are mandatory in `schema.prisma` via `env()`; missing either fails schema generation.
- **Vite-only env exposure.** Only `VITE_*` variables reach the browser; anything else is stripped at build time. The marketing site's `VITE_BASE_PATH` is read via `process.env` in `vite.config.js` (build-time), while `VITE_PUBLIC_SITE_URL` is read via `import.meta.env` (runtime).
- **CORS origin list is additive and normalized.** Origins are trimmed, trailing slashes removed, and `*.vercel.app` is auto-whitelisted — new deployments must still add their explicit hostname to the static array if they want deterministic control.