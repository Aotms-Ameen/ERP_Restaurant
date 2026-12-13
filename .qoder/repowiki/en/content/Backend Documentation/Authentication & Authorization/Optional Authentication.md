# Optional Authentication

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [server.js](file://biryanibox-backend/server.js)
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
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
This document explains the optional authentication pattern used for guest users and public endpoints. The backend provides an `optionalProtect` middleware that gracefully handles missing or invalid tokens without blocking requests. This enables features such as table-QR ordering, where guests can browse menus and place orders without mandatory authentication. It also covers how routes can support both authenticated and guest users, how user context differs between logged-in and anonymous states, and the security considerations for guest access patterns and data isolation.

## Project Structure
The optional authentication behavior spans a small set of focused files:
- Backend middleware defines strict and optional token handling.
- Order routes expose both protected and guest entry points.
- Frontend components generate table QR links and guard staff-only pages.
- Auth context manages session state on the client.

```mermaid
graph TB
subgraph "Backend"
MW["middleware/auth.js<br/>protect / optionalProtect"]
ORD["routes/orders.js<br/>POST /guest + GET /track/:id"]
CRT["routes/cart.js<br/>protected cart APIs"]
SRV["server.js<br/>route mounting"]
end
subgraph "Frontend"
QR["components/TableQR.jsx<br/>table menu URL generation"]
PR["components/ProtectedRoute.jsx<br/>staff route guard"]
AC["context/AuthContext.jsx<br/>session state"]
end
QR --> |"HTTP request"| SRV
SRV --> ORD
SRV --> CRT
ORD --> MW
CRT --> MW
PR --> AC
```

**Diagram sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)
- [orders.js:436-497](file://biryanibox-backend/routes/orders.js#L436-L497)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [server.js:47-59](file://biryanibox-backend/server.js#L47-L59)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)
- [AuthContext.jsx:5-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L49)

**Section sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)
- [orders.js:436-497](file://biryanibox-backend/routes/orders.js#L436-L497)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [server.js:47-59](file://biryanibox-backend/server.js#L47-L59)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)
- [AuthContext.jsx:5-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L49)

## Core Components
- `optionalProtect`: Extracts the Bearer token; if present and valid, attaches the resolved user to `req.user`. If absent or invalid, it continues the request as a guest without erroring.
- `protect`: Requires a valid token and returns 401 otherwise.
- `authorize` and `requireCheckIn`: Role and shift-based guards used by staff endpoints.
- Guest order endpoint: `POST /api/orders/guest` uses `optionalProtect`, allowing unauthenticated guests to place orders when coming from a table QR.
- Public tracker endpoint: `GET /api/orders/track/:id` uses `optionalProtect` so guests can track orders without signing in.
- Protected cart endpoints: All cart routes use `protect`, ensuring only signed-in users manipulate their server-side cart.
- Frontend QR flow: Table QR component generates a storefront URL with a table parameter; guests scan and land on the menu.
- Frontend auth guard: `ProtectedRoute` blocks unauthenticated users from staff areas.

**Section sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)
- [orders.js:436-497](file://biryanibox-backend/routes/orders.js#L436-L497)
- [orders.js:794-797](file://biryanibox-backend/routes/orders.js#L794-L797)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Architecture Overview
The optional authentication pattern is implemented at the middleware layer and applied selectively to routes that must accept both authenticated and anonymous callers.

```mermaid
sequenceDiagram
participant Client as "Guest or Customer"
participant Storefront as "Storefront (Table QR)"
participant API as "Express Server"
participant MW as "optionalProtect"
participant ORD as "Orders Route"
participant DB as "Database"
Client->>Storefront : Scan QR → open menu URL
Storefront->>API : POST /api/orders/guest {items, table_number, contact}
API->>MW : optionalProtect(req)
MW->>MW : extractToken()
alt Token present and valid
MW->>DB : resolveUser(token)
DB-->>MW : user
MW-->>ORD : req.user = user
else No token or invalid
MW-->>ORD : req.user undefined (guest)
end
ORD->>ORD : validate inputs, enforce guest rules
ORD->>DB : create order + items
DB-->>ORD : persisted order
ORD-->>Client : 201 created + order summary
```

**Diagram sources**
- [auth.js:37-48](file://biryanibox-backend/middleware/auth.js#L37-L48)
- [orders.js:436-497](file://biryanibox-backend/routes/orders.js#L436-L497)
- [orders.js:794-797](file://biryanibox-backend/routes/orders.js#L794-L797)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

## Detailed Component Analysis

### Optional Protect Middleware
`optionalProtect` implements graceful guest handling:
- Extracts the Authorization header and parses the Bearer token.
- If no token is present, immediately calls `next()` without error.
- If a token is present, resolves the user from the database. On success, attaches `req.user`; on failure, ignores the error and treats the caller as a guest.
- Always proceeds to the next handler, never returning an error response for missing or invalid tokens.

```mermaid
flowchart TD
Start(["optionalProtect(req,res,next)"]) --> Extract["Extract Bearer token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| NextNoUser["next() as guest"]
HasToken --> |Yes| Resolve["resolveUser(token)"]
Resolve --> Resolved{"User found?"}
Resolved --> |Yes| Attach["req.user = user"]
Resolved --> |No| Ignore["Ignore error (invalid/expired)"]
Attach --> NextWithUser["next() with req.user"]
Ignore --> NextNoUser
NextWithUser --> End(["Continue to route"])
NextNoUser --> End
```

**Diagram sources**
- [auth.js:37-48](file://biryanibox-backend/middleware/auth.js#L37-L48)

**Section sources**
- [auth.js:37-48](file://biryanibox-backend/middleware/auth.js#L37-L48)

### Guest Ordering Endpoint
The guest ordering path demonstrates how optional authentication supports mixed contexts:
- `POST /api/orders/guest` is mounted under `/api/orders` and guarded by `optionalProtect`.
- Inside the shared `createOrder` logic:
  - `req.user || null` determines whether the actor is authenticated.
  - Guests are not allowed delivery or takeaway unless they sign in; dine-in requires a real table number from the QR.
  - Contact details are required for guests and customers; email is optional.
  - Waiter assignment is trusted only from staff; guests cannot inject `waiter_id`.
  - Discounts are applied only for authenticated customers; guests receive zero discount.
  - A guest’s table is validated against the restaurant tables before creating the order.

```mermaid
flowchart TD
Entry(["POST /api/orders/guest"]) --> Guard["optionalProtect"]
Guard --> Validate["Validate body: items, contact, order_type, table_number"]
Validate --> GuestRules{"Is guest?"}
GuestRules --> |Yes| DineOnly["Allow only dine-in with valid table"]
GuestRules --> |No| StaffPath["Staff path: trust waiter_id, allow discounts"]
DineOnly --> ValidateItems["Validate menu items and availability"]
StaffPath --> ValidateItems
ValidateItems --> Compute["Compute subtotal, delivery fee, total"]
Compute --> CreateOrder["Persist order + items"]
CreateOrder --> Notify["Notify kitchen, managers, waiters, riders"]
Notify --> Respond(["201 Created"])
```

**Diagram sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

**Section sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

### Public Order Tracker
A public tracking endpoint allows guests to view order status without authentication:
- `GET /api/orders/track/:id` uses `optionalProtect`.
- Returns a minimal, safe projection of order fields suitable for customer tracking.
- Does not expose prices breakdown or sensitive staff data.
- Unknown IDs return 404; there is no enumeration because IDs are random tokens.

```mermaid
sequenceDiagram
participant Guest as "Guest Browser"
participant API as "Express Server"
participant ORD as "Orders Route"
participant DB as "Database"
Guest->>API : GET /api/orders/track/ : id
API->>ORD : optionalProtect(req)
ORD->>DB : find order by id
DB-->>ORD : order + items
ORD-->>Guest : minimal order tracking payload
```

**Diagram sources**
- [orders.js:436-465](file://biryanibox-backend/routes/orders.js#L436-L465)

**Section sources**
- [orders.js:436-465](file://biryanibox-backend/routes/orders.js#L436-L465)

### Protected Cart Endpoints
Cart operations remain strictly protected:
- All cart routes use `protect`, requiring a valid token.
- Operations are scoped to `user_id`, preventing cross-user access.
- Quantity validation and item existence checks ensure data integrity.

```mermaid
classDiagram
class CartRoutes {
+GET "/"
+POST "/items"
+PUT "/items/ : menuItemId"
+DELETE "/items/ : menuItemId"
+DELETE "/"
}
class AuthMiddleware {
+protect(req,res,next)
}
CartRoutes --> AuthMiddleware : "requires protect"
```

**Diagram sources**
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [auth.js:23-35](file://biryanibox-backend/middleware/auth.js#L23-L35)

**Section sources**
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)

### Frontend Table QR Flow
The frontend generates a table-specific menu URL that guests can scan:
- `tableMenuUrl(table)` builds a URL with a `?table=` query parameter.
- The generated link opens the storefront menu pre-selected for that table.
- Guests do not need to log in to browse or place dine-in orders via this flow.

```mermaid
flowchart LR
Admin["Dashboard"] --> QR["Generate Table QR"]
QR --> Link["URL with ?table=..."]
Link --> Guest["Guest scans QR"]
Guest --> Menu["Menu page with table context"]
Menu --> Order["Place dine-in order via /api/orders/guest"]
```

**Diagram sources**
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [orders.js:794-797](file://biryanibox-backend/routes/orders.js#L794-L797)

**Section sources**
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

### Frontend Auth Guard
Staff-only routes are guarded on the client:
- `ProtectedRoute` waits for `authReady` before redirect decisions.
- Unauthenticated users are redirected to `/auth`.
- Riders are routed to the rider portal when appropriate.
- Role mismatches redirect based on role.

```mermaid
flowchart TD
Enter(["Enter Route"]) --> Ready{"authReady?"}
Ready --> |No| Loading["Show loading state"]
Ready --> |Yes| HasUser{"Has user?"}
HasUser --> |No| RedirectAuth["Navigate to /auth"]
HasUser --> |Yes| RoleCheck{"Role allowed?"}
RoleCheck --> |No| RedirectRole["Navigate to home or /auth"]
RoleCheck --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

**Section sources**
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Dependency Analysis
Optional authentication depends on consistent middleware application and clear separation between guest and protected flows:
- `optionalProtect` is imported and applied only to specific routes that intentionally accept guests.
- `protect` remains the default for sensitive operations like cart management and staff dashboards.
- Order creation logic branches on `req.user` presence to apply different business rules for guests versus authenticated users.

```mermaid
graph LR
APIMW["middleware/auth.js"] --> ORD["routes/orders.js"]
APIMW --> CRT["routes/cart.js"]
ORD --> DB["Database"]
CRT --> DB
ORD --> |optionalProtect| GUEST["Guest flow"]
ORD --> |protect| STAFF["Staff flow"]
CRT --> |protect| CART["Protected cart"]
```

**Diagram sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)
- [orders.js:436-497](file://biryanibox-backend/routes/orders.js#L436-L497)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)

**Section sources**
- [auth.js:23-48](file://biryanibox-backend/middleware/auth.js#L23-L48)
- [orders.js:436-497](file://biryanibox-backend/routes/orders.js#L436-L497)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)

## Performance Considerations
- Optional authentication avoids unnecessary 401 responses for guests, reducing error-handling overhead in clients.
- Order creation batches menu item lookups and updates ingredients efficiently.
- Public tracker returns a minimal projection, limiting payload size and exposure.
- Cart operations scope queries by `user_id`, keeping reads/writes targeted and fast.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Guest order rejected due to missing table: Ensure the QR URL includes a valid table parameter and the table exists in the database.
- Invalid or expired token treated as guest: `optionalProtect` ignores token errors; verify downstream logic does not assume `req.user` is always present.
- Delivery/takeaway blocked for guests: Guests can only place dine-in orders through the QR flow; prompt them to sign in for other order types.
- Cart endpoints returning 401: These require `protect`; ensure the client sends a valid Bearer token for cart operations.
- Frontend redirect loops: Confirm `authReady` is true before rendering protected routes to avoid flashing redirects.

**Section sources**
- [orders.js:555-560](file://biryanibox-backend/routes/orders.js#L555-L560)
- [orders.js:644-651](file://biryanibox-backend/routes/orders.js#L644-L651)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [ProtectedRoute.jsx:5-35](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L35)

## Conclusion
The optional authentication pattern enables seamless guest experiences while preserving strict protection for sensitive operations. By using `optionalProtect`, endpoints can accept both authenticated and anonymous callers, applying tailored business rules per context. For table-QR ordering, guests can browse and place dine-in orders without signing in, while staff dashboards and cart operations remain securely gated. Security is maintained through input validation, role checks, data scoping, and minimal public projections.

[No sources needed since this section summarizes without analyzing specific files]