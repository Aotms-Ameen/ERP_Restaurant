# Authentication API

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [Login.jsx](file://biryanibox-frontend/src/pages/Login.jsx)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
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
This document provides comprehensive API documentation for the authentication subsystem of Biryani Box. It covers user registration, login, logout, profile retrieval, token refresh, and password recovery flows. It also documents JWT generation and verification, role-based access control middleware, check-in enforcement for staff roles, request and response schemas, error handling patterns, security considerations, and practical client-side implementation examples.

## Project Structure
The authentication system spans backend routes, middleware, shared services, database schema, and frontend integration:

- Backend routes define all authentication endpoints.
- Middleware handles JWT verification, optional guest mode, role authorization, and shift check-in enforcement.
- Shared service utilities provide password hashing, OTP generation, name normalization, and JWT signing.
- The Prisma schema defines the User model used by authentication.
- Frontend API helpers and React context implement client-side authentication state, token storage, and UI flows.

```mermaid
graph TB
subgraph "Frontend"
A["Login.jsx"]
B["CustomerAuth.jsx"]
C["AuthContext.jsx"]
D["api.js"]
end
subgraph "Backend"
E["routes/auth.js"]
F["middleware/auth.js"]
G["services/userService.js"]
H["prisma/schema.prisma"]
end
A --> D
B --> D
C --> D
D --> E
E --> F
E --> G
E --> H
F --> H
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

## Core Components
- Authentication routes: POST /send-otp, POST /verify-otp, POST /register, POST /login, POST /logout, GET /me, POST /refresh, POST /forgot-password, POST /reset-password, POST /forgot-password-otp, POST /reset-password-otp.
- Middleware: protect (JWT verification), optionalProtect (guest-aware), authorize (role checks), requireCheckIn (staff shift enforcement).
- Services: hashPassword, matchPassword, resolveNameFields, generateOtp, signToken.
- Data model: User with fields for identity, credentials, verification, roles, status, and customer/staff attributes.

Key responsibilities:
- Route handlers validate input, enforce business rules, interact with the database, send emails, and return consistent JSON responses.
- Middleware ensures every protected route has a valid JWT, resolves the current user, enforces roles, and optionally requires an active shift for staff.
- Service utilities centralize cryptographic operations and JWT signing to keep routes focused on orchestration.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

## Architecture Overview
Authentication is implemented as a layered Express pipeline:

- Client calls REST endpoints via api.js.
- Routes perform validation, email delivery, and database operations.
- Middleware verifies tokens and applies authorization and check-in policies.
- Services handle cryptographic primitives and JWT signing.
- Database stores users, OTPs, reset tokens, and related metadata.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant API as "api.js"
participant AuthRoute as "routes/auth.js"
participant Protect as "middleware/auth.js"
participant Service as "services/userService.js"
participant DB as "Prisma/User"
Client->>API : POST /auth/login {email,password}
API->>AuthRoute : Forward request
AuthRoute->>DB : Find user by email
DB-->>AuthRoute : User record
AuthRoute->>Service : matchPassword(password, hash)
Service-->>AuthRoute : boolean
AuthRoute->>Service : signToken(user)
Service-->>AuthRoute : JWT
AuthRoute-->>API : {success : true,token,user}
API-->>Client : Response
```

**Diagram sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [userService.js:23-30](file://biryanibox-backend/services/userService.js#L23-L30)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [api.js:71-86](file://biryanibox-frontend/src/services/api.js#L71-L86)

## Detailed Component Analysis

### Endpoints Reference

- POST /api/auth/send-otp
  - Purpose: Start OTP-based registration; create or refresh a pending account and email an OTP.
  - Request body: email, name or first_name/last_name, mobile or phone, role.
  - Success response: { success: true, message: "OTP sent to your email" }
  - Errors: 400 invalid email, 403 privileged role without escape hatch, 409 existing verified or pending account, 502 email delivery failure.

- POST /api/auth/verify-otp
  - Purpose: Verify OTP, set real password, complete registration, issue session token.
  - Request body: email, otp, name or first_name/last_name, mobile or phone, password.
  - Success response: { success: true, token, user }
  - Errors: 400 missing fields, invalid email, short password, invalid/expired OTP, 409 already registered.

- POST /api/auth/register
  - Purpose: Direct signup without email verification (legacy clients).
  - Request body: name or first_name/last_name, email, mobile or phone, role, password.
  - Success response: { success: true, token, user }
  - Errors: 400 missing fields, invalid email, short password, 403 privileged role, 409 existing verified or pending account.

- POST /api/auth/login
  - Purpose: Authenticate user and issue JWT.
  - Request body: email, password.
  - Success response: { success: true, token, user }
  - Errors: 400 missing fields, 401 invalid credentials, 403 unverified or inactive or awaiting approval.

- POST /api/auth/logout
  - Purpose: Logout endpoint for authenticated users.
  - Protected by: protect middleware.
  - Success response: { success: true, message: "Logged out successfully" }

- GET /api/auth/me
  - Purpose: Retrieve current user profile without sensitive fields.
  - Protected by: protect middleware.
  - Success response: { success: true, data: normalizedUser }
  - Errors: 404 user not found.

- POST /api/auth/refresh
  - Purpose: Re-issue JWT for an authenticated user whose session may be stale.
  - Protected by: protect middleware.
  - Success response: { success: true, token }
  - Errors: 403 account not allowed to sign in.

- POST /api/auth/forgot-password
  - Purpose: Email a reset link with a hashed token stored in the database.
  - Request body: email.
  - Success response: { success: true, message: "Password reset link sent to your email." }
  - Errors: 400 missing email, 404 no user, 502 email delivery failure.

- POST /api/auth/reset-password
  - Purpose: Use a reset token to set a new password and issue a session token.
  - Request body: token, password.
  - Success response: { success: true, token }
  - Errors: 400 missing token or short password, 400 invalid/expired token.

- POST /api/auth/forgot-password-otp
  - Purpose: Send OTP for password reset.
  - Request body: email.
  - Success response: { success: true, message: "OTP sent to your email. Enter it to set a new password." }
  - Errors: 400 missing email, 404 no account, 502 email delivery failure.

- POST /api/auth/reset-password-otp
  - Purpose: Verify OTP and set a new password; also verifies the address and clears pending state.
  - Request body: email, otp, new_password.
  - Success response: { success: true, message: "Password updated successfully." }
  - Errors: 400 missing fields, short password, invalid/expired OTP, 404 no account.

Request and response conventions:
- All requests use Content-Type: application/json.
- Successful responses include success: true and either a message, token, or data payload.
- Error responses include success: false and a human-readable message; some include code for machine-readable errors.

Security notes:
- Passwords are hashed using bcrypt before storage.
- OTPs are time-limited and compared safely.
- Reset tokens are hashed and validated against expiry.
- Role resolution prevents privilege escalation during registration.

**Section sources**
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:317-381](file://biryanibox-backend/routes/auth.js#L317-L381)
- [auth.js:383-427](file://biryanibox-backend/routes/auth.js#L383-L427)
- [auth.js:429-446](file://biryanibox-backend/routes/auth.js#L429-L446)
- [auth.js:448-529](file://biryanibox-backend/routes/auth.js#L448-L529)
- [auth.js:531-596](file://biryanibox-backend/routes/auth.js#L531-L596)

### JWT Token Generation and Verification

- Generation:
  - Payload contains id and role.
  - Secret is read from environment.
  - Expiry is configured via environment.
  - Used by login, verify-otp, register, and reset-password flows.

- Verification:
  - protect middleware extracts Bearer token from Authorization header.
  - Verifies signature and decodes subject.
  - Resolves user from database and attaches public user object to req.user.
  - Returns 401 when token is missing, invalid, or user not found.

- Refresh:
  - Requires a valid token.
  - Checks account activity and approval.
  - Issues a new token.

```mermaid
flowchart TD
Start(["protect middleware"]) --> Extract["Extract Bearer token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Verify["Verify JWT with secret"]
Verify --> Valid{"Valid?"}
Valid --> |No| Invalid["401 Token invalid"]
Valid --> Resolve["Resolve user by decoded id"]
Resolve --> Found{"User found?"}
Found --> |No| NotFound["401 User not found"]
Found --> Attach["Attach public user to req.user"]
Attach --> Next["next()"]
```

**Diagram sources**
- [auth.js:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

**Section sources**
- [auth.js:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

### Role-Based Access Control and Check-In Enforcement

- Roles:
  - Self-service roles: customer, waiter, chef, delivery.
  - Privileged roles: owner, manager.
  - Aliases map legacy names to canonical roles.
  - Owner and manager accounts cannot be self-created unless explicitly allowed.

- Authorization:
  - authorize middleware checks if the current user’s role is included in the allowed list.
  - Returns 403 with a descriptive message when unauthorized.

- Check-in requirement:
  - Staff roles (manager, waiter, chef, delivery) must be checked in to perform protected actions.
  - Owner and customer roles are exempt.
  - Fast path uses is_checked_in flag; fallback reads active shiftLog and self-heals the flag.
  - Returns 403 with code CHECK_IN_REQUIRED when enforcement fails.

```mermaid
flowchart TD
Start(["requireCheckIn middleware"]) --> HasUser{"req.user present?"}
HasUser --> |No| Unauthorized["401 Not authorized"]
HasUser --> |Yes| RoleCheck{"Role is owner or customer?"}
RoleCheck --> |Yes| Allow["Allow"]
RoleCheck --> |No| StaffCheck{"Staff role?"}
StaffCheck --> |No| Allow
StaffCheck --> |Yes| FlagCheck{"is_checked_in?"}
FlagCheck --> |Yes| Allow
FlagCheck --> |No| ShiftCheck["Query active shiftLog"]
ShiftCheck --> Active{"Active shift exists?"}
Active --> |Yes| Heal["Set is_checked_in=true"]
Heal --> Allow
Active --> |No| Deny["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:17-28](file://biryanibox-backend/routes/auth.js#L17-L28)
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Data Model and Security Fields

- User model includes:
  - Identity: id, name, first_name, last_name, email, phone.
  - Credentials: password_hash.
  - Verification: otp_code, otp_expires, is_verified.
  - Status: is_active, is_approved, is_checked_in, last_checkin_at, last_checkout_at.
  - Customer attributes: loyalty_points, order_count, total_spent, reward_coupons.
  - Delivery attributes: vehicle_type, driver_rating, delivery_count.
  - Recovery: reset_token, reset_expire.

- Security implications:
  - Sensitive fields are excluded from public payloads.
  - OTP and reset tokens are time-bound and hashed where appropriate.
  - Role resolution prevents escalation through registration inputs.

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

### Client-Side Authentication Implementation

- API layer:
  - Base URL configurable via environment.
  - Safe localStorage helpers avoid browser tracking prevention failures.
  - Global 401 interceptor clears stale tokens and dispatches a global event.
  - authAPI exposes login, register, send-otp, verify-otp, me, logout, forgot-password, and OTP-based reset methods.

- Context layer:
  - Initializes user from localStorage and validates via /me on app start.
  - Login flow returns user and token without immediately committing state; UI confirms role before commit.
  - Commit function persists token and user, then emits a login event.
  - Logout clears local state and cart-related storage.

- Pages:
  - Login.jsx implements staff login with role tabs and forgot-password OTP flow.
  - CustomerAuth.jsx implements customer sign-in, OTP-based registration, and forgot-password OTP flow.

```mermaid
sequenceDiagram
participant UI as "Login.jsx / CustomerAuth.jsx"
participant Context as "AuthContext.jsx"
participant API as "api.js"
participant Server as "routes/auth.js"
UI->>Context : login(email,password)
Context->>API : POST /auth/login
API->>Server : Forward request
Server-->>API : {success : true,token,user}
API-->>Context : Response
Context-->>UI : {success : true,user,token}
UI->>Context : commitLogin(user,token)
Context->>API : GET /auth/me (optional)
API-->>Context : Normalized user
Context-->>UI : State committed
```

**Diagram sources**
- [api.js:71-86](file://biryanibox-frontend/src/services/api.js#L71-L86)
- [AuthContext.jsx:72-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L72-L97)
- [Login.jsx:54-77](file://biryanibox-frontend/src/pages/Login.jsx#L54-L77)
- [CustomerAuth.jsx:83-98](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L83-L98)

**Section sources**
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

## Dependency Analysis
- Routes depend on:
  - Prisma for user queries and updates.
  - Middleware for JWT verification and authorization.
  - Services for hashing, OTP generation, and JWT signing.
  - Email providers (Resend or SMTP) for OTP and reset delivery.

- Middleware depends on:
  - JWT library for verification.
  - Prisma for user resolution and shift log checks.
  - Utils for public user serialization.

- Frontend depends on:
  - api.js for HTTP transport and error normalization.
  - AuthContext for state management and persistence.
  - Pages for user interactions and navigation.

```mermaid
graph LR
AuthRoute["routes/auth.js"] --> Middleware["middleware/auth.js"]
AuthRoute --> UserService["services/userService.js"]
AuthRoute --> Prisma["prisma/schema.prisma"]
Middleware --> Prisma
FrontendAPI["frontend/api.js"] --> AuthRoute
FrontendContext["frontend/AuthContext.jsx"] --> FrontendAPI
FrontendPages["frontend/Login.jsx / CustomerAuth.jsx"] --> FrontendContext
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

## Performance Considerations
- JWT verification performs a single database lookup per protected request; ensure indexes exist on user.id.
- Check-in enforcement includes a fast-path flag and a fallback query; maintain shiftLog indexes on user_id and status.
- Email delivery attempts two providers; configure at least one provider to avoid blocking OTP flows.
- Avoid repeated /me calls after login; the login response already contains full user data.
- Normalize and cache user objects on the client to reduce re-normalization overhead.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:

- 401 Not authorized:
  - Missing or malformed Authorization header.
  - Expired or tampered JWT.
  - Ensure client sends Bearer token and that JWT_SECRET and JWT_EXPIRE are configured.

- 401 Token invalid:
  - Signature mismatch or algorithm change.
  - Verify jwt.sign options and environment variables.

- 401 User not found:
  - Token references a deleted or migrated user.
  - Re-authenticate to obtain a fresh token.

- 403 Account deactivated or awaiting approval:
  - Check is_active and is_approved flags in the User model.
  - Admin must approve or activate the account.

- 403 CHECK_IN_REQUIRED:
  - Staff member has not checked in.
  - Call the check-in endpoint or ensure an active shiftLog row exists.

- 409 Email already registered:
  - Existing verified account or pending OTP flow.
  - Use login or resend OTP.

- 502 Could not send verification email:
  - Email provider misconfiguration or domain verification failure.
  - Configure RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS.

Error handling patterns:
- Requests return success: false with a message field.
- Some errors include a code field for machine-readable handling.
- Frontend normalizes errors and clears stale tokens on 401.

**Section sources**
- [auth.js:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:317-381](file://biryanibox-backend/routes/auth.js#L317-L381)
- [auth.js:383-427](file://biryanibox-backend/routes/auth.js#L383-L427)
- [auth.js:429-446](file://biryanibox-backend/routes/auth.js#L429-L446)
- [auth.js:448-529](file://biryanibox-backend/routes/auth.js#L448-L529)
- [auth.js:531-596](file://biryanibox-backend/routes/auth.js#L531-L596)
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)

## Conclusion
The authentication subsystem provides secure, role-aware flows for customers and staff, with robust OTP-based registration and password recovery. JWTs are generated and verified consistently, while middleware enforces authorization and shift check-in requirements. The frontend integrates cleanly with the backend, handling token persistence, error normalization, and user state synchronization. For production deployments, ensure proper configuration of secrets, email providers, and database indexes to maintain performance and reliability.

[No sources needed since this section summarizes without analyzing specific files]