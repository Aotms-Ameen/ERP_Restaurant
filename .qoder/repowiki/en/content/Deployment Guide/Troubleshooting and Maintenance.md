# Troubleshooting and Maintenance

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [smoke.js](file://biryanibox-backend/scripts/smoke.js)
- [package.json](file://biryanibox-backend/package.json)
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
This document provides operational troubleshooting and maintenance guidance for the Biryani Box application. It focuses on common deployment issues such as CORS errors, authentication failures, and database connectivity problems. It also explains health checks, smoke testing, database maintenance tasks, cache and log management, scaling considerations, load balancing configuration, disaster recovery procedures, and diagnostic workflows for production incidents.

The backend is an Express server that uses Prisma with PostgreSQL. Authentication relies on JSON Web Tokens. A comprehensive smoke test script validates core API behavior after deployments or migrations.

## Project Structure
The relevant runtime components for operations are:
- Backend entry point and middleware
- Database client configuration
- Data model definitions
- Smoke test automation
- Package scripts for deployment and database tooling

```mermaid
graph TB
Client["Browser / Mobile App"] --> Proxy["Reverse Proxy / Load Balancer"]
Proxy --> Server["Express Server<br/>server.js"]
Server --> Auth["Auth Middleware<br/>middleware/auth.js"]
Server --> Error["Error Handler<br/>middleware/errorHandler.js"]
Server --> PrismaClient["Prisma Client<br/>config/prisma.js"]
PrismaClient --> DB["PostgreSQL"]
Server --> Routes["API Routes"]
Smoke["Smoke Test<br/>scripts/smoke.js"] --> Server
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [smoke.js:1-84](file://biryanibox-backend/scripts/smoke.js#L1-L84)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components
- Health endpoint: The root route returns a simple status object used by monitoring and smoke tests.
- CORS policy: A strict allowlist plus Vercel wildcard support controls browser access.
- Authentication: JWT verification resolves users from Postgres and enforces roles and check-in rules.
- Error handling: Centralized error mapper normalizes common errors into consistent responses.
- Database client: A single Prisma instance per process logs warnings and errors.
- Schema: All models use string IDs compatible with legacy MongoDB ObjectIds during migration phases.

Key responsibilities:
- `server.js` configures CORS, body parsing, routes, background jobs, and the health endpoint.
- `auth.js` verifies tokens, attaches user context, and enforces role-based and shift-based access.
- `errorHandler.js` converts internal errors to safe HTTP responses.
- `prisma.js` manages the shared database client lifecycle and logging level.
- `schema.prisma` defines tables, relations, indexes, and naming conventions.
- `smoke.js` performs end-to-end validation of critical flows.

**Section sources**
- [server.js:14-87](file://biryanibox-backend/server.js#L14-L87)
- [auth.js:10-97](file://biryanibox-backend/middleware/auth.js#L10-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [smoke.js:78-84](file://biryanibox-backend/scripts/smoke.js#L78-L84)

## Architecture Overview
The system follows a layered architecture:
- Presentation layer: Frontend applications call the backend over HTTPS.
- API layer: Express routes handle requests, apply auth and authorization, and delegate to services.
- Persistence layer: Prisma queries run against PostgreSQL.
- Background jobs: Reservation and catering reminder schedulers run inside the server process.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant LB as "Load Balancer"
participant API as "Express API"
participant Auth as "Auth Middleware"
participant DB as "PostgreSQL"
Browser->>LB : GET /api/menu
LB->>API : Forward request
API->>DB : Read menu items
DB-->>API : Rows
API-->>Browser : JSON response
Browser->>LB : POST /api/auth/login
LB->>API : Forward request
API->>Auth : Verify credentials
Auth->>DB : Find user
DB-->>Auth : User record
Auth-->>API : Token issued
API-->>Browser : { token }
```

**Diagram sources**
- [server.js:47-87](file://biryanibox-backend/server.js#L47-L87)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Detailed Component Analysis

### CORS Configuration and Troubleshooting
CORS is enforced via an allowlist and a Vercel wildcard pattern. Requests without an Origin header are allowed for server-to-server clients. Credentials are enabled, and only specific methods and headers are permitted.

Common causes of CORS errors:
- Missing origin in the allowlist
- Trailing slash differences between configured origin and request origin
- New preview or staging domains not added to the allowlist
- Incorrect `Access-Control-Allow-Credentials` usage when cookies are involved

Resolution steps:
- Add each deployed frontend origin to the allowlist without trailing slashes.
- Ensure environment variables include additional origins if needed.
- Confirm the reverse proxy forwards the `Origin` header unchanged.
- Validate that browsers send credentials only when explicitly requested.

```mermaid
flowchart TD
Start(["Incoming Request"]) --> HasOrigin{"Has Origin header?"}
HasOrigin --> |No| AllowServer["Allow server-to-server"]
HasOrigin --> |Yes| CleanOrigin["Normalize origin"]
CleanOrigin --> InAllowlist{"In allowlist?"}
InAllowlist --> |Yes| AllowCors["Return CORS headers"]
InAllowlist --> |No| IsVercel{"Matches Vercel pattern?"}
IsVercel --> |Yes| AllowCors
IsVercel --> |No| BlockCors["Block request (no CORS headers)"]
```

**Diagram sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### Authentication Flow and Failure Diagnostics
Authentication uses JWTs. Protected routes verify the token, resolve the user from Postgres, and attach a sanitized user object. Optional protection allows guest flows while still enriching authenticated requests. Role checks and shift check-in enforcement protect staff-only endpoints.

Common authentication failures:
- Missing or malformed Authorization header
- Expired or tampered tokens
- User deleted or disabled in Postgres
- Insufficient role for protected endpoints
- Staff member not checked in

Diagnostic workflow:
- Confirm the Authorization header format is `Bearer <token>`.
- Validate the token signature using the configured secret.
- Check that the user exists and is active in Postgres.
- Verify role-based authorization for the target route.
- For staff endpoints, ensure the user has an active shift or the flag is synchronized.

```mermaid
sequenceDiagram
participant Client as "Client"
participant API as "Protected Route"
participant Auth as "protect()"
participant DB as "PostgreSQL"
Client->>API : Request with Bearer token
API->>Auth : extractToken()
Auth->>Auth : jwt.verify(token)
Auth->>DB : findUnique(id)
DB-->>Auth : User
Auth-->>API : req.user
API-->>Client : Response or 401/403
```

**Diagram sources**
- [auth.js:10-56](file://biryanibox-backend/middleware/auth.js#L10-L56)

**Section sources**
- [auth.js:10-97](file://biryanibox-backend/middleware/auth.js#L10-L97)

### Error Handling Strategy
The centralized error handler maps known error types to safe HTTP responses. Cast errors become 404, duplicate key errors become 400 with field details, and validation errors aggregate messages. Unknown errors default to 500 with a generic message.

Operational guidance:
- Log full error objects server-side; expose only safe messages to clients.
- Normalize Prisma P2025 “not found” errors to 404 across routes.
- Avoid leaking stack traces or internal identifiers in production responses.

```mermaid
flowchart TD
Err(["Unhandled Error"]) --> Type{"Error Type"}
Type --> |CastError| NotFound["404 Resource not found"]
Type --> |Duplicate Key| Conflict["400 Field already exists"]
Type --> |ValidationError| BadRequest["400 Validation errors"]
Type --> |Other| Internal["500 Server Error"]
```

**Diagram sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Database Connection and Prisma Client Lifecycle
The Prisma client is created once per process and cached globally to avoid connection pool leaks during development restarts. Logging is limited to warnings and errors in production.

Connection troubleshooting:
- Validate `DATABASE_URL` and `DIRECT_URL` environment variables.
- Ensure network access to the PostgreSQL host and correct ports.
- Check credentials, SSL settings, and firewall rules.
- Monitor connection pool exhaustion under high concurrency.
- Use Prisma Studio for interactive inspection during incidents.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

### Health Check Endpoints and Smoke Testing
Health check:
- `GET /` returns `{ message: "Biryani Box API Running", status: "ok" }`.

Smoke testing:
- The smoke script targets the base URL derived from environment variables and runs a sequence of assertions covering health, public reads, registration, login, protected reads, cart, checkout, inventory, dashboard, feedback, reviews, notifications, tables, reservations, catering, kitchen, chefs, shifts, and more.
- It asserts ID shape compatibility, data integrity, transactional behavior, and role gating.

Operational usage:
- Run the smoke test after migrations and deployments.
- Configure `SMOKE_BASE_URL` or `PORT` appropriately.
- Treat any failed assertion as a deployment blocker until resolved.

```mermaid
flowchart TD
Start(["Start Smoke Test"]) --> Health["GET /"]
Health --> PublicReads["Public Reads"]
PublicReads --> AuthFlow["Register / Login / Me"]
AuthFlow --> ProtectedReads["Protected Reads"]
ProtectedReads --> Commerce["Cart / Checkout"]
Commerce --> Inventory["Ingredients / Recipes"]
Inventory --> Dashboard["Dashboard Reports"]
Dashboard --> Feedback["Feedback / Reviews / Notifications"]
Feedback --> Tables["Tables / Reservations / Catering"]
Tables --> Kitchen["Kitchen / Chefs / Shifts"]
Kitchen --> Cleanup["Cleanup Created Records"]
Cleanup --> Report["Pass/Fail Summary"]
```

**Diagram sources**
- [smoke.js:78-84](file://biryanibox-backend/scripts/smoke.js#L78-L84)
- [smoke.js:85-844](file://biryanibox-backend/scripts/smoke.js#L85-L844)

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [smoke.js:1-84](file://biryanibox-backend/scripts/smoke.js#L1-L84)

### Background Jobs: Reservations and Catering Reminders
Two background jobs run inside the server process:
- Reservation auto-reserve job: Every five minutes, it finds confirmed reservations within a thirty-minute window and marks tables reserved, notifying waiters and managers.
- Catering reminder job: Every hour, it sends twenty-four-hour reminders for upcoming catering events to owners, managers, and chefs, and updates a guard flag to prevent duplicates.

Operational notes:
- Both jobs depend on Prisma being initialized before they run.
- Errors are logged but do not crash the server.
- Guard flags prevent duplicate notifications and re-processing.

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Dependency Analysis
Runtime dependencies relevant to operations:
- Express serves HTTP requests and mounts routes.
- CORS middleware enforces cross-origin policy.
- JSON Web Tokens authenticate users.
- Prisma Client connects to PostgreSQL.
- Utilities handle notifications and serialization.

```mermaid
graph LR
Server["server.js"] --> CORS["cors"]
Server --> Express["express"]
Server --> JWT["jsonwebtoken"]
Server --> Prisma["@prisma/client"]
Server --> Utils["utils/*"]
Server --> Routes["routes/*"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Performance Considerations
- Connection pooling: Reuse a single Prisma client per process to minimize connection overhead.
- Indexes: The schema includes targeted indexes on frequently queried columns such as status, user_id, and timestamps.
- Payload limits: JSON body size is capped at 10MB; adjust only if required by large uploads.
- Background jobs: Interval-based jobs should be monitored for drift and latency spikes.
- Query patterns: Prefer filtered lists and selective projections to reduce payload size.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

### Common Deployment Issues

#### CORS Errors
Symptoms:
- Browser console shows blocked cross-origin requests.
- Network tab shows missing `Access-Control-Allow-Origin` headers.

Diagnosis:
- Inspect the request `Origin` header.
- Compare against the configured allowlist.
- Check for trailing slashes and protocol mismatches.
- Verify reverse proxy forwarding of headers.

Remediation:
- Add the exact origin to the allowlist.
- Include preview or staging domains if applicable.
- Keep credentials usage consistent across environments.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

#### Authentication Failures
Symptoms:
- 401 Unauthorized responses.
- 403 Forbidden for role-restricted endpoints.
- Staff endpoints reject requests due to missing check-in.

Diagnosis:
- Validate Authorization header format.
- Verify JWT secret configuration.
- Confirm user existence and active status in Postgres.
- Check role assignments and shift logs.

Remediation:
- Refresh tokens when expired.
- Update user roles and permissions.
- Ensure shift check-in is recorded or synchronized.

**Section sources**
- [auth.js:10-97](file://biryanibox-backend/middleware/auth.js#L10-L97)

#### Database Connection Problems
Symptoms:
- Server fails to start or throws connection errors.
- Queries time out or return null unexpectedly.

Diagnosis:
- Validate environment variables for database URLs.
- Test connectivity from the host machine.
- Review Prisma logs for warnings and errors.
- Inspect connection pool metrics.

Remediation:
- Correct connection strings and credentials.
- Adjust timeouts and pool sizes if necessary.
- Restart the process to reset stale connections.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

### Health Checks and Smoke Testing Procedures
- Health check: Call `GET /` and assert status `200` and `status === "ok"`.
- Smoke test: Execute the smoke script after every migration or deployment.
- Environment setup: Set `SMOKE_BASE_URL` or `PORT` appropriately.
- Interpretation: Any failed assertion indicates a regression that must be fixed before release.

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [smoke.js:1-84](file://biryanibox-backend/scripts/smoke.js#L1-L84)

### Database Maintenance Tasks

#### Backup Procedures
- Schedule regular logical backups of the PostgreSQL database.
- Include schema and data snapshots.
- Store backups offsite and encrypt them.
- Validate restore procedures periodically.

[No sources needed since this section provides general guidance]

#### Migration Rollback
- Use Prisma migration commands defined in package scripts.
- Generate migrations when schema changes are introduced.
- Deploy migrations in non-production first.
- Maintain rollback plans by keeping previous migration files and tested restore points.

**Section sources**
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)

#### Performance Optimization
- Analyze slow queries using database query logs.
- Add or refine indexes based on actual query patterns.
- Use Prisma Studio to inspect table sizes and relation cardinality.
- Tune connection pool settings according to workload.

[No sources needed since this section provides general guidance]

### Cache Clearing Strategies
- Application-level caches: If caching layers are added, provide invalidation endpoints or TTL policies.
- Session stores: Rotate secrets and invalidate sessions on rotation.
- CDN caches: Purge assets after frontend builds.

[No sources needed since this section provides general guidance]

### Log Rotation and Disk Space Management
- Enable structured logging with levels and timestamps.
- Rotate logs daily or by size.
- Compress archived logs.
- Retain logs for a defined retention period.
- Monitor disk usage and alert on thresholds.

[No sources needed since this section provides general guidance]

### Scaling Considerations
- Horizontal scaling: Run multiple backend instances behind a load balancer.
- Stateless design: Store sessions and tokens externally if needed.
- Database scaling: Use read replicas for reporting workloads.
- Background jobs: Distribute jobs across workers or use a queue system.

[No sources needed since this section provides general guidance]

### Load Balancing Configuration
- Health checks: Route traffic only to healthy instances.
- Sticky sessions: Not required if stateless; otherwise configure session affinity.
- Timeouts: Align upstream timeouts with backend processing times.
- Rate limiting: Apply at the edge to protect backend resources.

[No sources needed since this section provides general guidance]

### Disaster Recovery Procedures
- Define RPO and RTO targets.
- Automate backups and test restores quarterly.
- Document failover steps for database and application tiers.
- Maintain runbooks for common failure scenarios.

[No sources needed since this section provides general guidance]

### Diagnostic Tools and Debugging Workflows
- Logs: Collect server logs, Prisma logs, and background job logs.
- Health endpoint: Use `GET /` for liveness probes.
- Smoke tests: Run automated smoke suites after changes.
- Prisma Studio: Inspect data and relationships interactively.
- Network tools: Capture request/response headers for CORS and auth debugging.

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [smoke.js:1-84](file://biryanibox-backend/scripts/smoke.js#L1-L84)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Conclusion
Effective operations for Biryani Box rely on clear health checks, rigorous smoke testing, robust CORS and authentication configurations, and disciplined database maintenance. By following the diagnostic workflows and maintenance procedures outlined here, teams can quickly identify and resolve deployment issues, maintain data integrity, and scale reliably.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Quick Reference Commands
- Start server: `npm start`
- Development mode: `npm run dev`
- Seed data: `npm run seed`
- Generate Prisma client: `npm run db:generate`
- Run migrations in development: `npm run db:migrate`
- Deploy migrations: `npm run db:deploy`
- Open Prisma Studio: `npm run db:studio`

**Section sources**
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)