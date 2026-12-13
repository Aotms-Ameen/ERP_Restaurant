# Integration Patterns

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [auth-middleware.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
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
This document explains the integration patterns used across the Biryani Box system, focusing on how frontend applications communicate with the backend server over REST, how authentication and authorization are enforced, how transactional emails and in-app notifications are delivered, how background jobs schedule reminders and reservation processing, and how errors, CORS, and third-party integrations are handled. The goal is to make these patterns understandable for both technical and non-technical readers while providing precise references to the source files that implement them.

## Project Structure
The system consists of:
- A Node.js/Express backend under `biryanibox-backend` that exposes a unified `/api/*` surface.
- A React/Vite frontend under `biryanibox-frontend` that calls the backend via a centralized API client.
- Shared middleware for authentication, role checks, and error handling.
- Background job functions started at server startup for scheduling tasks such as catering reminders and reservation processing.

```mermaid
graph TB
subgraph "Frontend"
FE_API["API Client<br/>src/services/api.js"]
FE_PAGES["Pages & Components"]
end
subgraph "Backend Server"
SRV["Express App<br/>server.js"]
AUTH_RT["Auth Routes<br/>routes/auth.js"]
ORDERS_RT["Orders Routes<br/>routes/orders.js"]
RES_RT["Reservations Routes<br/>routes/reservations.js"]
CAT_RT["Catering Routes<br/>routes/catering.js"]
MW_AUTH["Auth Middleware<br/>middleware/auth.js"]
MW_ERR["Error Handler<br/>middleware/errorHandler.js"]
NOTIFY["Notification Utils<br/>utils/notify.js"]
PRISMA["Prisma / Postgres"]
end
FE_API --> SRV
FE_PAGES --> FE_API
SRV --> AUTH_RT
SRV --> ORDERS_RT
SRV --> RES_RT
SRV --> CAT_RT
AUTH_RT --> MW_AUTH
ORDERS_RT --> MW_AUTH
RES_RT --> MW_AUTH
CAT_RT --> MW_AUTH
AUTH_RT --> NOTIFY
ORDERS_RT --> NOTIFY
RES_RT --> NOTIFY
CAT_RT --> NOTIFY
AUTH_RT --> PRISMA
ORDERS_RT --> PRISMA
RES_RT --> PRISMA
CAT_RT --> PRISMA
SRV --> MW_ERR
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-15](file://biryanibox-backend/routes/auth.js#L1-L15)
- [orders.js:1-15](file://biryanibox-backend/routes/orders.js#L1-L15)
- [reservations.js:1-12](file://biryanibox-backend/routes/reservations.js#L1-L12)
- [catering.js:1-12](file://biryanibox-backend/routes/catering.js#L1-L12)
- [auth-middleware.js:1-10](file://biryanibox-backend/middleware/auth.js#L1-L10)
- [notify.js:1-10](file://biryanibox-backend/utils/notify.js#L1-L10)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)

## Core Components
- REST API layer: Express routes grouped by domain (auth, orders, reservations, catering, etc.), all mounted under `/api`.
- Authentication and authorization: JWT-based session issuance and verification, role-based access control, and staff check-in enforcement.
- Email delivery: Dual-provider strategy using Resend and SMTP fallback for OTPs, password resets, and transactional emails.
- In-app notifications: Fire-and-forget notification writes to Postgres via a utility wrapper.
- Background jobs: Scheduled tasks for catering reminders and reservation table auto-reservation.
- Error handling: Centralized error handler normalizing common database and validation errors.
- CORS configuration: Origin allowlist with Vercel deployment support.

**Section sources**
- [server.js:14-87](file://biryanibox-backend/server.js#L14-L87)
- [auth-middleware.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Architecture Overview
The frontend uses a single API client that attaches a bearer token when present and handles 401 responses by clearing local auth state. The backend validates tokens, resolves user context, enforces roles, and delegates business logic to route handlers. Transactional emails and in-app notifications are side effects that do not block primary operations. Background jobs run independently of request/response cycles.

```mermaid
sequenceDiagram
participant UI as "Frontend Pages"
participant API as "API Client<br/>api.js"
participant SRV as "Express Server<br/>server.js"
participant RT as "Route Handlers"
participant DB as "Postgres (Prisma)"
participant EMAIL as "Email Providers"
participant NOTIF as "In-App Notifications"
UI->>API : "HTTP Request (with optional token)"
API->>SRV : "POST/GET /api/*"
SRV->>RT : "Dispatch to route"
RT->>DB : "Read/Write data"
RT-->>SRV : "JSON response"
SRV-->>API : "Response"
API-->>UI : "Normalized data or error"
Note over RT,EMAIL : "Transactional email (Resend/SMTP)"
RT->>EMAIL : "send({to, subject, html})"
EMAIL-->>RT : "ack or error"
Note over RT,NOTIF : "Fire-and-forget notification"
RT->>NOTIF : "notify / notifyMany"
NOTIF-->>RT : "{ count }"
```

**Diagram sources**
- [api.js:25-69](file://biryanibox-frontend/src/services/api.js#L25-L69)
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

## Detailed Component Analysis

### REST API Communication Patterns
- Base URL and headers: The frontend defines a base URL and attaches JSON content type plus an Authorization header when a token exists.
- Global 401 handling: On 401, the client clears stored token and user, dispatches an event, and throws a normalized error. Login endpoints return the server message directly; other endpoints clear auth state.
- Cart 404 tolerance: For cart endpoints, a 404 returns empty data instead of throwing, preventing UI crashes.
- Response normalization: Helpers normalize order and ingredient shapes so components can rely on stable fields regardless of backend changes.

```mermaid
flowchart TD
Start(["Request"]) --> BuildHeaders["Attach Content-Type + Bearer Token"]
BuildHeaders --> Fetch["fetch(BASE + path)"]
Fetch --> StatusCheck{"Status OK?"}
StatusCheck --> |No 401| ClearAuth["Clear token/user + dispatch event"]
ClearAuth --> Throw401["Throw '401'"]
StatusCheck --> |No 404 & Cart| ReturnEmpty["Return { success:false, data:[] }"]
StatusCheck --> |No| ParseJSON["Parse JSON body"]
ParseJSON --> NonOK{"res.ok?"}
NonOK --> |No| ThrowErr["Throw Error with code/data"]
NonOK --> |Yes| ReturnData["Return data"]
```

**Diagram sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)

**Section sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [api.js:356-457](file://biryanibox-frontend/src/services/api.js#L356-L457)

### Authentication Flow with JWT Tokens
- Token issuance: Login and OTP verification sign a JWT containing the user id and issue it alongside a sanitized user payload.
- Token verification: The protect middleware extracts the Bearer token, verifies it, resolves the user from Postgres, and attaches a public user object to the request.
- Optional protection: Public endpoints (e.g., guest QR ordering) use optionalProtect to attach user context when available without failing requests.
- Role-based authorization: authorize(...roles) restricts access based on the resolved user role.
- Staff check-in requirement: requireCheckIn ensures staff members have an active shift before sensitive actions, with owner exemption and self-healing logic.

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant AUTH_RT as "Auth Route"
participant MW as "Auth Middleware"
participant DB as "Postgres"
FE->>AUTH_RT : "POST /api/auth/login"
AUTH_RT->>DB : "Find user by email"
DB-->>AUTH_RT : "User record"
AUTH_RT->>AUTH_RT : "Verify password"
AUTH_RT->>AUTH_RT : "signToken(user)"
AUTH_RT-->>FE : "{ success : true, token, user }"
FE->>MW : "Protected request with Bearer token"
MW->>MW : "extractToken()"
MW->>DB : "Resolve user by decoded id"
DB-->>MW : "Public user"
MW-->>FE : "req.user set, next()"
```

**Diagram sources**
- [auth.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [auth-middleware.js:16-56](file://biryanibox-backend/middleware/auth.js#L16-L56)

**Section sources**
- [auth.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [auth-middleware.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Email Notification System Using Resend and SMTP Fallback
- Provider selection: The system supports Resend and SMTP. It attempts Resend first; if configured and healthy, it delivers via Resend. Otherwise, it falls back to SMTP if configured. If neither is configured, development mode logs the skipped send and production throws an explicit error.
- OTP and password reset: OTP generation and sending are integrated into registration and password recovery flows. Reset links are emailed with expiration.
- Transactional emails: Orders, reservations, and catering flows send confirmation, quotation, completion, and cancellation emails using HTML templates.
- Catering reminder job: A background job scans tomorrow’s events and sends emails to owners, managers, and chefs, plus in-app notifications.

```mermaid
flowchart TD
Start(["sendEmail({to,subject,html})"]) --> CheckResend{"RESEND_API_KEY set?"}
CheckResend --> |Yes| TryResend["client.emails.send(...)"]
TryResend --> ResendOK{"error field?"}
ResendOK --> |No| ReturnResend["Return {provider:'resend'}"]
ResendOK --> |Yes| FailResend["Log failure"]
CheckResend --> |No| SkipResend["Skip Resend"]
FailResend --> CheckSMTP{"SMTP_HOST/USER/PASS set?"}
SkipResend --> CheckSMTP
CheckSMTP --> |Yes| TrySMTP["transport.sendMail(...)"]
TrySMTP --> SMTPOK{"success?"}
SMTPOK --> |Yes| ReturnSMTP["Return {provider:'smtp'}"]
SMTPOK --> |No| FailSMTP["Log failure"]
CheckSMTP --> |No| NoProvider{"failures.length === 0?"}
NoProvider --> |Yes| DevMode{"NODE_ENV === 'production'?"}
DevMode --> |Yes| ThrowErr["Throw 'No provider configured'"]
DevMode --> |No| LogSkip["Log skipped send"]
FailSMTP --> End(["End"])
ReturnResend --> End
ReturnSMTP --> End
LogSkip --> End
```

**Diagram sources**
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)

**Section sources**
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [auth.js:163-179](file://biryanibox-backend/routes/auth.js#L163-L179)
- [auth.js:448-497](file://biryanibox-backend/routes/auth.js#L448-L497)
- [auth.js:531-596](file://biryanibox-backend/routes/auth.js#L531-L596)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)

### File Upload Handling with Multer and Storage Management
- Multer dependency: The backend package includes Multer, indicating file upload capability is part of the system’s dependencies.
- Current usage: The analyzed routes and server setup do not show explicit Multer middleware usage in the referenced files. Any file upload feature would be implemented by adding Multer middleware to specific routes and configuring storage management accordingly.

[No sources needed since this section provides general guidance]

### Background Job Integration Patterns
- Reservation auto-reserve job: Runs every 5 minutes, finds confirmed reservations within a 30-minute window, marks tables reserved, notifies waiters and managers, and sets a guard flag to avoid reprocessing.
- Catering reminder job: Runs every hour, scans tomorrow’s pending/confirmed events, sends in-app notifications to staff, emails owners/managers/chefs, and sets a guard flag to prevent duplicate reminders.
- Startup behavior: Both jobs start once at server startup after a short delay to ensure database connectivity.

```mermaid
flowchart TD
Start(["Server Start"]) --> InitRes["startReservationJob()"]
Start --> InitCat["startCateringReminderJob()"]
InitRes --> ScheduleRes["setInterval(checkReservations, 5 min)"]
InitCat --> ScheduleCat["setInterval(checkCateringReminders, 60 min)"]
ScheduleRes --> ScanRes["Query confirmed reservations not yet table_reserved"]
ScanRes --> WithinWindow{"Within 30 min?"}
WithinWindow --> |Yes| MarkTable["Mark table reserved"]
MarkTable --> NotifyWaiter["Notify waiter + managers"]
NotifyWaiter --> SetFlagRes["Set table_reserved = true"]
WithinWindow --> |No| WaitRes["Wait next interval"]
ScheduleCat --> ScanCat["Query tomorrow's pending/confirmed events"]
ScanCat --> HasEvents{"Any events?"}
HasEvents --> |Yes| NotifyStaff["notifyMany(staff)"]
NotifyStaff --> EmailOwners["Email owners/managers"]
EmailOwners --> EmailChefs["Email chefs"]
EmailChefs --> SetFlagCat["Set reminder_24h_sent = true"]
HasEvents --> |No| WaitCat["Wait next interval"]
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)

**Section sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)

### Error Handling Strategies, Retry Mechanisms, and Logging Patterns
- Centralized error handler: Normalizes CastError, duplicate key errors, and validation errors into consistent JSON responses with status codes.
- Notification robustness: Notification writes swallow errors, log them, and return a no-op result to avoid blocking primary operations.
- Email resilience: Dual-provider strategy ensures OTPs and critical emails still deliver even if one provider fails; production explicitly throws when no provider is configured.
- Logging: Console logging is used throughout for email delivery, job execution, and failures. Errors include contextual messages for debugging.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [notify.js:29-63](file://biryanibox-backend/utils/notify.js#L29-L63)
- [auth.js:98-161](file://biryanibox-backend/routes/auth.js#L98-L161)

### CORS Configuration for Cross-Origin Requests
- Allowed origins: A configurable list includes local dev URLs, Vercel deployments, and environment-specified origins. Trailing slashes are stripped and empty entries filtered.
- Custom origin callback: Allows requests without an Origin header (server-to-server), whitelists known origins, and permits any Vercel app URL pattern.
- Credentials and methods: Enables credentials and allows standard HTTP methods and required headers.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### Rate Limiting Considerations
- Current implementation does not include explicit rate limiting middleware in the referenced files. To add rate limiting, integrate a library such as express-rate-limit and apply it globally or per-route, considering authentication endpoints and high-frequency polling (e.g., live order tracking).

[No sources needed since this section provides general guidance]

### API Versioning Strategies
- Current routing uses flat paths under `/api/*` without explicit version segments. For future evolution, consider prefixing routes with a version segment (e.g., `/api/v1/*`) and maintaining backward compatibility during migrations.

[No sources needed since this section provides general guidance]

### Third-Party Service Integrations and Configuration Requirements
- Resend: Requires `RESEND_API_KEY` and optionally `RESEND_FROM`. Used for OTPs, password resets, and transactional emails.
- SMTP: Requires `SMTP_HOST`, `SMTP_USER`, `SMTP_PASS`, and optionally `SMTP_PORT` and `SMTP_SECURE`. Acts as a fallback provider.
- Prisma/Postgres: Database connection is initialized at startup; all routes and jobs query Postgres via Prisma.

**Section sources**
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [server.js:8-10](file://biryanibox-backend/server.js#L8-L10)

## Dependency Analysis
The following diagram shows key dependencies between core modules and their interactions.

```mermaid
graph LR
SRV["server.js"] --> AUTH_RT["routes/auth.js"]
SRV --> ORDERS_RT["routes/orders.js"]
SRV --> RES_RT["routes/reservations.js"]
SRV --> CAT_RT["routes/catering.js"]
AUTH_RT --> MW_AUTH["middleware/auth.js"]
ORDERS_RT --> MW_AUTH
RES_RT --> MW_AUTH
CAT_RT --> MW_AUTH
AUTH_RT --> NOTIFY["utils/notify.js"]
ORDERS_RT --> NOTIFY
RES_RT --> NOTIFY
CAT_RT --> NOTIFY
AUTH_RT --> PRISMA["config/prisma"]
ORDERS_RT --> PRISMA
RES_RT --> PRISMA
CAT_RT --> PRISMA
SRV --> MW_ERR["middleware/errorHandler.js"]
```

**Diagram sources**
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)
- [auth.js:1-15](file://biryanibox-backend/routes/auth.js#L1-L15)
- [orders.js:1-15](file://biryanibox-backend/routes/orders.js#L1-L15)
- [reservations.js:1-12](file://biryanibox-backend/routes/reservations.js#L1-L12)
- [catering.js:1-12](file://biryanibox-backend/routes/catering.js#L1-L12)
- [auth-middleware.js:1-10](file://biryanibox-backend/middleware/auth.js#L1-L10)
- [notify.js:1-10](file://biryanibox-backend/utils/notify.js#L1-L10)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

**Section sources**
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)

## Performance Considerations
- Batch queries: Order history and live endpoints batch-fetch related records (items, deliveries) to reduce round trips.
- Guard flags: Background jobs use guard flags (`table_reserved`, `reminder_24h_sent`) to avoid duplicate work.
- Notification fire-and-forget: Notification writes do not block primary operations, improving responsiveness.
- JSON body limit: The server sets a 10mb JSON limit; adjust as needed for large payloads.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- 401 Unauthorized: Frontend clears token and user; verify JWT secret and token expiry. Ensure protected routes use `protect` middleware.
- Duplicate key errors: Centralized handler maps database duplicate key codes to user-friendly messages.
- Validation errors: Centralized handler aggregates validation messages.
- Email delivery failures: Check `RESEND_API_KEY` and `RESEND_FROM`; verify SMTP settings if using fallback. Development logs skipped sends; production throws when no provider is configured.
- CORS blocked: Confirm the browser origin is in the allowed list or matches the Vercel pattern. Check `CLIENT_URL` environment variable.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:98-161](file://biryanibox-backend/routes/auth.js#L98-L161)
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

## Conclusion
Biryani Box integrates frontend and backend through a clean REST API with JWT-based authentication, role-based authorization, and robust error handling. Transactional emails leverage a dual-provider strategy for reliability, while in-app notifications provide immediate operational feedback. Background jobs automate catering reminders and reservation processing. CORS is explicitly configured for cross-origin requests. Future enhancements may include explicit API versioning, rate limiting, and Multer-based file uploads where needed.