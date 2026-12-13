# API Reference

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [menu.js](file://biryanibox-backend/routes/menu.js)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
</cite>

## Update Summary
**Changes Made**
- Added Health Check Endpoints section documenting the new `/api/health` endpoint with deployment revision information
- Updated Project Structure diagram to include health endpoint
- Enhanced Core Components section to mention operational health monitoring
- Added troubleshooting guidance for health endpoint responses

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
This document provides comprehensive REST API documentation for the Biryani Box backend. It covers authentication, menu browsing, cart management, order processing, user administration, delivery logistics, business operations, and operational health monitoring endpoints. Each endpoint specifies HTTP methods, URL patterns, request/response schemas, authentication requirements, error responses, and practical client guidance.

The backend uses Express routes, Prisma ORM, JWT-based authentication, role-based authorization, and a consistent JSON envelope with `success`, `data`, `message`, and optional fields such as `count` or `total`.

## Project Structure
The relevant backend code is organized by feature:
- Routes define REST endpoints under `/api/*`.
- Middleware handles authentication, authorization, and check-in enforcement.
- Services encapsulate domain logic such as password hashing, OTP generation, token signing, and reporting.
- Utilities normalize IDs and fold Prisma relations into legacy Mongoose-compatible shapes.
- Configuration exports a shared Prisma client instance.
- Server-level endpoints provide operational health checks with deployment metadata.

```mermaid
graph TB
Client["Client App"] --> Auth["Auth Routes<br/>/api/auth/*"]
Client --> Menu["Menu Routes<br/>/api/menu/*"]
Client --> Cart["Cart Routes<br/>/api/cart/*"]
Client --> Orders["Order Routes<br/>/api/orders/*"]
Client --> Users["User Routes<br/>/api/users/*"]
Client --> Deliveries["Delivery Routes<br/>/api/deliveries/*"]
Client --> Dashboard["Dashboard Routes<br/>/api/dashboard/*"]
Client --> Health["Health Endpoint<br/>/api/health"]
Auth --> Middleware["Auth Middleware<br/>protect / authorize / requireCheckIn"]
Orders --> Middleware
Menu --> Middleware
Cart --> Middleware
Users --> Middleware
Deliveries --> Middleware
Dashboard --> Middleware
Middleware --> Prisma["Prisma Client"]
Auth --> UserService["UserService<br/>hashPassword / signToken / generateOtp"]
Orders --> Notify["Notify Helpers"]
Deliveries --> Notify
Dashboard --> Reports["Dashboard Reports Service"]
Health --> Prisma
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Core Components
- Authentication: Email OTP registration, direct registration, login, logout, profile retrieval, token refresh, password reset via link or OTP.
- Menu: Browse items with filters, retrieve single item, create/update/delete items, toggle availability, update stock.
- Cart: Add/update/remove items, clear cart, compute totals.
- Orders: Create orders (signed-in customers and staff), guest QR ordering, confirm/reject pending orders, status transitions, live tracking, financials, ratings.
- Users: List users, read own profile, update profile/password, create/update/delete staff, manage roles and status, loyalty adjustments.
- Deliveries: Geocode address, list available/completed/my-active deliveries, stats, live locations, accept/skip/dispatch/status updates, location tracking.
- Dashboard: Command hub overview, revenue charts, pipeline, top dishes, inventory alerts, financials, staff performance.
- Health: Operational health monitoring with database connectivity checks, latency metrics, uptime tracking, and deployment revision information including commit hash and branch details.

Common response envelope:
- Success: `{ success: true, data: ... }`
- Errors: `{ success: false, message: "..." }` with appropriate HTTP status codes.
- Some endpoints add `count`, `total`, or `code` fields.

Authentication:
- Most endpoints require a valid JWT in the `Authorization: Bearer <token>` header.
- Role-based access control restricts actions to specific roles.
- Staff endpoints may require an active shift check-in.
- Health endpoint requires no authentication and provides public operational status.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Architecture Overview
The API follows a layered architecture:
- Client applications send HTTP requests to Express routes.
- Route handlers validate input, enforce authentication and authorization, and delegate to Prisma queries.
- Shared middleware ensures tokens are verified, roles are checked, and staff check-in is enforced where required.
- Serialization utilities adapt Prisma outputs to maintain compatibility with existing frontend expectations.
- Server-level health endpoints provide operational visibility without authentication requirements.

```mermaid
sequenceDiagram
participant C as "Client"
participant R as "Express Router"
participant M as "Auth Middleware"
participant S as "Service/Utils"
participant H as "Health Handler"
participant DB as "Prisma/Database"
C->>R : "HTTP Request"
R->>M : "protect / authorize / requireCheckIn"
M->>DB : "Resolve user from JWT"
DB-->>M : "User object"
M-->>R : "req.user attached"
R->>S : "Domain helpers (hashing, OTP, token)"
S-->>R : "Results"
R->>DB : "Query/Update"
DB-->>R : "Data"
R-->>C : "JSON Response"
C->>H : "GET /api/health"
H->>DB : "SELECT 1"
DB-->>H : "Connection status"
H-->>C : "Health status + build info"
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Detailed Component Analysis

### Health Check Endpoints
Endpoints:
- GET /api/health

Authentication:
- No authentication required - this is a public operational endpoint.

Request/Response highlights:
- Performs a database connectivity test using `SELECT 1` query.
- Returns comprehensive health status including database connectivity, latency metrics, and uptime information.
- Includes deployment revision information with commit hash (first 7 characters) and branch name for operational visibility.
- On success: returns `status: 'ok'`, `database: 'up'`, `latency_ms`, `uptime_s`, and `build` information.
- On failure: returns `status: 'degraded'`, `database: 'down'`, `message: 'Database unreachable'`, and `build` information with 503 status code.

Error responses:
- 503 when database is unreachable with detailed error logging.
- All other errors handled by global error handler.

Operational use cases:
- Load balancer health checks and service discovery.
- Deployment verification and rollback detection.
- Monitoring system integration for alerting on service degradation.
- CI/CD pipeline validation after deployments.

```mermaid
flowchart TD
Start(["Health Check"]) --> QueryDB["Execute SELECT 1"]
QueryDB --> Success{"Database OK?"}
Success --> |Yes| ReturnOK["Return 200 OK<br/>status: ok<br/>database: up<br/>latency_ms<br/>uptime_s<br/>build info"]
Success --> |No| ReturnDegraded["Return 503 Degraded<br/>status: degraded<br/>database: down<br/>message<br/>build info"]
```

**Diagram sources**
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)

**Section sources**
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)

### Authentication Endpoints
Endpoints:
- POST /api/auth/send-otp
- POST /api/auth/verify-otp
- POST /api/auth/register
- POST /api/auth/login
- POST /api/auth/logout
- GET /api/auth/me
- POST /api/auth/refresh
- POST /api/auth/forgot-password
- POST /api/auth/reset-password
- POST /api/auth/forgot-password-otp
- POST /api/auth/reset-password-otp

Authentication:
- Registration and login do not require a token.
- Logout, me, refresh require a valid token.
- Password reset flows do not require a token; they use email verification.

Request/Response highlights:
- send-otp: Accepts email, name fields, phone, role. Returns success message after sending OTP.
- verify-otp: Validates OTP, sets real password, returns token and user payload.
- register: Direct signup without OTP; returns token and user payload.
- login: Validates credentials, checks account state, returns token and user payload.
- logout: Requires token; returns success.
- me: Requires token; returns sanitized user data.
- refresh: Requires token; returns new token if allowed.
- forgot-password: Sends reset link via email.
- reset-password: Uses token to set new password and return token.
- forgot-password-otp: Sends OTP for password reset.
- reset-password-otp: Validates OTP and sets new password.

Error responses:
- Validation errors return 400 with messages like invalid email or short password.
- Conflicts return 409 for duplicate emails.
- Delivery failures return 502 when email provider fails.
- Account restrictions return 403 for deactivated or unapproved accounts.

Practical client examples:
- Register flow: call send-otp, then verify-otp with password to receive token.
- Login flow: call login with email and password to receive token.
- Profile flow: call me with token to get current user details.
- Reset flow: call forgot-password or forgot-password-otp, then reset-password or reset-password-otp.

```mermaid
flowchart TD
Start(["Start"]) --> SendOTP["POST /api/auth/send-otp"]
SendOTP --> VerifyOTP{"OTP Valid?"}
VerifyOTP --> |Yes| SetPassword["Set real password<br/>Issue token"]
VerifyOTP --> |No| Resend["Resend OTP"]
SetPassword --> Done(["Done"])
Resend --> SendOTP
```

**Diagram sources**
- [auth.js:181-315](file://biryanibox-backend/routes/auth.js#L181-L315)

**Section sources**
- [auth.js:181-599](file://biryanibox-backend/routes/auth.js#L181-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

### Menu Endpoints
Endpoints:
- GET /api/menu
- GET /api/menu/:id
- POST /api/menu
- PUT /api/menu/:id
- PATCH /api/menu/:id/availability
- PATCH /api/menu/:id/stock
- DELETE /api/menu/:id

Authentication:
- Read endpoints are public.
- Write endpoints require a token and owner/manager roles.

Request/Response highlights:
- GET /api/menu supports query filters: category, isVeg, isHalal, spiceLevel, search, available.
- POST creates a menu item with whitelisted fields.
- PUT updates an existing item.
- PATCH toggles availability or updates stock.
- DELETE removes an item; requires owner role.

Error responses:
- 404 for missing items.
- 403 for unauthorized roles.

Practical client examples:
- Browse menu with filters for vegetarian, halal, spice level, and availability.
- Admin UI can toggle availability and adjust stock levels.

**Section sources**
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)

### Cart Endpoints
Endpoints:
- GET /api/cart
- POST /api/cart/items
- PUT /api/cart/items/:menuItemId
- DELETE /api/cart/items/:menuItemId
- DELETE /api/cart

Authentication:
- All endpoints require a valid token.

Request/Response highlights:
- GET returns cart items with menu summaries and total.
- POST adds or increments quantity; validates availability.
- PUT updates quantity; setting below 1 removes the item.
- DELETE removes a specific item or clears the entire cart.

Error responses:
- 400 for invalid quantity or unavailable items.
- 404 for missing cart items.

Practical client examples:
- Add items to cart, increment quantities, remove items, and compute totals before checkout.

**Section sources**
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)

### Order Endpoints
Endpoints:
- GET /api/orders
- GET /api/orders/history/:customerId
- GET /api/orders/live/:customerId
- GET /api/orders/my-waiter-orders/:waiterId
- GET /api/orders/my-chef-orders/:chefId
- GET /api/orders/track/:id
- GET /api/orders/:id
- POST /api/orders
- POST /api/orders/guest
- PATCH /api/orders/:id/confirm
- PATCH /api/orders/:id/status
- PATCH /api/orders/:id/estimate
- PATCH /api/orders/:id/rating
- DELETE /api/orders/:id
- GET /api/orders/financials

Authentication:
- Most endpoints require a valid token.
- Guest route allows table-QR ordering without an account.
- Status transitions require check-in for staff roles.

Request/Response highlights:
- GET lists orders with role-based filtering and includes items and delivery records where applicable.
- History and live endpoints expose customer-specific views.
- POST creates orders, validates items, computes totals, applies discounts, calculates delivery fees, deducts ingredients, and notifies kitchen/staff.
- Confirm accepts or rejects pending confirmation orders.
- Status transitions enforce role permissions, zone constraints, and valid next states.
- Estimate adjusts cooking ETA within bounds.
- Rating awards loyalty points.
- Financials provide revenue, cost of goods, profit, and breakeven analysis.

Error responses:
- 400 for validation errors and invalid transitions.
- 403 for unauthorized roles or zone violations.
- 404 for missing orders or stale menu items.
- 409 for chef acceptance conflicts.
- 422 for pricing engine errors.

Practical client examples:
- Customers place orders via signed-in route or guest QR route.
- Waiters and chefs transition order statuses through the status endpoint.
- Riders mark paid on delivery/pickup orders they handle.
- Owners/managers view financials and order history.

```mermaid
sequenceDiagram
participant Customer as "Customer"
participant Orders as "Orders Route"
participant Kitchen as "Kitchen Notifications"
participant Delivery as "Delivery Queue"
participant DB as "Prisma/Database"
Customer->>Orders : "POST /api/orders"
Orders->>DB : "Validate items & create order"
Orders->>Kitchen : "Notify chefs"
Orders->>Delivery : "Notify riders (delivery)"
Orders-->>Customer : "201 Created with order + items"
Customer->>Orders : "GET /api/orders/live/ : customerId"
Orders->>DB : "Fetch active orders + delivery"
Orders-->>Customer : "Live tracking data"
```

**Diagram sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [orders.js:800-1249](file://biryanibox-backend/routes/orders.js#L800-L1249)

**Section sources**
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)

### User Management Endpoints
Endpoints:
- GET /api/users
- GET /api/users/me
- PATCH /api/users/me
- PATCH /api/users/me/password
- GET /api/users/:id
- POST /api/users
- PUT /api/users/:id
- PATCH /api/users/:id/status
- PATCH /api/users/:id/password
- DELETE /api/users/:id
- GET /api/users/:id/loyalty
- PATCH /api/users/:id/loyalty

Authentication:
- All endpoints require a valid token.
- Manager/owner roles manage staff creation, updates, and deletions.
- Waiter has read-only access to delivery riders.

Request/Response highlights:
- GET lists users filtered by role and requester role.
- Me endpoints allow self-profile updates and password changes.
- POST creates staff with hashed password and validated role.
- PUT updates staff details and optionally changes role with permission checks.
- PATCH status enables/disables staff temporarily.
- Loyalty endpoints read and adjust points with transaction logging.

Error responses:
- 400 for missing fields or invalid inputs.
- 403 for unauthorized role changes or management.
- 404 for missing users.

Practical client examples:
- Owner/manager creates waiter, chef, or delivery staff.
- Managers update staff roles and temporary disable accounts.
- Riders and waiters view their profiles and update contact info.

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

### Delivery and Logistics Endpoints
Endpoints:
- GET /api/deliveries/geocode
- GET /api/deliveries/available
- GET /api/deliveries/completed
- GET /api/deliveries/my-active
- GET /api/deliveries/my-skipped
- GET /api/deliveries/stats
- GET /api/deliveries/live-locations
- PATCH /api/deliveries/:id/location
- GET /api/deliveries/:id
- POST /api/deliveries/:id/accept
- POST /api/deliveries/:id/skip
- PATCH /api/deliveries/:id/dispatch
- PATCH /api/deliveries/:id/status
- GET /api/deliveries
- POST /api/deliveries

Authentication:
- All endpoints require a valid token.
- Delivery-specific actions require the delivery role.
- Dispatch and status updates involve waiter/manager/owner roles.

Request/Response highlights:
- Geocode proxies Nominatim for server-side address resolution.
- Available/completed/my-active endpoints filter by role and status.
- Stats summarize deliveries and earnings per driver.
- Live locations show active deliveries for managers.
- Accept claims a pending delivery; skip marks rejection and notifies managers.
- Dispatch advances order status and notifies rider.
- Status updates enforce dispatch gate for pickup and sync order status.
- Location patch updates rider coordinates and last location timestamp.

Error responses:
- 400 for invalid status or missing parameters.
- 403 for unauthorized actions or wrong ownership.
- 404 for missing deliveries.
- 409 for duplicate delivery records.

Practical client examples:
- Riders accept available deliveries, update location, and mark delivered/paid.
- Waiters dispatch accepted deliveries and notify riders.
- Managers monitor live locations and completed deliveries.

```mermaid
flowchart TD
Start(["Start"]) --> Available["GET /api/deliveries/available"]
Available --> Accept{"Rider Accept?"}
Accept --> |Yes| Dispatch["Waiter Dispatches"]
Accept --> |No| Skip["Rider Skips"]
Dispatch --> Pickup["Rider Picks Up"]
Pickup --> Transit["In Transit"]
Transit --> Delivered["Delivered"]
Delivered --> Paid["Paid"]
Skip --> Available
```

**Diagram sources**
- [deliveries.js:69-403](file://biryanibox-backend/routes/deliveries.js#L69-L403)

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)

### Business Operation Endpoints
Endpoints:
- GET /api/dashboard/command-hub
- GET /api/dashboard/overview
- GET /api/dashboard/financials
- GET /api/dashboard/revenue
- GET /api/dashboard/top-items
- GET /api/dashboard/staff-performance
- GET /api/dashboard/inventory-alerts
- GET /api/orders/financials

Authentication:
- All dashboard endpoints require a valid token and owner/manager roles.

Request/Response highlights:
- Command hub aggregates revenue, chart data, pipeline counts, cancelled orders, calendar orders, and top dishes.
- Overview provides quick counts for orders and revenue.
- Financials compute gross profit and margins.
- Revenue endpoint groups by configured periods.
- Top items and staff performance provide operational insights.
- Inventory alerts surface low-stock menu items and ingredients.
- Orders financials include revenue, cost of goods, profit, and breakeven metrics.

Error responses:
- 403 for unauthorized roles.
- 500 for internal errors handled by global error handler.

Practical client examples:
- Owners and managers use command hub for daily oversight.
- Financial reports guide pricing and cost management decisions.
- Inventory alerts trigger restocking workflows.

**Section sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)

## Dependency Analysis
Key dependencies:
- Express routers define endpoints and bind middleware.
- Middleware enforces JWT verification, role checks, and shift check-in.
- UserService provides cryptographic and token utilities.
- Serialize utilities ensure backward-compatible JSON shapes.
- Prisma client connects to the database for all data operations.
- Server-level health endpoint provides operational monitoring without authentication.

```mermaid
graph LR
Routes["Routes"] --> Middleware["Auth Middleware"]
Routes --> UserService["UserService"]
Routes --> Serialize["Serialize Utils"]
Routes --> Prisma["Prisma Client"]
Middleware --> Prisma
UserService --> Prisma
Health["Health Endpoint"] --> Prisma
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Performance Considerations
- Use query filters to limit result sets (e.g., menu filters, order period filters).
- Batch-fetch related data where possible (e.g., order items and delivery records).
- Avoid unnecessary population; select only needed fields.
- Leverage Prisma's efficient queries and indexes.
- Cache frequently accessed static data at the client layer when safe.
- Monitor email provider health; fallback behavior prevents blocking OTP flows.
- Health endpoint performs lightweight database connectivity checks suitable for frequent polling.
- Build information caching avoids environment variable lookups on every health check.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Invalid or expired JWT: Ensure token is sent in Authorization header and refreshed using /api/auth/refresh.
- Role not authorized: Verify user role matches endpoint requirements.
- Check-in required: Staff must be checked in; use shift endpoints to start a shift.
- Email delivery failures: Configure RESEND_API_KEY or SMTP settings; local development logs OTPs when skipped.
- Duplicate keys: Creating multiple deliveries for the same order returns 409; check existing records.
- Stale menu items: Checkout returns 404 with stale_item_ids; prompt the user to refresh their cart.
- Health endpoint returning 503: Database connection issues detected; check database connectivity and configuration.
- Deployment version mismatch: Compare build.commit and build.branch fields to verify correct deployment version.
- High latency in health checks: Monitor latency_ms field for performance degradation indicators.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [deliveries.js:380-403](file://biryanibox-backend/routes/deliveries.js#L380-L403)
- [server.js:90-122](file://biryanibox-backend/server.js#L90-L122)

## Conclusion
The Biryani Box API provides a robust, role-aware interface for authentication, menu management, cart and order processing, user administration, delivery logistics, business analytics, and operational health monitoring. Consistent JSON envelopes, strict validation, and clear error responses enable reliable client integrations. The new health endpoint provides essential operational visibility with deployment revision information, enabling effective monitoring and deployment verification. Follow the documented endpoints, authentication requirements, and error handling patterns to build secure and performant clients.

[No sources needed since this section summarizes without analyzing specific files]