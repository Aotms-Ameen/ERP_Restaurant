# Chef Operations

<cite>
**Referenced Files in This Document**
- [chefs.js](file://biryanibox-backend/routes/chefs.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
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
This document explains the Chef Operations system that manages kitchen stations, chef assignments, order preparation workflows, performance metrics, workload distribution, availability management, skill-based routing, real-time status updates, notifications, and reporting. It is written for both technical and non-technical readers to understand how orders flow from placement to completion and how chefs are assigned, tracked, and reported on.

## Project Structure
The Chef Operations features live primarily in the backend routes and database schema:
- Routes:
  - Chefs: CRUD, status, queue, shifts, per-chef performance
  - Kitchen: stations, assignment lifecycle, reassignment, shifts, leaderboard, load
  - Orders: creation, notifications, waiter/chef visibility, tracking
  - Dashboard: command hub, staff performance endpoint
  - Notifications: inbox, read/unread, bulk mark-read
- Services:
  - Reports: raw SQL aggregations for dashboard metrics
- Database:
  - Prisma schema defines User, Order, ChefProfile, ChefOrderAssignment, ChefShift, KitchenStation, Notification, and related tables

```mermaid
graph TB
subgraph "Backend Routes"
A["orders.js"]
B["kitchen.js"]
C["chefs.js"]
D["dashboard.js"]
E["notifications.js"]
end
subgraph "Services"
F["dashboardReports.js"]
G["notify.js"]
end
subgraph "Database (Prisma)"
H["User"]
I["Order"]
J["ChefProfile"]
K["ChefOrderAssignment"]
L["ChefShift"]
M["KitchenStation"]
N["Notification"]
end
A --> G
A --> I
A --> H
B --> K
B --> M
B --> J
C --> J
C --> K
C --> H
D --> F
E --> N
F --> I
F --> H
```

**Diagram sources**
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:757-837](file://biryanibox-backend/prisma/schema.prisma#L757-L837)

**Section sources**
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:757-837](file://biryanibox-backend/prisma/schema.prisma#L757-L837)

## Core Components
- Chef Profile and Availability
  - Stores specialization, station assignment, experience, status, and performance counters.
  - Status values include active, off-duty, and on-break.
- Kitchen Stations
  - Define capacity and category handling; used for load calculation and station-based assignment.
- Chef Order Assignments
  - Track queued, cooking, and done states with timestamps for start and completion.
  - Used by kitchen queue endpoints and performance calculations.
- Shifts
  - Record chef work periods and station associations.
- Notifications
  - Fire-and-forget notification writes for new orders and operational events.
- Dashboard Reporting
  - Aggregates revenue, pipeline, top dishes, and staff performance using raw SQL.

Key data models and relationships:
- User ↔ ChefProfile (one-to-one via user_id)
- ChefProfile → KitchenStation (many-to-one optional)
- ChefOrderAssignment → Order (many-to-one), User (chef), KitchenStation (optional)
- ChefShift → User (chef), KitchenStation (optional)
- Notification → User (recipient)

**Section sources**
- [schema.prisma:757-837](file://biryanibox-backend/prisma/schema.prisma#L757-L837)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Architecture Overview
The Chef Operations architecture connects order creation, kitchen queue management, chef assignment, and reporting into a cohesive workflow:

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Orders as "orders.js"
participant Notify as "notify.js"
participant Kitchen as "kitchen.js"
participant DB as "Postgres (Prisma)"
Client->>Orders : POST /api/orders
Orders->>DB : Create Order + Items
Orders->>Notify : notifyMany(chefs, managers, waiters, riders)
Orders-->>Client : 201 Created
Client->>Kitchen : GET /api/kitchen/queue
Kitchen->>DB : Query ChefOrderAssignment (queued/cooking)
DB-->>Kitchen : Queue items
Kitchen-->>Client : Queue list
Client->>Kitchen : PATCH /api/kitchen/assignments/ : id/status
Kitchen->>DB : Update Assignment + Timestamps
Kitchen->>DB : Update ChefProfile avg_prep_time_mins, orders_completed
Kitchen-->>Client : Updated Assignment
Client->>Dashboard : GET /api/dashboard/command-hub
Dashboard->>DB : Raw SQL aggregations
DB-->>Dashboard : Revenue, Pipeline, Top Dishes
Dashboard-->>Client : Command Hub Data
```

**Diagram sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [kitchen.js:114-176](file://biryanibox-backend/routes/kitchen.js#L114-L176)
- [dashboard.js:62-163](file://biryanibox-backend/routes/dashboard.js#L62-L163)
- [dashboardReports.js:28-117](file://biryanibox-backend/services/reports/dashboardReports.js#L28-L117)

## Detailed Component Analysis

### Chef Profiles and Availability Management
- Endpoints:
  - List chefs with optional status filter
  - Get single chef profile including station and user card
  - Create/update chef profile and user account fields
  - Patch chef status (active/off-duty/on-break)
  - Delete chef (soft deactivation)
- Availability:
  - Status field on ChefProfile controls visibility and assignment eligibility.
  - Station association provides skill-based routing hints.
- Performance snapshot:
  - Per-chef performance returns completed today count plus stored averages and rating.

```mermaid
classDiagram
class User {
+string id
+string name
+string email
+string role
+boolean is_active
}
class ChefProfile {
+string id
+string user_id
+string specialization
+string station_id
+int experience_years
+string status
+int orders_completed
+float avg_prep_time_mins
+float rating
}
class KitchenStation {
+string id
+string name
+string[] handles_categories
+int capacity
+boolean is_active
}
User "1" --> "1" ChefProfile : "user_id"
ChefProfile "n" --> "1" KitchenStation : "station_id"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:757-779](file://biryanibox-backend/prisma/schema.prisma#L757-L779)
- [schema.prisma:823-837](file://biryanibox-backend/prisma/schema.prisma#L823-L837)

**Section sources**
- [chefs.js:23-154](file://biryanibox-backend/routes/chefs.js#L23-L154)
- [chefs.js:189-203](file://biryanibox-backend/routes/chefs.js#L189-L203)
- [schema.prisma:757-779](file://biryanibox-backend/prisma/schema.prisma#L757-L779)

### Kitchen Stations and Workload Distribution
- Stations:
  - List all stations
  - Get station details with assigned chef
  - Create/update stations
  - Assign chef to station
  - Deactivate station
- Load calculation:
  - Active orders per station divided by capacity yields load percentage.
- Assignment creation and status transitions:
  - Create assignment linking order, chef, and station.
  - Transition statuses update timestamps and compute average prep time.
- Reassignment:
  - Change chef/station and reset state to queued.

```mermaid
flowchart TD
Start(["Create Assignment"]) --> Validate["Validate order_id, chef_id, station_id"]
Validate --> Insert["Insert ChefOrderAssignment (queued)"]
Insert --> Notify["Optional: notify chef"]
Notify --> Done(["Assignment Ready"])
Start2(["Status Update"]) --> Check{"status == 'cooking'?"}
Check --> |Yes| SetStarted["Set started_at = now()"]
Check --> |No| SkipStart["Skip"]
SetStarted --> NextCheck{"status == 'done'?"}
SkipStart --> NextCheck
NextCheck --> |Yes| ComputeAvg["Compute mins since started_at<br/>Update avg_prep_time_mins & orders_completed"]
NextCheck --> |No| UpdateOnly["Update status only"]
ComputeAvg --> Done2(["Assignment Completed"])
UpdateOnly --> Done2
```

**Diagram sources**
- [kitchen.js:129-196](file://biryanibox-backend/routes/kitchen.js#L129-L196)
- [kitchen.js:270-283](file://biryanibox-backend/routes/kitchen.js#L270-L283)

**Section sources**
- [kitchen.js:42-110](file://biryanibox-backend/routes/kitchen.js#L42-L110)
- [kitchen.js:114-196](file://biryanibox-backend/routes/kitchen.js#L114-L196)
- [kitchen.js:270-283](file://biryanibox-backend/routes/kitchen.js#L270-L283)

### Order Preparation Workflow and Chef Assignment
- Order creation:
  - Validates items, calculates totals, applies discounts, reserves table if dine-in.
  - Notifies chefs, managers, waiters, and riders based on order type.
- Visibility:
  - Staff can filter orders by status, table, waiter, chef, order type, and period.
  - Chefs see pending or their own assigned orders.
  - Waiters see orders within their zone or delivery/pickup/takeaway.
- Tracking:
  - Public tracker endpoint exposes minimal order info for guests.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Orders as "orders.js"
participant DB as "Postgres (Prisma)"
participant Notify as "notify.js"
Client->>Orders : POST /api/orders
Orders->>DB : Create Order + OrderItems
Orders->>Notify : notifyMany(chefs/managers/waiters/riders)
Orders-->>Client : 201 Created
Client->>Orders : GET /api/orders?chef_id=...&status=pending
Orders->>DB : Filtered query with includes
DB-->>Orders : Orders + Items
Orders-->>Client : Orders list
```

**Diagram sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)

### Performance Metrics Collection
- Per-chef metrics:
  - Orders completed today (count)
  - Average preparation time (minutes)
  - Rating
- Leaderboard:
  - Top chefs by orders completed and average prep time.
- Staff performance:
  - Waiter orders and revenue
  - Driver deliveries and ratings

```mermaid
flowchart TD
A["Assignment marked 'done'"] --> B["Calculate minutes since started_at"]
B --> C["Fetch ChefProfile"]
C --> D["New avg = (old_avg * completed + mins) / (completed + 1)"]
D --> E["Increment orders_completed"]
E --> F["Persist updated ChefProfile"]
```

**Diagram sources**
- [kitchen.js:140-176](file://biryanibox-backend/routes/kitchen.js#L140-L176)
- [chefs.js:189-203](file://biryanibox-backend/routes/chefs.js#L189-L203)
- [dashboard.js:225-231](file://biryanibox-backend/routes/dashboard.js#L225-L231)
- [dashboardReports.js:258-299](file://biryanibox-backend/services/reports/dashboardReports.js#L258-L299)

**Section sources**
- [kitchen.js:140-176](file://biryanibox-backend/routes/kitchen.js#L140-L176)
- [chefs.js:189-203](file://biryanibox-backend/routes/chefs.js#L189-L203)
- [dashboard.js:225-231](file://biryanibox-backend/routes/dashboard.js#L225-L231)
- [dashboardReports.js:258-299](file://biryanibox-backend/services/reports/dashboardReports.js#L258-L299)

### Workload Distribution Algorithms
- Current approach:
  - Manual assignment via POST /api/kitchen/assignments
  - Reassignment via PATCH /api/kitchen/assignments/:id/reassign
  - Load percent computed per station using active orders vs capacity
- Skill-based hints:
  - Station handles_categories and chef specialization provide context for manual decisions
- Real-time load view:
  - GET /api/kitchen/load returns station name, capacity, active_orders, load_percent

```mermaid
flowchart TD
Start(["Load Query"]) --> FetchStations["Get active stations"]
FetchStations --> ForEach["For each station"]
ForEach --> CountActive["Count assignments where status in (queued, cooking)"]
CountActive --> CalcPercent["load_percent = (active / capacity) * 100"]
CalcPercent --> Result["Return station load summary"]
```

**Diagram sources**
- [kitchen.js:270-283](file://biryanibox-backend/routes/kitchen.js#L270-L283)

**Section sources**
- [kitchen.js:129-196](file://biryanibox-backend/routes/kitchen.js#L129-L196)
- [kitchen.js:270-283](file://biryanibox-backend/routes/kitchen.js#L270-L283)

### Chef Availability Management and Real-Time Status Updates
- Status updates:
  - PATCH /api/chefs/:id/status toggles active/off-duty/on-break
- Queue visibility:
  - GET /api/chefs/:id/queue lists queued/cooking assignments for a chef
- Shifts:
  - GET /api/chefs/:id/shifts lists chef’s scheduled shifts

```mermaid
sequenceDiagram
participant Admin as "Admin UI"
participant Chefs as "chefs.js"
participant DB as "Postgres (Prisma)"
Admin->>Chefs : PATCH /api/chefs/ : id/status {status}
Chefs->>DB : Update ChefProfile.status
DB-->>Chefs : Updated profile
Chefs-->>Admin : Success with profile
```

**Diagram sources**
- [chefs.js:125-138](file://biryanibox-backend/routes/chefs.js#L125-L138)
- [chefs.js:156-187](file://biryanibox-backend/routes/chefs.js#L156-L187)

**Section sources**
- [chefs.js:125-138](file://biryanibox-backend/routes/chefs.js#L125-L138)
- [chefs.js:156-187](file://biryanibox-backend/routes/chefs.js#L156-L187)

### Chef Dashboard Integration and Reporting
- Command Hub:
  - Aggregates revenue, pipeline counts, cancelled orders, top dishes, and calendar orders
- Staff Performance:
  - Waiter orders and revenue; driver deliveries and ratings
- Inventory Alerts:
  - Low menu items and ingredients

```mermaid
graph TB
Dashboard["dashboard.js"] --> Reports["dashboardReports.js"]
Reports --> SQL["Raw SQL Queries"]
SQL --> Orders["orders"]
SQL --> Users["users"]
SQL --> OrderItems["order_items"]
SQL --> MenuRecipes["menu_recipes"]
SQL --> Ingredients["ingredients"]
```

**Diagram sources**
- [dashboard.js:62-163](file://biryanibox-backend/routes/dashboard.js#L62-L163)
- [dashboardReports.js:28-117](file://biryanibox-backend/services/reports/dashboardReports.js#L28-L117)
- [dashboardReports.js:157-207](file://biryanibox-backend/services/reports/dashboardReports.js#L157-L207)
- [dashboardReports.js:211-256](file://biryanibox-backend/services/reports/dashboardReports.js#L211-L256)
- [dashboardReports.js:258-299](file://biryanibox-backend/services/reports/dashboardReports.js#L258-L299)

**Section sources**
- [dashboard.js:62-163](file://biryanibox-backend/routes/dashboard.js#L62-L163)
- [dashboard.js:225-231](file://biryanibox-backend/routes/dashboard.js#L225-L231)
- [dashboardReports.js:28-117](file://biryanibox-backend/services/reports/dashboardReports.js#L28-L117)
- [dashboardReports.js:157-207](file://biryanibox-backend/services/reports/dashboardReports.js#L157-L207)
- [dashboardReports.js:211-256](file://biryanibox-backend/services/reports/dashboardReports.js#L211-L256)
- [dashboardReports.js:258-299](file://biryanibox-backend/services/reports/dashboardReports.js#L258-L299)

### Notification System for New Assignments
- Creation:
  - Orders route notifies chefs, managers, waiters, and riders using fire-and-forget helpers
- Inbox:
  - GET /api/notifications lists recent notifications and unread count
  - Mark individual or all notifications as read
  - Delete notifications

```mermaid
sequenceDiagram
participant Orders as "orders.js"
participant Notify as "notify.js"
participant DB as "Postgres (Prisma)"
participant Client as "Client App"
Orders->>Notify : notifyMany([{user_id, type, title, message}])
Notify->>DB : createMany(notifications)
DB-->>Notify : {count}
Client->>Notifications : GET /api/notifications
Notifications->>DB : findMany(user_id) + count(is_read=false)
DB-->>Notifications : items + unreadCount
Notifications-->>Client : {data, unreadCount}
```

**Diagram sources**
- [orders.js:735-788](file://biryanibox-backend/routes/orders.js#L735-L788)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

**Section sources**
- [orders.js:735-788](file://biryanibox-backend/routes/orders.js#L735-L788)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Dependency Analysis
- Route dependencies:
  - orders.js depends on notify.js for side effects and Prisma for persistence
  - kitchen.js depends on Prisma for assignments, stations, and profiles
  - chefs.js depends on Prisma for profiles, users, and assignments
  - dashboard.js depends on dashboardReports.js for raw SQL aggregations
  - notifications.js depends on Prisma for inbox operations
- Data model dependencies:
  - ChefOrderAssignment links Order, User (chef), and KitchenStation
  - ChefProfile links User and optional KitchenStation
  - Notification links to User

```mermaid
graph LR
Orders["orders.js"] --> Notify["notify.js"]
Orders --> Prisma["Prisma Client"]
Kitchen["kitchen.js"] --> Prisma
Chefs["chefs.js"] --> Prisma
Dashboard["dashboard.js"] --> Reports["dashboardReports.js"]
Reports --> Prisma
Notifications["notifications.js"] --> Prisma
```

**Diagram sources**
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Performance Considerations
- Assignment status transitions compute average prep time incrementally to avoid full scans.
- Load calculation uses COUNT per station; ensure indexes on status and station_id for large datasets.
- Dashboard reports use raw SQL with GROUP BY and JOINs; keep date ranges bounded to reduce scan size.
- Notifications are fire-and-forget; failures are swallowed to prevent order creation rollback.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Common errors:
  - P2025 (not found): handled gracefully in routes; returns 404 or success with null data
  - P2003 (foreign key violation): returns 400 with descriptive messages
  - Missing RESEND_API_KEY: email sending is skipped without failing order creation
- Debugging tips:
  - Verify ChefProfile exists before status updates
  - Ensure station_id and chef_id exist when creating assignments
  - Check notification inbox for missing alerts
  - Use dashboard command hub to validate pipeline counts and revenue

**Section sources**
- [kitchen.js:15-27](file://biryanibox-backend/routes/kitchen.js#L15-L27)
- [kitchen.js:130-196](file://biryanibox-backend/routes/kitchen.js#L130-L196)
- [chefs.js:20-22](file://biryanibox-backend/routes/chefs.js#L20-L22)
- [notify.js:29-37](file://biryanibox-backend/utils/notify.js#L29-L37)

## Conclusion
The Chef Operations system integrates order creation, kitchen queue management, chef assignment, performance tracking, and reporting into a robust backend. While current workload distribution relies on manual assignment and station load metrics, the schema and endpoints provide a solid foundation for advanced algorithms such as skill-based routing and dynamic balancing. The notification system ensures timely awareness across roles, and dashboard reporting offers actionable insights for kitchen efficiency analysis.

[No sources needed since this section summarizes without analyzing specific files]