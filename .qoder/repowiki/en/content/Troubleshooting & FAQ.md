# Troubleshooting & FAQ

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [seed.js](file://biryanibox-backend/utils/seed.js)
- [smoke.js](file://biryanibox-backend/scripts/smoke.js)
- [package.json (backend)](file://biryanibox-backend/package.json)
- [README.md (backend)](file://biryanibox-backend/README.md)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [siteConfig.js](file://biryanibox-frontend/src/config/siteConfig.js)
</cite>

## Update Summary
**Changes Made**
- Enhanced environment variable URL configuration troubleshooting section with new URL normalization behavior
- Added guidance for ERP integration CORS setup and configuration
- Updated API base URL configuration guidance for different hosting environments
- Improved CORS troubleshooting with detailed origin validation steps
- Added comprehensive examples for VITE_API_URL configuration across deployment scenarios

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
This document provides comprehensive troubleshooting guidance for the Biryani Box system, covering setup and configuration issues, API and authentication failures, frontend build problems, database migration and connection issues, performance optimization tips, monitoring/logging strategies, and diagnostic tools including smoke tests. It is written to be accessible to both developers and operators with limited technical background.

## Project Structure
The system consists of:
- Backend: Express server with Prisma + PostgreSQL, JWT authentication, CORS handling, global error handling, and background jobs.
- Frontend: React + Vite application with a centralized API client and authentication context.
- Utilities: Database seeding script and an end-to-end smoke test suite.

```mermaid
graph TB
subgraph "Frontend"
FE_API["API Client<br/>src/services/api.js"]
FE_AUTH["Auth Context<br/>src/context/AuthContext.jsx"]
FE_VITE["Vite Config<br/>vite.config.js"]
FE_CONFIG["Site Config<br/>src/config/siteConfig.js"]
end
subgraph "Backend"
BE_SERVER["Express Server<br/>server.js"]
BE_ERROR["Error Handler<br/>middleware/errorHandler.js"]
BE_AUTH["Auth Middleware<br/>middleware/auth.js"]
BE_PRISMA["Prisma Client<br/>config/prisma.js"]
BE_SEED["Seeder<br/>utils/seed.js"]
BE_SMOKE["Smoke Test<br/>scripts/smoke.js"]
end
DB[("PostgreSQL")]
FE_API --> BE_SERVER
FE_AUTH --> BE_SERVER
BE_SERVER --> BE_ERROR
BE_SERVER --> BE_AUTH
BE_SERVER --> BE_PRISMA
BE_PRISMA --> DB
BE_SEED --> DB
BE_SMOKE --> BE_SERVER
```

**Diagram sources**
- [server.js:1-388](file://biryanibox-backend/server.js#L1-L388)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)
- [smoke.js:1-800](file://biryanibox-backend/scripts/smoke.js#L1-L800)
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)
- [siteConfig.js:47-73](file://biryanibox-frontend/src/config/siteConfig.js#L47-L73)

**Section sources**
- [server.js:1-388](file://biryanibox-backend/server.js#L1-L388)
- [README.md (backend):1-163](file://biryanibox-backend/README.md#L1-L163)

## Core Components
- Express server entrypoint: loads environment variables, configures CORS, JSON parsing, mounts routes, starts background jobs, and wires the global error handler.
- Authentication middleware: verifies JWT, resolves user from Postgres, enforces role-based access, and requires staff check-in where applicable.
- Global error handler: normalizes common errors into consistent JSON responses.
- Prisma client singleton: ensures one connection pool per process and avoids leaks during development restarts.
- Seeder: safely wipes and repopulates demo data with explicit opt-in.
- Smoke test: validates health, auth, menu, cart, checkout, dashboard, and other domains against Postgres.
- Frontend API client: centralizes base URL, headers, token injection, 401 handling, and response normalization with enhanced URL normalization.
- Auth context: manages login state, token persistence, and unauthorized cleanup.
- Vite config: controls chunking and build behavior.

**Section sources**
- [server.js:1-388](file://biryanibox-backend/server.js#L1-L388)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)
- [smoke.js:1-800](file://biryanibox-backend/scripts/smoke.js#L1-L800)
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)

## Architecture Overview
The backend exposes REST endpoints under `/api/*`. The frontend calls these endpoints through a single API client that injects the bearer token and handles 401 by clearing local storage. Authentication is enforced via middleware that reads the JWT secret from environment variables and looks up users in Postgres using Prisma. Background jobs run hourly or every five minutes for catering reminders and reservation table reservations.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant FE as "Frontend API Client"
participant BE as "Express Server"
participant AUTH as "Auth Middleware"
participant PRISMA as "Prisma Client"
participant DB as "PostgreSQL"
Browser->>FE : User action (e.g., login)
FE->>BE : HTTP request with Authorization header
BE->>AUTH : Route handler invokes protect()
AUTH->>PRISMA : Verify token and resolve user
PRISMA->>DB : Query user by id
DB-->>PRISMA : User record
PRISMA-->>AUTH : Public user object
AUTH-->>BE : req.user attached
BE-->>FE : JSON response
Note over FE,BE : On 401, FE clears tokens and notifies app
```

**Diagram sources**
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [server.js:1-388](file://biryanibox-backend/server.js#L1-L388)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Detailed Component Analysis

### Authentication Flow and Common Failures
- Token verification: JWT is verified against `JWT_SECRET` and the user is resolved from Postgres. Missing or invalid tokens return 401.
- Role checks: Protected routes may require specific roles; missing roles return 403.
- Check-in enforcement: Staff roles must be checked in unless exempt; otherwise they receive a 403 with a clear message.
- Frontend 401 handling: The API client clears stored tokens on 401 and dispatches a global event so the auth context can reset UI state.

```mermaid
flowchart TD
Start(["Request Received"]) --> Extract["Extract Bearer Token"]
Extract --> HasToken{"Token Present?"}
HasToken --> |No| Unauthorized["Return 401"]
HasToken --> |Yes| Verify["Verify JWT Secret"]
Verify --> Valid{"Valid?"}
Valid --> |No| Unauthorized
Valid --> Resolve["Resolve User from Postgres"]
Resolve --> Found{"User Found?"}
Found --> |No| Unauthorized
Found --> RoleCheck["Role Check / Check-In"]
RoleCheck --> Allowed{"Authorized?"}
Allowed --> |No| Forbidden["Return 403"]
Allowed --> Proceed["Proceed to Handler"]
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### CORS and Cross-Origin Issues
- Allowed origins are configured explicitly and also accept comma-separated values from `CLIENT_URL`.
- Requests without an Origin header (e.g., curl, Postman) are allowed.
- Vercel preview URLs are accepted automatically.
- If a browser blocks requests due to CORS, verify the origin matches one of the allowed entries and ensure credentials are handled consistently.
- **Updated**: Enhanced origin validation now includes automatic trailing slash removal and supports ERP integration domains like `https://erp.aotms.com`.

**Section sources**
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)

### Error Handling Strategy
- Global error handler normalizes common errors such as cast errors, validation errors, and duplicate key conflicts into structured JSON responses.
- Unknown errors default to a 500 status with a generic message.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Database Connection and Pooling
- A single PrismaClient instance is cached globally to avoid leaking connection pools during development restarts.
- Logging is tuned to warn and error levels in production.
- Ensure `DATABASE_URL` points to the correct Supabase pooler and `DIRECT_URL` is set for migrations.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [README.md (backend):11-44](file://biryanibox-backend/README.md#L11-L44)

### Seeding and Data Integrity
- The seeder requires an explicit destructive flag before wiping and re-inserting demo data.
- It inserts users, kitchen stations, chef profiles, menu items, ingredients, loyalty tiers, and restaurant tables, then assigns waiter zones.
- Always back up your database before running the seeder.

**Section sources**
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)

### Smoke Testing and Validation
- The smoke test asserts health, menu retrieval, registration/login, protected routes, cart operations, checkout transactions, dashboard metrics, feedback/reviews/notifications, tables/reservations/catering, and kitchen/chef/shifts workflows.
- It uses a high-water mark to track notifications created during the run and cleans up only what it created.
- Run the smoke test after migrations and seeding to validate end-to-end integrity.

**Section sources**
- [smoke.js:1-800](file://biryanibox-backend/scripts/smoke.js#L1-L800)

### Frontend Build and Chunking
- Vite config splits React core, UI libraries, and app pages into separate chunks to improve load performance and avoid runtime errors.
- Large chunks trigger warnings; adjust thresholds if needed.

**Section sources**
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)

## Dependency Analysis
Key dependencies include Express, Prisma, JWT, bcryptjs, cors, dotenv, and frontend packages like React, Vite, Tailwind, and Framer Motion. The backend scripts define commands for development, seeding, migration, and Prisma generation.

```mermaid
graph LR
PKG_BE["Backend package.json"] --> EX["express"]
PKG_BE --> PRISMA["@prisma/client"]
PKG_BE --> JWT["jsonwebtoken"]
PKG_BE --> BC["bcryptjs"]
PKG_BE --> CORS["cors"]
PKG_BE --> DOTENV["dotenv"]
PKG_FE["Frontend package.json"] --> REACT["react / react-dom"]
PKG_FE --> VITE["vite"]
PKG_FE --> TAILWIND["tailwindcss"]
PKG_FE --> MOTION["framer-motion"]
```

**Diagram sources**
- [package.json (backend):1-35](file://biryanibox-backend/package.json#L1-L35)
- [package.json (frontend):1-27](file://biryanibox-frontend/package.json#L1-L27)

**Section sources**
- [package.json (backend):1-35](file://biryanibox-backend/package.json#L1-L35)
- [package.json (frontend):1-27](file://biryanibox-frontend/package.json#L1-L27)

## Performance Considerations
- Slow queries: Use Prisma query logs at warn/error level and inspect generated SQL. For dashboard reports, prefer indexed columns and filter early.
- Memory leaks: Avoid creating multiple Prisma clients; rely on the global singleton. In development, `node --watch` restarts reuse the cached client to prevent pool leaks.
- Browser rendering: Keep chunk sizes reasonable; split heavy libraries and route-specific code. Monitor chunk size warnings in Vite builds.
- Background jobs: Catering reminders run hourly; reservation auto-reserve runs every five minutes. Ensure database connectivity is stable to avoid job failures.

## Troubleshooting Guide

### Setup and Installation
- Install backend dependencies and generate Prisma client:
  - Use the provided npm scripts for dev, seed, migrate, and generate.
- Configure environment variables:
  - Set `PORT`, `DATABASE_URL`, `DIRECT_URL`, `JWT_SECRET`, and `CLIENT_URL` as documented.
- Seed the database:
  - Run the seeder with the destructive flag enabled to populate demo data.

Common pitfalls:
- Missing `DATABASE_URL` or wrong Supabase pooler URL leads to connection failures.
- Incorrect `JWT_SECRET` causes token verification failures.
- Forgetting to add the frontend origin to `CLIENT_URL` results in CORS blocks.

Resolution steps:
- Verify `.env` values and network reachability to the database.
- Regenerate Prisma client after schema changes.
- Add the correct frontend origin to `CLIENT_URL` and restart the server.

**Section sources**
- [README.md (backend):11-44](file://biryanibox-backend/README.md#L11-L44)
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Database Connection Issues
Symptoms:
- Server fails to start or routes throw connection errors.
- Migrations fail to apply.

Causes:
- Invalid `DATABASE_URL` or `DIRECT_URL`.
- Network restrictions or incorrect credentials.
- Prisma client not generated.

Resolutions:
- Confirm `DATABASE_URL` points to the Supabase pooler and `DIRECT_URL` is set for migrations.
- Run `npm run db:generate` and `npm run db:migrate` or `db:deploy`.
- Check Prisma logs for connection errors.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [README.md (backend):11-44](file://biryanibox-backend/README.md#L11-L44)

### Migration Issues
Symptoms:
- Schema drift between Prisma schema and database.
- Duplicate rows or missing relations after migration.

Causes:
- Running migrations out of order.
- Manual database edits conflicting with Prisma state.

Resolutions:
- Use `npm run db:deploy` in production and `npm run db:migrate dev` in development.
- Review migration files and ensure foreign keys are respected.
- Re-seed only in controlled environments with the destructive flag.

**Section sources**
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)
- [README.md (backend):11-44](file://biryanibox-backend/README.md#L11-L44)

### Environment Variable Misconfigurations
Symptoms:
- CORS blocked requests.
- Authentication failures.
- Frontend cannot reach the API.

Causes:
- Missing or incorrect `CLIENT_URL`, `JWT_SECRET`, or `VITE_API_URL`.
- Trailing slashes or mismatched protocols.

Resolutions:
- Ensure `CLIENT_URL` includes all frontend origins without trailing slashes.
- Set `JWT_SECRET` consistently across deployments.
- Set `VITE_API_URL` in the frontend environment to point to the backend API base path.

**Updated** Enhanced URL normalization now handles various `VITE_API_URL` formats automatically:
- Trailing slashes are removed automatically
- Missing `/api` prefix is added automatically  
- Multiple origins in `CLIENT_URL` are supported via comma separation
- ERP integration domains like `https://erp.aotms.com` are pre-configured

**Section sources**
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)
- [api.js:1-8](file://biryanibox-frontend/src/services/api.js#L1-L8)
- [README.md (backend):11-44](file://biryanibox-backend/README.md#L11-L44)

### API Base URL Configuration for Different Hosting Environments
**New Section** The frontend API client now includes robust URL normalization to handle various deployment scenarios:

#### Development Environment
```bash
# .env.development
VITE_API_URL=http://localhost:5000/api
# or without /api suffix (automatically added)
VITE_API_URL=http://localhost:5000
```

#### Production Deployment
```bash
# .env.production
VITE_API_URL=https://your-domain.com/api
# or subpath deployment
VITE_API_URL=https://your-domain.com/biryanibox/api
```

#### Vercel Deployment
```bash
# Vercel environment variables
VITE_API_URL=https://your-app.vercel.app/api
```

#### Docker/Container Deployment
```bash
# docker-compose.yml or container env
VITE_API_URL=http://backend:5000/api
```

The API client automatically:
- Removes trailing slashes from the configured base URL
- Adds `/api` prefix if missing
- Normalizes URL format to match Express routes exactly
- Handles both absolute URLs and relative paths

**Section sources**
- [api.js:1-8](file://biryanibox-frontend/src/services/api.js#L1-L8)

### CORS and ERP Integration Setup
**Updated** Enhanced CORS configuration now supports ERP integrations and improved origin validation:

#### Backend CORS Configuration
The server now includes automatic origin normalization and supports ERP integration domains:

```javascript
// Pre-configured origins include:
const ALLOWED_ORIGINS = [
  'http://localhost:5173',      // Vite dev server
  'http://localhost:3000',      // Alternative dev port
  'https://biryani-box.vercel.app', // Vercel deployments
  'https://erp.aotms.com',     // ERP integration domain
  ...String(process.env.CLIENT_URL || '').split(','), // Dynamic origins
].map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);
```

#### Adding Custom Origins
To add additional origins for your deployment:

```bash
# .env file
CLIENT_URL=https://your-custom-domain.com,https://another-domain.com
```

#### ERP Integration CORS Setup
For ERP systems integrating with Biryani Box:

1. **Add ERP domain to backend**:
   ```bash
   # Add to server.js ALLOWED_ORIGINS array or use CLIENT_URL
   CLIENT_URL=https://erp.yourcompany.com
   ```

2. **Configure ERP to send proper CORS headers**:
   - Ensure ERP sends `Origin` header with requests
   - Support `OPTIONS` preflight requests
   - Include `Authorization` in allowed headers

3. **Test CORS configuration**:
   ```bash
   # Test from ERP domain
   curl -H "Origin: https://erp.yourcompany.com" \
        -H "Access-Control-Request-Method: GET" \
        -I https://your-api-domain.com/api/health
   ```

#### Troubleshooting CORS Issues
- **Check browser console** for CORS error messages
- **Verify origin matches** exactly (including protocol and port)
- **Ensure no trailing slashes** in origin URLs
- **Test with curl** to isolate browser vs server issues
- **Check server logs** for `[CORS] Blocked origin:` warnings

**Section sources**
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)

### API Errors and Debugging
Symptoms:
- Generic "Server Error" responses.
- Validation errors or duplicate key conflicts.

Causes:
- Malformed payloads.
- Unique constraint violations.
- Unhandled exceptions in route handlers.

Resolutions:
- Inspect the global error handler output for normalized messages.
- Validate input payloads and ensure required fields are present.
- Check route logs and Prisma errors for root causes.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Authentication Failures
Symptoms:
- 401 Unauthorized on protected routes.
- 403 Forbidden for role or check-in requirements.

Causes:
- Expired or invalid JWT.
- Missing `Authorization` header.
- Staff not checked in.
- Account inactive or awaiting approval.

Resolutions:
- Ensure the frontend sends `Authorization: Bearer <token>`.
- Clear stale tokens on 401 via the API client interceptor.
- Verify staff check-in flows and account status.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Frontend Build Issues
Symptoms:
- Build warnings about large chunks.
- Runtime errors related to React context or routing.

Causes:
- Splitting React core incorrectly.
- Heavy libraries bundled together.

Resolutions:
- Keep React core, ReactDOM, React Router, and Scheduler in the same chunk.
- Separate heavy UI libraries into their own chunks.
- Adjust chunk size warning limits if necessary.

**Section sources**
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)

### Monitoring and Logging Strategies
- Enable Prisma logging at warn/error levels in production.
- Log server startup, background job schedules, and errors from the global error handler.
- Track 401 events in the frontend to detect token expiration and clean state promptly.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [server.js:127-156](file://biryanibox-backend/server.js#L127-L156)
- [api.js:27-32](file://biryanibox-frontend/src/services/api.js#L27-L32)

### Diagnostic Tools and Smoke Tests
- Use the smoke test to validate critical paths after deployment or migration.
- Assert health endpoint, auth flow, menu retrieval, cart operations, checkout transaction, dashboard metrics, and domain-specific endpoints.
- Run the smoke test against the deployed base URL to catch integration issues early.

**Section sources**
- [smoke.js:1-800](file://biryanibox-backend/scripts/smoke.js#L1-L800)

### Common Error Messages, Causes, and Resolutions
- "Not authorized": Missing or invalid token. Ensure `Authorization` header is present and valid.
- "User not found": Token decoded but no matching user. Verify user existence and active status.
- "Role 'X' is not authorized": Insufficient role. Update user role or adjust route authorization.
- "Please check in to start your shift": Staff role without active check-in. Complete check-in flow.
- "Resource not found": ID does not exist. Validate IDs and handle 404 gracefully.
- "Duplicate key conflict": Unique constraint violated. Prevent duplicates at the client or handle 409.
- "Invalid response from server": Non-JSON payload. Check backend error handler and content type.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [api.js:1-578](file://biryanibox-frontend/src/services/api.js#L1-L578)

## Conclusion
This guide consolidates the most common issues and resolutions for the Biryani Box system. By validating environment configuration, ensuring proper CORS and authentication setup, leveraging the global error handler, using Prisma's connection pooling wisely, and running the smoke test suite, teams can quickly identify and resolve problems in both development and production. The included diagrams and references provide traceability to the actual implementation files.

**Updated** Recent enhancements include improved URL normalization for flexible API base URL configuration, enhanced CORS support for ERP integrations, and better debugging capabilities for cross-origin issues across different hosting environments.