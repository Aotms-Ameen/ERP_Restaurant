# Deployment Guide

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [AOTMS/package.json](file://AOTMS/package.json)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/routes/auth.js](file://biryanibox-backend/routes/auth.js)
- [biryanibox-backend/routes/Announcements.js](file://biryanibox-backend/routes/Announcements.js)
- [biryanibox-backend/routes/Feedback.js](file://biryanibox-backend/routes/Feedback.js)
- [biryanibox-backend/routes/catering.js](file://biryanibox-backend/routes/catering.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)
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
10. [Appendices](#appendices)

## Introduction
This deployment guide explains how to build, configure, and deploy the Biryani Box application across development, staging, and production environments. It covers environment variables for the Express backend and React frontends, Vercel hosting configuration, Supabase database setup via Prisma, CI/CD considerations, monitoring and logging, scaling, performance optimization, caching strategies, security hardening, rollback procedures, and maintenance tasks.

## Project Structure
The repository contains three primary applications:
- biryanibox-backend: Express.js API server with Prisma and Postgres (Supabase).
- biryanibox-frontend: React + Vite SPA deployed to Vercel.
- AOTMS: Additional React + Vite app used for frames and QR assets.

```mermaid
graph TB
subgraph "Frontend"
FE["biryanibox-frontend<br/>React + Vite"]
AOT["AOTMS<br/>React + Vite"]
end
subgraph "Backend"
BE["biryanibox-backend<br/>Express + Prisma"]
end
subgraph "Data & Services"
DB["Supabase PostgreSQL"]
EMAIL["Resend / SMTP"]
end
FE --> BE
AOT --> BE
BE --> DB
BE --> EMAIL
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

**Section sources**
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

## Core Components
- Backend entrypoint initializes Express, CORS, JSON parsing, routes, error handler, background jobs, and Prisma client.
- Frontend builds are configured with Vite and code-splitting for React core, UI libraries, and route-level chunks.
- Database schema is defined in Prisma; migrations are managed via npm scripts.

Key responsibilities:
- Environment loading and CORS allow-listing for multiple frontend origins.
- Background scheduling for catering reminders and reservation table auto-reservation.
- Email delivery via Resend or SMTP fallback.
- JWT-based authentication middleware.

**Section sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

## Architecture Overview
The system consists of a static React frontend served by Vercel, an Express API backend, and a Supabase-managed PostgreSQL database. Emails are sent through Resend or SMTP. Background jobs run inside the backend process.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant Vercel as "Vercel (Static SPA)"
participant API as "Express API"
participant DB as "Supabase PostgreSQL"
participant Mail as "Resend / SMTP"
Browser->>Vercel : GET / (index.html)
Vercel-->>Browser : Static assets
Browser->>API : POST /api/auth/login
API->>DB : Query user
DB-->>API : User record
API-->>Browser : JWT token
Browser->>API : GET /api/menu
API->>DB : Read menu items
DB-->>API : Menu data
API-->>Browser : JSON response
API->>Mail : Send email (optional)
Mail-->>API : Ack
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [biryanibox-backend/routes/auth.js:1-122](file://biryanibox-backend/routes/auth.js#L1-L122)
- [biryanibox-backend/routes/Announcements.js:41-54](file://biryanibox-backend/routes/Announcements.js#L41-L54)

## Detailed Component Analysis

### Backend Server Lifecycle and Configuration
- Loads environment variables and configures CORS with explicit allowed origins plus dynamic support for Vercel preview URLs.
- Mounts all API routes under /api/* and registers a global error handler.
- Starts two background jobs:
  - Catering reminder job runs hourly and at startup to notify staff and send emails.
  - Reservation auto-reserve job runs every 5 minutes and at startup to mark tables reserved within a time window.

```mermaid
flowchart TD
Start(["Server start"]) --> LoadEnv["Load .env"]
LoadEnv --> InitCORS["Initialize CORS with allowed origins"]
InitCORS --> MountRoutes["Mount /api/* routes"]
MountRoutes --> StartJobs["Start background jobs"]
StartJobs --> Listen["Listen on PORT"]
Listen --> End(["Ready"])
```

**Diagram sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

**Section sources**
- [biryanibox-backend/server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

### Authentication Middleware and JWT
- Verifies JWT tokens using a secret from environment variables.
- Protects routes that require authenticated access.

```mermaid
flowchart TD
Req(["Incoming Request"]) --> CheckHeader{"Has Authorization header?"}
CheckHeader --> |No| Deny["Return 401 Unauthorized"]
CheckHeader --> |Yes| Verify["Verify JWT with secret"]
Verify --> Valid{"Token valid?"}
Valid --> |No| Deny
Valid --> |Yes| Allow["Attach decoded user to request"]
Allow --> Next["Proceed to route handler"]
```

**Diagram sources**
- [biryanibox-backend/middleware/auth.js:1-20](file://biryanibox-backend/middleware/auth.js#L1-L20)

**Section sources**
- [biryanibox-backend/middleware/auth.js:1-20](file://biryanibox-backend/middleware/auth.js#L1-L20)

### Email Delivery (Resend and SMTP)
- Multiple routes use Resend for transactional emails, falling back to console logs when keys are missing.
- Auth route supports SMTP configuration as an alternative provider.

```mermaid
flowchart TD
Trigger(["Email trigger"]) --> Provider{"Provider configured?"}
Provider --> |Resend| UseResend["Send via Resend"]
Provider --> |SMTP| UseSMTP["Send via SMTP"]
Provider --> |None| LogOnly["Log message only"]
UseResend --> Done(["Done"])
UseSMTP --> Done
LogOnly --> Done
```

**Diagram sources**
- [biryanibox-backend/routes/Announcements.js:41-54](file://biryanibox-backend/routes/Announcements.js#L41-L54)
- [biryanibox-backend/routes/Feedback.js:8-173](file://biryanibox-backend/routes/Feedback.js#L8-L173)
- [biryanibox-backend/routes/auth.js:80-122](file://biryanibox-backend/routes/auth.js#L80-L122)
- [biryanibox-backend/routes/catering.js:11-15](file://biryanibox-backend/routes/catering.js#L11-L15)

**Section sources**
- [biryanibox-backend/routes/Announcements.js:41-54](file://biryanibox-backend/routes/Announcements.js#L41-L54)
- [biryanibox-backend/routes/Feedback.js:8-173](file://biryanibox-backend/routes/Feedback.js#L8-L173)
- [biryanibox-backend/routes/auth.js:80-122](file://biryanibox-backend/routes/auth.js#L80-L122)
- [biryanibox-backend/routes/catering.js:11-15](file://biryanibox-backend/routes/catering.js#L11-L15)

### Database Schema and Migrations
- Prisma schema defines all models, relations, indexes, and mappings.
- Database connection uses environment variables for URL and direct URL.
- Migrations are executed via npm scripts.

```mermaid
erDiagram
USER {
string id PK
string name
string email UK
string role
boolean is_active
datetime created_at
datetime updated_at
}
ORDER {
string id PK
string order_number UK
string customer_id FK
string status
float total
datetime created_at
datetime updated_at
}
MENU_ITEM {
string id PK
string name
float price
string category
boolean is_available
}
CART_ITEM {
string id PK
string user_id FK
string menu_item_id FK
int quantity
}
ADDRESS {
string id PK
string user_id FK
string label
string city
}
USER ||--o{ ORDER : "places"
USER ||--o{ CART_ITEM : "owns"
USER ||--o{ ADDRESS : "has"
ORDER ||--o{ MENU_ITEM : "contains"
```

**Diagram sources**
- [biryanibox-backend/prisma/schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [biryanibox-backend/prisma/schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [biryanibox-backend/prisma/schema.prisma:140-169](file://biryanibox-backend/prisma/schema.prisma#L140-L169)
- [biryanibox-backend/prisma/schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [biryanibox-backend/prisma/schema.prisma:272-330](file://biryanibox-backend/prisma/schema.prisma#L272-L330)

**Section sources**
- [biryanibox-backend/prisma/schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [biryanibox-backend/prisma/schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [biryanibox-backend/prisma/schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [biryanibox-backend/prisma/schema.prisma:272-330](file://biryanibox-backend/prisma/schema.prisma#L272-L330)

### Frontend Build and Code Splitting
- Vite config enables React plugin and manual chunking for vendor libraries and route-level code splitting.
- Chunk boundaries optimize initial load and caching behavior.

```mermaid
flowchart TD
Entry(["src/index.jsx"]) --> VendorReact["vendor-react chunk"]
Entry --> VendorUI["vendor-ui chunk"]
Entry --> Vendor["vendor chunk"]
Entry --> Home["home chunk"]
Entry --> Auth["auth chunk"]
Entry --> Dashboard["dashboard chunk"]
Entry --> POS["pos chunk"]
```

**Diagram sources**
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

**Section sources**
- [biryanibox-frontend/vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

### Vercel Hosting Configuration
- The frontend includes a rewrites rule to serve index.html for all routes, enabling client-side routing.

```mermaid
flowchart TD
Route["Any path /(.*)"] --> Rewrite["Rewrite to /index.html"]
Rewrite --> Serve["Serve static SPA"]
```

**Diagram sources**
- [biryanibox-frontend/vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

**Section sources**
- [biryanibox-frontend/vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

## Dependency Analysis
- Root package declares @supabase/server dependency.
- Backend depends on Express, Prisma client, Supabase JS, bcryptjs, cors, jsonwebtoken, multer, nodemailer, resend, dotenv, express-validator, csv-parser.
- Frontend depends on React, React Router, Framer Motion, Lucide icons, qrcode.
- AOTMS depends on React, Lucide icons, qrcode.

```mermaid
graph LR
Root["@supabase/server"]
BE["Express + Prisma + Resend + Nodemailer"]
FE["React + Vite + Tailwind"]
AOT["React + Vite"]
Root --> BE
BE --> FE
BE --> AOT
```

**Diagram sources**
- [package.json:1-5](file://package.json#L1-L5)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

**Section sources**
- [package.json:1-5](file://package.json#L1-L5)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)

## Performance Considerations
- Frontend chunking:
  - Separate React core, UI libraries, and route-level chunks to improve cacheability and reduce initial bundle size.
  - Increase chunkSizeWarningLimit to accommodate larger bundles during development.
- Backend:
  - Use a single PrismaClient instance per process to avoid connection pool leaks.
  - Reduce log verbosity in production by limiting Prisma logs to warn/error levels.
  - Keep payload limits reasonable (e.g., JSON body limit set in server initialization).
- Caching strategies:
  - Leverage Vercel’s CDN for static assets.
  - Implement HTTP caching headers for API responses where appropriate (e.g., menu listings).
  - Consider Redis or in-process caches for frequently accessed read-only data if needed.
- Scaling:
  - Horizontal scaling of stateless Express instances behind a load balancer.
  - Ensure background jobs are idempotent and safe to run on multiple instances; consider moving long-running jobs to a queue service.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

### Common Deployment Issues
- CORS errors:
  - Ensure all frontend origins are listed in the allowed origins array and that no trailing slashes exist.
  - Verify that Vercel preview domains are accepted by the CORS logic.
- Database connectivity:
  - Confirm DATABASE_URL and DIRECT_URL are set correctly in environment variables.
  - Run Prisma migrations before starting the backend.
- Email delivery failures:
  - Validate RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS configuration.
  - Check logs for fallback behavior when keys are missing.
- Authentication failures:
  - Ensure JWT_SECRET is set and matches what was used to sign tokens.
- Background jobs not firing:
  - Verify server starts successfully and logs indicate scheduler initialization.
  - Check database queries and guard flags to ensure they do not prevent repeated execution.

**Section sources**
- [biryanibox-backend/server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [biryanibox-backend/routes/auth.js:80-122](file://biryanibox-backend/routes/auth.js#L80-L122)
- [biryanibox-backend/middleware/auth.js:1-20](file://biryanibox-backend/middleware/auth.js#L1-L20)

### Rollback Procedures
- Frontend:
  - Re-deploy a previous commit to Vercel to roll back the SPA.
  - Use Vercel’s deployments history to pin to a known-good version.
- Backend:
  - Re-run the previous Docker image or deployment artifact.
  - If migrations were applied, ensure backward compatibility or revert migrations cautiously.
- Database:
  - Avoid rolling back migrations without testing; prefer additive changes and feature flags.
  - Maintain backups and test restore procedures regularly.

[No sources needed since this section provides general guidance]

### Maintenance Tasks
- Rotate secrets (JWT_SECRET, RESEND_API_KEY, SMTP credentials) securely.
- Update dependencies and review security advisories.
- Monitor background job health and adjust intervals if necessary.
- Review and prune unused routes or features.

[No sources needed since this section provides general guidance]

## Conclusion
This guide outlines the deployment strategy for Biryani Box across environments, covering environment configuration, build processes, Vercel hosting, Supabase database setup, CI/CD considerations, monitoring, logging, scaling, performance optimization, caching, security, troubleshooting, rollback, and maintenance. Adhering to these practices ensures reliable, secure, and scalable operations in production.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Environment Variables Reference
- Backend:
  - DATABASE_URL: Supabase PostgreSQL connection string.
  - DIRECT_URL: Direct database URL for Prisma.
  - NODE_ENV: Set to production in deployment.
  - PORT: Backend listen port.
  - CLIENT_URL: Comma-separated list of allowed frontend origins.
  - JWT_SECRET: Secret used to sign and verify JWTs.
  - RESEND_API_KEY: API key for Resend email service.
  - RESEND_FROM: Sender address for Resend emails.
  - SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS: SMTP settings for email fallback.
- Frontend:
  - VITE_BASE_PATH: Base path for AOTMS deployment.
- Shared:
  - @supabase/server dependency available at root.

**Section sources**
- [biryanibox-backend/server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [biryanibox-backend/config/prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [biryanibox-backend/routes/auth.js:80-122](file://biryanibox-backend/routes/auth.js#L80-L122)
- [AOTMS/vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [package.json:1-5](file://package.json#L1-L5)

### Build and Deploy Commands
- Backend:
  - Install dependencies and generate Prisma client.
  - Run migrations.
  - Start server.
- Frontend:
  - Build with Vite.
  - Deploy static assets to Vercel.
- AOTMS:
  - Build with Vite.
  - Generate frames and QR assets as needed.

**Section sources**
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)