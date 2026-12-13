# Middleware & Services

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
</cite>

## Update Summary
**Changes Made**
- Updated the Error Handling Middleware section to reflect Prisma-specific error codes and improved HTTP status code mapping.
- Enhanced the Troubleshooting Guide with specific Prisma error scenarios.
- Updated diagram sources to reference the corrected errorHandler.js implementation.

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
This document explains the Biryani Box backend middleware and service layer. It covers authentication and authorization middleware, error handling, user account services, delivery pricing calculations, dashboard reporting queries, and utility helpers for notifications and serialization. It also provides guidance for extending the system with new middleware, service functions, and utilities.

## Project Structure
The backend is an Express application that wires global middleware, routes, background jobs, and a centralized error handler. Business logic lives under `services`, reusable helpers under `utils`, and request/response contracts are defined by route modules.

```mermaid
graph TB
Client["Client App"] --> Server["Express Server<br/>server.js"]
Server --> CORS["CORS + JSON Parsing"]
Server --> Routes["Route Modules"]
Routes --> AuthMW["Auth Middleware<br/>middleware/auth.js"]
Routes --> ErrorMW["Error Handler<br/>middleware/errorHandler.js"]
Routes --> UserSvc["User Service<br/>services/userService.js"]
Routes --> PricingSvc["Delivery Pricing Service<br/>services/deliveryPricingService.js"]
Routes --> ReportsSvc["Dashboard Reports<br/>services/reports/dashboardReports.js"]
Routes --> Notify["Notification Utils<br/>utils/notify.js"]
Routes --> Serialize["Serialization Utils<br/>utils/serialize.js"]
Server --> Jobs["Background Jobs<br/>server.js"]
Jobs --> Prisma["Prisma / Postgres"]
PricingSvc --> Prisma
ReportsSvc --> Prisma
Notify --> Prisma
```

**Diagram sources**
- [server.js:1-78](file://biryanibox-backend/server.js#L1-L78)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [dashboardReports.js:1-382](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L382)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

**Section sources**
- [server.js:1-78](file://biryanibox-backend/server.js#L1-L78)

## Core Components
- Authentication and authorization middleware: JWT verification, optional guest mode, role checks, and staff check-in enforcement.
- Centralized error handler: normalized responses for Prisma ORM errors including unique constraint violations, record not found, and foreign key violations.
- User service: password hashing/comparison, name field resolution, OTP generation, and token signing.
- Delivery pricing service: dynamic fee calculation using Google Distance Matrix or Haversine fallback, time-based surcharges, surge multipliers, small-order fees, and free-delivery thresholds.
- Dashboard reports: raw SQL aggregation for revenue, order pipeline, top dishes, financials, staff performance, and inventory alerts.
- Utilities: fire-and-forget notification writes and Mongoose-compatible serialization helpers.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [dashboardReports.js:1-382](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L382)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

## Architecture Overview
Requests flow through Express middleware into route handlers. Protected routes use the auth middleware to attach a resolved user object. Route handlers call service functions for business logic and serialize results before responding. Background jobs run on server startup and periodically.

```mermaid
sequenceDiagram
participant C as "Client"
participant E as "Express Server"
participant A as "Auth Middleware"
participant R as "Route Handler"
participant S as "Service Layer"
participant DB as "Postgres (Prisma)"
C->>E : HTTP Request
E->>A : protect / authorize / requireCheckIn
A->>DB : Resolve user from JWT
DB-->>A : User record
A-->>R : req.user attached
R->>S : Call business function
S->>DB : Query / mutate data
DB-->>S : Result
S-->>R : Structured result
R-->>C : JSON response
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [server.js:1-78](file://biryanibox-backend/server.js#L1-L78)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)

## Detailed Component Analysis

### Authentication and Authorization Middleware
Responsibilities:
- Extract and verify JWT tokens.
- Attach a sanitized user object to requests.
- Enforce roles and check-in requirements for staff.

Key behaviors:
- `protect` returns 401 when no token, invalid token, or missing user.
- `optionalProtect` allows guests to proceed without failing on missing/invalid tokens.
- `authorize(...roles)` enforces role access.
- `requireCheckIn` ensures staff roles have an active shift or flag; owner and customer roles bypass.

```mermaid
flowchart TD
Start(["Request"]) --> Extract["Extract Bearer Token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Verify["Verify JWT and resolve user"]
Verify --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> |Yes| Attach["Attach req.user"]
Attach --> Next(["next()"])
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Error Handling Middleware
Responsibilities:
- Normalize Prisma ORM errors into consistent JSON responses.
- Map specific Prisma error codes to appropriate HTTP status codes.

Updated Prisma error mappings:
- P2002 Unique constraint violation → 409 Conflict with field-specific message.
- P2025 Record not found → 404 Resource not found.
- P2003 Foreign key violation → 400 Bad request with descriptive message.
- Default → 500 Server Error.

```mermaid
flowchart TD
Err(["Unhandled Error"]) --> Classify["Classify Prisma Error Code"]
Classify --> P2002{"P2002 Unique Constraint?"}
P2002 --> |Yes| E409["409 Conflict - Field already exists"]
P2002 --> |No| P2025{"P2025 Record Not Found?"}
P2025 --> |Yes| E404["404 Resource not found"]
P2025 --> |No| P2003{"P2003 Foreign Key Violation?"}
P2003 --> |Yes| E400FK["400 Bad Request - Referenced record missing"]
P2003 --> |No| E500["500 Server Error"]
E409 --> Respond["JSON Response"]
E404 --> Respond
E400FK --> Respond
E500 --> Respond
```

**Diagram sources**
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)

**Section sources**
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)

### User Service
Responsibilities:
- Password hashing and comparison.
- Name field normalization between `name`, `first_name`, and `last_name`.
- OTP generation with expiry.
- JWT payload signing with stable keys.

Design notes:
- Mirrors previous Mongoose pre-save behavior explicitly.
- Safe password comparison avoids 500 on malformed hashes.
- Token payload uses `id` and `role` for compatibility.

```mermaid
classDiagram
class UserService {
+hashPassword(plain) string
+matchPassword(plain, hash) boolean
+resolveNameFields(input, existing) object
+generateOtp() object
+signToken(user) string
}
```

**Diagram sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

**Section sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

### Delivery Pricing Service
Responsibilities:
- Calculate delivery fees based on distance, time windows, surge, small-order threshold, and free-delivery threshold.
- Prefer Google Distance Matrix API; fall back to Haversine estimation.
- Load or seed active pricing configuration from Postgres.

Algorithm highlights:
- Distance resolution via Google API or estimated straight-line plus road factor.
- Hard cap on maximum delivery distance.
- Base price + per-km charge + time surcharge + surge multiplier.
- Small-order fee applied below threshold; free delivery above threshold.

```mermaid
flowchart TD
Start(["calculateDeliveryPrice(destination, orderValue, timeOverride)"]) --> Config["Load pricing config"]
Config --> Dest["Build destination string"]
Dest --> ValidDest{"Destination valid?"}
ValidDest --> |No| ReturnErr["Return error: Destination required"]
ValidDest --> |Yes| Dist["Resolve distance (Google or Haversine)"]
Dist --> Cap{"Exceeds max_delivery_km?"}
Cap --> |Yes| ReturnCap["Return error with distanceKm"]
Cap --> |No| Charges["Compute base + distance charge"]
Charges --> Time["Apply peak/late-night surcharge"]
Time --> Surge["Apply surge multiplier if active"]
Surge --> Small["Add small-order fee if below threshold"]
Small --> Free{"Order value >= free_delivery_threshold?"}
Free --> |Yes| FeeZero["deliveryFee = 0"]
Free --> |No| FeeCalc["deliveryFee = round(rawFee + smallOrderFee)"]
FeeZero --> BuildResult["Build breakdown and return"]
FeeCalc --> BuildResult
```

**Diagram sources**
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

**Section sources**
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)

### Dashboard Reporting Service
Responsibilities:
- Provide aggregated analytics for revenue, orders, top dishes, financials, staff performance, and inventory alerts.
- Use parameterized raw SQL where Prisma cannot express aggregations or column-to-column comparisons.

Key outputs:
- Revenue totals and charts grouped by hour/day/month/year.
- Order pipeline counts by status.
- Top dishes and items since today.
- Financial summary including cost of goods.
- Staff performance metrics for waiters and drivers.
- Inventory alerts for low stock menu items and ingredients.

```mermaid
flowchart TD
Req(["Dashboard Request"]) --> Period["Compute date range and bucket unit"]
Period --> Queries["Run parallel report queries"]
Queries --> Revenue["Revenue totals + chart"]
Queries --> Pipeline["Order pipeline by status"]
Queries --> Cancelled["Cancelled orders count + list"]
Queries --> TopDishes["Top dishes by quantity/revenue"]
Queries --> Financials["Revenue + cost of goods"]
Queries --> Staff["Waiter/driver performance"]
Queries --> Alerts["Low stock alerts"]
Revenue --> Assemble["Assemble response shape"]
Pipeline --> Assemble
Cancelled --> Assemble
TopDishes --> Assemble
Financials --> Assemble
Staff --> Assemble
Alerts --> Assemble
Assemble --> Resp(["JSON Response"])
```

**Diagram sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-382](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L382)

**Section sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-382](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L382)

### Notification Utility
Responsibilities:
- Insert one or many notifications as side effects.
- Filter fields to match the schema and swallow failures so main operations remain unaffected.

Behavior:
- `notify(data)` inserts a single row.
- `notifyMany(rows)` bulk inserts and returns `{ count }`.
- Failures are logged and converted to safe return values.

```mermaid
flowchart TD
Start(["notify(data)"]) --> Pick["Pick allowed columns"]
Pick --> TryInsert["Try create notification"]
TryInsert --> Success{"Success?"}
Success --> |Yes| ReturnRow["Return created row"]
Success --> |No| LogSwallow["Log error and return { count: 0 }"]
```

**Diagram sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

### Serialization Utility
Responsibilities:
- Maintain Mongoose-compatible JSON contract for frontend consumers.
- Add `_id` alias for `id` fields recursively.
- Shape user objects to exclude sensitive fields.
- Fold Prisma relations back into foreign-key positions expected by legacy clients.

Key helpers:
- `withId(value)` and `withIds(value)` add `_id` aliases.
- `publicUser(user)` and `publicUsers(users)` strip password_hash and alias id.
- `foldRelations(value, relations)` maps relation keys to FK fields.

```mermaid
flowchart TD
Input["Prisma Object"] --> WithId["Add _id alias recursively"]
WithId --> Public["Strip sensitive fields"]
Public --> Fold["Fold relations to FK positions"]
Fold --> Output["Mongoose-compatible JSON"]
```

**Diagram sources**
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

**Section sources**
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

### Example Workflows

#### Creating a New Protected Route
Steps:
- Import `protect` and optionally `authorize` from the auth middleware.
- Register the route in the server's route mount list.
- Validate input, call service functions, and serialize output.

Reference paths:
- Route mounting: [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- Protect usage example: [dashboard.js:62-68](file://biryanibox-backend/routes/dashboard.js#L62-L68)
- Role check example: [users.js:65-83](file://biryanibox-backend/routes/users.js#L65-L83)

#### Implementing a Service Function
Steps:
- Place business logic in `services/`.
- Use Prisma for data access.
- Return structured results suitable for route serialization.

Reference paths:
- Pricing engine: [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- Report query example: [dashboardReports.js:28-35](file://biryanibox-backend/services/reports/dashboardReports.js#L28-L35)

#### Extending Utility Libraries
Steps:
- Add helper functions to `utils/`.
- Keep side effects isolated and fail-safe where appropriate.
- Export concise APIs for route consumption.

Reference paths:
- Notification helpers: [notify.js:39-61](file://biryanibox-backend/utils/notify.js#L39-L61)
- Serialization helpers: [serialize.js:11-28](file://biryanibox-backend/utils/serialize.js#L11-L28)

## Dependency Analysis
High-level dependencies:
- Routes depend on middleware for auth and error handling.
- Routes depend on services for business logic.
- Services depend on Prisma for Postgres access.
- Utilities provide cross-cutting concerns like notifications and serialization.

```mermaid
graph LR
Server["server.js"] --> Routes["routes/*"]
Routes --> AuthMW["middleware/auth.js"]
Routes --> ErrorMW["middleware/errorHandler.js"]
Routes --> UserSvc["services/userService.js"]
Routes --> PricingSvc["services/deliveryPricingService.js"]
Routes --> ReportsSvc["services/reports/dashboardReports.js"]
Routes --> Notify["utils/notify.js"]
Routes --> Serialize["utils/serialize.js"]
PricingSvc --> Prisma["Prisma"]
ReportsSvc --> Prisma
Notify --> Prisma
```

**Diagram sources**
- [server.js:1-78](file://biryanibox-backend/server.js#L1-L78)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [dashboardReports.js:1-382](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L382)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

**Section sources**
- [server.js:1-78](file://biryanibox-backend/server.js#L1-L78)

## Performance Considerations
- Batch notifications to reduce round-trips and avoid blocking primary operations.
- Use Prisma raw SQL for complex aggregations to minimize N+1 queries.
- Cache frequently accessed configuration rows (e.g., pricing config) at process level if needed.
- Limit large result sets with explicit limits in queries.
- Avoid heavy computation in hot paths; offload to background jobs where possible.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Unauthorized: Missing or invalid JWT; ensure Authorization header includes a valid bearer token.
- 403 Forbidden: Insufficient role or check-in requirement; confirm user role and shift status.
- 404 Resource not found: Invalid ID or deleted resource; verify IDs and existence.
- 409 Conflict: Unique constraint violation (P2002); check for duplicate records and validate input uniqueness.
- 400 Bad Request: Foreign key violation (P2003); ensure referenced records exist before creating dependent records.
- 500 Server Error: Unexpected exception; inspect logs and error handler mapping.

Prisma-specific troubleshooting:
- **P2002 Unique Constraint**: When receiving 409 responses, check the `meta.target` field to identify which column(s) caused the conflict. The error message now includes the specific field names.
- **P2025 Record Not Found**: When receiving 404 responses, verify that the requested resource exists and hasn't been deleted.
- **P2003 Foreign Key Violation**: When receiving 400 responses, ensure all referenced parent records exist before attempting to create child records.

Operational tips:
- For email OTP flows, verify provider configuration and fallback behavior.
- For delivery pricing, ensure Google Maps API key is set or rely on estimated distances.
- For dashboard reports, validate date ranges and bucket units.

**Section sources**
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [dashboardReports.js:1-382](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L382)

## Conclusion
The Biryani Box backend separates concerns cleanly: middleware handles security and errors, routes orchestrate requests, services encapsulate business logic, and utilities provide shared functionality. The design supports extensibility, robust error handling with Prisma-specific error codes, and clear data contracts for the frontend.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### How to Create New Middleware
- Define a function that accepts `(req, res, next)`.
- Perform validation, enrichment, or authorization checks.
- Return early with appropriate status codes on failure; otherwise call `next()`.
- Compose with `protect`, `authorize`, or custom guards as needed.

Reference paths:
- Auth guard pattern: [auth.js:24-56](file://biryanibox-backend/middleware/auth.js#L24-L56)
- Check-in enforcement: [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### How to Implement Service Functions
- Place logic under `services/`.
- Use Prisma for all data access.
- Return plain objects; let routes handle serialization.
- Handle edge cases and map errors to meaningful messages.

Reference paths:
- Pricing calculation: [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- Report aggregation: [dashboardReports.js:28-35](file://biryanibox-backend/services/reports/dashboardReports.js#L28-L35)

### How to Extend Utility Libraries
- Add focused helpers to `utils/`.
- Keep functions pure where possible; isolate side effects.
- Provide safe defaults and graceful degradation.

Reference paths:
- Notification insertion: [notify.js:39-61](file://biryanibox-backend/utils/notify.js#L39-L61)
- Serialization helpers: [serialize.js:11-28](file://biryanibox-backend/utils/serialize.js#L11-L28)

### How to Handle Prisma Errors in Custom Middleware
When implementing custom middleware that interacts with Prisma:
- Catch Prisma client exceptions and map them to appropriate HTTP status codes.
- Use the same error codes handled by the central error handler (P2002, P2025, P2003).
- Return consistent JSON response format with `success: false` and descriptive `message`.
- Log detailed error information for debugging while keeping user-facing messages generic.

Reference paths:
- Error code patterns: [errorHandler.js:8-20](file://biryanibox-backend/middleware/errorHandler.js#L8-L20)
- Consistent response format: [errorHandler.js:25-28](file://biryanibox-backend/middleware/errorHandler.js#L25-L28)