# Leave Management

<cite>
**Referenced Files in This Document**
- [leaves.js](file://biryanibox-backend/routes/leaves.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [smoke.js](file://biryanibox-backend/scripts/smoke.js)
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
This document explains the Leave Management system for staff absence handling. It covers leave request submission, approval workflows, absence tracking, leave types and policies, day-count calculation, permission rules, UI interactions, notification integration, and reporting considerations. The backend is implemented as an Express route module backed by Prisma and PostgreSQL; the frontend provides a dashboard with apply, approve/reject, delete, and filtering capabilities.

## Project Structure
Leave management spans three main areas:
- Backend API routes for creating, listing, approving/rejecting, and deleting leaves
- Database schema defining the Leave entity and its relations to users
- Frontend dashboard that exposes forms, lists, filters, and actions

```mermaid
graph TB
subgraph "Frontend"
FE_Dashboard["Dashboard.jsx<br/>Leave Module UI"]
end
subgraph "Backend"
BE_Routes["routes/leaves.js<br/>Express Router"]
BE_Prism["config/prisma.js<br/>Prisma Client"]
BE_Notify["utils/notify.js<br/>Notification helper"]
end
subgraph "Database"
DB_Schema["prisma/schema.prisma<br/>Leave model + relations"]
end
FE_Dashboard --> BE_Routes
BE_Routes --> BE_Prism
BE_Prism --> DB_Schema
BE_Routes -. optional .-> BE_Notify
```

**Diagram sources**
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

## Core Components
- Leave creation endpoint accepts from_date, to_date, leave_type, reason; computes days and persists a pending leave with requester role snapshot
- Leave listing endpoint returns leaves scoped by user role (staff see own, managers see waiter/chef/manager, owners see all)
- Approval/rejection endpoint enforces role-based permissions and records approver identity and timestamp
- Delete endpoint allows cancellation only for pending leaves by owner or requester
- Frontend provides form submission, status updates, deletion, and filtered views

Key behaviors:
- Day count is inclusive and computed server-side
- Leave type defaults to casual when omitted
- Status transitions are limited to approved or rejected on the update endpoint
- Manager can approve waiter/chef/manager leaves; owner can approve anyone

**Section sources**
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)
- [leaves.js:45-76](file://biryanibox-backend/routes/leaves.js#L45-L76)
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)
- [leaves.js:122-135](file://biryanibox-backend/routes/leaves.js#L122-L135)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

## Architecture Overview
The Leave Management flow uses a simple REST pattern with role-based access control and Prisma-backed persistence.

```mermaid
sequenceDiagram
participant User as "Staff/Manager/Owner"
participant FE as "Dashboard.jsx"
participant API as "routes/leaves.js"
participant DB as "PostgreSQL via Prisma"
User->>FE : Open Leave Module
FE->>API : GET /api/leaves
API->>DB : Query leaves with role scoping
DB-->>API : Leaves list
API-->>FE : { success, data }
User->>FE : Submit new leave (from_date, to_date, leave_type, reason)
FE->>API : POST /api/leaves
API->>API : Compute days (inclusive)
API->>DB : Create Leave (status=pending)
DB-->>API : Created leave
API-->>FE : { success, data }
User->>FE : Approve/Reject leave
FE->>API : PATCH /api/leaves/ : id/status
API->>API : Validate role permissions
API->>DB : Update status, approved_by, approved_at
DB-->>API : Updated leave
API-->>FE : { success, data }
```

**Diagram sources**
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)
- [leaves.js:45-76](file://biryanibox-backend/routes/leaves.js#L45-L76)
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

## Detailed Component Analysis

### Leave Data Model
The Leave model stores requester identity, leave period, computed duration, type, status, and approval metadata. Relations connect the requester and approver to the User model.

```mermaid
erDiagram
USER {
string id PK
string name
string email
string role
}
LEAVE {
string id PK
string user_id FK
string role
string leave_type
datetime from_date
datetime to_date
int days
string reason
string status
string approved_by FK
datetime approved_at
string remarks
datetime created_at
datetime updated_at
}
USER ||--o{ LEAVE : "requester"
USER ||--o{ LEAVE : "approver"
```

**Diagram sources**
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)

**Section sources**
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)

### Leave Request Submission
- Input validation requires from_date, to_date, and reason
- Days are calculated inclusively using date difference plus one
- If leave_type is not provided, it defaults to casual
- A pending leave is created with requester’s role captured at creation time

```mermaid
flowchart TD
Start(["POST /api/leaves"]) --> Validate["Validate from_date, to_date, reason"]
Validate --> Valid{"Valid?"}
Valid --> |No| Err400["Return 400 with message"]
Valid --> |Yes| CalcDays["Compute days = ceil((to - from)/day) + 1"]
CalcDays --> DaysOk{"days >= 1?"}
DaysOk --> |No| ErrRange["Return 400: to_date must be >= from_date"]
DaysOk --> |Yes| Create["Create Leave (pending, role=caller.role, type=default casual)"]
Create --> Respond["Return 201 with populated user"]
Err400 --> End(["Exit"])
ErrRange --> End
Respond --> End
```

**Diagram sources**
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)

**Section sources**
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)

### Leave Listing and Role-Based Scoping
- Staff (waiter/chef): see only their own leaves
- Managers: see waiter, chef, and manager leaves; can filter by role
- Owners: see all leaves; can filter by role

```mermaid
flowchart TD
Start(["GET /api/leaves"]) --> BuildWhere["Build where clause"]
BuildWhere --> RoleCheck{"Caller role"}
RoleCheck --> |waiter/chef| OwnOnly["where.user_id = caller.id"]
RoleCheck --> |manager| MgrScope["where.role in (waiter, chef, manager)<br/>optional filterRole"]
RoleCheck --> |owner| OwnerScope["optional filterRole"]
OwnOnly --> Query["Query leaves with includes"]
MgrScope --> Query
OwnerScope --> Query
Query --> Fold["Map rows, fold relations, add _id"]
Fold --> Return["Return { success, count, data }"]
```

**Diagram sources**
- [leaves.js:45-76](file://biryanibox-backend/routes/leaves.js#L45-L76)

**Section sources**
- [leaves.js:45-76](file://biryanibox-backend/routes/leaves.js#L45-L76)

### Approval and Rejection Workflow
- Only managers and owners can approve/reject
- Managers may approve waiter, chef, and manager leaves
- Owners may approve any leave
- On update, status, approver id, and timestamp are recorded; remarks are optional

```mermaid
flowchart TD
Start(["PATCH /api/leaves/:id/status"]) --> Parse["Parse status, remarks"]
Parse --> StatusOk{"status in (approved, rejected)?"}
StatusOk --> |No| ErrStatus["Return 400"]
StatusOk --> |Yes| Fetch["Fetch leave + requester info"]
Fetch --> Found{"Leave exists?"}
Found --> |No| Err404["Return 404"]
Found --> |Yes| PermCheck{"Caller role vs leave.role"}
PermCheck --> |Manager approves non-waiter/chef/manager| ErrPerm["Return 403"]
PermCheck --> |Non-owner| ErrAuth["Return 403"]
PermCheck --> |OK| Update["Update status, approved_by, approved_at, remarks"]
Update --> Include["Include requester + approver"]
Include --> Respond["Return 200 with updated leave"]
```

**Diagram sources**
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)

**Section sources**
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)

### Deletion Rules
- Only the requester or an owner can delete a leave
- Non-owners can delete only pending leaves

```mermaid
flowchart TD
Start(["DELETE /api/leaves/:id"]) --> Find["Find leave"]
Find --> Exists{"Found?"}
Exists --> |No| Err404["Return 404"]
Exists --> |Yes| Auth{"Requester == caller OR caller is owner?"}
Auth --> |No| Err403["Return 403"]
Auth --> |Yes| Pending{"Status == pending OR caller is owner?"}
Pending --> |No| ErrPending["Return 400: Can only delete pending leaves"]
Pending --> |Yes| Delete["Delete leave"]
Delete --> Ok["Return 200: Leave deleted"]
```

**Diagram sources**
- [leaves.js:122-135](file://biryanibox-backend/routes/leaves.js#L122-L135)

**Section sources**
- [leaves.js:122-135](file://biryanibox-backend/routes/leaves.js#L122-L135)

### Frontend Leave Module
The Dashboard component integrates leave operations:
- Loads leaves via getAll()
- Submits new applications via apply()
- Updates status via updateStatus()
- Deletes pending requests via delete()
- Provides stats and filters for pending/approved/rejected/mine

```mermaid
sequenceDiagram
participant UI as "Dashboard.jsx"
participant API as "routes/leaves.js"
UI->>API : getAll()
API-->>UI : leaves[]
UI->>API : apply({from_date,to_date,leave_type,reason})
API-->>UI : created leave
UI->>API : updateStatus(id,{status,remarks})
API-->>UI : updated leave
UI->>API : delete(id)
API-->>UI : success
```

**Diagram sources**
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)
- [leaves.js:45-76](file://biryanibox-backend/routes/leaves.js#L45-L76)
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)
- [leaves.js:122-135](file://biryanibox-backend/routes/leaves.js#L122-L135)

**Section sources**
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

### Leave Types and Policies
Supported leave types include casual, sick, emergency, annual, and unpaid. The default type is casual if not specified. Policies enforced by the API:
- Inclusive day counting
- Minimum valid range (to_date >= from_date)
- Role-scoped visibility and approvals
- Status restricted to approved or rejected on update

Note: There is no explicit accrual or balance model in the current schema; day counts are computed per request rather than deducted from a stored balance.

**Section sources**
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)

### Approval Hierarchy
- Managers can approve waiter, chef, and manager leaves
- Owners can approve any leave
- The requester’s role is captured at creation time to enforce these rules consistently

**Section sources**
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)

### Leave Calendar Integration
- The frontend displays leave periods using from_date and to_date fields
- No dedicated calendar endpoint is present; dates are rendered client-side from the leaves list

[No sources needed since this section summarizes UI behavior without analyzing specific files]

### Notification System for Pending Approvals
- A notification helper exists for writing notifications to the database
- The leave routes do not currently call the notification helper; therefore, no automatic notifications are created for pending approvals in the current implementation

**Section sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)

### Reporting Features for Absence Analytics
- The dashboard reports module focuses on revenue, orders, and other operational metrics
- Leave-specific analytics endpoints are not present; leave statistics are computed client-side in the dashboard (counts by status and “mine”)

**Section sources**
- [dashboardReports.js:1-200](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L200)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

## Dependency Analysis
The leave feature depends on authentication middleware, Prisma client configuration, and the database schema. The frontend depends on the API surface exposed by the backend routes.

```mermaid
graph LR
Auth["middleware/auth.js"] --> Routes["routes/leaves.js"]
Prism["config/prisma.js"] --> Routes
Schema["prisma/schema.prisma"] --> Prism
FE["Dashboard.jsx"] --> Routes
```

**Diagram sources**
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

**Section sources**
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [Dashboard.jsx:4290-4489](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4290-L4489)

## Performance Considerations
- Day computation is O(1) and performed server-side
- Listing queries use indexes on user_id and status for efficient filtering
- Includes fetch related user and approver records; keep selects minimal to reduce payload size
- Frontend filters and grouping are client-side; consider pagination for large datasets

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Validation errors: Ensure from_date, to_date, and reason are provided; ensure to_date >= from_date
- Permission errors: Only managers and owners can approve/reject; managers can only approve waiter/chef/manager leaves
- Not found: Verify leave id exists before updating or deleting
- Delete restrictions: Non-owners cannot delete non-pending leaves

Validation and error paths are handled in the route handlers.

**Section sources**
- [leaves.js:15-43](file://biryanibox-backend/routes/leaves.js#L15-L43)
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)
- [leaves.js:122-135](file://biryanibox-backend/routes/leaves.js#L122-L135)

## Conclusion
The Leave Management system provides a clear, role-aware workflow for submitting, viewing, approving, rejecting, and deleting leave requests. Day counts are computed server-side, and visibility/approval rules are enforced by role. While leave types and basic policies are supported, there is no leave balance or accrual model in place. Notifications and leave-specific reporting are not wired into the leave routes in the current implementation.

[No sources needed since this section summarizes without analyzing specific files]