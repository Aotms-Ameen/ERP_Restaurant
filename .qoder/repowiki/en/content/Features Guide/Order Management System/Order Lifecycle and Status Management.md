# Order Lifecycle and Status Management

<cite>
**Referenced Files in This Document**
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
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
This document explains the order lifecycle and status management system for Biryani Box. It covers:
- The complete order state machine, including all statuses and valid transitions.
- Role-based permissions controlling which user roles can transition orders between states.
- Order type workflows: dine-in, delivery, and pickup/takeaway.
- API examples for status transitions, error handling for invalid transitions, and notification integration when orders change status.

The implementation is server-side in the backend Express routes, with Prisma models defining the data schema and a middleware layer enforcing authentication and authorization.

## Project Structure
The order lifecycle logic lives primarily in the backend order routes. Supporting pieces include:
- Prisma schema defining the `Order`, `Delivery`, `Notification`, and related models.
- Authentication middleware for JWT verification, role checks, and shift check-in enforcement.
- Notification utilities that persist notifications to the database without blocking order operations.

```mermaid
graph TB
subgraph "Backend"
A["routes/orders.js"]
B["middleware/auth.js"]
C["utils/notify.js"]
D["prisma/schema.prisma"]
end
A --> B
A --> C
A --> D
C --> D
B --> D
```

**Diagram sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [auth.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [notify.js:1-20](file://biryanibox-backend/utils/notify.js#L1-L20)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

**Section sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [auth.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [notify.js:1-20](file://biryanibox-backend/utils/notify.js#L1-L20)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

## Core Components
- Order route handlers implement the order state machine, permission checks, and side effects such as notifications, loyalty points, and table status updates.
- The Prisma schema defines the `Order` model with fields for status, timestamps, and relationships to users and deliveries.
- Middleware enforces JWT authentication, role-based authorization, and staff check-in requirements.
- Notification utilities provide fire-and-forget persistence of notifications for kitchen, managers, waiters, and riders.

Key responsibilities:
- Validate allowed transitions based on current order status and order type.
- Enforce role permissions for each target status.
- Record time stamps for cooking start/completion, serving, and payment.
- Notify relevant stakeholders on important lifecycle events.

**Section sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

## Architecture Overview
The order lifecycle is implemented as a controlled state machine within the order update endpoint. The flow includes:
- Authentication and authorization via middleware.
- Validation of the requested target status against allowed roles and valid transitions.
- Conditional side effects (timestamps, chef assignments, delivery records, loyalty points).
- Notifications to appropriate roles.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Orders as "orders.js"
participant Auth as "auth.js"
participant DB as "Prisma DB"
participant Notify as "notify.js"
Client->>Orders : PATCH /api/orders/ : id/status {status}
Orders->>Auth : protect + requireCheckIn + authorize
Auth-->>Orders : req.user (role, id)
Orders->>DB : Find order by id
DB-->>Orders : Order record
Orders->>Orders : Check STATUS_PERMISSIONS and VALID_TRANSITIONS
alt Valid transition and role
Orders->>DB : Update order status + timestamps
Orders->>Notify : notifyMany(...) for relevant roles
Notify->>DB : Persist notifications
Orders-->>Client : Updated order
else Invalid transition or role
Orders-->>Client : 400/403 error message
end
```

**Diagram sources**
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

## Detailed Component Analysis

### Order State Machine and Transitions
The order state machine defines:
- Allowed target statuses per role.
- Valid next statuses from the current order status.
- Order-type-specific flows for dine-in, delivery, and pickup/takeaway.

Statuses:
- pending
- start_cooking
- completed_cooking
- dispatched
- served
- delivered
- paid
- cancelled

Valid transitions:
- From pending: start_cooking, cancelled
- From start_cooking: completed_cooking, cancelled
- From completed_cooking: dispatched, served, paid (pickup may skip dispatch → paid; dine-in goes to served)
- From dispatched: served, paid (delivery may go directly to paid; dine-in goes to served)
- From delivered: paid
- From served: paid
- From paid: none
- From cancelled: none

Role permissions:
- start_cooking: chef, waiter
- completed_cooking: chef, waiter
- dispatched: waiter, manager, owner
- served: waiter, manager, owner
- paid: waiter, manager, owner, delivery
- cancelled: manager, owner

Order type workflows:
- Dine-in: pending → start_cooking → completed_cooking → served → paid
- Delivery: pending → start_cooking → completed_cooking → dispatched → delivered → paid
- Pickup/Takeaway: pending → start_cooking → completed_cooking → paid (dispatched may be used as “at counter” step)

```mermaid
flowchart TD
Start(["Order Created"]) --> Pending["pending"]
Pending --> StartCooking{"Start Cooking?"}
StartCooking --> |Yes| StartCookingState["start_cooking"]
StartCooking --> |No| Cancelled["cancelled"]
StartCookingState --> CompletedCooking{"Completed Cooking?"}
CompletedCooking --> |Yes| CompletedCookingState["completed_cooking"]
CompletedCooking --> |No| Cancelled
CompletedCookingState --> TypeCheck{"Order Type?"}
TypeCheck --> |Dine-in| Served["served"]
TypeCheck --> |Delivery| Dispatched["dispatched"]
TypeCheck --> |Pickup/Takeaway| PaidDirect["paid"]
Served --> Paid["paid"]
Dispatched --> Delivered["delivered"]
Delivered --> Paid
Paid --> End(["Order Complete"])
Cancelled --> End
```

**Diagram sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)

**Section sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)

### Role-Based Permission System
Permissions are enforced at two levels:
- Route-level authorization using middleware (`protect`, `requireCheckIn`, `authorize`).
- Endpoint-level validation inside the status update handler checking `STATUS_PERMISSIONS` and `VALID_TRANSITIONS`.

Roles and capabilities:
- Chef: can start and complete cooking; also adjust prep-time estimates while cooking.
- Waiter: can start/cook completion for their zone, serve, dispatch, and mark paid for their orders.
- Manager/Owner: broader access across zones and order types; can cancel orders.
- Delivery: can only mark paid for assigned delivery/pickup orders.

Check-in requirement:
- Staff roles (manager, waiter, chef, delivery) must be checked in before performing actions; owners are exempt.

```mermaid
classDiagram
class AuthMiddleware {
+protect(req,res,next)
+optionalProtect(req,res,next)
+authorize(...roles)(req,res,next)
+requireCheckIn(req,res,next)
}
class OrderRoutes {
+PATCH "/ : id/status"(req,res,next)
+PATCH "/ : id/estimate"(req,res,next)
+PATCH "/ : id/rating"(req,res,next)
+DELETE "/ : id"(req,res,next)
}
class NotificationUtils {
+notify(data)
+notifyMany(rows)
}
OrderRoutes --> AuthMiddleware : "uses"
OrderRoutes --> NotificationUtils : "uses"
```

**Diagram sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [notify.js:39-63](file://biryanibox-backend/utils/notify.js#L39-L63)

**Section sources**
- [auth.js:23-96](file://biryanibox-backend/middleware/auth.js#L23-L96)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)

### Order Type Workflows
- Dine-in:
  - Kitchen starts cooking immediately after order creation.
  - After cooking completes, the assigned waiter serves the order.
  - Payment marks the order complete and frees the table if no other active orders remain.

- Delivery:
  - When cooking starts, a delivery record is created and riders are notified.
  - Waiter/manager/owner dispatches the order; rider accepts and delivers.
  - Rider marks the order paid upon successful delivery.

- Pickup/Takeaway:
  - After cooking completes, the order can be marked “dispatched” (at counter) and then “paid”.
  - Riders are not involved unless it is a delivery order.

```mermaid
flowchart LR
subgraph "Dine-in"
D1["pending"] --> D2["start_cooking"] --> D3["completed_cooking"] --> D4["served"] --> D5["paid"]
end
subgraph "Delivery"
E1["pending"] --> E2["start_cooking"] --> E3["completed_cooking"] --> E4["dispatched"] --> E5["delivered"] --> E6["paid"]
end
subgraph "Pickup/Takeaway"
F1["pending"] --> F2["start_cooking"] --> F3["completed_cooking"] --> F4["paid"]
end
```

**Diagram sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)

**Section sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)

### API Examples and Error Handling
Common endpoints:
- Create order: POST /api/orders or POST /api/orders/guest
- Confirm/reject dine-in order: PATCH /api/orders/:id/confirm
- Transition order status: PATCH /api/orders/:id/status
- Adjust prep-time estimate: PATCH /api/orders/:id/estimate
- Submit rating/feedback: PATCH /api/orders/:id/rating
- Delete order: DELETE /api/orders/:id

Example status transition call:
- Request: PATCH /api/orders/{orderId}/status with body `{ "status": "start_cooking" }`
- Success response: updated order with included relations
- Error responses:
  - 400: invalid status or cannot transition from current status
  - 403: role not authorized or waiter zone mismatch
  - 404: order not found
  - 409: another chef already accepted the order

Error handling highlights:
- Invalid status names return 400 with a descriptive message.
- Role mismatches return 403 with the specific unauthorized role.
- Waiter zone constraints prevent cross-zone actions.
- Chef assignment conflicts return 409.

**Section sources**
- [orders.js:800-866](file://biryanibox-backend/routes/orders.js#L800-L866)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)

### Notification Integration
Notifications are persisted asynchronously and do not block order operations. They are triggered on key lifecycle events:
- New order placed: notifies chefs, managers/owners, and delivery/pickup waiters; riders for delivery orders.
- Cooking started: notifies managers/owners and relevant waiters/riders.
- Cooking completed: notifies managers/owners, assigned waiter (dine-in), and waiters/riders (delivery/pickup).
- Order confirmed/rejected: notifies customers accordingly.
- Prep-time adjustments: notifies the assigned waiter.

Notification utility behavior:
- Fire-and-forget writes to the notifications table.
- Errors are logged but do not fail the calling operation.

**Section sources**
- [orders.js:735-788](file://biryanibox-backend/routes/orders.js#L735-L788)
- [orders.js:1062-1128](file://biryanibox-backend/routes/orders.js#L1062-L1128)
- [notify.js:29-63](file://biryanibox-backend/utils/notify.js#L29-L63)

## Dependency Analysis
The order lifecycle depends on:
- Authentication and authorization middleware for secure access control.
- Prisma models for data integrity and relationships.
- Notification utilities for asynchronous side effects.

```mermaid
graph TB
Orders["orders.js"] --> Auth["auth.js"]
Orders --> Notify["notify.js"]
Orders --> Schema["schema.prisma"]
Auth --> Schema
Notify --> Schema
```

**Diagram sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [auth.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [notify.js:1-20](file://biryanibox-backend/utils/notify.js#L1-L20)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

**Section sources**
- [orders.js:1-12](file://biryanibox-backend/routes/orders.js#L1-L12)
- [auth.js:1-14](file://biryanibox-backend/middleware/auth.js#L1-L14)
- [notify.js:1-20](file://biryanibox-backend/utils/notify.js#L1-L20)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

## Performance Considerations
- Batch queries: order history and live endpoints batch-fetch related items to reduce round-trips.
- Indexes: Prisma indexes on frequently filtered columns (e.g., status, customer_id, created_at) improve query performance.
- Fire-and-forget notifications: ensure order operations remain responsive even if notification writes fail.
- Time calculations: cooking duration is computed once on completion to avoid repeated heavy computations.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 400 Invalid status: verify the target status exists in `STATUS_PERMISSIONS`.
- 400 Cannot transition: ensure the requested status is in `VALID_TRANSITIONS` for the current order status.
- 403 Role not authorized: confirm the user’s role is permitted for the target status.
- 403 Waiter zone mismatch: ensure the waiter manages the order’s table or order type.
- 409 Another chef accepted: only one chef can accept an order; coordinate assignments.
- 404 Order not found: verify the order ID and that it has not been deleted.

Operational tips:
- Use the live order endpoint to inspect current status and related items.
- Check notifications for recent lifecycle events.
- For delivery orders, ensure a delivery record exists when cooking starts.

**Section sources**
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)
- [notify.js:29-63](file://biryanibox-backend/utils/notify.js#L29-L63)

## Conclusion
The order lifecycle system enforces a robust state machine with clear role-based permissions and order-type-specific workflows. It integrates notifications seamlessly, maintains data integrity through Prisma, and provides comprehensive error handling for invalid transitions. This design ensures reliable coordination among chefs, waiters, managers, owners, and delivery personnel throughout the order process.

[No sources needed since this section summarizes without analyzing specific files]