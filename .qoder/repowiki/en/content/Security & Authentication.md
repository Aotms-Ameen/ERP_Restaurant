# Security & Authentication

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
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
This document explains the security and authentication design for Biryani Box. It covers JWT-based authentication, role-based access control, staff check-in enforcement, password hashing, input validation, CORS configuration, and protection against common web vulnerabilities. It also provides testing approaches and troubleshooting guidance for authentication-related issues.

## Project Structure
The backend is an Express application that:
- Configures CORS and JSON parsing.
- Mounts REST routes under `/api/*`.
- Uses Prisma with PostgreSQL as the data store.
- Enforces authentication and authorization through middleware.

```mermaid
graph TB
Client["Browser / Mobile App"] --> API["Express API Server"]
API --> AuthRoutes["/api/auth routes"]
API --> ProtectedRoutes["Other protected routes"]
AuthRoutes --> UserService["User service helpers"]
ProtectedRoutes --> AuthMiddleware["protect / authorize / requireCheckIn"]
AuthMiddleware --> DB["PostgreSQL via Prisma"]
AuthRoutes --> DB
```

**Diagram sources**
- [server.js:14-45](file://biryanibox-backend/server.js#L14-L45)
- [server.js:47-75](file://biryanibox-backend/server.js#L47-L75)
- [auth.js:1-14](file://biryanibox-backend/routes/auth.js#L1-L14)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Core Components
- JWT token lifecycle: signing, verification, refresh.
- Role-based access control: customer, waiter, chef, delivery, manager, owner.
- Staff presence enforcement: check-in requirement for certain operations.
- Password handling: bcrypt hashing and comparison.
- Input validation: email, OTP, password length, role normalization.
- CORS policy: allow-listed origins and credentials.
- Serialization: safe user response shaping without sensitive fields.

Key responsibilities:
- `routes/auth.js`: registration, login, OTP flows, password reset, session endpoints.
- `middleware/auth.js`: protect, optionalProtect, authorize, requireCheckIn.
- `services/userService.js`: hashPassword, matchPassword, signToken, OTP generation.
- `utils/serialize.js`: publicUser, withId to avoid leaking secrets and keep frontend compatibility.
- `prisma/schema.prisma`: User model fields including role, is_checked_in, otp_code, reset_token.
- Frontend `ProtectedRoute.jsx` and `AuthContext.jsx`: client-side session guard and state management.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Architecture Overview
The authentication flow uses short-lived JWTs signed with a secret from environment variables. Tokens carry only the minimal identity needed by the server: the user id and role. The server verifies tokens on every protected route and resolves the current user from Postgres before authorizing actions.

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant API as "Express API"
participant AUTH as "Auth Routes"
participant SVC as "UserService"
participant DB as "PostgreSQL"
FE->>API : POST /api/auth/login {email,password}
API->>AUTH : Route handler
AUTH->>DB : Find user by email
DB-->>AUTH : User row
AUTH->>SVC : matchPassword(password, hash)
SVC-->>AUTH : boolean
AUTH->>SVC : signToken(user)
SVC-->>AUTH : JWT
AUTH-->>FE : {token,user}
FE->>API : GET /api/auth/me (Authorization : Bearer <token>)
API->>AUTH : protect()
AUTH->>DB : Resolve user by decoded.id
DB-->>AUTH : User row
AUTH-->>FE : {data : safeUser}
```

**Diagram sources**
- [auth.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [auth.js:429-438](file://biryanibox-backend/routes/auth.js#L429-L438)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)

## Detailed Component Analysis

### JWT Authentication Flow
- Token generation:
  - Payload contains `id` and `role`, using the environment secret and expiration.
  - Used after successful login, OTP verification, and password reset.
- Token verification:
  - Middleware extracts the Bearer token, verifies it, and loads the user from Postgres.
  - If invalid or missing, returns 401.
- Refresh:
  - A protected refresh endpoint reissues a new token if the account is active and approved.

```mermaid
flowchart TD
Start(["Login or OTP verify"]) --> Validate["Validate inputs"]
Validate --> CheckUser{"User exists?"}
CheckUser --> |No| Fail["Return 401/400"]
CheckUser --> |Yes| Compare["Compare password with stored hash"]
Compare --> Match{"Match?"}
Match --> |No| Fail
Match --> |Yes| Sign["signToken(user)"]
Sign --> Return["Return token + user payload"]
```

**Diagram sources**
- [auth.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

**Section sources**
- [auth.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [auth.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)

### Role-Based Access Control
Roles are normalized at signup so self-service can only create non-privileged accounts unless explicitly allowed. Authorization is enforced per route using the `authorize(...roles)` middleware.

- Allowed roles include:
  - Self-service: customer, waiter, chef, delivery.
  - Privileged: owner, manager.
- Aliases map legacy names to canonical roles.
- Many routes combine `protect` and `authorize('owner','manager')` to restrict sensitive operations.

```mermaid
classDiagram
class Roles {
+SELF_SERVICE_ROLES
+PRIVILEGED_ROLES
+ROLE_ALIASES
}
class AuthMiddleware {
+protect(req,res,next)
+optionalProtect(req,res,next)
+authorize(...roles)(req,res,next)
+requireCheckIn(req,res,next)
}
class Routes {
+POST /api/auth/register
+POST /api/auth/login
+GET /api/auth/me
+POST /api/auth/refresh
}
Roles --> Routes : "used by"
AuthMiddleware --> Routes : "applied to"
```

**Diagram sources**
- [auth.js:17-28](file://biryanibox-backend/routes/auth.js#L17-L28)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)

**Section sources**
- [auth.js:17-28](file://biryanibox-backend/routes/auth.js#L17-L28)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)

### Check-In Requirement System
Staff members must be checked in to perform restricted operations. Owners are exempt; customers are not subject to this rule. The system checks:
- In-memory flag `is_checked_in` written by the check-in endpoint.
- Fallback to an active shift log row when the flag is stale, then self-heals the flag.

```mermaid
flowchart TD
Enter(["RequireCheckIn"]) --> HasUser{"Has req.user?"}
HasUser --> |No| Unauthorized["401 Not authorized"]
HasUser --> |Yes| Owner{"Role == owner?"}
Owner --> |Yes| Allow["Allow"]
Owner --> |No| Customer{"Role == customer?"}
Customer --> |Yes| Allow
Customer --> |No| Staff{"Staff role?"}
Staff --> |No| Allow
Staff --> |Yes| Flag{"is_checked_in?"}
Flag --> |Yes| Allow
Flag --> |No| Shift{"Active shiftLog?"}
Shift --> |Yes| Heal["Set is_checked_in=true"] --> Allow
Shift --> |No| Deny["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Password Hashing and Comparison
Passwords are hashed with bcryptjs using a salt rounds constant. Comparison wraps errors so malformed hashes do not leak information or cause 500 responses.

- Hashing:
  - Generates a salt and hashes the plaintext.
- Comparison:
  - Returns false for missing or malformed hashes.
  - Never throws to callers.

**Section sources**
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)

### Input Validation and Safe Handling
- Email normalization and regex validation.
- Minimum password length checks.
- OTP generation and expiry checks.
- Role normalization prevents privilege escalation during signup.
- HTML escaping for email templates.
- Constant-time comparison for OTP values.

```mermaid
flowchart TD
Input(["Request body"]) --> Normalize["Normalize email/name"]
Normalize --> ValidateEmail{"Valid email?"}
ValidateEmail --> |No| Err["400 Bad request"]
ValidateEmail --> |Yes| ValidateRole{"Allowed role?"}
ValidateRole --> |No| Forbidden["403 Forbidden"]
ValidateRole --> |Yes| ValidatePassword{"Password length OK?"}
ValidatePassword --> |No| Err
ValidatePassword --> |Yes| GenerateOTP["Generate OTP + expiry"]
GenerateOTP --> Store["Store pending user or update existing"]
Store --> SendMail["Send OTP via Resend or SMTP"]
SendMail --> Done(["Success or provider error"])
```

**Diagram sources**
- [auth.js:31-53](file://biryanibox-backend/routes/auth.js#L31-L53)
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)

**Section sources**
- [auth.js:31-53](file://biryanibox-backend/routes/auth.js#L31-L53)
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)

### CORS Configuration
CORS is configured with an explicit allow-list and support for Vercel preview domains. Credentials are enabled, and only necessary headers and methods are allowed.

- Origins:
  - Localhost dev URLs.
  - Production domains.
  - Comma-separated `CLIENT_URL` env entries.
  - Any `*.vercel.app` subdomain.
- Headers:
  - `Content-Type`, `Authorization`.
- Methods:
  - Standard HTTP verbs plus `OPTIONS`.

```mermaid
flowchart TD
Origin(["Incoming Origin header"]) --> NoOrigin{"No Origin?"}
NoOrigin --> |Yes| Allow["Allow (server-to-server)"]
NoOrigin --> |No| Clean["Trim trailing slash"]
Clean --> Allowed{"In allow-list?"}
Allowed --> |Yes| Allow
Allowed --> |No| Vercel{"Matches *.vercel.app?"}
Vercel --> |Yes| Allow
Vercel --> |No| Block["Block (no CORS headers)"]
```

**Diagram sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

### Serialization and Sensitive Data Protection
- `publicUser` removes `password_hash` from user objects returned to clients.
- `withId` adds `_id` alias for frontend compatibility while preserving Prisma fields.
- Responses never include reset tokens or OTP codes.

**Section sources**
- [serialize.js:30-44](file://biryanibox-backend/utils/serialize.js#L30-L44)
- [auth.js:429-438](file://biryanibox-backend/routes/auth.js#L429-L438)

### Frontend Session Guard
- `AuthContext` validates the session on load by calling `/api/auth/me`.
- On 401, it clears local storage and signals unauthenticated state.
- `ProtectedRoute` waits for auth readiness, redirects unauthenticated users, and enforces role-based navigation.

```mermaid
sequenceDiagram
participant UI as "React App"
participant Ctx as "AuthContext"
participant API as "/api/auth/me"
UI->>Ctx : Initialize
Ctx->>API : GET /me with token
API-->>Ctx : User or 401
alt Valid
Ctx-->>UI : Set user, set authReady
else Invalid
Ctx-->>UI : Clear tokens, dispatch unauthorized event
end
UI->>UI : ProtectedRoute renders based on user and allowedRoles
```

**Diagram sources**
- [AuthContext.jsx:18-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L49)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Dependency Analysis
- Authentication depends on:
  - `jsonwebtoken` for token signing and verification.
  - `bcryptjs` for secure password hashing.
  - Prisma client for database access.
  - Nodemailer and Resend for OTP and password reset emails.
- Authorization depends on:
  - `protect` for token verification.
  - `authorize` for role checks.
  - `requireCheckIn` for staff presence enforcement.
- CORS depends on:
  - Explicit origin allow-list and Vercel wildcard pattern.

```mermaid
graph LR
JWT["jsonwebtoken"] --> Verify["jwt.verify"]
Bcrypt["bcryptjs"] --> Hash["hashPassword / matchPassword"]
Prisma["Prisma Client"] --> DB["PostgreSQL"]
Resend["Resend"] --> Email["sendOTPEmail / reset links"]
Nodemailer["Nodemailer"] --> Email
AuthRoutes["Auth Routes"] --> JWT
AuthRoutes --> Bcrypt
AuthRoutes --> Prisma
AuthRoutes --> Resend
AuthRoutes --> Nodemailer
Middleware["Auth Middleware"] --> JWT
Middleware --> Prisma
```

**Diagram sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth.js:1-14](file://biryanibox-backend/routes/auth.js#L1-L14)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)

**Section sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth.js:1-14](file://biryanibox-backend/routes/auth.js#L1-L14)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)

## Performance Considerations
- JWT verification is lightweight but always resolves the user from Postgres to ensure up-to-date status.
- bcrypt hashing cost is controlled by salt rounds; consider tuning for your deployment profile.
- OTP and reset tokens are short-lived to reduce exposure.
- CORS origin checks are simple string comparisons and regex tests; keep the allow-list minimal.
- Avoid returning large payloads from `/api/auth/me`; only expose necessary fields.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Not authorized:
  - Missing or malformed Authorization header.
  - Expired or tampered JWT.
  - User deleted or inactive.
- 403 Forbidden:
  - Role not permitted for the endpoint.
  - Account awaiting approval or deactivated.
  - Staff member not checked in.
- Email delivery failures:
  - Resend domain verification or API key issues.
  - SMTP configuration missing or invalid.
  - Fallback behavior logs OTP locally in development.

Diagnostic steps:
- Verify `JWT_SECRET` and `JWT_EXPIRE` environment variables.
- Confirm CORS allow-list includes the frontend origin.
- Check OTP expiry and reset token expiry logic.
- Ensure `is_active` and `is_approved` flags are correct for the user.
- Inspect logs for email provider errors and CORS warnings.

**Section sources**
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [auth.js:132-161](file://biryanibox-backend/routes/auth.js#L132-L161)
- [auth.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

## Conclusion
Biryani Box’s security model centers on short-lived JWTs, strict role-based authorization, and staff presence enforcement. Passwords are securely hashed, inputs are validated, and sensitive fields are excluded from responses. CORS is tightly scoped to known origins. For production hardening, consider adding rate limiting around authentication endpoints, rotating secrets regularly, and monitoring failed attempts and email delivery health.

[No sources needed since this section summarizes without analyzing specific files]