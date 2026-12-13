# Development Environment Setup

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [AOTMS/package.json](file://AOTMS/package.json)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/utils/seed.js](file://biryanibox-backend/utils/seed.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [AOTMS/vite.config.js](file://AOTMS/vite.config.js)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction
This document explains how to set up the Biryani Box monorepo for local development. It covers Node.js requirements, package manager setup, workspace configuration, installing dependencies across all three applications (backend, frontend, AOTMS), database setup with Supabase and Prisma, seeding demo data, starting local servers, configuring environment variables, and troubleshooting common issues such as port conflicts, dependency resolution, and database connectivity problems.

## Project Structure
The repository is a monorepo containing:
- biryanibox-backend: Express API server with Prisma and Supabase Postgres
- biryanibox-frontend: React application built with Vite
- AOTMS: Additional React application built with Vite

```mermaid
graph TB
subgraph "Monorepo"
Root["Root package.json"]
Backend["biryanibox-backend<br/>Express + Prisma + Supabase"]
Frontend["biryanibox-frontend<br/>React + Vite"]
AOTMS["AOTMS<br/>React + Vite"]
end
Root --> Backend
Root --> Frontend
Root --> AOTMS
Backend --> DB["Supabase PostgreSQL"]
Frontend --> Backend
AOTMS --> Backend
```

**Diagram sources**
- [package.json:1-6](file://package.json#L1-L6)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

**Section sources**
- [package.json:1-6](file://package.json#L1-L6)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

## Core Components
- Backend: Express server with CORS, JWT auth middleware, Prisma client, background jobs for reservations and catering reminders, and route modules under routes/.
- Frontend: React app using Vite, Tailwind, Framer Motion, and React Router.
- AOTMS: React app using Vite, with scripts for building frames and generating QR assets.

Key runtime behaviors:
- The backend reads environment variables for PORT, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLIENT_URL, RESEND_API_KEY, and RESEND_FROM.
- The frontend and AOTMS use Vite dev servers; the AOTMS config sets a fixed dev port.

**Section sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/middleware/auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

## Architecture Overview
High-level flow from browser to database:

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant FE as "Frontend (Vite)"
participant BE as "Backend (Express)"
participant Auth as "Auth Middleware"
participant DB as "Supabase PostgreSQL"
Browser->>FE : Open app
FE->>BE : HTTP requests (/api/*)
BE->>Auth : protect / optionalProtect
Auth->>DB : Resolve user by JWT id
DB-->>Auth : User record
Auth-->>BE : req.user
BE->>DB : Prisma queries
DB-->>BE : Data
BE-->>FE : JSON response
FE-->>Browser : Render UI
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/middleware/auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [biryanibox-backend/prisma/schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Detailed Component Analysis

### Node.js and Package Manager Requirements
- Use a modern LTS version of Node.js compatible with Vite 5/6 and React 18/19.
- npm or pnpm can be used. The project includes lockfiles for npm.

Recommended steps:
- Install Node.js LTS.
- Verify versions: node -v and npm -v.
- If using pnpm, install it globally and run commands with pnpm.

[No sources needed since this section provides general guidance]

### Workspace Configuration
- The root package.json contains a single dependency entry for @supabase/server.
- Each application has its own package.json with independent scripts and dependencies.

Actions:
- Ensure you are at the repository root when running top-level commands.
- For per-app tasks, change into the respective directory (e.g., cd biryanibox-backend).

**Section sources**
- [package.json:1-6](file://package.json#L1-L6)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

### Installing Dependencies Across Applications
Run installs in each application directory:

- Backend
  - npm install
  - Scripts available: start, dev, seed, db:migrate, db:deploy, db:generate, db:studio
- Frontend
  - npm install
  - Scripts available: dev, build, preview
- AOTMS
  - npm install
  - Scripts available: dev, build, preview, frames, qr

Notes:
- The backend postinstall script runs prisma generate automatically.
- The frontend uses Vite plugins and Tailwind; ensure devDependencies are installed.

**Section sources**
- [biryanibox-backend/package.json:6-15](file://biryanibox-backend/package.json#L6-L15)
- [biryanibox-frontend/package.json:6-10](file://biryanibox-frontend/package.json#L6-L10)
- [AOTMS/package.json:6-12](file://AOTMS/package.json#L6-L12)

### Database Setup with Supabase and Prisma
- The backend uses Prisma with a PostgreSQL datasource configured via environment variables.
- Required variables:
  - DATABASE_URL: Supabase connection string
  - DIRECT_URL: Direct connection URL for Prisma tooling
- Prisma schema defines models and maps tables to snake_case names.

Steps:
- Create a Supabase project and obtain the connection strings.
- Add DATABASE_URL and DIRECT_URL to your .env file in biryanibox-backend.
- Generate Prisma client: npm run db:generate
- Apply migrations: npm run db:migrate (development) or npm run db:deploy (production)
- Optionally open Prisma Studio: npm run db:studio

Important:
- The schema references env("DATABASE_URL") and env("DIRECT_URL").
- The Prisma client is cached on globalThis during development to avoid pool leaks.

**Section sources**
- [biryanibox-backend/prisma/schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Seed Data Population
- The seed script writes demo users, menu items, ingredients, kitchen stations, chef profiles, loyalty tiers, and restaurant tables.
- It requires SEED_ALLOW_DESTRUCTIVE=1 to run due to destructive truncation behavior.

Steps:
- Ensure DATABASE_URL points to the correct Supabase database.
- Run: SEED_ALLOW_DESTRUCTIVE=1 npm run seed (Windows PowerShell: $env:SEED_ALLOW_DESTRUCTIVE=1; npm run seed)
- Review console output for summary and login credentials.

Safety:
- The script exits unless SEED_ALLOW_DESTRUCTIVE=1 is set.
- It clears existing rows before inserting demo data.

**Section sources**
- [biryanibox-backend/utils/seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [biryanibox-backend/utils/seed.js:19-35](file://biryanibox-backend/utils/seed.js#L19-L35)
- [biryanibox-backend/utils/seed.js:616-647](file://biryanibox-backend/utils/seed.js#L616-L647)

### Local Server Startup Procedures
- Backend
  - Start production-like server: npm start
  - Start with file watching: npm run dev
  - Default port is read from PORT or falls back to 5000
- Frontend
  - Start dev server: npm run dev (default Vite port)
- AOTMS
  - Start dev server: npm run dev (configured to port 5173)

CORS:
- The backend allows origins from CLIENT_URL (comma-separated) plus a default list including localhost and Vercel domains.

Background jobs:
- Reservation auto-reserve job runs every 5 minutes.
- Catering reminder job runs every hour and once at startup.

**Section sources**
- [biryanibox-backend/server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [biryanibox-backend/server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [biryanibox-backend/server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

### Environment Variable Configuration
Create a .env file in biryanibox-backend with the following keys:

- DATABASE_URL: Supabase Postgres connection string
- DIRECT_URL: Direct Postgres connection URL for Prisma tooling
- PORT: Backend server port (defaults to 5000 if not set)
- JWT_SECRET: Secret used to sign and verify JWTs
- CLIENT_URL: Comma-separated list of allowed frontend origins (no trailing slashes)
- RESEND_API_KEY: Email provider key for catering reminders (optional)
- RESEND_FROM: Sender email address for emails (optional)

Notes:
- The auth middleware verifies tokens using process.env.JWT_SECRET.
- The server reads PORT and logs the active port.
- CORS origin validation uses CLIENT_URL and a default allowlist.

**Section sources**
- [biryanibox-backend/server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [biryanibox-backend/server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [biryanibox-backend/middleware/auth.js:10-14](file://biryanibox-backend/middleware/auth.js#L10-L14)
- [biryanibox-backend/prisma/schema.prisma:25-29](file://biryanibox-backend/prisma/schema.prisma#L25-L29)

### Dependency Graph Between Apps
```mermaid
graph LR
FE["Frontend (Vite)"] --> BE["Backend (Express)"]
AOTMS["AOTMS (Vite)"] --> BE
BE --> PRISMA["Prisma Client"]
PRISMA --> SUPABASE["Supabase PostgreSQL"]
```

**Diagram sources**
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-backend/prisma/schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Dependency Analysis
- Backend depends on Express, Prisma client, Supabase JS SDK, bcryptjs, cors, jsonwebtoken, multer, nodemailer, resend, dotenv, express-validator, csv-parser.
- Frontend depends on React 18, React DOM, React Router, Framer Motion, Lucide icons, qrcode, Vite, Tailwind, PostCSS, Autoprefixer.
- AOTMS depends on React 19, React DOM, Lucide icons, qrcode, Vite, Sharp, and the React plugin.

Development scripts:
- Backend: start, dev, seed, db:migrate, db:deploy, db:generate, db:studio
- Frontend: dev, build, preview
- AOTMS: dev, build, preview, frames, qr

Postinstall hook:
- Backend runs prisma generate after install.

**Section sources**
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

## Performance Considerations
- Use npm ci for reproducible installs in CI environments.
- Keep Prisma log level minimal in production; the client already filters logs based on NODE_ENV.
- Avoid unnecessary re-generations; rely on postinstall to generate the client.
- Configure CORS only for required origins to reduce overhead.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

Common issues and resolutions:

- Port conflicts
  - Symptom: Backend fails to bind or Frontend/AOTMS cannot start.
  - Resolution: Set PORT in .env for the backend, or adjust vite.config.js ports for frontend/AOTMS. Confirm no other process occupies the port.

- Dependency resolution failures
  - Symptom: npm install errors or missing modules.
  - Resolution: Delete node_modules and package-lock.json, then reinstall. Ensure Node.js version matches Vite and React requirements.

- Database connectivity problems
  - Symptom: Prisma errors or backend cannot connect to Supabase.
  - Resolution: Verify DATABASE_URL and DIRECT_URL in .env. Test connectivity with Prisma Studio (npm run db:studio). Ensure network access to Supabase.

- CORS blocked requests
  - Symptom: Browser blocks API calls.
  - Resolution: Add the frontend origin to CLIENT_URL without trailing slashes. Confirm the origin matches exactly what the browser sends.

- JWT authentication errors
  - Symptom: Requests return unauthorized or token invalid.
  - Resolution: Ensure JWT_SECRET matches between backend and any token issuers. Confirm Authorization header format is "Bearer <token>".

- Seed script refuses to run
  - Symptom: Seed exits immediately.
  - Resolution: Set SEED_ALLOW_DESTRUCTIVE=1 before running the seed script.

- Background jobs not firing
  - Symptom: No reservation or catering reminders.
  - Resolution: Ensure the backend is running. Check logs for scheduler messages. Verify database connectivity so Prisma queries succeed.

**Section sources**
- [biryanibox-backend/server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [biryanibox-backend/server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [biryanibox-backend/middleware/auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [biryanibox-backend/utils/seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Conclusion
You now have a complete guide to setting up the Biryani Box monorepo locally: installing dependencies, configuring Supabase and Prisma, seeding demo data, starting the backend and frontend servers, and resolving common setup issues. Follow the environment variable checklist and troubleshooting steps to ensure a smooth development experience.