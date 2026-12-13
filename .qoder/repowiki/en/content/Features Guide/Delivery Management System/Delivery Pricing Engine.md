# Delivery Pricing Engine

<cite>
**Referenced Files in This Document**
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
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
The Delivery Pricing Engine calculates delivery fees for orders based on distance, configurable pricing rules, time-based surcharges, order value conditions, and optional surge multipliers. It integrates with the Google Distance Matrix API when available and falls back to a Haversine straight-line estimate with a road factor when coordinates are provided or when the external service is unavailable. The engine reads its configuration from Postgres through Prisma and exposes REST endpoints for calculation, configuration retrieval, and configuration updates.

This document explains how pricing is computed, how configuration is stored and updated, how errors are handled, and how pricing affects order totals and delivery records. It also clarifies that geocoding uses Google Maps rather than Nominatim in this codebase.

## Project Structure
The pricing feature spans backend routes, a dedicated service module, database schema, checkout and order creation flows, and frontend API helpers.

```mermaid
graph TB
subgraph "Frontend"
FE_API["src/services/api.js"]
end
subgraph "Backend Express"
ROUTE["routes/deliveryPricing.js"]
CHECKOUT["routes/checkout.js"]
ORDERS["routes/orders.js"]
end
subgraph "Pricing Service"
SERVICE["services/deliveryPricingService.js"]
end
subgraph "Database"
PRISMA["prisma/schema.prisma<br/>DeliveryPricing model"]
end
subgraph "External Services"
GOOGLE["Google Distance Matrix API"]
end
FE_API --> ROUTE
FE_API --> CHECKOUT
FE_API --> ORDERS
ROUTE --> SERVICE
CHECKOUT --> SERVICE
ORDERS --> SERVICE
SERVICE --> PRISMA
SERVICE --> GOOGLE
```

**Diagram sources**
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)

**Section sources**
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)

## Core Components
- Pricing service: Implements distance resolution, base and per-kilometer charges, peak-hour and late-night surcharges, small-order fee logic, free-delivery thresholds, and surge multiplier application. It also seeds an active pricing configuration row if none exists.
- Pricing route: Exposes calculate, get config, and update config endpoints with input validation and role-based authorization for updates.
- Database model: Stores all pricing parameters including base price, base kilometers, per-km rate, maximum delivery radius, peak hours windows, late-night window, small-order and free-delivery thresholds, and surge settings.
- Checkout and orders integration: Both flows call the pricing service during order creation to compute delivery fees and persist them into order and delivery records.
- Frontend helper: Provides methods to calculate delivery fees, fetch current pricing configuration, and update it (owner/manager only).

**Section sources**
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)

## Architecture Overview
The pricing flow begins with either a customer-facing calculation request or an internal order creation path. The route layer validates inputs and delegates to the service. The service resolves distance via Google Distance Matrix when configured; otherwise it estimates using Haversine plus a road factor when coordinates are provided, or applies conservative defaults for plain addresses. Time-based surcharges and order-value conditions are applied before computing the final fee. Results are returned to the caller and used to populate order totals and delivery records.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Route as "deliveryPricing.js"
participant Service as "deliveryPricingService.js"
participant DB as "Postgres (Prisma)"
participant GMaps as "Google Distance Matrix API"
Client->>Route : POST /api/delivery-pricing/calculate {destination, orderValue, time}
Route->>Service : calculateDeliveryPrice(destination, orderValue, time)
Service->>DB : getPricingConfig()
DB-->>Service : active DeliveryPricing row
Service->>GMaps : getDistanceFromGoogle(destStr)
alt Google returns OK
GMaps-->>Service : distanceKm, durationMins
else Fallback
Service->>Service : haversine + road factor or default estimate
end
Service->>Service : apply base, per-km, peak/late-night, surge, small-order, free-delivery
Service-->>Route : PricingResult
Route-->>Client : {success, data|error}
```

**Diagram sources**
- [deliveryPricing.js:39-61](file://biryanibox-backend/routes/deliveryPricing.js#L39-L61)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:77-96](file://biryanibox-backend/services/deliveryPricingService.js#L77-L96)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

## Detailed Component Analysis

### Pricing Calculation Algorithm
The core algorithm computes the delivery fee by combining several components:
- Base price and per-kilometer charge beyond a base distance.
- Peak hour and late night surcharges based on time windows.
- Optional surge multiplier applied to the subtotal of base, distance, and time charges.
- Small-order fee when the cart value is below a threshold.
- Free delivery when the cart value meets or exceeds the free-delivery threshold.
- Hard cap on maximum delivery distance.

```mermaid
flowchart TD
Start(["Start"]) --> LoadCfg["Load active DeliveryPricing config"]
LoadCfg --> DestCheck{"Destination present?"}
DestCheck --> |No| ErrDest["Return error: destination required"]
DestCheck --> |Yes| ResolveDist["Resolve distance:<br/>Google Distance Matrix<br/>or Haversine + road factor<br/>or default estimate"]
ResolveDist --> CapCheck{"distanceKm <= max_delivery_km?"}
CapCheck --> |No| ErrCap["Return error: beyond max km"]
CapCheck --> |Yes| BaseCharge["Base price + per-km charge"]
BaseCharge --> TimeSurcharge["Apply peak-hour or late-night surcharge"]
TimeSurcharge --> SurgeCheck{"surge_active && multiplier > 1?"}
SurgeCheck --> |Yes| ApplySurge["Multiply rawFee by surge_multiplier"]
SurgeCheck --> |No| SkipSurge["Keep rawFee"]
ApplySurge --> SmallOrder["Add small-order fee if below threshold"]
SkipSurge --> SmallOrder
SmallOrder --> FreeCheck{"orderValue >= free_delivery_threshold?"}
FreeCheck --> |Yes| FreeFee["deliveryFee = 0"]
FreeCheck --> |No| RoundFee["deliveryFee = round(rawFee + smallOrderFee)"]
FreeFee --> Return(["Return PricingResult"])
RoundFee --> Return
ErrDest --> End(["End"])
ErrCap --> End
```

**Diagram sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

**Section sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

### Geocoding and Distance Resolution
- Preferred method: Google Distance Matrix API when `GOOGLE_MAPS_API_KEY` is set. Returns driving distance and duration.
- Coordinate fallback: If the destination includes latitude and longitude, the service computes straight-line distance using the Haversine formula and applies a 25% road factor to approximate actual driving distance.
- Address-only fallback: If no API key is configured and coordinates are not provided, the service uses conservative defaults for distance and duration.

Important note: The repository does not integrate Nominatim for address geocoding. Address-to-coordinate conversion is not implemented here; the service accepts either an address string or a coordinate object. When only an address string is provided without a Google API key, it cannot resolve coordinates and uses estimated defaults.

**Section sources**
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:142-164](file://biryanibox-backend/services/deliveryPricingService.js#L142-L164)

### Pricing Rules Configuration
Configuration is stored in the `DeliveryPricing` table and includes:
- Base pricing: `base_price`, `base_km`, `per_km_rate`, `max_delivery_km`.
- Time-based surcharges: `peak_hour_charge`, `peak_hours` (JSON array of `{start,end}`), `late_night_charge`, `late_night_start`, `late_night_end`.
- Order-value conditions: `small_order_fee`, `small_order_threshold`, `free_delivery_threshold`.
- Surge pricing: `surge_multiplier`, `surge_active`.

The service ensures an active configuration row exists and seeds a default one if needed. Updates are restricted to owner or manager roles.

```mermaid
classDiagram
class DeliveryPricing {
+string id
+string name
+boolean is_active
+float base_price
+float base_km
+float per_km_rate
+float max_delivery_km
+float peak_hour_charge
+json peak_hours
+float late_night_charge
+int late_night_start
+int late_night_end
+float small_order_fee
+float small_order_threshold
+float free_delivery_threshold
+float surge_multiplier
+boolean surge_active
+datetime createdAt
+datetime updatedAt
}
```

**Diagram sources**
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)

**Section sources**
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [deliveryPricingService.js:77-96](file://biryanibox-backend/services/deliveryPricingService.js#L77-L96)
- [deliveryPricing.js:72-90](file://biryanibox-backend/routes/deliveryPricing.js#L72-L90)

### API Endpoints
- POST `/api/delivery-pricing/calculate`: Requires authentication. Accepts `destination` (string or `{lat,lng}`), optional `orderValue`, and optional `time`. Returns success with pricing result or error with distance information.
- GET `/api/delivery-pricing/config`: Requires authentication. Returns the active pricing configuration.
- PUT `/api/delivery-pricing/config`: Requires owner or manager role. Updates the active pricing configuration.

```mermaid
sequenceDiagram
participant FE as "Frontend api.js"
participant Route as "deliveryPricing.js"
participant Service as "deliveryPricingService.js"
FE->>Route : POST /api/delivery-pricing/calculate
Route->>Service : calculateDeliveryPrice(...)
Service-->>Route : PricingResult
Route-->>FE : {success, data|error}
FE->>Route : GET /api/delivery-pricing/config
Route->>Service : getPricingConfig()
Service-->>Route : DeliveryPricing row
Route-->>FE : {success, data}
FE->>Route : PUT /api/delivery-pricing/config
Route->>Route : role check (owner/manager)
Route->>Service : getPricingConfig()
Route->>Service : prisma.deliveryPricing.update(...)
Route-->>FE : {success, data, message}
```

**Diagram sources**
- [deliveryPricing.js:39-90](file://biryanibox-backend/routes/deliveryPricing.js#L39-L90)
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)

**Section sources**
- [deliveryPricing.js:39-90](file://biryanibox-backend/routes/deliveryPricing.js#L39-L90)
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)

### Integration with Delivery Creation Workflow
Both checkout and order creation paths use the pricing service to compute delivery fees for delivery orders:
- Checkout: Computes `deliveryFee` and `deliveryDistanceKm`, persists them into the order record, and creates a delivery record with those values.
- Orders: Computes `deliveryFee` similarly and persists it into the order record.

If the pricing service throws an exception, both flows apply a safe fallback fee so order placement can continue even when the service is temporarily unavailable.

```mermaid
sequenceDiagram
participant Checkout as "checkout.js"
participant Orders as "orders.js"
participant Service as "deliveryPricingService.js"
participant DB as "Postgres (Prisma)"
Checkout->>Service : calculateDeliveryPrice(delivery_address, subtotal)
Service-->>Checkout : PricingResult
Checkout->>DB : Create Order with delivery_fee, distance_km
Checkout->>DB : Create Delivery with delivery_fee, distance_km
Orders->>Service : calculateDeliveryPrice(delivery_address, subtotal)
Service-->>Orders : PricingResult
Orders->>DB : Create Order with delivery_fee, distance_km
```

**Diagram sources**
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [checkout.js:201-221](file://biryanibox-backend/routes/checkout.js#L201-L221)
- [checkout.js:296-319](file://biryanibox-backend/routes/checkout.js#L296-L319)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [orders.js:675-707](file://biryanibox-backend/routes/orders.js#L675-L707)

**Section sources**
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [checkout.js:201-221](file://biryanibox-backend/routes/checkout.js#L201-L221)
- [checkout.js:296-319](file://biryanibox-backend/routes/checkout.js#L296-L319)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [orders.js:675-707](file://biryanibox-backend/routes/orders.js#L675-L707)

### Examples of Pricing Calculations
Below are conceptual scenarios illustrating how the engine behaves. These examples describe outcomes based on the algorithm and configuration fields; they do not include specific numeric outputs.

- Short distance within base kilometers: Only the base price applies unless other surcharges or small-order fees apply.
- Long distance beyond base kilometers: Base price plus per-kilometer charge for distance beyond `base_km`.
- Peak hour order: Adds peak-hour surcharge to the base and distance charges.
- Late-night order: Adds late-night surcharge instead of peak-hour surcharge when within the configured late-night window.
- Surge pricing enabled: Multiplies the subtotal of base, distance, and time charges by the surge multiplier.
- Small order below threshold: Adds small-order fee to the raw fee.
- Free delivery above threshold: Delivery fee becomes zero regardless of other charges.
- Beyond maximum delivery radius: Returns an error indicating the location is outside the supported range.

These scenarios map directly to the algorithm steps and configuration fields documented earlier.

[No sources needed since this section provides conceptual examples]

### Error Handling for Failed Geocoding Requests
- Missing destination: The service returns an error indicating the destination is required.
- Outside maximum delivery radius: The service returns an error with the distance text and maximum allowed kilometers.
- Google API failure or timeout: The service logs warnings and falls back to estimation or defaults.
- External service exceptions: Checkout and orders catch exceptions and apply a safe fallback fee to keep order creation resilient.

**Section sources**
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:138-172](file://biryanibox-backend/services/deliveryPricingService.js#L138-L172)
- [checkout.js:140-154](file://biryanibox-backend/routes/checkout.js#L140-L154)
- [orders.js:608-619](file://biryanibox-backend/routes/orders.js#L608-L619)

### Performance Optimization Techniques for Location-Based Pricing
- Prefer Google Distance Matrix when configured to avoid inaccurate estimates and reduce manual adjustments.
- Provide coordinates when possible to enable Haversine estimation with a road factor, which avoids extra network calls when Google is unavailable.
- Cache configuration reads at the application level if frequent access patterns are observed, while ensuring updates propagate correctly.
- Use timeouts on external HTTP requests to prevent blocking the request pipeline.
- Validate and normalize inputs early in the route layer to minimize downstream work.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The pricing system has clear boundaries between route handling, service logic, database persistence, and external APIs.

```mermaid
graph LR
FE_API["Frontend api.js"] --> ROUTE["routes/deliveryPricing.js"]
ROUTE --> SERVICE["services/deliveryPricingService.js"]
CHECKOUT["routes/checkout.js"] --> SERVICE
ORDERS["routes/orders.js"] --> SERVICE
SERVICE --> DB["prisma/schema.prisma<br/>DeliveryPricing"]
SERVICE --> GOOGLE["Google Distance Matrix API"]
```

**Diagram sources**
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)

**Section sources**
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [schema.prisma:1012-1048](file://biryanibox-backend/prisma/schema.prisma#L1012-L1048)
- [checkout.js:136-154](file://biryanibox-backend/routes/checkout.js#L136-L154)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [api.js:440-457](file://biryanibox-frontend/src/services/api.js#L440-L457)

## Performance Considerations
- External API latency: Google Distance Matrix calls introduce network latency; ensure timeouts are configured and fallbacks are robust.
- Estimation accuracy: Haversine with a road factor approximates driving distance but may differ from real routes; prefer Google when available.
- Configuration caching: Frequent reads of pricing configuration could benefit from short-lived caching to reduce database load.
- Input validation: Early validation reduces unnecessary computation and prevents invalid states.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Destination missing: Ensure the client sends a valid address string or coordinate object.
- Outside service area: Update `max_delivery_km` in the pricing configuration to expand coverage or inform customers of service limits.
- Google API failures: Verify `GOOGLE_MAPS_API_KEY` and network connectivity; the service will fall back to estimation or defaults.
- Unexpected fees: Review `base_price`, `per_km_rate`, `peak_hours`, `late_night_start/end`, `small_order_threshold`, `free_delivery_threshold`, and `surge_multiplier`.
- Role restrictions: Only owners and managers can update pricing configuration; verify user roles when encountering permission errors.

**Section sources**
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:138-172](file://biryanibox-backend/services/deliveryPricingService.js#L138-L172)
- [deliveryPricing.js:72-90](file://biryanibox-backend/routes/deliveryPricing.js#L72-L90)

## Conclusion
The Delivery Pricing Engine provides a flexible, configurable approach to calculating delivery fees. It supports distance-based charges, time-based surcharges, order-value conditions, and surge pricing. While it integrates with Google Distance Matrix for accurate distances, it gracefully falls back to estimation when necessary. Configuration is centralized in Postgres and accessible via secure endpoints. The engine integrates cleanly with checkout and order creation flows, ensuring consistent totals and delivery records. For improved accuracy and performance, prefer Google Distance Matrix and consider caching strategies for configuration reads.

[No sources needed since this section summarizes without analyzing specific files]