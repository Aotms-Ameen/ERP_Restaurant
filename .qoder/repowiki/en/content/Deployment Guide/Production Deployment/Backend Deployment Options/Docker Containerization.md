# Docker Containerization

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [package.json](file://biryanibox-backend/package.json)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [README.md](file://biryanibox-backend/README.md)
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
This document provides comprehensive Docker containerization guidance for the Biryani Box backend. It covers multi-stage Dockerfile creation for optimized production builds, environment variable management, volume mounting for persistent data, container orchestration with Docker Compose for local development and testing, health checks, logging, resource limits, security best practices, image optimization techniques, registry deployment, and Kubernetes manifests with service discovery.

The backend is an Express.js application that uses Prisma to connect to a PostgreSQL database. It exposes many REST endpoints and runs background jobs for reservations and catering reminders. The application reads configuration from environment variables and binds to a configurable port.

## Project Structure
The backend lives under biryanibox-backend. Key files relevant to containerization:
- server.js: Express entry point, CORS setup, route mounting, background job initialization, and port binding.
- package.json: Node scripts including start, dev, seed, and Prisma commands.
- config/prisma.js: Prisma client initialization and log level control based on NODE_ENV.
- prisma/schema.prisma: Data model definitions and datasource configuration reading DATABASE_URL and DIRECT_URL.
- middleware/errorHandler.js: Global error handling middleware.
- README.md: Environment variables and basic setup instructions.

```mermaid
graph TB
A["Docker Image<br/>Node + Prisma Client"] --> B["Container Process<br/>node server.js"]
B --> C["Express App<br/>Routes + Middleware"]
C --> D["Prisma Client<br/>config/prisma.js"]
D --> E["PostgreSQL<br/>DATABASE_URL / DIRECT_URL"]
B --> F["Background Jobs<br/>Reservations + Catering Reminders"]
B --> G["Environment Variables<br/>.env or runtime env"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [README.md:11-44](file://biryanibox-backend/README.md#L11-L44)

## Core Components
- Application entrypoint: server.js initializes Express, loads dotenv, sets up CORS, mounts routes, starts background jobs, and listens on PORT.
- Database layer: Prisma client configured via config/prisma.js; schema.prisma defines Postgres datasource using DATABASE_URL and DIRECT_URL.
- Scripts: package.json provides npm start (production), npm run dev (development), and Prisma commands for migration and generation.
- Error handling: middleware/errorHandler.js normalizes errors and returns consistent JSON responses.

Key environment variables used by the app:
- PORT: HTTP server port (default 5000).
- NODE_ENV: Controls Prisma logging behavior.
- DATABASE_URL: Prisma connection string for runtime queries.
- DIRECT_URL: Prisma direct connection for migrations.
- JWT_SECRET: Used by authentication middleware.
- CLIENT_URL: CORS allowed origins list.
- RESEND_API_KEY, RESEND_FROM: Email sending for announcements, feedback, and catering reminders.
- SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS: Optional SMTP settings for email fallback.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [README.md:11-44](file://biryanibox-backend/README.md#L11-L44)

## Architecture Overview
The containerized backend runs as a single Node process inside a lightweight image. It serves HTTP requests on a configurable port, connects to PostgreSQL via Prisma, and executes periodic background tasks. Configuration is injected via environment variables at runtime.

```mermaid
sequenceDiagram
participant Client as "HTTP Client"
participant Container as "Node Container"
participant Express as "Express App"
participant Routes as "Route Handlers"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
Client->>Container : HTTP request
Container->>Express : Start server on PORT
Express->>Routes : Route dispatch
Routes->>Prisma : Query / Mutation
Prisma->>DB : Execute SQL
DB-->>Prisma : Result
Prisma-->>Routes : Typed result
Routes-->>Express : JSON response
Express-->>Client : Response
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Detailed Component Analysis

### Multi-stage Dockerfile Strategy
Use a two-stage build to minimize the final image size:
- Build stage: Install dependencies, generate Prisma client, and compile assets if needed.
- Production stage: Copy only necessary artifacts and install production dependencies.

Recommended structure:
- Base images: node:20-alpine for small footprint.
- Build stage:
  - Set working directory.
  - Copy package.json and package-lock.json.
  - Run npm ci --only=production to install production dependencies.
  - Generate Prisma client with npm run db:generate.
- Production stage:
  - Create non-root user for security.
  - Copy production dependencies and application code.
  - Expose PORT.
  - Set NODE_ENV=production.
  - Use npm start as the default command.

Optimization tips:
- Use .dockerignore to exclude node_modules, logs, and unnecessary files.
- Cache dependency layers by copying package files first.
- Avoid installing devDependencies in production.
- Keep Prisma binaries minimal by generating client in the build stage.

Security tips:
- Run as non-root user.
- Pin base image versions.
- Scan images for vulnerabilities.
- Do not bake secrets into images; inject via environment variables.

### Environment Variable Management
The application reads configuration from environment variables. Provide them at runtime rather than baking them into images.

Required variables:
- PORT: Port to bind (default 5000).
- NODE_ENV: Set to production for optimized logging.
- DATABASE_URL: Prisma runtime connection string.
- DIRECT_URL: Prisma direct connection for migrations.
- JWT_SECRET: Secret for JWT verification.
- CLIENT_URL: Comma-separated list of allowed CORS origins.
- RESEND_API_KEY, RESEND_FROM: Email provider credentials.
- SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS: Optional SMTP settings.

Best practices:
- Use Docker secrets or platform secret managers for sensitive values.
- Validate required variables at startup.
- Log warnings when optional variables are missing.
- Separate per-environment configurations (dev, staging, prod).

### Volume Mounting for Persistent Data
For local development, mount volumes to persist database state and logs:
- Bind-mount a PostgreSQL data directory for persistence across container restarts.
- Optionally mount a logs directory to capture application output.

Considerations:
- Ensure the mounted directories have correct permissions.
- Use named volumes for better portability.
- Back up database volumes regularly.

### Health Check Configuration
Add a simple health endpoint to verify readiness and liveness:
- Liveness probe: Checks if the process is alive and responding.
- Readiness probe: Verifies database connectivity and Prisma client status.

Implementation approach:
- Add a GET /health endpoint returning status and uptime.
- Include a readiness check that attempts a lightweight Prisma query.
- Configure container orchestrators to use these endpoints.

### Logging Setup
Centralize logs for observability:
- Use structured logging format (JSON).
- Capture application logs and system logs.
- Integrate with external log aggregators.

Configuration:
- Set NODE_ENV=production to reduce verbose logs.
- Redirect stdout/stderr to container logs.
- Rotate logs if writing to filesystem.

### Resource Limits
Define CPU and memory limits to ensure stability:
- Set requests and limits for CPU and memory.
- Tune heap size if necessary.
- Monitor usage and adjust limits based on metrics.

### Container Security Best Practices
- Run as non-root user.
- Use minimal base images.
- Keep dependencies updated.
- Scan images for vulnerabilities.
- Restrict network access.
- Use read-only root filesystem where possible.
- Inject secrets securely.

### Image Optimization Techniques
- Multi-stage builds.
- Remove unnecessary packages.
- Use .dockerignore.
- Combine RUN commands to reduce layers.
- Leverage build cache effectively.

### Deployment to Container Registries
- Tag images with semantic versioning.
- Push to private registries for security.
- Use CI/CD pipelines to automate builds and pushes.
- Verify image integrity before deployment.

## Dependency Analysis
The backend depends on:
- Node.js runtime.
- PostgreSQL database.
- External services for email (Resend or SMTP).

```mermaid
graph TB
subgraph "Container"
A["Express Server"]
B["Prisma Client"]
C["Background Jobs"]
end
D["PostgreSQL"]
E["Email Service<br/>Resend / SMTP"]
A --> B
B --> D
A --> C
C --> B
C --> E
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Performance Considerations
- Connection pooling: Prisma manages connection pools; tune pool size based on workload.
- Background jobs: Reservation and catering reminder jobs run periodically; monitor execution time and failures.
- Request size limits: JSON body limit set to 10mb; adjust if needed.
- CORS configuration: Whitelist allowed origins; avoid overly permissive settings.
- Database indexes: Schema includes indexes for performance-critical queries.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Database connection failures: Verify DATABASE_URL and DIRECT_URL; ensure PostgreSQL is reachable.
- CORS errors: Update CLIENT_URL to include frontend origins.
- Authentication failures: Check JWT_SECRET matches between auth middleware and token issuance.
- Email delivery issues: Validate RESEND_API_KEY or SMTP settings.
- Health check failures: Ensure /health endpoint responds and database connectivity is established.

Error handling:
- Global error handler returns standardized JSON responses.
- CastError maps to 404; duplicate key errors map to 400 with field name.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Conclusion
This guide outlines how to containerize the Biryani Box backend using Docker and Docker Compose, manage environment variables, secure containers, optimize images, and deploy to registries and Kubernetes. By following these practices, you can achieve reliable, scalable, and secure deployments.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Docker Compose Example for Local Development
Compose file should define:
- Backend service:
  - Build context pointing to biryaniox-backend.
  - Environment variables for PORT, NODE_ENV, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLIENT_URL, RESEND_API_KEY, RESEND_FROM, SMTP_* (optional).
  - Volumes for persistent data and logs.
  - Healthcheck using /health endpoint.
  - Depends_on PostgreSQL service.
- PostgreSQL service:
  - Image postgres:alpine.
  - Environment variables for POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB.
  - Volumes for data persistence.

### Kubernetes Deployment Manifests and Service Discovery
Deployment:
- Define container image, ports, environment variables, resources, probes, and volume mounts.
- Use ConfigMaps and Secrets for configuration.
- Set liveness and readiness probes.

Service:
- Expose the backend via ClusterIP service.
- Use DNS-based service discovery within the cluster.

Ingress:
- Route external traffic to the service.
- Configure TLS termination.

ConfigMap and Secret examples:
- Store non-sensitive configuration in ConfigMaps.
- Store sensitive values like DATABASE_URL and JWT_SECRET in Secrets.

[No sources needed since this section provides conceptual guidance]