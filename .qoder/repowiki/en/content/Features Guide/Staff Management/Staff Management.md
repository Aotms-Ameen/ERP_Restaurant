# Staff Management

<cite>
**Referenced Files in This Document**
- [users.js](file://biryanibox-backend/routes/users.js)
- [shifts.js](file://biryanibox-backend/routes/shifts.js)
- [leaves.js](file://biryanibox-backend/routes/leaves.js)
- [chefs.js](file://biryanibox-backend/routes/chefs.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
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
This document explains the Staff Management system implemented in the backend. It covers:
- User registration and approval workflows
- Role-based access control
- Staff profile management
- Shift tracking with clock-in/out, attendance monitoring, and shift scheduling
- Leave management with requests, approvals, and absence tracking
- Chef assignment for kitchen operations, performance metrics, and workload distribution
- Staff dashboard endpoints for schedules, attendance, and team activity reporting
- Representative API examples for staff, shifts, and performance reporting

The implementation uses Express routes backed by Prisma and a PostgreSQL database. Authentication is JWT-based, and authorization is enforced through role checks.

## Project Structure
The relevant backend modules are organized by domain:
- `routes/users.js` — user CRUD, profile updates, password changes, status toggles, loyalty adjustments
- `routes/shifts.js` — shift logs, check-in/out, active shifts, filtering by date or period
- `routes/leaves.js` — leave applications, listing, approval/rejection, deletion
- `routes/chefs.js` — chef profiles, station assignment, queue, shifts, performance
- `routes/kitchen.js` — stations, order assignments, reassignment, chef shifts, leaderboard, load
- `routes/dashboard.js` — command hub, financials, top items, staff performance, inventory alerts
- `middleware/auth.js` — JWT verification, role authorization, check-in enforcement
- `prisma/schema.prisma` — data model definitions for users, shifts, leaves, chefs, kitchen, etc.
- `services/reports/dashboardReports.js` — raw SQL aggregation queries used by dashboard endpoints

```mermaid
graph TB
subgraph "API Layer"
U["users.js"]
S["shifts.js"]
L["leaves.js"]
C["chefs.js"]
K["kitchen.js"]
D["dashboard.js"]
end
subgraph "Security"
A["auth.js"]
end
subgraph "Data Layer"
P["schema.prisma"]
R["dashboardReports.js"]
end
U --> A
S --> A
L --> A
C --> A
K --> A
D --> A
D --> R
U --> P
S --> P
L --> P
C --> P
K --> P
R --> P
```

**Diagram sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

## Core Components
- Users and roles:
  - Owner can manage managers and all staff roles; manager can manage waiter, chef, delivery, and support roles; waiter has read-only access to delivery riders for the Riders Hub.
  - Writable fields are whitelisted and coerced (dates, numbers). Passwords are hashed before storage.
  - Status toggling supports temporary disablement with reason and timestamp.
- Shifts:
  - Check-in creates an active shift log and syncs the user’s check-in flag; checkout computes duration and marks completed.
  - Filtering supports today/weekly/monthly periods and per-user visibility rules.
- Leaves:
  - Staff apply for leave with from/to dates and reason; managers and owners approve or reject with remarks.
  - Visibility depends on role; only pending leaves can be deleted by the requester unless they are owner.
- Chefs and kitchen:
  - Chef profiles include specialization, station, experience, and performance counters.
  - Order assignments track queued/cooking/done states and update average prep time when completed.
  - Stations define capacity and categories; load percentage is computed from active assignments.
- Dashboard:
  - Command hub aggregates revenue, pipeline, top dishes, and calendar orders.
  - Staff performance endpoint returns waiter and driver metrics.

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)

## Architecture Overview
The system follows a layered architecture:
- API layer: Express routers handle HTTP requests and enforce authentication and authorization.
- Security layer: JWT verification resolves the current user; role checks restrict access; check-in enforcement ensures required presence for certain roles.
- Data layer: Prisma models map to PostgreSQL tables; raw SQL is used for complex aggregations in reports.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Router as "Express Route"
participant Auth as "auth.js"
participant DB as "Prisma / PostgreSQL"
participant Reports as "dashboardReports.js"
Client->>Router : "HTTP request"
Router->>Auth : "protect() + authorize()"
Auth-->>Router : "req.user"
Router->>DB : "Query / Mutation"
DB-->>Router : "Result"
Router->>Reports : "Aggregation (optional)"
Reports-->>Router : "Aggregated data"
Router-->>Client : "JSON response"
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

## Detailed Component Analysis

### User Registration and Approval Workflows
- Creation:
  - POST `/api/users` requires a role and validates that the requester can manage the target role.
  - Request body fields are whitelisted and coerced; name fields are resolved; password is hashed.
- Profile updates:
  - PATCH `/api/users/me` allows updating name, phone, avatar_url.
  - PATCH `/api/users/me/password` verifies current password and stores a new hash.
- Status management:
  - PATCH `/api/users/:id/status` toggles `is_active`, sets `disabled_reason` and `disabled_at`.
- Deletion:
  - DELETE `/api/users/:id` prevents deleting owner accounts.

```mermaid
flowchart TD
Start(["POST /api/users"]) --> ValidateRole["Validate requester can manage target role"]
ValidateRole --> WhitelistFields["Whitelist and coerce fields"]
WhitelistFields --> HashPassword["Hash password"]
HashPassword --> CreateUser["Create user row"]
CreateUser --> Respond["Return safe user object"]
Respond --> End(["Done"])
```

**Diagram sources**
- [users.js:143-174](file://biryanibox-backend/routes/users.js#L143-L174)

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

### Role-Based Access Control
- Authorization middleware:
  - `authorize(...roles)` enforces allowed roles per route.
  - `requireCheckIn` exempts owner and customer; staff must have an active shift or the `is_checked_in` flag set.
- Role hierarchy:
  - Owner can manage managers and all staff roles.
  - Manager can manage waiter, chef, delivery, and support roles.
  - Waiter has read-only access to delivery riders.

```mermaid
flowchart TD
Req(["Incoming request"]) --> Protect["JWT verify -> req.user"]
Protect --> RoleCheck{"Authorized role?"}
RoleCheck --> |Yes| CheckIn{"Staff role needs check-in?"}
RoleCheck --> |No| Deny["403 Not authorized"]
CheckIn --> |No| Next["Proceed"]
CheckIn --> |Yes| ActiveShift{"Active shift or flag?"}
ActiveShift --> |Yes| Next
ActiveShift --> |No| RequireCheckin["403 Check-in required"]
```

**Diagram sources**
- [auth.js:50-97](file://biryanibox-backend/middleware/auth.js#L50-L97)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [users.js:9-20](file://biryanibox-backend/routes/users.js#L9-L20)

### Staff Profile Management
- Read own profile:
  - GET `/api/users/me`
- Update own profile:
  - PATCH `/api/users/me`
- Change password:
  - PATCH `/api/users/me/password`
- List users:
  - GET `/api/users` with optional role filter; visibility constrained by role.
- Manage specific user:
  - GET `/api/users/:id`
  - PUT `/api/users/:id` with role change validation
  - PATCH `/api/users/:id/status`
  - PATCH `/api/users/:id/password`
  - DELETE `/api/users/:id`

**Section sources**
- [users.js:64-307](file://biryanibox-backend/routes/users.js#L64-L307)

### Shift Tracking System
- Clock-in:
  - POST `/api/shifts/checkin` creates an active shift log and sets `is_checked_in`.
- Clock-out:
  - PATCH `/api/shifts/:id/checkout` or POST `/api/shifts/checkout` computes duration and marks completed.
- Active shifts:
  - GET `/api/shifts/active` lists currently checked-in staff (owner/manager).
- My active shift:
  - GET `/api/shifts/my-active`
- Check-in status:
  - GET `/api/shifts/checkin-status`
- Listing and filtering:
  - GET `/api/shifts` supports date, user_id, role, and period filters.
- Manual creation and deletion:
  - POST `/api/shifts` (owner/manager)
  - DELETE `/api/shifts/:id` (owner)

```mermaid
sequenceDiagram
participant Staff as "Staff User"
participant Shifts as "shifts.js"
participant DB as "PostgreSQL"
Staff->>Shifts : "POST /api/shifts/checkin"
Shifts->>DB : "Find active shift"
alt "Already active"
Shifts->>DB : "Update is_checked_in = true"
Shifts-->>Staff : "Existing shift"
else "No active shift"
Shifts->>DB : "Create shiftLog (active)"
Shifts->>DB : "Update user.is_checked_in"
Shifts-->>Staff : "New shift"
end
Staff->>Shifts : "POST /api/shifts/checkout"
Shifts->>DB : "Find active shift"
Shifts->>DB : "Update shiftLog (completed, duration)"
Shifts->>DB : "Update user.is_checked_in = false"
Shifts-->>Staff : "Completed shift"
```

**Diagram sources**
- [shifts.js:87-209](file://biryanibox-backend/routes/shifts.js#L87-L209)

**Section sources**
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)

### Leave Management System
- Apply for leave:
  - POST `/api/leaves` validates dates and days; persists with user and role context.
- View leaves:
  - GET `/api/leaves` with role-based visibility and optional status filter.
- Approve or reject:
  - PATCH `/api/leaves/:id/status` enforces permission rules and records approver and remarks.
- Delete leave:
  - DELETE `/api/leaves/:id` allows deletion only if pending and owned by requester (or owner).

```mermaid
flowchart TD
Apply(["POST /api/leaves"]) --> ValidateDates["Validate from_date <= to_date"]
ValidateDates --> CreateLeave["Create leave with days and role"]
CreateLeave --> Response["Return leave with user card"]
Approve(["PATCH /api/leaves/:id/status"]) --> CheckPerm["Check approver role vs leave.role"]
CheckPerm --> UpdateStatus["Set status, approved_by, approved_at, remarks"]
UpdateStatus --> Response2["Return updated leave"]
```

**Diagram sources**
- [leaves.js:15-138](file://biryanibox-backend/routes/leaves.js#L15-L138)

**Section sources**
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)

### Chef Assignment and Kitchen Operations
- Chef profiles:
  - GET `/api/chefs` and `/api/chefs/:id` return profiles with user and station info.
  - POST `/api/chefs` creates user and chef profile; PUT updates both.
  - PATCH `/api/chefs/:id/status` updates profile status.
  - DELETE `/api/chefs/:id` deactivates user and removes profile.
- Queue and assignments:
  - GET `/api/chefs/:id/queue` lists queued/cooking assignments.
  - GET `/api/kitchen/queue` lists all queued/cooking assignments across stations.
  - POST `/api/kitchen/assignments` creates assignment.
  - PATCH `/api/kitchen/assignments/:id/status` transitions state and updates avg prep time on completion.
  - PATCH `/api/kitchen/assignments/:id/reassign` reassigns chef/station and resets timing.
- Station management:
  - GET `/api/kitchen/stations` and `/api/kitchen/stations/:id`
  - POST/PUT/PATCH/DELETE for station lifecycle and chef assignment to station.
- Chef shifts:
  - GET `/api/chefs/:id/shifts`
  - GET `/api/kitchen/shifts`, POST/PUT/DELETE for scheduling.
- Performance and workload:
  - GET `/api/chefs/:id/performance` returns completed counts, avg prep time, rating, and daily completions.
  - GET `/api/kitchen/leaderboard` ranks chefs by completed orders and prep time.
  - GET `/api/kitchen/load` computes active orders and load percent per station.

```mermaid
classDiagram
class User {
+string id
+string name
+string role
+boolean is_active
}
class ChefProfile {
+string id
+string user_id
+string specialization
+string station_id
+int experience_years
+string status
+int orders_completed
+float avg_prep_time_mins
+float rating
}
class KitchenStation {
+string id
+string name
+string[] handles_categories
+int capacity
+boolean is_active
}
class ChefOrderAssignment {
+string id
+string order_id
+string chef_id
+string station_id
+string status
+datetime assigned_at
+datetime started_at
+datetime completed_at
}
class ChefShift {
+string id
+string chef_id
+datetime date
+string start_time
+string end_time
+string station_id
+string notes
}
User "1" --> "1" ChefProfile : "user_id"
KitchenStation "1" --> "many" ChefProfile : "station_id"
KitchenStation "1" --> "many" ChefOrderAssignment : "station_id"
ChefOrderAssignment "many" --> "1" User : "chef_id"
ChefShift "many" --> "1" User : "chef_id"
ChefShift "many" --> "1" KitchenStation : "station_id"
```

**Diagram sources**
- [schema.prisma:757-837](file://biryanibox-backend/prisma/schema.prisma#L757-L837)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)

**Section sources**
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)

### Staff Dashboard and Reporting
- Command hub:
  - GET `/api/dashboard/command-hub` aggregates revenue, pipeline, top dishes, and calendar orders for a given period.
- Financials:
  - GET `/api/dashboard/financials` returns revenue, cost of goods, gross profit, and margin.
- Top items:
  - GET `/api/dashboard/top-items` returns top-selling menu items since today.
- Staff performance:
  - GET `/api/dashboard/staff-performance` returns waiter and driver metrics.
- Inventory alerts:
  - GET `/api/dashboard/inventory-alerts` returns low stock items and ingredients.

```mermaid
sequenceDiagram
participant Admin as "Owner/Manager"
participant Dashboard as "dashboard.js"
participant Reports as "dashboardReports.js"
participant DB as "PostgreSQL"
Admin->>Dashboard : "GET /api/dashboard/command-hub?period=week"
Dashboard->>Reports : "revenueTotals(), revenueChart(), pipelineByStatus(), cancelledOrders(), topDishes()"
Reports->>DB : "Raw SQL aggregations"
DB-->>Reports : "Rows"
Reports-->>Dashboard : "Aggregated results"
Dashboard-->>Admin : "Command hub payload"
```

**Diagram sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboardReports.js:27-107](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L107)

**Section sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

## Dependency Analysis
Key dependencies:
- Routes depend on `auth.js` for JWT verification and role checks.
- Shifts and leaves rely on `ShiftLog` and `Leave` models with indexes for efficient queries.
- Chefs and kitchen routes depend on `ChefProfile`, `ChefOrderAssignment`, `ChefShift`, and `KitchenStation`.
- Dashboard routes use `dashboardReports.js` for raw SQL aggregations over orders, order_items, menu_recipes, and ingredients.

```mermaid
graph LR
Auth["auth.js"] --> Users["users.js"]
Auth --> Shifts["shifts.js"]
Auth --> Leaves["leaves.js"]
Auth --> Chefs["chefs.js"]
Auth --> Kitchen["kitchen.js"]
Auth --> Dashboard["dashboard.js"]
Schema["schema.prisma"] --> Users
Schema --> Shifts
Schema --> Leaves
Schema --> Chefs
Schema --> Kitchen
Reports["dashboardReports.js"] --> Dashboard
Reports --> Schema
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

## Performance Considerations
- Use allowlists and field coercion to minimize invalid writes and reduce database errors.
- Prefer indexed queries:
  - `shift_logs(user_id, status)`
  - `leaves(user_id), leaves(status)`
  - `chef_order_assignments(chef_id, status)`
  - `orders(status), orders(created_at)`
- Raw SQL aggregations in `dashboardReports.js` avoid N+1 queries and leverage GROUP BY and JOINs efficiently.
- Compute derived values at write time where appropriate (e.g., avg prep time on assignment completion).
- Limit returned relations using projections to reduce payload size.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Token invalid or missing:
  - Ensure Authorization header includes a valid Bearer token.
  - Verify JWT secret configuration.
- Check-in required:
  - Staff roles must call `/api/shifts/checkin` before protected actions requiring presence.
  - If an active shift exists but the flag is stale, the middleware self-heals by syncing the flag.
- Foreign key errors:
  - Assignments or shifts referencing non-existent users, chefs, or stations will fail; validate IDs before writing.
- Not found responses:
  - Many routes return 404 for missing resources; ensure correct IDs and existence checks.
- Permission denied:
  - Role checks prevent unauthorized updates; confirm requester role hierarchy.

**Section sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [shifts.js:211-232](file://biryanibox-backend/routes/shifts.js#L211-L232)
- [kitchen.js:129-196](file://biryanibox-backend/routes/kitchen.js#L129-L196)
- [leaves.js:78-138](file://biryanibox-backend/routes/leaves.js#L78-L138)

## Conclusion
The Staff Management system provides comprehensive APIs for user administration, shift tracking, leave management, chef assignment, and performance reporting. Role-based access control and check-in enforcement ensure secure and compliant operations. The data model and routes are designed for clarity, safety, and performance, with careful handling of field coercion, foreign keys, and aggregated reporting.

[No sources needed since this section summarizes without analyzing specific files]