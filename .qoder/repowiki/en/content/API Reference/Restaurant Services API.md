# Restaurant Services API

<cite>
**Referenced Files in This Document**
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [chefs.js](file://biryanibox-backend/routes/chefs.js)
- [recipes.js](file://biryanibox-backend/routes/recipes.js)
- [menu.js](file://biryanibox-backend/routes/menu.js)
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
This document provides detailed API documentation for restaurant service management endpoints covering reservation booking, table management, conflict resolution, catering event management, menu customization, quotation generation, and kitchen operations including chef assignments, station management, recipe tracking, table availability algorithms, automated reminders, and service coordination workflows. The backend is Express-based with Prisma over PostgreSQL. All endpoints return a consistent JSON envelope containing `success`, optional `data`, `count`, and error messages.

## Project Structure
The relevant backend modules are organized by domain:
- Reservations and tables manage dine-in seating and conflict checks.
- Catering handles event requests, quotations, confirmations, and reminders.
- Kitchen manages stations, chef assignments, shifts, performance, and load metrics.
- Chefs expose profiles, queues, shifts, and performance data.
- Menu and recipes support item cataloging and ingredient-level recipe definitions.
- The Prisma schema defines the relational model used by all routes.

```mermaid
graph TB
subgraph "Front-of-House"
R["Reservations"]
T["Tables"]
C["Catering"]
end
subgraph "Back-of-House"
K["Kitchen"]
CH["Chefs"]
M["Menu"]
REC["Recipes"]
end
DB[("PostgreSQL")]
R --> DB
T --> DB
C --> DB
K --> DB
CH --> DB
M --> DB
REC --> DB
```

**Diagram sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [schema.prisma:571-837](file://biryanibox-backend/prisma/schema.prisma#L571-L837)

**Section sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [schema.prisma:571-837](file://biryanibox-backend/prisma/schema.prisma#L571-L837)

## Core Components
- Reservation endpoints create, list, update, confirm, assign tables, and check conflicts. They integrate email notifications and staff notifications on status changes.
- Table endpoints manage table metadata, waiter assignment, zone bulk assignment, availability queries, and soft deletion.
- Catering endpoints handle order lifecycle, quotation sending, price updates, cancellation/completion emails, and automated reminders for next-day events.
- Kitchen endpoints manage stations, chef-order assignments, shift scheduling, queue retrieval, reassignment, leaderboard, and per-station load calculation.
- Chef endpoints provide profile CRUD, queue view, shift listing, and performance metrics.
- Menu endpoints support filtering, search, availability toggling, stock updates, and full CRUD.
- Recipe endpoints define ingredient-level recipes per menu item with upsert semantics and transactional replace.

**Section sources**
- [reservations.js:21-380](file://biryanibox-backend/routes/reservations.js#L21-L380)
- [tables.js:15-348](file://biryanibox-backend/routes/tables.js#L15-L348)
- [catering.js:19-435](file://biryanibox-backend/routes/catering.js#L19-L435)
- [kitchen.js:21-286](file://biryanibox-backend/routes/kitchen.js#L21-L286)
- [chefs.js:11-206](file://biryanibox-backend/routes/chefs.js#L11-L206)
- [menu.js:7-120](file://biryanibox-backend/routes/menu.js#L7-L120)
- [recipes.js:7-83](file://biryanibox-backend/routes/recipes.js#L7-L83)

## Architecture Overview
The system uses Express routers that interact with Prisma to read/write PostgreSQL. Authentication and authorization are enforced via middleware. Email delivery uses Resend; internal notifications use a notify utility. Data models follow snake_case field names and 24-character hex IDs to remain compatible with legacy MongoDB ObjectId values during migration.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Auth as "Auth Middleware"
participant Router as "Express Router"
participant DB as "Prisma / PostgreSQL"
participant Notify as "Notify Utility"
participant Email as "Resend Email"
Client->>Router : HTTP request
Router->>Auth : protect + authorize
Auth-->>Router : user context or 401/403
Router->>DB : Query / Mutation
DB-->>Router : Result
alt Status change triggers notification
Router->>Notify : notifyMany(...)
Router->>Email : sendEmail(...)
end
Router-->>Client : { success, data, message }
```

**Diagram sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)

## Detailed Component Analysis

### Reservation Booking and Conflict Resolution
Endpoints:
- GET `/api/reservations/public/search` — public search by name, phone, or email.
- GET `/api/reservations` — protected; customers see only their own; staff can filter by status, email, date.
- GET `/api/reservations/:id` — single reservation.
- POST `/api/reservations` — create pending reservation; notifies managers and sends customer acknowledgement.
- PUT `/api/reservations/:id` — partial update using an allowlist of fields.
- PATCH `/api/reservations/:id` — partial update with completion/cancellation email logic.
- PATCH `/api/reservations/:id/status` — owner/manager-only status update.
- PATCH `/api/reservations/:id/confirm` — owner/manager/waiter; performs 30-minute conflict check before confirming and emailing confirmation.
- PATCH `/api/reservations/:id/table` — owner/manager-only table assignment and auto-confirm.
- DELETE `/api/reservations/:id` — owner/manager-only delete.

Conflict algorithm:
- Converts time strings like "7:30 PM" to minutes since midnight.
- Queries existing reservations for the same table on the same date with status pending or confirmed.
- Flags any reservation within ±30 minutes as a conflict.

```mermaid
flowchart TD
Start(["Confirm Reservation"]) --> CheckTable{"table_assigned provided?"}
CheckTable --> |No| UpdateStatus["Set status=confirmed<br/>Keep existing table"]
CheckTable --> |Yes| LoadPending["Load pending reservation"]
LoadPending --> TimeValid{"date+time valid?"}
TimeValid --> |No| UpdateStatus
TimeValid --> |Yes| FindConflicts["Find existing reservations<br/>same table, same date,<br/>status in (pending, confirmed)"]
FindConflicts --> WithinWindow{"Any within ±30 min?"}
WithinWindow --> |Yes| ReturnConflict["Return 409 with conflicts"]
WithinWindow --> |No| UpdateWithTable["Update status=confirmed<br/>set table_assigned"]
UpdateWithTable --> SendEmail["Send confirmation email"]
SendEmail --> End(["Done"])
UpdateStatus --> SendEmail
```

**Diagram sources**
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

**Section sources**
- [reservations.js:21-380](file://biryanibox-backend/routes/reservations.js#L21-L380)

### Table Management and Availability Algorithms
Endpoints:
- GET `/api/tables` — active tables with waiter relation.
- GET `/api/tables/available` — available tables with waiter relation.
- GET `/api/tables/my-tables` — waiter’s assigned tables.
- GET `/api/tables/waiter-zone/:waiterId` — zone info and delivery waiter detection.
- POST `/api/tables` — create table with label uniqueness and auto table_number.
- PATCH `/api/tables/:id/status` — status update; waiters restricted to own tables.
- PATCH `/api/tables/:id/assign-waiter` — owner/manager-only waiter assignment.
- POST `/api/tables/assign-waiters-bulk` — zone shortcut or array-based bulk assignment.
- PATCH `/api/tables/assign-waiter-tables` — multi-table waiter assignment/unassignment.
- PUT `/api/tables/:id` — edit table details with label uniqueness validation.
- DELETE `/api/tables/:id` — soft deactivate.

Availability algorithm:
- Returns tables where `is_active=true` and `status='available'`.
- Waiter zone endpoint returns table numbers and labels; if no tables exist for a waiter, it marks them as delivery/pickup only.

```mermaid
flowchart TD
A["GET /tables/available"] --> B["Query active tables with status=available"]
B --> C["Include waiter relation"]
C --> D["Fold relations into flat payload"]
D --> E["Return { success, count, data }"]
```

**Diagram sources**
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)

**Section sources**
- [tables.js:15-348](file://biryanibox-backend/routes/tables.js#L15-L348)

### Catering Event Management, Quotation, and Automated Reminders
Endpoints:
- GET `/api/catering` — owner/manager-only list with optional status filter.
- GET `/api/catering/:id` — single order.
- POST `/api/catering` — create pending order; notify managers and send acknowledgement email.
- PUT `/api/catering/:id` — update with allowlisted fields.
- PATCH `/api/catering/:id/status` — enforce quotation before confirm; send cancellation/completion emails.
- PATCH `/api/catering/:id/send-quotation` — set total_price and optionally status; send quotation email.
- PATCH `/api/catering/:id/price` — update price only.
- DELETE `/api/catering/:id` — owner-only delete.
- GET `/api/catering/send-reminders` — owner/manager-only; finds tomorrow’s events, notifies staff and chefs, emails owners/managers/customers, and sets reminder flag.

Quotation workflow:
- Confirm requires a non-null total_price.
- Quotation endpoint updates price and sends a formatted email with event details and optional message.

Reminder workflow:
- Finds orders with event_date in the next day, status pending or confirmed, and reminder_24h_sent=false.
- Notifies owner, manager, and chef roles; emails chefs, owners, managers, and customers; then sets reminder_24h_sent=true.

```mermaid
sequenceDiagram
participant Admin as "Owner/Manager"
participant API as "Catering API"
participant DB as "PostgreSQL"
participant Notify as "Notify Utility"
participant Email as "Resend Email"
Admin->>API : PATCH / : id/send-quotation {total_price, quotation_message}
API->>DB : Update total_price, status
DB-->>API : Updated order
API->>Email : Send quotation email
API-->>Admin : { success, data, message }
Admin->>API : GET /send-reminders
API->>DB : Find tomorrow's pending/confirmed events
DB-->>API : Events
loop For each event
API->>Notify : notifyMany(staff)
API->>Email : Email chefs
API->>Email : Email owners/managers
API->>Email : Email customer
API->>DB : Set reminder_24h_sent=true
end
API-->>Admin : { success, message }
```

**Diagram sources**
- [catering.js:117-282](file://biryanibox-backend/routes/catering.js#L117-L282)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

**Section sources**
- [catering.js:19-435](file://biryanibox-backend/routes/catering.js#L19-L435)

### Kitchen Operations: Stations, Assignments, Shifts, and Performance
Endpoints:
- GET `/api/kitchen/stations` — list stations.
- GET `/api/kitchen/stations/:id` — station with assigned chef profile.
- POST `/api/kitchen/stations` — create station.
- PUT `/api/kitchen/stations/:id` — update station.
- PATCH `/api/kitchen/stations/:id/assign` — assign chef profile to station.
- DELETE `/api/kitchen/stations/:id` — soft deactivate.
- GET `/api/kitchen/queue` — queued/cooking assignments with order, chef, station cards.
- POST `/api/kitchen/assignments` — create assignment.
- PATCH `/api/kitchen/assignments/:id/status` — transition statuses; cooking sets started_at; done computes avg prep time and increments completed count.
- PATCH `/api/kitchen/assignments/:id/reassign` — reassign chef/station and reset timing.
- GET `/api/kitchen/shifts` — list shifts with optional date filter.
- POST `/api/kitchen/shifts` — create shift.
- PUT `/api/kitchen/shifts/:id` — update shift.
- DELETE `/api/kitchen/shifts/:id` — remove shift.
- GET `/api/kitchen/leaderboard` — top 10 chefs by completed orders and avg prep time.
- GET `/api/kitchen/load` — per-station active order count and load percentage.

Assignment lifecycle:
- Queued → Cooking → Done transitions record timestamps and update chef performance metrics atomically.

```mermaid
stateDiagram-v2
[*] --> Queued : "POST /assignments"
Queued --> Cooking : "PATCH /assignments/ : id/status {status=cooking}"
Cooking --> Done : "PATCH /assignments/ : id/status {status=done}"
Done --> [*]
Queued --> Queued : "PATCH /assignments/ : id/reassign"
```

**Diagram sources**
- [kitchen.js:129-196](file://biryanibox-backend/routes/kitchen.js#L129-L196)

**Section sources**
- [kitchen.js:21-286](file://biryanibox-backend/routes/kitchen.js#L21-L286)

### Chef Profiles, Queue, Shifts, and Performance
Endpoints:
- GET `/api/chefs` — list profiles with optional status filter.
- GET `/api/chefs/:id` — profile with user card and station.
- POST `/api/chefs` — create chef account and profile; hash password and mark verified.
- PUT `/api/chefs/:id` — update user and profile fields.
- PATCH `/api/chefs/:id/status` — update profile status.
- DELETE `/api/chefs/:id` — soft deactivate user and remove profile.
- GET `/api/chefs/:id/queue` — chef’s queued/cooking assignments.
- GET `/api/chefs/:id/shifts` — chef’s shifts.
- GET `/api/chefs/:id/performance` — completed today, average prep time, rating.

**Section sources**
- [chefs.js:11-206](file://biryanibox-backend/routes/chefs.js#L11-L206)

### Menu Customization and Recipe Tracking
Endpoints:
- GET `/api/menu` — filter by category, veg/halal flags, spice level, availability, and substring search across name/description.
- GET `/api/menu/:id` — single menu item.
- POST `/api/menu` — create menu item.
- PUT `/api/menu/:id` — update menu item.
- PATCH `/api/menu/:id/availability` — toggle availability.
- PATCH `/api/menu/:id/stock` — update stock.
- DELETE `/api/menu/:id` — delete menu item.
- GET `/api/recipes` — list all recipes with menu item and ingredient cards.
- GET `/api/recipes/:menuItemId` — recipes for a menu item.
- POST `/api/recipes/:menuItemId` — upsert ingredients for a menu item.
- PUT `/api/recipes/:menuItemId` — transactional replace of recipe rows.
- DELETE `/api/recipes/:menuItemId` — delete all recipes for a menu item.

Recipe behavior:
- Build rows from input ingredients and insert with skipDuplicates.
- Replace uses a transaction to delete old rows and insert new ones atomically.

**Section sources**
- [menu.js:7-120](file://biryanibox-backend/routes/menu.js#L7-L120)
- [recipes.js:7-83](file://biryanibox-backend/routes/recipes.js#L7-L83)

## Dependency Analysis
- Routes depend on Prisma client configured in the backend config.
- Authorization and protection are applied via middleware.
- Email integration uses Resend; internal notifications use a notify utility.
- Data models are defined in the Prisma schema; relationships include users, orders, menu items, ingredients, stations, chef profiles, assignments, and shifts.

```mermaid
graph LR
Auth["auth middleware"] --> Reservations["reservations.js"]
Auth --> Tables["tables.js"]
Auth --> Catering["catering.js"]
Auth --> Kitchen["kitchen.js"]
Auth --> Chefs["chefs.js"]
Auth --> Menu["menu.js"]
Auth --> Recipes["recipes.js"]
Reservations --> Schema["schema.prisma"]
Tables --> Schema
Catering --> Schema
Kitchen --> Schema
Chefs --> Schema
Menu --> Schema
Recipes --> Schema
```

**Diagram sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [schema.prisma:571-837](file://biryanibox-backend/prisma/schema.prisma#L571-L837)

**Section sources**
- [schema.prisma:571-837](file://biryanibox-backend/prisma/schema.prisma#L571-L837)

## Performance Considerations
- Use allowlists to minimize invalid writes and reduce Prisma validation overhead.
- Prefer targeted projections and includes to avoid loading unnecessary relations.
- Batch operations where possible (bulk waiter assignment, upsert recipes).
- Leverage indexes declared in the schema for frequent filters (status, dates, user_id).
- Avoid repeated email sends; rely on guard flags such as `reminder_24h_sent` and `table_reserved`.
- Compute averages incrementally for chef performance to keep updates O(1).

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- P2025 not found errors: Convert to 404 responses consistently; many routes already map this code to friendly messages.
- Foreign key violations (P2003): Returned as 400 with descriptive messages for missing orders, chefs, or stations.
- Duplicate labels or emails: Validate uniqueness before writes; return 400 or 409 accordingly.
- Missing required fields: Allowlist pickers ensure only valid columns are written; validate presence where necessary.
- Email failures: Log errors without failing the request; fallback to console logs when API keys are absent.

**Section sources**
- [reservations.js:40-42](file://biryanibox-backend/routes/reservations.js#L40-L42)
- [tables.js:12-14](file://biryanibox-backend/routes/tables.js#L12-L14)
- [catering.js:44-46](file://biryanibox-backend/routes/catering.js#L44-L46)
- [kitchen.js:15-20](file://biryanibox-backend/routes/kitchen.js#L15-L20)
- [chefs.js:20-22](file://biryanibox-backend/routes/chefs.js#L20-L22)

## Conclusion
The Restaurant Services API provides comprehensive endpoints for reservation booking, table management, catering operations, menu customization, and kitchen orchestration. It enforces robust conflict checks, automated reminders, and performance tracking while maintaining compatibility with legacy data formats. Proper use of allowlists, projections, and guards ensures reliable, efficient operations across front-of-house and back-of-house workflows.

[No sources needed since this section summarizes without analyzing specific files]