# Serverless Deployment (Vercel)

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [package.json](file://biryanibox-backend/package.json)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [vercel.json](file://biryanibox-frontend/vercel.json)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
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
10. [Appendices](#appendices)

## Introduction
This document explains how to deploy the Express.js backend to Vercel Functions, configure environment variables and CORS for production domains, and adapt long-running background jobs for a serverless runtime. It also covers database connection pooling considerations, cold start optimization, monitoring, step-by-step deployment instructions, domain configuration, and troubleshooting common serverless issues.

The backend is an Express application that uses Prisma with Postgres (Supabase). Background tasks currently run via Node timers inside the main process. In a serverless environment, these must be adapted to event-driven scheduling or external job queues because Vercel Functions do not keep long-lived processes.

## Project Structure
The repository contains:
- A frontend project under `biryanibox-frontend` with a Vite build and a Vercel rewrites file for client-side routing.
- A backend project under `biryanibox-backend` with an Express entry point, routes, middleware, Prisma configuration, and utility modules.

```mermaid
graph TB
subgraph "Frontend"
FE["biryanibox-frontend<br/>Vite + React"]
FE_Vercel["vercel.json<br/>Client rewrites"]
end
subgraph "Backend"
BE_Server["server.js<br/>Express entry"]
BE_Routes["routes/*<br/>REST endpoints"]
BE_Middleware["middleware/*<br/>auth, error handling"]
BE_Config["config/prisma.js<br/>Prisma singleton"]
BE_Utils["utils/*<br/>notify, seed, serialize"]
end
DB["Postgres (Supabase)<br/>via Prisma"]
FE --> |"HTTP /api/*"| BE_Server
BE_Server --> BE_Routes
BE_Server --> BE_Middleware
BE_Server --> BE_Config
BE_Routes --> DB
BE_Config --> DB
BE_Server --> |"Background jobs"| BE_Utils
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

## Core Components
- Express entrypoint: initializes CORS, JSON parsing, mounts API routes, starts background jobs, and listens on a port.
- CORS policy: allows local origins, known Vercel preview URLs, and configured production origins from an environment variable.
- Database layer: a single Prisma instance cached per process to avoid connection leaks.
- Background jobs: reservation auto-reservation and catering reminders using Node timers.

Key responsibilities:
- `server.js`: HTTP server setup, CORS, route mounting, and scheduler initialization.
- `config/prisma.js`: Prisma client instantiation and caching strategy.
- `routes/*`: REST endpoints including catering and reservations.
- `package.json`: Entry script and dependencies.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Architecture Overview
The current architecture runs all logic in one Node process. For Vercel Functions, each request becomes a short-lived function invocation. The recommended approach is to split concerns:
- Keep request handlers as Vercel Functions.
- Move background jobs to Vercel Cron or an external queue (e.g., Resend webhooks, Supabase Edge Functions, or a dedicated worker).
- Maintain a shared Prisma client pattern optimized for serverless.

```mermaid
sequenceDiagram
participant Client as "Browser"
participant Vercel as "Vercel CDN"
participant Func as "Vercel Function (Express)"
participant DB as "Postgres (Supabase)"
participant Queue as "External Scheduler/Queue"
Client->>Vercel : GET /api/reservations
Vercel->>Func : Invoke function
Func->>DB : Query reservations
DB-->>Func : Reservation data
Func-->>Vercel : JSON response
Vercel-->>Client : Response
Note over Queue,Func : Background jobs should use Cron or Queue instead of setInterval
```

[No sources needed since this diagram shows conceptual workflow, not actual code structure]

## Detailed Component Analysis

### Express Entry and CORS Configuration
- Initializes CORS with an allowlist derived from environment variables and built-in defaults.
- Allows requests without an Origin header for server-to-server calls.
- Accepts any Vercel preview URL for convenience during development.
- Logs blocked origins for debugging.

```mermaid
flowchart TD
Start(["Request Received"]) --> CheckOrigin["Extract Origin"]
CheckOrigin --> HasOrigin{"Has Origin?"}
HasOrigin --> |No| AllowSS["Allow server-to-server"]
HasOrigin --> |Yes| Normalize["Normalize origin (strip trailing slash)"]
Normalize --> AllowedList{"In ALLOWED_ORIGINS?"}
AllowedList --> |Yes| AllowCors["Set CORS headers"]
AllowedList --> |No| VercelPattern{"Matches Vercel preview pattern?"}
VercelPattern --> |Yes| AllowCors
VercelPattern --> |No| Block["Block (no CORS headers)"]
AllowCors --> End(["Continue pipeline"])
Block --> End
AllowSS --> End
```

**Diagram sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### Database Connection Pooling (Prisma)
- A single PrismaClient instance is created and cached on `globalThis` to prevent pool leaks during development restarts.
- Logging is tuned for production vs development.
- In serverless, ensure the client is instantiated once per function invocation and reused within the handler to minimize connection overhead.

```mermaid
classDiagram
class PrismaConfig {
+singleton() PrismaClient
+logLevel(env) string
}
class PrismaClient {
+query(sql) ResultSet
+transaction(cb) Promise
+connect() void
+disconnect() void
}
PrismaConfig --> PrismaClient : "creates and caches"
```

**Diagram sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Background Jobs: Reservation Auto-Assignment
- Scans confirmed reservations without table assignment.
- Parses reservation date/time and checks if within a 30-minute window.
- Marks tables reserved and notifies waiters and managers via in-app notifications.
- Uses a guard flag to avoid duplicate processing.

```mermaid
flowchart TD
S(["Start Reservation Job"]) --> Scan["Query upcoming confirmed reservations"]
Scan --> Parse["Parse date/time into datetime"]
Parse --> Window{"Within next 30 minutes?"}
Window --> |No| Next["Skip"]
Window --> |Yes| Reserve["Mark table reserved"]
Reserve --> NotifyWaiter["Notify waiter"]
NotifyWaiter --> NotifyManagers["Notify owners/managers"]
NotifyManagers --> MarkDone["Set table_reserved = true"]
MarkDone --> Next
Next --> Loop["Next reservation"]
Loop --> Done(["End"])
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

### Background Jobs: Catering Reminders
- Finds catering orders scheduled for tomorrow with status pending or confirmed and reminder not yet sent.
- Sends in-app notifications to staff and emails to owners, managers, and chefs.
- Marks reminders as sent to prevent duplicates.

```mermaid
flowchart TD
CS(["Start Catering Reminder Job"]) --> FindEvents["Find events due tomorrow"]
FindEvents --> HasEvents{"Any events?"}
HasEvents --> |No| ExitCS(["Exit"])
HasEvents --> |Yes| NotifyStaff["Notify staff via in-app"]
NotifyStaff --> EmailOwners["Email owners/managers"]
EmailOwners --> EmailChefs["Email chefs"]
EmailChefs --> MarkSent["Set reminder_24h_sent = true"]
MarkSent --> ExitCS
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

### Environment Variables and CORS Origins
- `CLIENT_URL`: Comma-separated list of allowed frontend origins; used to extend the CORS allowlist.
- `RESEND_API_KEY` and `RESEND_FROM`: Used by catering reminder email sending.
- `PORT`: Default server port when running locally.

Production steps:
- Set `CLIENT_URL` to your production frontend domains (comma-separated, no trailing slashes).
- Ensure `RESEND_API_KEY` is set if you want automated emails enabled.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [server.js:98-104](file://biryanibox-backend/server.js#L98-L104)

### Cold Start Optimization
- Avoid heavy synchronous work at module load time.
- Reuse Prisma client within a function invocation.
- Defer non-critical work (like notifications) to asynchronous flows.
- Keep dependency imports minimal in hot paths.

Current implementation notes:
- Prisma client is cached per process.
- Background jobs are started after server startup; in serverless, move them to cron or queue triggers.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)

### Monitoring Setup
- Use Vercel’s built-in logs and analytics for function invocations and errors.
- Add structured logging around critical operations (database queries, email sends, notifications).
- Track success/failure rates for background jobs via external job status tables or queues.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The backend depends on Express, CORS, Prisma, and third-party services (Resend for emails). The frontend has a simple Vercel rewrites config for SPA routing.

```mermaid
graph LR
FE["Frontend (Vite)"] --> |"HTTP"| BE["Express Backend"]
BE --> |"Prisma"| DB["Postgres (Supabase)"]
BE --> |"Email"| Resend["Resend API"]
FE --> |"CORS"| BE
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

## Performance Considerations
- Connection pooling: Reuse Prisma client per function invocation; avoid creating new clients per request.
- Payload limits: JSON body limit is set to 10MB; adjust only if necessary.
- I/O latency: Prefer efficient Prisma queries with selective fields and indexes.
- Cold starts: Minimize top-level imports and heavy initialization; lazy-load optional features.
- Background jobs: Replace timers with Vercel Cron or an external queue to guarantee execution across invocations.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- CORS blocked requests:
  - Verify `CLIENT_URL` includes your production domain without trailing slashes.
  - Check browser network tab for blocked origins and console warnings.
- Background jobs not firing:
  - Timers do not persist in serverless; migrate to Vercel Cron or a queue.
  - Ensure database credentials are correct and reachable from Vercel.
- Emails not sent:
  - Confirm `RESEND_API_KEY` and `RESEND_FROM` are set.
  - Inspect logs for Resend errors.
- Database connection failures:
  - Validate Prisma connection string and network access rules for Supabase.
  - Ensure migrations are applied before deployment.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [server.js:98-104](file://biryanibox-backend/server.js#L98-L104)
- [server.js:213-216](file://biryanibox-backend/server.js#L213-L216)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)

## Conclusion
To deploy the Express backend to Vercel Functions:
- Split request handlers into functions and move background jobs to Vercel Cron or an external queue.
- Configure `CLIENT_URL` for CORS and set email provider keys.
- Optimize cold starts by reusing Prisma client instances and minimizing initialization work.
- Monitor function logs and add structured logging for critical paths.
- Test CORS, database connectivity, and job scheduling thoroughly before production rollout.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Step-by-Step Deployment Instructions
1. Prepare environment variables:
   - `DATABASE_URL` for Postgres (Supabase).
   - `CLIENT_URL` with comma-separated production origins.
   - `RESEND_API_KEY` and `RESEND_FROM` for email reminders.
   - `NODE_ENV=production`.
2. Build and generate Prisma client:
   - Run Prisma generate and apply migrations in CI or pre-deploy step.
3. Convert Express to Vercel Functions:
   - Create a Vercel function entry that boots Express and exports it as a handler.
   - Mount routes under `/api/*`.
4. Migrate background jobs:
   - Replace `setInterval` with Vercel Cron or an external scheduler.
   - Keep job logic in separate modules and invoke from cron/queue.
5. Deploy:
   - Push to Git and connect to Vercel.
   - Configure domains and redirect rules.
   - Verify CORS and function logs.

[No sources needed since this section provides general guidance]

### Domain Configuration
- Add custom domains in Vercel dashboard.
- Update `CLIENT_URL` to include production HTTPS domains.
- Ensure SSL is enabled and redirects are configured.

[No sources needed since this section provides general guidance]

### Limitations and Workarounds for Background Processing
- Limitation: No long-lived processes; timers reset on each invocation.
- Workaround: Use Vercel Cron for periodic tasks or a managed queue service for reliable execution.
- Idempotency: Ensure jobs are idempotent and use guard flags (e.g., `reminder_24h_sent`, `table_reserved`) to prevent duplicates.

**Section sources**
- [server.js:218-223](file://biryanibox-backend/server.js#L218-L223)
- [server.js:314-319](file://biryanibox-backend/server.js#L314-L319)