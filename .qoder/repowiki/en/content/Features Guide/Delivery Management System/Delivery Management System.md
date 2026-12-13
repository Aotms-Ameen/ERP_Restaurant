# Delivery Management System

<cite>
**Referenced Files in This Document**
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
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
The Delivery Management System provides end-to-end delivery operations for the restaurant platform. It supports driver assignment, real-time tracking, address geocoding, a dynamic pricing engine, and a driver-facing dashboard. The system integrates with orders, users, and notifications to coordinate dispatch, pickup, transit, delivery confirmation, and payment collection.

Key capabilities:
- Driver assignment workflow with accept/skip/dispatch gates
- Real-time location updates and live map integration
- Address management via server-side geocoding proxy
- Dynamic delivery pricing based on distance, time windows, order value, and surge rules
- Full delivery lifecycle from pending to paid
- Driver dashboard with tabs for available, active, history, skipped, and stats
- Notifications for owners, managers, waiters, and drivers

## Project Structure
The delivery subsystem spans backend routes, a pricing service, database schema models, notification utilities, and a React frontend dashboard.

```mermaid
graph TB
subgraph "Frontend"
DDX["DeliveryDashboard.jsx"]
APIJS["services/api.js"]
end
subgraph "Backend"
DEL["routes/deliveries.js"]
PRICEROUTE["routes/deliveryPricing.js"]
PRICESVC["services/deliveryPricingService.js"]
NOTIFY["utils/notify.js"]
SCHEMA["prisma/schema.prisma"]
end
DDX --> APIJS
APIJS --> DEL
APIJS --> PRICEROUTE
PRICEROUTE --> PRICESVC
DEL --> NOTIFY
DEL --> SCHEMA
PRICEROUTE --> SCHEMA
PRICESVC --> SCHEMA
```

**Diagram sources**
- [DeliveryDashboard.jsx:1-10](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L10)
- [api.js:444-457](file://biryanibox-frontend/src/services/api.js#L444-L457)
- [deliveries.js:1-10](file://biryanibox-backend/routes/deliveries.js#L1-L10)
- [deliveryPricing.js:1-10](file://biryanibox-backend/routes/deliveryPricing.js#L1-L10)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [notify.js:1-10](file://biryanibox-backend/utils/notify.js#L1-L10)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [schema.prisma:1012-1047](file://biryanibox-backend/prisma/schema.prisma#L1012-L1047)

**Section sources**
- [DeliveryDashboard.jsx:1-10](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L10)
- [deliveries.js:1-10](file://biryanibox-backend/routes/deliveries.js#L1-L10)
- [deliveryPricing.js:1-10](file://biryanibox-backend/routes/deliveryPricing.js#L1-L10)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [notify.js:1-10](file://biryanibox-backend/utils/notify.js#L1-L10)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [schema.prisma:1012-1047](file://biryanibox-backend/prisma/schema.prisma#L1012-L1047)

## Core Components
- Delivery routes: manage deliveries, driver acceptance, skip, dispatch, status transitions, live locations, and statistics.
- Pricing route and service: calculate fees using Google Distance Matrix or Haversine fallback, apply base price, per-km charge, peak/late-night surcharges, small-order fee, free-delivery threshold, and optional surge multiplier.
- Database models: Delivery, Order, User, Notification, DeliveryPricing.
- Frontend dashboard: tabs for available, active, history, skipped, and stats; includes map, notifications, and step-by-step actions.

**Section sources**
- [deliveries.js:69-153](file://biryanibox-backend/routes/deliveries.js#L69-L153)
- [deliveryPricing.js:39-90](file://biryanibox-backend/routes/deliveryPricing.js#L39-L90)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [schema.prisma:1012-1047](file://biryanibox-backend/prisma/schema.prisma#L1012-L1047)
- [DeliveryDashboard.jsx:567-987](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L987)

## Architecture Overview
The system uses Express routes to expose REST endpoints. Drivers interact through the frontend dashboard that calls these endpoints. The pricing service computes fees and returns structured results. Notifications are written asynchronously without blocking core flows.

```mermaid
sequenceDiagram
participant Rider as "Rider App"
participant FE as "DeliveryDashboard.jsx"
participant BE as "deliveries.js"
participant PR as "deliveryPricing.js"
participant SVC as "deliveryPricingService.js"
participant DB as "Prisma (Postgres)"
participant NTF as "notify.js"
Rider->>FE : Open Dashboard
FE->>BE : GET /api/deliveries/available
BE->>DB : Query deliveries + order summary
DB-->>BE : Rows
BE-->>FE : Available deliveries
Rider->>FE : Accept delivery
FE->>BE : POST / : id/accept
BE->>DB : Update status=assigned, driver_id
BE->>NTF : Notify owner/manager
NTF->>DB : Insert notification
BE-->>FE : Accepted delivery
Rider->>FE : Mark Picked Up
FE->>BE : PATCH / : id/status {status : "picked_up"}
BE->>DB : Update timestamps + status
BE->>DB : Sync order status
BE-->>FE : Updated delivery
Rider->>FE : Update Location
FE->>BE : PATCH / : id/location {lat,lng}
BE->>DB : Update current_location + rider_lat/lng
BE-->>FE : Updated delivery
Rider->>FE : Mark Delivered
FE->>BE : PATCH / : id/status {status : "delivered"}
BE->>DB : Update delivered_at + status
BE->>NTF : Notify owner/manager/waiter
NTF->>DB : Insert notification
BE-->>FE : Delivered
Rider->>FE : Mark Paid
FE->>BE : PATCH / : id/status {status : "paid"}
BE->>DB : Update paid_at + status
BE-->>FE : Completed
```

**Diagram sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [notify.js:39-61](file://biryanibox-backend/utils/notify.js#L39-L61)
- [DeliveryDashboard.jsx:658-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L658-L717)

## Detailed Component Analysis

### Delivery Lifecycle and Status Transitions
The delivery lifecycle progresses through well-defined states with guards and timestamps:
- Pending → Assigned (driver accepts)
- Assigned → Dispatched by waiter/manager (unlock pickup)
- Picked Up → In Transit → Delivered → Paid
- Failed is supported as an error terminal state

```mermaid
stateDiagram-v2
[*] --> Pending
Pending --> Assigned : "Driver accepts"
Assigned --> PickedUp : "Waiter dispatches then driver picks up"
PickedUp --> InTransit : "Driver marks on the way"
InTransit --> Delivered : "Driver marks delivered"
Delivered --> Paid : "Payment collected"
Assigned --> Failed : "Failure path"
PickedUp --> Failed : "Failure path"
InTransit --> Failed : "Failure path"
Delivered --> Failed : "Failure path"
Paid --> [*]
Failed --> [*]
```

**Diagram sources**
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)

Key behaviors:
- Acceptance is guarded by status and driver ownership; concurrent accept races are handled by updateMany with WHERE status=pending.
- Pickup requires waiter_dispatched flag; otherwise, a 403 is returned with guidance.
- Status changes set appropriate timestamps and sync linked Order status for customer tracking.
- Delivery completion notifies relevant roles for payment collection.

**Section sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)

### Driver Assignment Workflow
Drivers can browse available deliveries, accept one, or skip it. Acceptance reserves the delivery for the driver and notifies management. Skipping records rejection and notifies management.

```mermaid
flowchart TD
Start(["Driver opens Available tab"]) --> Fetch["GET /api/deliveries/available"]
Fetch --> List{"Any pending deliveries?"}
List --> |No| Empty["Show empty state"]
List --> |Yes| ShowList["Render delivery cards"]
ShowList --> Action{"Driver chooses action"}
Action --> |Accept| Accept["POST /:id/accept"]
Accept --> Guard{"Status still pending?"}
Guard --> |No| Conflict["Return 'no longer available'"]
Guard --> |Yes| Assign["Update status=assigned, driver_id, assigned_at"]
Assign --> NotifyMgmt["Notify owner/manager"]
NotifyMgmt --> Done(["Assignment complete"])
Action --> |Skip| Skip["POST /:id/skip"]
Skip --> RecordReject["Add driver id to rejected_by"]
RecordReject --> NotifyMgmt2["Notify owner/manager"]
NotifyMgmt2 --> Done
```

**Diagram sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:229-254](file://biryanibox-backend/routes/deliveries.js#L229-L254)

**Section sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:229-254](file://biryanibox-backend/routes/deliveries.js#L229-L254)

### Real-Time Tracking and Live Locations
Drivers update their location, which is persisted with coordinates and timestamp. Managers and owners can view active deliveries with latest location data.

```mermaid
sequenceDiagram
participant Driver as "Driver App"
participant BE as "deliveries.js"
participant DB as "Prisma"
Driver->>BE : PATCH / : id/location {lat, lng, address?}
BE->>DB : Update current_location, rider_lat, rider_lng, last_location_at
DB-->>BE : Updated row
BE-->>Driver : Delivery with updated location
Note over BE,DB : Active deliveries include latest location for live map
```

**Diagram sources**
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)

**Section sources**
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)

### Address Management and Geocoding Proxy
The backend proxies geocoding requests to avoid browser restrictions and provide consistent results. The frontend uses this endpoint to resolve addresses into map coordinates.

```mermaid
flowchart TD
FE["Frontend DeliveryDashboard.jsx"] --> GE["GET /api/deliveries/geocode?q=ADDRESS"]
GE --> Proxy["Server fetches Nominatim with proper headers"]
Proxy --> Resp["Return JSON with lat/lon"]
Resp --> Map["Render destination marker on Leaflet map"]
```

**Diagram sources**
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [DeliveryDashboard.jsx:65-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L65-L161)

**Section sources**
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [DeliveryDashboard.jsx:65-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L65-L161)

### Delivery Pricing Engine
The pricing engine calculates fees using:
- Base price and per-kilometer charge beyond a base distance
- Peak hour and late-night surcharges
- Small-order fee for low cart values
- Free delivery when order value exceeds threshold
- Optional surge multiplier
- Distance resolution via Google Distance Matrix or Haversine fallback

```mermaid
flowchart TD
Start(["calculateDeliveryPrice(destination, orderValue, timeOverride)"]) --> LoadConfig["Load active DeliveryPricing config"]
LoadConfig --> ResolveDest["Resolve destination string or lat/lng"]
ResolveDest --> DistGoogle{"Google API available?"}
DistGoogle --> |Yes| UseGoogle["Use distanceKm, durationMins from Google"]
DistGoogle --> |No| UseHaversine{"Lat/lng provided?"}
UseHaversine --> |Yes| Haversine["Compute straight-line * 1.25 road factor"]
UseHaversine --> |No| DefaultEst["Use conservative defaults"]
UseGoogle --> CapCheck{"distanceKm > max_delivery_km?"}
Haversine --> CapCheck
DefaultEst --> CapCheck
CapCheck --> |Yes| Error["Return error with distanceKm"]
CapCheck --> |No| BaseCharge["base_price + distanceCharge"]
BaseCharge --> TimeCharge["Apply peak/late-night surcharge"]
TimeCharge --> Surge{"Surge active?"}
Surge --> |Yes| ApplySurge["rawFee *= surge_multiplier"]
Surge --> |No| KeepRaw["Keep rawFee"]
ApplySurge --> SmallOrder{"orderValue < small_order_threshold?"}
KeepRaw --> SmallOrder
SmallOrder --> |Yes| AddSmall["Add small_order_fee"]
SmallOrder --> |No| SkipSmall["No small order fee"]
AddSmall --> FreeCheck{"orderValue >= free_delivery_threshold?"}
SkipSmall --> FreeCheck
FreeCheck --> |Yes| Free["deliveryFee = 0"]
FreeCheck --> |No| RoundFee["deliveryFee = round(rawFee + smallOrderFee)"]
Free --> Return["Return result with breakdown"]
RoundFee --> Return
```

**Diagram sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [deliveryPricingService.js:77-96](file://biryanibox-backend/services/deliveryPricingService.js#L77-L96)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:22-31](file://biryanibox-backend/services/deliveryPricingService.js#L22-L31)

Configuration fields include base_price, base_km, per_km_rate, max_delivery_km, peak_hour_charge, peak_hours, late_night_charge, late_night_start/end, small_order_fee/threshold, free_delivery_threshold, surge_multiplier, surge_active.

**Section sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [deliveryPricingService.js:77-96](file://biryanibox-backend/services/deliveryPricingService.js#L77-L96)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:22-31](file://biryanibox-backend/services/deliveryPricingService.js#L22-L31)
- [schema.prisma:1012-1047](file://biryanibox-backend/prisma/schema.prisma#L1012-L1047)

### Delivery Dashboard Interface
The driver dashboard provides:
- Tabs: Available, Active, History, Skipped, Stats
- Delivery cards with order details, address, notes, payment method, and step progress
- Actions: Accept, Skip, Pick Up, On the Way, Deliver, Mark Paid
- Integrated map with destination pin and rider location
- Notification bell with unread count and auto-refresh
- Earnings and trip statistics

```mermaid
classDiagram
class DeliveryDashboard {
+tabs : "available, active, done, skipped, stats"
+loadAll()
+handleAccept(id)
+handleSkip(id)
+handlePickup(id)
+handleTransit(id)
+handleDeliver(id)
+handlePaid(id)
}
class DeliveryCard {
+delivery
+STATUS_CONFIG
+STEPS
+onAccept/onSkip/onPickup/onTransit/onDeliver/onPaid
}
class DeliveryMap {
+address
+label
+onDistanceCalc(km)
}
DeliveryDashboard --> DeliveryCard : "renders"
DeliveryCard --> DeliveryMap : "embeds"
```

**Diagram sources**
- [DeliveryDashboard.jsx:567-987](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L987)
- [DeliveryDashboard.jsx:223-541](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L223-L541)
- [DeliveryDashboard.jsx:65-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L65-L161)

**Section sources**
- [DeliveryDashboard.jsx:567-987](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L987)
- [DeliveryDashboard.jsx:223-541](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L223-L541)
- [DeliveryDashboard.jsx:65-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L65-L161)

### Integration with Orders and Notifications
- Dispatching a delivery updates the linked Order status to dispatched and records who dispatched.
- Status transitions sync Order status for accurate customer tracking.
- Notifications are created for key events: driver acceptance, skip, dispatch, delivery, and payment collection.

```mermaid
sequenceDiagram
participant Waiter as "Waiter/Manager"
participant BE as "deliveries.js"
participant DB as "Prisma"
participant NTF as "notify.js"
Waiter->>BE : PATCH / : id/dispatch
BE->>DB : Set waiter_dispatched=true, dispatched_at, dispatched_by
BE->>DB : Update Order.status='dispatched', served_by
BE->>NTF : Notify driver to pick up
NTF->>DB : Insert notification
BE-->>Waiter : Dispatched
```

**Diagram sources**
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [notify.js:39-61](file://biryanibox-backend/utils/notify.js#L39-L61)

**Section sources**
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [notify.js:39-61](file://biryanibox-backend/utils/notify.js#L39-L61)

### Performance Metrics for Delivery Operations
The stats endpoint aggregates:
- Total deliveries and today’s deliveries
- Total earnings and today’s earnings
- Number of skipped orders

The frontend displays these metrics and tier badges based on total earnings.

**Section sources**
- [deliveries.js:125-141](file://biryanibox-backend/routes/deliveries.js#L125-L141)
- [DeliveryDashboard.jsx:778-782](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L778-L782)
- [DeliveryDashboard.jsx:920-935](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L920-L935)

## Dependency Analysis
The delivery subsystem depends on:
- Prisma client for Postgres queries
- Auth middleware for protecting routes and authorizing roles
- Notification utility for asynchronous writes
- External services: Google Maps Distance Matrix (optional), Nominatim (via server proxy)

```mermaid
graph LR
DEL["routes/deliveries.js"] --> AUTH["middleware/auth.js"]
DEL --> PRISMA["config/prisma.js"]
DEL --> NOTIFY["utils/notify.js"]
PRICEROUTE["routes/deliveryPricing.js"] --> PRISMA
PRICEROUTE --> PRICESVC["services/deliveryPricingService.js"]
PRICESVC --> PRISMA
PRICESVC --> GOOGLE["Google Distance Matrix API"]
DEL --> NOMINATIM["Nominatim (server proxy)"]
```

**Diagram sources**
- [deliveries.js:1-10](file://biryanibox-backend/routes/deliveries.js#L1-L10)
- [deliveryPricing.js:1-10](file://biryanibox-backend/routes/deliveryPricing.js#L1-L10)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [notify.js:1-10](file://biryanibox-backend/utils/notify.js#L1-L10)

**Section sources**
- [deliveries.js:1-10](file://biryanibox-backend/routes/deliveries.js#L1-L10)
- [deliveryPricing.js:1-10](file://biryanibox-backend/routes/deliveryPricing.js#L1-L10)
- [deliveryPricingService.js:1-16](file://biryanibox-backend/services/deliveryPricingService.js#L1-L16)
- [notify.js:1-10](file://biryanibox-backend/utils/notify.js#L1-L10)

## Performance Considerations
- Distance calculation prefers Google Distance Matrix; falls back to Haversine estimation to avoid external dependency latency.
- Geocoding is proxied server-side to avoid browser User-Agent restrictions and reduce failures.
- Notifications are fire-and-forget; failures are logged without blocking critical flows.
- Dashboard polling intervals balance freshness and load: 5 seconds for delivery data, 4 seconds for dispatch notifications, 15 seconds for general notifications.
- Avoid redundant map instances by destroying previous Leaflet maps before creating new ones.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Driver cannot pick up: Ensure waiter/manager has dispatched the order; otherwise, a 403 is returned.
- Duplicate delivery creation: Creating a delivery for an existing order returns a conflict response.
- Pricing errors: If destination is outside max_delivery_km, a 422 error with distanceKm is returned.
- Geocoding failures: Server proxy returns empty data gracefully; ensure valid address query.
- Notification write failures: Logged and swallowed; core operations remain unaffected.

**Section sources**
- [deliveries.js:295-317](file://biryanibox-backend/routes/deliveries.js#L295-L317)
- [deliveries.js:380-400](file://biryanibox-backend/routes/deliveries.js#L380-L400)
- [deliveryPricing.js:39-61](file://biryanibox-backend/routes/deliveryPricing.js#L39-L61)
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [notify.js:29-37](file://biryanibox-backend/utils/notify.js#L29-L37)

## Conclusion
The Delivery Management System provides a robust, secure, and user-friendly delivery operation flow. It integrates driver assignment, real-time tracking, address geocoding, dynamic pricing, and comprehensive dashboards. The architecture ensures reliable status transitions, timely notifications, and actionable performance metrics while maintaining flexibility for future enhancements such as advanced routing and expanded surge strategies.

[No sources needed since this section summarizes without analyzing specific files]