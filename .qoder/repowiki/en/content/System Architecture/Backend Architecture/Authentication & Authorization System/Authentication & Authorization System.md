# Authentication & Authorization System

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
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
This document explains the authentication and authorization system for Biryani Box, focusing on JWT-based session handling, role-based access control, and staff check-in enforcement. It covers token generation and verification, multi-role authorization for customer, waiter, chef, manager, and owner roles, OTP-driven registration, password hashing with bcrypt, and how protected routes integrate with both backend middleware and frontend guards.

## Project Structure
The authentication and authorization logic spans three layers:
- Backend routes handle login, registration, OTP verification, password reset, and token refresh.
- Middleware enforces authentication, optional authentication, role checks, and shift check-in requirements.
- Frontend components protect routes based on stored tokens and user roles.

```mermaid
graph TB
subgraph "Frontend"
FR["ProtectedRoute.jsx"]
AC["AuthContext.jsx"]
end
subgraph "Backend"
AR["routes/auth.js"]
MW["middleware/auth.js"]
US["services/userService.js"]
DB[("Postgres via Prisma")]
end
AC --> AR
FR --> AC
AR --> MW
AR --> US
MW --> DB
AR --> DB
US --> DB
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Core Components
- JWT signing and verification:
  - Tokens are signed with a secret and expiration configured via environment variables. The payload contains only the user id and role to minimize exposure.
  - Verification decodes the token, validates it against the secret and expiry, then resolves the full user record from Postgres.
- Password hashing:
  - Passwords are hashed using bcrypt with a salt rounds constant. Comparison is wrapped to treat malformed hashes as failed logins rather than server errors.
- Role-based access control:
  - Roles include customer, waiter, chef, delivery, manager, and owner. Legacy aliases map to canonical roles.
  - Privileged roles (owner, manager) cannot be self-created unless explicitly allowed by an environment flag.
- Check-in requirement:
  - Staff roles (manager, waiter, chef, delivery) must be checked in before accessing protected endpoints. Owners and customers are exempt.
  - A fast path uses a boolean flag; a fallback reads active shift logs and self-heals the flag when needed.

**Section sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

## Architecture Overview
The system uses stateless JWTs for authentication and role-based middleware for authorization. Registration can use either direct signup or OTP verification. Password resets support both link-based and OTP-based flows.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant AuthRoute as "POST /api/auth/login"
participant UserService as "userService.signToken()"
participant Middleware as "middleware.protect()"
participant DB as "Postgres (Prisma)"
Client->>AuthRoute : "email + password"
AuthRoute->>DB : "find user by email"
DB-->>AuthRoute : "user row"
AuthRoute->>AuthRoute : "matchPassword()"
AuthRoute->>UserService : "signToken(user)"
UserService-->>AuthRoute : "JWT {id, role}"
AuthRoute-->>Client : "{token, user}"
Note over Client,DB : "Subsequent requests include Authorization : Bearer <token>"
Client->>Middleware : "GET /protected-route"
Middleware->>DB : "verify JWT + resolve user"
DB-->>Middleware : "publicUser"
Middleware-->>Client : "next() or 401"
```

**Diagram sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)

## Detailed Component Analysis

### JWT Token Lifecycle
- Signing:
  - Tokens contain only `id` and `role`, signed with `JWT_SECRET` and expiring according to `JWT_EXPIRE`.
- Verification:
  - The verify step checks signature and expiry, then loads the user from Postgres and strips sensitive fields.
- Refresh:
  - A protected refresh endpoint reissues a token after validating account status.

```mermaid
flowchart TD
Start(["Login or Register"]) --> Validate["Validate inputs"]
Validate --> HashCheck["Verify password hash"]
HashCheck --> Sign["Sign JWT {id, role}"]
Sign --> Return["Return token + user"]
Return --> NextRequest["Next request includes Bearer token"]
NextRequest --> Verify["Verify JWT + resolve user"]
Verify --> Allowed{"Account active/approved?"}
Allowed --> |Yes| Proceed["Proceed to route handler"]
Allowed --> |No| Deny["401/403 response"]
```

**Diagram sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

**Section sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

### Multi-Role Authorization
- Canonical roles:
  - Self-service roles: customer, waiter, chef, delivery.
  - Privileged roles: owner, manager.
- Aliases:
  - Legacy names like staff, captain, rider map to canonical roles.
- Enforcement:
  - Routes use `authorize(...roles)` to restrict access.
  - Example patterns appear across budget, feedback, waste, and announcements routes.

```mermaid
classDiagram
class Roles {
+SELF_SERVICE_ROLES
+PRIVILEGED_ROLES
+ROLE_ALIASES
}
class Middleware {
+protect(req,res,next)
+optionalProtect(req,res,next)
+authorize(...roles)(req,res,next)
+requireCheckIn(req,res,next)
}
class User {
+string id
+string role
+boolean is_active
+boolean is_approved
+boolean is_checked_in
}
Roles --> Middleware : "used by"
Middleware --> User : "reads role/status"
```

**Diagram sources**
- [auth.js:17-28](file://biryanibox-backend/routes/auth.js#L17-L28)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

**Section sources**
- [auth.js:17-28](file://biryanibox-backend/routes/auth.js#L17-L28)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

### Check-In Requirement System
- Applies to:
  - Manager, waiter, chef, delivery.
- Exemptions:
  - Owner and customer roles bypass the check-in gate.
- Logic:
  - Fast path checks `is_checked_in`.
  - Fallback queries active shift logs and updates the flag if found.
  - Returns a specific error code when check-in is required but missing.

```mermaid
flowchart TD
Enter(["RequireCheckIn"]) --> HasUser{"Has req.user?"}
HasUser --> |No| Unauthorized["401 Not authorized"]
HasUser --> |Yes| IsOwner{"Role == owner?"}
IsOwner --> |Yes| Allow["Allow"]
IsOwner --> |No| IsCustomer{"Role == customer?"}
IsCustomer --> |Yes| Allow
IsCustomer --> |No| IsStaff{"Staff role?"}
IsStaff --> |No| Allow
IsStaff --> |Yes| CheckedIn{"is_checked_in?"}
CheckedIn --> |Yes| Allow
CheckedIn --> |No| ActiveShift{"Active shiftLog?"}
ActiveShift --> |Yes| UpdateFlag["Set is_checked_in = true"] --> Allow
ActiveShift --> |No| Deny["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Protected Routes and Permission Validation Patterns
- Backend pattern:
  - Combine `protect` with `authorize('owner', 'manager')` to enforce role-based access.
  - Examples exist in budget, feedback, waste, and announcements routes.
- Frontend pattern:
  - `ProtectedRoute` waits for auth readiness, redirects unauthenticated users, and enforces allowed roles.
  - Special handling for delivery/rider roles to redirect to the rider portal when not permitted.

```mermaid
sequenceDiagram
participant Router as "Express Route"
participant Protect as "protect()"
participant Authorize as "authorize(...roles)"
participant Handler as "Route Handler"
Router->>Protect : "Incoming request"
Protect->>Protect : "Extract Bearer token"
Protect->>Protect : "Verify JWT + resolve user"
Protect-->>Authorize : "req.user set"
Authorize->>Authorize : "Check role in allowed list"
Authorize-->>Handler : "next() or 403"
Handler-->>Router : "Response"
```

**Diagram sources**
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Session Management and Token Refresh
- Login returns a token and user payload.
- Logout clears client-side state and calls the protected logout endpoint.
- Refresh issues a new token for active, approved accounts.
- Frontend persists token and user in localStorage and verifies on startup by calling `/me`.

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant AuthAPI as "POST /api/auth/refresh"
participant MW as "middleware.protect()"
participant DB as "Postgres"
FE->>AuthAPI : "Bearer token"
AuthAPI->>MW : "Verify token"
MW->>DB : "Resolve user"
DB-->>MW : "Public user"
MW-->>AuthAPI : "req.user"
AuthAPI->>AuthAPI : "Check is_active/is_approved"
AuthAPI-->>FE : "New token"
```

**Diagram sources**
- [auth.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

**Section sources**
- [auth.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

### Password Hashing with bcrypt
- Hashing:
  - Uses bcryptjs with a salt rounds constant.
- Comparison:
  - Wraps comparison to return false for malformed hashes, preventing 500 errors during login.

```mermaid
flowchart TD
Input(["Plain password"]) --> Salt["Generate salt"]
Salt --> Hash["bcrypt.hash(password, salt)"]
Hash --> Store["Store password_hash"]
Store --> Compare["bcrypt.compare(plain, hash)"]
Compare --> Result{"Match?"}
Result --> |Yes| Success["Allow login"]
Result --> |No| Fail["Deny login"]
```

**Diagram sources**
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)

**Section sources**
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)

### OTP-Based Registration and Password Reset
- Registration:
  - Step 1 sends OTP and creates a pending account with a random unusable password.
  - Step 2 verifies OTP, sets real password, marks verified, and issues a token.
- Password reset:
  - Link-based flow stores a hashed reset token with an expiry.
  - OTP-based flow generates a time-limited OTP and allows setting a new password.

```mermaid
sequenceDiagram
participant Client as "Client"
participant SendOTP as "POST /send-otp"
participant VerifyOTP as "POST /verify-otp"
participant Forgot as "POST /forgot-password"
participant Reset as "POST /reset-password"
Client->>SendOTP : "email + name + role"
SendOTP-->>Client : "OTP sent"
Client->>VerifyOTP : "email + otp + password"
VerifyOTP-->>Client : "token + user"
Client->>Forgot : "email"
Forgot-->>Client : "Reset link emailed"
Client->>Reset : "token + new_password"
Reset-->>Client : "token"
```

**Diagram sources**
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:448-529](file://biryanibox-backend/routes/auth.js#L448-L529)

**Section sources**
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:448-529](file://biryanibox-backend/routes/auth.js#L448-L529)

## Dependency Analysis
- Backend dependencies:
  - jsonwebtoken for signing and verifying tokens.
  - bcryptjs for secure password hashing.
  - Prisma for resolving users and enforcing schema constraints.
- Frontend dependencies:
  - React context for managing auth state and persistence.
  - Router navigation for guarded routes.

```mermaid
graph LR
JS["jsonwebtoken"] --> MW["middleware.auth.js"]
BC["bcryptjs"] --> US["services.userService.js"]
PR["Prisma Client"] --> MW
PR --> AR["routes.auth.js"]
FC["React Context"] --> AC["AuthContext.jsx"]
RN["React Router"] --> PRF["ProtectedRoute.jsx"]
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Performance Considerations
- JWT verification is lightweight and followed by a single database lookup per protected request.
- bcrypt hashing cost is controlled by salt rounds; keep rounds balanced between security and latency.
- Check-in fallback performs an additional query only when the fast path fails; consider indexing shift logs by user_id and status for faster lookups.
- Avoid sending sensitive fields in tokens; current design limits payload to id and role.

## Troubleshooting Guide
- Common 401 responses:
  - Missing or invalid Bearer token.
  - Expired token; call refresh or re-login.
- Common 403 responses:
  - Insufficient role for the requested endpoint.
  - Staff member not checked in; complete check-in first.
  - Account deactivated or awaiting approval.
- Email delivery issues:
  - OTP or reset emails may fail if neither Resend nor SMTP is configured; local development logs OTP codes when providers are skipped.
- Database resolution failures:
  - If a token is valid but the user does not exist, verification returns a 401.

**Section sources**
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [auth.js:132-161](file://biryanibox-backend/routes/auth.js#L132-L161)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)

## Conclusion
The system implements secure, stateless authentication with JWTs, robust role-based authorization, and operational safeguards such as OTP verification and staff check-in enforcement. Passwords are hashed with bcrypt, and tokens are short-lived with refresh capabilities. Frontend guards complement backend middleware to provide consistent protection across the application.