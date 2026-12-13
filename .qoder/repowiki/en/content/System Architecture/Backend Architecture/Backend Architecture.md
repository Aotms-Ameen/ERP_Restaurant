# Backend Architecture

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [auth route](file://biryanibox-backend/routes/auth.js)
- [reservations route](file://biryanibox-backend/routes/reservations.js)
- [catering route](file://biryanibox-backend/routes/catering.js)
- [notify utility](file://biryanibox-backend/utils/notify.js)
- [Prisma schema](file://biryanibox-backend/prisma/schema.prisma)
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
This document explains the backend architecture of the Express.js server for Biryani Box. It covers server initialization, middleware configuration including CORS and JSON parsing limits, error handling, modular route organization under `/api`, Prisma integration with PostgreSQL, background job scheduling for reservations and catering reminders, and security considerations such as origin validation, request validation, and error sanitization. The goal is to make the system understandable for both technical and non-technical readers while providing concrete references to source files.

## Project Structure
The backend lives under `biryanibox-backend`. Key directories:
- `config`: Prisma client setup
- `middleware`: Shared HTTP middleware (authentication, error handling)
- `routes`: Modular Express routers organized by domain
- `services`: Business logic helpers (e.g., user service)
- `utils`: Cross-cutting utilities (notifications, serialization)
- `prisma`: Database schema and migrations

```mermaid
graph TB
A["Express App<br/>server.js"] --> B["CORS Middleware<br/>server.js"]
A --> C["JSON / URL Parsers<br/>server.js"]
A --> D["Error Handler<br/>middleware/errorHandler.js"]
A --> E["Auth Routes<br/>routes/auth.js"]
A --> F["Reservations Routes<br/>routes/reservations.js"]
A --> G["Catering Routes<br/>routes/catering.js"]
E --> H["Prisma Client<br/>config/prisma.js"]
F --> H
G --> H
H --> I["PostgreSQL via Prisma<br/>prisma/schema.prisma"]
A --> J["Background Jobs<br/>server.js"]
J --> K["Notifications Utility<br/>utils/notify.js"]
K --> H
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth route:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [reservations route:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering route:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [notify utility:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Core Components
- Server bootstrap and middleware chain
- CORS policy with dynamic origin validation
- JSON and URL body parsers with size limits
- Centralized error handler
- Authentication and authorization middleware
- Modular route organization under `/api`
- Prisma ORM client and connection management
- Background jobs for reservation auto-assignment and catering reminders
- Notification utility for fire-and-forget side effects

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [notify utility:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Architecture Overview
The server initializes environment variables, loads a single Prisma client instance, configures CORS with an allowlist plus Vercel wildcard support, parses JSON and URL bodies, mounts domain-specific routers under `/api`, registers a root health endpoint, installs the global error handler, and starts listening. On startup, two background schedulers begin:
- Reservation auto-reserve job runs every 5 minutes
- Catering reminder job runs every hour

```mermaid
sequenceDiagram
participant Client as "Client"
participant Express as "Express App"
participant CORS as "CORS Middleware"
const Parser as "Body Parsers"
const Router as "Route Handlers"
const AuthMW as "Auth Middleware"
const DB as "Prisma Client"
participant Job as "Background Jobs"
Client->>Express : HTTP Request
Express->>CORS : Validate Origin
CORS-->>Express : Allow or Block
Express->>Parser : Parse JSON/URL
Parser-->>Express : req.body
Express->>Router : Match /api/*
Router->>AuthMW : protect / authorize (optional)
AuthMW->>DB : Resolve user / role checks
Router->>DB : Read/Write data
DB-->>Router : Data
Router-->>Client : Response
Note over Job : Start on server.listen()
Job->>DB : Scan reservations / catering orders
Job->>DB : Update flags / notify staff
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Detailed Component Analysis

### Server Initialization and Middleware Chain
- Environment loading and Prisma initialization occur before app creation.
- CORS allows explicit origins from environment and code, supports credentials, specific methods, and headers, and accepts any Vercel deployment URL pattern.
- JSON parser limit is set to 10 MB; URL bodies are parsed with extended mode.
- Routers are mounted under `/api` for each domain.
- Global error handler is registered after routes.
- Server listens on port from environment or default 5000 and starts background jobs.

```mermaid
flowchart TD
Start(["Process Start"]) --> Env["Load .env"]
Env --> PrismaInit["Initialize Prisma Client"]
PrismaInit --> App["Create Express App"]
App --> CORS["Configure CORS with dynamic origin list"]
CORS --> Body["Parse JSON (10MB) and URL bodies"]
Body --> Mount["Mount /api routes"]
Mount --> Health["Register root health endpoint"]
Health --> Error["Install global error handler"]
Error --> Listen["Listen on PORT"]
Listen --> Jobs["Start reservation & catering jobs"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

### CORS Policy Enforcement
- Allowed origins include local development URLs, production Vercel URLs, and additional entries from `CLIENT_URL`.
- Origins are trimmed and trailing slashes removed.
- Requests without an `Origin` header are allowed for server-to-server calls.
- Any Vercel deployment URL matching the pattern is accepted.
- Blocked origins log a warning and return no CORS headers so browsers enforce the policy.

```mermaid
flowchart TD
Req(["Incoming Request"]) --> HasOrigin{"Has Origin?"}
HasOrigin --> |No| Allow["Allow (no browser enforcement)"]
HasOrigin --> |Yes| Clean["Normalize origin"]
Clean --> InList{"In ALLOWED_ORIGINS?"}
InList --> |Yes| Allow
InList --> |No| VercelCheck{"Matches *.vercel.app?"}
VercelCheck --> |Yes| Allow
VercelCheck --> |No| Block["Block (no CORS headers)"]
```

**Diagram sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### JSON Parsing Limits and URL Bodies
- JSON bodies are limited to 10 MB to prevent oversized payloads.
- URL-encoded bodies are parsed with extended mode for nested objects.

**Section sources**
- [server.js:44-45](file://biryanibox-backend/server.js#L44-L45)

### Error Handling Middleware
- Normalizes errors into a consistent response shape.
- Maps known error types:
  - CastError → 404
  - Duplicate key code 11000 → 400 with field name
  - Validation errors → 400 with joined messages
- Defaults to 500 for unhandled errors.

```mermaid
flowchart TD
Err(["Error thrown"]) --> Normalize["Copy message"]
Normalize --> Type{"Error type"}
Type --> |CastError| NotFound["404 Resource not found"]
Type --> |Duplicate key| Conflict["400 Field already exists"]
Type --> |ValidationError| BadInput["400 Validation errors"]
Type --> |Other| ServerErr["500 Server Error"]
NotFound --> Respond["Send JSON response"]
Conflict --> Respond
BadInput --> Respond
ServerErr --> Respond
```

**Diagram sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Authentication and Authorization Middleware
- JWT verification extracts token from `Authorization: Bearer <token>`.
- `protect` resolves the user against Postgres and attaches `req.user`.
- `optionalProtect` allows guest access when no valid token is present.
- `authorize` enforces role-based access.
- `requireCheckIn` ensures staff roles are checked in, with fallback to active shift logs and self-healing flag updates.

```mermaid
classDiagram
class AuthMiddleware {
+extractToken(req) string
+protect(req, res, next) void
+optionalProtect(req, res, next) void
+authorize(...roles)(req, res, next) void
+requireCheckIn(req, res, next) void
}
class PrismaClient {
+user.findUnique(where) User
+shiftLog.findFirst(where) ShiftLog
+user.update(where, data) User
}
AuthMiddleware --> PrismaClient : "resolves user and shifts"
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Route Organization Pattern
- All routes are mounted under `/api/<domain>` using Express routers.
- Examples:
  - `/api/auth` handles registration, OTP flows, login, password reset, session refresh, and profile retrieval.
  - `/api/reservations` provides CRUD, conflict checking, status transitions, and email notifications.
  - `/api/catering` manages orders, quotations, pricing, cancellation/completion emails, and manual reminder dispatch.

```mermaid
graph LR
API["/api"] --> Auth["/api/auth"]
API --> Res["/api/reservations"]
API --> Cat["/api/catering"]
Auth --> A1["POST /send-otp"]
Auth --> A2["POST /verify-otp"]
Auth --> A3["POST /register"]
Auth --> A4["POST /login"]
Res --> R1["GET /check-conflict"]
Res --> R2["POST /"]
Res --> R3["PATCH /:id/confirm"]
Cat --> C1["POST /"]
Cat --> C2["PATCH /:id/status"]
Cat --> C3["PATCH /:id/send-quotation"]
```

**Diagram sources**
- [auth route:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [reservations route:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering route:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

**Section sources**
- [auth route:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [reservations route:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering route:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

### Prisma ORM Integration and Schema Synchronization
- Single Prisma client instance per process, cached on `globalThis` to avoid pool leaks during development restarts.
- Logging levels differ between production and development.
- Schema defines all domains migrated from Mongoose to PostgreSQL, including users, menu items, orders, reservations, catering orders, notifications, and more.
- Id generation uses 24-character hex strings to remain compatible with legacy ObjectId values during migration phases.

```mermaid
erDiagram
USER {
string id PK
string name
string first_name
string last_name
string email UK
string phone
string password_hash
string role
boolean is_verified
boolean is_active
boolean is_approved
boolean is_checked_in
datetime created_at
datetime updated_at
}
RESERVATION {
string id PK
string customer_name
string email
string phone
datetime date
string time
int guests
string status
string table_assigned
boolean table_reserved
string quotation_message
datetime created_at
datetime updated_at
}
CATERING_ORDER {
string id PK
string customer_name
string email
string phone
string event_type
datetime event_date
string delivery_time
int guest_count
string venue
string[] menu_items
string menu_selection
string package_id
float quote_value
float budget
float total_price
string status
string notes
boolean reminder_24h_sent
datetime created_at
datetime updated_at
}
NOTIFICATION {
string id PK
string user_id FK
string type
string title
string message
boolean is_read
datetime created_at
datetime updated_at
}
USER ||--o{ NOTIFICATION : receives
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:571-656](file://biryanibox-backend/prisma/schema.prisma#L571-L656)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:571-656](file://biryanibox-backend/prisma/schema.prisma#L571-L656)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

### Background Job Scheduling
- Reservation auto-reserve job:
  - Runs every 5 minutes and once at startup.
  - Finds confirmed reservations not yet table-reserved within a 30-minute window.
  - Marks tables reserved, notifies assigned waiters and managers, and sets a guard flag to prevent re-processing.
- Catering reminder job:
  - Runs every hour and once at startup.
  - Finds catering orders scheduled for tomorrow that have not received the 24-hour reminder.
  - Notifies staff via in-app notifications and sends emails to owners, managers, and chefs.
  - Sets a guard flag to avoid duplicate reminders.

```mermaid
flowchart TD
StartJob(["Scheduler Tick"]) --> Query["Query pending records"]
Query --> Filter{"Within time window?"}
Filter --> |Yes| Action["Update DB state"]
Action --> Notify["Notify staff / send emails"]
Notify --> Mark["Set guard flag"]
Mark --> End(["Done"])
Filter --> |No| End
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

### Security Considerations
- CORS policy enforces strict origin allowlisting with Vercel wildcard support.
- Request validation:
  - Email normalization and regex validation.
  - Password length checks.
  - Role resolution prevents privilege escalation during signup.
  - Field whitelisting in routes prevents unknown fields from reaching the database.
- Error sanitization:
  - Central error handler maps internal errors to safe messages.
  - Notifications swallow failures to avoid cascading 500s on side effects.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [auth route:30-56](file://biryanibox-backend/routes/auth.js#L30-L56)
- [auth route:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [reservations route:21-41](file://biryanibox-backend/routes/reservations.js#L21-L41)
- [catering route:19-45](file://biryanibox-backend/routes/catering.js#L19-L45)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [notify utility:29-37](file://biryanibox-backend/utils/notify.js#L29-L37)

### Middleware Composition and Service Layer Separation
- Middleware composition:
  - Global CORS and body parsers run before route handlers.
  - Per-route `protect` and `authorize` enforce authentication and roles.
  - Optional auth enables guest flows where appropriate.
- Route handlers focus on request/response shaping and business rules.
- Services and utilities:
  - `userService` encapsulates hashing, OTP generation, and token signing.
  - `notify` utility centralizes notification writes and swallows errors to keep primary operations reliable.

```mermaid
sequenceDiagram
participant Client as "Client"
participant App as "Express App"
participant MW as "Auth Middleware"
participant Route as "Route Handler"
participant Service as "UserService"
participant DB as "Prisma Client"
participant Notify as "notify utility"
Client->>App : POST /api/auth/login
App->>MW : protect (optional)
MW->>DB : resolve user
DB-->>MW : user
MW-->>App : req.user
App->>Route : handle login
Route->>Service : signToken(user)
Service-->>Route : token
Route->>DB : find user by email
DB-->>Route : user
Route->>Notify : notify managers (fire-and-forget)
Notify-->>Route : { count }
Route-->>Client : { success, token, user }
```

**Diagram sources**
- [auth route:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify utility:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [auth route:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify utility:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Dependency Analysis
- Express depends on CORS, dotenv, and custom middleware.
- Routes depend on Prisma client and shared utilities.
- Background jobs depend on Prisma client and notification utility.
- Authentication middleware depends on JWT library and Prisma client.

```mermaid
graph TB
Server["server.js"] --> CORS["cors"]
Server --> Dotenv["dotenv"]
Server --> ErrorHandler["middleware/errorHandler.js"]
Server --> Routes["routes/*"]
Routes --> Prisma["config/prisma.js"]
Routes --> Notify["utils/notify.js"]
Server --> Jobs["Background Jobs"]
Jobs --> Prisma
Jobs --> Notify
Middleware["middleware/auth.js"] --> Prisma
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [notify utility:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [notify utility:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Performance Considerations
- Use a single Prisma client instance to avoid connection pool leaks.
- Keep background jobs lightweight:
  - Reservation job scans only confirmed, unprocessed reservations within a short window.
  - Catering reminder job filters by date range and guard flag to minimize queries.
- Limit JSON payload size to 10 MB to protect memory and CPU.
- Prefer indexed queries in Prisma schema for frequent filters (e.g., status, date, user_id).
- Fire-and-forget notifications swallow errors to prevent blocking critical paths.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- CORS blocked requests:
  - Verify the origin is included in `ALLOWED_ORIGINS` or matches the Vercel pattern.
  - Check console warnings for blocked origins.
- Authentication failures:
  - Ensure `Authorization: Bearer <token>` is sent.
  - Confirm the user exists and is active/approved.
  - For staff roles, ensure check-in flag or active shift log exists.
- Validation errors:
  - Check email format, password length, and required fields.
  - Review route-level field whitelists to avoid unknown fields.
- Database errors:
  - Map Prisma codes (e.g., P2025 for not found) to user-friendly messages.
  - Handle duplicate key errors gracefully.
- Background jobs:
  - Inspect logs for scheduler start and periodic runs.
  - Ensure guard flags (`table_reserved`, `reminder_24h_sent`) are set correctly.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [reservations route:21-41](file://biryanibox-backend/routes/reservations.js#L21-L41)
- [catering route:19-45](file://biryanibox-backend/routes/catering.js#L19-L45)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)

## Conclusion
The backend follows a clear separation of concerns: Express bootstraps the app, middleware enforces cross-origin and parsing policies, routes implement domain logic with robust validation, and Prisma provides type-safe database access. Background jobs automate operational tasks while guard flags prevent duplicates. Security is layered through CORS, JWT-based authentication, role-based authorization, and sanitized error responses. This structure supports scalability, maintainability, and resilience across development and production environments.

[No sources needed since this section summarizes without analyzing specific files]