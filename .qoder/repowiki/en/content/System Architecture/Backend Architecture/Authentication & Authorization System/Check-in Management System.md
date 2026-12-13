# Check-in Management System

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
This document explains the staff check-in requirement system that enforces shift tracking for manager, waiter, chef, and delivery roles. It focuses on the requireCheckIn middleware that validates whether a staff member is currently checked in before allowing access to protected endpoints. The system uses a dual validation approach:
- A fast path using the user.is_checked_in flag.
- A fallback path using an active ShiftLog record.

It also documents the check-in workflow, automatic flag synchronization, exemption logic for owners and customers, error responses, and integration with the shifts management system.

## Project Structure
The check-in enforcement lives in the backend middleware and routes layer:
- Middleware defines role-based protection and the requireCheckIn guard.
- Routes implement check-in, checkout, status queries, and active-shift listing.
- Prisma schema models User and ShiftLog, including the is_checked_in flag and active status used by the middleware.

```mermaid
graph TB
subgraph "Backend"
M["middleware/auth.js<br/>protect, authorize, requireCheckIn"]
R["routes/shifts.js<br/>checkin, checkout, status, active"]
S["prisma/schema.prisma<br/>User, ShiftLog"]
end
Client["Client App"] --> M
M --> R
R --> S
M --> S
```

**Diagram sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [shifts.js:30-232](file://biryanibox-backend/routes/shifts.js#L30-L232)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [shifts.js:30-232](file://biryanibox-backend/routes/shifts.js#L30-L232)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Core Components
- requireCheckIn middleware:
  - Exempts owner and customer roles.
  - Requires manager, waiter, chef, and delivery roles to be checked in.
  - Fast path checks user.is_checked_in.
  - Fallback checks for an active ShiftLog; if found, self-heals the flag and allows access.
  - Returns a 403 with a clear message when not checked in.

- Shifts routes:
  - POST /api/shifts/checkin creates or re-syncs an active shift and sets is_checked_in.
  - PATCH /api/shifts/:id/checkout closes a specific shift and clears the flag.
  - POST /api/shifts/checkout closes the caller’s active shift and clears the flag.
  - GET /api/shifts/my-active returns the current user’s active shift.
  - GET /api/shifts/checkin-status returns current check-in state and last timestamps.
  - GET /api/shifts/active lists all currently checked-in staff (owner/manager only).

- Data model:
  - User includes is_checked_in, last_checkin_at, last_checkout_at.
  - ShiftLog tracks per-user shifts with status active/completed and timestamps.

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shifts.js:87-232](file://biryanibox-backend/routes/shifts.js#L87-L232)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Architecture Overview
The check-in enforcement integrates authentication, authorization, and shift data:

```mermaid
sequenceDiagram
participant C as "Client"
participant E as "Express Router"
participant P as "protect"
participant A as "authorize"
participant G as "requireCheckIn"
participant DB as "Prisma (Postgres)"
C->>E : Request to protected endpoint
E->>P : Verify JWT and attach req.user
P-->>E : Continue or 401
E->>A : Role gate (if required)
A-->>E : Continue or 403
E->>G : Enforce check-in
G->>DB : Read user.is_checked_in
alt Flag true
G-->>E : Allow
else Flag false
G->>DB : Find active ShiftLog
alt Active shift exists
G->>DB : Update user.is_checked_in = true
G-->>E : Allow
else No active shift
G-->>E : 403 CHECK_IN_REQUIRED
end
end
```

**Diagram sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [shifts.js:87-232](file://biryanibox-backend/routes/shifts.js#L87-L232)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Detailed Component Analysis

### requireCheckIn Middleware
The middleware implements a two-tier check:
- Exemptions: owner and customer bypass the check entirely.
- Staff roles: manager, waiter, chef, delivery must have an active shift.
- Fast path: if user.is_checked_in is true, allow immediately.
- Fallback: if no active shift is found, deny with a 403. If an active shift exists but the flag is stale, update the flag and allow.

```mermaid
flowchart TD
Start(["Enter requireCheckIn"]) --> HasUser{"req.user present?"}
HasUser --> |No| Unauthorized["401 Not authorized"]
HasUser --> |Yes| IsOwner{"role == 'owner'?"}
IsOwner --> |Yes| Allow["next()"]
IsOwner --> |No| IsCustomer{"role == 'customer'?"}
IsCustomer --> |Yes| Allow
IsCustomer --> |No| IsStaff{"role in ['manager','waiter','chef','delivery']?"}
IsStaff --> |No| Allow
IsStaff --> |Yes| FlagTrue{"user.is_checked_in?"}
FlagTrue --> |Yes| Allow
FlagTrue --> |No| QueryActive["Find active ShiftLog for user"]
QueryActive --> Found{"Active shift found?"}
Found --> |Yes| SelfHeal["Update user.is_checked_in = true"]
SelfHeal --> Allow
Found --> |No| Deny["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Check-in Workflow
The check-in route ensures idempotency and keeps the user flag synchronized:
- If an active shift already exists, it updates the user flag and returns success.
- Otherwise, it creates a new active shift and sets the user flag and last_checkin_at timestamp.

```mermaid
sequenceDiagram
participant U as "User"
participant API as "POST /api/shifts/checkin"
participant DB as "Prisma"
U->>API : Send request (JWT)
API->>DB : Find active ShiftLog for user
alt Active shift exists
API->>DB : Update user.is_checked_in = true
API-->>U : 200 Already checked in
else No active shift
API->>DB : Create ShiftLog (status=active)
API->>DB : Update user.is_checked_in = true, last_checkin_at
API-->>U : 201 Created
end
```

**Diagram sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

### Checkout Flow
Checkout can target a specific shift or close the caller’s active shift. Both paths compute duration, mark the shift completed, and clear the user flag.

```mermaid
sequenceDiagram
participant U as "User"
participant API as "PATCH /api/shifts/ : id/checkout"
participant DB as "Prisma"
U->>API : Close shift by id
API->>DB : Load shift
alt Shift not found
API-->>U : 404 Shift not found
else Authorized
API->>DB : Update shift (check_out, duration_minutes, status=completed)
API->>DB : Update user.is_checked_in = false, last_checkout_at
API-->>U : 200 Completed
end
```

**Diagram sources**
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)

### Status and Active Shift Queries
- GET /api/shifts/my-active returns the current user’s active shift.
- GET /api/shifts/checkin-status returns is_checked_in derived from active shift presence, plus last_checkin_at and user info.
- GET /api/shifts/active lists all currently checked-in staff (owner/manager only).

```mermaid
sequenceDiagram
participant U as "User"
participant API as "GET /api/shifts/checkin-status"
participant DB as "Prisma"
U->>API : Request status
API->>DB : Find active ShiftLog for user
DB-->>API : Active row or null
API-->>U : { is_checked_in, last_checkin_at, name, role }
```

**Diagram sources**
- [shifts.js:155-177](file://biryanibox-backend/routes/shifts.js#L155-L177)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [shifts.js:155-177](file://biryanibox-backend/routes/shifts.js#L155-L177)

### Data Model Relationships
The User and ShiftLog models support the check-in enforcement:
- User has is_checked_in, last_checkin_at, last_checkout_at.
- ShiftLog has user_id, role, check_in, check_out, date, duration_minutes, notes, status, and indexes for efficient lookup.

```mermaid
erDiagram
USER {
string id PK
boolean is_checked_in
datetime last_checkin_at
datetime last_checkout_at
}
SHIFTLOG {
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
USER ||--o{ SHIFTLOG : "has many"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Dependency Analysis
The check-in system depends on:
- Authentication and authorization middleware for token verification and role gating.
- Shifts routes for creating, closing, and querying shifts.
- Prisma models for User and ShiftLog.

```mermaid
graph LR
Auth["middleware/auth.js"] --> Shifts["routes/shifts.js"]
Auth --> Schema["prisma/schema.prisma"]
Shifts --> Schema
```

**Diagram sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [shifts.js:30-232](file://biryanibox-backend/routes/shifts.js#L30-L232)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [shifts.js:30-232](file://biryanibox-backend/routes/shifts.js#L30-L232)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

## Performance Considerations
- Fast path avoids extra database reads when user.is_checked_in is true.
- Fallback query uses an indexed lookup on (user_id, status), minimizing latency.
- Self-healing updates are lightweight and occur only when needed.
- Avoid redundant writes by checking for existing active shifts during check-in.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Not authorized: Missing or invalid JWT. Ensure the Authorization header contains a valid Bearer token.
- 403 Role not authorized: The user’s role does not match the endpoint’s allowed roles.
- 403 CHECK_IN_REQUIRED: Staff role without an active shift. Call POST /api/shifts/checkin first.
- 404 Shift not found: The provided shift id does not exist or belongs to another user.
- Stale flags: If UI shows “On Shift” but API rejects, rely on the fallback which self-heals the flag when an active shift exists.

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [shifts.js:87-232](file://biryanibox-backend/routes/shifts.js#L87-L232)

## Conclusion
The check-in management system enforces shift tracking through a robust dual-validation mechanism. Owners and customers are exempt, while manager, waiter, chef, and delivery roles must be checked in. The middleware provides a fast path via the user flag and a resilient fallback using active ShiftLog records, automatically synchronizing state for consistency. The shifts routes provide complete lifecycle operations for check-in, checkout, and status queries, ensuring reliable enforcement across protected endpoints.

[No sources needed since this section summarizes without analyzing specific files]