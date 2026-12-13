# User Management API

<cite>
**Referenced Files in This Document**
- [users.js](file://biryanibox-backend/routes/users.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [chefs.js](file://biryanibox-backend/routes/chefs.js)
- [shifts.js](file://biryanibox-backend/routes/shifts.js)
- [leaves.js](file://biryanibox-backend/routes/leaves.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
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
This document provides comprehensive API documentation for user administration endpoints across the Biryani Box backend. It covers:
- User registration and authentication flows
- Profile management and role-based access control
- Chef-specific endpoints for kitchen staff management
- Shift scheduling, check-in/check-out, and attendance tracking
- Leave application, approval workflows, and permissions
- Staff performance metrics and loyalty adjustments
- Request/response schemas and common operational scenarios

The API is built with Express, secured via JWT, and backed by Prisma on PostgreSQL. Role-based authorization enforces what each user can see or modify.

## Project Structure
User administration spans several route modules and shared middleware/services:
- Authentication and registration: routes/auth.js
- User CRUD and profile operations: routes/users.js
- Chef profiles and kitchen assignments: routes/chefs.js
- Shift logs and attendance: routes/shifts.js
- Leave requests and approvals: routes/leaves.js
- Authorization and check-in enforcement: middleware/auth.js
- Password hashing, OTP, name resolution, token signing: services/userService.js
- Data models (User, ChefProfile, ShiftLog, Leave, etc.): prisma/schema.prisma

```mermaid
graph TB
subgraph "API Routes"
A["routes/auth.js"]
B["routes/users.js"]
C["routes/chefs.js"]
D["routes/shifts.js"]
E["routes/leaves.js"]
end
subgraph "Middleware & Services"
M["middleware/auth.js"]
S["services/userService.js"]
end
subgraph "Data Layer"
P["prisma/schema.prisma"]
end
A --> M
B --> M
C --> M
D --> M
E --> M
A --> S
B --> S
C --> S
A --> P
B --> P
C --> P
D --> P
E --> P
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

## Core Components
- Authentication and Registration
  - Email verification flow with OTP
  - Direct legacy registration without email verification
  - Login, logout, refresh, password reset via link or OTP
- User Administration
  - List, get, create, update, delete users
  - Update own profile and password
  - Enable/disable staff accounts
  - Adjust loyalty points and view transactions
- Chef Management
  - Create/update chef profiles and station assignment
  - View queue, shifts, and performance metrics
- Shifts and Attendance
  - Check-in/out, active shift queries, manual shift creation
  - Period filters (today/weekly/monthly)
- Leaves and Approvals
  - Apply leave, list leaves with role-scoped visibility
  - Approve/reject with remarks; delete pending leaves

**Section sources**
- [auth.js:181-599](file://biryanibox-backend/routes/auth.js#L181-L599)
- [users.js:64-307](file://biryanibox-backend/routes/users.js#L64-L307)
- [chefs.js:23-206](file://biryanibox-backend/routes/chefs.js#L23-L206)
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [leaves.js:15-138](file://biryanibox-backend/routes/leaves.js#L15-L138)

## Architecture Overview
The API uses a layered architecture:
- Route handlers validate inputs, enforce roles, and delegate to Prisma
- Middleware protects routes, resolves JWT to user, and enforces check-in where required
- Services provide reusable utilities for hashing, OTP generation, and token signing
- Prisma schema defines relational data models and constraints

```mermaid
sequenceDiagram
participant Client as "Client App"
participant AuthRoute as "routes/auth.js"
participant UserService as "services/userService.js"
participant DB as "Prisma (PostgreSQL)"
participant Mail as "Email Provider"
Client->>AuthRoute : POST /api/auth/send-otp {email,name,role}
AuthRoute->>DB : findUnique(email)
DB-->>AuthRoute : existing or null
AuthRoute->>UserService : generateOtp()
AuthRoute->>Mail : sendOTPEmail(email, otp, name)
Mail-->>AuthRoute : delivery result
AuthRoute-->>Client : {success,message}
Client->>AuthRoute : POST /api/auth/verify-otp {email,otp,password}
AuthRoute->>DB : findUnique(email)
DB-->>AuthRoute : pending user
AuthRoute->>UserService : hashPassword(password), signToken(user)
AuthRoute->>DB : update user (verified, set password)
AuthRoute-->>Client : {success,token,user}
```

**Diagram sources**
- [auth.js:181-315](file://biryanibox-backend/routes/auth.js#L181-L315)
- [userService.js:61-76](file://biryanibox-backend/services/userService.js#L61-L76)

## Detailed Component Analysis

### Authentication and Registration Endpoints
- POST /api/auth/send-otp
  - Purpose: Initiate email verification; creates or refreshes a pending account and emails an OTP
  - Authorization: Public
  - Request body fields: email, name, first_name, last_name, mobile, phone, role
  - Response: success boolean, message string
- POST /api/auth/verify-otp
  - Purpose: Validate OTP, set real password, issue session token
  - Authorization: Public
  - Request body fields: email, otp, name, first_name, last_name, mobile, phone, password
  - Response: success boolean, token string, user object
- POST /api/auth/register
  - Purpose: Legacy direct signup without email verification
  - Authorization: Public
  - Request body fields: name, first_name, last_name, email, mobile, phone, role, password
  - Response: success boolean, token string, user object
- POST /api/auth/login
  - Purpose: Authenticate user and return session token
  - Authorization: Public
  - Request body fields: email, password
  - Response: success boolean, token string, user object
- POST /api/auth/logout
  - Purpose: Logout endpoint (client-side token removal recommended)
  - Authorization: Protected
  - Response: success boolean, message string
- GET /api/auth/me
  - Purpose: Get current authenticated user profile
  - Authorization: Protected
  - Response: success boolean, data object (safe user fields)
- POST /api/auth/refresh
  - Purpose: Refresh session token if account is active and approved
  - Authorization: Protected
  - Response: success boolean, token string
- POST /api/auth/forgot-password
  - Purpose: Send password reset link via email
  - Authorization: Public
  - Request body fields: email
  - Response: success boolean, message string
- POST /api/auth/reset-password
  - Purpose: Reset password using token from email
  - Authorization: Public
  - Request body fields: token, password
  - Response: success boolean, token string
- POST /api/auth/forgot-password-otp
  - Purpose: Send OTP for password reset
  - Authorization: Public
  - Request body fields: email
  - Response: success boolean, message string
- POST /api/auth/reset-password-otp
  - Purpose: Set new password after OTP verification
  - Authorization: Public
  - Request body fields: email, otp, new_password
  - Response: success boolean, message string

Common response shape:
- success: boolean
- message?: string
- token?: string
- user?: object
- data?: object

Role handling:
- Self-service roles: customer, waiter, chef, delivery
- Privileged roles: owner, manager
- Aliases: staff -> waiter, captain -> waiter, rider -> delivery

Security notes:
- Passwords are hashed before storage
- OTPs expire in 10 minutes
- Pending accounts cannot log in until verified
- Owner/manager accounts require existing owner creation unless environment allows privileged signup

**Section sources**
- [auth.js:181-599](file://biryanibox-backend/routes/auth.js#L181-L599)
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)
- [userService.js:61-76](file://biryanibox-backend/services/userService.js#L61-L76)

### User Administration Endpoints
- GET /api/users
  - Purpose: List users with role filtering
  - Authorization: owner, manager, waiter (read-only for riders)
  - Query params: role?
  - Response: success boolean, count number, data array
- GET /api/users/me
  - Purpose: Get own profile
  - Authorization: Protected
  - Response: success boolean, data object
- PATCH /api/users/me
  - Purpose: Update own profile fields (name, phone, avatar_url)
  - Authorization: Protected
  - Request body fields: name?, phone?, avatar_url?
  - Response: success boolean, data object
- PATCH /api/users/me/password
  - Purpose: Change own password
  - Authorization: Protected
  - Request body fields: current_password, new_password
  - Response: success boolean, message string
- GET /api/users/:id
  - Purpose: Get user by ID
  - Authorization: Protected
  - Response: success boolean, data object
- POST /api/users
  - Purpose: Create staff user with full details
  - Authorization: owner, manager (based on target role)
  - Request body fields: role, password or password_hash, plus writable user fields
  - Response: success boolean, data object (201)
- PUT /api/users/:id
  - Purpose: Update staff user, including role change
  - Authorization: owner, manager (based on current and new role)
  - Request body fields: role?, plus writable user fields
  - Response: success boolean, data object
- PATCH /api/users/:id/status
  - Purpose: Temporarily enable/disable staff
  - Authorization: owner, manager
  - Request body fields: is_active, disabled_reason?
  - Response: success boolean, data object
- PATCH /api/users/:id/password
  - Purpose: Admin password reset for a user
  - Authorization: owner (non-owner must verify current password)
  - Request body fields: currentPassword/current_password, newPassword/new_password
  - Response: success boolean, message string
- DELETE /api/users/:id
  - Purpose: Delete user (cannot delete owner)
  - Authorization: owner, manager
  - Response: success boolean, message string
- GET /api/users/:id/loyalty
  - Purpose: Get loyalty points and recent transactions
  - Authorization: Protected
  - Response: success boolean, data object (points, transactions)
- PATCH /api/users/:id/loyalty
  - Purpose: Adjust loyalty points and record transaction
  - Authorization: owner, manager
  - Request body fields: points, description?
  - Response: success boolean, data object

Writable user fields include personal details, employment info, status flags, and customer metrics. Date and number fields are coerced safely.

**Section sources**
- [users.js:24-55](file://biryanibox-backend/routes/users.js#L24-L55)
- [users.js:64-307](file://biryanibox-backend/routes/users.js#L64-L307)

### Chef-Specific Endpoints
- GET /api/chefs
  - Purpose: List chef profiles with optional status filter
  - Authorization: Protected
  - Query params: status?
  - Response: success boolean, count number, data array
- GET /api/chefs/:id
  - Purpose: Get chef profile by user ID
  - Authorization: Protected
  - Response: success boolean, data object
- POST /api/chefs
  - Purpose: Create chef user and profile
  - Authorization: owner, manager
  - Request body fields: name, email, phone, password, specialization, experience_years, station_id
  - Response: success boolean, data object (user + profile) (201)
- PUT /api/chefs/:id
  - Purpose: Update chef user and profile
  - Authorization: owner, manager
  - Request body fields: name, email, phone, specialization, experience_years, station_id
  - Response: success boolean, data object
- PATCH /api/chefs/:id/status
  - Purpose: Update chef profile status (active/off-duty/on-break)
  - Authorization: owner, manager
  - Request body fields: status
  - Response: success boolean, data object
- DELETE /api/chefs/:id
  - Purpose: Remove chef (deactivate user and remove profile)
  - Authorization: owner
  - Response: success boolean, message string
- GET /api/chefs/:id/queue
  - Purpose: Get queued/cooking order assignments for a chef
  - Authorization: Protected
  - Response: success boolean, data array
- GET /api/chefs/:id/shifts
  - Purpose: Get chef shifts by date ascending
  - Authorization: Protected
  - Response: success boolean, data array
- GET /api/chefs/:id/performance
  - Purpose: Get performance metrics (orders completed today, avg prep time, rating)
  - Authorization: Protected
  - Response: success boolean, data object

Chef profile fields include specialization, station assignment, experience years, status, and performance counters.

**Section sources**
- [chefs.js:23-206](file://biryanibox-backend/routes/chefs.js#L23-L206)

### Shift Scheduling and Attendance Endpoints
- GET /api/shifts
  - Purpose: List shifts with filters (date, user_id, role, period)
  - Authorization: Protected (owner/manager see all; others see own)
  - Query params: date?, user_id?, role?, period? (today|weekly|monthly)
  - Response: success boolean, count number, data array
- GET /api/shifts/active
  - Purpose: List currently checked-in staff
  - Authorization: owner, manager
  - Response: success boolean, data array
- POST /api/shifts/checkin
  - Purpose: Check in (create or sync active shift)
  - Authorization: Protected
  - Request body fields: notes?
  - Response: success boolean, data object (201)
- PATCH /api/shifts/:id/checkout
  - Purpose: Checkout a specific shift
  - Authorization: Protected (owner/manager can checkout any)
  - Request body fields: notes?
  - Response: success boolean, data object
- GET /api/shifts/my-active
  - Purpose: Get current user's active shift
  - Authorization: Protected
  - Response: success boolean, data object
- GET /api/shifts/checkin-status
  - Purpose: Get current user's check-in status
  - Authorization: Protected
  - Response: success boolean, data object (is_checked_in, last_checkin_at, name, role)
- POST /api/shifts/checkout
  - Purpose: Close caller's active shift
  - Authorization: Protected
  - Request body fields: notes?
  - Response: success boolean, data object
- POST /api/shifts
  - Purpose: Manual shift creation (owner/manager)
  - Authorization: owner, manager
  - Request body fields: user_id, role, check_in, check_out, date, duration_minutes, notes, status
  - Response: success boolean, data object (201)
- DELETE /api/shifts/:id
  - Purpose: Delete shift
  - Authorization: owner
  - Response: success boolean, message string

Shift logs track check-in/out timestamps, duration, and status. The system keeps user-level check-in flags in sync.

**Section sources**
- [shifts.js:14-28](file://biryanibox-backend/routes/shifts.js#L14-L28)
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)

### Leave Management and Approval Workflow
- POST /api/leaves
  - Purpose: Apply for leave
  - Authorization: Protected (waiter, chef, manager, owner)
  - Request body fields: from_date, to_date, reason, leave_type?
  - Response: success boolean, data object (201)
- GET /api/leaves
  - Purpose: List leaves with role-scoped visibility
  - Authorization: Protected
  - Query params: role?, status?
  - Response: success boolean, count number, data array
- PATCH /api/leaves/:id/status
  - Purpose: Approve or reject a leave
  - Authorization: manager (for waiter/chef/manager), owner (anyone)
  - Request body fields: status (approved|rejected), remarks?
  - Response: success boolean, data object
- DELETE /api/leaves/:id
  - Purpose: Delete own leave (only if pending)
  - Authorization: Protected (owner can delete any)
  - Response: success boolean, message string

Leave workflow:
- Staff apply with dates and reason
- Manager/owner approve or reject with remarks
- Owners can delete pending leaves

**Section sources**
- [leaves.js:15-138](file://biryanibox-backend/routes/leaves.js#L15-L138)

### Permission Management and Role-Based Access Control
- Roles:
  - SELF_SERVICE_ROLES: customer, waiter, chef, delivery
  - PRIVILEGED_ROLES: owner, manager
  - SUPPORT_ROLES: servant, helper, cleaner, security
  - MANAGER_ROLES: waiter, chef, delivery, ...SUPPORT_ROLES
  - OWNER_ROLES: manager, ...MANAGER_ROLES
- Authorization:
  - protect: validates JWT and attaches user
  - authorize(...roles): restricts endpoints to specified roles
  - requireCheckIn: enforces check-in for staff roles (owner exempt)
- Role checks:
  - canManage(requesterRole, targetRole) ensures managers/owners can only manage allowed roles
  - Login blocks inactive or unapproved accounts

```mermaid
flowchart TD
Start([Request]) --> Protect["protect: verify JWT"]
Protect --> HasUser{"User found?"}
HasUser --> |No| Unauthorized["401 Not authorized"]
HasUser --> |Yes| Authorize["authorize: role check"]
Authorize --> Allowed{"Role allowed?"}
Allowed --> |No| Forbidden["403 Role not authorized"]
Allowed --> |Yes| CheckIn{"requireCheckIn?"}
CheckIn --> |No| Next(["Proceed"])
CheckIn --> |Yes| IsOwner{"Is owner?"}
IsOwner --> |Yes| Next
IsOwner --> |No| IsStaff{"Is staff role?"}
IsStaff --> |No| Next
IsStaff --> |Yes| ActiveShift{"Active shift or flag?"}
ActiveShift --> |Yes| Next
ActiveShift --> |No| CheckInRequired["403 Check-in required"]
```

**Diagram sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [users.js:15-20](file://biryanibox-backend/routes/users.js#L15-L20)

**Section sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [users.js:15-20](file://biryanibox-backend/routes/users.js#L15-L20)

### Staff Performance Tracking
- Chef performance endpoint returns:
  - orders_completed (profile field)
  - avg_prep_time_mins (profile field)
  - rating (profile field)
  - completed_today (computed from assignments)
- Loyalty adjustments:
  - Increment/decrement points atomically
  - Record adjustment transactions

**Section sources**
- [chefs.js:189-203](file://biryanibox-backend/routes/chefs.js#L189-L203)
- [users.js:286-304](file://biryanibox-backend/routes/users.js#L286-L304)

## Dependency Analysis
Key dependencies between components:
- Routes depend on middleware for protection and authorization
- Routes use services for hashing, OTP, and token signing
- All routes interact with Prisma models defined in schema.prisma
- Chef routes depend on ChefProfile, ChefOrderAssignment, ChefShift, KitchenStation
- Shift routes depend on ShiftLog
- Leave routes depend on Leave and User relations

```mermaid
graph LR
AuthRoute["routes/auth.js"] --> AuthService["services/userService.js"]
UsersRoute["routes/users.js"] --> UserService["services/userService.js"]
ChefsRoute["routes/chefs.js"] --> UserService["services/userService.js"]
ShiftsRoute["routes/shifts.js"] --> Prisma["Prisma Client"]
LeavesRoute["routes/leaves.js"] --> Prisma["Prisma Client"]
AuthRoute --> Prisma
UsersRoute --> Prisma
ChefsRoute --> Prisma
ShiftsRoute --> Prisma
LeavesRoute --> Prisma
AuthRoute --> Middleware["middleware/auth.js"]
UsersRoute --> Middleware
ChefsRoute --> Middleware
ShiftsRoute --> Middleware
LeavesRoute --> Middleware
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

## Performance Considerations
- Input validation and whitelisting prevent invalid writes and reduce database errors
- Date and number coercion avoids type mismatches
- Selective projections avoid leaking sensitive fields
- Idempotent check-in prevents duplicate active shifts
- Fast path for check-in flag reduces extra queries
- Indexes on frequently queried columns (e.g., user_id, status) improve lookup speed
- Atomic increments for loyalty points ensure consistency

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Invalid credentials: Ensure email is normalized and password matches stored hash
- Account deactivated: Check is_active flag and re-enable via users/:id/status
- Awaiting owner approval: Set is_approved to true via admin operations
- OTP expired: Request a new OTP; tokens expire in 10 minutes
- Email delivery failures: Verify Resend API key or SMTP configuration; fallback behavior logs OTP locally in development
- Check-in required: Staff must call checkin before protected actions; owners are exempt
- Duplicate email: Registration rejects duplicates; pending accounts must complete OTP flow
- Role not authorized: Ensure requester role can manage target role; use canManage logic

**Section sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:181-315](file://biryanibox-backend/routes/auth.js#L181-L315)
- [auth.js:448-599](file://biryanibox-backend/routes/auth.js#L448-L599)
- [users.js:176-231](file://biryanibox-backend/routes/users.js#L176-L231)
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

## Conclusion
The User Management API provides a robust, role-based platform for managing staff, chefs, shifts, and leaves. It integrates secure authentication, email verification, and permission controls while maintaining compatibility with legacy clients. The modular design separates concerns across routes, middleware, services, and data models, enabling clear maintenance and extensibility.

[No sources needed since this section summarizes without analyzing specific files]