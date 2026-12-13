# Role-Based Access Control

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [auth_routes.js](file://biryanibox-backend/routes/auth.js)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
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
This document explains the role-based access control system used by Biryani Box. It covers the supported user roles, how authorization is enforced on the backend, how frontend route guards protect pages, and how to extend or customize permissions for new roles or features. The goal is to make the security model clear for both developers and operators while keeping implementation details traceable to the source code.

## Project Structure
The RBAC system spans three main areas:
- Backend middleware that validates tokens and checks roles.
- Route handlers that apply role restrictions per endpoint.
- Frontend components that guard routes and adapt UI based on the current user’s role.

```mermaid
graph TB
subgraph "Frontend"
FR["ProtectedRoute.jsx"]
AC["AuthContext.jsx"]
DP["Dashboard.jsx"]
end
subgraph "Backend"
MW["middleware/auth.js"]
DR["routes/dashboard.js"]
UR["routes/users.js"]
AR["routes/auth.js"]
DB[("PostgreSQL via Prisma")]
end
FR --> AC
DP --> FR
AC --> AR
DR --> MW
UR --> MW
MW --> DB
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

## Core Components
- Roles: customer, waiter, chef, manager, owner (plus legacy aliases such as delivery).
- Backend authorization:
  - Token verification and user resolution.
  - Role check against an allowed list.
  - Optional staff check-in enforcement.
- Frontend protection:
  - Auth context holds the current user and token.
  - Route guard enforces authentication and role-based navigation.
  - Dashboard UI adapts menus and actions per role.

Key responsibilities:
- Middleware ensures only authenticated users reach protected endpoints and that their role is permitted.
- Routes declare which roles can call them.
- Frontend prevents unauthorized navigation and hides restricted UI elements.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)

## Architecture Overview
The authorization flow combines JWT validation, role checking, and optional shift check-in enforcement. The frontend mirrors this with a route guard and context-driven UI adaptation.

```mermaid
sequenceDiagram
participant FE as "Frontend ProtectedRoute"
participant API as "Express Router"
participant MW as "Auth Middleware"
participant DB as "Prisma / PostgreSQL"
FE->>API : "Request with Authorization header"
API->>MW : "protect()"
MW->>DB : "Resolve user by JWT subject"
DB-->>MW : "User record"
MW-->>API : "req.user attached"
API->>MW : "authorize('owner','manager')"
MW-->>API : "Allow or 403"
API-->>FE : "Response or error"
```

**Diagram sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [dashboard.js:62-62](file://biryanibox-backend/routes/dashboard.js#L62-L62)

## Detailed Component Analysis

### User Roles and Data Model
Roles are stored as a plain string field on the user model. Legacy values are preserved for compatibility. The schema documents canonical roles and legacy aliases.

- Canonical roles include customer, staff, manager, owner, captain, chef, rider.
- Legacy roles include waiter, delivery, servant, helper, cleaner, security.
- Self-service signup maps legacy aliases to canonical roles.

```mermaid
erDiagram
USER {
string id PK
string name
string email
string role
boolean is_active
boolean is_approved
boolean is_checked_in
}
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [auth_routes.js:17-44](file://biryanibox-backend/routes/auth.js#L17-L44)

### Backend Authorization Middleware
The middleware provides:
- protect(): verifies JWT, resolves user from database, attaches req.user.
- authorize(...roles): returns 403 if the user’s role is not in the allowed list.
- requireCheckIn(): enforces shift check-in for staff roles; owner and customer bypass.

```mermaid
flowchart TD
Start(["Incoming Request"]) --> Extract["Extract Bearer Token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Verify["Verify JWT and resolve user"]
Verify --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> Attach["Attach req.user"]
Attach --> CheckRole["authorize(...allowed)"]
CheckRole --> Allowed{"Role allowed?"}
Allowed --> |No| Forbidden["403 Role not authorized"]
Allowed --> |Yes| Next["Proceed to handler"]
```

**Diagram sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Protecting Endpoints by Role
Routes declare required roles using the authorize middleware. Examples:
- Dashboard endpoints require owner or manager.
- Users listing allows owner, manager, and waiter (with additional filtering).
- Staff management operations enforce hierarchical permission checks.

```mermaid
flowchart LR
A["GET /api/dashboard/command-hub"] --> P["protect()"]
P --> R["authorize('owner','manager')"]
R --> H["Handler logic"]
U["GET /api/users"] --> P2["protect()"]
P2 --> R2["authorize('owner','manager','waiter')"]
R2 --> F["Filter by requester role"]
F --> H2["Return safe user data"]
```

**Diagram sources**
- [dashboard.js:62-62](file://biryanibox-backend/routes/dashboard.js#L62-L62)
- [users.js:65-83](file://biryanibox-backend/routes/users.js#L65-L83)

**Section sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

### Staff Check-In Enforcement
Staff members must be checked in before performing certain actions. Owner and customer roles are exempt. The middleware first checks a cached flag and falls back to an active shift log row, self-healing the cache when needed.

```mermaid
flowchart TD
S(["requireCheckIn(req)"]) --> IsOwner{"role == 'owner'?"}
IsOwner --> |Yes| Allow["next()"]
IsOwner --> |No| IsCustomer{"role == 'customer'?"}
IsCustomer --> |Yes| Allow
IsCustomer --> |No| InList{"role in CHECK_IN_ROLES?"}
InList --> |No| Allow
InList --> |Yes| Flag{"is_checked_in?"}
Flag --> |Yes| Allow
Flag --> |No| Shift["Find active shiftLog"]
Shift --> Active{"Active shift exists?"}
Active --> |Yes| Update["Set is_checked_in = true"] --> Allow
Active --> |No| Deny["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Frontend Route Guards and Context
The frontend uses:
- AuthContext to hold user state, loading flags, and auth methods.
- ProtectedRoute to block unauthenticated or unauthorized navigation.
- Dashboard UI to show role-specific menu items and actions.

```mermaid
classDiagram
class AuthContext {
+user
+loading
+error
+authReady
+login()
+commitLogin()
+register()
+logout()
+updateUser()
}
class ProtectedRoute {
+children
+allowedRoles
+render()
}
class Dashboard {
+Sidebar()
+Header()
+OrderTable()
}
ProtectedRoute --> AuthContext : "reads user and authReady"
Dashboard --> AuthContext : "reads user.role"
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)

### Permission Hierarchies and Custom Checks
Beyond simple allow-lists, some routes implement hierarchical checks:
- Managers can manage lower-level staff roles but not owners.
- Waiters have read-only access to specific subsets (e.g., riders).
- Owners can manage all staff roles.

```mermaid
flowchart TD
Q["canManage(requesterRole, targetRole)"] --> O{"requesterRole == 'owner'?"}
O --> |Yes| OM["targetRole in OWNER_ROLES?"]
O --> |No| M{"requesterRole == 'manager'?"}
M --> |Yes| MM["targetRole in MANAGER_ROLES?"]
M --> |No| Deny["false"]
OM --> |Yes| Allow["true"]
OM --> |No| Deny
MM --> |Yes| Allow
MM --> |No| Deny
```

**Diagram sources**
- [users.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

### Extending the System for New Roles or Permissions
To add a new role or permission:
- Define the role string in the user model and ensure it is accepted by signup normalization.
- Add the role to the appropriate allow-lists in route handlers.
- If the role requires special behavior (e.g., check-in), update requireCheckIn.
- On the frontend, update ProtectedRoute and Dashboard sidebar/action lists.

```mermaid
flowchart TD
A["Add new role"] --> B["Update schema comments and normalizeSignupRole"]
B --> C["Add role to route allow-lists"]
C --> D["Update requireCheckIn if needed"]
D --> E["Update frontend ProtectedRoute and Dashboard"]
E --> F["Test endpoints and UI guards"]
```

**Diagram sources**
- [auth_routes.js:17-44](file://biryanibox-backend/routes/auth.js#L17-L44)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)

## Dependency Analysis
Authorization depends on:
- JWT secret and token handling.
- Prisma client for user lookup and updates.
- Route modules importing middleware.
- Frontend services calling protected endpoints.

```mermaid
graph TB
T["JWT Secret"] --> V["jwt.verify()"]
V --> R["resolveUser()"]
R --> U["req.user"]
U --> A["authorize(...)"]
A --> H["Route Handler"]
H --> P["Prisma Client"]
```

**Diagram sources**
- [auth.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Performance Considerations
- Token verification is lightweight; user resolution adds one database query per protected request.
- requireCheckIn includes a fast path using a cached flag and a fallback query that self-heals the flag when an active shift exists.
- Frontend guards avoid unnecessary network calls by waiting for authReady before redirect decisions.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Not authorized: missing or invalid token. Ensure Authorization header contains a valid bearer token.
- 403 Role not authorized: user role not in allowed list. Confirm route allow-list includes the user’s role.
- 403 CHECK_IN_REQUIRED: staff member not checked in. Complete shift check-in or verify active shift log.
- Frontend redirects to login unexpectedly: authReady may still be false or token expired. Clear stale local storage and retry.

**Section sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Conclusion
Biryani Box implements a clear, layered RBAC model:
- Backend middleware authenticates users and enforces role-based access.
- Routes declare explicit role requirements and perform hierarchical checks where needed.
- Frontend guards prevent unauthorized navigation and tailor UI per role.
Extending the system involves updating role definitions, allow-lists, optional check-in rules, and frontend guards consistently across layers.

[No sources needed since this section summarizes without analyzing specific files]