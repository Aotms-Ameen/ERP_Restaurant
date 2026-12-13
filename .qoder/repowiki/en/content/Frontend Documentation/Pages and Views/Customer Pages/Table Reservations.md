# Table Reservations

<cite>
**Referenced Files in This Document**
- [Reservations.jsx](file://biryanibox-frontend/src/pages/Reservations.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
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
This document explains the Table Reservations feature end to end: how customers book a table, how availability and conflicts are checked, how reservations are confirmed or cancelled, and how the frontend integrates with backend reservation and table management APIs. It also covers validation rules, calendar and time selection behavior, responsive design, and real-time updates for managing dining reservations.

## Project Structure
The reservation feature spans two main layers:
- Frontend React page that renders the booking form, lists the logged-in customer’s reservations, and handles user interactions.
- Backend Express routes that persist reservations, enforce conflict checks, send email notifications, and integrate with the table management system.

```mermaid
graph TB
subgraph "Frontend"
FE_Reservations["Reservations.jsx"]
FE_API["services/api.js"]
end
subgraph "Backend"
BE_Reservations["routes/reservations.js"]
BE_Tables["routes/tables.js"]
DB[("Postgres<br/>Prisma schema")]
end
FE_Reservations --> FE_API
FE_API --> BE_Reservations
FE_API --> BE_Tables
BE_Reservations --> DB
BE_Tables --> DB
```

**Diagram sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)
- [api.js:168-197](file://biryanibox-frontend/src/services/api.js#L168-L197)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Core Components
- Reservation Booking Form
  - Fields: full name, email, mobile number, guests (party size), date, time, special requests.
  - Date picker restricts past dates; time is selected from a scrollable list of operating hours.
  - Validation ensures required fields before submission.
- My Reservations List
  - Shows only the logged-in customer’s reservations.
  - Auto-refreshes silently every 30 seconds when viewing “My Reservations”.
  - Supports cancellation of pending reservations via confirmation dialog.
- Backend Reservation API
  - Create, update, patch, confirm, status change, delete, public search, and conflict check endpoints.
  - Enforces role-based access control and sends email notifications on key events.
- Table Management Integration
  - Tables have capacity, type, status, and waiter assignment.
  - Conflict checking prevents overlapping bookings within ±30 minutes for the same table.

**Section sources**
- [Reservations.jsx:124-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L124-L451)
- [reservations.js:152-379](file://biryanibox-backend/routes/reservations.js#L152-L379)
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

## Architecture Overview
The reservation flow connects the React UI to Express routes and Postgres through Prisma. The frontend uses a centralized API client to call reservation and table endpoints. The backend validates inputs, enforces business rules (conflict checks, authorization), persists data, and triggers notifications.

```mermaid
sequenceDiagram
participant Customer as "Customer Browser"
participant FE as "Reservations.jsx"
participant API as "services/api.js"
participant BE as "reservations.js"
participant TBE as "tables.js"
participant DB as "Postgres"
Customer->>FE : Fill booking form
FE->>API : POST /reservations
API->>BE : Create reservation
BE->>DB : Insert reservation (status=pending)
DB-->>BE : Created record
BE-->>API : 201 + reservation
API-->>FE : Success
FE->>FE : Show success message, switch to My Reservations
Note over FE,BE : Later, staff confirms reservation
FE->>API : PATCH /reservations/ : id/confirm {table_assigned}
API->>BE : Confirm endpoint
BE->>BE : CheckTableConflict(table_assigned, date, time)
BE->>DB : Query existing reservations for table+date
DB-->>BE : Conflicts?
alt No conflict
BE->>DB : Update status=confirmed, set table_assigned
BE-->>API : Confirmation response
API-->>FE : Updated reservation
else Conflict
BE-->>API : 409 with conflicts
API-->>FE : Error shown to staff
end
```

**Diagram sources**
- [Reservations.jsx:189-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L189-L208)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)

## Detailed Component Analysis

### Reservation Booking Form
- Inputs and validation
  - Required fields: name, email, phone, date, time.
  - Guests dropdown supports party sizes from 1 to 8.
  - Special requests textarea captures dietary preferences, occasions, seating preference notes.
- Date selection
  - Calendar input restricts minimum date to today.
- Time selection
  - Custom scrollable time picker generates slots from 11:30 AM to 9:00 PM in 30-minute increments.
  - Includes search filtering for quick selection.
- Submission
  - Client-side validation shows inline flash messages.
  - On success, resets form, switches view to “My Reservations”, and refreshes the list.

```mermaid
flowchart TD
Start(["Open Reservation Page"]) --> Form["Render Booking Form"]
Form --> Validate{"All required fields filled?"}
Validate --> |No| ShowError["Show validation error"]
Validate --> |Yes| Submit["Submit reservation"]
Submit --> ServerCreate["POST /reservations"]
ServerCreate --> ServerResponse{"Server success?"}
ServerResponse --> |Yes| Success["Show success message"]
Success --> SwitchView["Switch to My Reservations"]
SwitchView --> Refresh["Refresh reservations list"]
ServerResponse --> |No| Error["Show error message"]
```

**Diagram sources**
- [Reservations.jsx:189-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L189-L208)
- [Reservations.jsx:308-338](file://biryanibox-frontend/src/pages/Reservations.jsx#L308-L338)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)

**Section sources**
- [Reservations.jsx:124-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L124-L208)
- [Reservations.jsx:308-338](file://biryanibox-frontend/src/pages/Reservations.jsx#L308-L338)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)
- [reservations.js:152-180](file://biryanibox-backend/routes/reservations.js#L152-L180)

### Table Availability Checking and Real-Time Slot Management
- Operating hours and slot generation
  - Slots are generated server-side and exposed via the frontend component; they cover 11:30 AM to 9:00 PM in 30-minute steps.
- Conflict detection
  - Backend helper converts time strings to minutes since midnight and queries existing reservations for the same table on the same date.
  - A conflict exists if another reservation is within ±30 minutes.
- Real-time updates
  - Frontend auto-refreshes “My Reservations” silently every 30 seconds.
  - Staff can manually refresh the list.

```mermaid
flowchart TD
SelectTime["Select time slot"] --> CheckConflict["GET /reservations/check-conflict"]
CheckConflict --> QueryDB["Query reservations for table+date"]
QueryDB --> CompareTimes{"Within ±30 min?"}
CompareTimes --> |Yes| Conflict["Return hasConflict=true"]
CompareTimes --> |No| Clear["Return hasConflict=false"]
Clear --> AllowBooking["Allow confirmation"]
Conflict --> BlockBooking["Block confirmation and show conflicts"]
```

**Diagram sources**
- [Reservations.jsx:32-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L32-L52)
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [reservations.js:83-103](file://biryanibox-backend/routes/reservations.js#L83-L103)

**Section sources**
- [Reservations.jsx:32-52](file://biryanibox-frontend/src/pages/Reservations.jsx#L32-L52)
- [Reservations.jsx:183-187](file://biryanibox-frontend/src/pages/Reservations.jsx#L183-L187)
- [reservations.js:43-103](file://biryanibox-backend/routes/reservations.js#L43-L103)

### Reservation Confirmation Process
- Status transition
  - Staff calls PATCH /reservations/:id/confirm with optional table_assigned and quotation_message.
  - Backend performs conflict check before updating status to confirmed.
- Email notifications
  - On confirmation, an email is sent to the customer summarizing date, time, guests, and assigned table.
  - On completion or cancellation, tailored emails are sent.

```mermaid
sequenceDiagram
participant Staff as "Staff UI"
participant API as "services/api.js"
participant BE as "reservations.js"
participant DB as "Postgres"
participant Email as "Resend Email"
Staff->>API : PATCH /reservations/ : id/confirm {table_assigned, quotation_message}
API->>BE : Confirm handler
BE->>BE : CheckTableConflict(table_assigned, date, time)
alt No conflict
BE->>DB : Update status=confirmed, table_assigned
BE->>Email : Send confirmation email
BE-->>API : 200 + updated reservation
API-->>Staff : Success
else Conflict
BE-->>API : 409 with conflicts
API-->>Staff : Error shown
end
```

**Diagram sources**
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)

**Section sources**
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [api.js:168-182](file://biryanibox-frontend/src/services/api.js#L168-L182)

### Reservation Modification and Cancellation
- Cancellation by customer
  - Customer can cancel a pending reservation from “My Reservations”.
  - Backend updates status to cancelled and sends a cancellation email.
- Modification by staff
  - Staff can update reservation fields via PUT/PATCH and change status via dedicated endpoints.
  - Status-only changes use PATCH /reservations/:id/status.

```mermaid
flowchart TD
OpenCancel["Click Cancel on pending reservation"] --> ConfirmDialog["Show confirmation dialog"]
ConfirmDialog --> UserChoice{"User confirms?"}
UserChoice --> |No| CloseDialog["Close dialog"]
UserChoice --> |Yes| CallAPI["PATCH /reservations/:id {status: 'cancelled'}"]
CallAPI --> SendEmail["Send cancellation email"]
SendEmail --> RefreshList["Refresh reservations list"]
```

**Diagram sources**
- [Reservations.jsx:210-226](file://biryanibox-frontend/src/pages/Reservations.jsx#L210-L226)
- [reservations.js:196-273](file://biryanibox-backend/routes/reservations.js#L196-L273)

**Section sources**
- [Reservations.jsx:210-226](file://biryanibox-frontend/src/pages/Reservations.jsx#L210-L226)
- [reservations.js:196-273](file://biryanibox-backend/routes/reservations.js#L196-L273)

### Integration with Table Management System
- Table model
  - Each table has a unique label, capacity, type (regular/vip/outdoor), status, and optional waiter assignment.
- Seating constraints
  - Capacity informs suitable tables for larger parties.
  - Status indicates availability (available/occupied/reserved/not_available).
- Waiter zones
  - Bulk zone assignment maps tables to waiters for operational efficiency.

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
+boolean table_reserved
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
+boolean is_active
}
Reservation --> RestaurantTable : "assigned via table_assigned"
```

**Diagram sources**
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

**Section sources**
- [tables.js:15-48](file://biryanibox-backend/routes/tables.js#L15-L48)
- [tables.js:50-74](file://biryanibox-backend/routes/tables.js#L50-L74)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)

### Validation Rules and Constraints
- Party size limits
  - Frontend dropdown supports 1–8 guests.
- Table capacity constraints
  - Backend does not enforce capacity at creation; staff should choose appropriate tables during confirmation based on capacity and type.
- Time slot availability
  - Conflict check prevents overlapping bookings within ±30 minutes for the same table.
- Authorization
  - Customer endpoints are protected; staff roles (owner/manager/waiter) control confirmation and status changes.

**Section sources**
- [Reservations.jsx:298-306](file://biryanibox-frontend/src/pages/Reservations.jsx#L298-L306)
- [reservations.js:55-81](file://biryanibox-backend/routes/reservations.js#L55-L81)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

### Calendar Interface and Responsive Design
- Calendar interface
  - Native date input restricts past dates; time picker provides searchable, scrollable options.
- Responsive design
  - Grid layout adapts to mobile and desktop; buttons and inputs scale appropriately.
  - Animations and transitions improve UX without compromising performance.

**Section sources**
- [Reservations.jsx:308-338](file://biryanibox-frontend/src/pages/Reservations.jsx#L308-L338)
- [Reservations.jsx:230-254](file://biryanibox-frontend/src/pages/Reservations.jsx#L230-L254)

## Dependency Analysis
- Frontend dependencies
  - Reservations.jsx depends on services/api.js for all HTTP calls.
  - Uses context hooks for authentication state.
- Backend dependencies
  - reservations.js depends on Prisma client, auth middleware, notify utilities, and Resend email service.
  - tables.js manages restaurant tables and waiter assignments.
- Data persistence
  - Both reservation and table models live in Postgres via Prisma schema.

```mermaid
graph LR
FE_Reservations["Reservations.jsx"] --> FE_API["services/api.js"]
FE_API --> BE_Reservations["routes/reservations.js"]
FE_API --> BE_Tables["routes/tables.js"]
BE_Reservations --> Prisma["Prisma Client"]
BE_Tables --> Prisma
Prisma --> Postgres[("Postgres")]
```

**Diagram sources**
- [Reservations.jsx:1-11](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L11)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [reservations.js:1-11](file://biryanibox-backend/routes/reservations.js#L1-L11)
- [tables.js:1-9](file://biryanibox-backend/routes/tables.js#L1-L9)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

**Section sources**
- [Reservations.jsx:1-11](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L11)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [reservations.js:1-11](file://biryanibox-backend/routes/reservations.js#L1-L11)
- [tables.js:1-9](file://biryanibox-backend/routes/tables.js#L1-L9)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Performance Considerations
- Auto-refresh interval
  - Silent background polling every 30 seconds avoids blocking UI while keeping reservation status fresh.
- Conflict query optimization
  - Conflict checks filter by table, date range, and status; time comparison is done in-memory after fetching day-scoped rows.
- Email delivery
  - Email sending is non-blocking relative to reservation creation; failures are logged without failing the primary operation.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Common errors
  - Network errors: Ensure backend server is running and reachable.
  - 401 Unauthorized: Token expired or invalid; client clears auth state and prompts re-login.
  - 404 Not Found: Reservation ID stale or deleted; backend maps Prisma P2025 to 404.
  - 409 Conflict: Table already booked within ±30 minutes; choose different table or time.
- Debugging tips
  - Verify environment variables for email service (RESEND_API_KEY, RESEND_FROM).
  - Check logs for email send attempts and database query results.
  - Use public search endpoint to verify reservation records exist.

**Section sources**
- [api.js:18-68](file://biryanibox-frontend/src/services/api.js#L18-L68)
- [reservations.js:40-41](file://biryanibox-backend/routes/reservations.js#L40-L41)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)

## Conclusion
The Table Reservations feature provides a complete booking experience: a user-friendly form, robust validation, real-time availability checks, and seamless integration with table management. Backend safeguards ensure no double-bookings, clear authorization, and timely email notifications. The system is designed for scalability and maintainability, with clear separation between frontend UI, API layer, and database schema.

[No sources needed since this section summarizes without analyzing specific files]