# User Management

<cite>
**Referenced Files in This Document**
- [users.js](file://biryanibox-backend/routes/users.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
- [ProfileHub.jsx](file://biryanibox-frontend/src/pages/ProfileHub.jsx)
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
This document explains the User Management system for Biryani Box, covering user registration workflows, role-based access control (RBAC), profile management, authorization with hierarchical permissions, CRUD operations, password management, account status control, field whitelisting, and sensitive data protection. It is intended to be accessible to both technical and non-technical readers while providing precise references to source files.

## Project Structure
The backend exposes REST endpoints under routes, enforces authentication and authorization via middleware, implements domain logic in services, and persists data through Prisma against PostgreSQL. The frontend provides user-facing pages such as ProfileHub for editing personal details and changing passwords.

```mermaid
graph TB
subgraph "Frontend"
FE_Profile["ProfileHub.jsx"]
end
subgraph "Backend API"
R_Auth["routes/auth.js"]
R_Users["routes/users.js"]
M_Auth["middleware/auth.js"]
S_UserSvc["services/userService.js"]
U_Serialize["utils/serialize.js"]
end
subgraph "Data Layer"
P_Schema["prisma/schema.prisma"]
end
FE_Profile --> R_Users
FE_Profile --> R_Auth
R_Users --> M_Auth
R_Users --> S_UserSvc
R_Users --> U_Serialize
R_Auth --> S_UserSvc
R_Auth --> U_Serialize
R_Users --> P_Schema
R_Auth --> P_Schema
```

**Diagram sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

## Core Components
- Authentication and Registration: OTP-based and direct registration, login, logout, password reset flows.
- Role-Based Access Control: Hierarchical roles with owner > manager > staff roles; fine-grained canManage checks.
- User Profile Management: Personal details, contact info, avatar URL updates.
- Authorization Middleware: protect, authorize, optionalProtect, requireCheckIn.
- Data Protection: Field whitelisting and safe user serialization to exclude sensitive fields.

Key responsibilities:
- routes/auth.js: registration, login, OTP verification, password reset, session helpers.
- routes/users.js: user CRUD, role assignment, status toggling, loyalty adjustments, safe selection.
- services/userService.js: password hashing/comparison, name resolution, OTP generation, JWT signing.
- middleware/auth.js: token extraction, user resolution, role checks, check-in enforcement.
- utils/serialize.js: id aliasing and public user shaping.
- prisma/schema.prisma: User model fields including personal, status, delivery, and customer attributes.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

## Architecture Overview
The system uses a layered architecture:
- Frontend pages call backend REST APIs.
- Routes enforce authentication and authorization, then delegate to service utilities for cryptographic and normalization tasks.
- Prisma interacts with PostgreSQL using the schema that mirrors legacy MongoDB fields for compatibility.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant AuthRoute as "routes/auth.js"
participant UsersRoute as "routes/users.js"
participant UserService as "services/userService.js"
participant Prisma as "Prisma (PostgreSQL)"
participant Serialize as "utils/serialize.js"
Client->>AuthRoute : POST /api/auth/send-otp
AuthRoute->>UserService : generateOtp()
AuthRoute->>Prisma : create/update pending user
AuthRoute-->>Client : { success }
Client->>AuthRoute : POST /api/auth/verify-otp
AuthRoute->>Prisma : update verified user + hash password
AuthRoute->>UserService : signToken(user)
AuthRoute-->>Client : { token, user }
Client->>UsersRoute : GET /api/users/me (with token)
UsersRoute->>Prisma : find user by id
UsersRoute->>Serialize : selectSafeUser(user)
UsersRoute-->>Client : { data : safe user }
```

**Diagram sources**
- [auth.js:181-315](file://biryanibox-backend/routes/auth.js#L181-L315)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [users.js:85-110](file://biryanibox-backend/routes/users.js#L85-L110)
- [userService.js:61-76](file://biryanibox-backend/services/userService.js#L61-L76)
- [serialize.js:30-44](file://biryanibox-backend/utils/serialize.js#L30-L44)

## Detailed Component Analysis

### Registration and Login Workflows
- Two-step registration with OTP:
  - Step 1 creates or refreshes a pending user with a random password and stores OTP metadata.
  - Step 2 verifies OTP, sets real password, marks verified, and issues a JWT.
- Direct registration without email verification is supported for legacy clients.
- Login validates credentials, checks account active/approved status, and returns a JWT plus a sanitized user payload.

```mermaid
flowchart TD
Start(["Start"]) --> SendOTP["POST /api/auth/send-otp<br/>Validate email, resolve role, create/update pending user"]
SendOTP --> EmailSent{"Email sent?"}
EmailSent --> |Yes| VerifyOTP["POST /api/auth/verify-otp<br/>Validate OTP, set password, mark verified"]
EmailSent --> |No| ErrorMail["Return error"]
VerifyOTP --> IssueToken["signToken(user) + return user payload"]
IssueToken --> End(["End"])
ErrorMail --> End
```

**Diagram sources**
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:317-381](file://biryanibox-backend/routes/auth.js#L317-L381)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)

**Section sources**
- [auth.js:181-315](file://biryanibox-backend/routes/auth.js#L181-L315)
- [auth.js:317-381](file://biryanibox-backend/routes/auth.js#L317-L381)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)

### Role-Based Access Control (RBAC) and Hierarchical Permissions
- Roles include: owner, manager, waiter, chef, delivery, servant, helper, cleaner, security, customer.
- canManage function enforces hierarchical permission:
  - Owner can manage all staff roles.
  - Manager can manage waiter, chef, delivery, servant, helper, cleaner, security.
  - Waiter has read-only access to delivery riders for Riders Hub.
- Route-level authorization uses authorize('owner', 'manager') where appropriate.

```mermaid
flowchart TD
A["Requester Role"] --> B{"Is requester 'owner'?"}
B --> |Yes| C["Allow managing any staff role"]
B --> |No| D{"Is requester 'manager'?"}
D --> |Yes| E["Allow managing waiter/chef/delivery/servant/helper/cleaner/security"]
D --> |No| F["Deny management"]
```

**Diagram sources**
- [users.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)

**Section sources**
- [users.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)
- [auth.js:17-28](file://biryanibox-backend/routes/auth.js#L17-L28)

### User Profile Management
- Personal details and contact information are editable via PATCH /api/users/me.
- Allowed fields for self-update: name, phone, avatar_url.
- Frontend ProfileHub.jsx calls usersAPI.updateMe and authAPI.forgotPasswordOTP/resetPasswordOTP flows.

```mermaid
sequenceDiagram
participant UI as "ProfileHub.jsx"
participant UsersRoute as "routes/users.js"
participant Prisma as "Prisma"
participant Serialize as "utils/serialize.js"
UI->>UsersRoute : PATCH /api/users/me { name, phone }
UsersRoute->>Prisma : update user by id
UsersRoute->>Serialize : selectSafeUser(updated)
UsersRoute-->>UI : { success, data }
```

**Diagram sources**
- [users.js:94-110](file://biryanibox-backend/routes/users.js#L94-L110)
- [ProfileHub.jsx:562-600](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L562-L600)

**Section sources**
- [users.js:94-110](file://biryanibox-backend/routes/users.js#L94-L110)
- [ProfileHub.jsx:562-600](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L562-L600)

### Authorization System and canManage Function
- protect middleware extracts and verifies JWT, resolves user, and attaches req.user.
- authorize middleware restricts endpoints to specific roles.
- canManage ensures only higher or equal hierarchy levels can manage lower roles.

```mermaid
classDiagram
class AuthMiddleware {
+protect(req, res, next)
+authorize(...roles)(req, res, next)
+optionalProtect(req, res, next)
+requireCheckIn(req, res, next)
}
class UsersRoutes {
+canManage(requesterRole, targetRole) bool
+GET /api/users
+PATCH /api/users/ : id/status
+DELETE /api/users/ : id
}
AuthMiddleware <.. UsersRoutes : "used by"
```

**Diagram sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [users.js:15-20](file://biryanibox-backend/routes/users.js#L15-L20)

**Section sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [users.js:15-20](file://biryanibox-backend/routes/users.js#L15-L20)

### User CRUD Operations
- Create staff: POST /api/users requires role and passes canManage checks; defaults password if none provided.
- Read users: GET /api/users supports filtering by role; manager sees only managed roles; waiter sees delivery riders.
- Update staff: PUT /api/users/:id allows updating fields and optionally changing role with permission checks.
- Delete staff: DELETE /api/users/:id prevents deleting owners.

```mermaid
flowchart TD
Create["POST /api/users"] --> ValidateRole["Validate role + canManage"]
ValidateRole --> PickFields["pickUserFields(body)"]
PickFields --> HashPass["hashPassword(rawPassword)"]
HashPass --> Persist["prisma.user.create"]
Persist --> SafeOut["selectSafeUser(user)"]
Update["PUT /api/users/:id"] --> FetchTarget["fetch target user"]
FetchTarget --> CheckPerm["canManage(requester, target.role)"]
CheckPerm --> PickUpdate["pickUserFields(updateBody)"]
PickUpdate --> MaybeRole["if newRole -> canManage(requester, newRole)"]
MaybeRole --> PersistUpdate["prisma.user.update"]
PersistUpdate --> SafeOut2["selectSafeUser(updated)"]
```

**Diagram sources**
- [users.js:143-174](file://biryanibox-backend/routes/users.js#L143-L174)
- [users.js:176-206](file://biryanibox-backend/routes/users.js#L176-L206)

**Section sources**
- [users.js:64-83](file://biryanibox-backend/routes/users.js#L64-L83)
- [users.js:143-174](file://biryanibox-backend/routes/users.js#L143-L174)
- [users.js:176-206](file://biryanibox-backend/routes/users.js#L176-L206)
- [users.js:256-266](file://biryanibox-backend/routes/users.js#L256-L266)

### Password Management
- Change own password: PATCH /api/users/me/password validates current password and hashes new one.
- Admin password change: PATCH /api/users/:id/password allows owner to bypass current password validation.
- Forgot password: OTP-based flow sends OTP and resets password upon verification.

```mermaid
sequenceDiagram
participant Client as "Client"
participant UsersRoute as "routes/users.js"
participant UserService as "services/userService.js"
participant Prisma as "Prisma"
Client->>UsersRoute : PATCH /api/users/me/password { current_password, new_password }
UsersRoute->>Prisma : find user
UsersRoute->>UserService : matchPassword(current, stored)
alt valid
UsersRoute->>UserService : hashPassword(new)
UsersRoute->>Prisma : update password_hash
UsersRoute-->>Client : { success }
else invalid
UsersRoute-->>Client : { error }
end
```

**Diagram sources**
- [users.js:112-132](file://biryanibox-backend/routes/users.js#L112-L132)
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)

**Section sources**
- [users.js:112-132](file://biryanibox-backend/routes/users.js#L112-L132)
- [users.js:233-254](file://biryanibox-backend/routes/users.js#L233-L254)
- [auth.js:448-596](file://biryanibox-backend/routes/auth.js#L448-L596)

### Account Status Control (Active/Disabled)
- PATCH /api/users/:id/status toggles is_active, records disabled_reason and disabled_at when disabling.
- Only owner and manager can toggle status; canManage ensures permission over target role.

```mermaid
flowchart TD
Start(["PATCH /api/users/:id/status"]) --> Fetch["Fetch target user"]
Fetch --> Perm["canManage(requester, target.role)"]
Perm --> |Allowed| Toggle["Set is_active, disabled_reason, disabled_at"]
Perm --> |Denied| Deny["Return 403"]
Toggle --> Save["prisma.user.update"]
Save --> Return["Return safe user"]
Deny --> End(["End"])
Return --> End
```

**Diagram sources**
- [users.js:208-231](file://biryanibox-backend/routes/users.js#L208-L231)

**Section sources**
- [users.js:208-231](file://biryanibox-backend/routes/users.js#L208-L231)

### Field Whitelisting Mechanism
- USER_WRITABLE_FIELDS defines allowed fields for bulk updates.
- pickUserFields coerces date and number fields safely and ignores unknown keys.
- Ensures Prisma receives only valid, typed data.

```mermaid
flowchart TD
Input["Request body"] --> Iterate["Iterate USER_WRITABLE_FIELDS"]
Iterate --> TypeCheck{"Field type?"}
TypeCheck --> |Date| DateCoerce["Parse Date or skip invalid"]
TypeCheck --> |Number| NumCoerce["Parse Number or skip invalid"]
TypeCheck --> |String| Keep["Keep value"]
DateCoerce --> Build["Build data object"]
NumCoerce --> Build
Keep --> Build
Build --> Output["Return whitelisted data"]
```

**Diagram sources**
- [users.js:22-55](file://biryanibox-backend/routes/users.js#L22-L55)

**Section sources**
- [users.js:22-55](file://biryanibox-backend/routes/users.js#L22-L55)

### Sensitive Data Protection with selectSafeUser
- selectSafeUser removes password_hash, reset_token, reset_expire from user objects before returning.
- Complements serialize.js publicUser which also strips password_hash and adds _id alias.

```mermaid
flowchart TD
User["User row"] --> Strip["Remove password_hash, reset_token, reset_expire"]
Strip --> Alias["_id alias added by withId"]
Alias --> Safe["Safe user object"]
```

**Diagram sources**
- [users.js:57-62](file://biryanibox-backend/routes/users.js#L57-L62)
- [serialize.js:30-44](file://biryanibox-backend/utils/serialize.js#L30-L44)

**Section sources**
- [users.js:57-62](file://biryanibox-backend/routes/users.js#L57-L62)
- [serialize.js:30-44](file://biryanibox-backend/utils/serialize.js#L30-L44)

### Examples of Usage
- Creating a user with different roles:
  - Owner can create manager and all staff roles.
  - Manager can create waiter, chef, delivery, servant, helper, cleaner, security.
  - Example path: POST /api/users with role and optional password.
- Updating profile:
  - PATCH /api/users/me with name and phone.
- Permission checks:
  - canManage ensures requester can manage target role before allowing creation or updates.

**Section sources**
- [users.js:143-174](file://biryanibox-backend/routes/users.js#L143-L174)
- [users.js:94-110](file://biryanibox-backend/routes/users.js#L94-L110)
- [users.js:15-20](file://biryanibox-backend/routes/users.js#L15-L20)

## Dependency Analysis
- routes/auth.js depends on services/userService.js for hashing, OTP, and JWT signing.
- routes/users.js depends on middleware/auth.js for protect/authorize, services/userService.js for hashing/name resolution, and utils/serialize.js for safe output.
- middleware/auth.js depends on Prisma for user resolution and shift logs for check-in fallback.
- All routes depend on Prisma schema for data structure.

```mermaid
graph LR
AuthRoute["routes/auth.js"] --> UserService["services/userService.js"]
UsersRoute["routes/users.js"] --> UserService
UsersRoute --> Serialize["utils/serialize.js"]
UsersRoute --> AuthMW["middleware/auth.js"]
AuthMW --> Prisma["Prisma (PostgreSQL)"]
UsersRoute --> Prisma
AuthRoute --> Prisma
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)

## Performance Considerations
- Use selective queries (e.g., selectSafeUser) to avoid transferring sensitive fields.
- Whitelist and coerce fields server-side to reduce validation overhead and prevent type errors.
- Leverage Prisma indexes defined in schema for common filters (role, status, created_at).
- Avoid unnecessary joins; use relation keys and foldRelations where needed.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Invalid or expired OTP:
  - Ensure OTP is within 10 minutes and matches stored code.
  - Check email provider configuration for delivery failures.
- Token invalid or not found:
  - Verify JWT_SECRET and JWT_EXPIRE environment variables.
  - Confirm user exists and token is not tampered.
- Account deactivated or awaiting approval:
  - Check is_active and is_approved flags in User model.
- Cannot delete owner:
  - Deletion endpoint explicitly blocks owner deletion.

**Section sources**
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [users.js:256-266](file://biryanibox-backend/routes/users.js#L256-L266)

## Conclusion
The User Management system provides secure, role-aware operations for registration, profile updates, password changes, and administrative controls. Hierarchical permissions enforced by canManage ensure safe delegation of responsibilities. Field whitelisting and safe serialization protect sensitive data while maintaining compatibility with existing client contracts.

[No sources needed since this section summarizes without analyzing specific files]