---
kind: dependency_management
name: npm Workspaces-style Monorepo with Per-Project package.json and Lockfiles
category: dependency_management
scope:
    - '**'
source_files:
    - package.json
    - AOTMS/package.json
    - biryanibox-frontend/package.json
    - biryanibox-backend/package.json
    - AOTMS/package-lock.json
    - biryanibox-frontend/package-lock.json
    - biryanibox-backend/package-lock.json
---

## System / Approach

The repository is a JavaScript/Node.js monorepo that uses **npm** as its package manager. Each sub-project declares its own `package.json` and ships a corresponding `package-lock.json`, so dependency resolution is scoped per project rather than centralized in a single workspace manifest.

There is one top-level `package.json` that only depends on `@supabase/server` (`^1.9.2`) — this appears to be a shared runtime dependency for the backend's Supabase client, but it is not wired into any npm workspaces configuration (no `workspaces` field). The three real projects are:

- `AOTMS/` — Vite + React marketing site
- `biryanibox-frontend/` — Vite + React ordering & staff dashboard
- `biryanibox-backend/` — Express + Prisma server

Each of these has its own `package.json`, `package-lock.json`, and `node_modules/` directory (the frontend and backend directories ship committed `node_modules/`; AOTMS does not).

## Key Files

- `package.json` (root) — declares `@supabase/server` as the only root dependency; no `workspaces` field.
- `AOTMS/package.json` — dependencies: `react` `^19.1.0`, `react-dom` `^19.1.0`, `lucide-react` `^0.511.0`, `qrcode` `^1.5.4`; devDependencies: `vite` `^6.3.5`, `@vitejs/plugin-react` `^4.5.0`, `sharp` `^0.34.2`.
- `biryanibox-frontend/package.json` — dependencies: `react` `^18.3.1`, `react-dom` `^18.3.1`, `react-router-dom` `^6.26.0`, `framer-motion` `^11.0.0`, `lucide-react` `^0.441.0`, `qrcode` `^1.5.4`; devDependencies: `vite` `^5.0.0`, `tailwindcss` `^3.4.0`, `postcss`, `autoprefixer`, `@vitejs/plugin-react` `^4.0.0`.
- `biryanibox-backend/package.json` — dependencies: `express` `^4.18.3`, `@prisma/client` `6.19.3` (pinned), `prisma` `6.19.3` (pinned), `@supabase/supabase-js` `^2.120.0`, `bcryptjs`, `cors`, `csv-parser`, `dotenv`, `express-validator`, `jsonwebtoken`, `multer`, `nodemailer`, `resend`; devDependency: `nodemon`. Includes a `postinstall` hook running `prisma generate || exit 0`.
- `AOTMS/package-lock.json`, `biryanibox-frontend/package-lock.json`, `biryanibox-backend/package-lock.json`, `package-lock.json` — lockfiles committed alongside each manifest.

## Architecture and Conventions

- **Per-project manifests**: Every runnable project owns its own `package.json` and `package-lock.json`. There is no shared `package.json` for cross-project dependencies beyond the minimal root entry.
- **Version ranges vs pinning**: Most packages use caret ranges (`^x.y.z`). Notable exceptions are `@prisma/client` and `prisma` in the backend, which are pinned to exact versions (`6.19.3`) — likely because Prisma CLI and client must stay in lockstep.
- **Lockfiles committed**: All four `package-lock.json` files are tracked, ensuring reproducible installs across environments.
- **No vendoring**: Dependencies are installed from the public npm registry via npm; there is no `vendor/` directory or private registry configured in any manifest.
- **Shared runtime dependency at root**: `@supabase/server` is declared at the repo root, separate from the backend's `@supabase/supabase-js` client dependency.
- **Prisma codegen on install**: The backend runs `prisma generate` automatically after `npm install` via the `postinstall` script, tying dependency installation to schema/codegen.
- **Dev-only tooling separated**: Build tools (`vite`, `@vitejs/plugin-react`, `tailwindcss`, `postcss`, `autoprefixer`, `sharp`, `nodemon`) live in `devDependencies` while runtime libraries live in `dependencies`.

## Conventions and Constraints

- Each project maintains its own `package.json` and `package-lock.json` pair under its own directory — observed in `AOTMS/`, `biryanibox-frontend/`, `biryanibox-backend/`, and the repo root.
- `@prisma/client` and `prisma` are pinned to exact version `6.19.3` in `biryanibox-backend/package.json`; other packages use `^` semver ranges.
- The backend enforces Prisma client generation during install via the `postinstall: "prisma generate || exit 0"` script in `biryanibox-backend/package.json`.
- No npm workspaces configuration exists at the root level, so dependency hoisting across projects is not used; each project resolves its own dependency tree independently.