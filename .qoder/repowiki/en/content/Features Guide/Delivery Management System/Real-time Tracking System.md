# Real-time Tracking System

<cite>
**Referenced Files in This Document**
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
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
The Real-time Tracking System enables end-to-end visibility for delivery orders. Drivers submit GPS coordinates and addresses while on the road. Managers and owners see a live map with rider positions, while customers receive synchronized order status updates. The system enforces a strict delivery lifecycle from assigned to picked_up, in_transit, delivered, and paid, and integrates with the order system so both domains remain consistent. Notifications are created for key events such as acceptance, dispatch, skip, delivery, and payment collection.

## Project Structure
The tracking feature spans backend routes, shared notification utilities, Prisma data models, and frontend dashboards:

- Backend
  - Delivery route: location updates, status transitions, dispatch gate, live locations, accept/skip, stats.
  - Order route: live customer endpoint that includes delivery record and driver details.
  - Notification route: inbox, read-all, mark individual read, delete.
  - Notification utility: fire-and-forget writes to the notifications table.
  - Prisma schema: Delivery, Order, User, Notification models and relations.
- Frontend
  - Manager dashboard: polling for live locations, Leaflet map markers, auto-refresh.
  - Driver dashboard: status workflow UI, mini map, distance helpers, notification bell.

```mermaid
graph TB
subgraph "Frontend"
Manager["Manager Dashboard<br/>Live Map"]
Driver["Driver Dashboard<br/>Status Workflow"]
Customer["Customer Tracker<br/>Order Status"]
end
subgraph "Backend API"
Deliveries["Deliveries Route"]
Orders["Orders Route"]
Notifications["Notifications Route"]
NotifyUtil["Notification Utility"]
end
subgraph "Data Layer"
Prisma["Prisma Client"]
DB[("PostgreSQL")]
end
Manager --> Deliveries
Driver --> Deliveries
Customer --> Orders
Deliveries --> Prisma
Orders --> Prisma
Notifications --> Prisma
Deliveries --> NotifyUtil
Orders --> NotifyUtil
NotifyUtil --> Prisma
Prisma --> DB
```

**Diagram sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [Dashboard.jsx:7420-7506](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7420-L7506)
- [DeliveryDashboard.jsx:1-300](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L300)

## Core Components
- Location update mechanism
  - Drivers send latitude, longitude, or address through a protected PATCH endpoint.
  - The server validates ownership, stores current_location, optional lat/lng, and last_location_at.
- Live location polling
  - Managers poll a dedicated endpoint returning active deliveries with driver and order summaries.
  - The manager dashboard renders Leaflet markers using stored GPS when available, otherwise geocodes the delivery address via a server-side proxy.
- Status transition workflow
  - Acceptance sets status to assigned and notifies managers.
  - Dispatch requires waiter/manager approval; it also advances the linked order status and notifies the driver.
  - Pickup is gated by the dispatch flag; timestamps are recorded per stage.
  - In-transit, delivered, and paid states update timestamps and synchronize the order status.
  - Delivered triggers notifications to owner, manager, and waiter for payment collection.
- Order integration
  - Delivery status changes map to corresponding order statuses so customer-facing tracking remains accurate.
- Notification system
  - Fire-and-forget utility writes notifications scoped to users; endpoints support listing, marking read, and deletion.
- Performance considerations
  - Polling intervals, selective queries, and lightweight payloads reduce load during high-frequency updates.

**Section sources**
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [Dashboard.jsx:7420-7506](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7420-L7506)

## Architecture Overview
The tracking flow combines driver-initiated updates, manager polling, and synchronized order state.

```mermaid
sequenceDiagram
participant Driver as "Driver App"
participant Deliveries as "Deliveries Route"
participant Orders as "Orders Route"
participant Notif as "Notification Utility"
participant DB as "PostgreSQL"
Driver->>Deliveries : PATCH /deliveries/ : id/location {lat, lng, address}
Deliveries->>DB : Update delivery (current_location, rider_lat, rider_lng, last_location_at)
Deliveries-->>Driver : Updated delivery summary
Note over Deliveries,DB : Optional : status change may sync order status
Driver->>Deliveries : PATCH /deliveries/ : id/status {status}
Deliveries->>DB : Update delivery + timestamps
Deliveries->>Orders : Sync order status if mapped
Deliveries->>Notif : Create notifications for stakeholders
Notif->>DB : Insert notification rows
Deliveries-->>Driver : Updated delivery
Manager->>Deliveries : GET /deliveries/live-locations
Deliveries->>DB : Query active deliveries with order/driver
Deliveries-->>Manager : Active deliveries with latest location
Customer->>Orders : GET /orders/live/ : customerId
Orders->>DB : Query active orders + delivery record
Orders-->>Customer : Order status + delivery info
```

**Diagram sources**
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Detailed Component Analysis

### Location Update Mechanism
Drivers call the location endpoint with either GPS coordinates or an address. The server validates that the request belongs to the assigned driver, then persists:
- current_location: address or formatted lat/lng string
- rider_lat and rider_lng: numeric coordinates when provided
- last_location_at: timestamp of the most recent update

This keeps the live map responsive without requiring repeated geocoding.

```mermaid
flowchart TD
Start(["PATCH /deliveries/:id/location"]) --> Validate["Validate auth and ownership"]
Validate --> HasCoords{"Has valid lat/lng?"}
HasCoords --> |Yes| SetCoords["Set current_location = 'lat,lng'<br/>Set rider_lat, rider_lng, last_location_at"]
HasCoords --> |No| SetAddress["Set current_location = address"]
SetCoords --> Persist["Persist delivery update"]
SetAddress --> Persist
Persist --> Respond["Return updated delivery summary"]
```

**Diagram sources**
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)

**Section sources**
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)

### Live Location Polling System
Managers poll a dedicated endpoint that returns active deliveries with minimal fields. The manager dashboard:
- Initializes Leaflet once and guards against race conditions.
- Places markers using stored GPS when present; otherwise geocodes the delivery address via a server-side proxy.
- Auto-refreshes every 10 seconds and fits bounds around visible markers.

```mermaid
sequenceDiagram
participant Manager as "Manager Dashboard"
participant Deliveries as "GET /deliveries/live-locations"
participant DB as "PostgreSQL"
Manager->>Deliveries : Poll active deliveries
Deliveries->>DB : Select active deliveries with order/driver summaries
Deliveries-->>Manager : { success, data : [...] }
Manager->>Manager : Render Leaflet markers<br/>Use rider_lat/rider_lng or geocode address
Manager->>Manager : Fit bounds and refresh every 10s
```

**Diagram sources**
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)
- [Dashboard.jsx:7420-7506](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7420-L7506)

**Section sources**
- [deliveries.js:143-153](file://biryanibox-backend/routes/deliveries.js#L143-L153)
- [Dashboard.jsx:7420-7506](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7420-L7506)

### Status Transition Workflow
The delivery lifecycle enforces role-based permissions and dispatch gating:

- Accepted: A driver claims a pending delivery; status becomes assigned and managers are notified.
- Dispatched: Waiter/manager marks the delivery dispatched; the linked order status advances and the driver receives a pickup notification.
- Picked up: Driver can only pick up after dispatch; timestamp recorded.
- In transit: Timestamp recorded; order status remains dispatched for customer view.
- Delivered: Timestamp recorded; order status becomes delivered; owner, manager, and waiter are notified to collect payment.
- Paid: Final completion; timestamp recorded; order status becomes paid.

```mermaid
stateDiagram-v2
[*] --> Pending
Pending --> Assigned : "Driver accepts"
Assigned --> Dispatched : "Waiter/manager dispatches"
Dispatched --> PickedUp : "Driver picks up"
PickedUp --> InTransit : "Driver starts transit"
InTransit --> Delivered : "Driver delivers"
Delivered --> Paid : "Payment collected"
Assigned --> Skipped : "Driver skips"
Skipped --> Pending : "Reassign"
```

**Diagram sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

### Order Integration for Synchronized Status Updates
When a delivery status changes, the backend maps it to an order status so the customer tracker reflects the correct phase:
- picked_up → dispatched
- in_transit → dispatched
- delivered → delivered
- paid → paid

The customer live endpoint includes the delivery record with driver details and timestamps, enabling accurate timeline visualization.

```mermaid
sequenceDiagram
participant Driver as "Driver App"
participant Deliveries as "PATCH /deliveries/ : id/status"
participant Orders as "Sync Order Status"
participant DB as "PostgreSQL"
Driver->>Deliveries : Send new status
Deliveries->>DB : Update delivery + timestamps
Deliveries->>Orders : Map status to order status
Orders->>DB : Update order.status
Deliveries-->>Driver : Updated delivery
```

**Diagram sources**
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

**Section sources**
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

### Notification System
Notifications are created for key delivery events:
- Rider accepted delivery
- Rider skipped order
- Order dispatched
- Order delivered (payment collection)

The notification utility provides fire-and-forget writes, ensuring critical flows remain resilient even if notification insertion fails. Endpoints allow users to list notifications, mark all as read, mark individual items read, and delete notifications.

```mermaid
classDiagram
class NotificationUtility {
+notify(data)
+notifyMany(rows)
}
class NotificationsRoute {
+GET /api/notifications
+PATCH /api/notifications/read-all
+PATCH /api/notifications/ : id/read
+DELETE /api/notifications/ : id
}
class DeliveriesRoute {
+POST / : id/accept
+POST / : id/skip
+PATCH / : id/dispatch
+PATCH / : id/status
}
DeliveriesRoute --> NotificationUtility : "creates notifications"
NotificationsRoute --> NotificationUtility : "reads/writes"
```

**Diagram sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

### Delivery Timeline Visualization
The driver dashboard displays a step-by-step timeline:
- Accepted
- Picked Up
- On the Way
- Delivered

It also shows a mini map with destination pin and optional rider marker, calculates distance using Haversine, and presents fee tiers based on distance.

```mermaid
flowchart TD
Steps["Timeline Steps"] --> Accepted["Accepted"]
Accepted --> PickedUp["Picked Up"]
PickedUp --> OnWay["On the Way"]
OnWay --> Delivered["Delivered"]
MiniMap["Mini Map"] --> Destination["Destination Pin"]
MiniMap --> RiderMarker["Optional Rider Marker"]
Distance["Distance Calculation"] --> FeeTiers["Fee Tiers"]
```

**Diagram sources**
- [DeliveryDashboard.jsx:240-249](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L240-L249)
- [DeliveryDashboard.jsx:63-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L63-L161)
- [DeliveryDashboard.jsx:34-51](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L34-L51)

**Section sources**
- [DeliveryDashboard.jsx:240-249](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L240-L249)
- [DeliveryDashboard.jsx:63-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L63-L161)
- [DeliveryDashboard.jsx:34-51](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L34-L51)

## Dependency Analysis
Key dependencies and relationships:
- Deliveries route depends on Prisma client, serialization utilities, notification utility, and auth middleware.
- Orders route includes delivery records for delivery orders and synchronizes order status on delivery updates.
- Notification utility abstracts database writes and swallows errors to avoid blocking primary operations.
- Frontend dashboards depend on Leaflet for mapping and use auto-refresh hooks for live updates.

```mermaid
graph LR
Deliveries["Deliveries Route"] --> Prisma["Prisma Client"]
Deliveries --> Notify["Notification Utility"]
Deliveries --> Auth["Auth Middleware"]
Orders["Orders Route"] --> Prisma
Orders --> Notify
Notifications["Notifications Route"] --> Prisma
Dashboard["Manager Dashboard"] --> Deliveries
DeliveryDash["Driver Dashboard"] --> Deliveries
DeliveryDash --> Notifications
```

**Diagram sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [Dashboard.jsx:7420-7506](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7420-L7506)
- [DeliveryDashboard.jsx:1-300](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L300)

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [Dashboard.jsx:7420-7506](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7420-L7506)
- [DeliveryDashboard.jsx:1-300](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L300)

## Performance Considerations
- High-frequency location updates
  - Drivers should throttle location submissions to balance accuracy and server load.
  - The backend stores only essential fields (current_location, lat/lng, last_location_at) to minimize payload size.
- Live polling
  - Manager dashboard polls every 10 seconds; consider adaptive intervals based on activity.
  - Use selective projections to return only necessary fields for active deliveries.
- Geocoding fallback
  - Prefer stored GPS coordinates; fall back to server-side geocoding only when needed to avoid excessive external calls.
- Notification resilience
  - Notification writes are fire-and-forget; failures do not block core delivery operations.
- Database indexing
  - Ensure indexes on frequently filtered columns such as status and driver_id to keep queries fast under load.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Location not updating on map
  - Verify driver owns the delivery and sends valid coordinates or address.
  - Check that last_location_at is set and rider_lat/rider_lng are populated when coordinates are provided.
- Dispatch gate error
  - Drivers cannot pick up until a waiter/manager dispatches the order; ensure the dispatch endpoint is called first.
- Order status mismatch
  - Confirm that delivery status changes trigger order status synchronization.
  - Review the status mapping logic and ensure the order_id is present.
- Missing notifications
  - Inspect the notification utility logs; writes are swallowed on failure but logged.
  - Verify user roles and active flags when broadcasting to multiple recipients.

**Section sources**
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Conclusion
The Real-time Tracking System provides robust location updates, synchronized order status, and timely notifications across drivers, managers, and customers. By enforcing a clear status workflow, integrating closely with the order system, and optimizing for high-frequency updates, the platform ensures reliable delivery visibility and operational efficiency.

[No sources needed since this section summarizes without analyzing specific files]