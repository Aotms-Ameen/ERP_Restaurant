# Server Configuration

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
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

## Introduction
This document explains the Biryani Box Express server configuration, focusing on initialization, middleware setup (including CORS with origin validation), JSON and URL parsing limits, error handling integration, environment variables via dotenv, Prisma database connection, port configuration, route mounting structure, and security considerations. It also provides common configuration scenarios and troubleshooting tips for startup issues.

## Project Structure
The backend entry point is server.js. It initializes Express, loads environment variables, connects to the database through Prisma, configures CORS and body parsers, mounts routes under /api/*, registers a global health endpoint, installs an error handler, and starts listening on a configurable port. Background jobs for reservations and catering reminders are started after the server begins listening.

```mermaid
graph TB
A["server.js<br/>Express app bootstrap"] --> B["dotenv.config()"]
A --> C["require('./config/prisma')<br/>Prisma client init"]
A --> D["CORS middleware<br/>origin validation"]
A --> E["Body parsers<br/>JSON + URL-encoded"]
A --> F["Route modules<br/>(auth, users, menu, orders, ...)"]
A --> G["Global GET '/'"]
A --> H["Error handler middleware"]
A --> I["app.listen(PORT)<br/>Start background jobs"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Core Components
- Environment loading: dotenv is configured at startup to load .env values into process.env.
- Database connection: Prisma client is required early to initialize the Postgres connection pool.
- CORS: Custom origin validation allows specific origins, supports comma-separated CLIENT_URL, and permits Vercel deployment URLs.
- Body parsing: JSON requests limited to 10MB; URL-encoded bodies enabled with extended mode.
- Routes: All API routes are mounted under /api/* prefixes.
- Error handling: Centralized error handler converts known errors to user-friendly responses.
- Port: PORT from environment or default 5000.
- Background jobs: Reservation auto-reserve and catering reminder schedulers start after the server listens.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Architecture Overview
The server follows a standard Express pipeline:
- Load env and DB client
- Apply CORS and body parsers
- Mount feature routes
- Serve a root health check
- Catch all errors centrally
- Start listeners and background tasks

```mermaid
sequenceDiagram
participant Client as "HTTP Client"
participant App as "Express App"
participant CORS as "CORS Middleware"
const Parser as "Body Parsers"
const Route as "Feature Routes"
const ErrH as "Error Handler"
const DB as "Prisma Client"
Client->>App : HTTP Request
App->>CORS : Validate Origin
CORS-->>App : Allow/Deny
App->>Parser : Parse JSON/URL
Parser-->>App : req.body
App->>Route : Dispatch by path
Route->>DB : Query/Update
DB-->>Route : Data
Route-->>Client : Response
Note over App,ErrH : If unhandled exception occurs, ErrH formats response
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Detailed Component Analysis

### Server Initialization and Startup Flow
- Loads environment variables using dotenv.
- Requires Prisma client to initialize the database connection pool.
- Creates the Express application instance.
- Configures CORS with custom origin validation.
- Enables JSON (10MB limit) and URL-encoded body parsing.
- Mounts all API routes under /api/*.
- Registers a root health endpoint returning a simple status object.
- Installs the centralized error handler.
- Starts listening on PORT (from environment or default 5000).
- After listening, starts reservation and catering reminder background jobs.

```mermaid
flowchart TD
Start(["Process Start"]) --> Env["Load .env via dotenv"]
Env --> Prisma["Initialize Prisma Client"]
Prisma --> Express["Create Express App"]
Express --> CORS["Configure CORS with origin validation"]
CORS --> Parsers["Enable JSON (10MB) and URL parsing"]
Parsers --> Routes["Mount /api/* routes"]
Routes --> Health["Register GET '/'"]
Health --> ErrH["Install error handler"]
ErrH --> Listen["Listen on PORT"]
Listen --> Jobs["Start background jobs"]
Jobs --> End(["Server Ready"])
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

### CORS Configuration and Origin Validation
- Allowed origins include local development URLs, production domains, and any additional origins provided via CLIENT_URL (comma-separated).
- Trailing slashes are normalized and empty entries filtered out.
- Requests without an Origin header (e.g., curl, Postman, server-to-server) are allowed.
- Any Vercel deployment URL is permitted to support preview deployments.
- Credentials are enabled; methods and headers are explicitly allowed.

Security considerations:
- Only explicitly listed origins are trusted; wildcard origins are not used.
- Vercel subdomains are allowed to simplify previews, but production should pin exact domains.
- Keep CLIENT_URL minimal and accurate to reduce attack surface.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### JSON and URL Parsing Limits
- JSON body size is limited to 10MB to prevent oversized payloads.
- URL-encoded bodies are parsed with extended mode for nested objects.

Operational notes:
- Adjust JSON limit if large file metadata or base64 content is expected.
- Ensure clients send correct Content-Type headers so parsers activate.

**Section sources**
- [server.js:44-45](file://biryanibox-backend/server.js#L44-L45)

### Error Handling Middleware Integration
- Centralized error handler maps common errors to friendly messages and status codes:
  - CastError → 404 Resource not found
  - Duplicate key code 11000 → 400 field already exists
  - ValidationError → 400 with concatenated messages
- Default fallback returns 500 with a generic message.

Best practices:
- Always place error handler last in middleware stack.
- Avoid leaking internal details in production responses.

**Section sources**
- [server.js:78](file://biryanibox-backend/server.js#L78)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Environment Variables and Dotenv Usage
- dotenv.config() is called before other modules that rely on process.env.
- Commonly used variables across the app include:
  - PORT: server port (default 5000)
  - NODE_ENV: controls logging verbosity in Prisma
  - CLIENT_URL: comma-separated list of allowed frontend origins
  - JWT_SECRET: used by authentication routes
  - RESEND_API_KEY, RESEND_FROM: email sending configuration
  - SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS: alternative email transport
  - DATABASE_URL: Prisma connection string (Postgres via Supabase)

Configuration guidance:
- Define DATABASE_URL for Prisma to connect to Postgres.
- Set PORT to override default 5000.
- Add production origins to CLIENT_URL; ensure no trailing slashes.
- Provide RESEND_API_KEY or SMTP_* for email features.

**Section sources**
- [server.js:3-6](file://biryanibox-backend/server.js#L3-L6)
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Database Connection Setup Through Prisma
- The Prisma client is initialized once per process and cached on globalThis to avoid connection leaks during development restarts.
- Logging levels are set based on NODE_ENV.
- The client is required early in server.js to ensure the connection pool is ready before route handlers execute.

Connection checklist:
- Ensure DATABASE_URL points to a reachable Postgres instance.
- Run migrations before starting the server.
- Verify credentials and network access to the database host.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [server.js:8-10](file://biryanibox-backend/server.js#L8-L10)

### Port Configuration
- PORT is read from environment; defaults to 5000 if not set.
- The server logs the active port upon successful listen.

Common scenarios:
- In containers or platforms like Render/Vercel Functions, set PORT accordingly.
- For local development, keep default or set to a preferred port.

**Section sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)

### Route Mounting Structure
All API routes are mounted under /api/* prefixes. To add a new route:
- Create a module in routes/ exporting an Express router.
- Register it in server.js under app.use('/api/<feature>', require('./routes/<module>')).
- Ensure the module uses express.Router() and defines its own paths.

Existing route groups include auth, users, menu, ingredients, recipes, orders, cart, checkout, reservations, catering, gift-cards, deliveries, addresses, tables, notifications, chefs, kitchen, loyalty, reviews, contact, dashboard, shifts, announcements, feedback, leaves, budget, waste, and delivery-pricing.

```mermaid
graph LR
Root["/api"] --> Auth["/api/auth"]
Root --> Users["/api/users"]
Root --> Menu["/api/menu"]
Root --> Orders["/api/orders"]
Root --> Cart["/api/cart"]
Root --> Checkout["/api/checkout"]
Root --> Reservations["/api/reservations"]
Root --> Catering["/api/catering"]
Root --> GiftCards["/api/gift-cards"]
Root --> Deliveries["/api/deliveries"]
Root --> Addresses["/api/addresses"]
Root --> Tables["/api/tables"]
Root --> Notifications["/api/notifications"]
Root --> Chefs["/api/chefs"]
Root --> Kitchen["/api/kitchen"]
Root --> Loyalty["/api/loyalty"]
Root --> Reviews["/api/reviews"]
Root --> Contact["/api/contact"]
Root --> Dashboard["/api/dashboard"]
Root --> Shifts["/api/shifts"]
Root --> Announcements["/api/announcements"]
Root --> Feedback["/api/feedback"]
Root --> Leaves["/api/leaves"]
Root --> Budget["/api/budget"]
Root --> Waste["/api/waste"]
Root --> DeliveryPricing["/api/delivery-pricing"]
```

**Diagram sources**
- [server.js:48-76](file://biryanibox-backend/server.js#L48-L76)

**Section sources**
- [server.js:48-76](file://biryanibox-backend/server.js#L48-L76)

### Security Considerations
- CORS:
  - Whitelist explicit origins; avoid wildcards.
  - Normalize and filter origins to prevent bypasses.
  - Permit only necessary methods and headers.
- Request Size Limits:
  - Enforce JSON payload limits to mitigate DoS via large bodies.
- Error Handling:
  - Centralize error formatting to avoid leaking internals.
  - Map known error codes to safe user-facing messages.
- Authentication:
  - Use strong secrets (JWT_SECRET) and secure cookie/session settings where applicable.
- Email:
  - Guard optional email features when keys are missing.

[No sources needed since this section provides general guidance]

## Dependency Analysis
Key runtime dependencies relevant to server configuration:
- express: HTTP server framework
- cors: Cross-origin request handling
- dotenv: Environment variable loading
- @prisma/client: Database client for Postgres
- jsonwebtoken, bcryptjs: Authentication utilities
- multer: File upload handling
- nodemailer, resend: Email transport options

```mermaid
graph TB
S["server.js"] --> E["express"]
S --> C["cors"]
S --> D["dotenv"]
S --> P["@prisma/client"]
S --> J["jsonwebtoken"]
S --> B["bcryptjs"]
S --> M["multer"]
S --> N["nodemailer"]
S --> R["resend"]
```

**Diagram sources**
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)
- [server.js:1-4](file://biryanibox-backend/server.js#L1-L4)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [server.js:1-4](file://biryanibox-backend/server.js#L1-L4)

## Performance Considerations
- Connection pooling: Prisma manages connection pools; ensure DATABASE_URL is optimized for your environment.
- Body parsing: 10MB JSON limit balances usability and protection against abuse.
- Background jobs: Reservation and catering reminder jobs run on intervals; tune intervals if needed.
- Logging: Prisma log level reduces noise in production.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common startup issues and resolutions:
- Missing DATABASE_URL:
  - Symptom: Prisma cannot connect; queries fail.
  - Fix: Set DATABASE_URL in .env and run migrations.
- CORS blocked:
  - Symptom: Browser blocks requests from frontend.
  - Fix: Add the exact frontend origin to CLIENT_URL or ALLOWED_ORIGINS; remove trailing slashes.
- Unexpected 404 or 400 errors:
  - Symptom: Generic messages from error handler.
  - Fix: Check route registration and input validation; inspect logs for underlying error codes.
- Port conflicts:
  - Symptom: Server fails to bind.
  - Fix: Set PORT to an available port.
- Email features not working:
  - Symptom: No emails sent.
  - Fix: Provide RESEND_API_KEY or SMTP_* variables; verify credentials.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Conclusion
The Biryani Box Express server is configured with a clear initialization sequence, strict CORS origin validation, sensible body parsing limits, centralized error handling, and robust Prisma integration. Environment variables control critical behavior such as ports, origins, and database connectivity. Routes are cleanly mounted under /api/*, making it straightforward to extend functionality. Following the security and troubleshooting guidance will help maintain a reliable and secure server configuration.