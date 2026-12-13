# State Management with Context API

<cite>
**Referenced Files in This Document**
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [DemoDataContext.jsx](file://biryanibox-frontend/src/context/DemoDataContext.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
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
This document explains the state management architecture built with React’s Context API in the frontend application. It focuses on how global state is structured, how context providers are composed, and how custom hooks provide clean consumption interfaces. The system includes:
- Authentication and permissions via AuthContext
- Shopping cart persistence and synchronization via CartContext
- Order lifecycle, menu, ingredients, and coupons via OrderContext
- Demo data for reservations, catering, gift cards, deliveries, and order history via DemoDataContext

The design emphasizes clear provider boundaries, safe local storage usage, optimistic UI updates, and robust error handling.

## Project Structure
The state layer lives under src/context and is consumed by pages and shared components. Providers wrap the app tree so that any descendant can consume context through small custom hooks.

```mermaid
graph TB
subgraph "Providers"
AC["AuthProvider"]
CC["CartProvider"]
OC["OrderProvider"]
DC["DemoDataProvider"]
end
subgraph "Contexts"
ACTX["AuthContext"]
CCTX["CartContext"]
OCTX["OrderContext"]
DCTX["DemoDataContext"]
end
subgraph "Consumers"
PR["ProtectedRoute"]
APP["App routes"]
CARTP["Cart page"]
end
AC --> ACTX
CC --> CCTX
OC --> OCTX
DC --> DCTX
PR --> ACTX
APP --> ACTX
APP --> CCTX
APP --> OCTX
CARTP --> CCTX
CARTP --> ACTX
```

**Diagram sources**
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Cart.jsx:434-453](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L453)

**Section sources**
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Core Components
- contexts.js: Declares four React contexts used across the app.
- useContextHooks.js: Exposes useAuth, useOrders, useCart, and useDemoData to simplify consumption.
- Provider components encapsulate state, side effects, and actions, exposing a stable value object to consumers.

Key responsibilities:
- AuthContext: user session, loading/error states, login/register/logout, profile updates, and cross-request 401 handling.
- CartContext: per-table and account carts, local storage persistence, server sync, totals, and item mutations.
- OrderContext: orders, menu, ingredients, coupons, order creation/status updates, and analytics helpers.
- DemoDataContext: reservations, catering, gift cards, deliveries, and order history for demo scenarios.

**Section sources**
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Architecture Overview
The application composes multiple providers around the router. Consumers access state through typed hooks. Cross-context events (for example, login/logout/unauthorized) coordinate state resets and re-syncs.

```mermaid
sequenceDiagram
participant Router as "App Routes"
participant Guard as "ProtectedRoute"
participant Auth as "AuthProvider"
participant Cart as "CartProvider"
participant Orders as "OrderProvider"
participant Demo as "DemoDataProvider"
Router->>Guard : Render protected route
Guard->>Auth : useAuth()
Auth-->>Guard : {user, authReady}
alt authReady false
Guard-->>Router : Show loading
else user present and role allowed
Guard-->>Router : Render children
else not authenticated or role mismatch
Guard-->>Router : Navigate to /auth or home
end
Router->>Cart : useCart()
Cart-->>Router : {cart, total, actions}
Router->>Orders : useOrders()
Orders-->>Router : {orders, menu, ingredients, actions}
Router->>Demo : useDemoData()
Demo-->>Router : {reservations, cateringOrders, ...}
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Detailed Component Analysis

### AuthContext: Authentication and Permissions
AuthContext manages the current user, authentication readiness, and session lifecycle. It persists tokens and user profiles in localStorage, validates sessions on mount, and reacts to global 401 signals to clear state.

Highlights:
- Initial verification: On mount, if a token exists, it verifies the session and normalizes user data; otherwise marks authReady immediately.
- Global 401 handling: Listens for a window event to clear user state and ensure routing guards can redirect.
- Login flow: Performs login, normalizes user, defers committing to storage until role confirmation occurs elsewhere.
- Register flow: Persists token and user, then refreshes full profile.
- Logout: Clears local storage and related cart buckets.
- Profile update: Merges fields and keeps avatar logic consistent.

```mermaid
flowchart TD
Start(["Mount AuthProvider"]) --> CheckToken{"Has token?"}
CheckToken --> |No| Ready["Set authReady = true"]
CheckToken --> |Yes| Verify["Call me()"]
Verify --> Ok{"Success?"}
Ok --> |Yes| SaveUser["Normalize + save user"]
Ok --> |No| Clear["Remove token/user from storage"]
SaveUser --> Ready
Clear --> Ready
Ready --> Listen["Listen for bb:unauthorized"]
Listen --> Update["Clear user + set authReady"]
```

**Diagram sources**
- [AuthContext.jsx:18-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L49)
- [AuthContext.jsx:51-70](file://biryanibox-frontend/src/context/AuthContext.jsx#L51-L70)
- [AuthContext.jsx:72-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L72-L129)

Usage examples:
- ProtectedRoute uses useAuth to wait for authReady before deciding redirects based on user presence and role.
- App-level guards redirect already-authenticated users to appropriate dashboards.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [App.jsx:18-36](file://biryanibox-frontend/src/App.jsx#L18-L36)

### CartContext: Shopping Cart Management
CartContext maintains one cart per table plus an online/takeaway bucket. It persists state in localStorage, synchronizes with the backend when a customer is logged in, and exposes mutation helpers.

Highlights:
- Per-table isolation: Uses a table key to isolate carts; the empty string key represents the standard online cart.
- Persistence: Writes active cart and table number to localStorage; migrates legacy keys safely.
- Server sync: Loads cart from the backend for logged-in customers; falls back to local cache on errors.
- Mutations: Add/remove/clear items; remove dead lines when menu changes; compute totals.
- Event-driven refresh: Re-fetches on login/logout/unauthorized events.

```mermaid
flowchart TD
Init(["Mount CartProvider"]) --> LoadLocal["Load tableNumber + carts from localStorage"]
LoadLocal --> Active["Compute active tableKey and cart"]
Active --> SyncCheck{"Table session or guest?"}
SyncCheck --> |Yes| LocalOnly["Keep local-only cart"]
SyncCheck --> |No| FetchDB["Fetch cart from backend"]
FetchDB --> DBOK{"Success?"}
DBOK --> |Yes| SetServer["Set cart from server"]
DBOK --> |No| Fallback["Fallback to local cart"]
SetServer --> Done(["Ready"])
Fallback --> Done
LocalOnly --> Done
```

**Diagram sources**
- [CartContext.jsx:23-45](file://biryanibox-frontend/src/context/CartContext.jsx#L23-L45)
- [CartContext.jsx:56-61](file://biryanibox-frontend/src/context/CartContext.jsx#L56-L61)
- [CartContext.jsx:63-103](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L103)
- [CartContext.jsx:105-147](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L147)

Consumption example:
- Cart page consumes useCart to render items, totals, and actions like add/remove/clear.

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [Cart.jsx:434-453](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L453)

### OrderContext: Order Lifecycle, Menu, Ingredients, Coupons
OrderContext centralizes orders, menu, ingredients, and coupon state. It loads public menu data, conditionally loads staff-only ingredient data, and polls orders based on user role.

Highlights:
- Role-aware loading: Customers see their own orders; staff see all orders. Delivery riders use a separate deliveries API.
- Polling: Refreshes orders every 10 seconds for live dashboards.
- Coupon system: Local coupon store with apply/delete semantics.
- Order mutations: Create, update status, acknowledge, delete, and estimate cooking time with optimistic updates and rollback on failure.
- Menu and ingredients: Update stock and availability; import/export ingredients CSV.
- Analytics: Financial metrics and reorder forecasting.

```mermaid
flowchart TD
Start(["Mount OrderProvider"]) --> LoadMenu["Load menu (public)"]
LoadMenu --> RoleCheck{"Has token and role?"}
RoleCheck --> |No| Idle["Skip staff-only data"]
RoleCheck --> |Yes| LoadIngredients["Load ingredients (staff only)"]
LoadIngredients --> LoadOrders["loadOrders()"]
LoadOrders --> RoleType{"Role?"}
RoleType --> |Customer| History["GET history for user"]
RoleType --> |Staff| All["GET all orders"]
History --> SetOrders["Set orders"]
All --> SetOrders
SetOrders --> Poll["Poll every 10s"]
```

**Diagram sources**
- [OrderContext.jsx:27-54](file://biryanibox-frontend/src/context/OrderContext.jsx#L27-L54)
- [OrderContext.jsx:56-89](file://biryanibox-frontend/src/context/OrderContext.jsx#L56-L89)
- [OrderContext.jsx:91-114](file://biryanibox-frontend/src/context/OrderContext.jsx#L91-L114)
- [OrderContext.jsx:118-218](file://biryanibox-frontend/src/context/OrderContext.jsx#L118-L218)

**Section sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

### DemoDataContext: Testing Scenarios
DemoDataContext provides mock/demo data for reservations, catering, gift cards, deliveries, and order history. It reads stored roles to decide which endpoints to call and avoids unauthorized requests.

Highlights:
- Conditional calls: Only fetches catering data for owner/manager roles.
- CRUD helpers: Add/update reservation, create catering order.
- Safe parsing: Reads stored role without depending on AuthContext.

**Section sources**
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

### Custom Hooks: Clean Consumption Interfaces
useContextHooks.js exports small hooks that wrap useContext for each context. This keeps component code concise and type-safe.

- useAuth: Access authentication state and actions.
- useOrders: Access orders, menu, ingredients, coupons, and order actions.
- useCart: Access cart items, totals, and cart actions.
- useDemoData: Access demo data and helper functions.

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Dependency Analysis
The following diagram shows how providers, contexts, and consumers relate.

```mermaid
graph LR
CTX["contexts.js<br/>AuthContext, OrderContext, CartContext, DemoDataContext"]
HOOKS["useContextHooks.js<br/>useAuth, useOrders, useCart, useDemoData"]
AUTH["AuthContext.jsx<br/>AuthProvider"]
CART["CartContext.jsx<br/>CartProvider"]
ORDERS["OrderContext.jsx<br/>OrderProvider"]
DEMO["DemoDataContext.jsx<br/>DemoDataProvider"]
APP["App.jsx"]
GUARD["ProtectedRoute.jsx"]
PAGECART["Cart.jsx"]
CTX --> AUTH
CTX --> CART
CTX --> ORDERS
CTX --> DEMO
HOOKS --> AUTH
HOOKS --> CART
HOOKS --> ORDERS
HOOKS --> DEMO
APP --> HOOKS
GUARD --> HOOKS
PAGECART --> HOOKS
```

**Diagram sources**
- [contexts.js:1-6](file://biryanibox-frontend/src/context/contexts.js#L1-L6)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Cart.jsx:434-453](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L453)

## Performance Considerations
- Memoization opportunities:
  - Wrap expensive derived values (like totals or filtered lists) with useMemo where computed in components consuming contexts.
  - Use useCallback for handlers passed into child components to avoid unnecessary re-renders.
- Context value shape:
  - Keep provider values minimal and stable. Avoid creating new objects on every render unless necessary.
  - Consider splitting large contexts into smaller ones if certain consumers only need a subset of state/actions.
- Side effects:
  - Debounce or throttle frequent operations (e.g., search, polling) to reduce network and render pressure.
  - Ensure cleanup of event listeners and intervals in useEffect to prevent memory leaks.
- Local storage:
  - Serialize carefully and handle parse errors gracefully to avoid blocking renders.
- Network calls:
  - Prefer optimistic updates with rollback paths, as seen in order estimate updates.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and debugging approaches:

- Session not recognized after reload:
  - Verify that initial verification runs and sets authReady before guards make decisions.
  - Confirm that tokens and user data exist in localStorage and are valid.

- 401 responses cause unexpected redirects:
  - Ensure the global 401 listener clears user state and sets authReady so guards can navigate correctly.

- Cart not syncing between tabs or devices:
  - For table sessions, carts are device-local; verify tableNumber and bucketing logic.
  - For account carts, confirm login state and that loadCartFromDB is triggered on login/logout/unauthorized events.

- Orders not updating in dashboard:
  - Check polling interval and role-based endpoint selection.
  - Validate that loadOrders is called and intervals are cleaned up.

- Coupons not applying:
  - Ensure codes are unused and match expected format.
  - Verify local storage persistence and filtering of available vs used coupons.

- Demo data not loading:
  - Confirm stored role allows restricted endpoints.
  - Inspect API responses and fallback behavior.

**Section sources**
- [AuthContext.jsx:18-49](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L49)
- [CartContext.jsx:63-103](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L103)
- [OrderContext.jsx:56-89](file://biryanibox-frontend/src/context/OrderContext.jsx#L56-L89)
- [OrderContext.jsx:91-114](file://biryanibox-frontend/src/context/OrderContext.jsx#L91-L114)
- [DemoDataContext.jsx:20-39](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L20-L39)

## Conclusion
The Context API implementation provides a clear separation of concerns across authentication, cart, orders, and demo data. Providers encapsulate state and side effects, while custom hooks offer simple consumption patterns. The system balances local persistence with server synchronization, supports role-based access, and includes robust error handling and performance considerations. By following these patterns, teams can extend the state layer safely and maintain predictable behavior across the application.

[No sources needed since this section summarizes without analyzing specific files]