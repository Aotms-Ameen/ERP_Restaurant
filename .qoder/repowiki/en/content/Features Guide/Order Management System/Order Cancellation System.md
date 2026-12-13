# Order Cancellation System

<cite>
**Referenced Files in This Document**
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [CancelWindow.jsx](file://biryanibox-frontend/src/components/CancelWindow.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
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
This document explains the order cancellation system for Biryani Box. It covers how a customer can cancel or change an order within a short self-service window, how the backend enforces that window and protects against race conditions, what happens to inventory and table state after cancellation, and how the frontend displays the live countdown and error feedback.

The cancellation feature is designed so that:
- A customer may cancel or change an order only while it has not started cooking and has not been paid.
- The server owns the authoritative window; the client uses the same values to render a smooth countdown.
- A single atomic update prevents duplicate cancellations from rapid taps.
- Inventory, tables, customer counters, and staff notifications are updated asynchronously after the cancellation is committed.

## Project Structure
The cancellation flow spans two main areas:
- Backend Express route handling order retrieval, cancellation authorization, status transition, and cleanup tasks.
- Frontend React component rendering the cancellation window, calling the API, and surfacing errors.

```mermaid
graph TB
subgraph "Frontend"
CW["CancelWindow.jsx"]
API["services/api.js"]
end
subgraph "Backend"
ORDERS["routes/orders.js"]
PRISMA["prisma/schema.prisma"]
end
CW --> API
API --> ORDERS
ORDERS --> PRISMA
```

**Diagram sources**
- [CancelWindow.jsx:1-142](file://biryanibox-frontend/src/components/CancelWindow.jsx#L1-L142)
- [api.js:121-145](file://biryanibox-frontend/src/services/api.js#L121-L145)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)

**Section sources**
- [CancelWindow.jsx:1-142](file://biryanibox-frontend/src/components/CancelWindow.jsx#L1-L142)
- [api.js:121-145](file://biryanibox-frontend/src/services/api.js#L121-L145)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)

## Core Components
- **Cancellation window logic**: The backend computes whether an order can be cancelled based on its creation time, payment status, and current status.
- **Cancellation endpoint**: `POST /api/orders/:id/cancel` authorizes the request, performs an atomic status guard, and runs cleanup tasks in parallel.
- **Frontend cancellation UI**: `CancelWindow.jsx` renders a live countdown, handles double-tap confirmation, calls the API, and shows errors.
- **API client**: `api.js` exposes `ordersAPI.cancel`, which posts the reason and returns data including items that can be restored into the cart.
- **Data model**: The `Order` model stores status, timestamps, and related fields used by the cancellation logic.

Key responsibilities:
- Server-side validation of eligibility.
- Atomic write with status guard.
- Asynchronous cleanup of ingredients, tables, counters, and notifications.
- Client-side countdown and safe user interaction.

**Section sources**
- [orders.js:38-61](file://biryanibox-backend/routes/orders.js#L38-L61)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [CancelWindow.jsx:1-142](file://biryanibox-frontend/src/components/CancelWindow.jsx#L1-L142)
- [api.js:121-145](file://biryanibox-frontend/src/services/api.js#L121-L145)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)

## Architecture Overview
The cancellation architecture separates concerns between the client and server:
- The client renders a countdown using server-provided metadata and sends a cancellation request when the user confirms.
- The server validates eligibility, updates the order atomically, and then performs non-blocking cleanup operations.
- The response includes enough information for the client to restore items into the cart if the user chooses to change the order.

```mermaid
sequenceDiagram
participant User as "Customer"
participant UI as "CancelWindow.jsx"
participant Client as "api.js"
participant Server as "orders.js"
participant DB as "Prisma / Orders"
User->>UI : Open order detail
UI->>Client : GET order (includes cancel metadata)
Client-->>UI : Order + cancel_window_seconds, cancel_deadline, can_cancel
UI->>UI : Render mm : ss countdown
User->>UI : Tap Cancel
UI->>UI : Double-tap confirmation
UI->>Client : POST /orders/ : id/cancel {reason}
Client->>Server : Request with Authorization (optional)
Server->>DB : Read order + items
Server->>Server : Validate eligibility
Server->>DB : Atomic updateMany(status in cancellable -> cancelled)
DB-->>Server : Updated count
Server->>DB : Restock ingredients (async)
Server->>DB : Release table if no open orders (async)
Server->>DB : Decrement customer order_count (async)
Server->>DB : Notify staff (async)
Server-->>Client : Success with restore_items
Client-->>UI : Response data
UI->>User : Show success or error
```

**Diagram sources**
- [CancelWindow.jsx:45-72](file://biryanibox-frontend/src/components/CancelWindow.jsx#L45-L72)
- [api.js:131-133](file://biryanibox-frontend/src/services/api.js#L131-L133)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)

## Detailed Component Analysis

### Backend Cancellation Logic
The backend defines:
- A constant window length in seconds.
- A list of statuses eligible for self-cancellation.
- A helper that computes `can_cancel`, `cancel_deadline`, `cancel_seconds_left`, and `cancel_window_seconds`.

The cancellation endpoint:
- Loads the order and its items.
- Authorizes the caller: owner/manager/waiter staff, the order’s own customer, or a guest who holds the order id.
- Returns early if already cancelled.
- Computes eligibility via the helper.
- Performs an atomic `updateMany` guarded by the cancellable statuses.
- Runs restocking, table release, counter decrement, and staff notification in parallel.
- Responds with `restore_items` so the client can repopulate the cart.

```mermaid
flowchart TD
Start(["POST /orders/:id/cancel"]) --> Load["Load order + items"]
Load --> Auth{"Caller authorized?"}
Auth --> |No| Deny["Return 403"]
Auth --> |Yes| AlreadyCancelled{"Status = cancelled?"}
AlreadyCancelled --> |Yes| ReturnAlready["Return success with existing data"]
AlreadyCancelled --> |No| Eligible{"Eligible per cancelMetaFor?"}
Eligible --> |No| ReturnClosed["Return 409 with code and meta"]
Eligible --> |Yes| AtomicUpdate["updateMany where status in cancellable -> cancelled"]
AtomicUpdate --> Updated{"Rows updated?"}
Updated --> |No| ReturnClosed2["Return 409 window closed"]
Updated --> |Yes| Cleanup["Run async cleanup:<br/>restock ingredients<br/>release table<br/>decrement customer count<br/>notify staff"]
Cleanup --> RestoreItems["Build restore_items from menu rows"]
RestoreItems --> Respond["Return success with data + restore_items"]
```

**Diagram sources**
- [orders.js:38-61](file://biryanibox-backend/routes/orders.js#L38-L61)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)

**Section sources**
- [orders.js:38-61](file://biryanibox-backend/routes/orders.js#L38-L61)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)

### Frontend Cancellation Window
The frontend component:
- Reads `order.id`, `order.status`, `order.cancel_window_seconds`, and `order.cancel_deadline`.
- Renders nothing outside the window, when paid, or when the order is no longer cancellable.
- Uses a local interval to tick the countdown smoothly before the first poll answers.
- Implements a two-tap confirmation to prevent accidental cancellations.
- Calls `ordersAPI.cancel(orderId, { reason })` and forwards the result through `onDone`.
- Displays errors returned by the API.

```mermaid
classDiagram
class CancelWindow {
+orderId
+status
+windowSeconds
+secondsLeft
+busy
+confirming
+error
+handleChange()
+handleCancel()
+run(mode)
}
class OrdersAPI {
+cancel(id, body)
}
CancelWindow --> OrdersAPI : "calls"
```

**Diagram sources**
- [CancelWindow.jsx:16-72](file://biryanibox-frontend/src/components/CancelWindow.jsx#L16-L72)
- [api.js:131-133](file://biryanibox-frontend/src/services/api.js#L131-L133)

**Section sources**
- [CancelWindow.jsx:1-142](file://biryanibox-frontend/src/components/CancelWindow.jsx#L1-L142)
- [api.js:121-145](file://biryanibox-frontend/src/services/api.js#L121-L145)

### Data Model Impact
The `Order` model provides:
- `status`: transitions include `cancelled`.
- `payment_status`: must not be `paid` or `refunded` for self-cancellation.
- Timestamps: `created_at` drives the deadline computation.
- Relations: `items` are included during cancellation to support restocking and restoration.

```mermaid
erDiagram
ORDER {
string id
string order_number
string status
string payment_status
datetime created_at
datetime updated_at
}
ORDER_ITEM {
string id
string order_id
string menu_item_id
int quantity
float unit_price
}
ORDER ||--o{ ORDER_ITEM : "has many"
```

**Diagram sources**
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:281-297](file://biryanibox-backend/prisma/schema.prisma#L281-L297)

**Section sources**
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:281-297](file://biryanibox-backend/prisma/schema.prisma#L281-L297)

## Dependency Analysis
The cancellation flow depends on:
- Frontend component for UI and user input.
- API client for HTTP transport and error normalization.
- Backend route for authorization, eligibility, atomic update, and cleanup.
- Prisma schema for data integrity and relations.

```mermaid
graph LR
CW["CancelWindow.jsx"] --> API["api.js"]
API --> ORDERS["orders.js"]
ORDERS --> SCHEMA["schema.prisma"]
```

**Diagram sources**
- [CancelWindow.jsx:1-142](file://biryanibox-frontend/src/components/CancelWindow.jsx#L1-L142)
- [api.js:121-145](file://biryanibox-frontend/src/services/api.js#L121-L145)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)

**Section sources**
- [CancelWindow.jsx:1-142](file://biryanibox-frontend/src/components/CancelWindow.jsx#L1-L142)
- [api.js:121-145](file://biryanibox-frontend/src/services/api.js#L121-L145)
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)

## Performance Considerations
- The cancellation endpoint commits the status change before starting cleanup tasks, ensuring fast response times even when background work is pending.
- Cleanup tasks run in parallel to avoid serial round-trips that previously slowed the operation.
- The frontend uses a local interval to keep the countdown smooth until the first poll resolves.
- Atomic `updateMany` with a status guard prevents duplicate writes and reduces contention.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and their causes:
- **Window closed**: The order left the cancellable window or moved out of `pending`/`pending_confirmation`.
- **Paid order**: Self-cancellation is blocked when `payment_status` is `paid` or `refunded`; staff must handle refunds.
- **Already cancelled**: Idempotent response returns success with existing data.
- **Race condition**: If another tap wins the atomic update, the client receives a 409 indicating the kitchen has started.
- **Network or auth errors**: The API client normalizes network failures and clears stale tokens on 401.

Recommended checks:
- Verify `cancel_window_seconds`, `cancel_deadline`, and `can_cancel` in the order payload.
- Confirm the caller is authorized (owner/manager/waiter, order’s customer, or guest holding the order id).
- Inspect the response code and message for `CANCEL_WINDOW_CLOSED` or `CANCEL_PAID_ORDER`.
- Review console logs for cleanup rejections; they do not fail the response but indicate background issues.

**Section sources**
- [orders.js:917-1070](file://biryanibox-backend/routes/orders.js#L917-L1070)
- [api.js:27-70](file://biryanibox-frontend/src/services/api.js#L27-L70)

## Conclusion
The order cancellation system balances customer convenience with operational safety. The server enforces a strict, computed window and protects against race conditions with an atomic status guard. After a successful cancellation, inventory, table state, customer counters, and staff notifications are updated asynchronously. The frontend provides a clear, safe interface with a live countdown and double-tap confirmation, surfacing precise errors and enabling easy restoration of items into the cart.

[No sources needed since this section summarizes without analyzing specific files]