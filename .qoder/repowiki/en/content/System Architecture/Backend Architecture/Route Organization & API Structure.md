# Route Organization & API Structure

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [menu.js](file://biryanibox-backend/routes/menu.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [authMiddleware.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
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
This document explains the modular Express.js routing pattern used by the backend, focusing on how routes are organized under `/api`, how authentication and authorization are applied, and how business logic is separated from route handlers. It also documents naming conventions, parameter validation patterns, response formatting standards, middleware attachment per route, error handling at different levels, and guidelines for adding new routes while maintaining consistency across the API surface.

## Project Structure
The backend uses a flat but clearly grouped structure:
- `routes/` contains one file per domain resource. Each file exports an Express router mounted under `/api/<resource>` in the application bootstrap.
- `middleware/` holds reusable request processing logic such as JWT verification, role-based authorization, and global error handling.
- `services/` contains domain-specific helpers and report builders that routes call to keep route handlers focused on HTTP concerns.
- `utils/` provides serialization helpers that preserve the legacy JSON contract for frontend compatibility.

```mermaid
graph TB
Client["Client App"] --> Server["Express Server<br/>server.js"]
Server --> AuthRouter["/api/auth<br/>routes/auth.js"]
Server --> UsersRouter["/api/users<br/>routes/users.js"]
Server --> MenuRouter["/api/menu<br/>routes/menu.js"]
Server --> OrdersRouter["/api/orders<br/>routes/orders.js"]
Server --> CartRouter["/api/cart<br/>routes/cart.js"]
Server --> CheckoutRouter["/api/checkout<br/>routes/checkout.js"]
Server --> DashboardRouter["/api/dashboard<br/>routes/dashboard.js"]
AuthRouter --> AuthMW["JWT + Role Middleware<br/>middleware/auth.js"]
UsersRouter --> AuthMW
MenuRouter --> AuthMW
OrdersRouter --> AuthMW
CartRouter --> AuthMW
CheckoutRouter --> AuthMW
DashboardRouter --> AuthMW
AuthRouter --> UserService["User Service Helpers<br/>services/userService.js"]
OrdersRouter --> Serialize["Response Serialization<br/>utils/serialize.js"]
MenuRouter --> Serialize
UsersRouter --> Serialize
CartRouter --> Serialize
CheckoutRouter --> Serialize
DashboardRouter --> Reports["Dashboard Reports Service<br/>services/reports/dashboardReports.js"]
Server --> ErrorMW["Global Error Handler<br/>middleware/errorHandler.js"]
```

**Diagram sources**
- [server.js:48-76](file://biryanibox-backend/server.js#L48-L76)
- [auth.js:1-15](file://biryanibox-backend/routes/auth.js#L1-L15)
- [users.js:1-8](file://biryanibox-backend/routes/users.js#L1-L8)
- [menu.js:1-6](file://biryanibox-backend/routes/menu.js#L1-L6)
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [cart.js:1-6](file://biryanibox-backend/routes/cart.js#L1-L6)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [dashboard.js:1-6](file://biryanibox-backend/routes/dashboard.js#L1-L6)
- [authMiddleware.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [userService.js:1-16](file://biryanibox-backend/services/userService.js#L1-L16)
- [serialize.js:1-28](file://biryanibox-backend/utils/serialize.js#L1-L28)

**Section sources**
- [server.js:48-76](file://biryanibox-backend/server.js#L48-L76)

## Core Components
- Route modules export an Express Router and register handlers with method and path. They import shared middleware and services, validate inputs, enforce authorization, interact with Prisma, and return standardized responses.
- Authentication and authorization are centralized in middleware. Routes attach `protect`, `optionalProtect`, `authorize`, and `requireCheckIn` where appropriate.
- Services encapsulate domain logic (e.g., password hashing, OTP generation, token signing, dashboard reports).
- Serialization utilities ensure backward-compatible JSON shapes for clients expecting `_id` aliases and folded relations.

Key responsibilities:
- Routes: HTTP boundaries, input validation, authorization checks, data access orchestration, response shaping.
- Middleware: JWT decoding, user resolution, role checks, check-in enforcement, global error mapping.
- Services: cryptographic operations, email delivery coordination, reporting queries, pricing calculations.
- Utils: consistent ID aliasing, relation folding, safe user projection.

**Section sources**
- [auth.js:1-15](file://biryanibox-backend/routes/auth.js#L1-L15)
- [users.js:1-8](file://biryanibox-backend/routes/users.js#L1-L8)
- [menu.js:1-6](file://biryanibox-backend/routes/menu.js#L1-L6)
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [cart.js:1-6](file://biryanibox-backend/routes/cart.js#L1-L6)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [dashboard.js:1-6](file://biryanibox-backend/routes/dashboard.js#L1-L6)
- [authMiddleware.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [userService.js:1-16](file://biryanibox-backend/services/userService.js#L1-L16)
- [serialize.js:1-28](file://biryanibox-backend/utils/serialize.js#L1-L28)

## Architecture Overview
The server bootstraps CORS, JSON parsing, mounts all `/api/*` routers, registers a root health endpoint, and installs the global error handler last. Each route module is responsible for its own validation and error propagation via `next(err)`.

```mermaid
sequenceDiagram
participant C as "Client"
participant S as "Express Server"
participant R as "Route Module"
participant M as "Auth Middleware"
participant D as "Data Layer (Prisma)"
participant U as "Utils/Services"
C->>S : "HTTP Request"
S->>R : "Dispatch to /api/* router"
R->>M : "protect / authorize / requireCheckIn"
M-->>R : "req.user or 401/403"
R->>D : "Query / Mutation"
D-->>R : "Rows / Errors"
R->>U : "Serialize / Helpers"
U-->>R : "Normalized Response Shape"
R-->>C : "JSON { success, data/message }"
Note over S : "Global errorHandler catches unhandled errors"
```

**Diagram sources**
- [server.js:44-78](file://biryanibox-backend/server.js#L44-L78)
- [authMiddleware.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Detailed Component Analysis

### Authentication Routes (`/api/auth`)
Responsibilities:
- OTP-based registration flow, direct legacy registration, login, logout, profile retrieval, token refresh, and password reset flows.
- Email delivery through Resend or SMTP with fallback behavior.
- Role normalization and privilege controls for self-signup.

Patterns:
- Input validation returns `{ success: false, message }` with appropriate status codes.
- Session endpoints return `{ success: true, token, user }` using a normalized payload.
- Protected endpoints use `protect`; privileged actions may additionally use `authorize`.

```mermaid
flowchart TD
Start(["POST /api/auth/send-otp"]) --> Validate["Validate email and role"]
Validate --> Exists{"Existing verified account?"}
Exists --> |Yes| Conflict["409 Already registered"]
Exists --> |No| CreatePending["Create pending user with OTP"]
CreatePending --> SendMail["Send OTP via Resend or SMTP"]
SendMail --> MailOK{"Email sent?"}
MailOK --> |No| MailFail["502 Could not send email"]
MailOK --> |Yes| Success["200 OTP sent"]
```

**Diagram sources**
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)

**Section sources**
- [auth.js:1-15](file://biryanibox-backend/routes/auth.js#L1-L15)
- [auth.js:181-249](file://biryanibox-backend/routes/auth.js#L181-L249)
- [auth.js:251-315](file://biryanibox-backend/routes/auth.js#L251-L315)
- [auth.js:317-381](file://biryanibox-backend/routes/auth.js#L317-L381)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:424-446](file://biryanibox-backend/routes/auth.js#L424-L446)
- [auth.js:448-529](file://biryanibox-backend/routes/auth.js#L448-L529)
- [auth.js:531-596](file://biryanibox-backend/routes/auth.js#L531-L596)

### User Management Routes (`/api/users`)
Responsibilities:
- List users with role-scoped visibility, read/update own profile, change password, manage staff accounts, adjust loyalty points, and delete staff.

Patterns:
- Field whitelisting and type coercion before writes.
- Role-based authorization via `authorize('owner', 'manager', ...)` and custom `canManage` checks.
- Safe user projection excludes sensitive fields.

```mermaid
classDiagram
class UsersRouter {
+GET "/"
+GET "/me"
+PATCH "/me"
+PATCH "/me/password"
+GET "/ : id"
+POST "/"
+PUT "/ : id"
+PATCH "/ : id/status"
+PATCH "/ : id/password"
+DELETE "/ : id"
+GET "/ : id/loyalty"
+PATCH "/ : id/loyalty"
}
class AuthMiddleware {
+protect(req,res,next)
+authorize(...roles)(req,res,next)
+requireCheckIn(req,res,next)
}
class UserService {
+hashPassword(plain)
+matchPassword(plain, hash)
+resolveNameFields(fields, existing)
}
class Serialize {
+withId(obj)
+withIds(arr)
+publicUser(user)
}
UsersRouter --> AuthMiddleware : "uses"
UsersRouter --> UserService : "uses"
UsersRouter --> Serialize : "uses"
```

**Diagram sources**
- [users.js:1-36](file://biryanibox-backend/routes/users.js#L1-L36)
- [users.js:64-110](file://biryanibox-backend/routes/users.js#L64-L110)
- [users.js:112-132](file://biryanibox-backend/routes/users.js#L112-L132)
- [users.js:134-174](file://biryanibox-backend/routes/users.js#L134-L174)
- [users.js:176-206](file://biryanibox-backend/routes/users.js#L176-L206)
- [users.js:208-231](file://biryanibox-backend/routes/users.js#L208-L231)
- [users.js:233-254](file://biryanibox-backend/routes/users.js#L233-L254)
- [users.js:256-266](file://biryanibox-backend/routes/users.js#L256-L266)
- [users.js:268-304](file://biryanibox-backend/routes/users.js#L268-L304)
- [authMiddleware.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)
- [serialize.js:11-28](file://biryanibox-backend/utils/serialize.js#L11-L28)

**Section sources**
- [users.js:1-36](file://biryanibox-backend/routes/users.js#L1-L36)
- [users.js:64-110](file://biryanibox-backend/routes/users.js#L64-L110)
- [users.js:112-132](file://biryanibox-backend/routes/users.js#L112-L132)
- [users.js:134-174](file://biryanibox-backend/routes/users.js#L134-L174)
- [users.js:176-206](file://biryanibox-backend/routes/users.js#L176-L206)
- [users.js:208-231](file://biryanibox-backend/routes/users.js#L208-L231)
- [users.js:233-254](file://biryanibox-backend/routes/users.js#L233-L254)
- [users.js:256-266](file://biryanibox-backend/routes/users.js#L256-L266)
- [users.js:268-304](file://biryanibox-backend/routes/users.js#L268-L304)

### Menu Routes (`/api/menu`)
Responsibilities:
- Public listing with filters, single item lookup, create/update/delete, availability toggle, and stock adjustment.

Patterns:
- Query parameters map directly to Prisma filters.
- Write endpoints protected by `protect` and `authorize('owner', 'manager')`.
- Field whitelisting prevents unknown keys from reaching Prisma.

```mermaid
flowchart TD
A["GET /api/menu?category&isVeg&spiceLevel&search"] --> B["Build where clause"]
B --> C["Find menu items ordered by category/name"]
C --> D["Return { success, count, data }"]
E["POST /api/menu (owner/manager)"] --> F["Whitelist fields"]
F --> G["Create menuItem"]
G --> H["Return 201 { success, data }"]
I["PUT /api/menu/:id (owner/manager)"] --> J["Find existing"]
J --> K["Update with whitelist"]
K --> L["Return { success, data }"]
```

**Diagram sources**
- [menu.js:23-47](file://biryanibox-backend/routes/menu.js#L23-L47)
- [menu.js:49-56](file://biryanibox-backend/routes/menu.js#L49-L56)
- [menu.js:58-64](file://biryanibox-backend/routes/menu.js#L58-L64)
- [menu.js:66-78](file://biryanibox-backend/routes/menu.js#L66-L78)
- [menu.js:80-92](file://biryanibox-backend/routes/menu.js#L80-L92)
- [menu.js:94-106](file://biryanibox-backend/routes/menu.js#L94-L106)
- [menu.js:108-117](file://biryanibox-backend/routes/menu.js#L108-L117)

**Section sources**
- [menu.js:1-21](file://biryanibox-backend/routes/menu.js#L1-L21)
- [menu.js:23-47](file://biryanibox-backend/routes/menu.js#L23-L47)
- [menu.js:49-56](file://biryanibox-backend/routes/menu.js#L49-L56)
- [menu.js:58-64](file://biryanibox-backend/routes/menu.js#L58-L64)
- [menu.js:66-78](file://biryanibox-backend/routes/menu.js#L66-L78)
- [menu.js:80-92](file://biryanibox-backend/routes/menu.js#L80-L92)
- [menu.js:94-106](file://biryanibox-backend/routes/menu.js#L94-L106)
- [menu.js:108-117](file://biryanibox-backend/routes/menu.js#L108-L117)

### Order Routes (`/api/orders`)
Responsibilities:
- Financials, order history, live tracking, waiter/chef views, list orders with role-aware filtering, public tracker, create orders (signed-in and guest), confirmations, and status transitions.

Patterns:
- Complex role-based filtering for customers, waiters, chefs, managers, owners.
- Status transition rules enforced via permission maps and valid transitions.
- Guest ordering supported via `optionalProtect` with strict table QR constraints.
- Delivery fee computed via pricing service; notifications sent to relevant roles.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Orders as "Orders Router"
participant Pricing as "Pricing Service"
participant DB as "Prisma"
participant Notify as "Notify Utility"
Client->>Orders : "POST /api/orders/guest"
Orders->>Orders : "Validate contact, items, table"
Orders->>DB : "Lookup menu items"
DB-->>Orders : "Items + availability"
Orders->>Pricing : "calculateDeliveryPrice(address, subtotal)"
Pricing-->>Orders : "deliveryFee, distanceKm"
Orders->>DB : "Create order + items"
Orders->>DB : "Deduct ingredient stock"
Orders->>Notify : "Notify chefs/managers/waiters/riders"
Orders-->>Client : "201 { success, data }"
```

**Diagram sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [orders.js:256-287](file://biryanibox-backend/routes/orders.js#L256-L287)
- [orders.js:289-319](file://biryanibox-backend/routes/orders.js#L289-L319)
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)
- [orders.js:436-465](file://biryanibox-backend/routes/orders.js#L436-L465)

**Section sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [orders.js:256-287](file://biryanibox-backend/routes/orders.js#L256-L287)
- [orders.js:289-319](file://biryanibox-backend/routes/orders.js#L289-L319)
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)
- [orders.js:436-465](file://biryanibox-backend/routes/orders.js#L436-L465)
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)

### Cart Routes (`/api/cart`)
Responsibilities:
- Read cart, add items, update quantity, remove items, clear cart.

Patterns:
- Quantity validation and availability checks.
- Upsert behavior based on unique `(user_id, menu_item_id)` key.
- Consistent response shape with `withId`.

**Section sources**
- [cart.js:1-26](file://biryanibox-backend/routes/cart.js#L1-L26)
- [cart.js:27-38](file://biryanibox-backend/routes/cart.js#L27-L38)
- [cart.js:40-70](file://biryanibox-backend/routes/cart.js#L40-L70)
- [cart.js:72-95](file://biryanibox-backend/routes/cart.js#L72-L95)
- [cart.js:97-113](file://biryanibox-backend/routes/cart.js#L97-L113)

### Checkout Routes (`/api/checkout`)
Responsibilities:
- Validate cart, generate invoice, place order with transactional guarantees, apply gift cards and coupons, compute delivery fees, deduct stock, award loyalty, and create delivery records when applicable.

Patterns:
- Transactional order creation ensures atomicity across order, items, and ingredient deductions.
- Race condition guard prevents double-checkout from same cart.
- Discount precedence: gift card first, then coupon, capped at remaining amount.

```mermaid
flowchart TD
V["POST /api/checkout/validate"] --> CheckCart["Load cart and validate items"]
CheckCart --> Issues{"Issues found?"}
Issues --> |Yes| ReturnIssues["400 { issues }"]
Issues --> |No| CalcTotal["Compute total"]
CalcTotal --> OK["200 { success, total }"]
P["POST /api/checkout"] --> ValidateAddress["Validate delivery address if needed"]
ValidateAddress --> LoadCart["Load cart"]
LoadCart --> GiftCard["Apply gift card if provided"]
GiftCard --> Coupon["Apply coupon discount"]
Coupon --> DeliveryFee["Compute delivery fee"]
DeliveryFee --> StockCheck["Verify ingredient stock"]
StockCheck --> Transaction["Transaction: claim cart, create order/items, deduct stock, award points"]
Transaction --> CommitGift["Commit gift card usage"]
CommitGift --> LoyaltyTx["Create loyalty transaction"]
LoyaltyTx --> DeliveryRecord["Create delivery record if delivery"]
DeliveryRecord --> Result["201 { success, data }"]
```

**Diagram sources**
- [checkout.js:21-50](file://biryanibox-backend/routes/checkout.js#L21-L50)
- [checkout.js:52-80](file://biryanibox-backend/routes/checkout.js#L52-L80)
- [checkout.js:82-340](file://biryanibox-backend/routes/checkout.js#L82-L340)

**Section sources**
- [checkout.js:1-20](file://biryanibox-backend/routes/checkout.js#L1-L20)
- [checkout.js:21-50](file://biryanibox-backend/routes/checkout.js#L21-L50)
- [checkout.js:52-80](file://biryanibox-backend/routes/checkout.js#L52-L80)
- [checkout.js:82-340](file://biryanibox-backend/routes/checkout.js#L82-L340)

### Dashboard Routes (`/api/dashboard`)
Responsibilities:
- Command hub aggregation, overview, financials, revenue charts, top items, staff performance, inventory alerts.

Patterns:
- All endpoints protected by `protect` and `authorize('owner', 'manager')`.
- Delegates heavy aggregations to `services/reports/dashboardReports.js`.
- Date range and chart unit helpers normalize query parameters.

**Section sources**
- [dashboard.js:1-14](file://biryanibox-backend/routes/dashboard.js#L1-L14)
- [dashboard.js:15-53](file://biryanibox-backend/routes/dashboard.js#L15-L53)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboard.js:165-185](file://biryanibox-backend/routes/dashboard.js#L165-L185)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboard.js:205-214](file://biryanibox-backend/routes/dashboard.js#L205-L214)
- [dashboard.js:216-223](file://biryanibox-backend/routes/dashboard.js#L216-L223)
- [dashboard.js:225-231](file://biryanibox-backend/routes/dashboard.js#L225-L231)
- [dashboard.js:233-246](file://biryanibox-backend/routes/dashboard.js#L233-L246)

## Dependency Analysis
- Routes depend on:
  - `middleware/auth.js` for JWT verification, optional protection, role authorization, and shift check-in enforcement.
  - `services/userService.js` for password hashing, matching, name field resolution, OTP generation, and JWT signing.
  - `utils/serialize.js` for `_id` aliasing, safe user projection, and relation folding.
  - Prisma client for data access.
- The server wires routers and global error handling.

```mermaid
graph LR
Server["server.js"] --> AuthR["routes/auth.js"]
Server --> UsersR["routes/users.js"]
Server --> MenuR["routes/menu.js"]
Server --> OrdersR["routes/orders.js"]
Server --> CartR["routes/cart.js"]
Server --> CheckoutR["routes/checkout.js"]
Server --> DashR["routes/dashboard.js"]
AuthR --> AuthMW["middleware/auth.js"]
UsersR --> AuthMW
MenuR --> AuthMW
OrdersR --> AuthMW
CartR --> AuthMW
CheckoutR --> AuthMW
DashR --> AuthMW
AuthR --> USvc["services/userService.js"]
UsersR --> USvc
OrdersR --> Ser["utils/serialize.js"]
MenuR --> Ser
UsersR --> Ser
CartR --> Ser
CheckoutR --> Ser
DashR --> Reports["services/reports/dashboardReports.js"]
Server --> ErrH["middleware/errorHandler.js"]
```

**Diagram sources**
- [server.js:48-76](file://biryanibox-backend/server.js#L48-L76)
- [auth.js:1-15](file://biryanibox-backend/routes/auth.js#L1-L15)
- [users.js:1-8](file://biryanibox-backend/routes/users.js#L1-L8)
- [menu.js:1-6](file://biryanibox-backend/routes/menu.js#L1-L6)
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [cart.js:1-6](file://biryanibox-backend/routes/cart.js#L1-L6)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [dashboard.js:1-6](file://biryanibox-backend/routes/dashboard.js#L1-L6)
- [authMiddleware.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [userService.js:1-16](file://biryanibox-backend/services/userService.js#L1-L16)
- [serialize.js:1-28](file://biryanibox-backend/utils/serialize.js#L1-L28)

**Section sources**
- [server.js:48-76](file://biryanibox-backend/server.js#L48-L76)

## Performance Considerations
- Use Prisma projections and `include` selectively to avoid over-fetching.
- Batch related reads (e.g., order items, deliveries) to reduce round-trips.
- Prefer `updateMany` and `createMany` where possible.
- Avoid N+1 queries by preloading IDs and building maps.
- Keep transactions scoped to critical sections (order creation, stock deduction, loyalty updates).
- Offload heavy aggregations to dedicated report services.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common error handling patterns:
- Route-level validation returns `{ success: false, message }` with 4xx status codes.
- Global error handler normalizes known errors (e.g., cast errors, duplicate keys, validation errors) into consistent JSON.
- Uncaught exceptions propagate to the global handler, which responds with `{ success: false, message }`.

Guidelines:
- Always wrap async route logic in try/catch and forward errors via `next(err)`.
- Map database-specific errors to meaningful messages.
- Ensure every response includes `success` and either `data` or `message`.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Conclusion
The API follows a clean separation of concerns:
- Routes define HTTP boundaries and coordinate validation, authorization, and data access.
- Middleware centralizes authentication, authorization, and check-in enforcement.
- Services encapsulate domain logic and reporting.
- Utilities maintain a stable JSON contract for clients.

Consistency is achieved through:
- Standardized response shapes.
- Centralized auth middleware.
- Field whitelisting and explicit type coercion.
- Clear naming conventions for routes and parameters.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Naming Conventions
- Route files mirror domain nouns: `auth`, `users`, `menu`, `orders`, `cart`, `checkout`, `dashboard`.
- Endpoints use kebab-case paths at mount level (`/api/delivery-pricing`) and camelCase params inside handlers.
- Query parameters are lowercase and snake_case where appropriate (`customer_id`, `waiter_id`).

### Parameter Validation Patterns
- Normalize emails and trim strings.
- Enforce minimum password length.
- Whitelist writable fields and coerce types explicitly.
- Validate numeric quantities and prices.
- For guests, enforce table QR presence and restrict order types.

### Response Formatting Standards
- Success: `{ success: true, data: ..., message?: string }`
- Failure: `{ success: false, message: string, code?: string }`
- Use `withId`/`withIds` to include `_id` alias.
- Fold relations to match legacy populate behavior.

### API Versioning Strategy
- Current versioning is implicit via base path `/api/*`.
- To introduce breaking changes, consider prefixing with a version segment (e.g., `/api/v1/*`) and mounting new routes accordingly.
- Maintain backward-compatible serializers until clients migrate.

### Documentation Patterns
- Document each endpoint’s purpose, required headers, body schema, and response shape.
- Include example requests/responses and error codes.
- Group by domain and note required roles.

### Guidelines for Adding New Routes
Steps:
1. Create a new file under `routes/` named after the domain resource.
2. Export an Express Router and register handlers with method and path.
3. Import `protect`, `authorize`, and `requireCheckIn` from `middleware/auth.js` where needed.
4. Validate inputs early and return `{ success: false, message }` with appropriate status codes.
5. Use Prisma with projections and batched reads.
6. Wrap mutations in transactions when multiple tables must be updated atomically.
7. Serialize responses with `withId`/`withIds` and fold relations as needed.
8. Mount the router in `server.js` under `/api/<resource>`.
9. Add global error handling via `next(err)` so the errorHandler can respond consistently.

Best practices:
- Keep route handlers thin; move complex logic to services.
- Use field whitelists for writes.
- Enforce role-based access with `authorize`.
- Return consistent JSON shapes.
- Log actionable errors and avoid leaking internals.

[No sources needed since this section provides general guidance]