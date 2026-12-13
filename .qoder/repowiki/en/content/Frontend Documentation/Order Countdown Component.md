# Order Countdown Component

<cite>
**Referenced Files in This Document**
- [OrderCountdown.jsx](file://biryanibox-frontend/src/components/OrderCountdown.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
- [Games.jsx](file://biryanibox-frontend/src/pages/Games.jsx)
- [ProfileHub.jsx](file://biryanibox-frontend/src/pages/ProfileHub.jsx)
- [orders.js](file://biryanibox-backend/routes/orders.js)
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
The Order Countdown component is a React UI element that displays a live MM:SS countdown for an order, switching to total elapsed time when the order reaches a terminal state. It supports multiple order types (delivery, pickup, takeaway, dine-in), includes a one-shot confetti celebration on completion, and adapts its ETA calculation based on kitchen cooking windows and delivery distance. The component is used across several customer-facing pages to provide real-time order tracking.

## Project Structure
The component lives under the frontend components directory and is consumed by multiple pages. The backend defines order status transitions and timestamps that influence how the countdown behaves.

```mermaid
graph TB
subgraph "Frontend"
OC["OrderCountdown.jsx"]
CART["Cart.jsx"]
OH["OrderHistory.jsx"]
GAMES["Games.jsx"]
PROFILE["ProfileHub.jsx"]
end
subgraph "Backend"
ORDERS["routes/orders.js"]
end
CART --> OC
OH --> OC
GAMES --> OC
PROFILE --> OC
OC -. reads order fields .-> ORDERS
```

**Diagram sources**
- [OrderCountdown.jsx:1-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L1-L206)
- [Cart.jsx:190-389](file://biryanibox-frontend/src/pages/Cart.jsx#L190-L389)
- [OrderHistory.jsx:140-339](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L140-L339)
- [Games.jsx:95-110](file://biryanibox-frontend/src/pages/Games.jsx#L95-L110)
- [ProfileHub.jsx:165-364](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L165-L364)
- [orders.js:84-105](file://biryanibox-backend/routes/orders.js#L84-L105)

**Section sources**
- [OrderCountdown.jsx:1-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L1-L206)
- [Cart.jsx:190-389](file://biryanibox-frontend/src/pages/Cart.jsx#L190-L389)
- [OrderHistory.jsx:140-339](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L140-L339)
- [Games.jsx:95-110](file://biryanibox-frontend/src/pages/Games.jsx#L95-L110)
- [ProfileHub.jsx:165-364](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L165-L364)
- [orders.js:84-105](file://biryanibox-backend/routes/orders.js#L84-L105)

## Core Components
- OrderCountdown: A self-contained React component that renders a live timer, progress bar, ETA label, and optional party blast animation upon completion. It accepts an order object and optional className.

Key responsibilities:
- Compute ETA based on order type and distance
- Track elapsed vs remaining time
- Switch to total time once terminal
- Fire one-shot celebration per order per tab
- Respect reduced motion preferences

**Section sources**
- [OrderCountdown.jsx:1-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L1-L206)

## Architecture Overview
The component integrates with pages that supply order data. It does not fetch data itself; it consumes props. Terminal states are defined locally within the component and align with backend-defined statuses.

```mermaid
sequenceDiagram
participant Page as "Consumer Page"
participant OC as "OrderCountdown"
participant OS as "Order State (props)"
participant Timer as "setInterval"
participant Storage as "sessionStorage"
Page->>OC : render({ order })
OC->>OS : read created_at, status, order_type, distance_km
OC->>Timer : start 1s tick if not terminal
OC->>OC : compute ETA from order_type + distance
OC-->>Page : render MM : SS, ETA label, progress bar
Note over OC : On terminal, stop timer
OC->>Storage : mark party burst once per order/tab
OC-->>Page : show completion banner + confetti
```

**Diagram sources**
- [OrderCountdown.jsx:86-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L86-L206)

## Detailed Component Analysis

### OrderCountdown Component
The component encapsulates all logic for displaying and animating the countdown. It uses:
- Local state for current time and celebration flag
- Effects to manage interval and one-shot celebration
- Pure functions to calculate ETA and finish time
- Framer Motion for confetti and accessibility via useReducedMotion

```mermaid
classDiagram
class OrderCountdown {
+order
+className
-startMs
-done
-cancelled
-now
-blasting
+render()
}
class PartyBlast {
+render()
}
OrderCountdown --> PartyBlast : "conditional"
```

**Diagram sources**
- [OrderCountdown.jsx:55-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L55-L206)

#### Data Flow and Logic
- ETA computation:
  - Uses order_type to select a base cooking window
  - Adds travel minutes for delivery orders based on distance_km
- Finish time:
  - Prefers event-specific timestamps (paid_at, served_at, etc.)
  - Falls back to updated_at or now
- Display:
  - Shows remaining seconds until ETA while active
  - Shows elapsed seconds after terminal or overdue
  - Progress bar reflects percentage cooked relative to ETA

```mermaid
flowchart TD
Start(["Start"]) --> ReadOrder["Read order fields"]
ReadOrder --> ComputeETA["Compute ETA<br/>cooking_window + travel_minutes"]
ComputeETA --> AnchorTime["Determine anchor time<br/>cooking_started_at or created_at"]
AnchorTime --> NowTick{"Terminal?"}
NowTick --> |No| Tick["Update now every second"]
Tick --> ShowRemaining["Show remaining seconds"]
ShowRemaining --> RenderUI["Render UI"]
NowTick --> |Yes| FinishTime["Compute finish time"]
FinishTime --> ShowElapsed["Show elapsed seconds"]
ShowElapsed --> Celebrate{"Party already fired?"}
Celebrate --> |No| FireBurst["Fire one-shot confetti"]
Celebrate --> |Yes| SkipBurst["Skip burst"]
FireBurst --> RenderUI
SkipBurst --> RenderUI
RenderUI --> End(["End"])
```

**Diagram sources**
- [OrderCountdown.jsx:27-54](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L27-L54)
- [OrderCountdown.jsx:86-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L86-L206)

#### Integration Points
- Consumed by:
  - Cart page (inline and full-page modes)
  - Order History page
  - Games page (tracking section)
  - Profile Hub page
- All consumers pass an order object containing at least:
  - created_at
  - status
  - order_type
  - distance_km (for delivery)
  - cooking_started_at (optional)
  - paid_at / served_at / delivered_at / collected_at / picked_up_at (terminal timestamps)

**Section sources**
- [OrderCountdown.jsx:1-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L1-L206)
- [Cart.jsx:190-389](file://biryanibox-frontend/src/pages/Cart.jsx#L190-L389)
- [OrderHistory.jsx:140-339](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L140-L339)
- [Games.jsx:95-110](file://biryanibox-frontend/src/pages/Games.jsx#L95-L110)
- [ProfileHub.jsx:165-364](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L165-L364)

## Dependency Analysis
- External libraries:
  - lucide-react icons
  - framer-motion animations
- Internal dependencies:
  - None directly; relies on parent pages to supply order data
- Backend alignment:
  - Terminal statuses include served, paid, delivered, collected, picked_up, cancelled
  - Status transitions and permissions are defined in backend routes

```mermaid
graph LR
OC["OrderCountdown.jsx"] --> LUCIDE["lucide-react"]
OC --> FRAMER["framer-motion"]
OC -.consumes order fields.-> BACK["orders.js (status definitions)"]
```

**Diagram sources**
- [OrderCountdown.jsx:1-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L1-L206)
- [orders.js:84-105](file://biryanibox-backend/routes/orders.js#L84-L105)

**Section sources**
- [OrderCountdown.jsx:1-206](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L1-L206)
- [orders.js:84-105](file://biryanibox-backend/routes/orders.js#L84-L105)

## Performance Considerations
- Interval management:
  - Only runs while order is not terminal; cleans up on unmount or terminal transition
- Animation performance:
  - Confetti particles are deterministic and disabled when reduced motion is enabled
- Rendering efficiency:
  - Minimal re-renders due to single-second updates and stable keys
- Memory usage:
  - sessionStorage guard prevents repeated bursts per tab

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Timer not updating:
  - Ensure order.status is not terminal; terminal stops the interval
- ETA looks incorrect:
  - Verify order_type and distance_km are present for delivery orders
  - Check cooking_started_at vs created_at anchoring behavior
- Celebration fires repeatedly:
  - Confirm sessionStorage key uniqueness per order_id/order_number
- Reduced motion:
  - Party blast is skipped when user prefers reduced motion

**Section sources**
- [OrderCountdown.jsx:93-110](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L93-L110)
- [OrderCountdown.jsx:32-44](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L32-L44)
- [OrderCountdown.jsx:55-79](file://biryanibox-frontend/src/components/OrderCountdown.jsx#L55-L79)

## Conclusion
The Order Countdown component provides a robust, accessible, and visually engaging way to communicate order progress. It cleanly separates concerns by consuming order data through props, computing ETA based on order type and distance, and handling terminal states gracefully. Its integration points across multiple pages demonstrate consistent usage patterns and reliable behavior.

[No sources needed since this section summarizes without analyzing specific files]