# Monitoring and Logging

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [package.json (backend)](file://biryanibox-backend/package.json)
- [package.json (frontend)](file://biryanibox-frontend/package.json)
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
This document describes monitoring and logging for the Biryani Box application across both backend and frontend. It explains error handling middleware, custom error formatting, current logging strategies, structured logging opportunities, performance monitoring setup, request tracing, database query monitoring, alerting configuration, log aggregation and retention policies, log analysis tool integration, production debugging techniques, and performance profiling approaches. The goal is to make observability actionable while keeping implementation details grounded in the existing codebase.

## Project Structure
The backend is an Express application with a global error handler, route modules, Prisma-backed data access, and background jobs. The frontend is a React application that centralizes HTTP requests through a single API client module.

```mermaid
graph TB
subgraph "Backend"
S["Express server<br/>server.js"]
EH["Error handler<br/>middleware/errorHandler.js"]
R_AUTH["Auth routes<br/>routes/auth.js"]
R_ORDERS["Orders routes<br/>routes/orders.js"]
PRISMA["Prisma client<br/>config/prisma.js"]
NOTIFY["Notification helper<br/>utils/notify.js"]
end
subgraph "Frontend"
API["API client<br/>src/services/api.js"]
end
API --> S
S --> EH
S --> R_AUTH
S --> R_ORDERS
R_AUTH --> PRISMA
R_ORDERS --> PRISMA
R_AUTH --> NOTIFY
R_ORDERS --> NOTIFY
```

**Diagram sources**
- [server.js:1-88](file://biryanibox-backend/server.js#L1-L88)
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [auth.js:100-161](file://biryanibox-backend/routes/auth.js#L100-L161)
- [orders.js:600-799](file://biryanibox-backend/routes/orders.js#L600-L799)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [notify.js:1-31](file://biryanibox-backend/utils/notify.js#L1-L31)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)

**Section sources**
- [server.js:1-88](file://biryanibox-backend/server.js#L1-L88)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)

## Core Components
- Backend error handling middleware normalizes errors into a consistent JSON response shape and maps known error types to appropriate HTTP status codes.
- Frontend API client centralizes network requests, token injection, 401 handling, and error propagation with machine-readable fields.
- Background jobs and email utilities emit console logs for operational visibility.
- Prisma client is configured with a process-wide singleton and selective log levels.

Key responsibilities:
- Error normalization and response shaping live in the error handler.
- Request lifecycle logging and tracing should be added as middleware around route registration.
- Structured logging should wrap console calls used by routes, services, and background jobs.
- Database query monitoring can leverage Prisma’s built-in log configuration.

**Section sources**
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [auth.js:100-161](file://biryanibox-backend/routes/auth.js#L100-L161)
- [orders.js:600-799](file://biryanibox-backend/routes/orders.js#L600-L799)

## Architecture Overview
The request flow starts at the Express server, passes through CORS and body parsers, reaches route handlers, performs Prisma queries, and finally returns responses. Errors bubble up to the global error handler. The frontend uses a centralized fetch wrapper that handles authentication, error mapping, and user state cleanup on 401.

```mermaid
sequenceDiagram
participant FE as "Frontend API Client"
participant BE as "Express Server"
participant RT as "Route Handler"
participant DB as "Prisma / Postgres"
participant EH as "Error Handler"
FE->>BE : "HTTP request with Authorization"
BE->>RT : "Dispatch to route"
RT->>DB : "Prisma query"
DB-->>RT : "Data or error"
RT-->>BE : "Response or throw"
alt "Error thrown"
BE->>EH : "Pass error"
EH-->>FE : "Normalized error JSON"
else "Success"
BE-->>FE : "JSON response"
end
```

**Diagram sources**
- [server.js:1-88](file://biryanibox-backend/server.js#L1-L88)
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)

## Detailed Component Analysis

### Backend Error Handling Middleware
The global error handler converts internal errors into a uniform JSON payload. It recognizes specific error names and codes to produce meaningful messages and status codes.

```mermaid
flowchart TD
Start(["Error received"]) --> Copy["Copy error properties"]
Copy --> Cast{"CastError?"}
Cast --> |Yes| NotFound["Set message 'Resource not found'<br/>status 404"]
Cast --> |No| Dup{"Duplicate key code 11000?"}
Dup --> |Yes| Conflict["Extract field<br/>message '{field} already exists'<br/>status 400"]
Dup --> |No| Val{"ValidationError?"}
Val --> |Yes| Validation["Join validation messages<br/>status 400"]
Val --> |No| Default["Use original message<br/>status 500"]
NotFound --> Respond["Send { success:false, message }"]
Conflict --> Respond
Validation --> Respond
Default --> Respond
```

**Diagram sources**
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)

Operational notes:
- All unhandled exceptions are funneled to this middleware via `app.use(errorHandler)` after routes.
- Response format includes `success` and `message`, which the frontend treats as failure when `ok` is false.

**Section sources**
- [errorHandler.js:1-22](file://biryanibox-backend/middleware/errorHandler.js#L1-L22)
- [server.js:77-78](file://biryanibox-backend/server.js#L77-L78)

### Frontend API Client Error Propagation
The frontend API client injects tokens, handles 401 globally, and enriches errors with machine-readable fields for callers.

```mermaid
flowchart TD
Req(["request(path, options)"]) --> Fetch["fetch(BASE + path)"]
Fetch --> NetErr{"Network error?"}
NetErr --> |Yes| ThrowNet["Throw 'Network error'"]
NetErr --> |No| Status401{"Status 401?"}
Status401 --> |Yes| ClearAuth["Clear token/user<br/>dispatch event"]
ClearAuth --> Throw401["Throw '401'"]
Status401 --> |No| Parse["Parse JSON"]
Parse --> Ok{"res.ok?"}
Ok --> |No| Enrich["Attach err.code and err.data"]
Ok --> |Yes| Return["Return data"]
Enrich --> ThrowErr["Throw enriched error"]
```

**Diagram sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)

Operational notes:
- 401 triggers local storage cleanup and a global event for UI components to react.
- Non-ok responses carry `code` and `data` for precise downstream handling.

**Section sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)

### Email and Notification Logging
Email delivery paths log provider selection and failures. Notifications are fire-and-forget helpers that avoid failing business operations due to notification issues.

```mermaid
flowchart TD
Send(["sendEmail({to, subject, html})"]) --> Resend{"Resend configured?"}
Resend --> |Yes| TryResend["Attempt resend"]
TryResend --> ResOk{"Success?"}
ResOk --> |Yes| Done["Return {provider:'resend'}"]
ResOk --> |No| FailResend["Record failure"]
Resend --> |No| Smtp{"SMTP configured?"}
Smtp --> |Yes| TrySmtp["Attempt SMTP"]
TrySmtp --> SmtpOk{"Success?"}
SmtpOk --> |Yes| DoneSmtp["Return {provider:'smtp'}"]
SmtpOk --> |No| FailSmtp["Record failure"]
Smtp --> |No| NoProvider{"Any failures?"}
NoProvider --> |No| Skip["Warn and return skipped"]
NoProvider --> |Yes| ThrowAll["Throw combined failures"]
```

**Diagram sources**
- [auth.js:100-161](file://biryanibox-backend/routes/auth.js#L100-L161)

Operational notes:
- Logs include provider choice and error messages.
- In development without providers, OTP values may be surfaced in logs for usability.

**Section sources**
- [auth.js:100-161](file://biryanibox-backend/routes/auth.js#L100-L161)
- [notify.js:1-31](file://biryanibox-backend/utils/notify.js#L1-L31)

### Orders Pricing Engine Fallback Logging
Order creation integrates a pricing engine and falls back to a heuristic when it fails, logging the error for diagnosis.

```mermaid
flowchart TD
Start(["Create order"]) --> CheckDelivery{"Delivery address present?"}
CheckDelivery --> |No| SkipPricing["Skip pricing"]
CheckDelivery --> |Yes| CallEngine["Call pricing engine"]
CallEngine --> EngineOk{"Engine ok?"}
EngineOk --> |Yes| UseFee["Use calculated fee"]
EngineOk --> |No| LogErr["Log pricing engine error"]
LogErr --> Fallback["Fallback fee based on distance or default"]
UseFee --> Persist["Persist order and items"]
Fallback --> Persist
SkipPricing --> Persist
```

**Diagram sources**
- [orders.js:600-799](file://biryanibox-backend/routes/orders.js#L600-L799)

**Section sources**
- [orders.js:600-799](file://biryanibox-backend/routes/orders.js#L600-L799)

### Prisma Query Logging Configuration
Prisma is initialized as a singleton per process and configured to log warnings and errors. This provides basic database query monitoring without external tools.

```mermaid
classDiagram
class PrismaClient {
+queryRaw(sql)
+log(level)
}
class Config {
+NODE_ENV
+logLevels
}
PrismaClient <.. Config : "configured via env"
```

**Diagram sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

**Section sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

## Dependency Analysis
Observability depends on a small set of runtime dependencies and environment variables.

```mermaid
graph LR
ENV["Environment Variables"] --> BE["Backend Runtime"]
BE --> LOG["Console Logs"]
BE --> PRISMA_LOG["Prisma Logs"]
BE --> EMAIL["Email Providers"]
FE["Frontend Runtime"] --> NET["Fetch Network"]
NET --> ERR["Error Propagation"]
```

**Diagram sources**
- [package.json (backend):1-35](file://biryanibox-backend/package.json#L1-L35)
- [package.json (frontend):1-27](file://biryanibox-frontend/package.json#L1-L27)

Key observations:
- Backend relies on Express, Prisma, dotenv, and optional email providers.
- Frontend uses Vite and React; no dedicated logging library is declared.
- Environment-driven behavior appears in CORS origins, email providers, and Prisma log levels.

**Section sources**
- [package.json (backend):1-35](file://biryanibox-backend/package.json#L1-L35)
- [package.json (frontend):1-27](file://biryanibox-frontend/package.json#L1-L27)

## Performance Considerations
Current logging does not include timing or request tracing. To enable performance monitoring:
- Add request duration tracking middleware around route groups.
- Record start time before parsing and end time after response emission.
- Emit structured logs including method, path, statusCode, durationMs, and userId where available.
- For database query monitoring, extend Prisma log configuration to include slow queries and consider adding a query interceptor if needed.
- For frontend performance, measure network latency and render times using standard browser APIs and report them to a metrics endpoint.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and how to diagnose them:

- Authentication failures:
  - Frontend clears tokens on 401 and dispatches a global event. Inspect local storage and network tab for 401 responses.
  - Backend routes use JWT protection; verify token presence and validity.

- Email delivery problems:
  - Logs indicate provider attempts and failures. Ensure RESEND_API_KEY or SMTP settings are configured.
  - Development mode may skip sending and surface OTPs in logs.

- Pricing engine errors:
  - Order creation logs pricing engine errors and falls back to a heuristic. Validate configuration and destination inputs.

- Database errors:
  - Prisma logs warn and error levels. Review Prisma logs for connection or query issues.

- CORS blocks:
  - Server logs blocked origins. Update allowed origins list or ensure correct deployment URLs.

**Section sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [auth.js:100-161](file://biryanibox-backend/routes/auth.js#L100-L161)
- [orders.js:600-799](file://biryanibox-backend/routes/orders.js#L600-L799)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

## Conclusion
The Biryani Box application has foundational observability through a global error handler, centralized frontend error propagation, and basic Prisma logging. Console-based logs exist across email, orders, and background jobs but are not yet structured or aggregated. To reach production-grade monitoring, introduce structured logging, request tracing, performance metrics, and alerting pipelines. These enhancements will improve diagnostics, reduce mean time to resolution, and provide actionable insights into system health.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Structured Logging Strategy
- Adopt a consistent log schema: timestamp, level, service, requestId, method, path, statusCode, durationMs, userId, and errorMessage.
- Wrap console calls in a logger utility that serializes objects safely and avoids leaking sensitive data.
- Tag logs by component (auth, orders, notifications, emails).
- Include correlation IDs propagated from frontend to backend via headers.

[No sources needed since this section provides general guidance]

### Alerting Configuration
- Define thresholds for error rates, latency percentiles, and failed email deliveries.
- Route critical alerts to on-call channels and create runbooks for common failures.
- Use environment-specific alert rules for development vs production.

[No sources needed since this section provides general guidance]

### Log Aggregation and Retention
- Ship logs to a centralized collector (e.g., filebeat/vector) and store in a searchable index.
- Apply retention policies: short-term hot storage for recent logs, long-term cold storage for compliance.
- Implement log rotation and compression to control disk usage.

[No sources needed since this section provides general guidance]

### Log Analysis Tools Integration
- Integrate dashboards for request volume, error rates, and latency distributions.
- Create alerts for anomalies such as spikes in 5xx responses or pricing engine failures.
- Correlate frontend errors with backend request traces using correlation IDs.

[No sources needed since this section provides general guidance]

### Production Debugging Techniques
- Enable verbose logging temporarily for specific endpoints during incidents.
- Use structured logs to filter by requestId and userId.
- Capture stack traces for unhandled exceptions and sanitize sensitive fields.

[No sources needed since this section provides general guidance]

### Performance Profiling Approaches
- Profile Node.js with built-in CPU profiler and heap snapshots.
- Measure request durations and identify slow routes and queries.
- Monitor Prisma query execution times and optimize heavy aggregations.

[No sources needed since this section provides general guidance]