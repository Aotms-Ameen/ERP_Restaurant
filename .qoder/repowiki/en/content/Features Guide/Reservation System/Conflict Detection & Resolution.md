# Conflict Detection & Resolution

<cite>
**Referenced Files in This Document**
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [server.js](file://biryanibox-backend/server.js)
- [Reservations.jsx](file://biryanibox-frontend/src/pages/Reservations.jsx)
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
This document explains the Conflict Detection and Resolution system for reservations. It focuses on the time-based conflict algorithm that prevents overlapping reservations within a 30-minute window, how table assignments are validated against existing bookings, and how conflicts are surfaced to users. It also documents the API endpoints used for pre-booking checks and real-time availability validation, along with implementation details such as time parsing, date range calculations, and database query optimization.

## Project Structure
The reservation conflict logic lives primarily in the backend route file, with supporting schema definitions and a background job that auto-reserves tables near booking time. The frontend generates available time slots and calls the conflict check endpoint before confirming a reservation.

```mermaid
graph TB
subgraph "Frontend"
FE_Res["Reservations.jsx<br/>Generates time slots"]
end
subgraph "Backend"
BE_Route["routes/reservations.js<br/>Conflict helpers + endpoints"]
BE_Server["server.js<br/>Auto-reserve scheduler"]
DB_Schema["prisma/schema.prisma<br/>Reservation + RestaurantTable"]
end
FE_Res --> |"GET /api/reservations/check-conflict"| BE_Route
BE_Route --> |"Query reservations"| DB_Schema
BE_Server --> |"Scan upcoming reservations"| DB_Schema
BE_Server --> |"Update table status"| DB_Schema
```

**Diagram sources**
- [reservations.js:44-103](file://biryanibox-backend/routes/reservations.js#L44-L103)
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [Reservations.jsx:33-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L33-L52)

**Section sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)
- [Reservations.jsx:33-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L33-L52)

## Core Components
- Time parsing helper converts human-readable times (for example “7:30 PM”) into minutes since midnight for precise comparison.
- Conflict detection function queries active reservations for a given table and date, then filters those within ±30 minutes of the requested time.
- Confirmation endpoint enforces the conflict rule before marking a reservation confirmed and assigning a table.
- Auto-reserve scheduler scans upcoming reservations and marks tables reserved when they fall within a short time window.

Key responsibilities:
- Parse and normalize time strings consistently across the system.
- Compute day boundaries for efficient date filtering.
- Use Prisma filters to limit rows by table, status, and date range.
- Apply a strict less-than 30-minute overlap rule after converting both times to minutes.

**Section sources**
- [reservations.js:44-81](file://biryanibox-backend/routes/reservations.js#L44-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)

## Architecture Overview
The conflict detection flow is centered around two entry points:
- A GET endpoint for pre-checking conflicts before confirmation.
- A PATCH endpoint for confirming a reservation that includes an inline conflict check.

```mermaid
sequenceDiagram
participant UI as "Frontend Reservations.jsx"
participant API as "GET /check-conflict"
participant Logic as "checkTableConflict()"
participant DB as "Postgres (Reservation)"
UI->>API : "table_assigned, date, time, exclude_id"
API->>Logic : "Parse time, compute day range"
Logic->>DB : "Find pending/confirmed reservations for table+date"
DB-->>Logic : "Existing reservations"
Logic->>Logic : "Filter within ±30 min"
Logic-->>API : "Conflicts list"
API-->>UI : "{ hasConflict, conflicts }"
```

**Diagram sources**
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)
- [reservations.js:56-81](file://biryanibox-backend/routes/reservations.js#L56-L81)

## Detailed Component Analysis

### Time Parsing and Normalization
- Converts formats like “7:30 PM” into minutes since midnight.
- Handles AM/PM conversion and edge cases where hour equals 12.
- Returns null for invalid or missing input to short-circuit conflict checks safely.

Complexity: O(1) per call; minimal overhead.

**Section sources**
- [reservations.js:44-53](file://biryanibox-backend/routes/reservations.js#L44-L53)

### Conflict Detection Algorithm
- Computes request minutes from the provided time string.
- Builds a day-range filter using start-of-day and end-of-day timestamps.
- Queries all pending or confirmed reservations for the same table on the same date.
- Filters results where the absolute difference between request minutes and reservation minutes is strictly less than 30.

Optimization notes:
- Date range filtering reduces rows before in-memory comparison.
- Status filter limits to active bookings only.
- Case-insensitive table matching ensures robustness across data variations.

Complexity:
- Database query cost depends on indexes on date and status.
- In-memory filter is linear over returned rows.

```mermaid
flowchart TD
Start(["Function Entry"]) --> ParseTime["Parse 'time' to minutes"]
ParseTime --> Valid{"Valid time?"}
Valid --> |No| ReturnEmpty["Return []"]
Valid --> |Yes| BuildRange["Build dayStart/dayEnd"]
BuildRange --> Query["Query reservations:<br/>table + status + date range"]
Query --> Filter["Filter rows where |reqMins - resMins| < 30"]
Filter --> Result["Return conflicts"]
ReturnEmpty --> End(["Function Exit"])
Result --> End
```

**Diagram sources**
- [reservations.js:56-81](file://biryanibox-backend/routes/reservations.js#L56-L81)

**Section sources**
- [reservations.js:56-81](file://biryanibox-backend/routes/reservations.js#L56-L81)

### Pre-Booking Conflict Check Endpoint
- Endpoint: GET /api/reservations/check-conflict
- Inputs: table_assigned, date, time, optional exclude_id
- Behavior:
  - Validates required parameters.
  - Calls conflict detection helper.
  - Returns success flag and a list of conflicting reservations if any exist.

Use case:
- Frontend can show warnings or disable confirm actions when conflicts are detected.

Response shape:
- success: boolean
- hasConflict: boolean
- conflicts: array of { _id, customer_name, time, guests, status }

**Section sources**
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)

### Real-Time Availability Validation During Confirmation
- Endpoint: PATCH /api/reservations/:id/confirm
- Behavior:
  - If table_assigned is provided, performs an inline conflict check against the reservation’s own date/time.
  - On conflict, returns HTTP 409 with message and conflict details.
  - Otherwise updates status to confirmed and persists table assignment.

Conflict resolution outcome:
- Prevents double-booking within the 30-minute window.
- Provides actionable feedback to staff to choose another table or time.

**Section sources**
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

### Auto-Reserve Scheduler
- Scans upcoming reservations within a short time window.
- Parses each reservation’s date and time string into a full datetime.
- Marks the assigned table as reserved and notifies the associated waiter.
- Uses a guard flag to avoid re-processing the same reservation.

Operational impact:
- Keeps table status synchronized with near-future reservations.
- Reduces manual work for front-of-house staff.

**Section sources**
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)

### Data Model and Indexes
- Reservation model stores date, time (string), status, and table_assigned.
- RestaurantTable model tracks capacity, type, and current status.
- Indexes on date and status support efficient scanning for conflict checks and scheduling jobs.

Data integrity:
- String time field preserved for compatibility with legacy systems.
- Guard flags prevent duplicate processing by background jobs.

**Section sources**
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

### Frontend Time Slot Generation
- Generates 30-minute intervals across operating hours.
- Displays formatted labels suitable for selection.
- Works alongside the backend conflict check to guide users toward valid times.

Integration point:
- Frontend uses generated slots and calls the conflict check endpoint before finalizing a reservation.

**Section sources**
- [Reservations.jsx:33-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L33-L52)

## Dependency Analysis
- Route layer depends on:
  - Prisma client for Postgres queries.
  - Serialization utilities for consistent ID handling.
  - Notification utilities for manager alerts.
  - Email service for customer notifications.
- Background job depends on:
  - Prisma client for scanning and updating reservations and tables.
  - Environment variables for email provider configuration.

Coupling:
- Conflict logic is encapsulated in a reusable helper to avoid duplication between pre-check and confirmation flows.
- Schema constraints and indexes reduce query complexity and improve performance.

Potential circular dependencies:
- None observed; helpers are pure functions or thin wrappers around Prisma.

External integrations:
- Email delivery via Resend.
- Notifications to managers upon new reservations.

```mermaid
graph LR
Route["routes/reservations.js"] --> Prisma["Prisma Client"]
Route --> Utils["serialize + notify"]
Route --> Email["Resend Email"]
Server["server.js"] --> Prisma
Server --> Email
Schema["prisma/schema.prisma"] --> Prisma
```

**Diagram sources**
- [reservations.js:1-12](file://biryanibox-backend/routes/reservations.js#L1-L12)
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [reservations.js:1-12](file://biryanibox-backend/routes/reservations.js#L1-L12)
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)

## Performance Considerations
- Use day-range filters to minimize rows scanned.
- Rely on indexes on date and status columns for faster queries.
- Keep conflict filtering in memory after a narrow database scan.
- Avoid unnecessary joins; use flat fields like table_assigned for quick lookups.
- For high traffic, consider adding a composite index on (table_assigned, date, status) if needed.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Invalid time format:
  - Ensure time strings match expected patterns (for example “7:30 PM”).
  - The parser returns null for malformed inputs, which short-circuits conflict checks.
- Missing parameters:
  - The pre-check endpoint returns an empty conflict list when required fields are absent.
- No conflicts reported but still blocked:
  - Verify that the exclude_id is passed when editing an existing reservation to avoid self-conflict.
- Auto-reserve not triggering:
  - Confirm the scheduler is running and the reservation’s table_reserved flag is false.
  - Check environment variables for email provider if notifications are expected.

**Section sources**
- [reservations.js:44-53](file://biryanibox-backend/routes/reservations.js#L44-L53)
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)
- [server.js:243-319](file://biryanibox-backend/server.js#L243-L319)

## Conclusion
The conflict detection and resolution system enforces a strict 30-minute overlap rule for table assignments, ensuring reliable scheduling and preventing double-bookings. The design separates concerns by isolating time parsing, conflict detection, and API endpoints, while leveraging database indexes and day-range filters for performance. The auto-reserve scheduler keeps table statuses aligned with near-future reservations, improving operational efficiency.

[No sources needed since this section summarizes without analyzing specific files]