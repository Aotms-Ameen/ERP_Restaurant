# Catering Management

<cite>
**Referenced Files in This Document**
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [server.js](file://biryanibox-backend/server.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [Catering.jsx](file://biryanibox-frontend/src/pages/Catering.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [DemoDataContext.jsx](file://biryanibox-frontend/src/context/DemoDataContext.jsx)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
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
This document explains the Catering Management System end-to-end: how customers submit catering requests, choose packages or build custom menus, receive quotations, and progress through a lifecycle from inquiry to event completion. It also covers automated reminders, kitchen coordination, and the management dashboard for tracking preparation status and coordinating staff.

## Project Structure
The catering feature spans three main layers:
- Frontend pages and services that collect event details, present menu options, and display quotes.
- Backend routes that persist orders, manage statuses, send emails, and trigger reminders.
- Database schema defining the data model for catering orders and related entities.

```mermaid
graph TB
subgraph "Frontend"
FC["Catering.jsx"]
FA["api.js (cateringAPI)"]
FD["DemoDataContext.jsx"]
end
subgraph "Backend"
RC["routes/catering.js"]
RS["server.js (reminder job)"]
RD["routes/dashboard.js"]
RK["routes/kitchen.js"]
RN["utils/notify.js"]
end
subgraph "Database"
SC["prisma/schema.prisma<br/>CateringOrder + related models"]
end
FC --> FA
FD --> FA
FA --> RC
RC --> SC
RS --> RC
RD --> SC
RK --> SC
RC --> RN
```

**Diagram sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [server.js:80-223](file://biryanibox-backend/server.js#L80-L223)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

**Section sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [server.js:80-223](file://biryanibox-backend/server.js#L80-L223)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

## Core Components
- Event booking form and menu builder: collects customer details, event date/time, guest count, and either selects a package or builds a custom menu.
- Quotation engine: computes an estimated quote based on package price per head or custom item pricing scaled by guest count.
- Order lifecycle endpoints: create, update, status transitions, quotation sending, and deletion with email notifications.
- Automated reminder system: background job and manual endpoint to notify staff and customers about upcoming events.
- Dashboard integration: lists catering orders, alerts for upcoming events, and supports status updates and cancellation flows.
- Kitchen coordination: stations, assignments, shifts, and performance metrics used to plan preparation and staffing.

**Section sources**
- [Catering.jsx:14-182](file://biryanibox-frontend/src/pages/Catering.jsx#L14-L182)
- [catering.js:19-435](file://biryanibox-backend/routes/catering.js#L19-L435)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [kitchen.js:40-286](file://biryanibox-backend/routes/kitchen.js#L40-L286)

## Architecture Overview
The catering workflow integrates frontend UI, backend REST APIs, database persistence, email notifications, and background jobs.

```mermaid
sequenceDiagram
participant Customer as "Customer"
participant FE as "Catering.jsx"
participant API as "api.js (cateringAPI)"
participant BE as "routes/catering.js"
participant DB as "Postgres (Prisma)"
participant Email as "Resend Email"
participant Notify as "notify.js"
participant Job as "server.js Reminder Job"
Customer->>FE : Fill event details + choose menu/package
FE->>API : POST /catering (create request)
API->>BE : Create order (status=pending)
BE->>DB : Insert catering_order
BE->>Notify : notifyMany(owner/manager)
BE->>Email : Send acknowledgement to customer
Note over BE,DB : Order persisted; managers notified
BE-->>FE : Created order (pending)
FE-->>Customer : Show confirmation
BE->>Job : Manual trigger via GET /send-reminders
Job->>DB : Find events tomorrow (pending/confirmed, not reminded)
Job->>Notify : notifyMany(staff)
Job->>Email : Email chefs, owners, managers, customer
Job->>DB : Mark reminder_24h_sent=true
```

**Diagram sources**
- [Catering.jsx:145-182](file://biryanibox-frontend/src/pages/Catering.jsx#L145-L182)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

## Detailed Component Analysis

### Event Booking Workflow
- Step 1 — Choose Menu:
  - Packages mode: select one of predefined packages with price per head and included items.
  - Custom mode: search/filter menu items, add servings, and compute a cost-per-serving estimate.
- Step 2 — Request Quote:
  - Collect customer name, email, phone, event type, event date, guest count, and notes.
  - Validate required fields and ensure at least one menu selection exists.
  - Compute estimated quote value and submit the request.

```mermaid
flowchart TD
Start([Start]) --> Mode{"Builder Mode"}
Mode --> |Packages| PickPkg["Select Package"]
Mode --> |Custom| AddItems["Add Items + Quantities"]
PickPkg --> Estimate["Estimate = price_per_head × guests"]
AddItems --> CostPerServing["Cost per serving = sum(item.price × qty) / total_qty"]
CostPerServing --> Estimate2["Estimate = cost_per_serving × guests"]
Estimate --> Form["Collect Event Details"]
Estimate2 --> Form
Form --> Validate["Validate Required Fields"]
Validate --> Submit["POST /catering"]
Submit --> End([Pending Order Created])
```

**Diagram sources**
- [Catering.jsx:14-182](file://biryanibox-frontend/src/pages/Catering.jsx#L14-L182)

**Section sources**
- [Catering.jsx:14-182](file://biryanibox-frontend/src/pages/Catering.jsx#L14-L182)

### Quotation Generation and Pricing Logic
- Package-based quote:
  - Estimated quote = package price per head × guest count.
- Custom menu quote:
  - Sum of selected items’ prices multiplied by their quantities gives total item cost.
  - Divide by total servings to get cost per serving.
  - Multiply cost per serving by guest count to derive estimated quote.
- The frontend sends quote_value along with the request; backend persists it and allows later updates.

```mermaid
flowchart TD
A["Selected Items + Guests"] --> B["Compute Total Servings"]
B --> C["Sum Item Costs (price × qty)"]
C --> D["Cost Per Serving = Total Cost / Total Servings"]
D --> E["Estimated Quote = Cost Per Serving × Guests"]
E --> F["Send quote_value with request"]
```

**Diagram sources**
- [Catering.jsx:118-136](file://biryanibox-frontend/src/pages/Catering.jsx#L118-L136)

**Section sources**
- [Catering.jsx:118-136](file://biryanibox-frontend/src/pages/Catering.jsx#L118-L136)
- [catering.js:28-42](file://biryanibox-backend/routes/catering.js#L28-L42)

### Catering Order Lifecycle
- States: pending → confirmed → cancelled/completed.
- Creation:
  - POST /catering creates a pending order and notifies owners/managers via in-app notifications and sends an acknowledgement email to the customer.
- Status transitions:
  - PATCH /catering/:id/status enforces that confirmation requires a quotation (total_price must exist).
  - Cancelling triggers a sorry email to the customer.
  - Completing triggers a thank-you email to the customer.
- Quotation sending:
  - PATCH /catering/:id/send-quotation updates total_price and optionally sets status, then emails the customer with the quote summary and optional message.
- Price updates:
  - PATCH /catering/:id/price updates total_price only.

```mermaid
stateDiagram-v2
[*] --> Pending
Pending --> Confirmed : "Quotation sent (total_price set)"
Pending --> Cancelled : "Cancel"
Confirmed --> Completed : "Event completed"
Confirmed --> Cancelled : "Cancel"
Cancelled --> [*]
Completed --> [*]
```

**Diagram sources**
- [catering.js:117-296](file://biryanibox-backend/routes/catering.js#L117-L296)

**Section sources**
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [catering.js:117-296](file://biryanibox-backend/routes/catering.js#L117-L296)

### Automated Reminder System
- Background job:
  - Runs every hour and once at startup.
  - Finds catering orders scheduled for tomorrow with status pending or confirmed and reminder_24h_sent=false.
  - Notifies owners, managers, and chefs via in-app notifications and emails.
  - Emails the customer with event details.
  - Marks reminder_24h_sent=true to prevent duplicate reminders.
- Manual trigger:
  - GET /catering/send-reminders performs the same logic on demand.

```mermaid
flowchart TD
S([Scheduler Tick]) --> Q["Query Tomorrow's Events<br/>status in {pending,confirmed}<br/>reminder_24h_sent=false"]
Q --> N["notifyMany(staff)"]
N --> E1["Email chefs"]
E1 --> E2["Email owners/managers"]
E2 --> E3["Email customer"]
E3 --> M["Mark reminder_24h_sent=true"]
M --> R([Done])
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### Integration with Kitchen Operations
- Stations:
  - CRUD for kitchen stations and assignment of chefs to stations.
- Assignments:
  - Queue view for queued/cooking assignments.
  - Create assignments linking orders to chefs/stations.
  - Update status to cooking/done; on done, compute prep time and update chef profile averages.
  - Reassign between chefs/stations.
- Shifts:
  - Manage chef shifts with dates and times.
- Performance:
  - Leaderboard and load metrics per station.

```mermaid
classDiagram
class KitchenStation {
+string id
+string name
+number capacity
+boolean is_active
}
class ChefProfile {
+string id
+string user_id
+string specialization
+number experience_years
+string status
+number orders_completed
+number avg_prep_time_mins
}
class ChefOrderAssignment {
+string id
+string order_id
+string chef_id
+string station_id
+string status
+datetime assigned_at
+datetime started_at
+datetime completed_at
}
KitchenStation "1" o-- "*" ChefOrderAssignment : "hosts"
ChefProfile "1" o-- "*" ChefOrderAssignment : "performs"
```

**Diagram sources**
- [kitchen.js:40-286](file://biryanibox-backend/routes/kitchen.js#L40-L286)
- [schema.prisma:757-800](file://biryanibox-backend/prisma/schema.prisma#L757-L800)

**Section sources**
- [kitchen.js:40-286](file://biryanibox-backend/routes/kitchen.js#L40-L286)

### Catering Dashboard and Management
- Command Hub:
  - Aggregates revenue, pipeline stats, top dishes, and calendar orders.
- Catering list:
  - Fetches all catering orders (owner/manager only).
  - Auto-refreshes periodically.
  - Alerts when events are within 48 hours.
- Status operations:
  - Enforce quotation before confirming.
  - Confirm cancellation flow with confirmation prompt.

```mermaid
sequenceDiagram
participant Admin as "Dashboard"
participant API as "api.js (cateringAPI)"
participant BE as "routes/catering.js"
participant DB as "Postgres"
Admin->>API : GET /catering
API->>BE : List orders (protect + authorize)
BE->>DB : Query catering_orders
DB-->>BE : Orders
BE-->>Admin : Orders list
Admin->>API : PATCH /catering/ : id/status
API->>BE : Update status
BE->>DB : Persist status change
BE-->>Admin : Updated order
```

**Diagram sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [catering.js:47-67](file://biryanibox-backend/routes/catering.js#L47-L67)
- [catering.js:131-229](file://biryanibox-backend/routes/catering.js#L131-L229)

**Section sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [DemoDataContext.jsx:13-39](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L13-L39)

### API Endpoints Summary
- Create catering request:
  - POST /api/catering
- Get all catering orders:
  - GET /api/catering
- Get single order:
  - GET /api/catering/:id
- Update order:
  - PUT /api/catering/:id
- Update status:
  - PATCH /api/catering/:id/status
- Send quotation:
  - PATCH /api/catering/:id/send-quotation
- Update price:
  - PATCH /api/catering/:id/price
- Delete order:
  - DELETE /api/catering/:id
- Send reminders:
  - GET /api/catering/send-reminders

**Section sources**
- [catering.js:47-435](file://biryanibox-backend/routes/catering.js#L47-L435)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)

## Dependency Analysis
- Frontend dependencies:
  - Catering.jsx depends on api.js for menu and catering endpoints.
  - DemoDataContext.jsx fetches reservations and catering orders and exposes addCateringOrder.
- Backend dependencies:
  - catering.js uses Prisma client, auth middleware, serialize utils, notify utility, and Resend email service.
  - server.js starts background reminder job using Prisma and notify utility.
  - dashboard.js aggregates reports and queries Postgres tables.
  - kitchen.js manages stations, assignments, shifts, and performance metrics.
- Data model dependencies:
  - CateringOrder references users indirectly via notifications and email addresses.
  - Related models include MenuItem, Ingredient, MenuRecipe, User, Notification, ChefProfile, ChefOrderAssignment, KitchenStation.

```mermaid
graph LR
FE["Catering.jsx"] --> SVC["api.js"]
SVC --> RT["routes/catering.js"]
RT --> PR["Prisma Client"]
RT --> EM["Resend Email"]
RT --> NT["notify.js"]
SJ["server.js"] --> RT
SJ --> PR
DJ["routes/dashboard.js"] --> PR
KJ["routes/kitchen.js"] --> PR
PR --> DB["Postgres"]
```

**Diagram sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [server.js:80-223](file://biryanibox-backend/server.js#L80-L223)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [server.js:80-223](file://biryanibox-backend/server.js#L80-L223)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [kitchen.js:1-286](file://biryanibox-backend/routes/kitchen.js#L1-L286)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Performance Considerations
- Menu auto-refresh:
  - The catering page refreshes menu data silently every minute to keep selections current without blocking UI.
- Dashboard auto-refresh:
  - The dashboard loads catering orders and refreshes every 30 seconds to reflect status changes promptly.
- Background jobs:
  - Reminder job runs hourly and at startup to avoid missing upcoming events.
- Database indexing:
  - Indices on status and event_date improve query performance for listing and reminders.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Cannot confirm without quotation:
  - The backend enforces that total_price must be set before confirming. Ensure send-quotation is called first.
- Duplicate reminders:
  - The reminder_24h_sent flag prevents re-sending reminders for the same event.
- Missing emails:
  - If RESEND_API_KEY is not configured, emails are logged instead of sent. Check environment configuration.
- Not found errors:
  - Prisma throws P2025 for missing records; routes return 404 with clear messages.
- CORS issues:
  - Ensure the frontend origin is listed in allowed origins in server.js.

**Section sources**
- [catering.js:131-143](file://biryanibox-backend/routes/catering.js#L131-L143)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)

## Conclusion
The Catering Management System provides a robust workflow for event booking, menu customization, quotation generation, and lifecycle management. Automated reminders and integrated kitchen operations ensure timely preparation and coordination. The dashboard offers visibility into orders, upcoming events, and operational metrics, while the API surface supports secure, role-based access for all stakeholders.