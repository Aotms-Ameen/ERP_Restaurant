# Staff Management

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [chefs.js](file://biryanibox-backend/routes/chefs.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [shifts.js](file://biryanibox-backend/routes/shifts.js)
- [leaves.js](file://biryanibox-backend/routes/leaves.js)
- [Announcements.js](file://biryanibox-backend/routes/Announcements.js)
- [Budget.js](file://biryanibox-backend/routes/Budget.js)
- [Waste.js](file://biryanibox-backend/routes/Waste.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
- [migrate-mongo.js](file://biryanibox-backend/scripts/archive/migrate-mongo.js)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Data Models](#core-data-models)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Model Analysis](#detailed-model-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction
This document explains the staff management data model and its supporting workflows. It focuses on how chef profiles, order assignments, shifts, stations, attendance logs, leave requests, announcements, budget entries, waste logs, and delivery pricing interact to support kitchen operations, scheduling, HR compliance, financial reporting, sustainability tracking, and performance analytics.

The models are defined in the Prisma schema and accessed through Express routes that enforce authorization, validate inputs, maintain referential integrity, and expose APIs for the frontend and backend services.

## Project Structure
The relevant implementation lives under `biryanibox-backend`:
- Database schema: `prisma/schema.prisma`
- API routes: `routes/chefs.js`, `routes/kitchen.js`, `routes/shifts.js`, `routes/leaves.js`, `routes/Announcements.js`, `routes/Budget.js`, `routes/Waste.js`, `routes/deliveryPricing.js`
- Legacy migration helpers: `scripts/archive/migrate-mongo.js`

```mermaid
graph TB
subgraph "Backend Routes"
R1["chefs.js"]
R2["kitchen.js"]
R3["shifts.js"]
R4["leaves.js"]
R5["Announcements.js"]
R6["Budget.js"]
R7["Waste.js"]
R8["deliveryPricing.js"]
end
subgraph "Data Layer"
S["schema.prisma"]
end
R1 --> S
R2 --> S
R3 --> S
R4 --> S
R5 --> S
R6 --> S
R7 --> S
R8 --> S
```

**Diagram sources**
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [Announcements.js:1-282](file://biryanibox-backend/routes/Announcements.js#L1-L282)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [schema.prisma:757-1048](file://biryanibox-backend/prisma/schema.prisma#L757-L1048)

**Section sources**
- [schema.prisma:757-1048](file://biryanibox-backend/prisma/schema.prisma#L757-L1048)
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [Announcements.js:1-282](file://biryanibox-backend/routes/Announcements.js#L1-L282)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)

## Core Data Models
The following entities form the staff management domain:
- ChefProfile
- ChefOrderAssignment
- ChefShift
- KitchenStation
- ShiftLog
- Leave
- Announcement
- BudgetEntry
- WasteLog
- DeliveryPricing

These models connect to User, Order, MenuItem, Ingredient, and Notification where applicable. They provide specialization tracking, station assignment, order queueing, shift check-in/out, leave approval, announcements, budget categorization, waste logging, and delivery pricing configuration.

```mermaid
erDiagram
USER {
string id
string name
string role
boolean is_checked_in
datetime last_checkin_at
datetime last_checkout_at
}
CHEF_PROFILE {
string id
string user_id
string specialization
string station_id
int experience_years
string status
int orders_completed
float avg_prep_time_mins
float rating
}
KITCHEN_STATION {
string id
string name
text[] handles_categories
int capacity
boolean is_active
}
CHEF_ORDER_ASSIGNMENT {
string id
string order_id
string chef_id
string station_id
string status
datetime assigned_at
datetime started_at
datetime completed_at
}
CHEF_SHIFT {
string id
string chef_id
datetime date
string start_time
string end_time
string station_id
string notes
}
SHIFT_LOG {
string id
string user_id
string role
datetime check_in
datetime check_out
string date
int duration_minutes
string status
}
LEAVE {
string id
string user_id
string role
string leave_type
datetime from_date
datetime to_date
int days
string reason
string status
string approved_by
datetime approved_at
string remarks
}
ANNOUNCEMENT {
string id
string title
string message
string priority
text[] target_roles
boolean is_active
string created_by
datetime scheduled_date
boolean is_scheduled
boolean is_festival
string festival_name
boolean has_offer
float offer_discount
string offer_scope
text[] offer_items
}
BUDGET_ENTRY {
string id
string title
float amount
string category
string entry_type
string period
datetime date
string created_by
string notes
}
WASTE_LOG {
string id
string ingredient_id
string menu_item_id
string item_type
string item_name
float quantity_wasted
string unit
float unit_cost_at_time
float total_loss
string reason
string notes
string logged_by
}
DELIVERY_PRICING {
string id
string name
boolean is_active
float base_price
float base_km
float per_km_rate
float max_delivery_km
float peak_hour_charge
jsonb peak_hours
float late_night_charge
int late_night_start
int late_night_end
float small_order_fee
float small_order_threshold
float free_delivery_threshold
float surge_multiplier
boolean surge_active
}
ORDER {
string id
string order_number
string customer_id
string waiter_id
string chef_id
string station_id
string status
}
MENU_ITEM {
string id
string name
float price
}
INGREDIENT {
string id
string name
string unit
}
USER ||--o| CHEF_PROFILE : "has profile"
USER ||--o{ CHEF_ORDER_ASSIGNMENT : "assigned as chef"
USER ||--o{ CHEF_SHIFT : "scheduled"
USER ||--o{ SHIFT_LOG : "checked in/out"
USER ||--o{ LEAVE : "requested"
USER ||--o{ ANNOUNCEMENT : "created"
USER ||--o{ BUDGET_ENTRY : "created"
USER ||--o{ WASTE_LOG : "logged by"
KITCHEN_STATION ||--o{ CHEF_PROFILE : "assigned"
KITCHEN_STATION ||--o{ CHEF_ORDER_ASSIGNMENT : "used by"
KITCHEN_STATION ||--o{ CHEF_SHIFT : "used by"
ORDER ||--o{ CHEF_ORDER_ASSIGNMENT : "queued/cooking/done"
MENU_ITEM ||--o{ WASTE_LOG : "wasted"
INGREDIENT ||--o{ WASTE_LOG : "wasted"
```

**Diagram sources**
- [schema.prisma:757-1048](file://biryanibox-backend/prisma/schema.prisma#L757-L1048)

**Section sources**
- [schema.prisma:757-1048](file://biryanibox-backend/prisma/schema.prisma#L757-L1048)

## Architecture Overview
The staff management system follows a layered architecture:
- API layer: Express routes handle authentication, authorization, input validation, and response serialization.
- Service layer: Business logic such as delivery pricing calculation and notification dispatch.
- Data layer: Prisma client queries against PostgreSQL tables generated from the schema.

```mermaid
sequenceDiagram
participant Client as "Frontend / Admin UI"
participant Route as "Express Route"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
Client->>Route : "HTTP request (e.g., create assignment)"
Route->>Route : "protect + authorize"
Route->>Prisma : "create/update/query"
Prisma->>DB : "SQL statement"
DB-->>Prisma : "Result rows"
Prisma-->>Route : "Model instances"
Route->>Route : "foldRelations + withId"
Route-->>Client : "JSON response"
```

**Diagram sources**
- [chefs.js:1-206](file://biryanibox-backend/routes/chefs.js#L1-L206)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [leaves.js:1-138](file://biryanibox-backend/routes/leaves.js#L1-L138)
- [Announcements.js:1-282](file://biryanibox-backend/routes/Announcements.js#L1-L282)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)

## Detailed Model Analysis

### ChefProfile
ChefProfile tracks chef identity, specialization, station assignment, and performance metrics. It links to User and optionally to KitchenStation. Performance fields include orders completed, average prep time, and rating.

Key behaviors:
- Specialization and station assignment are stored directly on the profile.
- Status supports active, off-duty, and on-break states.
- Performance counters are updated when assignments complete.

```mermaid
classDiagram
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
class User {
+string id
+string name
+string role
}
class KitchenStation {
+string id
+string name
+int capacity
+boolean is_active
}
ChefProfile --> User : "user_id"
ChefProfile --> KitchenStation : "station_id"
```

**Diagram sources**
- [schema.prisma:757-779](file://biryanibox-backend/prisma/schema.prisma#L757-L779)

Operational endpoints:
- Create, update, delete, and list chef profiles.
- Update chef status.
- Retrieve chef queue and performance summary.

**Section sources**
- [schema.prisma:757-779](file://biryanibox-backend/prisma/schema.prisma#L757-L779)
- [chefs.js:23-138](file://biryanibox-backend/routes/chefs.js#L23-L138)
- [chefs.js:156-203](file://biryanibox-backend/routes/chefs.js#L156-L203)

### ChefOrderAssignment
ChefOrderAssignment represents an order’s journey through the kitchen workflow. It connects Order, User (chef), and optionally KitchenStation. The status transitions are queued → cooking → done, with timestamps for assignment, start, and completion.

Key behaviors:
- Queued state holds the order until a chef begins work.
- Cooking sets started_at and updates the chef’s average prep time upon completion.
- Done sets completed_at and increments orders_completed.

```mermaid
flowchart TD
Start(["Create Assignment"]) --> Queued["Status = queued"]
Queued --> Assign["Assign to chef/station"]
Assign --> Cooking{"Start cooking?"}
Cooking --> |Yes| SetStarted["Set started_at"]
SetStarted --> Cooking
Cooking --> |No| Queued
Cooking --> |Done| SetCompleted["Set completed_at"]
SetCompleted --> UpdateMetrics["Update chef metrics"]
UpdateMetrics --> End(["Assignment done"])
```

**Diagram sources**
- [schema.prisma:781-803](file://biryanibox-backend/prisma/schema.prisma#L781-L803)
- [kitchen.js:129-196](file://biryanibox-backend/routes/kitchen.js#L129-L196)

Operational endpoints:
- List queue (queued/cooking).
- Create assignment.
- Update status with timestamp handling.
- Reassign to another chef or station.

**Section sources**
- [schema.prisma:781-803](file://biryanibox-backend/prisma/schema.prisma#L781-L803)
- [kitchen.js:114-196](file://biryanibox-backend/routes/kitchen.js#L114-L196)

### ChefShift
ChefShift records planned shifts for chefs, including date, start/end times, optional station, and notes. It links to User and optionally to KitchenStation.

Key behaviors:
- Supports scheduling across dates and stations.
- Used by managers to plan staffing and by chefs to view their schedule.

**Section sources**
- [schema.prisma:805-821](file://biryanibox-backend/prisma/schema.prisma#L805-L821)
- [kitchen.js:200-251](file://biryanibox-backend/routes/kitchen.js#L200-L251)

### KitchenStation
KitchenStation defines a physical or logical station with a name, supported categories, capacity, and active flag. It participates in order routing and workload balancing.

Key behaviors:
- Station capacity limits active queued/cooking assignments.
- Load endpoint computes active orders vs capacity.
- Chef can be assigned to a station; assignments inherit station context.

```mermaid
classDiagram
class KitchenStation {
+string id
+string name
+text[] handles_categories
+int capacity
+boolean is_active
}
class ChefProfile {
+string station_id
}
class ChefOrderAssignment {
+string station_id
}
class ChefShift {
+string station_id
}
KitchenStation <|-- ChefProfile : "assigned via station_id"
KitchenStation <|-- ChefOrderAssignment : "used via station_id"
KitchenStation <|-- ChefShift : "used via station_id"
```

**Diagram sources**
- [schema.prisma:823-837](file://biryanibox-backend/prisma/schema.prisma#L823-L837)

Operational endpoints:
- List stations.
- Get station details with assigned chef.
- Create/update/deactivate station.
- Assign chef to station.
- Compute load percent per station.

**Section sources**
- [schema.prisma:823-837](file://biryanibox-backend/prisma/schema.prisma#L823-L837)
- [kitchen.js:42-110](file://biryanibox-backend/routes/kitchen.js#L42-L110)
- [kitchen.js:270-283](file://biryanibox-backend/routes/kitchen.js#L270-L283)

### ShiftLog
ShiftLog tracks actual check-in/check-out events, duration, and attendance status. It links to User and includes role, date, and notes.

Key behaviors:
- Check-in creates an active shift and syncs the user’s checked-in flag.
- Checkout calculates duration, marks shift completed, and clears the user’s checked-in flag.
- Active shifts endpoint lists currently checked-in staff.

```mermaid
sequenceDiagram
participant Staff as "Staff Member"
participant ShiftsRoute as "shifts.js"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
Staff->>ShiftsRoute : "POST /checkin"
ShiftsRoute->>Prisma : "find active shift"
alt "Active shift exists"
Prisma-->>ShiftsRoute : "existing shift"
ShiftsRoute->>Prisma : "update user.is_checked_in"
else "No active shift"
Prisma->>DB : "insert ShiftLog"
DB-->>Prisma : "new row"
Prisma-->>ShiftsRoute : "shift"
ShiftsRoute->>Prisma : "update user.is_checked_in"
end
ShiftsRoute-->>Staff : "success"
```

**Diagram sources**
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)

Operational endpoints:
- List shifts with filters (date, role, period).
- Active shifts listing.
- Check-in and checkout flows.
- My-active shift retrieval.
- Manual shift creation and deletion.

**Section sources**
- [schema.prisma:839-863](file://biryanibox-backend/prisma/schema.prisma#L839-L863)
- [shifts.js:30-161](file://biryanibox-backend/routes/shifts.js#L30-L161)
- [shifts.js:179-232](file://biryanibox-backend/routes/shifts.js#L179-L232)

### Leave
Leave manages leave requests with approval chains and HR compliance. It stores requester info, leave type, date range, days, reason, status, approver, and remarks.

Key behaviors:
- Requesters can apply for leave; managers and owners approve/reject.
- Permission checks ensure only authorized roles approve specific roles.
- Deletion allowed only for pending leaves unless owner.

```mermaid
stateDiagram-v2
[*] --> Pending
Pending --> Approved : "manager/owner approves"
Pending --> Rejected : "manager/owner rejects"
Approved --> [*]
Rejected --> [*]
```

**Diagram sources**
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)

Operational endpoints:
- Apply for leave.
- List leaves with role-based visibility.
- Approve/reject with remarks.
- Delete pending leave.

**Section sources**
- [schema.prisma:865-894](file://biryanibox-backend/prisma/schema.prisma#L865-L894)
- [leaves.js:15-76](file://biryanibox-backend/routes/leaves.js#L15-L76)
- [leaves.js:78-135](file://biryanibox-backend/routes/leaves.js#L78-L135)

### Announcement
Announcement supports targeted messaging, scheduling, festivals, and offers. It includes priority, target roles, active flag, creator, and optional offer details.

Key behaviors:
- Public route shows active announcements filtered by role and schedule.
- Owner/manager can create, update, and delete announcements.
- Non-scheduled announcements trigger notifications and optional bulk emails.

**Section sources**
- [schema.prisma:896-932](file://biryanibox-backend/prisma/schema.prisma#L896-L932)
- [Announcements.js:93-134](file://biryanibox-backend/routes/Announcements.js#L93-L134)
- [Announcements.js:136-280](file://biryanibox-backend/routes/Announcements.js#L136-L280)

### BudgetEntry
BudgetEntry tracks expenses and income with categorization and periodicity. It supports filtering by period, entry type, and date range, plus bulk import.

Key behaviors:
- Category enum-like values: rent, salary, utilities, supplies, marketing, maintenance, equipment, other.
- Entry type distinguishes expense vs income.
- Summary endpoint aggregates totals for finance center.

**Section sources**
- [schema.prisma:953-978](file://biryanibox-backend/prisma/schema.prisma#L953-L978)
- [Budget.js:31-63](file://biryanibox-backend/routes/Budget.js#L31-L63)
- [Budget.js:65-160](file://biryanibox-backend/routes/Budget.js#L65-L160)

### WasteLog
WasteLog records ingredient or menu item waste with quantity, unit cost at time, total loss, reason, and logger. It supports filtering by reason, item type, and date range.

Key behaviors:
- Validates numeric quantities and unit costs before insert.
- Computes total loss from unit cost and quantity.
- Optional references to ingredient/menu item and logged-by user.

**Section sources**
- [schema.prisma:980-1010](file://biryanibox-backend/prisma/schema.prisma#L980-L1010)
- [Waste.js:27-84](file://biryanibox-backend/routes/Waste.js#L27-L84)
- [Waste.js:86-93](file://biryanibox-backend/routes/Waste.js#L86-L93)

### DeliveryPricing
DeliveryPricing configures delivery fees, surcharges, thresholds, and surge pricing. It provides calculation and configuration endpoints.

Key behaviors:
- Base price, per-km rate, peak hours, late-night charges, small-order fee, free-delivery threshold.
- JSONB peak_hours array preserves legacy Mongo structure.
- Service layer calculates fees based on destination, order value, and time.

**Section sources**
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [deliveryPricing.js:39-90](file://biryanibox-backend/routes/deliveryPricing.js#L39-L90)

## Dependency Analysis
The models depend on each other and on core entities:
- ChefProfile depends on User and optionally KitchenStation.
- ChefOrderAssignment depends on Order, User (chef), and optionally KitchenStation.
- ChefShift depends on User and optionally KitchenStation.
- ShiftLog depends on User.
- Leave depends on User (requester) and User (approver).
- Announcement depends on User (creator).
- BudgetEntry depends on User (creator).
- WasteLog depends on Ingredient, MenuItem, and User (logger).
- DeliveryPricing is standalone configuration.

```mermaid
graph LR
User --> ChefProfile
User --> ChefOrderAssignment
User --> ChefShift
User --> ShiftLog
User --> Leave
User --> Announcement
User --> BudgetEntry
User --> WasteLog
KitchenStation --> ChefProfile
KitchenStation --> ChefOrderAssignment
KitchenStation --> ChefShift
Order --> ChefOrderAssignment
MenuItem --> WasteLog
Ingredient --> WasteLog
```

**Diagram sources**
- [schema.prisma:757-1048](file://biryanibox-backend/prisma/schema.prisma#L757-L1048)

**Section sources**
- [schema.prisma:757-1048](file://biryanibox-backend/prisma/schema.prisma#L757-L1048)

## Performance Considerations
- Indexes:
  - ChefOrderAssignment indexes optimize lookups by order+chef and chef+status.
  - ShiftLog indexes optimize queries by user+status.
  - BudgetEntry indexes optimize by date and entry_type.
  - WasteLog indexes optimize by item_type and created_at.
- Filtering:
  - Queue endpoints filter by status to reduce payload size.
  - Budget and Waste endpoints support date ranges and categorical filters.
- Aggregations:
  - Leaderboard sorts by orders_completed and avg_prep_time_mins.
  - Load endpoint counts active assignments per station and computes load percentage.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Foreign key errors:
  - P2003 indicates invalid references; routes return clear messages for missing order, chef, station, or user.
- Not found errors:
  - P2025 indicates missing rows; routes map this to 404 responses.
- Validation errors:
  - Numeric fields require valid numbers; routes reject NaN and return 400.
- Idempotency:
  - Check-in is idempotent; existing active shifts update the user flag instead of duplicating.
- Deletion behavior:
  - deleteMany is used to mirror legacy no-op behavior for stale ids.

**Section sources**
- [kitchen.js:16-20](file://biryanibox-backend/routes/kitchen.js#L16-L20)
- [kitchen.js:140-196](file://biryanibox-backend/routes/kitchen.js#L140-L196)
- [shifts.js:87-114](file://biryanibox-backend/routes/shifts.js#L87-L114)
- [shifts.js:116-153](file://biryanibox-backend/routes/shifts.js#L116-L153)
- [leaves.js:78-120](file://biryanibox-backend/routes/leaves.js#L78-L120)
- [Budget.js:75-100](file://biryanibox-backend/routes/Budget.js#L75-L100)
- [Waste.js:51-84](file://biryanibox-backend/routes/Waste.js#L51-L84)

## Conclusion
The staff management data model provides a robust foundation for kitchen operations, scheduling, HR compliance, financial reporting, sustainability tracking, and performance analytics. ChefProfile captures specialization and metrics; ChefOrderAssignment drives the kitchen workflow; ChefShift and ShiftLog manage planning and attendance; KitchenStation enables routing and load balancing; Leave enforces approval chains; Announcement supports communication; BudgetEntry and WasteLog enable financial and sustainability insights; DeliveryPricing configures logistics costs. Together, these interconnected models support efficient staff scheduling and actionable performance analytics.

[No sources needed since this section summarizes without analyzing specific files]