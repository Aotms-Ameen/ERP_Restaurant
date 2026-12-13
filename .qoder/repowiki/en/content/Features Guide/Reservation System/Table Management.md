# Table Management

<cite>
**Referenced Files in This Document**
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [orders.js](file://biryanibox-backend/routes/orders.js)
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
10. [Appendices](#appendices)

## Introduction
This document explains the Table Management system for Biryani Box. It covers table creation, updates, status changes, and deactivation; table configuration such as seating capacity, type, waiter assignment, and availability; and the end-to-end lifecycle from setup to active use. It also documents API endpoints for managing restaurant floor layout, integrating with reservations for automatic table assignment and conflict resolution, and operational workflows for capacity planning and utilization tracking.

## Project Structure
Table management is implemented primarily in the backend Express routes and Prisma schema, with a frontend dashboard that exposes table operations through UI flows.

```mermaid
graph TB
subgraph "Frontend"
FE_Dash["Dashboard.jsx"]
end
subgraph "Backend"
RT_Tables["routes/tables.js"]
RT_Res["routes/reservations.js"]
RT_Orders["routes/orders.js"]
DB_Schema["prisma/schema.prisma"]
end
FE_Dash --> RT_Tables
FE_Dash --> RT_Res
RT_Tables --> DB_Schema
RT_Res --> DB_Schema
RT_Orders --> DB_Schema
```

**Diagram sources**
- [Dashboard.jsx:1966-2206](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1966-L2206)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)

**Section sources**
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)
- [Dashboard.jsx:1966-2206](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1966-L2206)

## Core Components
- RestaurantTable model defines table identity, label, capacity, type, status, waiter assignment, and activation flag.
- Tables route provides full CRUD, waiter zone assignment, bulk assignment, and status updates.
- Reservations route integrates table assignment with conflict detection and confirmation workflow.
- Orders route contains helpers to update table status during order lifecycle.
- Frontend Dashboard exposes table creation, editing, QR generation, and reservation table selection.

Key data fields:
- table_number: unique numeric identifier used for ordering and display.
- label: human-readable name, must be unique.
- capacity: integer seats per table.
- type: regular, vip, or outdoor.
- status: available, occupied, reserved, not_available.
- waiter_id: optional assignment to a waiter role user.
- is_active: soft delete flag.

**Section sources**
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [tables.js:332-345](file://biryanibox-backend/routes/tables.js#L332-L345)
- [reservations.js:55-81](file://biryanibox-backend/routes/reservations.js#L55-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [orders.js:32-34](file://biryanibox-backend/routes/orders.js#L32-L34)

## Architecture Overview
The table management architecture connects front-end dashboards to backend REST APIs backed by Postgres via Prisma. Waiter zones and bulk assignments simplify floor layout management. Reservation confirmation enforces time-based conflict checks before assigning tables.

```mermaid
sequenceDiagram
participant Admin as "Admin/Manager"
participant FE as "Dashboard.jsx"
participant TablesAPI as "routes/tables.js"
participant ResAPI as "routes/reservations.js"
participant DB as "Postgres (Prisma)"
Admin->>FE : Open Floor Layout
FE->>TablesAPI : GET /api/tables
TablesAPI->>DB : Query active tables + waiter
DB-->>TablesAPI : Tables list
TablesAPI-->>FE : { success, count, data }
Admin->>FE : Create/Edit Table
FE->>TablesAPI : POST/PUT /api/tables
TablesAPI->>DB : Create/Update table
DB-->>TablesAPI : Updated record
TablesAPI-->>FE : { success, data }
Admin->>FE : Confirm Reservation with Table
FE->>ResAPI : PATCH /api/reservations/ : id/confirm
ResAPI->>ResAPI : checkTableConflict()
ResAPI->>DB : Find conflicting reservations
DB-->>ResAPI : Conflicts (if any)
alt No conflicts
ResAPI->>DB : Update reservation confirmed + table_assigned
ResAPI-->>FE : { success, data }
else Conflict
ResAPI-->>FE : 409 with conflicts
end
```

**Diagram sources**
- [tables.js:50-61](file://biryanibox-backend/routes/tables.js#L50-L61)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [reservations.js:55-81](file://biryanibox-backend/routes/reservations.js#L55-L81)

## Detailed Component Analysis

### Tables API Endpoints
- List all active tables with waiter info:
  - GET /api/tables
- List only available tables:
  - GET /api/tables/available
- Waiter’s own tables:
  - GET /api/tables/my-tables
- Waiter zone summary:
  - GET /api/tables/waiter-zone/:waiterId
- Create a new table:
  - POST /api/tables
- Update table status:
  - PATCH /api/tables/:id/status
- Assign waiter to a single table:
  - PATCH /api/tables/:id/assign-waiter
- Bulk assign waiters by zone or explicit assignments:
  - POST /api/tables/assign-waiters-bulk
- Bulk assign/unassign multiple tables to/from a waiter:
  - PATCH /api/tables/assign-waiter-tables
- Edit table details:
  - PUT /api/tables/:id
- Deactivate a table:
  - DELETE /api/tables/:id

Validation and authorization:
- Creation requires owner or manager roles.
- Label uniqueness enforced on create and update.
- Waiter validation ensures assigned user has role “waiter”.
- Status updates allow waiters to modify only their assigned tables.
- Deactivation is restricted to owners.

Operational notes:
- Seeding creates nine default tables across three waiter zones.
- Auto-assigned table_number increments based on existing maximum.
- Soft deletion sets is_active to false rather than removing rows.

```mermaid
flowchart TD
Start(["Create Table"]) --> ValidateLabel["Validate label<br/>and uniqueness"]
ValidateLabel --> NextNumber["Compute next table_number"]
NextNumber --> ValidateWaiter{"waiter_id provided?"}
ValidateWaiter --> |Yes| CheckRole["Check user role == 'waiter'"]
ValidateWaiter --> |No| CreateRecord["Create table record"]
CheckRole --> |Valid| CreateRecord
CheckRole --> |Invalid| ErrorWaiter["Return error: not a waiter"]
CreateRecord --> Populate["Include waiter relation"]
Populate --> Success(["Return created table"])
```

**Diagram sources**
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)

**Section sources**
- [tables.js:50-61](file://biryanibox-backend/routes/tables.js#L50-L61)
- [tables.js:63-74](file://biryanibox-backend/routes/tables.js#L63-L74)
- [tables.js:76-85](file://biryanibox-backend/routes/tables.js#L76-L85)
- [tables.js:87-108](file://biryanibox-backend/routes/tables.js#L87-L108)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:179-197](file://biryanibox-backend/routes/tables.js#L179-L197)
- [tables.js:199-256](file://biryanibox-backend/routes/tables.js#L199-L256)
- [tables.js:258-286](file://biryanibox-backend/routes/tables.js#L258-L286)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [tables.js:332-345](file://biryanibox-backend/routes/tables.js#L332-L345)

### Reservation Integration and Conflict Resolution
Reservation confirmation supports optional table assignment with strict conflict checking within ±30 minutes on the same date. If a conflict exists, the server returns a 409 response with conflicting reservations.

```mermaid
sequenceDiagram
participant Staff as "Staff UI"
participant ResAPI as "reservations.js"
participant DB as "Postgres"
Staff->>ResAPI : PATCH /api/reservations/ : id/confirm {table_assigned, date, time}
ResAPI->>ResAPI : parse timeToMinutes()
ResAPI->>DB : find reservations for table_assigned on date with status in ['pending','confirmed']
DB-->>ResAPI : Existing reservations
ResAPI->>ResAPI : filter within ±30 min
alt No conflicts
ResAPI->>DB : Update reservation status='confirmed', set table_assigned
ResAPI-->>Staff : { success, data }
else Conflict found
ResAPI-->>Staff : 409 with conflicts array
end
```

**Diagram sources**
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

Additional reservation endpoints relevant to table management:
- Check conflicts without confirming:
  - GET /api/reservations/check-conflict
- Confirm reservation with optional table assignment:
  - PATCH /api/reservations/:id/confirm
- Assign table after confirmation:
  - PATCH /api/reservations/:id/table

**Section sources**
- [reservations.js:55-81](file://biryanibox-backend/routes/reservations.js#L55-L81)
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [reservations.js:353-365](file://biryanibox-backend/routes/reservations.js#L353-L365)

### Table Lifecycle and Operational Workflows
Lifecycle stages:
- Setup: seed default tables and assign waiter zones.
- Configuration: create/edit labels, capacities, types, and waiter assignments.
- Availability: mark tables available, occupied, reserved, or not_available.
- Active Use: orders associated with tables can update status via helper functions.
- Maintenance: deactivate tables when no longer needed.

```mermaid
stateDiagram-v2
[*] --> Available : "create / seed"
Available --> Reserved : "reservation confirmed"
Reserved --> Occupied : "order served"
Occupied --> Available : "order completed"
Available --> NotAvailable : "maintenance / cleaning"
NotAvailable --> Available : "ready"
Available --> Deactivated : "soft delete"
Reserved --> Deactivated : "soft delete"
Occupied --> Deactivated : "soft delete"
NotAvailable --> Deactivated : "soft delete"
```

**Diagram sources**
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [tables.js:332-345](file://biryanibox-backend/routes/tables.js#L332-L345)
- [orders.js:32-34](file://biryanibox-backend/routes/orders.js#L32-L34)

### Frontend Table Operations
The dashboard enables:
- Listing and filtering available tables.
- Creating new tables with label, capacity, type, and waiter assignment.
- Updating existing tables’ capacity, type, and waiter.
- Generating QR codes for selected tables.
- Selecting tables when creating or confirming reservations.

```mermaid
flowchart TD
OpenDash["Open Dashboard"] --> LoadTables["Load tables via GET /api/tables"]
LoadTables --> FilterAvail["Filter available tables"]
FilterAvail --> AddForm["Add Table Form"]
AddForm --> ModeExisting{"Mode: existing or new?"}
ModeExisting --> |existing| UpdateTable["PATCH/PUT update table"]
ModeExisting --> |new| CreateTable["POST create table"]
UpdateTable --> GenerateQR["Generate QR for table"]
CreateTable --> GenerateQR
GenerateQR --> Done(["Done"])
```

**Diagram sources**
- [Dashboard.jsx:1966-2206](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1966-L2206)
- [Dashboard.jsx:2469-2685](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2469-L2685)

**Section sources**
- [Dashboard.jsx:1966-2206](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1966-L2206)
- [Dashboard.jsx:2469-2685](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2469-L2685)

## Dependency Analysis
Tables depend on:
- User model for waiter relationships.
- Reservation model for table assignment and conflict checks.
- Order model indirectly via status updates tied to table_number.

```mermaid
classDiagram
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
+string name
+string role
}
class Reservation {
+string id
+string customer_name
+string email
+DateTime date
+string time
+int guests
+string status
+string table_assigned
+bool table_reserved
}
class Order {
+string id
+string table_number
+string status
}
RestaurantTable --> User : "waiter_id -> waiter"
Reservation --> RestaurantTable : "table_assigned"
Order --> RestaurantTable : "table_number"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)
- [schema.prisma:571-598](file://biryanibox-backend/prisma/schema.prisma#L571-L598)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:571-598](file://biryanibox-backend/prisma/schema.prisma#L571-L598)
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

## Performance Considerations
- Queries include indexes on waiter_id and status for efficient filtering.
- Bulk waiter assignment loops over table numbers; consider batching if many tables are updated at once.
- Conflict checks scan reservations for the same day and table; ensure indexes on date and table_assigned exist where applicable.
- Avoid unnecessary includes in high-frequency endpoints; select only required fields.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Duplicate label errors:
  - Ensure label uniqueness before create/update.
- Waiter validation failures:
  - Confirm the assigned user has role “waiter”.
- Not found errors:
  - Verify table id exists and is active.
- Conflict on reservation confirmation:
  - Review ±30 minute window conflicts and adjust time or table.
- Status update permissions:
  - Waiters can only update their assigned tables; managers/owners have broader access.

**Section sources**
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:288-330](file://biryanibox-backend/routes/tables.js#L288-L330)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

## Conclusion
The Table Management system provides robust CRUD operations, waiter zone assignments, and integration with reservations for conflict-free table assignment. The design emphasizes clear validation, role-based authorization, and soft deletion for maintainability. With proper capacity planning and operational workflows, restaurants can efficiently manage floor layouts and track utilization.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Table Configuration Options
- label: unique string identifier for display.
- capacity: integer seats per table.
- type: regular, vip, or outdoor.
- status: available, occupied, reserved, not_available.
- waiter_id: optional waiter assignment.
- is_active: soft delete flag.

**Section sources**
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)

### Capacity Planning and Utilization Guidance
- Use capacity and type to segment tables for different guest sizes and service levels.
- Track status transitions to measure turnover and occupancy.
- Leverage waiter zones to balance workload across staff.
- Monitor reservation conflicts to optimize time slots and table rotation.

[No sources needed since this section provides general guidance]