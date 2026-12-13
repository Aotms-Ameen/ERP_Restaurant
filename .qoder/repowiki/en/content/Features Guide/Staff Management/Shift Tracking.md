# Shift Tracking

<cite>
**Referenced Files in This Document**
- [shifts.js](file://biryanibox-backend/routes/shifts.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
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
This document explains the Shift Tracking system used to manage staff attendance and workday shifts. It covers shift creation, clock-in/clock-out operations, active-shift monitoring, reporting, validation rules, conflict handling, and integration points with authentication and the frontend dashboard. The goal is to help both technical and non-technical readers understand how shifts are created, tracked, and reported throughout a workday.

## Project Structure
The shift tracking feature spans backend routes, database schema, middleware, and frontend API usage:
- Backend route handlers implement shift endpoints for listing, checking in/out, and manual creation.
- The Prisma schema defines the `ShiftLog` model and related relationships.
- Authentication middleware enforces role-based access and check-in requirements.
- Frontend services call shift endpoints and display current shift status and analytics.

```mermaid
graph TB
FE["Frontend<br/>Dashboard.jsx"] --> API["API Layer<br/>routes/shifts.js"]
API --> DB["PostgreSQL<br/>Prisma schema"]
API --> AUTH["Auth Middleware<br/>middleware/auth.js"]
FE --> API
```

**Diagram sources**
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [Dashboard.jsx:3596-3607](file://biryanibox-frontend/src/pages/Dashboard.jsx#L3596-L3607)

**Section sources**
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [api.js:199-205](file://biryanibox-frontend/src/services/api.js#L199-L205)
- [Dashboard.jsx:3596-3607](file://biryanibox-frontend/src/pages/Dashboard.jsx#L3596-L3607)

## Core Components
- Shift Log Model: Stores per-user shift records including check-in/check-out timestamps, date, duration, notes, and status.
- Shift Endpoints: Provide list, active, check-in, check-out, my-active, check-in status, manual creation, and delete operations.
- Auth Middleware: Enforces JWT protection, role authorization, and check-in requirement for staff roles.
- Frontend Integration: Exposes shift API methods and displays current shift status and analytics.

Key responsibilities:
- Create and close shifts while maintaining consistent user flags and timestamps.
- Filter and report shifts by date, period, role, and user context.
- Protect endpoints with role-based authorization and ensure required check-in state.

**Section sources**
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [api.js:199-205](file://biryanibox-frontend/src/services/api.js#L199-L205)

## Architecture Overview
The shift tracking architecture follows a layered approach:
- Frontend calls REST endpoints via a centralized API service.
- Express routes handle request validation, authorization, and business logic.
- Prisma queries interact with PostgreSQL to persist shift data.
- Middleware ensures secure access and enforces check-in policies.

```mermaid
sequenceDiagram
participant UI as "Dashboard"
participant FE as "Frontend API Service"
participant RT as "Shifts Route"
participant PR as "Prisma Client"
participant DB as "PostgreSQL"
UI->>FE : "Check In / Check Out / List"
FE->>RT : "HTTP Request (JWT)"
RT->>PR : "Query/Mutation"
PR->>DB : "SQL Statement"
DB-->>PR : "Rows"
PR-->>RT : "Data"
RT-->>FE : "JSON Response"
FE-->>UI : "Render Status & Analytics"
```

**Diagram sources**
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [api.js:199-205](file://biryanibox-frontend/src/services/api.js#L199-L205)

## Detailed Component Analysis

### Shift Lifecycle
The lifecycle includes creation, active tracking, completion, and reporting:
- Creation: Manual creation by owner/manager or automatic creation on check-in.
- Active: A shift remains active until checkout; the system keeps user flags synchronized.
- Completion: Checkout calculates duration, updates status, and syncs user flags.
- Reporting: Queries support filtering by date, period, role, and user context.

```mermaid
flowchart TD
Start(["Start"]) --> Create["Create Shift<br/>Manual or Check-In"]
Create --> Active{"Status = Active?"}
Active --> |Yes| Track["Track Duration<br/>Sync User Flags"]
Track --> Checkout["Checkout<br/>Compute Duration"]
Checkout --> Complete{"Status = Completed?"}
Complete --> |Yes| Report["Report & Analytics"]
Complete --> |No| Track
Report --> End(["End"])
```

**Diagram sources**
- [shifts.js:87-153](file://biryanibox-backend/routes/shifts.js#L87-L153)
- [shifts.js:179-209](file://biryanibox-backend/routes/shifts.js#L179-L209)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [shifts.js:87-153](file://biryanibox-backend/routes/shifts.js#L87-L153)
- [shifts.js:179-209](file://biryanibox-backend/routes/shifts.js#L179-L209)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

### Clock-In and Clock-Out Operations
- Clock-In:
  - Idempotent: If an active shift exists, it re-syncs the user’s check-in flag.
  - Creates a new shift record with current timestamp, date, and status.
  - Updates user flags to reflect active status and last check-in time.
- Clock-Out:
  - Validates ownership or manager/owner role.
  - Computes duration in minutes and sets status to completed.
  - Syncs user flags to inactive and records last checkout time.

```mermaid
sequenceDiagram
participant Staff as "Staff User"
participant FE as "Frontend"
participant RT as "POST /checkin"
participant PR as "Prisma"
participant DB as "PostgreSQL"
Staff->>FE : "Click Check In"
FE->>RT : "POST /shifts/checkin"
RT->>PR : "Find active shift"
alt Active shift exists
PR-->>RT : "Existing shift"
RT->>PR : "Update user.is_checked_in"
else No active shift
PR-->>RT : "None"
RT->>PR : "Create shiftLog"
RT->>PR : "Update user.is_checked_in + last_checkin_at"
end
PR->>DB : "Write rows"
DB-->>PR : "OK"
PR-->>RT : "Response"
RT-->>FE : "Success payload"
FE-->>Staff : "Show active shift"
```

**Diagram sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

### Clock-Out Operation Flow
- Validates shift existence and authorization.
- Calculates duration from check-in to checkout.
- Updates shift status to completed and persists duration.
- Synchronizes user flags and last checkout timestamp.

```mermaid
sequenceDiagram
participant Staff as "Staff User"
participant FE as "Frontend"
participant RT as "PATCH / : id/checkout"
participant PR as "Prisma"
participant DB as "PostgreSQL"
Staff->>FE : "Click Check Out"
FE->>RT : "PATCH /shifts/ : id/checkout"
RT->>PR : "Find shift by id"
alt Authorized
RT->>PR : "Update shiftLog (check_out, duration_minutes, status)"
RT->>PR : "Update user.is_checked_in=false, last_checkout_at"
PR->>DB : "Write rows"
DB-->>PR : "OK"
PR-->>RT : "Updated shift"
RT-->>FE : "Success payload"
FE-->>Staff : "Hide active shift"
else Unauthorized
RT-->>FE : "403 Not authorized"
end
```

**Diagram sources**
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)

**Section sources**
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)

### Shift Listing and Filtering
- Supports filtering by date, role, user_id, and period (today/weekly/monthly).
- Owner/manager can see all shifts; others see only their own unless explicitly filtered.
- Returns folded relations to include user card details.

```mermaid
flowchart TD
Q["GET /shifts"] --> F["Build where clause"]
F --> P{"Period?"}
P --> |today| T["Set check_in range today"]
P --> |weekly| W["Set check_in >= weekAgo"]
P --> |monthly| M["Set check_in >= monthAgo"]
P --> |none| N["No period filter"]
T --> R["Query shiftLogs with user relation"]
W --> R
M --> R
N --> R
R --> O["Return JSON {success,count,data}"]
```

**Diagram sources**
- [shifts.js:30-71](file://biryanibox-backend/routes/shifts.js#L30-L71)

**Section sources**
- [shifts.js:30-71](file://biryanibox-backend/routes/shifts.js#L30-L71)

### Active Shift Monitoring
- Endpoint returns currently checked-in staff with full user card details.
- Useful for dashboards and real-time monitoring.

```mermaid
sequenceDiagram
participant Admin as "Manager/Owner"
participant FE as "Frontend"
participant RT as "GET /shifts/active"
participant PR as "Prisma"
participant DB as "PostgreSQL"
Admin->>FE : "View Active Staff"
FE->>RT : "GET /shifts/active"
RT->>PR : "FindMany where status=active"
PR->>DB : "Read rows"
DB-->>PR : "Active shifts"
PR-->>RT : "Folded relations"
RT-->>FE : "List of active shifts"
FE-->>Admin : "Display active staff"
```

**Diagram sources**
- [shifts.js:73-85](file://biryanibox-backend/routes/shifts.js#L73-L85)

**Section sources**
- [shifts.js:73-85](file://biryanibox-backend/routes/shifts.js#L73-L85)

### Manual Shift Creation
- Restricted to owner/manager roles.
- Uses an allowlist to pick valid fields and normalize types before persistence.
- Handles foreign key constraint errors gracefully.

```mermaid
flowchart TD
C["POST /shifts"] --> A["Authorize owner/manager"]
A --> P["Pick allowed fields"]
P --> N["Normalize dates and numbers"]
N --> V["Validate FK user_id"]
V --> |Valid| S["Create shiftLog"]
V --> |Invalid| E["Return 400 User not found"]
S --> R["Return 201 with shift"]
```

**Diagram sources**
- [shifts.js:211-223](file://biryanibox-backend/routes/shifts.js#L211-L223)

**Section sources**
- [shifts.js:211-223](file://biryanibox-backend/routes/shifts.js#L211-L223)

### Shift Validation Rules and Conflict Detection
- Allowed fields are restricted to prevent schema drift.
- Date fields are normalized; numeric fields are coerced safely.
- Foreign key constraints enforce valid user references.
- Idempotent check-in prevents duplicate active shifts.
- Authorization checks prevent unauthorized checkout of other users’ shifts.

Key validations:
- Field allowlist for manual creation.
- Date normalization for check_in/check_out.
- Numeric coercion for duration_minutes.
- Role-based authorization for creation and deletion.
- Ownership verification for checkout.

**Section sources**
- [shifts.js:14-28](file://biryanibox-backend/routes/shifts.js#L14-L28)
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [shifts.js:211-223](file://biryanibox-backend/routes/shifts.js#L211-L223)

### Automated Notifications for Shift Events
- The current implementation does not include automated notifications for shift events.
- Notification infrastructure exists elsewhere in the system but is not wired into shift endpoints.

[No sources needed since this section summarizes existing behavior without analyzing specific files]

### Break Tracking and Overtime Calculation
- Break tracking is not implemented in the shift log model or routes.
- Overtime calculation is not performed; duration_minutes reflects total shift duration between check-in and check-out.

[No sources needed since this section summarizes existing behavior without analyzing specific files]

### Shift Reporting Features
- Listing endpoint supports filters by date, role, user_id, and period (today/weekly/monthly).
- Frontend computes analytics such as total hours, unique days, sessions, and average hours per day.
- Graph bars are built from real check_in/check_out timestamps for daily breakdowns.

Reporting capabilities:
- Period-based filtering.
- Aggregated metrics computed on the frontend using returned shift data.
- Visualizations for hourly distribution within selected periods.

**Section sources**
- [shifts.js:30-71](file://biryanibox-backend/routes/shifts.js#L30-L71)
- [Dashboard.jsx:8066-8091](file://biryanibox-frontend/src/pages/Dashboard.jsx#L8066-L8091)
- [Dashboard.jsx:8354-8366](file://biryanibox-frontend/src/pages/Dashboard.jsx#L8354-L8366)

### Examples of Usage
- Shift creation:
  - Manual creation via POST /shifts by owner/manager.
  - Automatic creation via POST /shifts/checkin by staff.
- Clock-in/out:
  - Clock-in creates or syncs active shift and user flags.
  - Clock-out computes duration and marks shift completed.
- Status queries:
  - GET /shifts/my-active returns current user’s active shift.
  - GET /shifts/checkin-status returns check-in state and metadata.

Example paths:
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [shifts.js:155-177](file://biryanibox-backend/routes/shifts.js#L155-L177)

**Section sources**
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [shifts.js:155-177](file://biryanibox-backend/routes/shifts.js#L155-L177)

## Dependency Analysis
Shift tracking depends on:
- Authentication middleware for JWT verification and role authorization.
- Prisma client for Postgres queries and relations.
- Frontend API service for calling endpoints and rendering dashboards.

```mermaid
graph LR
AUTH["middleware/auth.js"] --> RT["routes/shifts.js"]
SCHEMA["prisma/schema.prisma"] --> RT
API["frontend/services/api.js"] --> RT
DASH["frontend/pages/Dashboard.jsx"] --> API
```

**Diagram sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [api.js:199-205](file://biryanibox-frontend/src/services/api.js#L199-L205)
- [Dashboard.jsx:3596-3607](file://biryanibox-frontend/src/pages/Dashboard.jsx#L3596-L3607)

**Section sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [shifts.js:30-235](file://biryanibox-backend/routes/shifts.js#L30-L235)
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [api.js:199-205](file://biryanibox-frontend/src/services/api.js#L199-L205)
- [Dashboard.jsx:3596-3607](file://biryanibox-frontend/src/pages/Dashboard.jsx#L3596-L3607)

## Performance Considerations
- Use indexes on frequently queried columns:
  - `user_id` and `status` on shift_logs improve lookup performance for active shifts and user-specific queries.
- Avoid unnecessary joins:
  - Fold relations selectively to reduce payload size.
- Batch updates:
  - When updating user flags, prefer targeted updates to minimize write amplification.
- Pagination:
  - For large shift lists, consider adding pagination to reduce response size and improve load times.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Not authorized:
  - Ensure JWT is present and valid; verify token extraction and resolution.
- Role not authorized:
  - Confirm user role matches required roles for the endpoint.
- Check-in required:
  - Staff roles must be checked in; use POST /shifts/checkin to start a shift.
- Not checked in:
  - Attempting checkout without an active shift returns a clear message; start a shift first.
- User not found:
  - Manual shift creation fails if user_id does not exist; validate FK before creating.

Error codes and messages:
- CHECK_IN_REQUIRED when staff attempts protected actions without being checked in.
- 403 Not authorized for checkout of another user’s shift.
- 400 User not found for invalid FK during manual creation.

**Section sources**
- [auth.js:58-97](file://biryanibox-backend/middleware/auth.js#L58-L97)
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [shifts.js:179-209](file://biryanibox-backend/routes/shifts.js#L179-L209)
- [shifts.js:211-223](file://biryanibox-backend/routes/shifts.js#L211-L223)

## Conclusion
The Shift Tracking system provides robust shift management through clear lifecycle operations, strong validation, and role-based security. While break tracking and overtime calculations are not implemented, the system supports comprehensive reporting and integrates seamlessly with authentication and frontend dashboards. Future enhancements could include break tracking, overtime computation, and automated notifications to enrich shift analytics and operational awareness.

[No sources needed since this section summarizes without analyzing specific files]