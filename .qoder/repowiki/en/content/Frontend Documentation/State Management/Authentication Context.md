# Authentication Context

<cite>
**Referenced Files in This Document**
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [Login.jsx](file://biryanibox-frontend/src/pages/Login.jsx)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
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
This document explains the authentication state management system built around the `AuthProvider` React context. It covers how login, register, logout, and user updates are handled; how JWT tokens are stored and used; how user data is normalized; how the `authReady` flag prevents race conditions during initial verification; and how custom events coordinate cross-component behavior. It also provides guidance for consuming the context, handling loading and errors, integrating role-based access control, and addressing security and session concerns.

## Project Structure
The authentication flow spans frontend context, API service, protected routing, and backend authentication routes and middleware.

```mermaid
graph TB
subgraph "Frontend"
AC["AuthProvider<br/>AuthContext.jsx"]
CTX["AuthContext export<br/>contexts.js"]
HOOKS["useAuth hook<br/>useContextHooks.js"]
API["HTTP client + interceptors<br/>api.js"]
PR["ProtectedRoute<br/>ProtectedRoute.jsx"]
LOGIN["Login page<br/>Login.jsx"]
end
subgraph "Backend"
AUTH_ROUTES["Auth routes<br/>routes/auth.js"]
AUTH_MW["JWT protect / authorize<br/>middleware/auth.js"]
end
AC --> CTX
AC --> API
HOOKS --> CTX
PR --> HOOKS
LOGIN --> HOOKS
API --> AUTH_ROUTES
AUTH_ROUTES --> AUTH_MW
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)
- [api.js:1-87](file://biryanibox-frontend/src/services/api.js#L1-L87)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-87](file://biryanibox-frontend/src/services/api.js#L1-L87)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Core Components
- `AuthProvider`: Manages `user`, `loading`, `error`, and `authReady`. Provides `login`, `commitLogin`, `register`, `logout`, and `updateUser`. Normalizes user data and persists token/user to `localStorage`.
- `useAuth`: Hook that exposes the auth context to components.
- `ProtectedRoute`: Guards routes using `authReady` and `user.role`, preventing flash redirects and enforcing role-based access.
- `Login`: Orchestrates two-step staff login with role validation before committing state.
- `api.js`: HTTP client that attaches Bearer tokens, handles 401 responses, and dispatches a global `bb:unauthorized` event.
- Backend `routes/auth.js`: Implements login, register, OTP flows, refresh, and `/me`.
- Backend `middleware/auth.js`: Verifies JWTs, resolves users, and enforces roles.

Key responsibilities:
- State normalization ensures consistent fields across UI.
- `authReady` prevents premature navigation decisions.
- Custom events (`bb:login`, `bb:unauthorized`) enable decoupled communication.
- Role checks occur both on the client (routing) and server (API).

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [api.js:1-87](file://biryanibox-frontend/src/services/api.js#L1-L87)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Architecture Overview
The authentication architecture uses a layered approach:
- Frontend context owns UI state and persistence.
- API layer centralizes token injection and error handling.
- Backend validates tokens and authorizes requests by role.

```mermaid
sequenceDiagram
participant User as "User"
participant Login as "Login.jsx"
participant AuthCtx as "AuthProvider"
participant Api as "api.js"
participant Server as "Backend /auth"
participant Route as "ProtectedRoute"
User->>Login : Enter credentials
Login->>AuthCtx : login(email, password)
AuthCtx->>Api : POST /auth/login
Api->>Server : Request with Authorization header
Server-->>Api : { success, token, user }
Api-->>AuthCtx : Response
AuthCtx-->>Login : { success, user, token }
Login->>AuthCtx : commitLogin(user, token)
AuthCtx->>AuthCtx : Persist bb_token, bb_user
AuthCtx->>AuthCtx : Dispatch bb : login
Login->>Route : Navigate to dashboard
Route->>AuthCtx : Read user, authReady
Route-->>User : Render protected content
```

**Diagram sources**
- [Login.jsx:54-77](file://biryanibox-frontend/src/pages/Login.jsx#L54-L77)
- [AuthContext.jsx:72-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L72-L97)
- [api.js:72-86](file://biryanibox-frontend/src/services/api.js#L72-L86)
- [auth.js:383-421](file://biryanibox-backend/routes/auth.js#L383-L421)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Detailed Component Analysis

### AuthProvider
Responsibilities:
- Initialize user from `localStorage` and verify via `/auth/me`.
- Maintain `authReady` to prevent race conditions during initial verification.
- Listen for `bb:unauthorized` to clear stale sessions.
- Normalize user data into a stable shape.
- Provide `login`, `commitLogin`, `register`, `logout`, and `updateUser`.

Important behaviors:
- On app start, if no token exists, `authReady` becomes true immediately.
- If a token exists, it calls `/auth/me`; on failure, clears token and user, then sets `authReady`.
- `login` returns normalized user and token but does not persist until `commitLogin` is called.
- `commitLogin` persists token and user, updates context, and dispatches `bb:login`.
- `register` persists token and user, then fetches full profile via `/auth/me`.
- `logout` calls backend, clears local storage, and resets state.
- `updateUser` merges updates, re-normalizes avatar when needed, and persists changes.

```mermaid
flowchart TD
Start(["App mount"]) --> CheckToken{"Has bb_token?"}
CheckToken --> |No| ReadyTrue["Set authReady = true"]
CheckToken --> |Yes| MeCall["Call /auth/me"]
MeCall --> MeOk{"Success?"}
MeOk --> |Yes| SaveUser["Normalize + save bb_user"]
MeOk --> |No| ClearState["Remove bb_token, bb_user, setUser(null)"]
SaveUser --> ReadyTrue
ClearState --> ReadyTrue
ReadyTrue --> WaitEvents["Listen for bb:unauthorized"]
WaitEvents --> End(["Render children"])
```

**Diagram sources**
- [AuthContext.jsx:18-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L49)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### useAuth Hook
- Exposes `AuthContext` through a simple hook so components can consume `user`, `loading`, `error`, `authReady`, and action functions without importing context directly.

Usage pattern:
- Import `useAuth` from the hooks file.
- Destructure required fields and actions.
- Handle `loading` and `error` states in UI.

**Section sources**
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)

### ProtectedRoute
Behavior:
- Waits for `authReady` before making any redirect decision.
- Redirects unauthenticated users to `/auth`.
- Routes riders to `/rider` when appropriate.
- Enforces `allowedRoles` and avoids redirect loops by navigating to safe fallbacks.

```mermaid
flowchart TD
GuardStart(["Render route"]) --> ReadyCheck{"authReady?"}
ReadyCheck --> |No| ShowLoading["Show verifying session"]
ReadyCheck --> |Yes| HasUser{"user present?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| RiderCheck{"Role delivery/rider?"}
RiderCheck --> |Yes| ToRider["Navigate to /rider"]
RiderCheck --> |No| RoleCheck{"allowedRoles includes role?"}
RoleCheck --> |No| Fallback["Navigate to / or /auth"]
RoleCheck --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Login Page
Flow:
- Validates inputs.
- Calls `login` to verify credentials without touching state.
- Compares returned role against selected tab permissions.
- Only calls `commitLogin` when role matches, then navigates.

Error handling:
- Displays generic messages for invalid credentials.
- Uses `loading` to disable submit while authenticating.

Forgot-password:
- Sends OTP, verifies OTP, and resets password via dedicated endpoints.

**Section sources**
- [Login.jsx:54-77](file://biryanibox-frontend/src/pages/Login.jsx#L54-L77)
- [Login.jsx:79-108](file://biryanibox-frontend/src/pages/Login.jsx#L79-L108)

### API Layer and Token Handling
- Attaches `Authorization: Bearer <token>` automatically when `bb_token` exists.
- On 401, removes `bb_token` and `bb_user`, then dispatches `bb:unauthorized`.
- For login endpoints, throws descriptive errors instead of clearing state prematurely.
- Exposes `authAPI` methods for all authentication operations.

```mermaid
sequenceDiagram
participant Caller as "Caller"
participant Api as "api.js request()"
participant Server as "Backend"
Caller->>Api : request('/auth/me')
Api->>Server : GET with Bearer token
Server-->>Api : 401 Unauthorized
Api->>Api : remove bb_token, bb_user
Api->>Api : dispatch bb : unauthorized
Api-->>Caller : throw Error('401')
```

**Diagram sources**
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)

**Section sources**
- [api.js:1-87](file://biryanibox-frontend/src/services/api.js#L1-L87)

### Backend Authentication and Roles
- `POST /auth/login` validates credentials, account status, and approval, returning a JWT and user payload.
- `GET /auth/me` requires a valid token and returns sanitized user data.
- `POST /auth/register` creates accounts with validated roles and returns a JWT.
- Middleware `protect` verifies JWTs and populates `req.user`.
- Middleware `authorize` enforces role-based access.

```mermaid
classDiagram
class ProtectMiddleware {
+protect(req, res, next)
+optionalProtect(req, res, next)
+authorize(...roles)(req, res, next)
}
class AuthRoutes {
+login()
+register()
+me()
+logout()
+refresh()
}
ProtectMiddleware <.. AuthRoutes : "wraps endpoints"
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)

**Section sources**
- [auth.js:383-446](file://biryanibox-backend/routes/auth.js#L383-L446)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Dependency Analysis
- `AuthProvider` depends on `AuthContext` and `authAPI`.
- `ProtectedRoute` depends on `useAuth`.
- `Login` depends on `useAuth` and `authAPI`.
- `api.js` depends on `localStorage` and environment variables for base URL.
- Backend routes depend on Prisma and JWT middleware.

```mermaid
graph LR
AuthContext["AuthContext.jsx"] --> Contexts["contexts.js"]
AuthContext --> Api["api.js"]
UseAuth["useContextHooks.js"] --> Contexts
ProtectedRoute["ProtectedRoute.jsx"] --> UseAuth
Login["Login.jsx"] --> UseAuth
Login --> Api
Api --> BackendAuth["routes/auth.js"]
BackendAuth --> Middleware["middleware/auth.js"]
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [api.js:1-87](file://biryanibox-frontend/src/services/api.js#L1-L87)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-87](file://biryanibox-frontend/src/services/api.js#L1-L87)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Performance Considerations
- Avoid redundant network calls: `login` returns full user data; `commitLogin` persists without an extra `/auth/me` call to prevent race conditions.
- Use `authReady` to defer rendering and routing until verification completes.
- Normalize user data once per response to minimize downstream transformations.
- Keep localStorage writes minimal and wrapped in try/catch to avoid blocking UI.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Stale token after browser restart:
  - The provider reads `bb_token` and verifies via `/auth/me`. On failure, it clears token and user, then sets `authReady`.
- Unexpected redirects:
  - Ensure `authReady` is true before relying on `user`. `ProtectedRoute` shows a loading indicator while verifying.
- 401 cascading errors:
  - The API interceptor clears `bb_token` and `bb_user` and dispatches `bb:unauthorized`. `AuthProvider` listens and resets state.
- Wrong role for login tab:
  - `Login` validates role before calling `commitLogin`. Do not persist state unless role matches.
- Profile updates not reflected:
  - Use `updateUser` to merge changes and persist `bb_user`. Avatar is re-normalized when `avatar_url` changes.

Security considerations:
- Tokens are stored in `localStorage` and attached as Bearer headers.
- Backend verifies JWTs and resolves users from the database.
- Sensitive fields are excluded from `/me` responses.
- Role enforcement occurs on both client (routing) and server (API).

Session management:
- Logout clears local storage and calls backend logout endpoint.
- Refresh endpoint can renew tokens for active sessions.

**Section sources**
- [AuthContext.jsx:18-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L49)
- [AuthContext.jsx:122-143](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L143)
- [api.js:18-48](file://biryanibox-frontend/src/services/api.js#L18-L48)
- [ProtectedRoute.jsx:8-19](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L8-L19)
- [Login.jsx:54-77](file://biryanibox-frontend/src/pages/Login.jsx#L54-L77)
- [auth.js:429-446](file://biryanibox-backend/routes/auth.js#L429-L446)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Conclusion
The `AuthProvider` centralizes authentication state, normalizes user data, and coordinates with the API layer to manage JWT lifecycle and session integrity. The `authReady` mechanism prevents race conditions, while custom events enable robust cross-component communication. Combined with `ProtectedRoute` and backend middleware, the system enforces secure, role-aware access across the application. Following the patterns described here will help you integrate new features safely and maintain consistent authentication behavior.

[No sources needed since this section summarizes without analyzing specific files]