# Role-Based Order Workflows

<cite>
**Referenced Files in This Document**
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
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
This document explains how role-based order processing works across the restaurant system. It covers:
- How customers, waiters, chefs, managers/owners, and delivery drivers interact with orders
- The authorization middleware that enforces roles and check-in requirements
- Zone-based visibility for waiters (only their assigned tables)
- Protected route usage on both frontend and backend
- Role-specific API endpoints and common workflow patterns

The goal is to make the workflows understandable even if you are not deeply familiar with the codebase.

## Project Structure
The relevant parts of the project are split between a Node/Express backend and a React frontend:
- Backend routes define protected endpoints for orders, deliveries, and chef operations
- Middleware enforces authentication, role checks, and staff check-in
- Prisma schema defines the data model for users, orders, deliveries, tables, and related entities
- Frontend components protect routes by role and render role-specific dashboards

```mermaid
graph TB
subgraph "Frontend"
PR["ProtectedRoute.jsx"]
AC["AuthContext.jsx"]
OH["OrderHistory.jsx"]
DD["DeliveryDashboard.jsx"]
end
subgraph "Backend"
AUTH["middleware/auth.js"]
ORDERS["routes/orders.js"]
DEL["routes/deliveries.js"]
SCHEMA["prisma/schema.prisma"]
end
PR --> AC
OH --> ORDERS
DD --> DEL
ORDERS --> AUTH
DEL --> AUTH
ORDERS --> SCHEMA
DEL --> SCHEMA
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

## Core Components
- Authorization middleware
  - `protect`: validates JWT and attaches user to request
  - `optionalProtect`: allows guest flows without failing when no token is present
  - `authorize(...roles)`: restricts access to specific roles
  - `requireCheckIn`: ensures staff members are checked in before sensitive actions; owners and customers are exempt
- Order lifecycle
  - Creation, status transitions, table assignment, kitchen notifications, loyalty points
  - Waiter zone constraints and delivery/pickup handling
- Delivery lifecycle
  - Rider acceptance, skip, dispatch gate, location updates, status progression, earnings stats
- Frontend protection
  - Route guards enforce login and role-based navigation
  - Dashboards render role-appropriate controls

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Architecture Overview
The system uses Express routes layered with middleware for security and business rules. Orders and deliveries are modeled in Postgres via Prisma. Frontend guards ensure only authorized users see certain pages.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant FE as "Frontend Guard<br/>ProtectedRoute.jsx"
participant BE as "Express Router"
participant MW as "Auth Middleware<br/>auth.js"
participant DB as "Prisma / Postgres"
Client->>FE : Navigate to protected page
FE->>FE : Check authReady + user.role
alt Not authenticated or wrong role
FE-->>Client : Redirect to /auth or home
else Authenticated and allowed
FE-->>Client : Render page
Client->>BE : API call with Bearer token
BE->>MW : protect()
MW->>DB : Resolve user by JWT
DB-->>MW : User record
MW-->>BE : req.user attached
BE->>MW : authorize(...) / requireCheckIn()
MW-->>BE : Allow or 403
BE->>DB : Query/update models
DB-->>BE : Data
BE-->>Client : JSON response
end
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

## Detailed Component Analysis

### Customers: Browse, Create, Track Orders
Customers can:
- Place orders (signed-in or guest via table QR)
- View their own order history and live tracking
- Rate orders and earn loyalty points

Key behaviors:
- Order creation supports signed-in customers, staff POS, and guests from table QR
- Guests must scan a table QR for dine-in; delivery/takeaway requires signing in
- Customer-only filters apply to list/history/live endpoints
- Live tracking includes delivery details for delivery orders

Common endpoints used by customers:
- POST `/api/orders` (signed-in/staff) and POST `/api/orders/guest` (table QR)
- GET `/api/orders/history/:customerId`
- GET `/api/orders/live/:customerId`
- GET `/api/orders/track/:id` (public tracker for guest orders)
- PATCH `/api/orders/:id/rating`

```mermaid
flowchart TD
Start(["Customer places order"]) --> Validate["Validate items, contact info,<br/>delivery address (if applicable)"]
Validate --> GuestCheck{"Guest?"}
GuestCheck --> |Yes| QRCheck["Verify table exists"]
GuestCheck --> |No| UseUser["Use signed-in customer_id"]
QRCheck --> AssignWaiter["Auto-assign waiter by table"]
UseUser --> AssignWaiter
AssignWaiter --> CreateOrder["Create order + items,<br/>deduct ingredients,<br/>notify kitchen & managers"]
CreateOrder --> NotifyRiders{"Delivery order?"}
NotifyRiders --> |Yes| NotifyAll["Notify all riders"]
NotifyRiders --> |No| Done(["Order created"])
NotifyAll --> Done
```

**Diagram sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

**Section sources**
- [orders.js:106-205](file://biryanibox-backend/routes/orders.js#L106-L205)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [orders.js:436-501](file://biryanibox-backend/routes/orders.js#L436-L501)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [orders.js:1211-1236](file://biryanibox-backend/routes/orders.js#L1211-L1236)
- [OrderHistory.jsx:16-98](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L16-L98)
- [OrderHistory.jsx:100-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L100-L254)

### Waiters: Accept/Reject, Serve Tables, Manage Delivery
Waiters can:
- Confirm pending dine-in orders (accept/reject)
- Advance order statuses within their zone
- Dispatch pickup/delivery orders
- See only orders for their assigned tables (or delivery/pickup if they have no tables)

Key behaviors:
- Zone filtering applies to listing and status changes
- Dine-in waiters can only serve/pay their tables; delivery waiters handle delivery/pickup/takeaway
- Dispatching sets waiter_dispatched and notifies the rider

Common endpoints used by waiters:
- PATCH `/api/orders/:id/confirm` (owner/manager/waiter)
- PATCH `/api/orders/:id/status` (role-gated per status)
- GET `/api/orders` (filtered by waiter zone)
- PATCH `/api/deliveries/:id/dispatch` (waiter/manager/owner)

```mermaid
flowchart TD
WStart(["Waiter action"]) --> ZoneCheck["Resolve waiter's tables"]
ZoneCheck --> IsDeliveryWaiter{"Has tables?"}
IsDeliveryWaiter --> |No| FilterDPT["Filter orders to delivery/pickup/takeaway"]
IsDeliveryWaiter --> |Yes| FilterTables["Filter orders by table_number patterns"]
FilterDPT --> StatusAction["Apply status transition rules"]
FilterTables --> StatusAction
StatusAction --> ServePay{"Served/Paid?"}
ServePay --> |Yes| ZoneValidate["Ensure table belongs to waiter"]
ServePay --> |No| NextStep["Proceed"]
ZoneValidate --> Allowed{"Table in zone?"}
Allowed --> |No| Deny["403: Not your zone"]
Allowed --> |Yes| Update["Update order status"]
NextStep --> Update
Update --> Notify["Notify relevant roles"]
Notify --> End(["Done"])
```

**Diagram sources**
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)
- [orders.js:800-866](file://biryanibox-backend/routes/orders.js#L800-L866)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)

**Section sources**
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)
- [orders.js:800-866](file://biryanibox-backend/routes/orders.js#L800-L866)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)

### Chefs: Start Cooking, Mark Completion
Chefs can:
- Start cooking an order (claiming it if unassigned)
- Adjust estimated prep time
- Mark cooking completed
- See assignments and performance metrics

Key behaviors:
- Chef constraint prevents another chef from starting the same order
- Starting/completing cooking updates timestamps and creates/updates ChefOrderAssignment
- Notifications inform managers and waiters

Common endpoints used by chefs:
- GET `/api/chefs/:id/queue`
- PATCH `/api/orders/:id/status` (start_cooking, completed_cooking)
- PATCH `/api/orders/:id/estimate`

```mermaid
sequenceDiagram
participant Chef as "Chef UI"
participant Orders as "orders.js"
participant DB as "Postgres"
Chef->>Orders : PATCH / : id/status {status : start_cooking}
Orders->>Orders : Validate role + transitions
Orders->>DB : Check chef_id conflict
DB-->>Orders : Conflict or clear
Orders->>DB : Update order timestamps, set chef_id
Orders->>DB : Upsert ChefOrderAssignment (cooking)
Orders-->>Chef : Updated order
Chef->>Orders : PATCH / : id/status {status : completed_cooking}
Orders->>DB : Update timestamps, complete assignment
Orders-->>Chef : Updated order
```

**Diagram sources**
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [orders.js:1155-1209](file://biryanibox-backend/routes/orders.js#L1155-L1209)
- [chefs.js:156-203](file://biryanibox-backend/routes/chefs.js#L156-L203)

**Section sources**
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [orders.js:1155-1209](file://biryanibox-backend/routes/orders.js#L1155-L1209)
- [chefs.js:156-203](file://biryanibox-backend/routes/chefs.js#L156-L203)

### Managers/Owners: Approve Orders, Cancel Orders, View Reports
Managers and owners can:
- Confirm pending dine-in orders (accept/reject)
- Cancel orders
- View financial reports
- Dispatch deliveries and view live locations

Key behaviors:
- Owner-only delete endpoint
- Financial report endpoint aggregates revenue and cost of goods
- Dispatch gate ensures riders cannot pick up until waiter/manager dispatches

Common endpoints used by managers/owners:
- PATCH `/api/orders/:id/confirm`
- DELETE `/api/orders/:id`
- GET `/api/orders/financials`
- PATCH `/api/deliveries/:id/dispatch`
- GET `/api/deliveries/live-locations`

```mermaid
flowchart TD
MStart(["Manager/Owner action"]) --> Action{"Action type"}
Action --> |Confirm| ConfirmFlow["Accept/Reject pending confirmation"]
Action --> |Cancel| CancelFlow["Delete order (owner only)"]
Action --> |Report| ReportFlow["Compute revenue, COGS, breakeven"]
Action --> |Dispatch| DispatchFlow["Set waiter_dispatched, notify rider"]
ConfirmFlow --> NotifyC["Notify customer & kitchen"]
CancelFlow --> Done(["Done"])
ReportFlow --> Done
DispatchFlow --> NotifyR["Notify rider"]
NotifyR --> Done
```

**Diagram sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [orders.js:800-866](file://biryanibox-backend/routes/orders.js#L800-L866)
- [orders.js:1238-1247](file://biryanibox-backend/routes/orders.js#L1238-L1247)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)

**Section sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [orders.js:800-866](file://biryanibox-backend/routes/orders.js#L800-L866)
- [orders.js:1238-1247](file://biryanibox-backend/routes/orders.js#L1238-L1247)
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)

### Delivery Drivers: Accept Deliveries, Update Status
Drivers can:
- View available deliveries
- Accept or skip deliveries
- Pick up after waiter dispatch
- Update location and progress through delivery statuses
- Mark paid after delivery collection

Key behaviors:
- Race-safe acceptance using updateMany with status guard
- Dispatch gate blocks pickup until waiter/manager dispatches
- Location updates include coordinates and timestamp
- Stats track earnings and skipped deliveries

Common endpoints used by drivers:
- GET `/api/deliveries/available`
- POST `/api/deliveries/:id/accept`
- POST `/api/deliveries/:id/skip`
- PATCH `/api/deliveries/:id/location`
- PATCH `/api/deliveries/:id/status`
- GET `/api/deliveries/stats`

```mermaid
sequenceDiagram
participant Driver as "Driver UI"
participant Del as "deliveries.js"
participant DB as "Postgres"
Driver->>Del : GET /available
Del->>DB : Pending deliveries (exclude skipped)
DB-->>Del : List
Del-->>Driver : Available
Driver->>Del : POST / : id/accept
Del->>DB : updateMany where status=pending
DB-->>Del : Claimed?
Del-->>Driver : Assigned or error
Driver->>Del : PATCH / : id/location
Del->>DB : Update coords + last_location_at
DB-->>Del : Updated
Del-->>Driver : Updated delivery
Driver->>Del : PATCH / : id/status {picked_up|in_transit|delivered|paid}
Del->>DB : Enforce dispatch gate + ownership
DB-->>Del : Updated
Del-->>Driver : Updated delivery
```

**Diagram sources**
- [deliveries.js:69-141](file://biryanibox-backend/routes/deliveries.js#L69-L141)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [deliveries.js:199-254](file://biryanibox-backend/routes/deliveries.js#L199-L254)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [deliveries.js:69-141](file://biryanibox-backend/routes/deliveries.js#L69-L141)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [deliveries.js:199-254](file://biryanibox-backend/routes/deliveries.js#L199-L254)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [DeliveryDashboard.jsx:567-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L800)

### Authorization Middleware and Check-In Requirement
- `protect` verifies JWT and attaches user
- `optionalProtect` enables guest flows without failing
- `authorize(...roles)` restricts endpoints to specific roles
- `requireCheckIn` ensures staff (manager, waiter, chef, delivery) are checked in; owner and customer are exempt

```mermaid
flowchart TD
AStart(["Request arrives"]) --> HasToken{"Bearer token?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Resolve["Resolve user from DB"]
Resolve --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> |Yes| Attach["Attach req.user"]
Attach --> RoleCheck{"authorize(...)?"}
RoleCheck --> |Fail| Forbidden["403 Role not authorized"]
RoleCheck --> |Pass| CheckIn{"requireCheckIn?"}
CheckIn --> |No| Proceed["Next handler"]
CheckIn --> |Yes| StaffRole{"Staff role?"}
StaffRole --> |No| Proceed
StaffRole --> |Yes| CheckedIn{"is_checked_in or active shift?"}
CheckedIn --> |Yes| Proceed
CheckedIn --> |No| CheckInRequired["403 CHECK_IN_REQUIRED"]
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Frontend Protected Routes and Role Routing
- `ProtectedRoute` waits for auth readiness, redirects unauthenticated users, and enforces allowed roles
- Riders are redirected to the rider portal if they hit a non-rider route
- Customers are redirected to home when not allowed

```mermaid
flowchart TD
FRStart(["Render route"]) --> Ready{"authReady?"}
Ready --> |No| Loading["Show loading spinner"]
Ready --> |Yes| Authed{"user present?"}
Authed --> |No| ToAuth["Navigate to /auth"]
Authed --> |Yes| RoleAllowed{"allowedRoles includes user.role?"}
RoleAllowed --> |No| Redirect["Navigate to home or /auth"]
RoleAllowed --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Dependency Analysis
- Backend routes depend on:
  - Prisma client for data access
  - Notification utilities for real-time alerts
  - Authorization middleware for security
- Frontend components depend on:
  - Auth context for session state
  - API services for backend calls
  - Route guards for role enforcement

```mermaid
graph LR
ORD["orders.js"] --> AUTH["auth.js"]
ORD --> PRISMA["schema.prisma"]
DEL["deliveries.js"] --> AUTH
DEL --> PRISMA
CH["chefs.js"] --> AUTH
CH --> PRISMA
FE_PR["ProtectedRoute.jsx"] --> FE_AC["AuthContext.jsx"]
FE_OH["OrderHistory.jsx"] --> ORD
FE_DD["DeliveryDashboard.jsx"] --> DEL
```

**Diagram sources**
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderHistory.jsx:1-800](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L800)
- [DeliveryDashboard.jsx:1-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L800)

**Section sources**
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderHistory.jsx:1-800](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L800)
- [DeliveryDashboard.jsx:1-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L800)

## Performance Considerations
- Batch queries: Order history and live endpoints batch-fetch items and deliveries to reduce round-trips
- Indexes: Prisma schema includes indexes on frequently filtered fields (e.g., status, customer_id, created_at)
- Guards: Status transitions and role checks prevent unnecessary database writes
- Polling: Frontend dashboards use auto-refresh intervals; consider debouncing or WebSocket upgrades for high concurrency

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Not authorized: Missing or invalid JWT; ensure token is included in Authorization header
- 403 Role not authorized: Endpoint requires a different role; verify user role and middleware chain
- 403 CHECK_IN_REQUIRED: Staff member not checked in; complete check-in flow or confirm active shift
- 403 Not your zone: Waiter attempted to serve/pay outside assigned tables; verify table assignments
- 409 Conflict: Another chef already accepted the order; coordinate kitchen queue
- 400 Invalid status: Transition not allowed from current status; review VALID_TRANSITIONS and STATUS_PERMISSIONS

**Section sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [orders.js:84-104](file://biryanibox-backend/routes/orders.js#L84-L104)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

## Conclusion
The system enforces robust role-based access control and operational workflows:
- Customers can place and track orders safely
- Waiters manage zones and service flow
- Chefs control cooking stages and ETAs
- Managers/owners oversee approvals, cancellations, and reporting
- Delivery drivers progress orders through a guarded pipeline

Middleware and frontend guards ensure security and usability across roles.

[No sources needed since this section summarizes without analyzing specific files]