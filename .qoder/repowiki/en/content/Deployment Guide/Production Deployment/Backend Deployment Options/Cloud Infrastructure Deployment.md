# Cloud Infrastructure Deployment

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [package.json](file://biryanibox-backend/package.json)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [.gitignore](file://biryanibox-backend/.gitignore)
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
This document provides production deployment guidance for the Biryani Box backend across AWS EC2/ECS, DigitalOcean droplets, and traditional Node.js hosting platforms. It covers process management with PM2, environment variables, SSL termination via Nginx, database connection pooling optimization, memory management, performance tuning, scaling strategies, load balancing, and monitoring with health checks and alerting. The backend is an Express application that uses Prisma with a Postgres database (Supabase), includes background jobs for reservations and catering reminders, and exposes a REST API under /api.

## Project Structure
The backend lives in biryanibox-backend:
- server.js: Express entry point, CORS, JSON parsing, route mounting, startup logging, and background job initialization.
- config/prisma.js: Singleton PrismaClient instance with log configuration.
- middleware/errorHandler.js: Centralized error handling for Express.
- utils/notify.js: Notification helper used by routes and background jobs.
- package.json: Scripts, dependencies, and postinstall hook for Prisma client generation.

```mermaid
graph TB
A["Express App<br/>server.js"] --> B["CORS + Body Parsing"]
A --> C["Routes<br/>/api/*"]
A --> D["Background Jobs"]
D --> E["Reservation Scheduler"]
D --> F["Catering Reminder Scheduler"]
A --> G["Error Handler<br/>middleware/errorHandler.js"]
H["Prisma Client<br/>config/prisma.js"] --> I["Postgres Database"]
A -.-> H
J["Notifications<br/>utils/notify.js"] --> I
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components
- Express server: Initializes dotenv, loads Prisma, sets up CORS, JSON parsing, mounts routes, starts background jobs, and listens on PORT from environment or default.
- Background jobs: Reservation auto-reserve scheduler runs every 5 minutes; Catering reminder scheduler runs every hour. Both use Prisma to query Postgres and send notifications.
- Error handler: Normalizes errors and returns structured JSON responses.
- Notifications: Fire-and-forget helpers that write to the notifications table without failing the caller.

Key operational notes:
- Environment variables are loaded at startup via dotenv.
- Prisma client is created once per process and reused.
- Routes are mounted under /api prefixes.
- Health endpoint exists at /.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

## Architecture Overview
The runtime architecture consists of:
- Reverse proxy (Nginx) terminating TLS and forwarding HTTP(S) to the Node app.
- Node process managed by PM2 for clustering, restarts, and logs.
- Express application serving REST APIs and running background jobs.
- Prisma client connecting to Postgres (Supabase).
- Optional external services (email via Resend) configured through environment variables.

```mermaid
graph TB
subgraph "Edge"
N["Nginx<br/>TLS Termination"]
end
subgraph "Compute"
P["PM2 Cluster<br/>Node Processes"]
E["Express App<br/>server.js"]
J1["Reservation Job"]
J2["Catering Reminder Job"]
end
subgraph "Data"
DB["Postgres<br/>Supabase"]
end
subgraph "External"
EM["Resend Email"]
end
N --> P
P --> E
E --> J1
E --> J2
E --> DB
E --> EM
```

[No sources needed since this diagram shows conceptual workflow, not actual code structure]

## Detailed Component Analysis

### Process Management with PM2
Use PM2 to run the Express app in cluster mode, enable automatic restarts, and manage logs.

Recommended PM2 ecosystem file fields:
- name: Application identifier.
- script: Entry point (server.js).
- instances: Number of workers equal to CPU cores for horizontal scaling within a single host.
- exec_mode: cluster for multi-core utilization.
- autorestart: true for crash recovery.
- max_memory_restart: set a memory threshold to trigger graceful restarts.
- kill_timeout: allow graceful shutdown before force kill.
- listen_timeout: wait for connections to drain.
- env: environment variables injected into the process.
- out_file and error_file: log destinations.
- merge_logs: combine worker logs for easier rotation.

Operational commands:
- pm2 start ecosystem.config.js
- pm2 reload ecosystem.config.js --update-env
- pm2 scale <name> <instances>
- pm2 logs <name> --lines 200
- pm2 monit

Log rotation:
- Use PM2’s built-in logrotate integration or configure OS-level logrotate for out files.
- Ensure logs directory is excluded from version control.

Environment injection:
- Provide secrets via PM2 env or system environment; do not commit .env files.

Health check:
- Expose GET / as a simple health endpoint returning status ok.
- Configure PM2 to monitor uptime and restart on failure.

Scaling:
- Increase instances horizontally on larger VMs.
- For containerized deployments, scale replicas instead of PM2 instances.

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [.gitignore:1-25](file://biryanibox-backend/.gitignore#L1-L25)

### Environment Variables Configuration
The application reads environment variables at startup:
- PORT: HTTP port for the Node process.
- NODE_ENV: Controls behavior such as logging verbosity.
- CLIENT_URL: Comma-separated list of allowed frontend origins for CORS.
- RESEND_API_KEY and RESEND_FROM: Used by the catering reminder job for email delivery.

Best practices:
- Store secrets in platform secret managers (AWS Secrets Manager, SSM Parameter Store, DigitalOcean Secrets, Docker secrets, or Kubernetes Secrets).
- Inject variables into PM2 via env blocks or system environment.
- Avoid committing .env files; ensure they are ignored by version control.

Validation and defaults:
- PORT falls back to 5000 if unset.
- NODE_ENV affects Prisma logging level.
- CLIENT_URL supports multiple origins and trims whitespace.

Security:
- Restrict CORS to known domains.
- Do not log sensitive values.

**Section sources**
- [server.js:1-45](file://biryanibox-backend/server.js#L1-L45)
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:90-104](file://biryanibox-backend/server.js#L90-L104)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [.gitignore:1-25](file://biryanibox-backend/.gitignore#L1-L25)

### SSL Certificate Setup and Nginx Reverse Proxy
Terminate TLS at Nginx and forward to the local Node process.

Nginx responsibilities:
- Listen on ports 80 and 443.
- Redirect HTTP to HTTPS.
- Serve ACME challenges for Let’s Encrypt renewal.
- Proxy_pass to http://127.0.0.1:<PORT>.
- Set secure headers (HSTS, X-Frame-Options, Content-Security-Policy).
- Enable gzip compression and caching for static assets if served directly.

SSL certificate management:
- Use Certbot to obtain and renew certificates.
- Automate renewal hooks to reload Nginx.

Proxy settings:
- Forward Host, X-Real-IP, X-Forwarded-Proto, and X-Forwarded-For headers.
- Tune proxy timeouts for long-running requests.

Example configuration references:
- Nginx site configuration for TLS termination and reverse proxy.
- Certbot renewal cron job and reload hook.

[No sources needed since this section provides general guidance]

### Database Connection Pooling Optimization
Prisma manages connection pools automatically. Optimize for production:
- Set DATABASE_URL to your Supabase connection string.
- Adjust pool size based on CPU cores and expected concurrency.
- Use connection limits appropriate for the database tier.
- Monitor active connections and slow queries.

Prisma client usage:
- Single instance per process avoids pool leaks.
- Logging levels tuned for production.

Connection best practices:
- Reuse PrismaClient across modules.
- Avoid creating clients inside request handlers.
- Close gracefully on process shutdown.

Monitoring:
- Track connection count, latency, and error rates.
- Alert on pool exhaustion or high latency.

**Section sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

### Performance Tuning and Memory Management
Node.js tuning:
- Set appropriate heap sizes using --max-old-space-size.
- Enable GC logging during troubleshooting.
- Use PM2’s max_memory_restart to prevent OOM kills.

Application tuning:
- Keep payload limits reasonable (JSON body limit already set).
- Minimize synchronous work in request handlers.
- Offload heavy tasks to background jobs or queues.

Background jobs:
- Reservation and catering reminder jobs run on intervals.
- Ensure idempotency and guards against duplicate sends.

Observability:
- Log structured messages with timestamps.
- Capture error stacks and context.
- Integrate with centralized logging.

**Section sources**
- [server.js:44-45](file://biryanibox-backend/server.js#L44-L45)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)

### Scaling Strategies and Load Balancing
Horizontal scaling:
- Run multiple PM2 instances per host, or multiple hosts behind a load balancer.
- Stateless design allows easy scaling; store sessions externally if needed.

Load balancer:
- AWS ALB/NLB or DigitalOcean Load Balancer distributes traffic across instances.
- Configure health checks to target / and return 200 when healthy.

Auto-scaling:
- Scale groups based on CPU, memory, or custom metrics.
- Use rolling updates for zero-downtime deployments.

Containerization:
- Prefer ECS/Fargate or Kubernetes for orchestration.
- Use task definitions with resource limits and health checks.

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)

### Monitoring Setup with Health Checks and Alerting
Health endpoints:
- GET / returns status ok.
- Add dedicated /healthz and /readyz endpoints if needed.

Metrics:
- Export Prometheus metrics for request rate, latency, error rate, and background job stats.
- Use OpenTelemetry for tracing across services.

Alerting:
- Alert on 5xx spikes, high latency, and failed background jobs.
- Integrate with PagerDuty, Slack, or email.

Log aggregation:
- Ship PM2 logs to ELK, Loki, or cloud-native logging.
- Correlate logs with traces and metrics.

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)

## Dependency Analysis
Runtime dependencies relevant to deployment:
- express: Web framework.
- cors: Cross-origin policy.
- dotenv: Environment variable loading.
- @prisma/client: Database client.
- resend: Email delivery used by background jobs.
- jsonwebtoken, bcryptjs: Authentication utilities.

Build-time and scripts:
- prisma generate runs postinstall to create client types.
- npm scripts include start, dev, db:migrate, db:deploy, db:generate, db:studio.

```mermaid
graph LR
PKG["package.json"] --> EXP["express"]
PKG --> COR["cors"]
PKG --> DOT["dotenv"]
PKG --> PRISMA["@prisma/client"]
PKG --> RZ["resend"]
PKG --> JWT["jsonwebtoken"]
PKG --> BC["bcryptjs"]
APP["server.js"] --> EXP
APP --> COR
APP --> DOT
APP --> PRISMA
APP --> RZ
```

**Diagram sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Performance Considerations
- Use PM2 cluster mode to utilize all CPU cores.
- Tune Node.js heap size and GC behavior for workload patterns.
- Keep database connections pooled and sized appropriately.
- Offload heavy processing to background jobs or message queues.
- Cache frequently accessed data where safe.
- Enable compression and efficient asset delivery via CDN.
- Monitor and right-size resources based on observed metrics.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- CORS failures: Verify CLIENT_URL includes exact origin without trailing slash. Check browser console for blocked origin warnings.
- Database connectivity: Validate DATABASE_URL and network access to Supabase. Confirm Prisma client initialization and pool limits.
- Background jobs not firing: Ensure process is running and intervals are set. Check logs for errors in reservation and catering reminder jobs.
- High memory usage: Set max_memory_restart in PM2 and investigate leaks with heap snapshots.
- Log rotation: Ensure PM2 logrotate or OS logrotate is configured and logs directory is excluded from version control.

Error handling:
- Centralized error handler normalizes responses and maps common errors to appropriate status codes.

Notification reliability:
- Notification writes are fire-and-forget; failures are logged without failing the caller.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [.gitignore:1-25](file://biryanibox-backend/.gitignore#L1-L25)

## Conclusion
Deploying the Biryani Box backend in production requires careful attention to process management, environment configuration, SSL termination, database pooling, and observability. PM2 provides robust process supervision and clustering, while Nginx handles TLS and reverse proxy duties. Prisma simplifies database interactions, but pool sizing and connection monitoring remain critical. Implement health checks, metrics, and alerting to maintain reliability, and scale horizontally using load balancers and auto-scaling policies.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Deployment Checklist
- Provision compute (EC2/ECS or DigitalOcean droplet).
- Install Node.js LTS and PM2.
- Configure environment variables securely.
- Generate Prisma client via postinstall.
- Apply database migrations.
- Configure Nginx with TLS and reverse proxy.
- Start PM2 with cluster mode and log rotation.
- Set up health checks and monitoring.
- Configure alerts for errors and resource thresholds.

[No sources needed since this section provides general guidance]