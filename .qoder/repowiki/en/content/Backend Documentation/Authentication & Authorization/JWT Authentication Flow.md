# JWT Authentication Flow

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
- [auth_routes.js](file://biryanibox-backend/routes/auth.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [server.js](file://biryanibox-backend/server.js)
- [README.md](file://biryanibox-backend/README.md)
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
This document explains the complete JWT authentication flow used by Biryani Box. It covers token generation during login, storage on the frontend, verification on the backend using `jwt.verify()` with `JWT_SECRET`, and how user data is resolved from PostgreSQL and shaped for API consumers. It also documents error handling for expired or invalid tokens, integration patterns across protected routes, and practical guidance for implementing custom middleware and frontend authentication state.

## Project Structure
The JWT flow spans both backend and frontend:

- Backend
  - Token signing uses a service helper that reads `JWT_SECRET` and `JWT_EXPIRE`.
  - Middleware extracts the token from the `Authorization` header, verifies it against PostgreSQL, and attaches a safe user object to the request.
  - Routes use the middleware to protect endpoints and return consistent JSON responses.
- Frontend
  - A global HTTP client injects the stored token into every request.
  - An authentication context persists the token and user profile, validates the session on load, and clears state on 401.
  - A route guard waits for session validation before rendering protected pages.

```mermaid
graph TB
subgraph "Frontend"
FE_API["api.js<br/>HTTP client"]
FE_CTX["AuthContext.jsx<br/>Session state"]
FE_GUARD["ProtectedRoute.jsx<br/>Route guard"]
end
subgraph "Backend"
BE_SERVER["server.js<br/>Express app"]
BE_AUTH_ROUTES["routes/auth.js<br/>Login / Register / Refresh"]
BE_MIDDLEWARE["middleware/auth.js<br/>protect / optionalProtect / authorize"]
BE_USER_SERVICE["services/userService.js<br/>signToken()"]
BE_SERIALIZE["utils/serialize.js<br/>publicUser()"]
DB[("PostgreSQL")]
end
FE_API --> BE_SERVER
FE_CTX --> FE_API
FE_GUARD --> FE_CTX
BE_SERVER --> BE_AUTH_ROUTES
BE_AUTH_ROUTES --> BE_MIDDLEWARE
BE_AUTH_ROUTES --> BE_USER_SERVICE
BE_MIDDLEWARE --> DB
BE_MIDDLEWARE --> BE_SERIALIZE
```

**Diagram sources**
- [server.js:44-48](file://biryanibox-backend/server.js#L44-L48)
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [server.js:44-48](file://biryanibox-backend/server.js#L44-L48)
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Core Components
- Token signing
  - The backend signs tokens with `id` and `role` using `JWT_SECRET` and an expiration from `JWT_EXPIRE`.
- Token extraction and verification
  - The middleware extracts the bearer token from the `Authorization` header, verifies it, looks up the user in PostgreSQL, and returns a sanitized user object via `publicUser`.
- Protected and optional protection
  - `protect` enforces authentication; `optionalProtect` allows guest access while attaching a valid user when present.
- Role-based authorization
  - `authorize` checks the user’s role against allowed roles.
- Frontend token injection and session management
  - The HTTP client adds the token to requests; the auth context stores and validates the session; the route guard prevents unauthorized navigation.

**Section sources**
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-56](file://biryanibox-backend/middleware/auth.js#L10-L56)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Architecture Overview
The JWT lifecycle consists of three phases: issuance, storage, and verification.

```mermaid
sequenceDiagram
participant Client as "Frontend App"
participant AuthAPI as "auth.js (routes)"
participant UserService as "userService.js"
participant Prisma as "Prisma + PostgreSQL"
participant Middleware as "auth.js (middleware)"
participant Serialize as "serialize.js"
Note over Client,AuthAPI : Login phase
Client->>AuthAPI : POST /api/auth/login {email, password}
AuthAPI->>Prisma : Find user by email
Prisma-->>AuthAPI : User record
AuthAPI->>AuthAPI : Verify password hash
AuthAPI->>UserService : signToken(user)
UserService->>UserService : jwt.sign({ id, role }, JWT_SECRET, expiresIn)
UserService-->>AuthAPI : token
AuthAPI-->>Client : { success, token, user }
Note over Client,Middleware : Verification phase
Client->>Middleware : GET /api/auth/me Authorization : Bearer <token>
Middleware->>Middleware : extractToken(req)
Middleware->>Middleware : jwt.verify(token, JWT_SECRET)
Middleware->>Prisma : findUnique({ id })
Prisma-->>Middleware : User row
Middleware->>Serialize : publicUser(user)
Serialize-->>Middleware : Safe user with _id alias
Middleware-->>Client : { success, data : user }
```

**Diagram sources**
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)

## Detailed Component Analysis

### Token Generation During Login
- The login endpoint validates credentials, ensures the account is active and approved, then issues a JWT containing only `id` and `role`.
- The same signing function is reused by registration, OTP verification, refresh, and password reset flows.

```mermaid
flowchart TD
Start(["POST /api/auth/login"]) --> Validate["Validate email and password"]
Validate --> CheckUser{"User exists?"}
CheckUser --> |No| ErrCred["Return 401 Invalid credentials"]
CheckUser --> |Yes| MatchPwd["Compare password hash"]
MatchPwd --> PwdOK{"Password matches?"}
PwdOK --> |No| ErrCred
PwdOK --> |Yes| AccountCheck["Check is_active and approval"]
AccountCheck --> Sign["signToken(user)"]
Sign --> Respond["Return { success, token, user }"]
ErrCred --> End(["Exit"])
Respond --> End
```

**Diagram sources**
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

**Section sources**
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

### Token Payload Structure
- Payload fields:
  - `id`: user identifier
  - `role`: user role string
- Expiration:
  - Controlled by `JWT_EXPIRE` environment variable.
- Secret:
  - Controlled by `JWT_SECRET` environment variable.

Configuration reference:
- Example secret and expiration are documented in the backend README.

**Section sources**
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [README.md:24-24](file://biryanibox-backend/README.md#L24-L24)

### Token Storage Mechanisms
- Frontend storage keys:
  - `bb_token`: JWT string
  - `bb_user`: normalized user profile
- Persistence:
  - Stored in `localStorage` after successful login or registration.
- Cleanup:
  - Cleared on logout and on any 401 response.

**Section sources**
- [AuthContext.jsx:92-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L92-L97)
- [AuthContext.jsx:122-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L129)
- [api.js:18-23](file://biryanibox-frontend/src/services/api.js#L18-L23)

### Token Extraction and Verification
- Extraction:
  - Reads `Authorization: Bearer <token>` from the request header.
- Verification:
  - Uses `jwt.verify(token, process.env.JWT_SECRET)`.
- Database resolution:
  - Looks up the user by decoded `id` in PostgreSQL.
- Shaping:
  - Returns a sanitized user object via `publicUser`, which removes sensitive fields and adds `_id` alias for compatibility.

```mermaid
flowchart TD
Req(["Incoming Request"]) --> Extract["extractToken(req)"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Verify["jwt.verify(token, JWT_SECRET)"]
Verify --> Valid{"Valid signature?"}
Valid --> |No| Invalid["401 Token invalid"]
Valid --> |Yes| Lookup["prisma.user.findUnique({ id })"]
Lookup --> Found{"User found?"}
Found --> |No| NotFound["401 User not found"]
Found --> |Yes| Shape["publicUser(user)"]
Shape --> Attach["req.user = safe user"]
Attach --> Next["next()"]
```

**Diagram sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)

**Section sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)

### resolveUser Function
- Responsibilities:
  - Decode and verify the token.
  - Resolve the user from PostgreSQL.
  - Return a safe user object or null if missing.
- Output shape:
  - Includes all user fields except `password_hash`, plus an `_id` alias for legacy frontend compatibility.

```mermaid
classDiagram
class AuthService {
+resolveUser(token) Promise~User|null~
+extractToken(req) string|undefined
+protect(req,res,next) void
+optionalProtect(req,res,next) void
+authorize(roles)(req,res,next) void
}
class UserService {
+signToken(user) string
}
class Serialize {
+publicUser(user) object
}
class PrismaDB {
+user.findUnique(where) User
}
AuthService --> UserService : "uses signToken at routes"
AuthService --> PrismaDB : "resolves user by id"
AuthService --> Serialize : "shapes user"
```

**Diagram sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)

**Section sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [serialize.js:30-39](file://biryanibox-backend/utils/serialize.js#L30-L39)

### Error Handling for Expired or Invalid Tokens
- Backend:
  - Missing token: 401 Not authorized.
  - Invalid/expired token: 401 Token invalid.
  - Verified but user not found: 401 User not found.
- Frontend:
  - On 401, the HTTP client clears stored tokens and user data, dispatches a global event, and throws a standardized error.
  - Login failures surface the server message instead of generic errors.

```mermaid
sequenceDiagram
participant FE as "Frontend api.js"
participant BE as "Backend middleware"
FE->>BE : Request with Authorization
BE-->>FE : 401 { success : false, message }
FE->>FE : clearAuthOnUnauthorized()
FE->>FE : throw Error('401')
FE-->>Caller : Error with code/message
```

**Diagram sources**
- [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

**Section sources**
- [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

### Integration Patterns Across Protected Routes
- Protecting routes:
  - Use `protect` middleware to require a valid token.
  - Combine with `authorize([...roles])` for role-based access.
- Optional protection:
  - Use `optionalProtect` for endpoints that work for guests but attach a user when authenticated.
- Server wiring:
  - Express mounts `/api/auth` under the main application.

```mermaid
flowchart LR
Route["Route Handler"] --> MW1["protect"]
MW1 --> MW2["authorize(['owner','manager'])"]
MW2 --> Handler["Business Logic"]
```

**Diagram sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [server.js:44-48](file://biryanibox-backend/server.js#L44-L48)

**Section sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [server.js:44-48](file://biryanibox-backend/server.js#L44-L48)

### Frontend Authentication State Management
- Session initialization:
  - On mount, if a token exists, call `/api/auth/me` to validate it and populate user state.
- Global 401 handling:
  - Any 401 clears local storage and notifies the context to reset state.
- Login commit:
  - After successful login, store token and user, then update React state.
- Logout:
  - Calls the backend logout endpoint and clears local storage.

```mermaid
sequenceDiagram
participant App as "App"
participant Ctx as "AuthContext"
participant API as "api.js"
App->>Ctx : Mount provider
Ctx->>API : GET /api/auth/me
API-->>Ctx : User data or 401
alt Valid
Ctx->>Ctx : setUser(user), setAuthReady(true)
else 401
Ctx->>Ctx : remove tokens, setUser(null)
end
```

**Diagram sources**
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

**Section sources**
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

### Practical Examples

#### Implementing JWT Authentication in Custom Middleware
- To protect a new route:
  - Import `protect` and optionally `authorize` from the middleware module.
  - Apply them before your handler logic.
- For guest-friendly endpoints:
  - Use `optionalProtect` so unauthenticated requests continue without error.

Reference paths:
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)

#### Handling Authentication State in Frontend Applications
- Inject the token automatically:
  - The HTTP client includes `Authorization: Bearer <token>` when available.
- Validate session on app start:
  - The auth context calls `/api/auth/me` and updates state accordingly.
- Handle 401 globally:
  - The client clears tokens and dispatches an event; the context listens and resets state.

Reference paths:
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)

#### Using ProtectedRoute for Role-Based Access
- Wrap protected pages with `ProtectedRoute`.
- Pass `allowedRoles` to restrict access by role.
- The guard waits for session validation before redirecting.

Reference paths:
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Dependency Analysis
- Backend dependencies
  - `jsonwebtoken` for signing and verifying tokens.
  - Prisma for PostgreSQL queries.
  - `bcryptjs` for password hashing.
- Configuration
  - `JWT_SECRET` and `JWT_EXPIRE` control signing and verification.
- Coupling
  - Middleware depends on `jsonwebtoken`, Prisma, and serialization utilities.
  - Routes depend on middleware and signing utility.
  - Frontend depends on HTTP client and auth context.

```mermaid
graph TB
JWT["jsonwebtoken"]
PRISMA["Prisma"]
BCrypt["bcryptjs"]
AUTHMW["middleware/auth.js"]
ROUTES["routes/auth.js"]
SERVE["server.js"]
FEAPI["frontend api.js"]
FECTX["frontend AuthContext.jsx"]
AUTHMW --> JWT
AUTHMW --> PRISMA
AUTHMW --> SERVE
ROUTES --> AUTHMW
ROUTES --> BCrypt
SERVE --> ROUTES
FEAPI --> ROUTES
FECTX --> FEAPI
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [server.js:44-48](file://biryanibox-backend/server.js#L44-L48)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth_routes.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [server.js:44-48](file://biryanibox-backend/server.js#L44-L48)
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)

## Performance Considerations
- Token verification cost
  - Each protected request performs a database lookup by user ID. Keep payloads minimal (`id`, `role`) to avoid unnecessary processing.
- Database query efficiency
  - Ensure an index on the user `id` field for fast lookups.
- Frontend network overhead
  - Avoid redundant `/api/auth/me` calls; rely on the context’s initial validation and global 401 handling.
- Expiration strategy
  - Tune `JWT_EXPIRE` to balance security and UX. Shorter lifetimes reduce risk but increase refresh frequency.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:

- 401 Not authorized
  - Cause: Missing or malformed `Authorization` header.
  - Fix: Ensure the frontend sends `Authorization: Bearer <token>`.
- 401 Token invalid
  - Cause: Expired or tampered token, or mismatched `JWT_SECRET`.
  - Fix: Refresh the token or re-login; verify `JWT_SECRET` configuration.
- 401 User not found
  - Cause: Token verified but no matching user in PostgreSQL.
  - Fix: Re-login to obtain a fresh token.
- Frontend stuck on loading
  - Cause: Initial `/api/auth/me` failed or never completed.
  - Fix: Clear `bb_token` and `bb_user` from localStorage and reload.

**Section sources**
- [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)
- [AuthContext.jsx:5-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L38)

## Conclusion
Biryani Box’s JWT authentication is built around a small, focused set of components:
- Signing tokens with `id` and `role` using `JWT_SECRET` and `JWT_EXPIRE`.
- Verifying tokens and resolving users from PostgreSQL in middleware.
- Returning sanitized user objects via `publicUser`.
- Persisting tokens and profiles in the frontend and validating sessions on startup.
- Centralized error handling for expired or invalid tokens.

Following the patterns described here will help you implement secure, maintainable authentication flows across custom middleware and frontend applications.