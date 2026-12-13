# Delivery & Logistics API

<cite>
**Referenced Files in This Document**
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [addresses.js](file://biryanibox-backend/routes/addresses.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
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
10. [Appendices](#appendices)

## Introduction
This document provides detailed API documentation for delivery management and logistics endpoints. It covers driver assignment, delivery tracking, route optimization inputs, address management, delivery pricing calculation, distance-based fees, zone-related behavior, real-time status updates, driver location tracking, and delivery confirmation workflows. Practical examples show how to orchestrate a full delivery lifecycle from order creation through dispatch, pickup, transit, delivery, and payment confirmation.

## Project Structure
The backend exposes Express routes under `/api` that interact with a PostgreSQL database via Prisma. The relevant modules are:
- Delivery routing and state machine logic
- Address management for customer locations
- Delivery pricing configuration and fee calculation
- Shared authentication middleware
- Notification utilities used by delivery flows
- Frontend client helpers that call the same endpoints

```mermaid
graph TB
Client["Frontend App"] --> Auth["Auth Middleware<br/>protect / authorize"]
Client --> Deliveries["Deliveries Routes"]
Client --> Addresses["Addresses Routes"]
Client --> Pricing["Delivery Pricing Routes"]
Deliveries --> DB["PostgreSQL (Prisma)"]
Addresses --> DB
Pricing --> PricingSvc["Delivery Pricing Service"]
PricingSvc --> DB
PricingSvc --> Maps["Google Distance Matrix (optional)"]
Deliveries --> Notify["Notification Utility"]
Notify --> DB
```

**Diagram sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Core Components
- Delivery lifecycle endpoints: create, list, accept, skip, dispatch, update status, update location, live locations, stats, geocode proxy.
- Address management: list, create, update, set default, delete.
- Delivery pricing: calculate fee, get config, update config.
- Data models: Order, Delivery, User, Address, DeliveryPricing, Notification.
- Security: JWT-based protect and role-based authorize middleware.
- Notifications: fire-and-forget writes used during delivery events.

Key responsibilities:
- Deliveries route orchestrates the end-to-end flow and enforces business rules such as dispatch gating and ownership checks.
- Addresses route manages per-user saved addresses and denormalized address_line.
- Delivery pricing service computes fees using Google Distance Matrix when available or Haversine estimation otherwise, applying base price, distance charge, time surcharges, small-order fee, free-delivery threshold, and surge multiplier.

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Architecture Overview
The delivery system is composed of REST endpoints backed by Prisma and Postgres. Authentication and authorization are enforced centrally. Real-time operations rely on polling endpoints for live locations and status updates. Optional integration with Google Distance Matrix provides accurate distance and duration; otherwise, the service falls back to straight-line distance plus a road factor.

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant DEL as "Deliveries Route"
participant PRISMA as "Prisma / PostgreSQL"
participant NOTIF as "Notify Utility"
participant MAPS as "Google Distance Matrix"
FE->>DEL : POST /api/deliveries
DEL->>PRISMA : Create Delivery (status=pending)
PRISMA-->>DEL : Delivery row
DEL-->>FE : 201 Created
FE->>DEL : GET /api/deliveries/available
DEL->>PRISMA : Find pending deliveries
PRISMA-->>DEL : List
DEL-->>FE : Available deliveries
FE->>DEL : POST /api/deliveries/ : id/accept
DEL->>PRISMA : Update to assigned + driver_id
DEL->>NOTIF : Notify owner/manager
DEL-->>FE : Assigned delivery
FE->>DEL : PATCH /api/deliveries/ : id/dispatch
DEL->>PRISMA : Set dispatched flags + update Order status
DEL->>NOTIF : Notify driver
DEL-->>FE : Dispatched
FE->>DEL : PATCH /api/deliveries/ : id/status {status}
DEL->>PRISMA : Update delivery status + timestamps
DEL->>PRISMA : Sync Order status
DEL->>NOTIF : Notify staff on delivered
DEL-->>FE : Updated delivery
FE->>DEL : PATCH /api/deliveries/ : id/location {lat,lng,address}
DEL->>PRISMA : Update current_location + rider coords
DEL-->>FE : Updated delivery
FE->>DEL : GET /api/deliveries/live-locations
DEL->>PRISMA : Active deliveries with driver info
DEL-->>FE : Live map data
FE->>DEL : POST /api/delivery-pricing/calculate
DEL->>DEL : Call pricing service
alt Google key configured
DEL->>MAPS : Distance matrix request
MAPS-->>DEL : Distance/duration
else Fallback
DEL->>DEL : Haversine estimate
end
DEL-->>FE : Fee breakdown
```

**Diagram sources**
- [deliveries.js:47-403](file://biryanibox-backend/routes/deliveries.js#L47-L403)
- [deliveryPricing.js:39-92](file://biryanibox-backend/routes/deliveryPricing.js#L39-L92)
- [deliveryPricingService.js:48-231](file://biryanibox-backend/services/deliveryPricingService.js#L48-L231)
- [notify.js:39-64](file://biryanibox-backend/utils/notify.js#L39-L64)

## Detailed Component Analysis

### Delivery Management Endpoints
These endpoints manage the complete delivery lifecycle, including driver assignment, dispatch gating, status transitions, location updates, and live tracking.

- Create delivery
  - Method: POST
  - Path: /api/deliveries
  - Auth: Required
  - Body fields: driver_id, customer_id, customer_name, customer_email, phone, delivery_address, delivery_notes, knock_bell, distance_km, estimated_mins, current_location, delivery_fee, dispatched_by, order_id
  - Behavior: Creates a pending delivery linked to an order; returns 409 if a delivery already exists for the order.

- List deliveries
  - Method: GET
  - Path: /api/deliveries
  - Auth: Required
  - Query filters: status, driver_id
  - Behavior: Filters by role; delivery users see their own non-pending deliveries unless explicitly filtered.

- Available deliveries
  - Method: GET
  - Path: /api/deliveries/available
  - Auth: Required
  - Behavior: Returns pending deliveries not rejected by the requesting delivery user.

- My active delivery
  - Method: GET
  - Path: /api/deliveries/my-active
  - Auth: Required
  - Behavior: Returns the latest active delivery for the current driver.

- Completed deliveries
  - Method: GET
  - Path: /api/deliveries/completed
  - Auth: Required
  - Behavior: Returns delivered/paid deliveries; scoped to driver if role is delivery.

- My skipped deliveries
  - Method: GET
  - Path: /api/deliveries/my-skipped
  - Auth: Required, role delivery
  - Behavior: Lists up to 30 most recent deliveries skipped by the driver.

- Stats
  - Method: GET
  - Path: /api/deliveries/stats
  - Auth: Required
  - Behavior: Aggregates total/today deliveries, earnings, and skipped count for the driver.

- Geocode proxy
  - Method: GET
  - Path: /api/deliveries/geocode?q=ADDRESS
  - Auth: Required
  - Behavior: Proxies Nominatim with server-side headers to avoid browser restrictions.

- Accept delivery
  - Method: POST
  - Path: /api/deliveries/:id/accept
  - Auth: Required, role delivery
  - Behavior: Claims a pending delivery atomically; notifies owners/managers.

- Skip delivery
  - Method: POST
  - Path: /api/deliveries/:id/skip
  - Auth: Required, role delivery
  - Behavior: Adds driver to rejected_by; notifies managers.

- Dispatch order
  - Method: PATCH
  - Path: /api/deliveries/:id/dispatch
  - Auth: Required, roles waiter/manager/owner
  - Behavior: Sets dispatched flags and timestamps; advances linked Order status to dispatched; notifies driver.

- Update status
  - Method: PATCH
  - Path: /api/deliveries/:id/status
  - Auth: Required, roles delivery/manager/owner/waiter
  - Valid statuses: picked_up, in_transit, delivered, paid, failed
  - Behavior: Enforces dispatch gate for pickup; updates timestamps; syncs Order status; notifies staff on delivery.

- Update location
  - Method: PATCH
  - Path: /api/deliveries/:id/location
  - Auth: Required, role delivery
  - Body: lat, lng, address
  - Behavior: Updates current_location and rider coordinates; records last_location_at.

- Get single delivery
  - Method: GET
  - Path: /api/deliveries/:id
  - Auth: Required
  - Behavior: Returns delivery with order and driver summaries.

- Live locations
  - Method: GET
  - Path: /api/deliveries/live-locations
  - Auth: Required, roles owner/manager/waiter
  - Behavior: Returns active deliveries with driver summary for live map.

```mermaid
flowchart TD
Start(["Driver accepts delivery"]) --> Claim{"Status is pending?"}
Claim --> |No| Error["Return 'no longer available'"]
Claim --> |Yes| Assign["Set status=assigned, driver_id, assigned_at"]
Assign --> NotifyOwners["Notify owner/manager"]
NotifyOwners --> WaitDispatch["Wait for waiter/manager dispatch"]
WaitDispatch --> Dispatch{"waiter_dispatched = true?"}
Dispatch --> |No| BlockPickup["Block pickup until dispatched"]
Dispatch --> |Yes| Pickup["Update status=picked_up, timestamp"]
Pickup --> Transit["Update status=in_transit, timestamp"]
Transit --> Deliver["Update status=delivered, timestamp"]
Deliver --> Pay["Update status=paid, timestamp"]
Pay --> End(["Complete"])
BlockPickup --> End
```

**Diagram sources**
- [deliveries.js:199-359](file://biryanibox-backend/routes/deliveries.js#L199-L359)

**Section sources**
- [deliveries.js:47-403](file://biryanibox-backend/routes/deliveries.js#L47-L403)

### Address Management Endpoints
Endpoints for managing customer-saved delivery locations.

- List addresses
  - Method: GET
  - Path: /api/addresses
  - Auth: Required
  - Behavior: Returns addresses for the authenticated user, sorted with default first.

- Create address
  - Method: POST
  - Path: /api/addresses
  - Auth: Required
  - Body fields: label, street, city, state, pincode, type, is_default
  - Behavior: If is_default is true, clears other defaults; builds denormalized address_line.

- Update address
  - Method: PUT
  - Path: /api/addresses/:id
  - Auth: Required
  - Behavior: Updates allowed fields; rebuilds address_line; returns 404 if not owned.

- Set default address
  - Method: PATCH
  - Path: /api/addresses/:id/default
  - Auth: Required
  - Behavior: Clears all defaults for the user and sets the requested one; returns 404 if not owned.

- Delete address
  - Method: DELETE
  - Path: /api/addresses/:id
  - Auth: Required
  - Behavior: Deletes only if owned; returns 404 otherwise.

```mermaid
classDiagram
class Address {
+string id
+string user_id
+string label
+string street
+string city
+string state
+string pincode
+string address_line
+string type
+boolean is_default
+datetime created_at
}
class User {
+string id
+string name
+string email
+string role
}
Address --> User : "belongs_to"
```

**Diagram sources**
- [schema.prisma:306-330](file://biryanibox-backend/prisma/schema.prisma#L306-L330)

**Section sources**
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [schema.prisma:306-330](file://biryanibox-backend/prisma/schema.prisma#L306-L330)

### Delivery Pricing and Zone Management
Endpoints to calculate delivery fees and manage pricing rules. There is no dedicated “zone” model; zones are effectively represented by distance thresholds and configurable limits.

- Calculate delivery fee
  - Method: POST
  - Path: /api/delivery-pricing/calculate
  - Auth: Required
  - Body: destination (string or {lat,lng}), orderValue (number), time (ISO string, optional)
  - Behavior: Resolves distance via Google Distance Matrix if configured; otherwise estimates using Haversine + road factor. Applies base price, distance charge, peak/late-night surcharges, small-order fee, free-delivery threshold, and surge multiplier. Returns error if beyond max_delivery_km.

- Get pricing config
  - Method: GET
  - Path: /api/delivery-pricing/config
  - Auth: Required
  - Behavior: Returns active pricing configuration; seeds default if none exists.

- Update pricing config
  - Method: PUT
  - Path: /api/delivery-pricing/config
  - Auth: Required, roles owner/manager
  - Body fields: base_price, base_km, per_km_rate, max_delivery_km, peak_hour_charge, late_night_charge, late_night_start, late_night_end, small_order_fee, small_order_threshold, free_delivery_threshold, surge_multiplier, surge_active, peak_hours
  - Behavior: Validates numeric and integer fields; updates active config row.

```mermaid
flowchart TD
Input(["destination, orderValue, time"]) --> Resolve["Resolve distance"]
Resolve --> Google{"Google API available?"}
Google --> |Yes| GResult["distanceKm, durationMins"]
Google --> |No| LatLng{"LatLng provided?"}
LatLng --> |Yes| Estimate["Haversine * 1.25"]
LatLng --> |No| DefaultEst["Conservative defaults"]
GResult --> Cap{"distanceKm <= max_delivery_km?"}
Estimate --> Cap
DefaultEst --> Cap
Cap --> |No| Error["Return error with distanceKm"]
Cap --> |Yes| BaseCharge["base_price + distanceCharge"]
BaseCharge --> TimeCharge["Apply peak/late-night surcharge"]
TimeCharge --> Surge{"surge_active?"}
Surge --> |Yes| ApplySurge["rawFee *= surge_multiplier"]
Surge --> |No| SmallOrder["Add small-order fee if below threshold"]
ApplySurge --> SmallOrder
SmallOrder --> FreeCheck{"orderValue >= free_delivery_threshold?"}
FreeCheck --> |Yes| Free["deliveryFee = 0"]
FreeCheck --> |No| Round["Round(rawFee + smallOrderFee)"]
Free --> Output(["Return fee breakdown"])
Round --> Output
```

**Diagram sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [deliveryPricing.js:39-92](file://biryanibox-backend/routes/deliveryPricing.js#L39-L92)

**Section sources**
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)

### Real-Time Status Updates and Driver Location Tracking
Real-time features are implemented via polling endpoints rather than WebSockets.

- Live locations
  - Method: GET
  - Path: /api/deliveries/live-locations
  - Auth: Required, roles owner/manager/waiter
  - Behavior: Returns active deliveries with driver summary for live map rendering.

- Update location
  - Method: PATCH
  - Path: /api/deliveries/:id/location
  - Auth: Required, role delivery
  - Body: lat, lng, address
  - Behavior: Updates current_location and rider coordinates; records last_location_at.

- Status updates
  - Method: PATCH
  - Path: /api/deliveries/:id/status
  - Auth: Required, roles delivery/manager/owner/waiter
  - Behavior: Updates delivery status and timestamps; syncs Order status; notifies staff on delivery.

```mermaid
sequenceDiagram
participant Driver as "Driver App"
participant Del as "Deliveries Route"
participant DB as "PostgreSQL"
participant Owner as "Owner Dashboard"
Driver->>Del : PATCH /deliveries/ : id/location {lat,lng,address}
Del->>DB : Update current_location + rider_lat/lng
Del-->>Driver : Updated delivery
Owner->>Del : GET /deliveries/live-locations
Del->>DB : Fetch active deliveries with driver
Del-->>Owner : Live map data
Driver->>Del : PATCH /deliveries/ : id/status {status}
Del->>DB : Update status + timestamps
Del->>DB : Sync Order status
Del-->>Driver : Updated delivery
```

**Diagram sources**
- [deliveries.js:143-182](file://biryanibox-backend/routes/deliveries.js#L143-L182)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [deliveries.js:143-182](file://biryanibox-backend/routes/deliveries.js#L143-L182)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

### Delivery Confirmation Workflow
Confirmation spans multiple steps: acceptance, dispatch gating, pickup, transit, delivery, and payment.

- Acceptance
  - Driver claims a pending delivery atomically; owners/managers are notified.

- Dispatch gating
  - A waiter/manager must mark the delivery as dispatched before a driver can pick it up.

- Pickup
  - Driver updates status to picked_up; timestamps recorded.

- Transit
  - Driver updates status to in_transit; timestamps recorded.

- Delivery
  - Driver updates status to delivered; owners/managers/waiters are notified to collect payment.

- Payment
  - Driver updates status to paid; timestamps recorded; order fully complete.

```mermaid
stateDiagram-v2
[*] --> Pending
Pending --> Assigned : "driver accepts"
Assigned --> Dispatched : "waiter/manager dispatches"
Dispatched --> PickedUp : "driver picks up"
PickedUp --> InTransit : "driver starts transit"
InTransit --> Delivered : "driver delivers"
Delivered --> Paid : "payment collected"
Paid --> [*]
```

**Diagram sources**
- [deliveries.js:199-359](file://biryanibox-backend/routes/deliveries.js#L199-L359)

**Section sources**
- [deliveries.js:199-359](file://biryanibox-backend/routes/deliveries.js#L199-L359)

### Practical Examples of Delivery Orchestration
Below are practical sequences showing how to coordinate a delivery end-to-end. These examples reference the actual endpoints and behaviors defined in the codebase.

- Example 1: Create and assign a delivery
  - Create a delivery linked to an order.
  - List available deliveries for drivers.
  - Driver accepts the delivery; system notifies owners/managers.

- Example 2: Dispatch and track
  - Waiter/manager dispatches the order; driver receives notification.
  - Driver updates location periodically; dashboard polls live locations.
  - Driver updates status through picked_up, in_transit, delivered, paid.

- Example 3: Calculate and apply pricing
  - Before checkout, calculate delivery fee using destination and order value.
  - If within max_delivery_km, apply base price, distance charge, time surcharges, small-order fee, free-delivery threshold, and surge multiplier.
  - Store computed delivery_fee on the order and delivery record.

- Example 4: Manage customer addresses
  - Save multiple addresses; set one as default.
  - Use the default address for quick checkout and delivery calculations.

- Example 5: Handle skips and reassignment
  - Driver skips a delivery; manager is notified.
  - Manager reassigns another driver or manually assigns.

**Section sources**
- [deliveries.js:47-403](file://biryanibox-backend/routes/deliveries.js#L47-L403)
- [deliveryPricing.js:39-92](file://biryanibox-backend/routes/deliveryPricing.js#L39-L92)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)

## Dependency Analysis
The delivery subsystem depends on:
- Authentication middleware for token validation and role checks.
- Prisma client for database access.
- Notification utility for side effects.
- Optional Google Distance Matrix for accurate distance/duration.

```mermaid
graph LR
Auth["Auth Middleware"] --> Deliveries["Deliveries Route"]
Auth --> Addresses["Addresses Route"]
Auth --> Pricing["Delivery Pricing Route"]
Deliveries --> Prisma["Prisma Client"]
Addresses --> Prisma
Pricing --> Prisma
Pricing --> PricingSvc["Delivery Pricing Service"]
PricingSvc --> Maps["Google Distance Matrix"]
Deliveries --> Notify["Notify Utility"]
Notify --> Prisma
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Performance Considerations
- Prefer GET /deliveries/live-locations over frequent individual location reads; batch active rows for map rendering.
- Cache pricing config where appropriate; it changes infrequently and is read often.
- Avoid redundant location updates; throttle driver location broadcasts to reduce DB writes.
- Use query filters (status, driver_id) to minimize result sets.
- When Google API is unavailable, Haversine estimation avoids external latency but may be less accurate.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Not authorized: Ensure Bearer token is present and valid; verify user exists in Postgres.
- Role not authorized: Confirm user role matches required roles for the endpoint.
- Delivery not found: Verify ID exists and belongs to the expected context.
- Not your delivery: Only the assigned driver can update location or status.
- Cannot pick up yet: Waiter/manager must dispatch the order first.
- Destination required: Include destination in pricing calculation request.
- Delivery not available beyond X km: Adjust max_delivery_km or choose a closer destination.
- Token invalid: Refresh JWT; check expiration and secret configuration.

**Section sources**
- [auth.js:24-56](file://biryanibox-backend/middleware/auth.js#L24-L56)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [deliveryPricing.js:39-92](file://biryanibox-backend/routes/deliveryPricing.js#L39-L92)

## Conclusion
The Delivery & Logistics API provides a robust, secure, and extensible system for managing deliveries, pricing, and addresses. It enforces clear state transitions, supports real-time tracking via polling, and offers flexible pricing rules with optional Google integration. By following the documented workflows and endpoints, teams can orchestrate reliable delivery operations and maintain accurate customer-facing status updates.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### API Reference Summary

- Deliveries
  - POST /api/deliveries
  - GET /api/deliveries
  - GET /api/deliveries/available
  - GET /api/deliveries/my-active
  - GET /api/deliveries/completed
  - GET /api/deliveries/my-skipped
  - GET /api/deliveries/stats
  - GET /api/deliveries/geocode
  - POST /api/deliveries/:id/accept
  - POST /api/deliveries/:id/skip
  - PATCH /api/deliveries/:id/dispatch
  - PATCH /api/deliveries/:id/status
  - PATCH /api/deliveries/:id/location
  - GET /api/deliveries/:id
  - GET /api/deliveries/live-locations

- Addresses
  - GET /api/addresses
  - POST /api/addresses
  - PUT /api/addresses/:id
  - PATCH /api/addresses/:id/default
  - DELETE /api/addresses/:id

- Delivery Pricing
  - POST /api/delivery-pricing/calculate
  - GET /api/delivery-pricing/config
  - PUT /api/delivery-pricing/config

**Section sources**
- [deliveries.js:47-403](file://biryanibox-backend/routes/deliveries.js#L47-L403)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveryPricing.js:39-92](file://biryanibox-backend/routes/deliveryPricing.js#L39-L92)