# Driver Management & Assignment

<cite>
**Referenced Files in This Document**
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Login.jsx](file://biryanibox-frontend/src/pages/Login.jsx)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [users.js](file://biryanibox-backend/routes/users.js)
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
This document explains the Driver Management and Assignment system used to onboard drivers, track availability, assign deliveries, and keep all stakeholders informed through notifications. It covers:
- Driver onboarding and authentication
- Availability tracking and role-based permissions
- Delivery acceptance and skip workflows
- Real-time status updates and dashboards for drivers and staff
- Performance metrics and earnings tracking
- Integration with the user management system for driver profiles

The backend is built with Express and Prisma over PostgreSQL. The frontend uses React with a dedicated Rider Hub dashboard and a staff command hub.

## Project Structure
The relevant parts of the repository are organized by feature:
- Backend routes handle delivery lifecycle, authentication, and notifications.
- Middleware enforces JWT protection and role-based authorization.
- Prisma schema defines users, orders, deliveries, and notifications.
- Frontend pages provide the rider dashboard and staff command hub.
- Shared API client functions call backend endpoints.

```mermaid
graph TB
subgraph "Frontend"
RD["Rider Dashboard<br/>DeliveryDashboard.jsx"]
SD["Staff Dashboard<br/>Dashboard.jsx"]
API["API Client<br/>services/api.js"]
end
subgraph "Backend"
AUTH["Auth Middleware<br/>middleware/auth.js"]
DEL["Deliveries Routes<br/>routes/deliveries.js"]
NOTI["Notification Utils<br/>utils/notify.js"]
DB["PostgreSQL via Prisma"]
end
RD --> API
SD --> API
API --> DEL
DEL --> AUTH
DEL --> NOTI
DEL --> DB
NOTI --> DB
```

**Diagram sources**
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [DeliveryDashboard.jsx:1-987](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L987)
- [Dashboard.jsx:7572-7969](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7572-L7969)
- [api.js:330-348](file://biryanibox-frontend/src/services/api.js#L330-L348)

## Core Components
- Deliveries route module implements availability queries, acceptance, skipping, dispatch gating, status transitions, live location updates, stats, and list endpoints.
- Auth middleware provides JWT verification, optional guest access, role checks, and shift check-in enforcement for staff roles including riders.
- Notification utility writes in-memory-safe notifications and supports single or bulk creation.
- Prisma schema models User, Order, Delivery, and Notification with relations and indexes that support filtering, performance, and referential integrity.
- Frontend Rider Dashboard polls for available deliveries, manages active assignments, tracks completed orders, and shows performance metrics.
- Staff Dashboard displays pending, active, and dispatched deliveries, and includes live tracking and rider summaries.

Key responsibilities:
- Deliveries route: state machine for deliveries, race-free acceptance, skip tracking, dispatch gate, status sync with orders, and notification triggers.
- Auth middleware: protect endpoints, authorize roles, enforce check-in for staff.
- Notifications: fire-and-forget side effects for owners, managers, waiters, and riders.
- Frontend: real-time UI for riders and staff, polling, map integration, and action flows.

**Section sources**
- [deliveries.js:69-153](file://biryanibox-backend/routes/deliveries.js#L69-L153)
- [deliveries.js:199-254](file://biryanibox-backend/routes/deliveries.js#L199-L254)
- [deliveries.js:256-359](file://biryanibox-backend/routes/deliveries.js#L256-L359)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [DeliveryDashboard.jsx:596-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L596-L717)
- [Dashboard.jsx:7572-7969](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7572-L7969)

## Architecture Overview
The system follows a layered architecture:
- Presentation layer: React dashboards for riders and staff.
- API layer: Express routes handling business logic and validation.
- Security layer: JWT-based authentication and role-based authorization.
- Data layer: Prisma ORM with PostgreSQL.
- Side effects: Notification writes for stakeholder awareness.

```mermaid
sequenceDiagram
participant Rider as "Rider App"
participant API as "Deliveries API"
participant DB as "PostgreSQL"
participant Notif as "Notifications"
Rider->>API : GET /deliveries/available
API->>DB : Query pending deliveries (exclude skipped)
DB-->>API : Pending deliveries
API-->>Rider : Available list
Rider->>API : POST /deliveries/ : id/accept
API->>DB : Claim delivery (status=pending -> assigned)
DB-->>API : Updated delivery
API->>Notif : Notify owner/manager
Notif->>DB : Create notifications
API-->>Rider : Accepted delivery
API->>DB : Update order status when dispatched
API->>Notif : Notify rider when ready to pickup
```

**Diagram sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

## Detailed Component Analysis

### Driver Onboarding and Authentication
Drivers register or sign in using the same auth flow as other roles. After login, the frontend redirects riders to the Rider Hub based on their role. The backend issues a JWT token; subsequent requests include this token for protected endpoints.

Key behaviors:
- Login returns a token and user payload.
- Role-based redirect sends riders to `/rider`.
- Protected endpoints require a valid token and resolve the user from Postgres.
- Riders must be checked in to perform certain actions; the middleware enforces this.

```mermaid
flowchart TD
Start(["Driver Login"]) --> CheckCredentials["Validate credentials"]
CheckCredentials --> Valid{"Valid?"}
Valid --> |No| Error["Return 401 Unauthorized"]
Valid --> |Yes| IssueToken["Issue JWT token"]
IssueToken --> Redirect["Frontend redirects to Rider Hub"]
Redirect --> NextRequest["Subsequent requests include Bearer token"]
NextRequest --> Protect["Middleware verifies token and resolves user"]
Protect --> Authorize["Role check for delivery actions"]
Authorize --> Action["Proceed with delivery workflow"]
```

**Diagram sources**
- [Login.jsx:25-56](file://biryanibox-frontend/src/pages/Login.jsx#L25-L56)
- [CustomerAuth.jsx:55-73](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L55-L73)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)

**Section sources**
- [Login.jsx:25-56](file://biryanibox-frontend/src/pages/Login.jsx#L25-L56)
- [CustomerAuth.jsx:55-73](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L55-L73)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)

### Availability Tracking and Assignment Algorithms
Availability is determined by:
- Status filter: only pending deliveries are shown to riders.
- Skip exclusion: deliveries previously skipped by the current rider are excluded from the available list.
- Race-free claiming: acceptance uses an atomic updateMany guarded by status=pending, ensuring only one rider can claim a delivery.

Assignment algorithm highlights:
- Acceptance sets status to assigned, records driver_id, and timestamps assignment.
- Dispatch gate requires waiter/manager/owner to mark the order as dispatched before a rider can pick it up.
- Status transitions update both delivery and linked order statuses to keep customer-facing tracking accurate.

```mermaid
flowchart TD
A["GET /deliveries/available"] --> B["Filter status=pending"]
B --> C{"Rider role = delivery?"}
C --> |Yes| D["Exclude rejected_by contains rider id"]
C --> |No| E["Return all pending"]
D --> F["Return available deliveries"]
E --> F
G["POST /deliveries/:id/accept"] --> H["Find pending delivery"]
H --> I{"Still pending?"}
I --> |No| J["Return 'no longer available'"]
I --> |Yes| K["updateMany set status=assigned + driver_id"]
K --> L{"Rows updated > 0?"}
L --> |No| J
L --> |Yes| M["Notify owner/manager"]
M --> N["Return accepted delivery"]
```

**Diagram sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)

**Section sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)

### Delivery Acceptance Flow
Acceptance is a two-phase process:
- Phase 1: Rider claims a pending delivery atomically.
- Phase 2: Staff dispatches the order; rider receives a notification and can then pick up.

```mermaid
sequenceDiagram
participant Rider as "Rider"
participant API as "Deliveries API"
participant DB as "PostgreSQL"
participant Notif as "Notifications"
Rider->>API : POST /deliveries/ : id/accept
API->>DB : Claim delivery (status=pending -> assigned)
DB-->>API : Updated delivery
API->>Notif : Notify owner/manager
Notif->>DB : Create notifications
API-->>Rider : Accepted delivery
Note over API,DB : Dispatch gate enforced later
```

**Diagram sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

**Section sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)

### Skip Functionality
When a rider skips a delivery:
- The rider’s ID is added to the delivery’s `rejected_by` array if not already present.
- Owners and managers receive notifications to reassign another rider.
- The delivery remains pending but is hidden from the current rider’s available list.

```mermaid
flowchart TD
S["POST /deliveries/:id/skip"] --> T["Load delivery"]
T --> U{"Already skipped by rider?"}
U --> |Yes| V["Keep existing row"]
U --> |No| W["Push rider id into rejected_by"]
V --> X["Notify owner/manager"]
W --> X
X --> Y["Return updated delivery"]
```

**Diagram sources**
- [deliveries.js:229-254](file://biryanibox-backend/routes/deliveries.js#L229-L254)

**Section sources**
- [deliveries.js:229-254](file://biryanibox-backend/routes/deliveries.js#L229-L254)

### Role-Based Permissions System
Permissions are enforced at the middleware level:
- `protect`: validates JWT and attaches user context.
- `authorize(...roles)`: ensures the current user has one of the required roles.
- `requireCheckIn`: enforces shift check-in for staff roles including riders; owners and customers are exempt.

Examples:
- Accepting or skipping deliveries requires the `delivery` role.
- Dispatching requires `waiter`, `manager`, or `owner`.
- Live locations endpoint requires `owner`, `manager`, or `waiter`.

```mermaid
classDiagram
class AuthMiddleware {
+protect(req, res, next)
+optionalProtect(req, res, next)
+authorize(roles)(req, res, next)
+requireCheckIn(req, res, next)
}
class DeliveriesRoutes {
+getAvailable()
+accept(id)
+skip(id)
+dispatch(id)
+updateStatus(id, status)
+getMyActive()
+getCompleted()
+getStats()
}
AuthMiddleware <.. DeliveriesRoutes : "used by"
```

**Diagram sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [deliveries.js:199-359](file://biryanibox-backend/routes/deliveries.js#L199-L359)

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [deliveries.js:199-359](file://biryanibox-backend/routes/deliveries.js#L199-L359)

### Notification Mechanisms
Notifications are created via a utility that:
- Filters fields to known columns.
- Supports single or bulk creation.
- Swallows errors so critical operations remain unaffected by notification failures.

Triggers include:
- Rider accepts a delivery → notify owners and managers.
- Rider skips a delivery → notify owners and managers.
- Order dispatched → notify rider to pick up.
- Order delivered → notify owners, managers, and waiters to collect payment.

```mermaid
flowchart TD
A["Event occurs"] --> B["Call notify or notifyMany"]
B --> C["Pick allowed columns"]
C --> D["Create notification(s)"]
D --> E{"Success?"}
E --> |Yes| F["Persisted"]
E --> |No| G["Log error and continue"]
```

**Diagram sources**
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)
- [deliveries.js:221-224](file://biryanibox-backend/routes/deliveries.js#L221-L224)
- [deliveries.js:248-251](file://biryanibox-backend/routes/deliveries.js#L248-L251)
- [deliveries.js:284-290](file://biryanibox-backend/routes/deliveries.js#L284-L290)
- [deliveries.js:348-356](file://biryanibox-backend/routes/deliveries.js#L348-L356)

**Section sources**
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)
- [deliveries.js:221-224](file://biryanibox-backend/routes/deliveries.js#L221-L224)
- [deliveries.js:248-251](file://biryanibox-backend/routes/deliveries.js#L248-L251)
- [deliveries.js:284-290](file://biryanibox-backend/routes/deliveries.js#L284-L290)
- [deliveries.js:348-356](file://biryanibox-backend/routes/deliveries.js#L348-L356)

### Driver Dashboard Interface
The Rider Dashboard provides:
- Tabs for Available, Active, History, Skipped, and Stats.
- Cards showing order details, address, fee, distance, and arrival preferences.
- Actions for Accept, Skip, Mark Picked Up, Mark In Transit, Mark Delivered, and Mark Paid.
- Map integration for destination and directions.
- Auto-refresh and visibility-aware refresh to keep data current.
- Notification bell with unread count and quick actions.

```mermaid
flowchart TD
Load["loadAll()"] --> Avail["GET /deliveries/available"]
Load --> Active["GET /deliveries/my-active"]
Load --> Done["GET /deliveries/completed"]
Load --> Stats["GET /deliveries/stats"]
Load --> Skipped["GET /deliveries/my-skipped"]
Avail --> RenderAvail["Render Available tab"]
Active --> RenderActive["Render Active tab"]
Done --> RenderDone["Render History tab"]
Stats --> RenderStats["Render Stats tab"]
Skipped --> RenderSkipped["Render Skipped tab"]
RenderAvail --> Accept["POST /deliveries/:id/accept"]
RenderAvail --> Skip["POST /deliveries/:id/skip"]
RenderActive --> Pickup["PATCH /deliveries/:id/status picked_up"]
RenderActive --> Transit["PATCH /deliveries/:id/status in_transit"]
RenderActive --> Deliver["PATCH /deliveries/:id/status delivered"]
RenderActive --> Paid["PATCH /deliveries/:id/status paid"]
```

**Diagram sources**
- [DeliveryDashboard.jsx:596-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L596-L717)
- [api.js:330-348](file://biryanibox-frontend/src/services/api.js#L330-L348)

**Section sources**
- [DeliveryDashboard.jsx:596-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L596-L717)
- [DeliveryDashboard.jsx:773-933](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L773-L933)
- [api.js:330-348](file://biryanibox-frontend/src/services/api.js#L330-L348)

### Staff Command Hub and Live Tracking
The staff dashboard shows:
- Pending deliveries waiting for a rider.
- Active deliveries and those awaiting dispatch.
- Live tracking panel with periodic refresh.
- Rider summaries and delivery history per rider.

```mermaid
graph TB
SD["Staff Dashboard"] --> PD["Pending Deliveries"]
SD --> AD["Active Deliveries"]
SD --> LD["Live Locations"]
SD --> RH["Rider Hub Summary"]
LD --> API["GET /deliveries/live-locations"]
PD --> API
AD --> API
```

**Diagram sources**
- [Dashboard.jsx:7572-7969](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7572-L7969)
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)

**Section sources**
- [Dashboard.jsx:7572-7969](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7572-L7969)
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)

### Driver Profile Integration with User Management
Driver profiles are stored in the User model with fields such as vehicle type, rating, and delivery count. These fields are writable through the users route and included in delivery-related responses where needed.

Key points:
- User model includes delivery-specific attributes.
- Users route whitelists writable fields and sanitizes dates and numbers.
- Delivery responses include minimal driver summary for operational clarity.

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
string vehicle_type
float driver_rating
int delivery_count
}
DELIVERY {
string id PK
string order_id UK
string driver_id FK
string status
float delivery_fee
jsonb rejected_by
}
USER ||--o{ DELIVERY : "drives"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [users.js:26-63](file://biryanibox-backend/routes/users.js#L26-L63)

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [users.js:26-63](file://biryanibox-backend/routes/users.js#L26-L63)

### Real-Time Status Updates
Real-time updates rely on:
- Polling intervals in the frontend for availability, active delivery, and notifications.
- Visibility change handlers to refresh when the app becomes visible again.
- Backend endpoints that return current state and timestamps.

```mermaid
sequenceDiagram
participant RD as "Rider Dashboard"
participant API as "Deliveries API"
participant DB as "PostgreSQL"
RD->>API : GET /deliveries/my-active
API->>DB : Query active delivery for rider
DB-->>API : Active delivery
API-->>RD : Active delivery
RD->>API : PATCH /deliveries/ : id/status
API->>DB : Update delivery and order status
DB-->>API : Updated rows
API-->>RD : New status
RD->>API : GET /deliveries/stats
API->>DB : Aggregate stats for rider
DB-->>API : Metrics
API-->>RD : Updated stats
```

**Diagram sources**
- [DeliveryDashboard.jsx:596-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L596-L717)
- [deliveries.js:98-141](file://biryanibox-backend/routes/deliveries.js#L98-L141)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [DeliveryDashboard.jsx:596-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L596-L717)
- [deliveries.js:98-141](file://biryanibox-backend/routes/deliveries.js#L98-L141)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

## Dependency Analysis
- Deliveries route depends on:
  - Prisma client for database operations.
  - Auth middleware for protection and authorization.
  - Notification utility for side effects.
- Frontend depends on:
  - API client for HTTP calls.
  - Context hooks for authentication state.
  - Routing for navigation between dashboards.

```mermaid
graph LR
API["services/api.js"] --> DEL["routes/deliveries.js"]
DEL --> AUTH["middleware/auth.js"]
DEL --> NOTIFY["utils/notify.js"]
DEL --> PRISMA["Prisma Client"]
RD["DeliveryDashboard.jsx"] --> API
SD["Dashboard.jsx"] --> API
```

**Diagram sources**
- [api.js:330-348](file://biryanibox-frontend/src/services/api.js#L330-L348)
- [deliveries.js:1-7](file://biryanibox-backend/routes/deliveries.js#L1-L7)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [DeliveryDashboard.jsx:1-11](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L11)
- [Dashboard.jsx:7572-7969](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7572-L7969)

**Section sources**
- [deliveries.js:1-7](file://biryanibox-backend/routes/deliveries.js#L1-L7)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [api.js:330-348](file://biryanibox-frontend/src/services/api.js#L330-L348)
- [DeliveryDashboard.jsx:1-11](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L11)
- [Dashboard.jsx:7572-7969](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7572-L7969)

## Performance Considerations
- Use indexed fields for frequent filters:
  - Delivery status and driver_id are indexed.
  - Notification user_id and created_at are indexed.
- Avoid unnecessary joins:
  - Select only required fields in order and driver summaries.
- Atomic updates prevent race conditions during acceptance.
- Fire-and-forget notifications reduce request latency.
- Frontend polling intervals balance freshness and load:
  - 5-second polling for active delivery.
  - 4-second polling for dispatch notifications.
  - 15-second polling for notification bell.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Token invalid or missing:
  - Ensure the Bearer token is included in the Authorization header.
  - Verify the token is not expired and the user exists in Postgres.
- Role not authorized:
  - Confirm the user role matches the required roles for the endpoint.
  - For delivery actions, ensure the role is `delivery`.
- Check-in required:
  - Staff roles must check in before performing actions.
  - Owner and customer roles are exempt.
- Delivery no longer available:
  - Another rider may have claimed the delivery; refresh the available list.
- Cannot pick up yet:
  - Waiter/manager/owner must dispatch the order first; watch for the dispatch notification.
- Notification failures:
  - Notifications are fire-and-forget; failures are logged without affecting core operations.

**Section sources**
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [auth.js:58-96](file://biryanibox-backend/middleware/auth.js#L58-L96)
- [deliveries.js:200-227](file://biryanibox-backend/routes/deliveries.js#L200-L227)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

## Conclusion
The Driver Management and Assignment system provides a robust, secure, and user-friendly workflow for drivers and staff. Drivers can authenticate, view available deliveries, accept or skip orders, and track their progress through clear status transitions. Staff can manage dispatch, monitor live locations, and oversee performance. Role-based permissions and notifications ensure appropriate access and timely communication. The system integrates seamlessly with user management for driver profiles and maintains accurate real-time status updates across all stakeholders.

[No sources needed since this section summarizes without analyzing specific files]