# Getting Started

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [AOTMS/package.json](file://AOTMS/package.json)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/utils/seed.js](file://biryanibox-backend/utils/seed.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/README.md](file://biryanibox-backend/README.md)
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
This guide helps you set up and run the Biryani Box project locally. You will install Node.js prerequisites, configure PostgreSQL/Supabase, prepare environment variables, apply database migrations, seed demo data, and start all services: backend API, frontend UI, and AOTMS. The instructions are beginner-friendly and include verification steps to confirm everything is working.

## Project Structure
Biryani Box is a multi-package monorepo with three main components:
- Backend API (Express + Prisma + PostgreSQL)
- Frontend (React + Vite)
- AOTMS (React + Vite for additional tools)

```mermaid
graph TB
subgraph "Backend"
BE["biryanibox-backend<br/>server.js"]
PRISMA["Prisma Client<br/>config/prisma.js"]
DB[("PostgreSQL / Supabase")]
end
subgraph "Frontend"
FE["biryanibox-frontend<br/>Vite dev server"]
end
subgraph "AOTMS"
AOT["AOTMS<br/>Vite dev server"]
end
FE --> |"HTTP requests"| BE
AOT --> |"HTTP requests"| BE
BE --> PRISMA
PRISMA --> DB
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

**Section sources**
- [biryanibox-backend/README.md:1-163](file://biryanibox-backend/README.md#L1-L163)
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Core Components
- Backend API: Express server with CORS, JSON parsing, route registration, background jobs, and Prisma client initialization.
- Database layer: Prisma schema defines models; migrations create tables; seed script populates demo data.
- Frontend: React app built with Vite, configured for code splitting and chunking.
- AOTMS: Additional React app built with Vite, configurable base path and port.

Key scripts available:
- Backend: start, dev, seed, db:migrate, db:deploy, db:generate, db:studio
- Frontend: dev, build, preview
- AOTMS: dev, build, preview, frames, qr

**Section sources**
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

## Architecture Overview
The system follows a standard client-server architecture:
- The frontend and AOTMS call the backend via HTTP.
- The backend uses Prisma to connect to PostgreSQL/Supabase.
- Background jobs run inside the backend process for reservations and catering reminders.

```mermaid
sequenceDiagram
participant Dev as "Developer"
participant FE as "Frontend (Vite)"
participant AOT as "AOTMS (Vite)"
participant BE as "Backend (Express)"
participant PR as "Prisma Client"
participant DB as "PostgreSQL / Supabase"
Dev->>BE : Start backend (npm run dev)
BE->>PR : Initialize PrismaClient
PR->>DB : Connect using DATABASE_URL/DIRECT_URL
Dev->>FE : Start frontend (npm run dev)
Dev->>AOT : Start AOTMS (npm run dev)
FE->>BE : HTTP requests (/api/*)
AOT->>BE : HTTP requests (/api/*)
BE-->>FE : JSON responses
BE-->>AOT : JSON responses
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

## Detailed Component Analysis

### Installation and Setup
- Install Node.js (LTS recommended).
- Clone the repository and navigate into it.
- Install dependencies for each component:
  - Backend: `cd biryanibox-backend && npm install`
  - Frontend: `cd biryanibox-frontend && npm install`
  - AOTMS: `cd AOTMS && npm install`

Environment configuration:
- Create or update `.env` files in the backend directory with:
  - PORT
  - DATABASE_URL
  - DIRECT_URL
  - JWT_SECRET
  - CLIENT_URL (comma-separated origins allowed by CORS)

Database setup:
- Ensure PostgreSQL/Supabase is running and accessible.
- Apply migrations: `npm run db:migrate` (development) or `npm run db:deploy` (production).
- Generate Prisma client if needed: `npm run db:generate`.

Seed demo data:
- Run the seeder with explicit opt-in: `SEED_ALLOW_DESTRUCTIVE=1 node utils/seed.js` (or use your shell’s equivalent).
- The seeder clears and inserts users, menu items, ingredients, kitchen stations, chef profiles, loyalty tiers, and restaurant tables.

Start services:
- Backend: `npm run dev` (default port 5000 unless overridden by PORT).
- Frontend: `npm run dev` (Vite default port).
- AOTMS: `npm run dev` (configured to port 5173).

Verification:
- Backend root returns a status message at http://localhost:5000.
- Frontend should load at its local development URL.
- AOTMS should load at http://localhost:5173.

**Section sources**
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-backend/README.md:11-44](file://biryanibox-backend/README.md#L11-L44)
- [biryanibox-backend/utils/seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [biryanibox-backend/server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

### Database Migrations and Seed Data Flow
Migrations define the schema and SQL changes; the seeder populates initial data safely behind an opt-in flag.

```mermaid
flowchart TD
Start(["Start"]) --> CheckEnv["Check SEED_ALLOW_DESTRUCTIVE"]
CheckEnv --> |Not set| Abort["Abort seeding"]
CheckEnv --> |Set| Connect["Connect to PostgreSQL"]
Connect --> Clear["Clear existing rows (order-dependent)"]
Clear --> InsertUsers["Insert users"]
InsertUsers --> InsertStations["Insert kitchen stations"]
InsertStations --> InsertChefs["Insert chef profiles"]
InsertChefs --> InsertMenu["Insert menu items"]
InsertMenu --> InsertIngredients["Insert ingredients"]
InsertIngredients --> InsertTiers["Insert loyalty tiers"]
InsertTiers --> InsertTables["Insert restaurant tables"]
InsertTables --> AssignWaiters["Assign waiters to table zones"]
AssignWaiters --> Done(["Done"])
```

**Diagram sources**
- [biryanibox-backend/utils/seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [biryanibox-backend/utils/seed.js:19-647](file://biryanibox-backend/utils/seed.js#L19-L647)

**Section sources**
- [biryanibox-backend/utils/seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [biryanibox-backend/utils/seed.js:19-647](file://biryanibox-backend/utils/seed.js#L19-L647)

### Backend Configuration and CORS
The backend initializes Prisma, sets up CORS with allowed origins, registers routes, and starts background jobs.

```mermaid
classDiagram
class Server {
+loadEnv()
+initCORS()
+registerRoutes()
+startJobs()
+listen(port)
}
class PrismaClient {
+connect()
+query(model)
}
class Routes {
+auth()
+users()
+menu()
+orders()
+...
}
Server --> PrismaClient : "uses"
Server --> Routes : "mounts"
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Frontend and AOTMS Build Configuration
Both frontends use Vite with React plugin. The main frontend configures manual chunks for performance. AOTMS sets a base path and port.

```mermaid
flowchart LR
FE["Frontend Vite Config"] --> Chunks["Manual chunks<br/>vendor-react, vendor-ui, vendor"]
AOT["AOTMS Vite Config"] --> Base["base path from env"]
AOT --> Port["server.port = 5173"]
```

**Diagram sources**
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

**Section sources**
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

## Dependency Analysis
Top-level package includes a Supabase server dependency. Each component declares its own dependencies and scripts.

```mermaid
graph TB
Root["Root package.json"]
BE["Backend package.json"]
FE["Frontend package.json"]
AOT["AOTMS package.json"]
Root --> |"@supabase/server"| BE
BE --> |"express, prisma, @prisma/client, dotenv"| BE
FE --> |"react, vite, framer-motion, lucide-react"| FE
AOT --> |"react, vite, sharp, qrcode"| AOT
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

## Performance Considerations
- Use production logging levels for Prisma in production environments.
- Keep CORS origin list minimal and accurate to reduce overhead.
- Leverage Vite’s manual chunking for large libraries to improve load times.
- Avoid unnecessary re-seeding; use targeted updates when possible.

## Troubleshooting Guide
Common issues and resolutions:
- CORS blocked: Ensure CLIENT_URL includes the exact frontend origin without trailing slashes. Verify the browser’s request origin matches allowed origins.
- Database connection errors: Confirm DATABASE_URL and DIRECT_URL point to a reachable PostgreSQL instance. Test connectivity before starting the backend.
- Migration failures: Ensure migrations match the current schema and that the database user has sufficient privileges.
- Seeder aborts: Set SEED_ALLOW_DESTRUCTIVE explicitly before running the seeder.
- Port conflicts: Change PORT in backend .env or adjust Vite server port in AOTMS config if needed.
- Authentication headers: Include Authorization header with a valid token for protected endpoints.

Verification checklist:
- Backend responds at http://localhost:5000 with a status message.
- Frontend loads successfully and can reach backend endpoints.
- AOTMS loads at http://localhost:5173.
- Login works with seeded credentials.

**Section sources**
- [biryanibox-backend/server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [biryanibox-backend/README.md:60-91](file://biryanibox-backend/README.md#L60-L91)
- [biryanibox-backend/utils/seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)

## Conclusion
You now have the steps to install prerequisites, configure PostgreSQL/Supabase, apply migrations, seed demo data, and run the backend, frontend, and AOTMS. Use the troubleshooting tips to resolve common setup issues and verify each service is healthy. For further customization, adjust environment variables, CORS origins, and Vite configurations as needed.