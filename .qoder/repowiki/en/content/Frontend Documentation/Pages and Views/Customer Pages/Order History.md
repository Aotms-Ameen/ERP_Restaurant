# Order History

<cite>
**Referenced Files in This Document**
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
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
The Order History page provides customers with a chronological view of past orders, live tracking for active orders, and related features such as announcements, feedback, rewards, and address management. It integrates with backend order APIs to display order details, status transitions, timestamps, delivery information, and totals. The page supports responsive layouts for mobile devices and includes auto-refresh behavior for near real-time updates.

## Project Structure
The Order History feature spans frontend components, API services, and backend routes:

- Frontend page: `OrderHistory.jsx` renders tabs for Active, History, Announcements, Feedback, Rewards, and Addresses.
- API service layer: `api.js` exposes order-related endpoints including history, live tracking, and normalization helpers.
- Backend route: `orders.js` implements `/api/orders/history/:customerId`, `/api/orders/live/:customerId`, and other order endpoints.
- Context: `OrderContext.jsx` loads orders by role and provides shared order state and utilities.

```mermaid
graph TB
subgraph "Frontend"
OH["OrderHistory.jsx"]
API["services/api.js"]
OCX["context/OrderContext.jsx"]
end
subgraph "Backend"
ORDERS["routes/orders.js"]
end
OH --> API
OCX --> API
API --> ORDERS
```

**Diagram sources**
- [OrderHistory.jsx:978-1198](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L978-L1198)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

**Section sources**
- [OrderHistory.jsx:978-1198](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L978-L1198)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)
- [OrderContext.jsx:56-89](file://biryanibox-frontend/src/context/OrderContext.jsx#L56-L89)

## Core Components
- LiveOrderCard: Displays the current step-by-step progress for an active order, including items, total, and status-specific messages. Supports delivery, pickup, and dine-in flows.
- AnnouncementsSection: Loads public announcements and allows expandable detail views.
- InlineFeedbackForm: Collects customer feedback and submits it via the feedback API.
- AddressesTab: Manages saved addresses (add, edit, delete, set default).
- RewardsTab: Shows loyalty points, tier progression, coupon milestones, active/used coupons, and transaction history.
- Main OrderHistory component: Orchestrates tabs, fetches active and historical orders, and applies auto-refresh.

Key responsibilities:
- Chronological display of past orders with order number, date, status badge, and total.
- Status tracking with visual steps for different order types.
- Auto-refresh polling for live updates.
- Responsive layout using Tailwind classes.

**Section sources**
- [OrderHistory.jsx:16-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L16-L254)
- [OrderHistory.jsx:256-315](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L256-L315)
- [OrderHistory.jsx:317-421](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L317-L421)
- [OrderHistory.jsx:423-623](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L423-L623)
- [OrderHistory.jsx:625-976](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L625-L976)
- [OrderHistory.jsx:978-1198](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L978-L1198)

## Architecture Overview
The Order History page follows a client-server architecture:

- The frontend calls `ordersAPI.history(customerId)` to retrieve all orders for the authenticated customer.
- The backend filters orders by `customer_id`, sorts by updated and created timestamps, and enriches each order with items and delivery records where applicable.
- The frontend separates active vs completed orders based on status and order type, then renders them under respective tabs.
- A polling hook refreshes data periodically to reflect real-time status changes.

```mermaid
sequenceDiagram
participant UI as "OrderHistory.jsx"
participant API as "services/api.js"
participant BE as "routes/orders.js"
participant DB as "Prisma Database"
UI->>API : GET /orders/history/ : customerId
API->>BE : HTTP request with auth token
BE->>DB : Query orders by customer_id
DB-->>BE : Orders list
BE->>DB : Batch query deliveries for delivery orders
DB-->>BE : Delivery records
BE->>DB : For each order, query orderItems + menuItem
DB-->>BE : Items with menu details
BE-->>API : { success : true, data : orders[] }
API-->>UI : Normalized order data
UI->>UI : Split into active vs history
UI->>UI : Render tabs and cards
UI->>API : Polling refresh every ~15s
```

**Diagram sources**
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

## Detailed Component Analysis

### Chronological Display of Past Orders
- The History tab lists completed orders sorted by timestamp. Each entry shows:
  - First few item names or fallback label.
  - Date formatted from `created_at`.
  - Order number when available.
  - Total amount.
  - Status badge indicating paid or cancelled.

Implementation highlights:
- Orders are fetched via `ordersAPI.history(uid)` and split into active vs history based on status and order type.
- Dates are rendered using `toLocaleDateString`.
- Empty states provide guidance when no history exists.

**Section sources**
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [OrderHistory.jsx:1086-1121](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1086-L1121)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

### Status Tracking and Timestamps
- LiveOrderCard displays a step-based tracker tailored to order type:
  - Delivery: placed → preparing → dispatched → delivering → delivered → paid.
  - Pickup: placed → preparing → ready → collected.
  - Dine-in: placed → confirmed → preparing → ready → served → done.
- Status badges map order statuses to human-readable labels and colors.
- Timestamps show creation time; delivery records include additional timestamps for assigned/dispatched/picked up/in transit/delivered.

```mermaid
flowchart TD
Start(["LiveOrderCard Entry"]) --> CheckType{"Order Type?"}
CheckType --> |Delivery| UseDeliverySteps["Use DELIVERY_ORDER_STEPS<br/>getDeliveryStep(order, delivery)"]
CheckType --> |Pickup| UsePickupSteps["Use PICKUP_STEPS<br/>PICKUP_STATUS_TO_STEP[status]"]
CheckType --> |Dine-in| UseStandardSteps["Use ORDER_STEPS<br/>STATUS_TO_STEP[status]"]
UseDeliverySteps --> RenderSteps["Render Steps & Badges"]
UsePickupSteps --> RenderSteps
UseStandardSteps --> RenderSteps
RenderSteps --> ShowMessages["Show status-specific messages"]
ShowMessages --> End(["Card Complete"])
```

**Diagram sources**
- [OrderHistory.jsx:16-33](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L16-L33)
- [OrderHistory.jsx:56-78](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L56-L78)
- [OrderHistory.jsx:80-98](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L80-L98)
- [OrderHistory.jsx:100-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L100-L254)

**Section sources**
- [OrderHistory.jsx:16-33](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L16-L33)
- [OrderHistory.jsx:56-78](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L56-L78)
- [OrderHistory.jsx:80-98](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L80-L98)
- [OrderHistory.jsx:100-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L100-L254)

### Pagination and Infinite Scrolling
- The current implementation does not implement pagination or infinite scrolling.
- All orders for the customer are loaded at once via `ordersAPI.history(uid)`.
- The History tab renders the full list without virtualization or page tokens.

Recommendations:
- Introduce server-side pagination parameters (e.g., `page`, `limit`) in the backend history endpoint.
- Add UI controls for page navigation or an intersection observer for infinite scroll.
- Cache previously loaded pages to avoid re-fetching.

**Section sources**
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

### Filtering by Date Range, Status, and Order Type
- The History tab currently filters only by completion status (`paid`, `cancelled`, `delivered`).
- No explicit date range filter is implemented in the frontend.
- The backend supports filtering by status and period for staff dashboards, but the customer history endpoint returns all orders for the customer.

Recommendations:
- Extend `ordersAPI.history` to accept optional query parameters for `dateFrom`, `dateTo`, `status`, and `order_type`.
- Add UI controls for date pickers and dropdowns for status/order type.
- Debounce input changes to minimize network requests.

**Section sources**
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)

### Order Detail Expansion
- The History row shows a summary: first two item names, date, order number, total, and status badge.
- LiveOrderCard expands detailed items, quantities, unit prices, and total for active orders.
- Delivery information is included for delivery orders through the `delivery` field returned by the backend.

Recommendations:
- Add an expandable detail panel for History rows showing full item list, quantities, unit prices, subtotal, discounts, delivery fee, and delivery notes.
- Reuse the normalization helper to ensure consistent fields across active and history views.

**Section sources**
- [OrderHistory.jsx:1086-1121](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1086-L1121)
- [OrderHistory.jsx:182-202](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L182-L202)
- [orders.js:183-202](file://biryanibox-backend/routes/orders.js#L183-L202)
- [api.js:367-413](file://biryanibox-frontend/src/services/api.js#L367-L413)

### Re-order Functionality
- There is no explicit re-order button in the History tab.
- The Rewards tab computes running totals from paid orders, which could be leveraged to build a quick reorder flow.

Recommendations:
- Add a “Reorder” action per history entry that maps order items to the cart context.
- Validate menu availability before adding to cart.
- Provide confirmation and checkout integration.

**Section sources**
- [OrderHistory.jsx:1086-1121](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1086-L1121)
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)

### Search and Sort Capabilities
- No search or sort controls are present in the History tab.
- Orders are sorted by backend response order (updated_at desc, created_at desc).

Recommendations:
- Add a search input to filter by order number or item name.
- Implement sort options by date, total, or status.
- Debounce search input and integrate with backend filtering if needed.

**Section sources**
- [OrderHistory.jsx:1086-1121](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1086-L1121)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

### Integration with Order APIs and Real-Time Updates
- The page uses `ordersAPI.history(uid)` to load orders and `useAutoRefresh` to poll every ~15 seconds.
- The backend’s history endpoint returns enriched data including items and delivery records for delivery orders.
- LiveOrderCard also supports manual refresh via a Refresh button.

```mermaid
sequenceDiagram
participant UI as "OrderHistory.jsx"
participant Hook as "useAutoRefresh"
participant API as "ordersAPI.history"
participant BE as "GET /orders/history/ : customerId"
UI->>Hook : Initialize polling (ms = 15000)
Hook->>API : Call history(customerId)
API->>BE : HTTP request
BE-->>API : { success : true, data : orders[] }
API-->>UI : Normalized orders
UI->>UI : Update active/history state
Hook->>API : Repeat interval
```

**Diagram sources**
- [OrderHistory.jsx:35-43](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L35-L43)
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

**Section sources**
- [OrderHistory.jsx:35-43](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L35-L43)
- [OrderHistory.jsx:1004-1027](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1004-L1027)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

### Responsive Design for Mobile Devices
- The page uses Tailwind CSS classes for responsive layouts:
  - Flexbox and grid layouts adapt between mobile and desktop.
  - Typography scales down on smaller screens.
  - Cards and sections stack vertically on mobile.

Best practices:
- Ensure touch targets are adequately sized.
- Avoid horizontal overflow in tables/lists.
- Test on various screen sizes and orientations.

**Section sources**
- [OrderHistory.jsx:1038-1198](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1038-L1198)

### Export Options for Order Records
- No export functionality is implemented in the Order History page.

Recommendations:
- Add an “Export CSV” option for the History tab.
- Include columns for order number, date, status, total, and item details.
- Use the backend financials or history endpoint to generate exports.

**Section sources**
- [OrderHistory.jsx:1086-1121](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1086-L1121)

## Dependency Analysis
- Frontend dependencies:
  - `OrderHistory.jsx` depends on `services/api.js` for order endpoints and normalization.
  - Uses React hooks (`useState`, `useEffect`, `useCallback`, `useRef`) and Framer Motion for animations.
  - Integrates with authentication context via `useAuth`.
- Backend dependencies:
  - `routes/orders.js` uses Prisma for database queries and serializes relations.
  - Enforces role-based access control and permission checks.

```mermaid
graph LR
OH["OrderHistory.jsx"] --> API["services/api.js"]
API --> ORDERS["routes/orders.js"]
ORDERS --> PRISMA["Prisma Client"]
OH --> AUTH["useAuth()"]
OH --> MOTION["framer-motion"]
```

**Diagram sources**
- [OrderHistory.jsx:1-14](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L14)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [orders.js:1-11](file://biryanibox-backend/routes/orders.js#L1-L11)

**Section sources**
- [OrderHistory.jsx:1-14](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L14)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [orders.js:1-11](file://biryanibox-backend/routes/orders.js#L1-L11)

## Performance Considerations
- Polling interval: 15 seconds may be frequent for large histories; consider adaptive polling or WebSocket updates.
- Data volume: Fetching all orders at once can impact performance; introduce pagination or virtualization.
- Batch queries: Backend already batches delivery records and items; continue optimizing N+1 queries.
- Memoization: Use `useMemo` for derived lists (e.g., filtered/sorted orders) to reduce re-renders.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Authentication errors:
  - If 401 occurs, the API layer clears stale tokens and dispatches an unauthorized event.
  - Ensure the user is logged in and the token is valid.
- Network errors:
  - The API wrapper throws a descriptive error if the server is unreachable.
  - Verify the base URL and server availability.
- Missing order data:
  - Confirm the backend returns items and delivery records for the given order type.
  - Check the history endpoint filters and permissions.

**Section sources**
- [api.js:18-68](file://biryanibox-frontend/src/services/api.js#L18-L68)
- [orders.js:155-205](file://biryanibox-backend/routes/orders.js#L155-L205)

## Conclusion
The Order History page provides a comprehensive view of past and active orders with rich status tracking and real-time updates. While it lacks pagination, advanced filtering, search, sorting, re-order actions, and export capabilities, these can be incrementally added to enhance usability and scalability. The current architecture cleanly separates concerns between frontend components, API services, and backend routes, enabling future enhancements without major refactoring.