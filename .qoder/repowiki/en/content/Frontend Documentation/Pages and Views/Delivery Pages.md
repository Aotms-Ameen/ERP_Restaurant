# Delivery Pages

<cite>
**Referenced Files in This Document**
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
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
10. [Appendices](#appendices)

## Introduction
This document explains the delivery-specific pages with a focus on the driver-facing DeliveryDashboard component. It covers:
- Driver interface for order assignment, acceptance, pickup, transit, delivery, and payment collection.
- Real-time location tracking and live dispatch updates.
- Delivery status transitions and synchronization with customer-facing order tracking.
- Integration with mapping services, GPS, and backend geocoding.
- Route optimization through distance-based fee calculation and estimated travel time.
- Performance metrics, earnings tiers, and operational analytics available to drivers.
- Guidelines for implementing new delivery features and optimizing the driver experience.

## Project Structure
The delivery feature spans frontend components, backend routes, pricing logic, and shared API utilities:
- Frontend driver UI: `DeliveryDashboard.jsx`
- Backend delivery endpoints: `routes/deliveries.js`
- Order lifecycle and live tracking integration: `routes/orders.js`
- Dynamic delivery pricing and route estimation: `services/deliveryPricingService.js`
- Shared API client used by the frontend: `services/api.js`
- Owner/manager command hub with live rider map: `pages/Dashboard.jsx`

```mermaid
graph TB
subgraph "Frontend"
DD["DeliveryDashboard.jsx"]
API["services/api.js"]
CMD["Dashboard.jsx (Command Hub)"]
end
subgraph "Backend"
DEL["routes/deliveries.js"]
ORD["routes/orders.js"]
PRS["services/deliveryPricingService.js"]
end
subgraph "External Services"
MAP["OpenStreetMap / Nominatim"]
GMAP["Google Distance Matrix"]
end
DD --> API
API --> DEL
API --> ORD
DEL --> PRS
DEL --> MAP
PRS --> GMAP
CMD --> DEL
```

**Diagram sources**
- [DeliveryDashboard.jsx:1-12](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L12)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

**Section sources**
- [DeliveryDashboard.jsx:1-12](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L12)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

## Core Components
- DeliveryDashboard: Driver-facing page that lists available orders, active deliveries, history, skipped orders, and stats. It includes an embedded map, notification bell, step progress tracker, and action buttons for each delivery stage.
- Delivery API layer: Centralized client functions for fetching available/active/completed deliveries, accepting/skipping, updating status, dispatching, geocoding, and retrieving stats.
- Delivery backend routes: Endpoints for availability, acceptance, skip, dispatch, status transitions, location updates, stats, and live locations for staff dashboards.
- Pricing service: Calculates delivery fees using Google Distance Matrix or Haversine fallback, applies peak/late-night surcharges, small-order fees, free-delivery thresholds, and surge multipliers.
- Orders integration: Syncs delivery status changes to order status so customer-facing trackers remain accurate; provides live tracking data including rider coordinates.
- Command hub dashboard: Displays live rider markers on a map using stored GPS coordinates and geocoded addresses.

Key responsibilities:
- Driver workflow orchestration and state transitions.
- Real-time polling and visibility-aware refreshes.
- Geocoding via backend proxy to avoid browser restrictions.
- Fee estimation and distance-based guidance.
- Notification-driven dispatch flow between riders and waiters/managers.

**Section sources**
- [DeliveryDashboard.jsx:13-61](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L13-L61)
- [DeliveryDashboard.jsx:63-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L63-L161)
- [DeliveryDashboard.jsx:567-631](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L631)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [deliveries.js:69-141](file://biryanibox-backend/routes/deliveries.js#L69-L141)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

## Architecture Overview
The delivery system follows a clear separation of concerns:
- The driver UI polls for available and active deliveries, renders cards with maps and actions, and triggers status transitions.
- The backend enforces role-based authorization, guards against race conditions during acceptance, and synchronizes order statuses.
- Mapping uses OpenStreetMap tiles with a backend proxy for geocoding to avoid browser User-Agent restrictions.
- Pricing integrates Google Distance Matrix when available, falling back to Haversine estimates.
- Live tracking is achieved by storing rider GPS coordinates and exposing them to staff dashboards.

```mermaid
sequenceDiagram
participant Rider as "Driver App"
participant DD as "DeliveryDashboard.jsx"
participant API as "services/api.js"
participant DEL as "routes/deliveries.js"
participant ORD as "routes/orders.js"
participant DB as "Prisma Database"
Rider->>DD : Open Delivery Dashboard
DD->>API : GET /deliveries/available
API->>DEL : GET /deliveries/available
DEL->>DB : Query pending deliveries
DB-->>DEL : Pending deliveries
DEL-->>API : Available list
API-->>DD : Render Available tab
Rider->>DD : Click Accept
DD->>API : POST /deliveries/ : id/accept
API->>DEL : Claim delivery (status -> assigned)
DEL->>DB : Update delivery + notify roles
DEL-->>API : Assigned delivery
API-->>DD : Show Active tab
Rider->>DD : Mark Picked Up
DD->>API : PATCH /deliveries/ : id/status (picked_up)
API->>DEL : Validate + update + sync order
DEL->>ORD : Update order status if needed
DEL->>DB : Persist timestamps
DEL-->>API : Updated delivery
API-->>DD : Refresh UI
Rider->>DD : Mark In Transit
DD->>API : PATCH /deliveries/ : id/status (in_transit)
API->>DEL : Update + sync order
DEL-->>API : Updated delivery
API-->>DD : Update UI
Rider->>DD : Mark Delivered
DD->>API : PATCH /deliveries/ : id/status (delivered)
API->>DEL : Update + notify waiter/owner/manager
DEL-->>API : Updated delivery
API-->>DD : Show Payment Collected prompt
```

**Diagram sources**
- [DeliveryDashboard.jsx:658-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L658-L717)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

## Detailed Component Analysis

### DeliveryDashboard Component
The DeliveryDashboard orchestrates the driver workflow:
- Tabs: Available, Active, History, Skipped, Stats.
- Auto-refresh every 5 seconds and immediate refresh on tab visibility change.
- Notification bell polls notifications and auto-refreshes when a dispatch notification arrives.
- Embedded mini-map per delivery card showing destination pin and rider marker with polyline route line.
- Step progress tracker visualizes Accepted → Picked Up → On the Way → Delivered.
- Action buttons adapt to current status: Accept/Skip, Pick Up, On the Way, Deliver, Payment Collected.
- Earnings tier display based on total earnings.

```mermaid
flowchart TD
Start(["Open DeliveryDashboard"]) --> LoadAll["loadAll() fetches available, active, completed, stats, skipped"]
LoadAll --> Poll["useAutoRefresh(loadAll, 5000ms)"]
Poll --> Visibility["useVisibilityRefresh(loadAll)"]
Poll --> NotifPoll["Notifications poll every 4s<br/>dispatch notification triggers loadAll()"]
Visibility --> RenderTabs["Render tabs: Available, Active, History, Skipped, Stats"]
NotifPoll --> RenderTabs
RenderTabs --> Actions{"User Action"}
Actions --> |Accept| HandleAccept["POST accept -> assigned"]
Actions --> |Skip| HandleSkip["POST skip -> rejected_by + notify"]
Actions --> |Pickup| HandlePickup["PATCH status picked_up"]
Actions --> |Transit| HandleTransit["PATCH status in_transit"]
Actions --> |Deliver| HandleDeliver["PATCH status delivered"]
Actions --> |Paid| HandlePaid["PATCH status paid"]
HandleAccept --> LoadAll
HandleSkip --> LoadAll
HandlePickup --> LoadAll
HandleTransit --> LoadAll
HandleDeliver --> LoadAll
HandlePaid --> LoadAll
```

**Diagram sources**
- [DeliveryDashboard.jsx:13-32](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L13-L32)
- [DeliveryDashboard.jsx:596-631](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L596-L631)
- [DeliveryDashboard.jsx:658-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L658-L717)

**Section sources**
- [DeliveryDashboard.jsx:13-32](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L13-L32)
- [DeliveryDashboard.jsx:567-631](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L631)
- [DeliveryDashboard.jsx:658-717](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L658-L717)
- [DeliveryDashboard.jsx:800-987](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L800-L987)

### Driver Interface for Order Assignment
- Available tab shows pending deliveries excluding those already skipped by the current rider.
- Accept endpoint claims the delivery atomically using a guarded update; race conditions are prevented by matching only pending rows.
- After acceptance, owner/manager receive notifications prompting dispatch.
- Skip endpoint records rejection and notifies management.

```mermaid
sequenceDiagram
participant Rider as "Driver"
participant DD as "DeliveryDashboard.jsx"
participant API as "services/api.js"
participant DEL as "routes/deliveries.js"
participant DB as "Prisma"
Rider->>DD : View Available
DD->>API : GET /deliveries/available
API->>DEL : Filter pending + NOT rejected_by
DEL->>DB : Query deliveries
DB-->>DEL : Pending list
DEL-->>API : Available
API-->>DD : Render cards
Rider->>DD : Click Accept
DD->>API : POST /deliveries/ : id/accept
API->>DEL : updateMany where status=pending
DEL->>DB : Assign driver + timestamp
DEL-->>API : Assigned delivery
API-->>DD : Switch to Active tab
```

**Diagram sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [DeliveryDashboard.jsx:658-666](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L658-L666)

**Section sources**
- [deliveries.js:69-82](file://biryanibox-backend/routes/deliveries.js#L69-L82)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [DeliveryDashboard.jsx:658-666](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L658-L666)

### Real-Time Location Tracking
- Riders can update their location via a dedicated endpoint that stores latitude, longitude, and last_location_at.
- Staff dashboards consume live locations to render rider markers on a map.
- If GPS is unavailable, the system falls back to geocoding the delivery address.

```mermaid
sequenceDiagram
participant Rider as "Driver App"
participant DD as "DeliveryDashboard.jsx"
participant API as "services/api.js"
participant DEL as "routes/deliveries.js"
participant DB as "Prisma"
Rider->>DD : Enable Map
DD->>DD : navigator.geolocation.getCurrentPosition
DD->>API : PATCH /deliveries/ : id/location {lat, lng}
API->>DEL : Validate ownership + persist coords
DEL->>DB : Update rider_lat, rider_lng, last_location_at
DEL-->>API : Updated delivery
API-->>DD : Refresh map markers
```

**Diagram sources**
- [DeliveryDashboard.jsx:117-131](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L117-L131)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

**Section sources**
- [DeliveryDashboard.jsx:117-131](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L117-L131)
- [deliveries.js:155-182](file://biryanibox-backend/routes/deliveries.js#L155-L182)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

### Delivery Status Updates and Dispatch Flow
- Status transitions are enforced with validation and role checks.
- Pickup requires waiter/manager dispatch; otherwise, the request is rejected.
- Status changes synchronize linked order status to keep customer tracking accurate.
- Dispatch advances order status and notifies the rider.

```mermaid
flowchart TD
A["Status Request"] --> B{"Valid Status?"}
B --> |No| E["Return Invalid Status Error"]
B --> |Yes| C{"Role Check"}
C --> |Not your delivery| F["Return 403 Not Your Delivery"]
C --> |OK| D{"Dispatch Gate for Pickup"}
D --> |Missing Dispatch| G["Return 403 Waiting for Dispatch"]
D --> |Allowed| H["Update Delivery Timestamps"]
H --> I["Sync Order Status"]
I --> J{"Delivered?"}
J --> |Yes| K["Notify Owner/Manager/Waiter"]
J --> |No| L["Return Updated Delivery"]
K --> L
```

**Diagram sources**
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

**Section sources**
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

### Route Optimization and Mapping Integration
- The driver UI uses OpenStreetMap tiles and Leaflet markers to show destination and rider position.
- Distance is computed using Haversine for quick estimates; the backend pricing service uses Google Distance Matrix when configured, otherwise falls back to Haversine with a road factor.
- Estimated travel time is derived from distance and simple heuristics.
- Directions button opens Google Maps with origin set to rider’s GPS when available.

```mermaid
flowchart TD
Start(["Calculate Route Info"]) --> Geo["Geocode Address via Backend Proxy"]
Geo --> MapInit["Initialize Leaflet Map"]
MapInit --> GPSCheck{"GPS Available?"}
GPSCheck --> |Yes| RiderMarker["Place Rider Marker"]
GPSCheck --> |No| DestOnly["Show Destination Only"]
RiderMarker --> Polyline["Draw Polyline to Destination"]
DestOnly --> Polyline
Polyline --> Estimate["Estimate Distance & Time"]
Estimate --> Fees["Compute Fee Tiers"]
Fees --> End(["Display Guidance"])
```

**Diagram sources**
- [DeliveryDashboard.jsx:63-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L63-L161)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

**Section sources**
- [DeliveryDashboard.jsx:63-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L63-L161)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

### Communication Between Drivers and Dispatchers
- Acceptance triggers notifications to owners/managers.
- Dispatch advances order status and notifies the rider to pick up.
- Delivery completion notifies owners/managers/waiters to collect payment.
- Notifications are polled by the driver UI; dispatch notifications trigger immediate reloads.

```mermaid
sequenceDiagram
participant Rider as "Driver"
participant DEL as "routes/deliveries.js"
participant ORD as "routes/orders.js"
participant Notif as "Notification System"
Rider->>DEL : POST accept
DEL->>Notif : Notify Owner/Manager
Rider->>DEL : PATCH dispatch (waiter/manager)
DEL->>ORD : Update order status dispatched
DEL->>Notif : Notify Rider to pickup
Rider->>DEL : PATCH status delivered
DEL->>Notif : Notify Owner/Manager/Waiter for payment
```

**Diagram sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

### Performance Metrics and Operational Analytics
- Today’s earnings and trips displayed prominently.
- Total deliveries, total earnings, today’s trips, and skipped orders shown in stats tab.
- Earnings tiers: Bronze, Silver, Gold based on cumulative earnings.
- Delivery fee guide shows distance-based fee tiers for transparency.

```mermaid
classDiagram
class DeliveryStats {
+total_deliveries
+today_deliveries
+total_earnings
+today_earnings
+total_skipped
}
class TierInfo {
+label
+color
+bg
+icon
}
DeliveryStats --> TierInfo : "computed from total_earnings"
```

**Diagram sources**
- [deliveries.js:125-141](file://biryanibox-backend/routes/deliveries.js#L125-L141)
- [DeliveryDashboard.jsx:727-732](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L727-L732)
- [DeliveryDashboard.jsx:920-981](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L920-L981)

**Section sources**
- [deliveries.js:125-141](file://biryanibox-backend/routes/deliveries.js#L125-L141)
- [DeliveryDashboard.jsx:727-732](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L727-L732)
- [DeliveryDashboard.jsx:920-981](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L920-L981)

## Dependency Analysis
- Frontend dependencies:
  - DeliveryDashboard depends on api.js for all delivery operations.
  - Uses framer-motion for animations and lucide-react icons.
  - Integrates Leaflet via window.L loaded externally.
- Backend dependencies:
  - deliveries.js depends on Prisma for data access and notify utilities for messaging.
  - orders.js integrates delivery records into order responses and live tracking.
  - deliveryPricingService.js depends on Prisma config and optional Google Distance Matrix.
- External integrations:
  - OpenStreetMap tiles and Nominatim via backend proxy.
  - Google Maps Distance Matrix for precise routing and duration.

```mermaid
graph LR
DD["DeliveryDashboard.jsx"] --> API["services/api.js"]
API --> DEL["routes/deliveries.js"]
API --> ORD["routes/orders.js"]
DEL --> PRS["services/deliveryPricingService.js"]
PRS --> GMAP["Google Distance Matrix"]
DEL --> MAP["Nominatim Proxy"]
CMD["Dashboard.jsx"] --> DEL
```

**Diagram sources**
- [DeliveryDashboard.jsx:1-12](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L12)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

**Section sources**
- [DeliveryDashboard.jsx:1-12](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L12)
- [api.js:330-339](file://biryanibox-frontend/src/services/api.js#L330-L339)
- [deliveries.js:47-67](file://biryanibox-backend/routes/deliveries.js#L47-L67)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [Dashboard.jsx:7471-7505](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7471-L7505)

## Performance Considerations
- Polling intervals:
  - DeliveryDashboard polls every 5 seconds; notifications poll every 4 seconds.
  - Consider increasing intervals or switching to WebSocket for high-frequency updates.
- Geolocation and mapping:
  - Use navigator.geolocation efficiently; avoid excessive re-renders.
  - Prefer stored rider_lat/rider_lng over repeated geocoding.
- Pricing calculations:
  - Cache Google Distance Matrix results where possible.
  - Use Haversine fallback for offline or low-connectivity scenarios.
- Database queries:
  - Use projections to minimize payload size.
  - Batch-fetch related entities (e.g., items, deliveries) to reduce round-trips.
- UI responsiveness:
  - Debounce heavy computations like fee tiers and distance estimates.
  - Use lazy loading for maps and large lists.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Map not loading:
  - Ensure window.L (Leaflet) is present and index.html loads it.
  - Verify backend geocoding returns valid coordinates.
- GPS permission denied:
  - Fallback to destination-only view; still show map and directions.
- Accept race condition:
  - Backend guards with WHERE status=pending; ensure client retries only once.
- Pickup blocked:
  - Waiter/manager must dispatch first; check dispatcher notifications.
- Status sync mismatch:
  - Delivery status updates should sync order status; verify order endpoint reflects latest status.

**Section sources**
- [DeliveryDashboard.jsx:63-161](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L63-L161)
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

## Conclusion
The DeliveryDashboard provides a robust driver interface for managing deliveries end-to-end. It integrates real-time location tracking, mapping services, and communication flows between drivers and dispatchers. The backend enforces secure and consistent state transitions while providing performance metrics and operational analytics. By following the guidelines here, teams can extend delivery features, optimize the driver experience, and maintain reliable performance under varying network conditions.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Implementation Guidelines for New Delivery Features
- Add new status transitions:
  - Extend VALID status list in backend route.
  - Update order status mapping in orders integration.
  - Reflect new steps in DeliveryCard progress tracker.
- Enhance route optimization:
  - Integrate turn-by-turn navigation via external APIs.
  - Store historical routes for analytics.
- Improve driver UX:
  - Add haptic feedback for key actions.
  - Provide voice prompts for hands-free operation.
- Expand analytics:
  - Track average delivery time per distance tier.
  - Monitor skip rates and reasons.

[No sources needed since this section provides general guidance]