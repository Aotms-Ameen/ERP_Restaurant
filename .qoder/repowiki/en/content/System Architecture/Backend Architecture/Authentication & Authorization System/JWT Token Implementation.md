# JWT Token Implementation

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [auth_routes.js](file://biryanibox-backend/routes/auth.js)
- [package.json](file://biryanibox-backend/package.json)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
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
This document explains the JWT token implementation used across the backend and frontend for authentication, authorization, and session management. It covers token generation during login, verification via jwt.verify(), extraction from Authorization headers, user resolution against the database, expiration handling, and security measures including the JWT secret configuration. It also provides guidance on client-side storage, refresh flows, and error handling for invalid or expired tokens.

## Project Structure
The JWT flow spans a small set of focused modules:
- Backend middleware validates tokens and enforces roles.
- A service helper signs tokens with an exp field.
- Auth routes issue tokens after successful login and provide refresh.
- Frontend stores tokens securely, attaches them to requests, and guards routes based on auth state.

```mermaid
graph TB
subgraph "Backend"
MW["middleware/auth.js<br/>protect, optionalProtect, authorize"]
SVC["services/userService.js<br/>signToken()"]
ROUTE["routes/auth.js<br/>login, refresh, me"]
DB[("Postgres via Prisma")]
end
subgraph "Frontend"
CTX["context/AuthContext.jsx<br/>store token, call /me"]
API["services/api.js<br/>Authorization header, 401 cleanup"]
PR["components/ProtectedRoute.jsx<br/>role-based guard"]
end
API --> |POST /auth/login| ROUTE
ROUTE --> |jwt.sign| SVC
SVC --> |JWT_SECRET, expiresIn| SVC
API --> |GET /auth/me| ROUTE
ROUTE --> |jwt.verify + resolveUser| MW
MW --> DB
CTX --> API
PR --> CTX
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth_routes.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth_routes.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Core Components
- Token signing: signToken(user) creates a compact JWT containing id and role, signed with process.env.JWT_SECRET and an expiry from process.env.JWT_EXPIRE.
- Token verification: jwt.verify(token, process.env.JWT_SECRET) is used inside resolveUser() to validate signatures and timestamps before querying the database.
- Token extraction: extractToken(req) reads the Bearer token from the Authorization header.
- Protection middleware: protect() requires a valid token; optionalProtect() allows guest access when no token is present.
- Role enforcement: authorize(...roles) restricts endpoints by role.
- Refresh: POST /api/auth/refresh issues a new token for authenticated users whose account is active and approved.

Key responsibilities are split between:
- services/userService.js for signing
- middleware/auth.js for verification and protection
- routes/auth.js for issuing and refreshing tokens
- frontend context and API layer for storage and request headers

**Section sources**
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-56](file://biryanibox-backend/middleware/auth.js#L10-L56)
- [auth_routes.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)

## Architecture Overview
The JWT lifecycle consists of issuance, transport, verification, and refresh.

```mermaid
sequenceDiagram
participant Client as "Frontend (AuthContext)"
participant API as "api.js (headers, 401)"
participant Route as "routes/auth.js"
participant Service as "services/userService.js"
participant Middleware as "middleware/auth.js"
participant DB as "Prisma (Postgres)"
Note over Client,API : Login flow
Client->>API : POST /auth/login {email,password}
API->>Route : forward request
Route->>DB : find user by email
Route->>Route : match password
Route->>Service : signToken(user)
Service-->>Route : JWT {id,role}, expiresIn
Route-->>Client : {token,user}
Note over Client,Middleware : Protected request
Client->>API : GET /auth/me (Authorization : Bearer <token>)
API->>Route : forward request
Route->>Middleware : protect()
Middleware->>Middleware : extractToken(req)
Middleware->>Middleware : jwt.verify(token, JWT_SECRET)
Middleware->>DB : prisma.user.findUnique({id})
DB-->>Middleware : user
Middleware-->>Route : req.user
Route-->>Client : user data
```

**Diagram sources**
- [auth_routes.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Detailed Component Analysis

### Token Generation During Login
- The login route verifies credentials, checks account status, and issues a JWT using signToken().
- signToken() encodes id and role, sets an expiry from environment, and signs with JWT_SECRET.
- The response includes both token and a normalized user payload.

```mermaid
flowchart TD
Start(["POST /api/auth/login"]) --> Validate["Validate email/password"]
Validate --> CheckUser{"User exists and verified?"}
CheckUser --> |No| Err401["Return 401 Invalid credentials"]
CheckUser --> |Yes| StatusCheck{"is_active and approved?"}
StatusCheck --> |No| Err403["Return 403 Account not allowed"]
StatusCheck --> |Yes| Sign["signToken(user)"]
Sign --> Respond["Return {success:true, token, user}"]
```

**Diagram sources**
- [auth_routes.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

**Section sources**
- [auth_routes.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

### Token Verification and User Resolution
- protect() extracts the Bearer token, calls resolveUser(), which uses jwt.verify() with JWT_SECRET and then queries the database for the user by id.
- If verification fails or the user is not found, a 401 is returned.
- optionalProtect() treats missing or invalid tokens as guest access without erroring.

```mermaid
flowchart TD
Enter(["protect()"]) --> Extract["extractToken(req)"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Verify["resolveUser(token)"]
Verify --> Decode["jwt.verify(token, JWT_SECRET)"]
Decode --> Query["prisma.user.findUnique({id})"]
Query --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> |Yes| Attach["req.user = publicUser(user)"]
Attach --> Next["next()"]
```

**Diagram sources**
- [auth.js:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [auth.js:10-14](file://biryanibox-backend/middleware/auth.js#L10-L14)

**Section sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)

### Token Extraction from Authorization Headers
- extractToken(req) looks for Authorization: Bearer <token>.
- The frontend api.js always attaches Authorization if a token exists in localStorage.

```mermaid
flowchart TD
Req(["Incoming Request"]) --> Header{"Authorization header starts with 'Bearer'?"}
Header --> |Yes| Split["Split and return token"]
Header --> |No| Undefined["Return undefined"]
```

**Diagram sources**
- [auth.js:16-21](file://biryanibox-backend/middleware/auth.js#L16-L21)
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)

**Section sources**
- [auth.js:16-21](file://biryanibox-backend/middleware/auth.js#L16-L21)
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)

### resolveUser Function and Database Validation
- resolveUser(token) decodes and verifies the token, then fetches the user by id from Postgres.
- It returns a sanitized user object suitable for downstream routes.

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
class PrismaClient {
+user.findUnique(where) User
}
AuthService --> UserService : "uses signToken()"
AuthService --> PrismaClient : "reads user by id"
```

**Diagram sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

**Section sources**
- [auth.js:10-35](file://biryanibox-backend/middleware/auth.js#L10-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)

### Expiration Handling
- Tokens include an expiry set by process.env.JWT_EXPIRE during signing.
- jwt.verify() rejects expired tokens automatically, causing protect() to respond with 401.
- The frontend clears stale tokens on any 401 response and resets auth state.

```mermaid
flowchart TD
Expired(["Expired or invalid token"]) --> VerifyFail["jwt.verify throws"]
VerifyFail --> Catch["catch block in protect()"]
Catch --> Response["401 Token invalid"]
Response --> Frontend["api.js detects 401"]
Frontend --> Cleanup["Clear bb_token and bb_user"]
Cleanup --> Event["Dispatch bb:unauthorized"]
```

**Diagram sources**
- [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)
- [AuthContext.jsx:40-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L40-L49)

**Section sources**
- [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)
- [AuthContext.jsx:40-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L40-L49)

### Security Measures and Configuration
- JWT_SECRET: Used to sign and verify tokens. Must be kept secret and consistent across deployments.
- JWT_EXPIRE: Controls token lifetime; shorter lifetimes reduce risk window.
- Password hashing: bcryptjs is used for secure password storage and comparison.
- Role-based access: authorize() enforces allowed roles per endpoint.
- Optional protection: optionalProtect() enables guest flows without failing on missing tokens.

Configuration references:
- Signing uses process.env.JWT_SECRET and process.env.JWT_EXPIRE.
- Verification uses process.env.JWT_SECRET.

**Section sources**
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [auth.js:10-56](file://biryanibox-backend/middleware/auth.js#L10-L56)
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)

### Examples: Login, Middleware Integration, and Error Handling
- Login example:
  - Call POST /api/auth/login with email and password.
  - On success, store token in localStorage and attach it to subsequent requests.
  - Reference: [auth_routes.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422), [AuthContext.jsx:72-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L72-L97), [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16).

- Middleware integration for protected routes:
  - Use protect() on routes that require authentication.
  - Use authorize('owner','manager') for admin-only endpoints.
  - Reference: [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56).

- Error handling for invalid/expired tokens:
  - Backend returns 401 with a message.
  - Frontend clears stored tokens and dispatches an unauthorized event to reset UI state.
  - Reference: [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35), [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48).

**Section sources**
- [auth_routes.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)
- [AuthContext.jsx:72-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L72-L97)

### Best Practices: Client-Side Storage and Refresh Mechanisms
- Store the JWT in localStorage under a stable key and attach it to every request via Authorization: Bearer.
- Validate the session on app start by calling /auth/me; clear local state on failure.
- Implement a refresh flow:
  - When a protected request receives 401, attempt to refresh the token via POST /api/auth/refresh.
  - On success, replace the stored token and retry the original request.
  - On failure, log out and redirect to login.
- Keep token lifetimes short and use refresh to minimize exposure.

References:
- Storing and attaching tokens: [AuthContext.jsx:92-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L92-L97), [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)
- Session validation on startup: [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)
- Refresh endpoint: [auth_routes.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)

**Section sources**
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)
- [AuthContext.jsx:92-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L92-L97)
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)
- [auth_routes.js:440-446](file://biryanibox-backend/routes/auth.js#L440-L446)

## Dependency Analysis
The JWT system depends on:
- jsonwebtoken for signing and verifying tokens.
- bcryptjs for password hashing.
- Prisma client for user lookup during verification.
- Express middleware for request interception and role checks.

```mermaid
graph LR
JWT["jsonwebtoken"] --> SVC["services/userService.js"]
JWT --> MW["middleware/auth.js"]
BC["bcryptjs"] --> SVC
PRISMA["@prisma/client"] --> MW
EXPRESS["express"] --> ROUTE["routes/auth.js"]
ROUTE --> SVC
ROUTE --> MW
```

**Diagram sources**
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)
- [userService.js:1-8](file://biryanibox-backend/services/userService.js#L1-L8)
- [auth.js:1-3](file://biryanibox-backend/middleware/auth.js#L1-L3)
- [auth_routes.js:1-14](file://biryanibox-backend/routes/auth.js#L1-L14)

**Section sources**
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)
- [userService.js:1-8](file://biryanibox-backend/services/userService.js#L1-L8)
- [auth.js:1-3](file://biryanibox-backend/middleware/auth.js#L1-L3)
- [auth_routes.js:1-14](file://biryanibox-backend/routes/auth.js#L1-L14)

## Performance Considerations
- jwt.verify() is fast but still performs cryptographic operations; keep token payloads minimal (id and role only).
- Avoid unnecessary database reads: resolveUser() already performs a single lookup by id; reuse req.user in downstream handlers.
- Short-lived tokens reduce server load from long sessions but increase refresh frequency; balance based on UX needs.
- Centralize 401 handling in the frontend to avoid repeated failed requests.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Not authorized:
  - Ensure Authorization header contains a valid Bearer token.
  - Confirm JWT_SECRET matches between signing and verification.
  - Check token expiry; refresh if necessary.
  - References: [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35), [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48).

- 401 User not found:
  - The decoded id does not exist in the database; re-login to obtain a fresh token.
  - Reference: [auth.js:24-35](file://biryanibox-backend/middleware/auth.js#L24-L35).

- 403 Role not authorized:
  - The user’s role is not included in the required roles list.
  - Reference: [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56).

- Frontend stuck in loading:
  - Ensure /auth/me resolves; if it fails, local state is cleared and authReady becomes true.
  - Reference: [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38).

**Section sources**
- [auth.js:24-56](file://biryanibox-backend/middleware/auth.js#L24-L56)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

## Conclusion
The JWT implementation provides a concise and secure authentication flow:
- Tokens are signed with id and role, validated with jwt.verify(), and resolved against the database.
- Middleware protects routes and enforces roles, while optional protection supports guest flows.
- The frontend manages token storage, request headers, and session validation, with robust 401 handling and a refresh pathway.
Adhering to best practices—short token lifetimes, secure secret management, and centralized error handling—ensures a resilient and maintainable authentication system.

[No sources needed since this section summarizes without analyzing specific files]