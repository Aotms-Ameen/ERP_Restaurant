# Staff Check-in System

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [shifts.js](file://biryanibox-backend/routes/shifts.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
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
This document explains the staff check-in requirement system that enforces shift attendance for operational roles while exempting owners and customers. The system uses a dual-check mechanism:
- A denormalized boolean flag on the user record indicating current check-in status.
- An active ShiftLog row representing an open shift.

The requireCheckIn middleware protects API endpoints by validating both sources, with self-healing logic to keep the denormalized flag consistent when an active shift exists. The POST /api/shifts/checkin endpoint creates or re-syncs the check-in state, and subsequent protected routes enforce the requirement before allowing access.

## Project Structure
The check-in enforcement spans three core areas:
- Middleware that validates authentication, authorization, and check-in requirements.
- Routes that implement check-in, checkout, and status queries.
- Database schema defining the User and ShiftLog models used by the enforcement logic.

```mermaid
graph TB
Client["Client App"] --> AuthMW["requireCheckIn middleware"]
AuthMW --> Protect["protect middleware"]
Protect --> ResolveUser["resolveUser()"]
ResolveUser --> DB["PostgreSQL"]
AuthMW --> ShiftRoutes["Shift routes"]
ShiftRoutes --> DB
DB --> User["User model"]
DB --> ShiftLog["ShiftLog model"]
```

**Diagram sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shifts.js:30-114](file://biryanibox-backend/routes/shifts.js#L30-L114)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Core Components
- requireCheckIn middleware: Enforces check-in for manager, waiter, chef, and delivery roles; exempts owner and customer; performs fast-path flag check and fallback ShiftLog lookup; self-heals the flag when an active shift is found.
- Shift routes: Provide check-in, checkout, active shift listing, and status endpoints; maintain consistency between ShiftLog rows and the User.is_checked_in flag.
- Data models: User includes is_checked_in and last_checkin_at; ShiftLog tracks per-user shifts with status active/completed.

Key responsibilities:
- Authentication and role resolution occur before requireCheckIn runs.
- requireCheckIn short-circuits for exempt roles and passes through if either the flag or an active shift proves presence.
- Shift routes write both the ShiftLog row and the User flag to ensure consistency.

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Architecture Overview
The check-in flow combines middleware protection with route-level operations:

```mermaid
sequenceDiagram
participant C as "Client"
participant R as "Express Router"
participant P as "protect middleware"
participant Q as "requireCheckIn middleware"
participant S as "Shift routes"
participant D as "PostgreSQL"
C->>R : "POST /api/shifts/checkin"
R->>P : "verify JWT"
P->>D : "resolve user by token"
D-->>P : "user"
P-->>R : "req.user"
R->>S : "handle checkin"
S->>D : "find active shift"
alt "active shift exists"
S->>D : "update user.is_checked_in = true"
S-->>C : "200 Already checked in"
else "no active shift"
S->>D : "create ShiftLog (status=active)"
S->>D : "update user.is_checked_in = true"
S-->>C : "201 Created"
end
C->>R : "Protected API call"
R->>P : "verify JWT"
P-->>R : "req.user"
R->>Q : "enforce check-in"
Q->>Q : "fast path : req.user.is_checked_in?"
alt "flag true"
Q-->>R : "next()"
else "flag false"
Q->>D : "find active ShiftLog"
alt "active shift found"
Q->>D : "self-heal : set is_checked_in = true"
Q-->>R : "next()"
else "no active shift"
Q-->>C : "403 CHECK_IN_REQUIRED"
end
end
```

**Diagram sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

## Detailed Component Analysis

### requireCheckIn Middleware
The middleware implements a layered check:
- Exemptions: owner and customer roles bypass the check entirely.
- Fast path: if the user’s is_checked_in flag is true, allow immediately.
- Fallback: query for an active ShiftLog row; if present, update the flag to true (self-heal) and allow.
- Deny: otherwise return a 403 with a clear message and code.

```mermaid
flowchart TD
Start(["Enter requireCheckIn"]) --> HasUser{"req.user present?"}
HasUser --> |No| Unauthorized["401 Not authorized"]
HasUser --> |Yes| RoleCheck{"Role exempt?"}
RoleCheck --> |owner| Allow["Allow"]
RoleCheck --> |customer| Allow
RoleCheck --> |staff| FlagCheck{"is_checked_in?"}
FlagCheck --> |Yes| Allow
FlagCheck --> |No| ActiveShift{"Active ShiftLog?"}
ActiveShift --> |Yes| Heal["Set is_checked_in = true"] --> Allow
ActiveShift --> |No| Deny["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Check-in Route: POST /api/shifts/checkin
This endpoint ensures idempotent check-in:
- If an active shift already exists, it updates the user’s is_checked_in flag and returns success without creating a duplicate shift.
- Otherwise, it creates a new ShiftLog row with status active and updates the user’s is_checked_in flag and last_checkin_at timestamp.

```mermaid
sequenceDiagram
participant U as "User"
participant R as "Router"
participant H as "checkin handler"
participant DB as "PostgreSQL"
U->>R : "POST /api/shifts/checkin"
R->>H : "protect -> handler"
H->>DB : "findFirst(active shift for user)"
alt "found"
H->>DB : "update user.is_checked_in = true"
H-->>U : "200 Already checked in"
else "not found"
H->>DB : "create ShiftLog(status=active)"
H->>DB : "update user.is_checked_in = true<br/>last_checkin_at = check_in"
H-->>U : "201 Created"
end
```

**Diagram sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

**Section sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

### Checkout and Status Endpoints
- PATCH /api/shifts/:id/checkout: Completes a specific shift, computes duration, sets status completed, and clears the user’s is_checked_in flag.
- GET /api/shifts/my-active: Returns the caller’s active shift if any.
- GET /api/shifts/checkin-status: Returns a normalized status object derived from the active ShiftLog and user fields.
- POST /api/shifts/checkout: Closes the caller’s active shift and clears the flag; returns 400 if not checked in.

These endpoints keep the denormalized flag and ShiftLog records synchronized.

**Section sources**
- [shifts.js:116-209](file://biryanibox-backend/routes/shifts.js#L116-L209)

### Data Model Relationships
The enforcement relies on two models:
- User: includes is_checked_in, last_checkin_at, last_checkout_at, and role.
- ShiftLog: links to a user via user_id, stores check_in/check_out timestamps, date, duration_minutes, notes, and status.

```mermaid
erDiagram
USER {
string id PK
string name
string email
string role
boolean is_checked_in
datetime last_checkin_at
datetime last_checkout_at
}
SHIFT_LOG {
string id PK
string user_id FK
string role
datetime check_in
datetime check_out
string date
int duration_minutes
string notes
string status
}
USER ||--o{ SHIFT_LOG : "has many"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Dependency Analysis
The check-in system depends on:
- protect middleware for JWT verification and user resolution.
- requireCheckIn middleware for attendance enforcement.
- Shift routes for state transitions and data synchronization.
- PostgreSQL for persistence of User and ShiftLog records.

```mermaid
graph LR
Protect["protect middleware"] --> Resolve["resolveUser()"]
Resolve --> Prisma["Prisma client"]
Require["requireCheckIn middleware"] --> Prisma
Shifts["Shift routes"] --> Prisma
Prisma --> DB["PostgreSQL"]
```

**Diagram sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shifts.js:1-114](file://biryanibox-backend/routes/shifts.js#L1-L114)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)

## Performance Considerations
- Fast path optimization: requireCheckIn checks the is_checked_in flag first to avoid database reads for most requests.
- Indexed queries: ShiftLog queries use an index on (user_id, status), minimizing lookup cost during fallback and route handlers.
- Idempotent check-in: Repeated calls to POST /api/shifts/checkin avoid duplicate rows and reduce unnecessary writes.
- Minimal payload: Only necessary fields are updated, reducing write amplification.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 403 CHECK_IN_REQUIRED: Occurs when the user’s is_checked_in flag is false and no active ShiftLog exists. Ensure the user has called POST /api/shifts/checkin or has an active shift row.
- UI shows “On Shift” but API rejects: Indicates a desynchronization between the flag and ShiftLog. The requireCheckIn fallback self-heals the flag when an active shift is found; verify that the active shift exists and that the fallback query succeeds.
- Duplicate shifts: The checkin handler is idempotent; repeated calls will not create duplicates. If unexpected rows exist, review manual creation endpoints and ensure only one active shift per user at a time.
- Checkout not clearing flag: Ensure PATCH /api/shifts/:id/checkout or POST /api/shifts/checkout is invoked; these endpoints set is_checked_in to false and update last_checkout_at.
- Role exemptions: Owner and customer roles bypass check-in. If a staff member is incorrectly exempted, verify their role field on the User record.

Operational tips:
- Use GET /api/shifts/checkin-status to inspect the effective check-in state returned by the server.
- Use GET /api/shifts/my-active to confirm whether an active ShiftLog row exists for the current user.
- For managers and owners, GET /api/shifts/active lists all currently active shifts across users.

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shifts.js:87-209](file://biryanibox-backend/routes/shifts.js#L87-L209)

## Conclusion
The staff check-in system enforces attendance using a robust dual-check approach:
- A fast-path boolean flag for immediate decisions.
- A fallback ShiftLog lookup that also self-heals the flag to maintain consistency.
- Clear exemptions for owner and customer roles.
- Idempotent and synchronized check-in and checkout flows.

By combining middleware protection with well-defined routes and indexed queries, the system remains reliable under normal operations and resilient during edge cases such as stale flags or missing ShiftLog rows.

[No sources needed since this section summarizes without analyzing specific files]