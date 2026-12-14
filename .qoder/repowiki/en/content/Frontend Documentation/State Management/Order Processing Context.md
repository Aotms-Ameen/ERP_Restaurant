# Order Processing Context

<cite>
**Referenced Files in This Document**
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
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
This document explains the order processing state management system centered on the frontend `OrderContext`. It covers the full order lifecycle from creation to completion, status transitions, real-time updates, backend integration, validation, payment flow coordination, and order history tracking. It also shows how components consume order state, handle asynchronous operations, manage UI states, and recover from failures with enhanced error handling for resilient API responses.

## Project Structure
The order processing feature spans three main areas:
- Frontend context that owns order state, menu/ingredient data, coupon logic, and API orchestration with robust error handling.
- Frontend pages that drive checkout and display live order tracking plus history.
- Backend routes that enforce business rules, validate orders, compute totals, persist records, and notify staff.

```mermaid
graph TB
subgraph "Frontend"
OC["OrderContext.jsx"]
CHK["Checkout.jsx"]
OH["OrderHistory.jsx"]
API["services/api.js"]
end
subgraph "Backend"
ORD["routes/orders.js"]
end
CHK --> OC
OH --> API
OC --> API
API --> ORD
```

**Diagram sources**
- [OrderContext.jsx:1-302](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L302)
- [api.js:166-189](file://biryanibox-frontend/src/services/api.js#L166-L189)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)

**Section sources**
- [OrderContext.jsx:1-302](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L302)
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [OrderHistory.jsx:1-1211](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L1211)

## Core Components
- OrderProvider (OrderContext): Holds orders, ingredients, menu, coupons, and exposes actions such as createOrder, updateOrderStatus, acknowledgeOrder, deleteOrder, updateOrderEstimate, loadOrders, and financial/reorder helpers. It polls for updates and normalizes backend responses into a consistent shape with enhanced error handling for non-array responses.
- Checkout page: Collects order type, delivery details, dynamic pricing, reward coupons, and payment method; calls the checkout endpoint and navigates to confirmation.
- OrderHistory page: Displays active and completed orders with auto-refresh, step visualization per order type, feedback submission, address management, and rewards tracking.
- API layer: Centralized fetch wrapper with token handling, 401 cleanup, error normalization, and typed endpoints for orders, cart, users, deliveries, loyalty, etc.
- Backend orders route: Validates input, computes totals, persists orders/items, deducts inventory, notifies staff, enforces role-based status transitions, and returns normalized payloads.

Key responsibilities:
- State ownership and normalization in OrderContext with defensive array handling.
- User-facing flows in Checkout and OrderHistory.
- Business rule enforcement and persistence in backend orders route.
- Cross-cutting concerns (auth, errors, polling) in api.js and OrderContext.

**Section sources**
- [OrderContext.jsx:6-302](file://biryanibox-frontend/src/context/OrderContext.jsx#L6-L302)
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)
- [OrderHistory.jsx:16-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L16-L254)
- [api.js:25-69](file://biryanibox-frontend/src/services/api.js#L25-L69)
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)

## Architecture Overview
The system coordinates between UI, context, API, and backend services. The OrderContext is the single source of truth for orders and related data in the frontend. It orchestrates API calls, maintains local state, and provides hooks/actions to components with enhanced resilience against malformed API responses.

```mermaid
sequenceDiagram
participant U as "User"
participant C as "Checkout.jsx"
participant O as "OrderContext.jsx"
participant A as "api.js"
participant B as "orders.js"
U->>C : Fill form, choose payment
C->>A : POST /checkout
A->>B : Route handler
B-->>A : { success, data }
A-->>C : Response
C->>O : createOrder(cart, table, waiter, customerName, deliveryParams)
O->>A : POST /orders
A->>B : Create order + items + notifications
B-->>A : Created order payload
A-->>O : Normalized order
O->>O : setOrders([newOrder, ...prev])
O-->>C : { success, orderId }
C->>C : clearCart(), navigate to confirmation
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)
- [api.js:166-189](file://biryanibox-frontend/src/services/api.js#L166-L189)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)

## Detailed Component Analysis

### OrderContext: State and Lifecycle Management
Responsibilities:
- Load menu and ingredients once at startup.
- Load orders based on user role (customer vs staff), with periodic polling and enhanced error handling.
- Provide createOrder, updateOrderStatus, acknowledgeOrder, deleteOrder, updateOrderEstimate, and utility functions.
- Normalize backend responses via normalizeOrder with defensive array handling.
- Manage local coupons and customer notification banner.

Lifecycle highlights:
- Initial load: menu, ingredients (staff only), orders (role-aware).
- Polling: every 10 seconds to keep dashboards in sync.
- Creation: builds payload, calls ordersAPI.create, inserts new order at top, sets isNew flag, shows customer notification, refreshes ingredients.
- Status updates: merges server response or falls back to optimistic update, clears isNew.
- Estimate nudging: optimistic delta then confirm with server; roll back on failure by reloading orders.

Enhanced Error Handling:
- Non-array responses from ordersAPI.history and ordersAPI.getAll are safely handled by defaulting to empty arrays, preventing crashes when backend returns unexpected data types.
- Array.isArray() checks ensure that even if the API returns null, undefined, or an object instead of an array, the UI remains stable and displays an empty order list rather than throwing errors.

```mermaid
flowchart TD
Start(["createOrder entry"]) --> Build["Build payload<br/>items, table, order_type,<br/>contact, delivery fields"]
Build --> CallAPI["ordersAPI.create(payload)"]
CallAPI --> Success{"Success?"}
Success -- Yes --> Insert["Normalize order<br/>setOrders([new,...])<br/>show notification<br/>refresh ingredients"]
Success -- No --> ReturnErr["Return { error }"]
Insert --> End(["Return { success, orderId }"])
ReturnErr --> End
```

**Diagram sources**
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)

**Section sources**
- [OrderContext.jsx:27-89](file://biryanibox-frontend/src/context/OrderContext.jsx#L27-L89)
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)
- [OrderContext.jsx:173-218](file://biryanibox-frontend/src/context/OrderContext.jsx#L173-L218)
- [api.js:367-413](file://biryanibox-frontend/src/services/api.js#L367-L413)

### Backend Orders Route: Validation, Persistence, and Transitions
Validation and computation:
- Input validation for items, contact info, delivery address, and guest ordering constraints.
- Menu item existence and availability checks.
- Delivery fee calculation via pricing service with fallback.
- Subtotal, discounts, and total computation.
- Guest table verification and waiter assignment logic.

Persistence and side effects:
- Creates order and order items.
- Deducts ingredient stock.
- Increments customer order count.
- Notifies chefs, managers, waiters, and riders depending on order type.
- Marks tables occupied/released appropriately.

Status transitions:
- Enforces role permissions and valid next statuses.
- Chef constraint: only one chef can accept an order.
- Waiter zone constraints for dine-in vs delivery/pickup.
- Delivery role restrictions for marking paid.
- Timestamps for cooking start/completion/served/paid.
- Loyalty points on paid and rating feedback.

```mermaid
flowchart TD
VStart(["POST /orders"]) --> Validate["Validate items, contact,<br/>address, guest/table"]
Validate --> MenuCheck["Check menu items exist & available"]
MenuCheck --> Pricing["Compute delivery fee"]
Pricing --> Totals["Compute subtotal/discounts/total"]
Totals --> Persist["Create order + items"]
Persist --> Inventory["Deduct ingredients"]
Inventory --> Notify["Notify chefs/managers/waiters/riders"]
Notify --> Done(["201 Created"])
```

**Diagram sources**
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)

**Section sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)
- [orders.js:868-1152](file://biryanibox-backend/routes/orders.js#L868-L1152)

### Checkout Page: Form Flow and Asynchronous Submission
Flow:
- Reads cart and user context.
- Supports order type toggle and dynamic delivery pricing.
- Applies reward coupons and calculates grand total.
- Submits checkout payload including payment_method, order_type, delivery fields, and discount fields.
- On success, stores order number, earns points, clears cart, shows confirmation, and navigates home after delay.

Error handling:
- Shows validation errors for missing delivery address.
- Displays generic error message on failure.
- Disables submit while loading.

```mermaid
sequenceDiagram
participant U as "User"
participant P as "Checkout.jsx"
participant A as "api.js"
participant B as "orders.js"
U->>P : Select order type, address, payment
P->>A : POST /checkout
A->>B : Process checkout
B-->>A : { order, loyalty_points_earned }
A-->>P : Response
P->>P : Set orderNumber, earnedPoints, clearCart()
P->>P : Show confirmation, navigate home
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [api.js:162-166](file://biryanibox-frontend/src/services/api.js#L162-L166)

**Section sources**
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)
- [Checkout.jsx:315-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L315-L405)

### Order History: Real-Time Tracking and History Tabs
Features:
- Auto-refresh every 15 seconds using a ref-based hook to avoid stale closures.
- Splits orders into Active vs History based on status and order type.
- Renders LiveOrderCard with step indicators tailored to delivery, pickup, and dine-in.
- Provides feedback form, addresses tab, announcements, and rewards tracker.

Real-time behavior:
- Uses ordersAPI.history to fetch all orders for the current user.
- Filters active orders by status and order type.
- History tab shows paid/cancelled/delivered orders.

Enhanced Resilience:
- The underlying OrderContext now includes defensive array handling for API responses, ensuring that even if the backend returns unexpected data types, the order history page continues to function without crashing.

```mermaid
flowchart TD
HStart(["OrderHistory mount"]) --> Fetch["ordersAPI.history(uid)"]
Fetch --> Split["Split into active vs history"]
Split --> RenderActive["Render LiveOrderCard per order"]
Split --> RenderHistory["Render completed orders"]
RenderActive --> AutoRefresh["useAutoRefresh(fetchOrders, 15000)"]
RenderHistory --> AutoRefresh
AutoRefresh --> Fetch
```

**Diagram sources**
- [OrderHistory.jsx:35-43](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L35-L43)
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)

**Section sources**
- [OrderHistory.jsx:16-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L16-L254)
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [OrderHistory.jsx:1194-1200](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1194-L1200)

## Dependency Analysis
- OrderContext depends on api.js for all network calls and uses normalizeOrder to standardize shapes with enhanced error handling for non-array responses.
- Checkout depends on api.js checkout endpoints and navigates based on results.
- OrderHistory depends on api.js orders endpoints and implements its own polling strategy.
- Backend orders route depends on Prisma models, notification utilities, and optional delivery pricing service.

```mermaid
graph LR
OC["OrderContext.jsx"] --> API["api.js"]
CHK["Checkout.jsx"] --> API
OH["OrderHistory.jsx"] --> API
API --> ORD["orders.js"]
```

**Diagram sources**
- [OrderContext.jsx:1-302](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L302)
- [api.js:166-189](file://biryanibox-frontend/src/services/api.js#L166-L189)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)

**Section sources**
- [OrderContext.jsx:1-302](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L302)
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)

## Performance Considerations
- Polling intervals:
  - OrderContext polls orders every 10 seconds; consider increasing interval if dashboard traffic is high.
  - OrderHistory polls every 15 seconds; adjust based on user experience needs.
- Optimistic updates:
  - updateOrderEstimate performs optimistic delta changes and rolls back on failure by reloading orders.
- Batched queries:
  - Backend batches delivery records and order items to reduce N+1 queries.
- Fallbacks:
  - Menu loads from mock data when backend is unavailable.
  - Financial metrics fall back to local computed values if API fails.
- Enhanced resilience:
  - Non-array API responses are safely handled by defaulting to empty arrays, preventing UI crashes and maintaining application stability.

## Troubleshooting Guide
Common issues and resolutions:
- Network or server down:
  - api.js throws a network error; ensure backend is running and BASE URL is correct.
- Unauthorized (401):
  - Global interceptor clears tokens and dispatches event; re-authenticate and retry.
- Invalid or stale menu items:
  - Backend returns code MENU_ITEM_NOT_FOUND or MENU_ITEM_UNAVAILABLE; surface to user and allow cart refresh.
- Missing required fields:
  - Backend validates name, phone, email format, and delivery address; show inline errors in Checkout.
- Role-based status transitions blocked:
  - Backend enforces roles and zones; verify user role and table assignment before calling updateStatus.
- Delivery pricing failures:
  - Fallback to estimated fee; inform user and allow retry.
- Malformed API responses:
  - Enhanced error handling in OrderContext safely handles non-array responses by defaulting to empty arrays, preventing crashes in order lists and dashboards.

Debugging tips:
- Inspect normalized order shape via normalizeOrder to ensure UI fields are present.
- Check backend logs for notification and inventory deduction steps.
- Use browser devtools to inspect fetch requests and responses through api.js.
- Verify that Array.isArray() checks are working correctly for API responses that might return unexpected data types.

**Section sources**
- [api.js:25-69](file://biryanibox-frontend/src/services/api.js#L25-L69)
- [orders.js:547-591](file://biryanibox-backend/routes/orders.js#L547-L591)
- [orders.js:868-940](file://biryanibox-backend/routes/orders.js#L868-L940)
- [OrderContext.jsx:80-89](file://biryanibox-frontend/src/context/OrderContext.jsx#L80-L89)

## Conclusion
The OrderContext serves as the central hub for order state, coordinating creation, updates, and real-time synchronization with the backend. Combined with Checkout and OrderHistory, it delivers a cohesive order lifecycle experience: validation, payment coordination, live tracking, and history. Robust error handling, role-based transitions, optimistic updates, and enhanced resilience against malformed API responses ensure reliability and responsiveness across the system. The defensive array handling for API responses makes the application more resilient to backend inconsistencies while maintaining a smooth user experience.