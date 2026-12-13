# Backend Deployment Options

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [package.json](file://biryanibox-backend/package.json)
- [README.md](file://biryanibox-backend/README.md)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [smoke.js](file://biryanibox-backend/scripts/smoke.js)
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
This document provides comprehensive backend deployment guidance for the Express.js server used by the Biryani Box restaurant management system. It covers multiple hosting options, including Vercel Functions, AWS EC2/ECS, DigitalOcean droplets, and traditional Node.js hosting. It also explains process management with PM2, environment variable configuration, database connection pooling via Prisma, Docker containerization setup, health checks, logging, scaling considerations, load balancing, monitoring, migration guides between platforms, and production performance optimization techniques.

The backend is a single-process Express application that:
- Loads environment variables at startup
- Configures CORS and JSON parsing
- Mounts many route modules under /api/*
- Exposes a root health endpoint
- Starts background jobs for catering reminders and reservation processing
- Uses Prisma to connect to PostgreSQL (Supabase)

## Project Structure
The backend lives under biryanibox-backend. The entry point is server.js, which wires middleware, routes, error handling, and background jobs. Database access uses Prisma through config/prisma.js. Environment variables are loaded from .env or platform secrets. Scripts in package.json define start, development, seeding, and Prisma commands.

```mermaid
graph TB
A["Express App<br/>server.js"] --> B["CORS + JSON Parsing"]
A --> C["Route Modules<br/>routes/*.js"]
A --> D["Error Handler<br/>middleware/errorHandler.js"]
A --> E["Background Jobs<br/>catering reminder + reservations"]
C --> F["Prisma Client<br/>config/prisma.js"]
F --> G["PostgreSQL via Supabase"]
A --> H["Health Endpoint<br/>GET /"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [README.md:1-45](file://biryanibox-backend/README.md#L1-L45)

## Core Components
- Entry point and HTTP server: server.js initializes Express, loads dotenv, configures CORS, mounts routes, starts background jobs, and listens on PORT.
- Database client: config/prisma.js creates a single PrismaClient instance per process and sets logging levels based on NODE_ENV.
- Authentication middleware: middleware/auth.js verifies JWT tokens using process.env.JWT_SECRET and resolves users against Postgres.
- Health check: GET / returns a simple JSON status; smoke tests validate it.

Key responsibilities:
- Request lifecycle: parse body, apply CORS, authenticate protected routes, route to handlers, handle errors centrally.
- Background tasks: hourly catering reminders and 5-minute reservation sweeps run as setInterval timers after DB connection.
- Configuration: PORT, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLIENT_URL, RESEND_* and SMTP_* variables are consumed across routes and services.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [auth.js:1-28](file://biryanibox-backend/middleware/auth.js#L1-L28)
- [smoke.js:78-84](file://biryanibox-backend/scripts/smoke.js#L78-L84)

## Architecture Overview
The backend is a stateless HTTP service backed by a managed PostgreSQL database. It exposes REST endpoints under /api/* and runs periodic background jobs within the same process. CORS is configured to allow specific origins and Vercel preview URLs. Authentication relies on JWT. Email notifications use Resend or optional SMTP settings.

```mermaid
graph TB
subgraph "Runtime"
S["Express Server<br/>server.js"]
R["Routes<br/>routes/*.js"]
M["Auth Middleware<br/>middleware/auth.js"]
J["Background Jobs<br/>server.js"]
end
subgraph "Data"
P["Prisma Client<br/>config/prisma.js"]
DB["PostgreSQL<br/>Supabase"]
end
subgraph "External Services"
E1["Resend API"]
E2["SMTP Server"]
end
S --> R
R --> M
R --> P
P --> DB
J --> P
R --> E1
R --> E2
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [auth.js:1-28](file://biryanibox-backend/middleware/auth.js#L1-L28)

## Detailed Component Analysis

### Express Application Lifecycle and Routing
- Initialization: dotenv loads environment variables; Prisma module is required to initialize the client.
- Middleware: CORS allows configured origins and Vercel domains; JSON and URL-encoded bodies are parsed.
- Routes: Many route modules are mounted under /api/* paths.
- Error handling: Global error handler is registered last.
- Startup: Server listens on PORT and starts background jobs.

```mermaid
sequenceDiagram
participant Client as "HTTP Client"
participant App as "Express App<br/>server.js"
participant Route as "Route Module"
participant Auth as "Auth Middleware"
participant DB as "Prisma Client"
participant Job as "Background Jobs"
Client->>App : "GET /"
App-->>Client : "200 {status : 'ok'}"
Client->>App : "POST /api/auth/login"
App->>Route : "Dispatch to auth route"
Route->>Auth : "protect() if needed"
Auth->>DB : "Resolve user by JWT"
DB-->>Auth : "User record"
Auth-->>Route : "req.user"
Route-->>Client : "JSON response"
Note over App,Job : "On startup, setInterval schedules background jobs"
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-28](file://biryanibox-backend/middleware/auth.js#L1-L28)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

### Database Connection Pooling with Prisma
- Single PrismaClient instance per process avoids pool leaks during development restarts.
- Logging is set to warn/error in all environments.
- Production deployments should ensure DATABASE_URL points to a pooled connection string (for example, Supabase pooler).

```mermaid
flowchart TD
Start(["Process Start"]) --> Init["Require Prisma Client<br/>config/prisma.js"]
Init --> Cache{"global.prisma exists?"}
Cache --> |Yes| UseExisting["Reuse existing instance"]
Cache --> |No| CreateNew["Create new PrismaClient"]
CreateNew --> LogConfig["Set log level<br/>warn,error"]
UseExisting --> Ready(["Ready for queries"])
LogConfig --> Ready
```

**Diagram sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Authentication and Authorization Flow
- JWT verification uses process.env.JWT_SECRET.
- Protected routes call protect middleware to verify token and resolve user from Postgres.
- Public routes do not require authentication.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Route as "Protected Route"
participant Auth as "protect()"
participant DB as "Postgres"
Client->>Route : "Request with Authorization header"
Route->>Auth : "Extract token and verify"
Auth->>DB : "Find user by decoded.id"
DB-->>Auth : "User object"
Auth-->>Route : "Attach req.user"
Route-->>Client : "Response"
```

**Diagram sources**
- [auth.js:1-28](file://biryanibox-backend/middleware/auth.js#L1-L28)

**Section sources**
- [auth.js:1-28](file://biryanibox-backend/middleware/auth.js#L1-L28)

### Health Check and Smoke Testing
- Root endpoint GET / returns a JSON status object.
- Smoke test validates the health endpoint and other critical paths.

```mermaid
flowchart TD
Probe["Health Probe"] --> Call["GET /"]
Call --> Status{"Status 200 and ok?"}
Status --> |Yes| Healthy["Service Healthy"]
Status --> |No| Unhealthy["Service Unhealthy"]
```

**Diagram sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [smoke.js:78-84](file://biryanibox-backend/scripts/smoke.js#L78-L84)

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [smoke.js:78-84](file://biryanibox-backend/scripts/smoke.js#L78-L84)

### Background Jobs: Catering Reminders and Reservation Sweeps
- Catering reminder job runs every hour and once at startup; it queries upcoming events, notifies staff via in-app notifications, sends emails via Resend, and marks reminders sent.
- Reservation sweep runs every 5 minutes and once at startup; it finds confirmed reservations within a time window, reserves tables, notifies waiters and managers, and marks processed.

```mermaid
flowchart TD
Start(["Server Start"]) --> ScheduleCatering["Schedule catering reminder<br/>every hour + initial run"]
Start --> ScheduleReservation["Schedule reservation sweep<br/>every 5 min + initial run"]
ScheduleCatering --> LoopCatering["Loop: find upcoming events"]
LoopCatering --> NotifyStaff["Notify staff via in-app"]
NotifyStaff --> SendEmails["Send emails via Resend"]
SendEmails --> MarkSent["Mark reminder_24h_sent"]
ScheduleReservation --> LoopReservation["Loop: find upcoming reservations"]
LoopReservation --> ReserveTable["Reserve table if assigned"]
ReserveTable --> NotifyWaiter["Notify waiter"]
NotifyWaiter --> NotifyManagers["Notify managers/owner"]
NotifyManagers --> MarkProcessed["Mark table_reserved = true"]
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Dependency Analysis
- Runtime dependencies include Express, Prisma client, bcryptjs, cors, jsonwebtoken, multer, nodemailer, resend, csv-parser, express-validator, and dotenv.
- Development dependency includes nodemon.
- Scripts define start, dev, seed, and Prisma commands.

```mermaid
graph LR
PKG["package.json"] --> DEP1["express"]
PKG --> DEP2["@prisma/client"]
PKG --> DEP3["cors"]
PKG --> DEP4["jsonwebtoken"]
PKG --> DEP5["multer"]
PKG --> DEP6["nodemailer"]
PKG --> DEP7["resend"]
PKG --> DEP8["dotenv"]
PKG --> DEV["nodemon (dev)"]
```

**Diagram sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Performance Considerations
- Connection pooling: Ensure DATABASE_URL uses a pooled connection string (for example, Supabase pooler) so Prisma can reuse connections efficiently.
- Process model: For high concurrency, consider running multiple worker processes behind a reverse proxy or load balancer.
- Background jobs: Long-running intervals run inside the main process; for horizontal scaling, distribute work via queues or platform cron features.
- Body size: JSON body limit is set to 10MB; adjust only if necessary.
- Logging: Prisma logs warn/error; add structured logging for request/response metrics in production.
- Static assets: Serve static files via CDN or reverse proxy to reduce server load.
- Timeouts: Configure upstream timeouts and keep-alive settings appropriately for your hosting provider.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Health check failures: Verify GET / returns 200 and status ok. Use smoke tests to validate critical endpoints.
- CORS errors: Confirm CLIENT_URL includes the frontend origin without trailing slashes; Vercel preview domains are allowed automatically.
- Authentication errors: Ensure JWT_SECRET matches between signing and verification; confirm Authorization header format.
- Database connectivity: Validate DATABASE_URL and DIRECT_URL; ensure network access to the managed Postgres instance.
- Email delivery: If RESEND_API_KEY is missing, email sending is skipped; configure SMTP_* variables for fallback.
- Background jobs: Check console logs for scheduler messages; ensure DB connection is established before first scheduled run.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [auth.js:1-28](file://biryanibox-backend/middleware/auth.js#L1-L28)
- [smoke.js:78-84](file://biryanibox-backend/scripts/smoke.js#L78-L84)

## Conclusion
The Biryani Box backend is a straightforward Express application with robust routing, JWT-based authentication, Prisma-backed PostgreSQL access, and built-in background jobs. Deployments can target serverless functions, managed containers, or traditional VMs. Proper environment configuration, connection pooling, health checks, and monitoring are essential for reliable production operation. Migration between platforms primarily involves adjusting environment variables and process/runtime configuration while keeping code unchanged.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Platform-Specific Deployment Notes

#### Vercel Functions
- Use Vercel Functions to serve the Express app. Configure environment variables in the Vercel dashboard (PORT, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLIENT_URL, RESEND_*).
- CORS allows Vercel preview domains automatically; add production domain to CLIENT_URL.
- Background jobs may be limited by function execution time; consider moving long-running tasks to a queue or external scheduler.

[No sources needed since this section provides general guidance]

#### AWS EC2
- Launch an EC2 instance with Node.js installed.
- Install dependencies, copy code, set environment variables, and start the app with PM2.
- Place a reverse proxy (Nginx) in front of the app and configure SSL termination.
- Use CloudWatch for logs and metrics; set up alarms for CPU, memory, and disk usage.

[No sources needed since this section provides general guidance]

#### AWS ECS
- Containerize the app and push to ECR.
- Define a task definition with environment variables and resource limits.
- Run behind an Application Load Balancer; enable health checks on GET /.
- Use CloudWatch Logs and Metrics; configure autoscaling policies based on CPU/memory or request count.

[No sources needed since this section provides general guidance]

#### DigitalOcean Droplet
- Provision a Droplet with Node.js.
- Install dependencies, set environment variables, and manage the process with PM2.
- Use Nginx as a reverse proxy and Certbot for HTTPS.
- Monitor with DigitalOcean metrics and third-party APM tools.

[No sources needed since this section provides general guidance]

#### Traditional Node.js Hosting
- Use any host supporting Node.js processes.
- Set environment variables and start the app with node server.js or a process manager like PM2.
- Ensure proper logging and health checks are exposed.

[No sources needed since this section provides general guidance]

### Process Management with PM2
- Start the app with PM2 to ensure auto-restart on failure and graceful reloads.
- Use ecosystem file to define instances, environment variables, and log rotation.
- Monitor with pm2 monit and pm2 logs; integrate with centralized logging.

[No sources needed since this section provides general guidance]

### Environment Variables
- Required variables include PORT, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLIENT_URL, and optionally RESEND_* and SMTP_* for email.
- Store secrets securely in platform secret stores or environment managers.
- Avoid committing .env files to version control.

**Section sources**
- [README.md:19-26](file://biryanibox-backend/README.md#L19-L26)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

### Docker Containerization Setup
- Create a multi-stage Dockerfile to build dependencies and run the app.
- Expose PORT and set NODE_ENV=production.
- Provide environment variables via docker-compose or orchestration platform.
- Add a healthcheck that calls GET /.

[No sources needed since this section provides general guidance]

### Scaling and Load Balancing
- Scale horizontally by running multiple instances behind a load balancer.
- Use sticky sessions only if necessary; prefer stateless design.
- Tune connection pools and worker counts based on CPU and memory profiles.

[No sources needed since this section provides general guidance]

### Monitoring Setup
- Collect logs from stdout/stderr and forward to centralized logging.
- Track request latency, error rates, and throughput.
- Alert on health check failures and resource thresholds.

[No sources needed since this section provides general guidance]

### Migration Guides Between Platforms
- Code changes are minimal; focus on environment variables and runtime configuration.
- Ensure DATABASE_URL points to the correct managed Postgres instance.
- Update CORS origins for new domains.
- Reconfigure background jobs if the platform restricts long-running processes.

[No sources needed since this section provides general guidance]

### Performance Optimization Techniques
- Enable gzip compression at the reverse proxy layer.
- Use connection pooling and tune Prisma query batching where applicable.
- Cache read-heavy data at the edge or application layer when safe.
- Profile CPU and memory usage; optimize hot paths and database queries.

[No sources needed since this section provides general guidance]