# State Management

<cite>
**Referenced Files in This Document**
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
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
This document explains the Context API-based state management system used by the Biryani Box frontend. It covers:
- Authentication state via AuthContext
- Shopping cart state and persistence via CartContext
- Order processing, menu, ingredients, and coupons via OrderContext
- Custom hooks for accessing global state
- Provider hierarchy, persistence strategies, synchronization patterns, asynchronous handling, performance techniques, and debugging approaches

The goal is to help both new and experienced developers understand how global state flows through the application, how it persists across sessions, and how components consume it safely.

## Project Structure
The state management lives under the frontend context directory and integrates with pages and services:
- Context definitions and providers live in src/context
- Custom hooks are exported from useContextHooks.js
- Pages consume contexts through the custom hooks
- The API layer centralizes HTTP requests, token handling, and error normalization

```mermaid
graph TB
subgraph "Frontend"
A["App.jsx"]
B["ProtectedRoute.jsx"]
C["AuthContext.jsx"]
D["CartContext.jsx"]
E["OrderContext.jsx"]
F["contexts.js"]
G["useContextHooks.js"]
H["Cart.jsx"]
I["Checkout.jsx"]
J["api.js"]
end
A --> B
A --> H
A --> I
B --> G
H --> G
I --> G
G --> F
C --> F
D --> F
E --> F
C --> J
D --> J
E --> J
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Core Components
- AuthContext: Manages user session, login/register/logout, profile updates, and auth readiness. Persists tokens and user data in localStorage and synchronizes with the backend.
- CartContext: Manages per-table and account-scoped carts, local-to-device table carts, server sync for authenticated customers, and totals. Persists cart data in localStorage and syncs with the backend when appropriate.
- OrderContext: Manages orders, menu, ingredients, coupons, and order lifecycle operations (create, update status, delete, estimate). Polls for updates and normalizes data from the backend.
- useContextHooks: Provides simple hooks useAuth, useOrders, useCart, and useDemoData to access contexts without importing React.Context directly.

Key responsibilities:
- Centralized persistence using localStorage
- Asynchronous operations with loading/error states
- Role-aware behavior for staff vs customer vs delivery
- Event-driven synchronization between contexts and the API layer

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Architecture Overview
The provider hierarchy wraps the app at the top level. Each context exposes a Provider and a set of actions/state. Components consume state via custom hooks. The API layer handles authentication headers, unauthorized responses, and error normalization.

```mermaid
graph TB
subgraph "Providers"
AP["AuthProvider<br/>AuthContext"]
CP["CartProvider<br/>CartContext"]
OP["OrderProvider<br/>OrderContext"]
end
subgraph "Consumers"
PR["ProtectedRoute.jsx"]
CA["Cart.jsx"]
CO["Checkout.jsx"]
end
subgraph "API Layer"
AJ["api.js"]
end
AP --> PR
CP --> CA
CP --> CO
OP --> CA
OP --> CO
AP --> AJ
CP --> AJ
OP --> AJ
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Detailed Component Analysis

### AuthContext
AuthContext manages:
- User session state (user object, loading, error, authReady)
- Login flow that returns normalized user data without immediately calling /me to avoid race conditions
- Committing login after role validation
- Registration that sets token/user and refreshes full user data
- Logout that clears tokens, user, and related local storage
- Profile updates that merge fields and persist changes
- Global 401 handling via window events to clear state on unauthorized responses

Persistence strategy:
- Token and user stored in localStorage keys bb_token and bb_user
- On mount, if a token exists, verify with /me; otherwise mark authReady true
- On 401, remove tokens and user, then dispatch an event to notify other contexts

Synchronization pattern:
- Listens for bb:unauthorized to clear user state
- Dispatches bb:login on successful commitLogin so other contexts can refresh

Asynchronous handling:
- login and register return structured results with success flags and errors
- setLoading and setError manage UI feedback

Example usage in components:
- ProtectedRoute waits for authReady before redirect decisions
- App uses useAuth to guard routes and redirect based on roles

```mermaid
sequenceDiagram
participant UI as "Component"
participant AC as "AuthContext"
participant API as "api.js"
participant LS as "localStorage"
UI->>AC : login(emailOrRole, password)
AC->>API : POST /auth/login
API-->>AC : { user, token }
AC->>LS : store bb_token, bb_user
AC-->>UI : { success, user, token }
Note over AC,LS : commitLogin() called after role check
UI->>AC : commitLogin(user, token)
AC->>LS : persist token + user
AC->>AC : setUser(user)
AC->>UI : dispatch bb : login
```

**Diagram sources**
- [AuthContext.jsx:72-97](file://biryanibox-frontend/src/context/AuthContext.jsx#L72-L97)
- [api.js:71-86](file://biryanibox-frontend/src/services/api.js#L71-L86)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [App.jsx:18-36](file://biryanibox-frontend/src/App.jsx#L18-L36)

### CartContext
CartContext manages:
- Per-table carts and account-scoped carts
- Active bucket selection based on tableNumber
- Local persistence of carts in localStorage
- Server sync for authenticated customers
- Add/remove/clear operations with optimistic updates
- Total calculation and syncing triggers on auth events

Persistence strategy:
- Table carts stored under biryani_box_table_carts keyed by table number
- Online/takeaway cart stored under biryani_box_cart
- Table number persisted under biryani_box_table

Synchronization pattern:
- loadCartFromDB fetches server cart only for non-table sessions and authenticated customers
- Adds listeners for bb:login, bb:logout, bb:unauthorized to reload cart from DB
- Optimistic local updates followed by API calls; fallback to local cart on failure

Asynchronous handling:
- addToCart, removeFromCart, removeLines, clearCart call APIs when not in table session and user is logged in
- Errors trigger a reload from DB to reconcile state

Example usage in components:
- Cart.jsx consumes cart, total, and actions like addToCart, removeFromCart, clearCart
- Checkout.jsx reads cart and total, then processes checkout

```mermaid
flowchart TD
Start(["addToCart(item)"]) --> UpdateLocal["Update local cart array"]
UpdateLocal --> CheckSession{"Table session or guest?"}
CheckSession --> |Yes| End(["Return"])
CheckSession --> |No| CallAPI["cartAPI.add(id, qty)"]
CallAPI --> Success{"Success?"}
Success --> |Yes| End
Success --> |No| Reload["loadCartFromDB(force=true)"]
Reload --> End
```

**Diagram sources**
- [CartContext.jsx:105-116](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L116)
- [CartContext.jsx:63-91](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L91)

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)
- [Checkout.jsx:13-45](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L45)

### OrderContext
OrderContext manages:
- Orders list with role-aware loading (customer history vs staff dashboard)
- Menu items and availability, ingredient stock, and coupon management
- Order creation, status updates, estimate nudges, deletion
- Financial metrics and reorder forecasting helpers

Persistence strategy:
- Coupons persisted in localStorage under bb_coupons
- Menu and ingredients loaded from API; fallback to mock data when backend unavailable

Synchronization pattern:
- Polls orders every 10 seconds for dashboards
- Updates menu and ingredients after order creation
- Normalizes order and ingredient data from API responses

Asynchronous handling:
- createOrder builds payload based on order type and user role, then updates local orders and notifications
- updateOrderStatus merges server response into local state
- updateOrderEstimate performs optimistic clamping and rolls back on failure

Example usage in components:
- Cart.jsx uses ordersAPI.createGuest or create depending on guest vs member
- Checkout.jsx uses checkoutAPI.process and displays success state

```mermaid
sequenceDiagram
participant UI as "Cart.jsx"
participant OC as "OrderContext"
participant API as "api.js"
UI->>OC : createOrder(cart, table, waiter, params)
OC->>API : POST /orders (or /orders/guest)
API-->>OC : { data }
OC->>OC : normalizeOrder(res.data)
OC->>OC : setOrders([newOrder, ...prev])
OC->>API : GET /ingredients (refresh)
OC-->>UI : { success, orderId }
```

**Diagram sources**
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)

**Section sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [Cart.jsx:731-800](file://biryanibox-frontend/src/pages/Cart.jsx#L731-L800)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)

### useContextHooks Utility
useContextHooks provides:
- useAuth: Access to AuthContext
- useOrders: Access to OrderContext
- useCart: Access to CartContext
- useDemoData: Access to DemoDataContext

These hooks simplify consumption by abstracting React's useContext and ensuring consistent access patterns across components.

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)

## Dependency Analysis
Contexts depend on:
- React Context API for state distribution
- localStorage for persistence
- api.js for HTTP requests, token injection, and error normalization
- Pages and components for consuming state and triggering actions

```mermaid
graph LR
AC["AuthContext.jsx"] --> AJ["api.js"]
CC["CartContext.jsx"] --> AJ
OC["OrderContext.jsx"] --> AJ
UH["useContextHooks.js"] --> CTX["contexts.js"]
PR["ProtectedRoute.jsx"] --> UH
CA["Cart.jsx"] --> UH
CO["Checkout.jsx"] --> UH
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Performance Considerations
- Use useCallback for functions that are passed to child components or used in effects to prevent unnecessary re-renders and redundant API calls.
- Debounce expensive operations such as delivery pricing calculations to reduce network requests.
- Prefer optimistic updates for UI responsiveness, then reconcile with server state on failure.
- Avoid polling too frequently; OrderContext polls every 10 seconds, which balances freshness and performance.
- Keep localStorage writes minimal and batched where possible; CartContext writes on cart changes and table number changes.
- Normalize data once at the API boundary to avoid repeated transformations in components.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Unauthorized responses: The API layer removes tokens and user data and dispatches bb:unauthorized; ensure consumers listen for this event to clear local state.
- Stale cart lines: If the backend reports stale item IDs, drop those lines locally and prompt the user to confirm again.
- Menu changes: When menu items change, ensure components handle missing items gracefully and fall back to mock data if the backend is unavailable.
- Delivery pricing failures: Show user-friendly errors and reset pricing data when address input is invalid or the API fails.
- Order creation errors: For guests, use createGuest; for members, use create. Handle errors and display messages appropriately.

Debugging tips:
- Log API responses and errors in the API layer to trace request/response cycles.
- Inspect localStorage keys bb_token, bb_user, biryani_box_cart, biryani_box_table_carts, and biryani_box_table to verify persistence.
- Use window events bb:login, bb:logout, and bb:unauthorized to track state transitions across contexts.

**Section sources**
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)
- [CartContext.jsx:83-89](file://biryanibox-frontend/src/context/CartContext.jsx#L83-L89)
- [OrderContext.jsx:28-44](file://biryanibox-frontend/src/context/OrderContext.jsx#L28-L44)
- [Cart.jsx:796-800](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L800)

## Conclusion
The Biryani Box frontend uses a robust Context API-based state management system with clear separation of concerns:
- AuthContext handles authentication and session persistence
- CartContext manages per-table and account-scoped carts with local and server synchronization
- OrderContext orchestrates orders, menu, ingredients, and coupons with role-aware behavior
- useContextHooks provide simple access points for components
- The API layer centralizes HTTP logic, token handling, and error normalization

By following the patterns described here—optimistic updates, debouncing, polling, and event-driven synchronization—you can maintain responsive, reliable, and scalable state management across the application.

[No sources needed since this section summarizes without analyzing specific files]