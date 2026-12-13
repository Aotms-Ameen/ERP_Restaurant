# Restaurant Operations

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend\prisma\schema.prisma)
- [reservations.js](file://biryanibox-backend\routes\reservations.js)
- [tables.js](file://biryanibox-backend\routes\tables.js)
- [catering.js](file://biryanibox-backend\routes\catering.js)
- [server.js](file://biryanibox-backend\server.js)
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
This document explains the data model and operational workflows for restaurant reservations, table management, and catering orders. It focuses on:
- Reservation date/time handling, conflict detection, and automated table assignment.
- RestaurantTable capacity, status tracking, and waiter assignment.
- CateringOrder event lifecycle, guest count tracking, menu selection, quotation generation, and automated reminders.
- The table reservation algorithm that enforces capacity constraints and avoids time conflicts.
- Performance and scalability guidance for peak dining hours and large catering events.

## Project Structure
The relevant backend implementation lives under `biryanibox-backend`:
- Data model is defined in Prisma schema.
- REST routes implement business logic for reservations, tables, and catering.
- Background jobs in the server process handle automated tasks such as auto-reserving tables and sending catering reminders.

```mermaid
graph TB
subgraph "Data Model"
PRISMA["Prisma Schema<br/>Reservation, RestaurantTable, CateringOrder"]
end
subgraph "API Layer"
RES_ROUTES["Reservations Routes"]
TABLES_ROUTES["Tables Routes"]
CATERING_ROUTES["Catering Routes"]
end
subgraph "Background Jobs"
AUTO_RESERVE["Auto Reserve Job"]
REMINDER_JOB["Catering Reminder Job"]
end
subgraph "External Services"
EMAIL["Email Service"]
NOTIFICATIONS["In-App Notifications"]
end
PRISMA --> RES_ROUTES
PRISMA --> TABLES_ROUTES
PRISMA --> CATERING_ROUTES
RES_ROUTES --> AUTO_RESERVE
CATERING_ROUTES --> REMINDER_JOB
AUTO_RESERVE --> PRISMA
REMINDER_JOB --> PRISMA
RES_ROUTES --> EMAIL
RES_ROUTES --> NOTIFICATIONS
CATERING_ROUTES --> EMAIL
CATERING_ROUTES --> NOTIFICATIONS
```

**Diagram sources**
- [schema.prisma:571-656](file://biryanibox-backend\prisma\schema.prisma#L571-L656)
- [reservations.js:1-380](file://biryanibox-backend\routes\reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend\routes\tables.js#L1-L348)
- [catering.js:1-435](file://biryanibox-backend\routes\catering.js#L1-L435)
- [server.js:243-319](file://biryanibox-backend\server.js#L243-L319)

**Section sources**
- [schema.prisma:571-656](file://biryanibox-backend\prisma\schema.prisma#L571-L656)
- [reservations.js:1-380](file://biryanibox-backend\routes\reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend\routes\tables.js#L1-L348)
- [catering.js:1-435](file://biryanibox-backend\routes\catering.js#L1-L435)
- [server.js:243-319](file://biryanibox-backend\server.js#L243-L319)

## Core Components
- Reservation: Stores customer details, requested date/time, guest count, status, assigned table, and flags for automated processing.
- RestaurantTable: Tracks table number, label, capacity, type, status, waiter assignment, and active flag.
- CateringOrder: Captures event details, guest count, venue, menu items/selection, pricing fields, status, and reminder guard.

Key relationships:
- Reservation references a table via `table_assigned`.
- RestaurantTable links to a waiter via `waiter_id`.
- CateringOrder is independent but triggers notifications and emails to staff and customers.

**Section sources**
- [schema.prisma:571-656](file://biryanibox-backend\prisma\schema.prisma#L571-L656)

## Architecture Overview
The system combines REST APIs with background jobs:
- Reservations API validates conflicts and confirms bookings.
- Tables API manages capacity, status transitions, and waiter assignments.
- Catering API handles quotations, confirmations, and reminders.
- Background jobs automate table reservation near event time and send 24-hour catering reminders.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant ResAPI as "Reservations API"
participant TableAPI as "Tables API"
participant DB as "PostgreSQL"
participant Email as "Email Service"
participant Notify as "Notifications"
Client->>ResAPI : Create reservation (date, time, guests)
ResAPI->>DB : Insert reservation (status=pending)
ResAPI->>Notify : Notify managers
ResAPI->>Email : Send confirmation receipt
Client->>ResAPI : Confirm reservation (table_assigned?)
ResAPI->>DB : Check conflicts for table + date ±30 min
alt Conflict found
ResAPI-->>Client : 409 Conflict with existing reservations
else No conflict
ResAPI->>DB : Update reservation (status=confirmed, table_assigned)
ResAPI->>Email : Send confirmed email
end
Note over ResAPI,DB : Auto-reserve job runs every 5 minutes
ResAPI->>DB : Scan upcoming reservations within window
ResAPI->>TableAPI : Mark table status = reserved
ResAPI->>Notify : Alert assigned waiter
```

**Diagram sources**
- [reservations.js:152-351](file://biryanibox-backend\routes\reservations.js#L152-L351)
- [server.js:243-319](file://biryanibox-backend\server.js#L243-L319)

## Detailed Component Analysis

### Reservation Entity
Fields and semantics:
- Customer contact: `customer_name`, `email`, `phone`.
- Scheduling: `date` (DateTime), `time` (string like "7:30 PM"), `guests` (Int).
- Status: `pending | confirmed | cancelled | completed`.
- Assignment: `table_assigned` (table number string), `table_reserved` (flag to avoid re-processing by auto-reserve job).
- Quotation: `quotation_message` (optional note shown during confirmation).

Conflict detection:
- Time parsing converts "H:MM AM/PM" to minutes since midnight.
- A ±30-minute overlap check compares the requested time against existing pending or confirmed reservations on the same table and date.
- The `/check-conflict` endpoint returns potential conflicts before confirmation.

Automated table assignment workflow:
- A background job scans reservations whose scheduled datetime falls within a short window (e.g., next 30 minutes).
- For each qualifying reservation, it marks the corresponding table status as `reserved` and notifies the assigned waiter.
- The `table_reserved` flag prevents repeated processing.

Status transitions and notifications:
- Creation sets status to `pending` and notifies managers; sends an acknowledgement email to the customer if email exists.
- Confirmation may include `table_assigned` and optional `quotation_message`; sends a confirmation email.
- Completion and cancellation trigger tailored emails.

```mermaid
flowchart TD
Start(["Create Reservation"]) --> Validate["Validate inputs<br/>date, time, guests"]
Validate --> Persist["Persist reservation<br/>status=pending"]
Persist --> NotifyManagers["Notify managers"]
NotifyManagers --> AckEmail["Send acknowledgement email"]
AckEmail --> ConfirmFlow{"Confirm?"}
ConfirmFlow --> |Yes| ConflictCheck["Check table conflicts<br/>±30 min on same date"]
ConflictCheck --> |Conflict| Reject["Return 409 with conflicts"]
ConflictCheck --> |No| UpdateConfirmed["Update status=confirmed<br/>set table_assigned, quotation_message"]
UpdateConfirmed --> ConfirmedEmail["Send confirmation email"]
ConfirmFlow --> |No| End(["Await manager action"])
ConfirmedEmail --> End
Reject --> End
```

**Diagram sources**
- [reservations.js:152-351](file://biryanibox-backend\routes\reservations.js#L152-L351)

**Section sources**
- [schema.prisma:571-598](file://biryanibox-backend\prisma\schema.prisma#L571-L598)
- [reservations.js:43-81](file://biryanibox-backend\routes\reservations.js#L43-L81)
- [reservations.js:152-351](file://biryanibox-backend\routes\reservations.js#L152-L351)
- [server.js:243-319](file://biryanibox-backend\server.js#L243-L319)

### RestaurantTable Entity
Fields and semantics:
- Identity: `table_number` (unique integer), `label` (unique string).
- Capacity: `capacity` (default 4).
- Type: `regular | vip | outdoor`.
- Status: `available | occupied | reserved | not_available`.
- Waiter: `waiter_id` (nullable), linked to User.
- Active: `is_active` (soft delete).

Capacity and status management:
- Tables are created with default `available` status.
- Status updates are restricted: waiters can only update their own tables; owners/managers have broader control.
- Bulk operations support zone-based waiter assignment and per-table waiter updates.

Waiter assignment:
- Single table waiter assignment via PATCH.
- Bulk zone assignment maps zones to table ranges (e.g., zone 1 → tables 1–3).
- Multi-table assignment endpoint supports assigning/unassigning multiple tables at once.

```mermaid
classDiagram
class RestaurantTable {
+String id
+Int table_number
+String label
+Int capacity
+String type
+String status
+String waiter_id
+Boolean is_active
}
class User {
+String id
+String name
+String role
}
RestaurantTable --> User : "waiter_id"
```

**Diagram sources**
- [schema.prisma:600-621](file://biryanibox-backend\prisma\schema.prisma#L600-L621)

**Section sources**
- [schema.prisma:600-621](file://biryanibox-backend\prisma\schema.prisma#L600-L621)
- [tables.js:110-153](file://biryanibox-backend\routes\tables.js#L110-L153)
- [tables.js:155-197](file://biryanibox-backend\routes\tables.js#L155-L197)
- [tables.js:199-286](file://biryanibox-backend\routes\tables.js#L199-L286)
- [tables.js:288-345](file://biryanibox-backend\routes\tables.js#L288-L345)

### CateringOrder Entity
Fields and semantics:
- Contact: `customer_name`, `email`, `phone`.
- Event: `event_type`, `event_date` (DateTime), `delivery_time`, `venue`.
- Menu: `menu_items` (array of strings), `menu_selection` (optional), `package_id` (optional).
- Pricing: `quote_value`, `budget`, `total_price`.
- Status: `pending | confirmed | cancelled | completed`.
- Reminder guard: `reminder_24h_sent` (boolean).

Event management and guest count:
- Guest count is stored in `guest_count`; legacy `guests` may be present from migration paths.
- Events are ordered by `event_date` and filtered by status for dashboards and reminders.

Menu selection and quotation:
- Menu items are stored as strings; menu selection and package ID provide higher-level grouping.
- Quotation endpoint updates `total_price` and optionally sets status to `confirmed`, then emails the customer.

Automated reminder system:
- An endpoint finds catering orders with `event_date` falling tomorrow, status in `pending` or `confirmed`, and `reminder_24h_sent = false`.
- For each event, it notifies staff (owner, manager, chef) via in-app notifications and emails chefs, managers, and customers.
- After processing, it sets `reminder_24h_sent = true` to prevent duplicate reminders.

```mermaid
sequenceDiagram
participant Admin as "Admin UI"
participant CatAPI as "Catering API"
participant DB as "PostgreSQL"
participant Email as "Email Service"
participant Notify as "Notifications"
Admin->>CatAPI : Send quotation (total_price, message)
CatAPI->>DB : Update total_price, status=confirmed
CatAPI->>Email : Send quotation email to customer
CatAPI-->>Admin : Success
Note over CatAPI,DB : Reminder job scans tomorrow's events
CatAPI->>DB : Find events with event_date=tomorrow,<br/>status in (pending, confirmed), reminder_24h_sent=false
CatAPI->>Notify : Notify owner, manager, chef
CatAPI->>Email : Email chefs, managers, customer
CatAPI->>DB : Set reminder_24h_sent=true
```

**Diagram sources**
- [catering.js:231-282](file://biryanibox-backend\routes\catering.js#L231-L282)
- [catering.js:309-433](file://biryanibox-backend\routes\catering.js#L309-L433)

**Section sources**
- [schema.prisma:623-656](file://biryanibox-backend\prisma\schema.prisma#L623-L656)
- [catering.js:69-115](file://biryanibox-backend\routes\catering.js#L69-L115)
- [catering.js:117-229](file://biryanibox-backend\routes\catering.js#L117-L229)
- [catering.js:231-282](file://biryanibox-backend\routes\catering.js#L231-L282)
- [catering.js:309-433](file://biryanibox-backend\routes\catering.js#L309-L433)

### Table Reservation Algorithm
Algorithm overview:
- Parse request time into minutes since midnight.
- Compute day boundaries for the requested date.
- Query all pending or confirmed reservations for the same table on the same date.
- Filter results where the absolute difference between request time and reservation time is less than 30 minutes.
- Return conflicts if any exist; otherwise allow confirmation.

```mermaid
flowchart TD
A["Request time + date + table"] --> B["Parse time to minutes"]
B --> C["Compute day start/end"]
C --> D["Query reservations:<br/>table_assigned matches,<br/>status in (pending, confirmed),<br/>date within day"]
D --> E["Filter by ±30 min overlap"]
E --> F{"Conflicts?"}
F --> |Yes| G["Return 409 with conflicts"]
F --> |No| H["Allow confirmation"]
```

**Diagram sources**
- [reservations.js:43-81](file://biryanibox-backend\routes\reservations.js#L43-L81)
- [reservations.js:289-310](file://biryanibox-backend\routes\reservations.js#L289-L310)

**Section sources**
- [reservations.js:43-81](file://biryanibox-backend\routes\reservations.js#L43-L81)
- [reservations.js:289-310](file://biryanibox-backend\routes\reservations.js#L289-L310)

## Dependency Analysis
- Reservations route depends on Prisma client, serialization utilities, notification utility, and email service.
- Tables route depends on Prisma client, serialization utilities, and auth middleware.
- Catering route depends on Prisma client, serialization utilities, notification utility, and email service.
- Background jobs depend on Prisma client and email/notification utilities.

```mermaid
graph LR
Res["reservations.js"] --> Prisma["prisma config"]
Res --> Utils["serialize + notify"]
Res --> Email["resend email"]
Tables["tables.js"] --> Prisma
Tables --> Utils
Catering["catering.js"] --> Prisma
Catering --> Utils
Catering --> Email
Server["server.js jobs"] --> Prisma
Server --> Email
```

**Diagram sources**
- [reservations.js:1-12](file://biryanibox-backend\routes\reservations.js#L1-L12)
- [tables.js:1-10](file://biryanibox-backend\routes\tables.js#L1-L10)
- [catering.js:1-12](file://biryanibox-backend\routes\catering.js#L1-L12)
- [server.js:243-319](file://biryanibox-backend\server.js#L243-L319)

**Section sources**
- [reservations.js:1-12](file://biryanibox-backend\routes\reservations.js#L1-L12)
- [tables.js:1-10](file://biryanibox-backend\routes\tables.js#L1-L10)
- [catering.js:1-12](file://biryanibox-backend\routes\catering.js#L1-L12)
- [server.js:243-319](file://biryanibox-backend\server.js#L243-L319)

## Performance Considerations
- Index usage:
  - Reservations: indexes on `status` and `date` accelerate conflict queries and listing filters.
  - Tables: indexes on `waiter_id` and `status` improve waiter-zone queries and availability filtering.
  - Catering: indexes on `status` and `event_date` optimize reminder scanning and dashboard listings.
- Query efficiency:
  - Conflict checks limit scope to the same table and date range, then filter by ±30-minute window in memory.
  - Reminder job uses a bounded date range and guard flag to minimize rows processed.
- Concurrency and high-frequency updates:
  - Use optimistic checks (conflict query) followed by atomic updates to reduce race conditions.
  - Prefer batched waiter assignments and bulk status updates where possible.
- Scalability for peak hours:
  - Cache frequently accessed table lists and available tables in application memory for read-heavy dashboards.
  - Defer non-critical email work to background queues to keep API latency low.
  - Partition large catering event datasets by month/year if needed, and paginate list endpoints.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Not found errors:
  - Many routes return 404 when records do not exist; ensure IDs are valid and rows are not soft-deleted (`is_active`).
- Duplicate labels:
  - Table creation/update rejects duplicate labels; verify uniqueness before creating or editing.
- Conflict resolution:
  - If confirmation fails with 409, choose a different table or adjust time to avoid ±30-minute overlaps.
- Reminder duplication:
  - Ensure `reminder_24h_sent` is set after sending; the reminder endpoint guards against double-sends.
- Waiter permissions:
  - Waiters can only update their assigned tables; verify `waiter_id` assignment before status changes.

**Section sources**
- [reservations.js:182-273](file://biryanibox-backend\routes\reservations.js#L182-L273)
- [tables.js:110-153](file://biryanibox-backend\routes\tables.js#L110-L153)
- [tables.js:155-197](file://biryanibox-backend\routes\tables.js#L155-L197)
- [catering.js:309-433](file://biryanibox-backend\routes\catering.js#L309-L433)

## Conclusion
The reservation, table, and catering modules form a cohesive front-of-house system:
- Reservations enforce time-based conflict checks and integrate with automated table reservation.
- Tables manage capacity, status, and waiter zones with robust assignment tools.
- Catering orders support full event lifecycle including quotations, confirmations, and proactive reminders.
With proper indexing, guarded updates, and background jobs, the system scales to handle busy dining periods and large catering events while maintaining data integrity and user experience.

[No sources needed since this section summarizes without analyzing specific files]