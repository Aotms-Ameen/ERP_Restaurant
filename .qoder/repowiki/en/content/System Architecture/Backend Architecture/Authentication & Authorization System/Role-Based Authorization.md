# Role-Based Authorization

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [auth_routes.js](file://biryanibox-backend/routes/auth.js)
- [users_routes.js](file://biryanibox-backend/routes/users.js)
- [feedback_route.js](file://biryanibox-backend/routes/Feedback.js)
- [announcements_route.js](file://biryanibox-backend/routes/Announcements.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [server.js](file://biryanibox-backend/server.js)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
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
10. [Appendices](#appendices)

## Introduction
This document explains the role-based authorization system used by the application. It covers how user roles are defined, how the `authorize` middleware validates roles against a permitted list, and how different roles such as customer, waiter, chef, manager, and owner receive progressively broader permissions. It also documents route protection patterns, custom permission guards, dynamic role checks, role hierarchy, permission inheritance, and how to add new roles safely.

## Project Structure
The authorization logic spans both backend and frontend:

- Backend middleware provides authentication and role checking.
- Route handlers apply role constraints using middleware and custom helpers.
- The database schema stores the user role string.
- Frontend components guard routes and UI navigation based on the authenticated user’s role.

```mermaid
graph TB
Client["Client App"] --> Server["Express Server"]
Server --> AuthMiddleware["Auth Middleware<br/>protect / authorize / requireCheckIn"]
Server --> Routes["Role-Restricted Routes"]
Routes --> DB["PostgreSQL via Prisma"]
Client --> FrontendGuard["Frontend ProtectedRoute"]
FrontendGuard --> Routes
```

**Diagram sources**
- [server.js:44-59](file://biryanibox-backend/server.js#L44-L59)
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [users_routes.js:64-83](file://biryanibox-backend/routes/users.js#L64-L83)
- [schema.prisma:31-47](file://biryanibox-backend/prisma/schema.prisma#L31-L47)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [server.js:44-59](file://biryanibox-backend/server.js#L44-L59)
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [schema.prisma:31-47](file://biryanibox-backend/prisma/schema.prisma#L31-L47)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Core Components
- Authentication and role middleware:
  - `protect`: verifies JWT and attaches user to request.
  - `optionalProtect`: attaches user when present but does not fail without it.
  - `authorize(...roles)`: permits only listed roles.
  - `requireCheckIn`: enforces shift check-in for staff while exempting owners and customers.
- Role definitions and signup controls:
  - Self-service roles vs privileged roles.
  - Role aliases for legacy names.
  - Owner-only creation of privileged accounts unless an environment flag is set.
- Role hierarchy and management:
  - `canManage(requesterRole, targetRole)` defines who can manage which roles.
  - Manager and owner role sets define visibility and mutation rights.
- Database role storage:
  - User model stores role as a string with default `customer`.
- Frontend route guard:
  - `ProtectedRoute` blocks access based on allowed roles and redirects appropriately.

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [auth_routes.js:17-44](file://biryanibox-backend/routes/auth.js#L17-L44)
- [users_routes.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)
- [schema.prisma:31-47](file://biryanibox-backend/prisma/schema.prisma#L31-L47)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Architecture Overview
The authorization flow combines server-side middleware and route-level guards with client-side navigation guards.

```mermaid
sequenceDiagram
participant C as "Client"
participant S as "Express Server"
participant M as "Auth Middleware"
participant R as "Route Handler"
participant D as "Database"
C->>S : HTTP Request with Bearer Token
S->>M : protect()
M->>D : Resolve user by token
D-->>M : User record (role included)
M-->>S : req.user attached
S->>R : authorize('owner','manager',...)
R->>R : Optional custom checks (e.g., canManage)
R->>D : Perform action
D-->>R : Result
R-->>C : Response or 403/401
```

**Diagram sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [users_routes.js:64-83](file://biryanibox-backend/routes/users.js#L64-L83)
- [server.js:44-59](file://biryanibox-backend/server.js#L44-L59)

## Detailed Component Analysis

### Authorize Middleware
The `authorize` function is a higher-order middleware that accepts a list of permitted roles. It rejects requests where the authenticated user’s role is not in the list.

Key behaviors:
- Requires `req.user` from `protect`.
- Compares `req.user.role` against the provided array.
- Returns 403 with a descriptive message when unauthorized.

```mermaid
flowchart TD
Start(["Request enters authorize"]) --> CheckUser["Ensure req.user exists"]
CheckUser --> CheckRole{"Is req.user.role in permitted roles?"}
CheckRole --> |No| Deny["Return 403 Not Authorized"]
CheckRole --> |Yes| Next["Call next()"]
Deny --> End(["Exit"])
Next --> End
```

**Diagram sources**
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)

**Section sources**
- [auth.js:50-56](file://biryanibox-backend/middleware/auth.js#L50-L56)

### Protect and Optional Protect
- `protect` extracts the Bearer token, verifies the JWT, resolves the user from the database, and attaches it to `req.user`. If missing or invalid, it returns 401.
- `optionalProtect` performs the same resolution but treats missing or invalid tokens as guest access, allowing public endpoints to proceed without failing.

```mermaid
flowchart TD
PStart(["protect()"]) --> Extract["Extract Bearer token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["Return 401 Not authorized"]
HasToken --> |Yes| Verify["Verify JWT and resolve user"]
Verify --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> |Yes| Attach["Attach req.user"]
Attach --> Continue["next()"]
Unauthorized --> PEnd(["Exit"])
Continue --> PEnd
```

**Diagram sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)

**Section sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)

### Require Check-In
Staff members must be checked in before performing certain actions. Owners and customers are exempt. The middleware checks an in-memory flag and falls back to querying active shift logs, self-healing the flag when needed.

```mermaid
flowchart TD
CSStart(["requireCheckIn()"]) --> HasUser{"req.user present?"}
HasUser --> |No| Unauthorized["Return 401"]
HasUser --> |Yes| IsOwner{"Role is owner?"}
IsOwner --> |Yes| Allow["Allow"]
IsOwner --> |No| IsCustomer{"Role is customer?"}
IsCustomer --> |Yes| Allow
IsCustomer --> |No| InList{"Role in CHECK_IN_ROLES?"}
InList --> |No| Allow
InList --> |Yes| Flag{"is_checked_in true?"}
Flag --> |Yes| Allow
Flag --> |No| QueryShift["Query active shift log"]
QueryShift --> Active{"Active shift found?"}
Active --> |Yes| UpdateFlag["Set is_checked_in = true"]
UpdateFlag --> Allow
Active --> |No| Deny["Return 403 Check-in required"]
Allow --> CSEnd(["Exit"])
Deny --> CSEnd
Unauthorized --> CSEnd
```

**Diagram sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

**Section sources**
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)

### Role Definitions and Signup Controls
- Self-service roles include customer, waiter, chef, and delivery.
- Privileged roles include owner and manager; they cannot be created through self-signup unless an environment variable allows it.
- Legacy role aliases map older names to canonical roles.

```mermaid
classDiagram
class Roles {
+SELF_SERVICE_ROLES : ["customer","waiter","chef","delivery"]
+PRIVILEGED_ROLES : ["owner","manager"]
+ROLE_ALIASES : {"staff" : "waiter","captain" : "waiter","rider" : "delivery"}
+resolveSignupRole(role)
}
```

**Diagram sources**
- [auth_routes.js:17-44](file://biryanibox-backend/routes/auth.js#L17-L44)

**Section sources**
- [auth_routes.js:17-44](file://biryanibox-backend/routes/auth.js#L17-L44)

### Role Hierarchy and Permission Inheritance
Permission inheritance is implemented through explicit role sets and helper functions rather than a formal hierarchy graph:

- `MANAGER_ROLES` includes waiter, chef, delivery, and support roles.
- `OWNER_ROLES` includes manager and all manager roles.
- `canManage(requesterRole, targetRole)` determines whether a requester can manage a target role:
  - Owner can manage manager and all manager roles.
  - Manager can manage waiter, chef, delivery, and support roles.
  - Others cannot manage any role.

```mermaid
flowchart TD
CMStart(["canManage(requesterRole, targetRole)"]) --> IsOwner{"requesterRole === 'owner'?"}
IsOwner --> |Yes| OwnerCheck{"targetRole in OWNER_ROLES?"}
OwnerCheck --> |Yes| Allow["Allow"]
OwnerCheck --> |No| Deny["Deny"]
IsOwner --> |No| IsManager{"requesterRole === 'manager'?"}
IsManager --> |Yes| ManagerCheck{"targetRole in MANAGER_ROLES?"}
ManagerCheck --> |Yes| Allow
ManagerCheck --> |No| Deny
IsManager --> |No| Deny
Allow --> CMEnd(["Exit"])
Deny --> CMEnd
```

**Diagram sources**
- [users_routes.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)

**Section sources**
- [users_routes.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)

### Route Protection Examples
Routes use `protect` and `authorize` to enforce role constraints. Examples include:

- Users listing:
  - Allowed roles: owner, manager, waiter.
  - Manager sees only managed roles; waiter sees only delivery riders.
- Feedback read marking:
  - Allowed roles: owner, manager.
  - Updates role-specific fields depending on caller role.
- Announcements:
  - Allowed roles: owner, manager for reading all and creating announcements.

```mermaid
sequenceDiagram
participant R as "Route Handler"
participant A as "authorize()"
participant U as "Users List"
participant F as "Feedback Read"
participant N as "Announcements"
R->>A : authorize('owner','manager','waiter')
A-->>R : Pass or 403
R->>U : Apply role-scoped filters
R->>F : authorize('owner','manager')
F-->>R : Pass or 403
R->>N : authorize('owner','manager')
N-->>R : Pass or 403
```

**Diagram sources**
- [users_routes.js:64-83](file://biryanibox-backend/routes/users.js#L64-L83)
- [feedback_route.js:125-142](file://biryanibox-backend/routes/Feedback.js#L125-L142)
- [announcements_route.js:123-137](file://biryanibox-backend/routes/Announcements.js#L123-L137)

**Section sources**
- [users_routes.js:64-83](file://biryanibox-backend/routes/users.js#L64-L83)
- [feedback_route.js:125-142](file://biryanibox-backend/routes/Feedback.js#L125-L142)
- [announcements_route.js:123-137](file://biryanibox-backend/routes/Announcements.js#L123-L137)

### Custom Permission Guards
Beyond `authorize`, routes implement custom guards:

- `canManage` restricts creation and updates of users by role.
- Role-specific query filters narrow data visibility per role.
- Password change endpoints bypass password verification for owners.

```mermaid
flowchart TD
GuardStart(["Custom Guard"]) --> CheckManage{"canManage(requesterRole, targetRole)?"}
CheckManage --> |No| Deny["Return 403 Not authorized"]
CheckManage --> |Yes| ApplyFilters["Apply role-scoped filters"]
ApplyFilters --> Proceed["Proceed to handler"]
Deny --> GuardEnd(["Exit"])
Proceed --> GuardEnd
```

**Diagram sources**
- [users_routes.js:143-206](file://biryanibox-backend/routes/users.js#L143-L206)

**Section sources**
- [users_routes.js:143-206](file://biryanibox-backend/routes/users.js#L143-L206)

### Dynamic Role Checking Patterns
Dynamic checks adapt behavior based on the current user’s role:

- Feedback view transformation maps role-specific fields into a unified shape.
- Announcement creation defaults target roles to customer if omitted.
- Dashboard UI lists menu items filtered by allowed roles.

```mermaid
flowchart TD
DynStart(["Dynamic Role Check"]) --> DetermineRole["Read req.user.role"]
DetermineRole --> Branch{"Which role?"}
Branch --> |Manager| ManagerPath["Use manager fields"]
Branch --> |Owner| OwnerPath["Use owner fields"]
Branch --> |Other| DefaultPath["Use default fields"]
ManagerPath --> Output["Unified output"]
OwnerPath --> Output
DefaultPath --> Output
Output --> DynEnd(["Exit"])
```

**Diagram sources**
- [feedback_route.js:41-60](file://biryanibox-backend/routes/Feedback.js#L41-L60)
- [announcements_route.js:136-155](file://biryanibox-backend/routes/Announcements.js#L136-L155)
- [Dashboard.jsx:73-95](file://biryanibox-frontend/src/pages/Dashboard.jsx#L73-L95)

**Section sources**
- [feedback_route.js:41-60](file://biryanibox-backend/routes/Feedback.js#L41-L60)
- [announcements_route.js:136-155](file://biryanibox-backend/routes/Announcements.js#L136-L155)
- [Dashboard.jsx:73-95](file://biryanibox-frontend/src/pages/Dashboard.jsx#L73-L95)

### Frontend Role Guards
The frontend uses `ProtectedRoute` to prevent rendering pages for unauthorized roles:

- Waits for auth readiness.
- Redirects unauthenticated users to `/auth`.
- Redirects delivery/rider users away from staff dashboards.
- Redirects unauthorized roles to home or login.

```mermaid
flowchart TD
FRStart(["ProtectedRoute"]) --> Ready{"authReady?"}
Ready --> |No| Loading["Show loading state"]
Ready --> |Yes| HasUser{"user present?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| IsDelivery{"Role delivery/rider?"}
IsDelivery --> |Yes| ToRider["Navigate to /rider"]
IsDelivery --> |No| Allowed{"allowedRoles includes user.role?"}
Allowed --> |No| ToHomeOrAuth["Navigate to '/' or '/auth'"]
Allowed --> |Yes| Render["Render children"]
Loading --> FREnd(["Exit"])
ToAuth --> FREnd
ToRider --> FREnd
ToHomeOrAuth --> FREnd
Render --> FREnd
```

**Diagram sources**
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Dependency Analysis
Authorization depends on several interconnected parts:

- Middleware exports `protect`, `optionalProtect`, `authorize`, and `requireCheckIn`.
- Routes import these functions and combine them with custom guards.
- The database schema stores role as a string field on the User model.
- Frontend guards depend on the authenticated user object returned by the backend.

```mermaid
graph LR
AuthMW["middleware/auth.js"] --> Routes["routes/*.js"]
Routes --> DB["prisma/schema.prisma"]
Routes --> Server["server.js"]
Front["frontend/ProtectedRoute.jsx"] --> Routes
```

**Diagram sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [users_routes.js:1-10](file://biryanibox-backend/routes/users.js#L1-L10)
- [schema.prisma:31-47](file://biryanibox-backend/prisma/schema.prisma#L31-L47)
- [server.js:44-59](file://biryanibox-backend/server.js#L44-L59)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [users_routes.js:1-10](file://biryanibox-backend/routes/users.js#L1-L10)
- [schema.prisma:31-47](file://biryanibox-backend/prisma/schema.prisma#L31-L47)
- [server.js:44-59](file://biryanibox-backend/server.js#L44-L59)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Performance Considerations
- Prefer `protect` once per protected route; avoid redundant token verification.
- Use `authorize` with minimal role arrays to reduce comparison overhead.
- Keep custom guards focused on necessary checks; avoid heavy queries inside guards.
- Leverage `optionalProtect` for public endpoints to avoid unnecessary failures.
- Ensure database indexes exist for frequently filtered role columns if needed.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:

- 401 Not authorized:
  - Missing or invalid Bearer token.
  - Expired JWT or user not found.
- 403 Role not authorized:
  - `authorize` rejected the user’s role.
  - Custom guard (`canManage`) denied the operation.
- 403 Check-in required:
  - Staff role without active shift or check-in flag.
- Frontend redirect loops:
  - Ensure `authReady` is true before rendering guarded routes.
  - Confirm `allowedRoles` matches backend-permitted roles.

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [users_routes.js:143-206](file://biryanibox-backend/routes/users.js#L143-L206)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Conclusion
The authorization system combines robust middleware, explicit role sets, and custom guards to enforce fine-grained permissions across roles. Customers have basic access, waiters and chefs gain operational capabilities, managers obtain broader administrative control, and owners retain full authority. Adding new roles requires updating role sets, guards, and route constraints consistently across backend and frontend.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### How to Add a New Role
Steps to introduce a new role safely:

1. Define the role string in the database schema comment or documentation.
2. Update role sets:
   - Add to `SELF_SERVICE_ROLES` or `PRIVILEGED_ROLES` as appropriate.
   - Include in `MANAGER_ROLES` or `OWNER_ROLES` if managers or owners should manage it.
3. Update `canManage` to allow or deny management of the new role.
4. Apply `authorize` on routes requiring the new role.
5. Add frontend guards:
   - Update `ProtectedRoute` usage with `allowedRoles`.
   - Adjust dashboard menus and feature flags.
6. Test:
   - Verify 401/403 responses for unauthorized roles.
   - Confirm check-in behavior for staff roles.
   - Validate frontend navigation and redirects.

**Section sources**
- [auth_routes.js:17-44](file://biryanibox-backend/routes/auth.js#L17-L44)
- [users_routes.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)