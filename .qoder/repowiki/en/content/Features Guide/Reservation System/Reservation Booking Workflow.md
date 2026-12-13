# Reservation Booking Workflow

<cite>
**Referenced Files in This Document**
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [server.js](file://biryanibox-backend/server.js)
- [Reservations.jsx](file://biryanibox-frontend/src/pages/Reservations.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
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
This document explains the end-to-end Reservation Booking Workflow for Biryani Box. It covers customer submission, form validation, server-side data processing, status transitions, conflict detection to prevent double bookings within a 30-minute window, automated email notifications, role-based access control, and integration with the table management system. It also documents key API endpoints used by the frontend to create, update, confirm, and cancel reservations.

## Project Structure
The reservation workflow spans:
- Frontend pages and services that collect user input and call backend APIs.
- Backend routes handling CRUD, conflict checks, authorization, and emails.
- Database schema defining Reservation, RestaurantTable, Notification, and User models.
- Background jobs that support reminders and automation.

```mermaid
graph TB
subgraph "Frontend"
FE_Res["Reservations.jsx"]
FE_API["api.js"]
end
subgraph "Backend"
BE_Res["routes/reservations.js"]
BE_Tbl["routes/tables.js"]
BE_Notif["routes/notifications.js"]
BE_Auth["middleware/auth.js"]
BE_Notify["utils/notify.js"]
BE_Server["server.js"]
end
subgraph "Database"
DB_Schema["prisma/schema.prisma"]
end
FE_Res --> FE_API
FE_API --> BE_Res
FE_API --> BE_Tbl
FE_API --> BE_Notif
BE_Res --> DB_Schema
BE_Tbl --> DB_Schema
BE_Notif --> DB_Schema
BE_Res --> BE_Auth
BE_Res --> BE_Notify
BE_Server --> BE_Res
BE_Server --> BE_Tbl
```

**Diagram sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [server.js:47-87](file://biryanibox-backend/server.js#L47-L87)

**Section sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [server.js:47-87](file://biryanibox-backend/server.js#L47-L87)

## Core Components
- Reservation route handlers: creation, listing, updates, confirmation with conflict check, cancellation, completion, and public search.
- Table management route handlers: availability, waiter assignment, bulk zone assignment, and status updates.
- Notification route handlers: per-user inbox, read/unread marking, and deletion.
- Authentication middleware: JWT verification, role-based authorization, and shift check-in enforcement.
- Notification utility: fire-and-forget notification writes to Postgres.
- Prisma schema: Reservation, RestaurantTable, Notification, User models and relations.
- Server bootstrap: route mounting and background job startup.

Key responsibilities:
- Validate inputs and enforce permissions.
- Prevent double bookings using a 30-minute conflict window.
- Send automated emails for request received, confirmed, completed, and cancelled states.
- Notify staff via in-app notifications.
- Integrate with tables for automatic or manual table assignment.

**Section sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [server.js:47-87](file://biryanibox-backend/server.js#L47-L87)

## Architecture Overview
The booking flow integrates UI, API, database, and email/notification systems.

```mermaid
sequenceDiagram
participant Customer as "Customer (Browser)"
participant FE as "Reservations.jsx"
participant API as "reservations.js"
participant DB as "Postgres (Prisma)"
participant Email as "Resend Email"
participant Staff as "Staff Notifications"
Customer->>FE : Fill reservation form
FE->>API : POST /api/reservations
API->>DB : Create reservation (status=pending)
API->>Staff : notifyMany(owner/manager)
API->>Email : Send "Request Received"
API-->>FE : 201 Created
Note over FE : Later, staff confirms
FE->>API : PATCH /api/reservations/ : id/confirm
API->>DB : Check conflicts ±30 min on same table/date
alt Conflict found
API-->>FE : 409 Conflict with details
else No conflict
API->>DB : Update status=confirmed, table_assigned, quotation_message
API->>Email : Send "Reservation Confirmed"
API-->>FE : 200 OK
end
Note over FE : When guest arrives
FE->>API : PATCH /api/reservations/ : id (status=completed)
API->>Email : Send "Thank You — Completed"
API-->>FE : 200 OK
Note over FE : If cancelled
FE->>API : PATCH /api/reservations/ : id (status=cancelled)
API->>Email : Send "Reservation Cancelled"
API-->>FE : 200 OK
```

**Diagram sources**
- [reservations.js:152-380](file://biryanibox-backend/routes/reservations.js#L152-L380)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [Reservations.jsx:189-226](file://biryanibox-frontend/src/pages/Reservations.jsx#L189-L226)

## Detailed Component Analysis

### Reservation Endpoints and Status Transitions
- Create: POST /api/reservations
  - Creates a pending reservation.
  - Notifies owners/managers via in-app notifications.
  - Sends an email acknowledging receipt.
- List: GET /api/reservations
  - Customers see only their own reservations (filtered by email).
  - Staff can filter by status, email, and date range.
- Get single: GET /api/reservations/:id
- Update: PUT /api/reservations/:id
  - General field updates; no side effects.
- Patch general: PATCH /api/reservations/:id
  - Triggers completion email when transitioning to completed.
  - Triggers cancellation email when transitioning to cancelled.
- Confirm: PATCH /api/reservations/:id/confirm
  - Enforces 30-minute conflict check if table_assigned is provided.
  - Sets status to confirmed and sends confirmation email.
- Public search: GET /api/reservations/public/search
  - Search by name, phone, or email without authentication.

Statuses:
- pending → confirmed (via confirm endpoint)
- pending → cancelled (via patch/update)
- confirmed → completed (via patch/update)
- Any → cancelled (via patch/update)

```mermaid
stateDiagram-v2
[*] --> Pending : "POST /api/reservations"
Pending --> Confirmed : "PATCH / : id/confirm<br/>conflict check passes"
Pending --> Cancelled : "PATCH / : id (status=cancelled)"
Confirmed --> Completed : "PATCH / : id (status=completed)"
Confirmed --> Cancelled : "PATCH / : id (status=cancelled)"
Cancelled --> [*]
Completed --> [*]
```

**Diagram sources**
- [reservations.js:152-380](file://biryanibox-backend/routes/reservations.js#L152-L380)

**Section sources**
- [reservations.js:105-380](file://biryanibox-backend/routes/reservations.js#L105-L380)

### Conflict Detection Algorithm (30-Minute Window)
- The algorithm prevents double bookings on the same table within a 30-minute window around the requested time on the same date.
- Steps:
  - Parse the requested time into minutes since midnight.
  - Compute day boundaries for the given date.
  - Query existing reservations for the same table on the same date with status pending or confirmed.
  - Filter those where the absolute difference between times is less than 30 minutes.
  - Return conflicts; block confirmation if any exist.

```mermaid
flowchart TD
Start(["Start"]) --> ParseTime["Parse 'time' to minutes"]
ParseTime --> BuildDay["Build day start/end for 'date'"]
BuildDay --> QueryExisting["Query reservations for table + date + status in {pending, confirmed}"]
QueryExisting --> FilterConflicts["Filter rows where |rMins - reqMins| < 30"]
FilterConflicts --> HasConflict{"Any conflicts?"}
HasConflict --> |Yes| Block["Return 409 with conflict details"]
HasConflict --> |No| Allow["Allow confirmation"]
Block --> End(["End"])
Allow --> End
```

**Diagram sources**
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-310](file://biryanibox-backend/routes/reservations.js#L289-L310)

**Section sources**
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-310](file://biryanibox-backend/routes/reservations.js#L289-L310)

### Automated Email Notification System
- Request Received: Sent immediately after creating a reservation.
- Confirmation: Sent when confirming a reservation.
- Completion: Sent when a reservation’s status becomes completed.
- Cancellation: Sent when a reservation’s status becomes cancelled.
- Implementation:
  - Uses Resend provider with environment configuration.
  - Gracefully logs and continues if email service is unavailable.
  - HTML templates include reservation details and branding.

```mermaid
flowchart TD
A["Reservation Event"] --> B{"Event Type"}
B --> |Create| C["Send 'Request Received'"]
B --> |Confirm| D["Send 'Confirmed'"]
B --> |Complete| E["Send 'Completed'"]
B --> |Cancel| F["Send 'Cancelled'"]
C --> G["Log success/failure"]
D --> G
E --> G
F --> G
```

**Diagram sources**
- [reservations.js:13-19](file://biryanibox-backend/routes/reservations.js#L13-L19)
- [reservations.js:152-380](file://biryanibox-backend/routes/reservations.js#L152-L380)

**Section sources**
- [reservations.js:13-19](file://biryanibox-backend/routes/reservations.js#L13-L19)
- [reservations.js:152-380](file://biryanibox-backend/routes/reservations.js#L152-L380)

### Role-Based Access Control (RBAC)
- Roles supported: customer, owner, manager, waiter, chef, delivery, captain, servant, helper, cleaner, security.
- Authorization:
  - protect: Validates JWT and attaches user context.
  - authorize(...roles): Restricts endpoints to specified roles.
  - requireCheckIn: Enforces shift check-in for staff roles (owner exempt).
- Reservation endpoints:
  - POST /api/reservations: Public (no auth required).
  - GET /api/reservations: Protected; customers see only their own; staff can filter broadly.
  - PATCH /api/reservations/:id/status: owner, manager.
  - PATCH /api/reservations/:id/confirm: owner, manager, waiter.
  - PATCH /api/reservations/:id/table: owner, manager.
  - DELETE /api/reservations/:id: owner, manager.

```mermaid
classDiagram
class AuthMiddleware {
+protect(req,res,next)
+optionalProtect(req,res,next)
+authorize(roles)(req,res,next)
+requireCheckIn(req,res,next)
}
class ReservationRoutes {
+GET "/"
+POST "/"
+PUT "/ : id"
+PATCH "/ : id"
+PATCH "/ : id/status"
+PATCH "/ : id/confirm"
+PATCH "/ : id/table"
+DELETE "/ : id"
+GET "/public/search"
+GET "/check-conflict"
}
class TableRoutes {
+GET "/"
+GET "/available"
+GET "/my-tables"
+GET "/waiter-zone/ : waiterId"
+POST "/"
+PATCH "/ : id/status"
+PATCH "/ : id/assign-waiter"
+POST "/assign-waiters-bulk"
+PATCH "/assign-waiter-tables"
+PUT "/ : id"
+DELETE "/ : id"
}
ReservationRoutes --> AuthMiddleware : "uses protect/authorize"
TableRoutes --> AuthMiddleware : "uses protect/authorize"
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [reservations.js:122-380](file://biryanibox-backend/routes/reservations.js#L122-L380)
- [tables.js:50-348](file://biryanibox-backend/routes/tables.js#L50-L348)

### Integration with Table Management System
- Tables are modeled with capacity, type (regular/vip/outdoor), status (available/occupied/reserved/not_available), and optional waiter assignment.
- Auto-seed creates 9 default tables on startup.
- Waiter zones:
  - Zone 1: Tables 1–3
  - Zone 2: Tables 4–6
  - Zone 3: Tables 7–9
- Bulk assignment supports zone shortcuts or explicit assignments array.
- Availability query returns active tables marked available.
- Reservation confirmation can assign a table and set status to confirmed.

```mermaid
flowchart TD
A["Manager assigns waiter to zone"] --> B["Zone maps to table numbers"]
B --> C["Update waiter_id for each table"]
C --> D["Tables show assigned waiter"]
D --> E["Waiter sees assigned tables"]
E --> F["Reservation confirm sets table_assigned"]
```

**Diagram sources**
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:205-256](file://biryanibox-backend/routes/tables.js#L205-L256)
- [reservations.js:289-310](file://biryanibox-backend/routes/reservations.js#L289-L310)

**Section sources**
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:205-256](file://biryanibox-backend/routes/tables.js#L205-L256)
- [reservations.js:289-310](file://biryanibox-backend/routes/reservations.js#L289-L310)

### Frontend Reservation Flow
- Form collects customer_name, email, phone, guests, date, time, notes.
- Client-side validation ensures required fields before submission.
- Submits to POST /api/reservations and shows success message.
- Lists current user’s reservations with auto-refresh every 30 seconds.
- Supports cancellation for pending reservations.

```mermaid
sequenceDiagram
participant User as "Customer"
participant Page as "Reservations.jsx"
participant Service as "api.js"
participant Route as "reservations.js"
User->>Page : Fill form
Page->>Page : Validate fields
Page->>Service : POST /api/reservations
Service->>Route : Create reservation
Route-->>Service : 201 Created
Service-->>Page : Success
Page->>Service : GET /api/reservations?email=...
Service->>Route : List reservations
Route-->>Service : Data
Service-->>Page : Render list
```

**Diagram sources**
- [Reservations.jsx:189-226](file://biryanibox-frontend/src/pages/Reservations.jsx#L189-L226)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)

**Section sources**
- [Reservations.jsx:189-226](file://biryanibox-frontend/src/pages/Reservations.jsx#L189-L226)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)

## Dependency Analysis
- Frontend depends on api.js for all reservation and table operations.
- Backend routes depend on:
  - Prisma client for Postgres queries.
  - Authentication middleware for JWT and role checks.
  - Notification utility for in-app notifications.
  - Resend for email delivery.
- Schema defines relationships:
  - Reservation references no foreign keys but indexes status and date.
  - RestaurantTable has waiter_id relation to User.
  - Notification belongs to User.

```mermaid
graph LR
FE_API["api.js"] --> RES["reservations.js"]
FE_API --> TBL["tables.js"]
FE_API --> NOTIF["notifications.js"]
RES --> AUTH["auth.js"]
RES --> NOTIFY["notify.js"]
RES --> SCHEMA["schema.prisma"]
TBL --> SCHEMA
NOTIF --> SCHEMA
```

**Diagram sources**
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Performance Considerations
- Conflict detection queries only the relevant date range and filters by table and status, minimizing scan scope.
- Time parsing uses simple string matching; ensure consistent format ("H:MM AM/PM") to avoid overhead.
- Email sending is fire-and-forget; failures are logged without blocking core flows.
- In-app notifications use batched inserts for multiple recipients.
- Frontend auto-refresh interval is 30 seconds; adjust based on expected traffic and latency.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Unauthorized:
  - Ensure valid JWT in Authorization header.
  - Clear stale tokens on 401 responses.
- 403 Forbidden:
  - Verify user role matches endpoint requirements.
  - For staff endpoints, ensure shift check-in is complete.
- 409 Conflict:
  - Indicates overlapping reservation within 30 minutes on the same table.
  - Suggest alternative table or time.
- 404 Not Found:
  - Reservation or table ID does not exist.
- Email not sent:
  - Check RESEND_API_KEY and RESEND_FROM environment variables.
  - Review logs for send errors.

**Section sources**
- [auth.js:24-56](file://biryanibox-backend/middleware/auth.js#L24-L56)
- [reservations.js:183-380](file://biryanibox-backend/routes/reservations.js#L183-L380)
- [tables.js:155-348](file://biryanibox-backend/routes/tables.js#L155-L348)

## Conclusion
The Reservation Booking Workflow integrates robust validation, conflict detection, role-based access control, and automated notifications to deliver a reliable dining reservation experience. The system prevents double bookings through a precise 30-minute window check, ensures appropriate permissions across roles, and keeps customers and staff informed via timely emails and in-app notifications. With clear API contracts and structured data models, the workflow scales effectively while maintaining operational clarity.

[No sources needed since this section summarizes without analyzing specific files]