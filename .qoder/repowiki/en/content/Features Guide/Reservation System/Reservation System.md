# Reservation System

<cite>
**Referenced Files in This Document**
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [server.js](file://biryanibox-backend/server.js)
- [Reservations.jsx](file://biryanibox-frontend/src/pages/Reservations.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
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
This document explains the Reservation System for Biryani Box, focusing on table management, reservation booking workflow, conflict detection, automated reminders, and the staff dashboard. It covers how tables are tracked and assigned, how reservations flow from booking to completion, and how automated jobs keep operations running smoothly. The goal is to make the system understandable for both technical and non-technical readers.

## Project Structure
The reservation functionality spans backend routes, database schema, background jobs, and frontend pages:
- Backend routes handle CRUD for reservations and tables, conflict checks, status updates, and email notifications.
- Database models define reservations and restaurant tables with indexes and relations.
- Background jobs auto-reserve tables near reservation time and send reminders.
- Frontend provides customer-facing reservation forms and a staff dashboard for managing bookings and tables.

```mermaid
graph TB
subgraph "Frontend"
FE_Res["Reservations.jsx"]
FE_Dash["Dashboard.jsx"]
FE_API["api.js"]
end
subgraph "Backend"
BE_Res["routes/reservations.js"]
BE_Tbl["routes/tables.js"]
BE_Srv["server.js (jobs)"]
DB["Postgres via Prisma"]
end
FE_Res --> FE_API
FE_Dash --> FE_API
FE_API --> BE_Res
FE_API --> BE_Tbl
BE_Res --> DB
BE_Tbl --> DB
BE_Srv --> DB
```

**Diagram sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)
- [Dashboard.jsx:2456-2505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2456-L2505)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [Dashboard.jsx:2456-2505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2456-L2505)

## Core Components
- Reservations API: Create, list, update, confirm, and delete reservations; public search; conflict checking; status transitions; email notifications.
- Tables API: List available tables, assign waiters, bulk zone assignment, update capacity/type/status, deactivate tables.
- Data Models: Reservation and RestaurantTable with indexes and relations.
- Background Jobs: Auto-reserve tables within 30 minutes of reservation time; notify waiters and managers; mark processed.
- Frontend: Customer reservation form and “My Reservations” view; Staff dashboard panels for reservations and table/waiter management.

**Section sources**
- [reservations.js:23-38](file://biryanibox-backend/routes/reservations.js#L23-L38)
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)
- [reservations.js:122-141](file://biryanibox-backend/routes/reservations.js#L122-L141)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)
- [reservations.js:182-194](file://biryanibox-backend/routes/reservations.js#L182-L194)
- [reservations.js:196-273](file://biryanibox-backend/routes/reservations.js#L196-L273)
- [reservations.js:275-287](file://biryanibox-backend/routes/reservations.js#L275-L287)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [reservations.js:353-377](file://biryanibox-backend/routes/reservations.js#L353-L377)
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)
- [tables.js:76-108](file://biryanibox-backend/routes/tables.js#L76-L108)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:179-197](file://biryanibox-backend/routes/tables.js#L179-L197)
- [tables.js:199-256](file://biryanibox-backend/routes/tables.js#L199-L256)
- [tables.js:258-286](file://biryanibox-backend/routes/tables.js#L258-L286)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [tables.js:332-345](file://biryanibox-backend/routes/tables.js#L332-L345)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [Reservations.jsx:32-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L32-L52)
- [Reservations.jsx:124-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L124-L208)
- [Reservations.jsx:230-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L230-L451)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [Dashboard.jsx:2456-2505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2456-L2505)

## Architecture Overview
The reservation system integrates REST endpoints, Prisma-backed Postgres storage, and scheduled jobs. Customers submit reservations that enter a pending state; staff confirm them, optionally assigning a table. A background job monitors confirmed reservations and marks tables reserved when the reservation approaches within 30 minutes, notifying relevant staff.

```mermaid
sequenceDiagram
participant C as "Customer"
participant FE as "Reservations.jsx"
participant API as "reservations.js"
participant DB as "Postgres"
participant JOB as "server.js (job)"
participant TBL as "tables.js"
C->>FE : Fill form and submit
FE->>API : POST /api/reservations
API->>DB : Create reservation (pending)
API-->>FE : 201 Created + reservation
Note over API,DB : Notify managers via in-app notifications
FE->>API : GET /api/reservations?email=...
API->>DB : Query reservations by email
API-->>FE : List of reservations
FE->>API : PATCH /api/reservations/ : id/confirm {table_assigned}
API->>DB : Check conflicts ±30 min
API->>DB : Update status=confirmed, table_assigned
API-->>FE : Confirmed + email sent
JOB->>DB : Scan confirmed reservations not yet table_reserved
JOB->>TBL : Update table status to reserved if within 30 min
JOB-->>C : Waiter/Manager notified via in-app notifications
```

**Diagram sources**
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)

## Detailed Component Analysis

### Reservations API
- Public search: Search reservations by name, phone, or email without authentication.
- List: Filter by status, date range, and email; customers see only their own records.
- Create: Insert a new reservation with status pending; notify managers; send confirmation receipt email.
- Update/Patch: Generic field updates; special handling for completed/cancelled statuses triggers emails.
- Status patch: Restricted to owner/manager; sets status directly.
- Confirm: Validates table conflicts within ±30 minutes; updates to confirmed; sends confirmation email.
- Table assignment: Assigns a table and sets status to confirmed; restricted to owner/manager.
- Delete: Removes reservation; restricted to owner/manager.

```mermaid
flowchart TD
Start(["Confirm Reservation"]) --> CheckConflict{"Has table_assigned?"}
CheckConflict --> |Yes| ConflictCheck["Query existing reservations<br/>for same table on same date<br/>within ±30 min"]
ConflictCheck --> HasConflict{"Conflicts found?"}
HasConflict --> |Yes| ReturnError["Return 409 with conflict details"]
HasConflict --> |No| UpdateStatus["Update reservation:<br/>status=confirmed,<br/>table_assigned, quotation_message"]
UpdateStatus --> SendEmail["Send confirmation email"]
SendEmail --> Done(["Success"])
CheckConflict --> |No| UpdateStatus
```

**Diagram sources**
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

**Section sources**
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)
- [reservations.js:122-141](file://biryanibox-backend/routes/reservations.js#L122-L141)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)
- [reservations.js:182-194](file://biryanibox-backend/routes/reservations.js#L182-L194)
- [reservations.js:196-273](file://biryanibox-backend/routes/reservations.js#L196-L273)
- [reservations.js:275-287](file://biryanibox-backend/routes/reservations.js#L275-L287)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [reservations.js:353-377](file://biryanibox-backend/routes/reservations.js#L353-L377)

### Tables Management
- Seed: On startup, seed 9 default tables with capacities and types; preserve waiter assignments if already present.
- List: Retrieve all active tables with waiter info; filter available tables.
- My tables: Waiters see only their assigned tables.
- Waiter zone: Returns tables assigned to a waiter and indicates delivery-only zones.
- Create: Validate label uniqueness; auto-assign next table_number; validate waiter if provided.
- Status update: Waiters can only update their own tables; others require appropriate roles.
- Assign waiter: Single table or bulk zone-based assignment; supports traditional array assignments.
- Bulk assign waiter tables: Batch update multiple tables to a waiter or unassign.
- Edit table: Update label, capacity, type, and waiter; enforce uniqueness and validation.
- Deactivate: Soft-delete by marking is_active false.

```mermaid
classDiagram
class Reservation {
+string id
+string customer_name
+string email
+string phone
+DateTime date
+string time
+int guests
+string notes
+string status
+string table_assigned
+bool table_reserved
+string quotation_message
}
class RestaurantTable {
+string id
+int table_number
+string label
+int capacity
+string type
+string status
+string waiter_id
+bool is_active
}
class User {
+string id
+string role
+string name
+string email
}
Reservation --> RestaurantTable : "assigned by table_number"
RestaurantTable --> User : "waiter relation"
```

**Diagram sources**
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)
- [tables.js:76-108](file://biryanibox-backend/routes/tables.js#L76-L108)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:179-197](file://biryanibox-backend/routes/tables.js#L179-L197)
- [tables.js:199-256](file://biryanibox-backend/routes/tables.js#L199-L256)
- [tables.js:258-286](file://biryanibox-backend/routes/tables.js#L258-L286)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [tables.js:332-345](file://biryanibox-backend/routes/tables.js#L332-L345)

### Automated Reminder and Auto-Reserve Job
- Runs every 5 minutes; scans confirmed reservations not yet marked table_reserved.
- Parses reservation date/time; if within next 30 minutes:
  - Updates corresponding table status to reserved.
  - Notifies the assigned waiter and owners/managers via in-app notifications.
  - Marks reservation as processed to avoid re-firing.

```mermaid
flowchart TD
Start(["Job Tick"]) --> Query["Find confirmed reservations<br/>where table_reserved=false"]
Query --> ForEach{"For each reservation"}
ForEach --> Parse["Parse date+time into DateTime"]
Parse --> InWindow{"Within next 30 min?"}
InWindow --> |No| Next["Next reservation"]
InWindow --> |Yes| Reserve["Set table status=reserved"]
Reserve --> NotifyWaiter["Notify waiter"]
NotifyWaiter --> NotifyStaff["Notify owners/managers"]
NotifyStaff --> MarkProcessed["Mark table_reserved=true"]
MarkProcessed --> Next
Next --> End(["End"])
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

### Frontend Reservation Workflow
- Time slots: Generate 30-minute intervals from 11:30 AM to 9:00 PM; searchable picker.
- Form: Pre-fill logged-in user data; validate required fields; submit to create reservation.
- My Reservations: Load only current user’s reservations; auto-refresh every 30 seconds; cancel pending reservations.
- API integration: Use api.js helpers for reservations and tables endpoints.

```mermaid
sequenceDiagram
participant U as "User"
participant FE as "Reservations.jsx"
participant API as "api.js"
participant BE as "reservations.js"
U->>FE : Open Reservations page
FE->>API : GET /api/reservations?email=...
API->>BE : Route handler
BE-->>API : List of reservations
API-->>FE : Data
FE-->>U : Display reservations
U->>FE : Submit new reservation
FE->>API : POST /api/reservations
API->>BE : Create reservation
BE-->>API : 201 Created
API-->>FE : Success
FE-->>U : Confirmation message
```

**Diagram sources**
- [Reservations.jsx:124-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L124-L208)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)

**Section sources**
- [Reservations.jsx:32-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L32-L52)
- [Reservations.jsx:124-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L124-L208)
- [Reservations.jsx:230-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L230-L451)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)

### Staff Dashboard Integration
- Reservations panel: Lists all reservations; filters by status; loads real tables for dropdown; auto-refreshes; supports creating and updating reservations.
- Staff management: Shows staff members, roles, and assigned tables; allows bulk waiter-table assignments.

**Section sources**
- [Dashboard.jsx:2456-2505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2456-L2505)
- [Dashboard.jsx:3782-3954](file://biryanibox-frontend/src/pages/Dashboard.jsx#L3782-L3954)

## Dependency Analysis
- Reservations depend on:
  - Prisma client for Postgres queries.
  - Serialization utilities for consistent ID handling.
  - Notification utility for in-app alerts.
  - Email service (Resend) for sending confirmation/completion/cancellation emails.
  - Auth middleware for protecting endpoints and authorizing roles.
- Tables depend on:
  - Prisma client for Postgres queries.
  - Serialization utilities for folding relations.
  - Auth middleware for protecting endpoints and authorizing roles.
- Background jobs depend on:
  - Prisma client for scanning reservations and updating tables.
  - Notification utilities for alerting staff.

```mermaid
graph LR
Res["reservations.js"] --> Prisma["Prisma Client"]
Res --> Utils["serialize.js"]
Res --> Notify["notify.js"]
Res --> Email["Resend"]
Res --> Auth["auth.js"]
Tbl["tables.js"] --> Prisma
Tbl --> Utils
Tbl --> Auth
Job["server.js (jobs)"] --> Prisma
Job --> Notify
```

**Diagram sources**
- [reservations.js:1-11](file://biryanibox-backend/routes/reservations.js#L1-L11)
- [tables.js:1-10](file://biryanibox-backend/routes/tables.js#L1-L10)
- [server.js:225-230](file://biryanibox-backend/server.js#L225-L230)

**Section sources**
- [reservations.js:1-11](file://biryanibox-backend/routes/reservations.js#L1-L11)
- [tables.js:1-10](file://biryanibox-backend/routes/tables.js#L1-L10)
- [server.js:225-230](file://biryanibox-backend/server.js#L225-L230)

## Performance Considerations
- Indexes: Reservation model has indexes on status and date; RestaurantTable has indexes on waiter_id and status. These optimize common queries like filtering by status/date and waiter lookups.
- Conflict check complexity: Scans reservations for a given table on a specific date and filters by ±30 minutes; ensure date/time parsing is efficient and consider adding composite indexes if query volume grows.
- Background job frequency: Runs every 5 minutes; balances responsiveness with database load. Adjust interval based on operational needs.
- Email throughput: Uses Resend; ensure API key configuration and handle failures gracefully to avoid blocking request flows.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- 404 Not Found: Many endpoints return 404 when resources do not exist; ensure IDs are correct and rows exist in Postgres.
- Conflict errors: Confirming a reservation may return 409 with conflict details; choose a different table or adjust time to avoid overlaps within ±30 minutes.
- CORS issues: Ensure frontend origins are allowed in server configuration; verify environment variables for CLIENT_URL.
- Email delivery: If RESEND_API_KEY is missing, emails will be skipped; configure environment variables to enable notifications.
- Auto-reserve not firing: Verify job is running and reservations have valid date/time; check logs for errors in the background job.

**Section sources**
- [reservations.js:182-194](file://biryanibox-backend/routes/reservations.js#L182-L194)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Conclusion
The Reservation System provides robust table management, conflict-aware booking workflows, and automated reminders to streamline front-of-house operations. With clear API contracts, role-based access control, and integrated notifications, it supports both customer-facing reservations and staff dashboards for effective management. Proper indexing, careful conflict detection, and reliable background jobs ensure performance and reliability at scale.

[No sources needed since this section summarizes without analyzing specific files]