# Order Management System

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [kitchen.js](file://biryanibox-backend/routes/kitchen.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [spice.js](file://biryanibox-backend/utils/spice.js)
- [migration.sql](file://biryanibox-backend/prisma/migrations/20261204031223_order_special_instructions/migration.sql)
</cite>

## Update Summary
**Changes Made**
- Enhanced order creation with spice level selection and normalization
- Added special customer instructions support with sanitization
- Improved backend processing with instruction cleaning functions
- Enhanced financial reporting capabilities with cost of goods calculation
- Updated API schemas to include new fields for spice levels and instructions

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
This document explains the Order Management System used by Biryani Box. It covers the complete order lifecycle from creation to completion, including status transitions, role-based permissions, multi-role workflows, validation rules, customer contact handling, table assignment, waiter auto-assignment, delivery fee calculation, order types, financial reporting, real-time tracking, notifications, and inventory deduction. The system now includes enhanced spice level selection, special customer instructions support, improved backend processing with instruction sanitization, and comprehensive financial reporting capabilities. It also provides API examples and common use cases for customers, waiters, chefs, managers, and riders.

## Project Structure
The backend is organized into Express routes, Prisma data models, services, and utilities:
- Data model definitions live in the Prisma schema.
- Business logic is implemented in route handlers under `routes/`.
- Cross-cutting concerns such as notifications, pricing, and spice normalization are isolated in `utils/` and `services/`.
- Reporting queries are centralized in a dedicated service module.

```mermaid
graph TB
subgraph "API Layer"
ORDERS["orders.js"]
KITCHEN["kitchen.js"]
DELIVERIES["deliveries.js"]
CHECKOUT["checkout.js"]
end
subgraph "Domain Services"
PRICING["deliveryPricingService.js"]
REPORTS["dashboardReports.js"]
NOTIFY["notify.js"]
SPICE["spice.js"]
end
subgraph "Data Layer"
SCHEMA["schema.prisma"]
MIGRATION["migration.sql"]
end
ORDERS --> PRICING
ORDERS --> NOTIFY
ORDERS --> SPICE
CHECKOUT --> PRICING
CHECKOUT --> NOTIFY
DELIVERIES --> NOTIFY
KITCHEN --> SCHEMA
ORDERS --> SCHEMA
CHECKOUT --> SCHEMA
DELIVERIES --> SCHEMA
REPORTS --> SCHEMA
```

**Diagram sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [kitchen.js:1-8](file://biryanibox-backend/routes/kitchen.js#L1-L8)
- [deliveries.js:1-7](file://biryanibox-backend/routes/deliveries.js#L1-L7)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [dashboardReports.js:1-20](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L20)
- [notify.js:1-11](file://biryanibox-backend/utils/notify.js#L1-L11)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

**Section sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [kitchen.js:1-8](file://biryanibox-backend/routes/kitchen.js#L1-L8)
- [deliveries.js:1-7](file://biryanibox-backend/routes/deliveries.js#L1-L7)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [dashboardReports.js:1-20](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L20)
- [notify.js:1-11](file://biryanibox-backend/utils/notify.js#L1-L11)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

## Core Components
- Orders: creation, listing, tracking, status transitions, confirmations, ratings, financials, spice level selection, and special instructions.
- Kitchen: stations, assignments, shifts, leaderboards, and load metrics.
- Deliveries: geocoding, availability, acceptance, dispatch gating, location updates, and status sync.
- Checkout: cart validation, gift cards, coupons, dynamic delivery pricing, transactional order creation, stock deduction, loyalty, and delivery record creation.
- Reports: revenue, top dishes, staff performance, inventory alerts, and comprehensive financial analysis including cost of goods and profit margins.
- Pricing engine: distance resolution, time surcharges, surge, small-order fees, free-delivery thresholds.
- Spice normalization: intelligent spice level conversion from various input formats.
- Instruction sanitization: secure processing of customer special requests.
- Notifications: fire-and-forget writes with safe error swallowing.

**Section sources**
- [orders.js:83-105](file://biryanibox-backend/routes/orders.js#L83-L105)
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:800-1249](file://biryanibox-backend/routes/orders.js#L800-L1249)
- [kitchen.js:112-196](file://biryanibox-backend/routes/kitchen.js#L112-L196)
- [deliveries.js:47-403](file://biryanibox-backend/routes/deliveries.js#L47-L403)
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [deliveryPricingService.js:113-231](file://biryanibox-backend/services/deliveryPricingService.js#L113-L231)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [notify.js:39-64](file://biryanibox-backend/utils/notify.js#L39-L64)

## Architecture Overview
The system follows a layered architecture:
- API layer (Express routes) handles request validation, authorization, orchestration, and response shaping.
- Domain services encapsulate business logic such as pricing, reporting, and spice normalization.
- Data access uses Prisma against PostgreSQL; legacy Mongoose behavior is preserved via snake_case fields and string enums.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Orders as "Orders Route"
participant Spice as "Spice Normalizer"
participant Pricing as "Delivery Pricing Service"
participant DB as "PostgreSQL"
participant Notify as "Notification Utility"
Client->>Orders : POST /api/orders or /api/checkout
Orders->>Spice : normalizeSpiceWord(spiceness)
Spice-->>Orders : normalized spice level
Orders->>DB : Validate menu items, compute totals
alt Delivery order
Orders->>Pricing : calculateDeliveryPrice(address, subtotal)
Pricing-->>Orders : { deliveryFee, distanceKm }
end
Orders->>DB : Create Order + OrderItems with spiceness & special_instructions
Orders->>DB : Deduct ingredients via MenuRecipe
Orders->>Notify : notify chefs/managers/riders/waiters
Orders-->>Client : 201 Created with order and items
```

**Diagram sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:113-231](file://biryanibox-backend/services/deliveryPricingService.js#L113-L231)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [notify.js:39-64](file://biryanibox-backend/utils/notify.js#L39-L64)

## Detailed Component Analysis

### Order Lifecycle and Status Transitions
- Initial state: `pending`.
- Dine-in flow: `pending → start_cooking → completed_cooking → served → paid`.
- Delivery/pickup/takeaway flow: `pending → start_cooking → completed_cooking → dispatched → delivered → paid`.
- Cancellation is allowed from `pending` and `start_cooking`.
- Role permissions restrict who can set each status.

```mermaid
stateDiagram-v2
[*] --> pending
pending --> start_cooking : "chef/waiter"
start_cooking --> completed_cooking : "chef/waiter"
completed_cooking --> served : "waiter/manager/owner (dine-in)"
completed_cooking --> dispatched : "waiter/manager/owner (delivery/pickup/takeaway)"
served --> paid : "waiter/manager/owner/delivery"
dispatched --> delivered : "delivery"
delivered --> paid : "delivery"
pending --> cancelled : "manager/owner"
start_cooking --> cancelled : "manager/owner"
```

**Diagram sources**
- [orders.js:83-105](file://biryanibox-backend/routes/orders.js#L83-L105)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)

Key behaviors:
- Chef constraint: only one chef can accept an order at `start_cooking`.
- Waiter zone constraints: dine-in waiters can only serve/pay their assigned tables; delivery waiters handle delivery/pickup/takeaway orders.
- Rider constraints: riders can only mark `paid` on delivery/pickup/takeaway orders they are assigned to.
- Time stamps: cooking started/completed, served, paid timestamps are recorded automatically.
- Loyalty points: awarded when order is marked `paid`, plus bonus for higher totals.

**Section sources**
- [orders.js:83-105](file://biryanibox-backend/routes/orders.js#L83-L105)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)

### Enhanced Order Creation with Spice Level Selection and Special Instructions
**Updated** Enhanced order creation now supports spice level selection and special customer instructions with proper sanitization.

- Accepts signed-in customers, staff POS, and guest QR ordering.
- Validates required fields:
  - Customer name and phone required for guests and customers.
  - Optional email validated if provided.
  - Items must exist and be available.
  - Delivery address required for delivery orders.
  - Guests may only place dine-in orders via table QR.
- **New**: Spice level selection with intelligent normalization supporting multiple input formats (numeric 0-3, text "mild"/"medium"/"hot", and various synonyms).
- **New**: Special customer instructions support with sanitization to prevent XSS and ensure readability.
- Computes subtotal, applies gift card and coupon discounts, calculates delivery fee using the pricing engine, and determines final total.
- Resolves table number and auto-assigns waiter based on table mapping or delivery waiter selection.
- Creates order and order items, deducts ingredient stock through menu recipes, updates customer order count, and sends notifications.

```mermaid
flowchart TD
Start([Create Order]) --> ValidateContact["Validate contact fields"]
ValidateContact --> ValidateItems["Validate menu items and availability"]
ValidateItems --> NormalizeSpice["Normalize spice level"]
NormalizeSpice --> CleanInstructions["Clean special instructions"]
CleanInstructions --> ComputeSubtotal["Compute subtotal"]
ComputeSubtotal --> DeliveryCheck{"Is delivery?"}
DeliveryCheck --> |Yes| PriceEngine["Call pricing engine"]
DeliveryCheck --> |No| Discounts["Apply gift card and coupon"]
PriceEngine --> Discounts
Discounts --> ResolveTable["Resolve table number"]
ResolveTable --> AssignWaiter["Auto-assign waiter"]
AssignWaiter --> PersistOrder["Persist order with spiceness & instructions"]
PersistOrder --> DeductStock["Deduct ingredient stock"]
DeductStock --> NotifyAll["Notify chefs, managers, riders, waiters"]
NotifyAll --> End([Return created order])
```

**Diagram sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:113-231](file://biryanibox-backend/services/deliveryPricingService.js#L113-L231)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

Common validations and responses:
- Missing items or unavailable items return 400/404 with clear messages.
- Invalid email returns 400.
- Missing delivery address returns 400.
- Guest restrictions return 403.
- Pricing errors return 422 with descriptive message.

**Section sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

### Spice Level Selection and Normalization
**New** The system now supports flexible spice level selection with intelligent normalization.

- Supports numeric input (0-3) mapped to standard spice levels.
- Accepts text input ("mild", "medium", "hot") with synonym recognition.
- Handles edge cases like "no heat", "american", "plain" for zero spice.
- Defaults to "medium" for invalid or empty inputs.
- Maintains backward compatibility with existing numeric and text formats.

Supported spice levels:
- `none`: No spice (supports "no heat", "no", "zero", "american", "plain", "0")
- `mild`: Low spice (supports "low", "1")
- `medium`: Medium spice (default, supports "med", "2")
- `hot`: High spice (supports "high", "spicy", "extra hot", "3")

**Section sources**
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [orders.js:714-715](file://biryanibox-backend/routes/orders.js#L714-L715)

### Special Customer Instructions Support
**New** Customers can now provide special instructions that are sanitized and stored securely.

- Free-text field for customer requests ("no onions", "pack separately", etc.)
- Input sanitization removes excessive whitespace and limits length to 500 characters
- Prevents potential XSS attacks while preserving legitimate customer requests
- Instructions are shown verbatim to kitchen staff and waiters
- Stored in database as optional field with TEXT type

```mermaid
flowchart TD
Input(["Customer Instructions"]) --> Sanitize["Remove extra whitespace"]
Sanitize --> Trim["Trim to 500 chars"]
Trim --> Store["Store in database"]
Store --> Display["Display to kitchen/staff"]
```

**Diagram sources**
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)
- [orders.js:715](file://biryanibox-backend/routes/orders.js#L715)

**Section sources**
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)
- [orders.js:715](file://biryanibox-backend/routes/orders.js#L715)
- [schema.prisma:218-221](file://biryanibox-backend/prisma/schema.prisma#L218-L221)

### Order Types and Workflows
- Dine-in: immediate kitchen notification; table marked occupied on creation; served then paid; table released after payment when no active orders remain.
- Delivery: creates delivery record when cooking starts; rider accepts, waits for waiter dispatch, picks up, updates location, marks delivered and paid; order status synced accordingly.
- Pickup/Takeaway: similar to delivery but without rider involvement; waiter dispatches and serves; order moves to paid.

```mermaid
sequenceDiagram
participant Customer as "Customer"
participant Orders as "Orders Route"
participant Kitchen as "Kitchen Queue"
participant Waiter as "Waiter"
participant Rider as "Rider"
Customer->>Orders : Place order (delivery/pickup/takeaway)
Orders->>Kitchen : Notify chefs
Orders->>Orders : Create order + items
Orders->>Orders : Deduct stock
Orders->>Orders : Notify managers/riders/waiters
Note over Orders : For delivery, create delivery record when cooking starts
Kitchen->>Orders : start_cooking
Orders->>Orders : Create delivery record if missing
Orders->>Rider : Notify all riders
Rider->>Orders : Mark start_cooking (already done)
Waiter->>Orders : completed_cooking
Waiter->>Orders : dispatched
Rider->>Orders : picked_up/in_transit/delivered/paid
Orders->>Orders : Sync order status
```

**Diagram sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [deliveries.js:256-359](file://biryanibox-backend/routes/deliveries.js#L256-L359)

**Section sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [deliveries.js:256-359](file://biryanibox-backend/routes/deliveries.js#L256-L359)

### Real-Time Order Tracking
- Public tracker endpoint exposes minimal fields for guest tracking.
- Live endpoint returns active orders for a customer, including delivery records with rider location for delivery orders.
- Staff endpoints list orders filtered by role, table, chef, waiter, order type, and period.

```mermaid
sequenceDiagram
participant Customer as "Customer App"
participant Orders as "Orders Route"
participant DB as "PostgreSQL"
Customer->>Orders : GET /api/orders/live/ : customerId
Orders->>DB : Query active orders for customer
Orders->>DB : Include waiter/chef/servedBy
alt Delivery order
Orders->>DB : Fetch delivery record with rider location
end
Orders-->>Customer : { data, all }
```

**Diagram sources**
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [orders.js:436-501](file://biryanibox-backend/routes/orders.js#L436-L501)

**Section sources**
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [orders.js:436-501](file://biryanibox-backend/routes/orders.js#L436-L501)

### Notification System Integration
- Notifications are written via a utility that filters columns and swallows errors to avoid breaking primary operations.
- Notifications are sent to chefs, managers, owners, waiters, and riders at key lifecycle events: new order, cooking started, order ready, dispatched, delivered.

```mermaid
flowchart TD
Event(["Lifecycle Event"]) --> BuildPayload["Build notification payload"]
BuildPayload --> FilterColumns["Filter to valid columns"]
FilterColumns --> WriteDB["Write to notifications table"]
WriteDB --> Success{"Write succeeded?"}
Success --> |Yes| Done([Done])
Success --> |No| LogError["Log error and continue"]
```

**Diagram sources**
- [notify.js:39-64](file://biryanibox-backend/utils/notify.js#L39-L64)
- [orders.js:735-788](file://biryanibox-backend/routes/orders.js#L735-L788)
- [orders.js:1062-1128](file://biryanibox-backend/routes/orders.js#L1062-L1128)

**Section sources**
- [notify.js:39-64](file://biryanibox-backend/utils/notify.js#L39-L64)
- [orders.js:735-788](file://biryanibox-backend/routes/orders.js#L735-L788)
- [orders.js:1062-1128](file://biryanibox-backend/routes/orders.js#L1062-L1128)

### Inventory Deduction Mechanisms
- Ingredient stock is deducted per recipe line item during order creation and checkout.
- Deductions occur inside transactions where possible to ensure consistency.
- Stock checks are performed before checkout to prevent insufficient stock.

```mermaid
flowchart TD
Start([Order/Checkout]) --> LoadRecipes["Load menu recipes"]
LoadRecipes --> DeductStock["Decrement ingredient stock"]
DeductStock --> Commit["Commit transaction"]
Commit --> End([Success])
```

**Diagram sources**
- [orders.js:715-726](file://biryanibox-backend/routes/orders.js#L715-L726)
- [checkout.js:159-170](file://biryanibox-backend/routes/checkout.js#L159-L170)
- [checkout.js:233-244](file://biryanibox-backend/routes/checkout.js#L233-L244)

**Section sources**
- [orders.js:715-726](file://biryanibox-backend/routes/orders.js#L715-L726)
- [checkout.js:159-170](file://biryanibox-backend/routes/checkout.js#L159-L170)
- [checkout.js:233-244](file://biryanibox-backend/routes/checkout.js#L233-L244)

### Enhanced Financial Reporting Features
**Updated** Enhanced financial reporting now includes comprehensive cost of goods calculation and profit analysis.

- Revenue totals and charts grouped by hour/day/month.
- Top dishes and items by quantity and revenue.
- Staff performance for waiters and drivers.
- Inventory alerts for low stock menu items and ingredients.
- **Enhanced Financials**: revenue, cost of goods calculation, profit margin analysis, and breakeven insights.
- Cost of goods calculated by joining order items with menu recipes and ingredient costs.
- Profit margin computed as percentage of revenue minus cost of goods.

```mermaid
graph TB
A["Revenue Totals"] --> B["Revenue Chart"]
B --> C["Top Dishes"]
C --> D["Staff Performance"]
D --> E["Inventory Alerts"]
E --> F["Enhanced Financials"]
F --> G["Cost of Goods Calculation"]
G --> H["Profit Margin Analysis"]
H --> I["Breakeven Insights"]
```

**Diagram sources**
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)

**Section sources**
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)

### Delivery Fee Calculation
- Uses Google Distance Matrix API when configured; otherwise falls back to Haversine estimation with a road factor.
- Applies base price, distance charge, peak/late-night surcharges, surge multiplier, small-order fee, and free-delivery threshold.
- Returns structured breakdown and source of distance resolution.

```mermaid
flowchart TD
Start([Calculate Delivery Price]) --> ResolveDistance["Resolve distance (Google or estimated)"]
ResolveDistance --> CheckMax{"Within max km?"}
CheckMax --> |No| Error["Return error with distance"]
CheckMax --> |Yes| BaseCharge["Base + distance charge"]
BaseCharge --> TimeCharge["Peak/late-night surcharge"]
TimeCharge --> Surge["Surge multiplier"]
Surge --> SmallOrder["Small-order fee"]
SmallOrder --> FreeCheck{"Free delivery threshold?"}
FreeCheck --> |Yes| ZeroFee["Set fee to 0"]
FreeCheck --> |No| RoundFee["Round final fee"]
ZeroFee --> Return([Return pricing result])
RoundFee --> Return
```

**Diagram sources**
- [deliveryPricingService.js:113-231](file://biryanibox-backend/services/deliveryPricingService.js#L113-L231)

**Section sources**
- [deliveryPricingService.js:113-231](file://biryanibox-backend/services/deliveryPricingService.js#L113-L231)

### API Endpoints and Schemas

#### Orders
- Create order
  - Method: `POST /api/orders`
  - Auth: `protect`, `requireCheckIn`
  - Body includes: `items`, `table_number`, `order_type`, `payment_method`, `spiceness`, `special_instructions`, `delivery_address`, `delivery_notes`, `distance_km`, `knock_bell`, `pickup_extra_items`, `customer_name`, `customer_phone`, `customer_email`, discount fields.
  - Response: 201 with order and items.
- Guest order
  - Method: `POST /api/orders/guest`
  - Auth: `optionalProtect`
  - Same body as above; guest restrictions apply.
- Confirm order
  - Method: `PATCH /api/orders/:id/confirm`
  - Auth: `protect`, `requireCheckIn`, authorize owner/manager/waiter
  - Body: `action` (`accept` | `reject`)
- Update status
  - Method: `PATCH /api/orders/:id/status`
  - Auth: `protect`, `requireCheckIn`
  - Body: `status`
- Estimate prep time
  - Method: `PATCH /api/orders/:id/estimate`
  - Auth: `protect`, `requireCheckIn`
  - Body: `delta` or `minutes`
- Rating
  - Method: `PATCH /api/orders/:id/rating`
  - Auth: `protect`
  - Body: `rating`, `feedback`
- Delete
  - Method: `DELETE /api/orders/:id`
  - Auth: `protect`, authorize owner

**Section sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:800-866](file://biryanibox-backend/routes/orders.js#L800-L866)
- [orders.js:868-1249](file://biryanibox-backend/routes/orders.js#L868-L1249)

#### Kitchen
- Stations CRUD
  - Methods: `GET/POST /api/kitchen/stations`, `PUT /api/kitchen/stations/:id`, `PATCH /api/kitchen/stations/:id/assign`, `DELETE /api/kitchen/stations/:id`
  - Auth: `protect`, authorize owner/manager
- Queue
  - Method: `GET /api/kitchen/queue`
  - Auth: `protect`
- Assignments
  - Methods: `POST /api/kitchen/assignments`, `PATCH /api/kitchen/assignments/:id/status`, `PATCH /api/kitchen/assignments/:id/reassign`
  - Auth: `protect`, authorize owner/manager/waiter
- Shifts
  - Methods: `GET/POST /api/kitchen/shifts`, `PUT /api/kitchen/shifts/:id`, `DELETE /api/kitchen/shifts/:id`
  - Auth: `protect`, authorize owner/manager
- Leaderboard and load
  - Methods: `GET /api/kitchen/leaderboard`, `GET /api/kitchen/load`
  - Auth: `protect`, authorize owner/manager

**Section sources**
- [kitchen.js:40-110](file://biryanibox-backend/routes/kitchen.js#L40-L110)
- [kitchen.js:112-196](file://biryanibox-backend/routes/kitchen.js#L112-L196)
- [kitchen.js:198-286](file://biryanibox-backend/routes/kitchen.js#L198-L286)

#### Deliveries
- Geocode
  - Method: `GET /api/deliveries/geocode?q=ADDRESS`
  - Auth: `protect`
- Available deliveries
  - Method: `GET /api/deliveries/available`
  - Auth: `protect`
- Completed deliveries
  - Method: `GET /api/deliveries/completed`
  - Auth: `protect`
- My active
  - Method: `GET /api/deliveries/my-active`
  - Auth: `protect`
- My skipped
  - Method: `GET /api/deliveries/my-skipped`
  - Auth: `protect`, authorize delivery
- Stats
  - Method: `GET /api/deliveries/stats`
  - Auth: `protect`
- Live locations
  - Method: `GET /api/deliveries/live-locations`
  - Auth: `protect`, authorize owner/manager/waiter
- Location update
  - Method: `PATCH /api/deliveries/:id/location`
  - Auth: `protect`, authorize delivery
- Accept
  - Method: `POST /api/deliveries/:id/accept`
  - Auth: `protect`, authorize delivery
- Skip
  - Method: `POST /api/deliveries/:id/skip`
  - Auth: `protect`, authorize delivery
- Dispatch
  - Method: `PATCH /api/deliveries/:id/dispatch`
  - Auth: `protect`, authorize waiter/manager/owner
- Status
  - Method: `PATCH /api/deliveries/:id/status`
  - Auth: `protect`, authorize delivery/manager/owner/waiter
- List
  - Method: `GET /api/deliveries`
  - Auth: `protect`
- Create
  - Method: `POST /api/deliveries`
  - Auth: `protect`

**Section sources**
- [deliveries.js:47-403](file://biryanibox-backend/routes/deliveries.js#L47-L403)

#### Checkout
- Validate cart
  - Method: `POST /api/checkout/validate`
  - Auth: `protect`
- Invoice
  - Method: `GET /api/checkout/invoice/:orderId`
  - Auth: `protect`
- Checkout
  - Method: `POST /api/checkout`
  - Auth: `protect`
  - Body includes: `payment_method`, `gift_card_code`, `order_type`, `delivery_address`, `delivery_notes`, `knock_bell`, `pickup_extra_items`, `coupon_code`, `coupon_discount`

**Section sources**
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)

### Common Use Cases
- Customer places a dine-in order via table QR with spice preference; order is created, kitchen notified, table marked occupied.
- Customer places a delivery order with special instructions; pricing engine computes fee; delivery record created when cooking starts; rider accepts, waits for dispatch, delivers, and marks paid.
- Waiter confirms dine-in order, serves, and marks paid; table released after payment.
- Chef starts cooking, adjusts ETA, completes cooking; kitchen queue updates.
- Manager reviews enhanced financial reports with cost analysis; inventory alerts trigger reordering.

**Section sources**
- [orders.js:503-792](file://biryanibox-backend/routes/orders.js#L503-L792)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [deliveries.js:256-359](file://biryanibox-backend/routes/deliveries.js#L256-L359)
- [kitchen.js:112-196](file://biryanibox-backend/routes/kitchen.js#L112-L196)
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)

## Dependency Analysis
- Routes depend on Prisma client for data access.
- Orders route depends on pricing service, notification utility, and spice normalization.
- Checkout route depends on pricing service and notification utility.
- Deliveries route depends on notification utility.
- Reports service uses raw SQL queries bound safely via Prisma.

```mermaid
graph LR
ORDERS["orders.js"] --> PRISMA["Prisma Client"]
ORDERS --> PRICING["deliveryPricingService.js"]
ORDERS --> NOTIFY["notify.js"]
ORDERS --> SPICE["spice.js"]
CHECKOUT["checkout.js"] --> PRICING
CHECKOUT --> NOTIFY
DELIVERIES["deliveries.js"] --> NOTIFY
REPORTS["dashboardReports.js"] --> PRISMA
```

**Diagram sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [deliveries.js:1-7](file://biryanibox-backend/routes/deliveries.js#L1-L7)
- [dashboardReports.js:1-20](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L20)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [notify.js:1-11](file://biryanibox-backend/utils/notify.js#L1-L11)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

**Section sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [checkout.js:1-9](file://biryanibox-backend/routes/checkout.js#L1-L9)
- [deliveries.js:1-7](file://biryanibox-backend/routes/deliveries.js#L1-L7)
- [dashboardReports.js:1-20](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L20)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [notify.js:1-11](file://biryanibox-backend/utils/notify.js#L1-L11)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Performance Considerations
- Batch-fetch related data (e.g., delivery records for multiple orders) to reduce N+1 queries.
- Use Prisma transactions for atomicity during checkout.
- Raw SQL in reporting avoids complex aggregation limitations and improves query efficiency.
- Notification writes are fire-and-forget with error swallowing to prevent blocking critical flows.
- Dynamic delivery pricing caches configuration and uses efficient distance resolution strategies.
- Spice normalization is lightweight string processing with minimal overhead.
- Instruction sanitization uses efficient regex replacement and string slicing.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Order not found: Ensure order ID exists; endpoints return 404.
- Invalid status transition: Verify current status and allowed next statuses; endpoints return 400.
- Role permission denied: Check user role and authorized actions; endpoints return 403.
- Insufficient stock: Validate recipes and ingredient stock before checkout; endpoints return 400.
- Pricing engine error: Check environment variables and address validity; endpoints return 422.
- Duplicate delivery: Creating a delivery for an existing order returns 409.
- Spice level issues: Invalid spice levels default to "medium"; check normalization function.
- Special instructions: Long instructions are truncated to 500 characters; whitespace is normalized.

**Section sources**
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)
- [deliveries.js:380-403](file://biryanibox-backend/routes/deliveries.js#L380-L403)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Conclusion
The Order Management System provides a robust, role-aware workflow for managing orders across dine-in, delivery, pickup, and takeaway channels. It enforces strict status transitions, validates inputs, calculates dynamic delivery fees, tracks inventory, and supports comprehensive financial reporting. The enhanced features now include flexible spice level selection with intelligent normalization, secure special customer instructions support with sanitization, and improved financial reporting with cost of goods calculation. The modular design separates API concerns, domain services, and data access, enabling maintainability and scalability.

[No sources needed since this section summarizes without analyzing specific files]