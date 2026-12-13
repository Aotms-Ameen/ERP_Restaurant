# System Architecture

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth_routes.js](file://biryanibox-backend/routes/auth.js)
- [orders_routes.js](file://biryanibox-backend/routes/orders.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [AOTMS_App.jsx](file://AOTMS/src/App.jsx)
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
This document describes the Biryani Box system architecture across three applications:
- AOTMS: a marketing and QR ordering experience for dine-in guests.
- biryanibox-frontend: customer, staff, and delivery dashboards.
- biryanibox-backend: Express.js REST API backed by PostgreSQL via Prisma ORM.

The backend exposes a unified REST surface consumed by both frontends. Authentication uses JWTs with role-based access control. Background jobs handle reservation auto-reservation and catering reminders. The database schema is fully relational and migrated from MongoDB to PostgreSQL using Prisma.

## Project Structure
The monorepo contains three independent applications communicating over HTTP:
- AOTMS (Vite + React): static/marketing site with local cart state and optional checkout drawer; can link to the main frontend or backend endpoints.
- Frontend (Vite + React + Tailwind): multi-role SPA with React Router and Context API for authentication, orders, cart, and demo data.
- Backend (Express + Prisma): modular routes, middleware, services, utilities, and background jobs.

```mermaid
graph TB
subgraph "Customer & Staff Web App"
FE["Frontend SPA<br/>React Router + Context"]
end
subgraph "Marketing & QR Ordering"
AOT["AOTMS<br/>Vite + React"]
end
subgraph "API Layer"
BE["Backend API<br/>Express + Routes + Middleware"]
end
subgraph "Data & Services"
DB[("PostgreSQL")]
PRISMA["Prisma Client"]
EMAIL["Email Providers<br/>Resend / SMTP"]
end
FE --> |"REST"| BE
AOT --> |"REST (optional)"| BE
BE --> PRISMA
PRISMA --> DB
BE --> EMAIL
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AOTMS_App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AOTMS_App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

## Core Components
- Backend entrypoint initializes CORS, JSON parsing, mounts route modules, starts background jobs, and wires global error handling.
- Middleware provides JWT verification, optional guest mode, role authorization, and shift check-in enforcement.
- Route modules implement domain APIs (auth, menu, orders, deliveries, etc.) with Prisma queries and notifications.
- Frontend app defines public and protected routes, guards, and redirects based on user roles.
- Context providers manage auth state, login flow, token persistence, and session validation.
- Database schema models users, orders, items, inventory, reservations, tables, loyalty, gift cards, kitchen operations, and back-office domains.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [orders_routes.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

## Architecture Overview
High-level request flow:
- Browser requests reach the Express server.
- CORS and body parsers run first.
- Global error handler catches unhandled errors.
- Request matches a mounted route module.
- Route handlers use middleware for auth and role checks.
- Handlers call Prisma to read/write Postgres.
- Notifications and emails are sent via utility functions and email providers.
- Background jobs periodically scan reservations and catering events.

```mermaid
sequenceDiagram
participant Client as "Browser (Frontend/AOTMS)"
participant BE as "Express Server"
participant MW as "Middleware (auth/error)"
participant RT as "Route Module"
participant PR as "Prisma Client"
participant DB as "PostgreSQL"
participant EM as "Email Provider"
Client->>BE : HTTP Request
BE->>MW : CORS + JSON parse
MW-->>BE : Next
BE->>RT : Mounted route handler
RT->>MW : protect / authorize / requireCheckIn
MW-->>RT : req.user or 4xx
RT->>PR : Query/Mutation
PR->>DB : SQL
DB-->>PR : Rows
PR-->>RT : Data
RT->>EM : Optional notification/email
RT-->>Client : JSON Response
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [orders_routes.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)

## Detailed Component Analysis

### Backend API Server
Responsibilities:
- Configure CORS origins and credentials.
- Parse JSON and URL-encoded bodies.
- Mount all route modules under /api/* prefixes.
- Start background jobs for reservations and catering reminders.
- Attach global error handler.

Key behaviors:
- CORS allows configured origins and Vercel preview URLs.
- Background jobs run on startup and at intervals.
- Reservation job marks tables reserved and notifies waiters/managers.
- Catering reminder job sends in-app notifications and emails to owners/managers/chefs.

```mermaid
flowchart TD
Start(["Server Startup"]) --> Init["Init CORS, JSON parser, Prisma"]
Init --> Mount["Mount /api/* routes"]
Mount --> Jobs["Start background jobs"]
Jobs --> Listen["Listen on PORT"]
Listen --> Ready(["Ready"])
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

### Authentication and Authorization Middleware
Patterns:
- JWT extraction from Authorization header.
- Resolve user from Postgres and attach to request.
- Optional protection for guest flows.
- Role-based authorization.
- Shift check-in enforcement for staff roles.

Error handling:
- Unauthorized responses for missing/invalid tokens.
- Forbidden responses for insufficient roles or missing check-in.

```mermaid
flowchart TD
Req(["Incoming Request"]) --> Extract["Extract Bearer Token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Guest["Continue as guest (optionalProtect)"]
HasToken --> |Yes| Verify["Verify JWT + Lookup User"]
Verify --> Valid{"User found?"}
Valid --> |No| Unauth["401 Not authorized"]
Valid --> |Yes| Attach["Attach req.user"]
Attach --> RoleCheck{"Role allowed?"}
RoleCheck --> |No| Forbid["403 Forbidden"]
RoleCheck --> |Yes| CheckIn{"Staff checked in?"}
CheckIn --> |No| CheckinErr["403 Check-in required"]
CheckIn --> |Yes| Next["Next handler"]
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Auth Routes
Endpoints include:
- Send OTP, verify OTP, register, login, logout, me, refresh, forgot/reset password flows.
- Two-step registration with OTP and secure pending accounts.
- Email fallback between Resend and SMTP.

Security:
- Password hashing and safe comparison.
- OTP expiry checks.
- Role resolution prevents privilege escalation during signup.

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant AUTH as "Auth Routes"
participant PR as "Prisma"
participant EM as "Email"
FE->>AUTH : POST /send-otp
AUTH->>PR : Create/Update pending user
AUTH->>EM : Send OTP email
EM-->>AUTH : Sent or skipped
AUTH-->>FE : Success
FE->>AUTH : POST /verify-otp
AUTH->>PR : Validate OTP, set password, issue token
AUTH-->>FE : {token, user}
```

**Diagram sources**
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

**Section sources**
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

### Orders Route
Capabilities:
- List orders with role-scoped filters (customer, waiter, chef).
- Live order tracking per customer.
- Order creation supporting customers, staff POS, and table-QR guests.
- Status transitions with permission rules.
- Notification to chefs, managers, and riders.
- Integration with pricing service for delivery fees.

Guest flow:
- Optional protection allows guest orders without an account.
- Validates table existence and contact details.

```mermaid
flowchart TD
Create(["POST /orders"]) --> Validate["Validate inputs, items, address"]
Validate --> MenuCheck["Resolve menu items, check availability"]
MenuCheck --> Pricing{"Delivery?"}
Pricing --> |Yes| CalcFee["Call pricing service"]
Pricing --> |No| SkipFee["Skip fee"]
CalcFee --> Persist["Create Order + Items"]
SkipFee --> Persist
Persist --> Deduct["Deduct ingredients"]
Deduct --> Notify["Notify chefs, managers, riders"]
Notify --> Done(["201 Created"])
```

**Diagram sources**
- [orders_routes.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)

**Section sources**
- [orders_routes.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)

### Error Handling Middleware
Centralizes error mapping:
- CastError → 404.
- Duplicate key → 400 with field name.
- Validation errors → 400 with messages.
- Default → 500 with generic message.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Frontend Application Shell
Routing:
- Public routes for home, cart, checkout, auth, history, gift cards, catering, reservations, contact, profile.
- Protected routes for rider portal and staff dashboard.
- Login guard redirects authenticated users to appropriate dashboards.

Navigation:
- Uses React Router v7 features.
- Role-based redirects ensure correct landing pages.

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

### Protected Route Guard
Behavior:
- Waits for authReady before rendering.
- Redirects unauthenticated users to /auth.
- Redirects riders to /rider when accessing staff routes.
- Redirects unauthorized roles to home or /auth.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Authentication Context
State management:
- Persists token and user in localStorage.
- Verifies session on mount via /auth/me.
- Normalizes user fields for UI compatibility.
- Emits global events for unauthorized sessions.

Login flow:
- Two-step registration with OTP.
- Direct legacy registration path.
- Logout clears local state and storage.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)

### API Service Layer
Responsibilities:
- Centralized fetch wrapper with base URL and headers.
- Automatic Authorization header injection.
- Global 401 handling that clears stale tokens and dispatches event.
- Typed helpers for each domain (auth, menu, orders, cart, checkout, reservations, tables, shifts, announcements, feedback, contact, notifications, catering, gift cards, addresses, loyalty, leaves, budget, waste, deliveries, dashboard, delivery pricing).
- Normalization helpers for orders and ingredients.

Error propagation:
- Attaches machine-readable code and data to thrown errors.
- Special handling for cart 404 returning empty arrays.

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### AOTMS Application
Features:
- Scrollytelling sections for brand story, ingredients, craft, menu, QR access, contact.
- Local cart persisted in localStorage with add/update/remove/clear.
- Checkout drawer toggles between bag and checkout modes.
- Integrates with backend through shared API patterns (via environment variable BASE URL).

**Section sources**
- [AOTMS_App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

### Database Schema Design (Prisma)
Highlights:
- All IDs are 24-char hex strings to remain compatible with legacy ObjectId values.
- Roles stored as plain strings to preserve legacy values.
- Relational integrity enforced with onDelete rules mirroring previous Mongo behavior.
- Indexes added for frequent query patterns.
- Domains include:
  - Users, MenuItems, Orders, OrderItems, CartItems, Addresses
  - Ingredients, MenuRecipes, Deliveries
  - Notifications, Reviews, Feedback
  - Reservations, RestaurantTables, CateringOrders
  - LoyaltyTiers, LoyaltyTransactions, GiftCards, GiftCardTransactions
  - ChefProfiles, ChefOrderAssignments, ChefShifts, KitchenStations
  - ShiftLogs, Leaves, Announcements, ContactMessages, BudgetEntries, WasteLogs, DeliveryPricing

```mermaid
erDiagram
USER ||--o{ ORDER : "places"
USER ||--o{ CART_ITEM : "owns"
USER ||--o{ ADDRESS : "has"
USER ||--o{ DELIVERY : "drives"
USER ||--o{ NOTIFICATION : "receives"
USER ||--o{ REVIEW : "writes"
USER ||--o{ FEEDBACK : "submits"
MENU_ITEM ||--o{ ORDER_ITEM : "included_in"
MENU_ITEM ||--o{ CART_ITEM : "added_to"
MENU_ITEM ||--o{ RECIPE : "composed_of"
INGREDIENT ||--o{ RECIPE : "used_by"
ORDER ||--o{ ORDER_ITEM : "contains"
ORDER ||--o| DELIVERY : "fulfilled_by"
RESERVATION ||--|| RESTAURANT_TABLE : "assigns"
LOYALTY_TRANSACTION }o--|| USER : "belongs_to"
GIFT_CARD }o--|| USER : "sent_by"
GIFT_CARD }o--|| ORDER : "redeemed_for"
CHEF_PROFILE ||--o{ CHEF_ORDER_ASSIGNMENT : "assigned_to"
KITCHEN_STATION ||--o{ CHEF_ORDER_ASSIGNMENT : "handles"
SHIFT_LOG }o--|| USER : "tracks"
LEAVE }o--|| USER : "requested_by"
ANNOUNCEMENT }o--|| USER : "created_by"
BUDGET_ENTRY }o--|| USER : "logged_by"
WASTE_LOG }o--|| INGREDIENT : "records"
WASTE_LOG }o--|| MENU_ITEM : "records"
```

**Diagram sources**
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

**Section sources**
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

## Dependency Analysis
Coupling and cohesion:
- Routes depend on middleware for auth and error handling.
- Routes depend on Prisma client for data access.
- Background jobs depend on Prisma and notification utilities.
- Frontend depends on api.js for all HTTP calls.
- AuthContext depends on api.js and persists tokens locally.

External integrations:
- Email providers (Resend and SMTP) used by auth and background jobs.
- Delivery pricing service invoked during order creation.

Potential circular dependencies:
- None observed; routes import middleware and utilities, not vice versa.

```mermaid
graph LR
SERVER["server.js"] --> ROUTES["routes/*"]
ROUTES --> MW["middleware/*"]
ROUTES --> PRISMA["config/prisma"]
ROUTES --> UTILS["utils/*"]
ROUTES --> SERVICES["services/*"]
FRONT["frontend App.jsx"] --> API["services/api.js"]
API --> SERVER
AOT["AOTMS App.jsx"] --> API
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AOTMS_App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Performance Considerations
- Use batched queries where possible (e.g., fetching items and deliveries by ID sets).
- Leverage indexes defined in the schema for frequent filters (status, created_at, user_id).
- Avoid N+1 queries by including relations or batching lookups.
- Keep background jobs efficient with targeted where clauses and guard flags to prevent duplicate work.
- Cache static assets and images in frontends; consider CDN for media.
- Limit payload sizes with selective projections in Prisma queries.

## Troubleshooting Guide
Common issues and resolutions:
- 401 Unauthorized:
  - Ensure Authorization header includes valid Bearer token.
  - On 401, frontend clears token and redirects; re-login may be required.
- 403 Forbidden:
  - Insufficient role or missing shift check-in for staff actions.
- 404 Not Found:
  - Resource does not exist; verify IDs and permissions.
- Duplicate Key Errors:
  - Unique constraint violation; normalize input (e.g., lowercase email).
- Email Delivery Failures:
  - Check Resend API key or SMTP configuration; logs indicate provider failures.

Operational tips:
- Monitor background job logs for reservation and catering reminders.
- Validate CORS settings if cross-origin requests fail.
- Use the global error handler output to identify server-side exceptions.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth_routes.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Conclusion
Biryani Box is a well-structured monorepo with clear separation of concerns:
- AOTMS focuses on marketing and QR-driven ordering.
- Frontend provides multi-role dashboards with robust auth and routing.
- Backend delivers a cohesive REST API with strong middleware, modular routes, and reliable background jobs.
- Prisma ensures a consistent, relational data model with careful migration strategy.

Adhering to these patterns will help maintain scalability, clarity, and reliability as the system evolves.