# Reservation Auto-Assignment System

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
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
This document explains the reservation auto-assignment system that automatically prepares tables for upcoming reservations. The background job runs every 5 minutes and processes reservations whose scheduled time is within a 30-minute window from the current time. When eligible, it marks the associated table as reserved and notifies the assigned waiter and managers.

The system uses:
- Node.js timers to schedule periodic processing
- Prisma queries against PostgreSQL to identify eligible reservations and check table availability
- Conflict resolution logic to prevent overlapping bookings within a ±30 minute window
- State flags on reservations to avoid reprocessing already handled rows
- Notifications to staff when a table is reserved shortly before a reservation

## Project Structure
The relevant backend code lives under `biryanibox-backend`:
- `server.js` contains the background scheduler and the auto-reserve job
- `routes/reservations.js` defines reservation endpoints, conflict checking helpers, and status updates
- `routes/tables.js` manages restaurant tables, waiter assignments, and table availability
- `prisma/schema.prisma` defines the `Reservation` and `RestaurantTable` models used by the job

```mermaid
graph TB
subgraph "Backend"
S["server.js<br/>Scheduler + Job"]
R["routes/reservations.js<br/>Reservations API + Conflict Logic"]
T["routes/tables.js<br/>Tables API + Availability"]
P["prisma/schema.prisma<br/>Models: Reservation, RestaurantTable"]
end
subgraph "Database"
DB[("PostgreSQL")]
end
S --> R
S --> T
R --> DB
T --> DB
S --> DB
R --> P
T --> P
S --> P
```

**Diagram sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Core Components
- Background scheduler: A function scans pending or confirmed reservations, parses their date/time, and checks if they fall within the next 30 minutes. For eligible reservations with an assigned table, it sets the table status to reserved and sends notifications to the waiter and managers. It then marks the reservation as processed using a boolean flag so the job does not re-fire.
- Reservation conflict resolution: Helpers parse time strings into minutes since midnight and compare times within a ±30 minute tolerance. The confirm endpoint enforces this rule before allowing a table assignment.
- Table management: Tables have statuses such as available, occupied, reserved, and not_available. Waiters can be assigned to tables, and endpoints expose availability and zone information.
- Data model: Reservations include fields for customer details, date/time, guests, notes, status, table assignment, and a boolean guard for auto-processing. Restaurant tables include number, label, capacity, type, status, waiter association, and active flag.

Key responsibilities:
- Identify eligible reservations within the 30-minute window
- Validate table assignment and update table status
- Notify staff via in-app notifications
- Prevent double-processing with a boolean flag
- Enforce conflict rules during manual confirmation

**Section sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Architecture Overview
The auto-assignment flow is driven by a Node.js timer that periodically invokes a job function. The job reads reservations, computes the scheduled datetime, filters those within the 30-minute window, updates the table status, and notifies staff. Manual confirmation routes also use conflict-checking logic to ensure no overlapping bookings exist within the same time window.

```mermaid
sequenceDiagram
participant Scheduler as "Node.js Timer"
participant Job as "checkReservations()"
participant DB as "PostgreSQL"
participant Notify as "notify / notifyMany"
Scheduler->>Job : Every 5 minutes (and once at startup)
Job->>DB : Query reservations (pending/confirmed)
DB-->>Job : Reservation rows
Job->>Job : Parse date + time → scheduled datetime
Job->>Job : Filter where scheduled <= now + 30 min
alt Has table_assigned
Job->>DB : Update table status to reserved
Job->>Notify : Notify waiter
Job->>Notify : Notify managers
Job->>DB : Mark reservation table_reserved = true
else No table_assigned
Job->>DB : Mark reservation table_reserved = true
end
```

**Diagram sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)

## Detailed Component Analysis

### Background Scheduler and Auto-Assignment Job
The scheduler registers two timers:
- An immediate run shortly after startup to catch any missed windows
- A recurring interval every 5 minutes to process upcoming reservations

For each candidate reservation:
- The job parses the stored date and time string into a full datetime
- It compares the scheduled time against the current time and the 30-minute window
- If the reservation has a table assigned, it updates the table status to reserved
- It retrieves the waiter for the table and sends a notification
- It also notifies all active managers and owners
- Finally, it sets the reservation’s `table_reserved` flag to true to prevent reprocessing

Error handling:
- The job wraps its logic in try/catch and logs errors without crashing the server
- Database operations are resilient; missing rows do not throw errors due to bulk update semantics

```mermaid
flowchart TD
Start(["Start checkReservations"]) --> Now["Compute now and windowEnd = now + 30 min"]
Now --> Query["Query reservations (pending/confirmed)"]
Query --> Loop{"For each reservation"}
Loop --> |Parse| Parse["Parse date + time → scheduled datetime"]
Parse --> InWindow{"Within 30-min window?"}
InWindow --> |No| NextRes["Next reservation"]
InWindow --> |Yes| HasTable{"Has table_assigned?"}
HasTable --> |No| MarkProcessed["Mark table_reserved = true"]
HasTable --> |Yes| UpdateTable["Update table status to reserved"]
UpdateTable --> NotifyWaiter["Notify waiter"]
NotifyWaiter --> NotifyManagers["Notify managers/owners"]
NotifyManagers --> MarkProcessed
MarkProcessed --> NextRes
NextRes --> |More| Loop
NextRes --> |Done| End(["End"])
```

**Diagram sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)

**Section sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)

### Reservation Conflict Resolution
Conflict resolution ensures that a table cannot be booked twice within a ±30 minute window on the same date. The helper converts time strings like “7:30 PM” into minutes since midnight and compares differences between reservations.

Manual confirmation route:
- Before setting a reservation to confirmed and assigning a table, it calls the conflict checker
- If conflicts exist, it returns a 409 response with details about the conflicting reservation(s)
- Otherwise, it updates the reservation with status confirmed and optional table assignment

Public and internal endpoints:
- A public search endpoint allows searching by name, phone, or email
- Internal listing endpoints support filtering by status, date, and email depending on user role

```mermaid
flowchart TD
Confirm(["Confirm reservation"]) --> CheckInput{"Has table_assigned?"}
CheckInput --> |No| UpdateStatus["Set status = confirmed"]
CheckInput --> |Yes| LoadPending["Load pending reservation"]
LoadPending --> RunCheck["Run checkTableConflict(table, date, time, excludeId)"]
RunCheck --> Conflicts{"Conflicts found?"}
Conflicts --> |Yes| Return409["Return 409 with conflict details"]
Conflicts --> |No| UpdateStatus
UpdateStatus --> Email["Send confirmation email if email present"]
Email --> Done(["Done"])
```

**Diagram sources**
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

**Section sources**
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

### Table Management and Availability
Tables are modeled with unique labels and numbers, capacity, type, status, and optional waiter assignment. The tables route provides:
- Listing all active tables with waiter relations
- Listing available tables
- Zone-based waiter assignment
- Bulk waiter assignment APIs
- Status updates and deactivation

Availability checks:
- The available endpoint filters by `is_active` and `status = 'available'`
- The auto-assignment job updates the table status to `reserved` when processing eligible reservations

```mermaid
classDiagram
class Reservation {
+string id
+string customer_name
+string? email
+string? phone
+DateTime date
+string time
+int guests
+string? notes
+string status
+string? table_assigned
+boolean table_reserved
+string? quotation_message
+DateTime created_at
+DateTime updated_at
}
class RestaurantTable {
+string id
+int table_number
+string label
+int capacity
+string type
+string status
+string? waiter_id
+boolean is_active
}
Reservation --> RestaurantTable : "references via table_assigned"
```

**Diagram sources**
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:179-256](file://biryanibox-backend/routes/tables.js#L179-L256)
- [tables.js:258-348](file://biryanibox-backend/routes/tables.js#L258-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Dependency Analysis
The auto-assignment job depends on:
- Prisma client configured for PostgreSQL
- Reservation and RestaurantTable models
- Notification utilities for waiter and manager alerts
- Time parsing helpers for converting legacy time strings

The reservations route depends on:
- Prisma client
- Serialization helpers
- Notification utilities
- Authentication and authorization middleware

The tables route depends on:
- Prisma client
- Serialization helpers
- Authentication and authorization middleware

```mermaid
graph LR
Server["server.js"] --> Prisma["Prisma Client"]
Server --> ResRoute["routes/reservations.js"]
Server --> TabRoute["routes/tables.js"]
ResRoute --> Prisma
ResRoute --> Notify["utils/notify"]
TabRoute --> Prisma
Prisma --> Schema["prisma/schema.prisma"]
```

**Diagram sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Performance Considerations
- Index usage: The schema includes indexes on reservation status and date, and on restaurant table status and waiter_id. These help filter eligible reservations and locate tables efficiently.
- Batch updates: The job uses bulk update operations to mark reservations as processed, reducing round-trips.
- Windowed scanning: Only reservations within the 30-minute window are processed per cycle, limiting work per interval.
- Conflict checks: The conflict query loads all same-day reservations for a table and filters in-memory by time difference. For high-volume scenarios, consider adding database-level time range filters to reduce payload size.
- Notification volume: Notifying multiple managers per reservation can scale linearly with the number of active managers. Consider batching or throttling notifications if needed.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and mitigations:
- Job does not run: Ensure the server starts and the scheduler logs appear. The job runs once shortly after startup and then every 5 minutes.
- Reservations not marked as processed: Verify that the reservation has a valid date and time string and that the scheduled datetime falls within the 30-minute window.
- Table not reserved: Confirm that `table_assigned` is set and corresponds to an existing table. The job updates the table status only when a numeric table number is present.
- Duplicate notifications: The job notifies both the waiter and managers for each eligible reservation. If you see repeated alerts, verify that `table_reserved` is being set correctly.
- Conflict errors on confirmation: A 409 response indicates overlapping bookings within ±30 minutes. Review the returned conflict details and adjust the table or time.

Operational tips:
- Log job execution timestamps to track intervals and detect missed runs
- Monitor error logs for `[ReservationJob] Error:` messages
- Use the public search and internal listing endpoints to validate reservation states and table statuses

**Section sources**
- [server.js:250-319](file://biryanibox-backend/server.js#L250-L319)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

## Conclusion
The reservation auto-assignment system provides automated preparation for upcoming reservations through a simple, robust background job. It identifies eligible reservations within a 30-minute window, updates table statuses, and notifies staff while preventing duplicate processing via a boolean flag. Conflict resolution ensures safe table assignments during manual confirmation. With proper indexing and careful notification handling, the system scales reasonably well for typical restaurant volumes. For higher throughput, consider optimizing conflict queries and batching notifications.

[No sources needed since this section summarizes without analyzing specific files]