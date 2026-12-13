# Authentication & Authorization

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [authRoutes.js](file://biryanibox-backend/routes/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [usersRoutes.js](file://biryanibox-backend/routes/users.js)
- [shiftsRoutes.js](file://biryanibox-backend/routes/shifts.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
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
This document explains the Biryani Box authentication and authorization system. It covers JWT-based login, token generation and verification, role-based access control for customer, waiter, chef, manager, owner, and delivery roles, staff check-in enforcement, password hashing with bcrypt, session management on both server and client, and examples of protected routes and custom middleware usage across the API.

## Project Structure
The authentication and authorization logic spans backend middleware, auth routes, user services, and frontend context and routing components:

```mermaid
graph TB
subgraph "Frontend"
FR["ProtectedRoute.jsx"]
AC["AuthContext.jsx"]
FA["api.js"]
end
subgraph "Backend"
MW["middleware/auth.js"]
AR["routes/auth.js"]
US["services/userService.js"]
UR["routes/users.js"]
SR["routes/shifts.js"]
DB[("Postgres via Prisma")]
end
FR --> AC
AC --> FA
FA --> AR
AR --> US
AR --> MW
UR --> MW
SR --> MW
MW --> DB
AR --> DB
UR --> DB
SR --> DB
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [authRoutes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [usersRoutes.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shiftsRoutes.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [authRoutes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [usersRoutes.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shiftsRoutes.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

## Core Components
- JWT middleware: verifies tokens, resolves users, enforces roles, and checks shift status.
- Auth routes: handle registration (with OTP), login, logout, profile, refresh, and password reset flows.
- User service: bcrypt hashing, password comparison, OTP generation, and JWT signing.
- Frontend session: stores token and user, validates session on load, and guards routes by role.
- Shifts integration: requires staff to be checked in before accessing protected operations.

Key responsibilities:
- Token lifecycle: sign at login/verify, verify on every protected request, refresh when needed.
- RBAC: route-level role checks and fine-grained permission helpers.
- Check-in gate: ensure active shift or flag is present for staff roles.
- Security: bcrypt hashing, safe comparisons, email OTP, and token expiry.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [authRoutes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Architecture Overview
The system uses stateless JWTs signed by the backend and verified per request. The frontend persists a token and user object, calls `/auth/me` to validate sessions, and guards routes based on role. Staff must check in before performing restricted actions; owners are exempt.

```mermaid
sequenceDiagram
participant Client as "Frontend App"
participant AuthAPI as "Auth Routes"
participant Service as "User Service"
participant Middleware as "Auth Middleware"
participant DB as "Postgres"
Client->>AuthAPI : POST /api/auth/login {email,password}
AuthAPI->>DB : find user by email
DB-->>AuthAPI : user record
AuthAPI->>Service : matchPassword(password, hash)
Service-->>AuthAPI : boolean
AuthAPI->>Service : signToken(user)
Service-->>AuthAPI : jwt
AuthAPI-->>Client : {token,user}
Client->>Middleware : GET /protected (Authorization : Bearer <jwt>)
Middleware->>DB : resolve user from JWT id
DB-->>Middleware : user
Middleware-->>Client : next() if authorized
```

**Diagram sources**
- [authRoutes.js:383-427](file://biryanibox-backend/routes/auth.js#L383-L427)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)

## Detailed Component Analysis

### JWT Authentication Flow
- Login issues a JWT containing `id` and `role`, with an expiration configured via environment variables.
- Protected endpoints use `protect` to extract the Bearer token, verify it, resolve the user from Postgres, and attach `req.user`.
- Optional endpoints use `optionalProtect` to attach `req.user` when valid but never fail the request.

```mermaid
flowchart TD
Start(["Request"]) --> Extract["Extract Bearer token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["Return 401 Not authorized"]
HasToken --> |Yes| Verify["Verify JWT and resolve user"]
Verify --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> |Yes| Attach["Attach req.user"]
Attach --> Next(["Proceed to handler"])
```

**Diagram sources**
- [auth.js:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)

**Section sources**
- [auth.js:1-35](file://biryanibox-backend/middleware/auth.js#L1-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

### Role-Based Access Control
- Roles include customer, waiter, chef, manager, owner, and delivery.
- Route-level authorization uses `authorize(...roles)` to restrict access.
- Managers can manage specific staff roles; owners have broader permissions.
- Some endpoints allow read-only access for waiters (e.g., rider list).

Examples:
- Users listing: owner, manager, waiter.
- User creation/update: owner or manager depending on target role.
- Status toggles and deletions: owner or manager.

**Section sources**
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [usersRoutes.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)
- [usersRoutes.js:64-83](file://biryanibox-backend/routes/users.js#L64-L83)
- [usersRoutes.js:143-174](file://biryanibox-backend/routes/users.js#L143-L174)
- [usersRoutes.js:176-206](file://biryanibox-backend/routes/users.js#L176-L206)
- [usersRoutes.js:208-231](file://biryanibox-backend/routes/users.js#L208-L231)
- [usersRoutes.js:256-266](file://biryanibox-backend/routes/users.js#L256-L266)

### Check-In Requirement System
- Staff roles (manager, waiter, chef, delivery) must be checked in to perform protected actions.
- Owner is always allowed without check-in.
- Fast path: `is_checked_in` flag on the user row.
- Fallback: look up an active `ShiftLog`; if found, self-heal the flag and allow.

```mermaid
flowchart TD
S(["RequireCheckIn"]) --> HasUser{"req.user exists?"}
HasUser --> |No| Deny401["401 Not authorized"]
HasUser --> |Yes| IsOwner{"Role == owner?"}
IsOwner --> |Yes| Allow["Allow"]
IsOwner --> |No| IsCustomer{"Role == customer?"}
IsCustomer --> |Yes| Allow
IsCustomer --> |No| InRoles{"Staff role?"}
InRoles --> |No| Allow
InRoles --> |Yes| Flag{"is_checked_in?"}
Flag --> |Yes| Allow
Flag --> |No| ActiveShift{"Active shiftLog?"}
ActiveShift --> |Yes| Heal["Set is_checked_in=true"] --> Allow
ActiveShift --> |No| Deny403["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shiftsRoutes.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [shiftsRoutes.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

### Password Hashing with bcrypt
- Passwords are hashed using bcrypt with a salt rounds constant.
- Comparison wraps errors so malformed hashes do not leak into 500 responses.
- Reset flows also hash new passwords securely.

**Section sources**
- [userService.js:10-30](file://biryanibox-backend/services/userService.js#L10-L30)
- [authRoutes.js:499-529](file://biryanibox-backend/routes/auth.js#L499-L529)

### Session Management
- Backend: stateless JWTs with configurable expiry.
- Frontend: token stored in localStorage; initial `/auth/me` call validates session; global 401 handling clears stale state.
- Logout clears local storage and optionally notifies the server.

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant AC as "AuthContext"
participant API as "api.js"
participant BE as "Backend"
FE->>AC : Initialize
AC->>API : GET /auth/me
API->>BE : With Bearer token
BE-->>API : User or 401
API-->>AC : User or error
AC->>FE : Set user or clear token
```

**Diagram sources**
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### Protected Routes and Custom Middleware
- `protect`: enforce authentication.
- `optionalProtect`: attach user when present, otherwise continue as guest.
- `authorize`: enforce role lists.
- `requireCheckIn`: enforce staff check-in.

Usage patterns:
- Auth routes: `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/logout`, `POST /api/auth/refresh`.
- Users routes: `GET /api/users`, `PATCH /api/users/me/password`, `PUT /api/users/:id`, etc.
- Shifts routes: `POST /api/shifts/checkin`, `GET /api/shifts/my-active`, `POST /api/shifts/checkout`.

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [authRoutes.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)
- [usersRoutes.js:64-110](file://biryanibox-backend/routes/users.js#L64-L110)
- [shiftsRoutes.js:30-85](file://biryanibox-backend/routes/shifts.js#L30-L85)

### Data Model Highlights
- User model includes role, OTP fields, verification flags, check-in flags, timestamps, and relations.
- ShiftLog tracks active shifts used by the check-in fallback.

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

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

## Dependency Analysis
- Auth routes depend on user service for hashing, OTP, and JWT signing.
- Middleware depends on Prisma to resolve users from JWT subject.
- Frontend api.js attaches Bearer tokens and handles 401 globally.
- AuthContext manages session persistence and validation.

```mermaid
graph LR
AR["routes/auth.js"] --> US["services/userService.js"]
AR --> MW["middleware/auth.js"]
UR["routes/users.js"] --> MW
SR["routes/shifts.js"] --> MW
MW --> PR["Prisma -> Postgres"]
AC["context/AuthContext.jsx"] --> API["services/api.js"]
API --> AR
```

**Diagram sources**
- [authRoutes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [usersRoutes.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shiftsRoutes.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [authRoutes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [usersRoutes.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shiftsRoutes.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Performance Considerations
- JWT verification is fast; user resolution adds one database lookup per protected request.
- Check-in fallback queries `ShiftLog` only when the flag is false, minimizing extra reads.
- Bcrypt hashing cost is amortized during login/registration/reset; avoid re-hashing on every request.
- Frontend avoids redundant `/auth/me` calls after successful login by trusting the response payload.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Not authorized: missing or invalid Bearer token; ensure `Authorization: Bearer <token>` is set.
- 403 Role not authorized: route requires a different role; verify `req.user.role`.
- 403 CHECK_IN_REQUIRED: staff role without active shift; call `/api/shifts/checkin` first.
- Invalid credentials: wrong password or unverified account; complete OTP verification or reset password.
- Email delivery failures: configure Resend or SMTP; OTP emails may fall back to console logs in development.

**Section sources**
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [authRoutes.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [authRoutes.js:383-427](file://biryanibox-backend/routes/auth.js#L383-L427)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

## Conclusion
Biryani Box’s authentication and authorization system combines secure JWT handling, robust role-based access control, and operational check-in requirements for staff. The middleware layer centralizes security concerns, while routes apply granular permissions. The frontend maintains a resilient session through token persistence and proactive validation. Together, these components provide a secure, scalable foundation for customer and staff workflows.

[No sources needed since this section summarizes without analyzing specific files]