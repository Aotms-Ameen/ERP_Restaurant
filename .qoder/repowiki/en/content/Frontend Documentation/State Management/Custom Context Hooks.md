# Custom Context Hooks

<cite>
**Referenced Files in This Document**
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [DemoDataContext.jsx](file://biryanibox-frontend/src/context/DemoDataContext.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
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
This document explains the custom React hooks that provide simplified access to global state contexts in the frontend application. The useContextHooks utility exports small, consistent hooks that wrap React context consumption. These hooks abstract away complex context usage patterns and expose reusable state access methods for authentication, cart, orders, and demo data. The documentation covers hook composition, error handling within providers, performance optimizations, testing strategies, debugging techniques, and best practices for extending or creating new feature-specific hooks.

## Project Structure
The relevant code lives under the frontend context directory:
- Context definitions are exported from a single file.
- Each domain (auth, cart, orders, demo data) has its own provider component.
- A thin utility module exports one hook per context.
- Application components consume these hooks instead of calling useContext directly.

```mermaid
graph TB
subgraph "Context Layer"
Ctx["contexts.js<br/>createContext()"]
AuthProv["AuthContext.jsx<br/>AuthProvider"]
CartProv["CartContext.jsx<br/>CartProvider"]
OrderProv["OrderContext.jsx<br/>OrderProvider"]
DemoProv["DemoDataContext.jsx<br/>DemoDataProvider"]
end
subgraph "Hook Utilities"
Hooks["useContextHooks.js<br/>useAuth, useOrders, useCart, useDemoData"]
end
subgraph "Consumers"
App["App.jsx"]
Guard["ProtectedRoute.jsx"]
Pages["Pages & Components"]
end
Ctx --> AuthProv
Ctx --> CartProv
Ctx --> OrderProv
Ctx --> DemoProv
Hooks --> Ctx
App --> Hooks
Guard --> Hooks
Pages --> Hooks
AuthProv --> Hooks
CartProv --> Hooks
OrderProv --> Hooks
DemoProv --> Hooks
```

**Diagram sources**
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Core Components
The core of this system is a set of four lightweight hooks that wrap React’s useContext:
- useAuth: returns authentication state and actions.
- useOrders: returns menu, ingredients, orders, coupons, and order-related actions.
- useCart: returns current cart items, totals, table session info, and cart mutation helpers.
- useDemoData: returns reservations, catering orders, and related actions.

These hooks centralize context consumption so components do not need to know about specific context objects. They also ensure consistent destructuring patterns across the app.

Key responsibilities:
- Provide a stable API surface for each domain.
- Keep consumers decoupled from provider internals.
- Enable consistent error handling and loading states via provider logic.

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

## Architecture Overview
The architecture separates concerns between context definition, provider logic, and consumer hooks:
- contexts.js defines the raw React contexts.
- Provider components manage state, side effects, persistence, and API calls.
- useContextHooks.js exposes simple hooks for consumers.
- App and route guards consume hooks to control navigation and UI.

```mermaid
sequenceDiagram
participant Comp as "Component"
participant Hook as "useContextHooks"
participant Ctx as "React Context"
participant Prov as "Provider"
participant API as "API Service"
Comp->>Hook : call useAuth()/useCart()/useOrders()/useDemoData()
Hook->>Ctx : useContext(...)
Ctx-->>Hook : value object
Hook-->>Comp : { state, actions }
Note over Prov,API : Providers perform side effects,<br/>persist to localStorage, and call APIs
```

**Diagram sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Detailed Component Analysis

### useContextHooks Utility
The utility module exports four hooks that simply call useContext with the corresponding context. This keeps consumers free of direct context imports and ensures a uniform interface.

- useAuth: returns auth state and functions such as login, register, logout, updateUser, and commitLogin.
- useOrders: returns menu, ingredients, orders, coupons, and order management functions.
- useCart: returns cart items, total, tableNumber, syncing, and cart mutation helpers.
- useDemoData: returns reservations, catering orders, and reservation/catering actions.

Best practices demonstrated:
- Single responsibility per hook.
- No business logic inside hooks; all logic lives in providers.
- Consistent naming and return shapes.

```mermaid
classDiagram
class UseContextHooks {
+useAuth()
+useOrders()
+useCart()
+useDemoData()
}
class AuthContext
class CartContext
class OrderContext
class DemoDataContext
UseContextHooks --> AuthContext : "consumes"
UseContextHooks --> CartContext : "consumes"
UseContextHooks --> OrderContext : "consumes"
UseContextHooks --> DemoDataContext : "consumes"
```

**Diagram sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

### Authentication Context and Hook Usage
The AuthProvider manages user state, token persistence, role-based redirects, and global unauthorized signals. It normalizes user data, handles login/register/logout flows, and updates local storage consistently.

Key behaviors:
- Initializes user from localStorage and verifies token via API.
- Emits and listens for global events like bb:unauthorized and bb:login.
- Provides login, commitLogin, register, logout, and updateUser.

Components consume useAuth to guard routes and render UI based on user state.

```mermaid
flowchart TD
Start([Mount AuthProvider]) --> CheckToken["Read token from localStorage"]
CheckToken --> HasToken{"Has token?"}
HasToken -- "No" --> ReadyTrue["Set authReady = true"]
HasToken -- "Yes" --> VerifyMe["Call API /me"]
VerifyMe --> Success{"Success?"}
Success -- "Yes" --> SaveUser["Normalize user and save to localStorage"]
SaveUser --> ReadyTrue
Success -- "No" --> ClearStorage["Clear token/user and set user=null"]
ClearStorage --> ReadyTrue
ReadyTrue --> ListenEvents["Listen for bb:unauthorized"]
ListenEvents --> End([Ready for consumers])
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

Usage examples:
- App.jsx uses useAuth to implement LoginGuard and redirect users by role.
- ProtectedRoute.jsx waits for authReady before deciding navigation.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Cart Context and Hook Usage
The CartProvider maintains per-table carts and a shared online/takeaway cart bucket. It persists state to localStorage, syncs with the backend when appropriate, and provides safe helpers for adding, removing, clearing, and dropping lines.

Key behaviors:
- Maintains tableNumber and maps carts by table key.
- Persists active table and all carts to localStorage safely.
- Loads cart from DB only for non-table sessions and authenticated customers.
- Exposes addToCart, removeFromCart, removeLines, clearCart, total, tableNumber, setTableNumber, syncing.

```mermaid
flowchart TD
Init([Initialize CartProvider]) --> LoadLocal["Load local carts and tableNumber"]
LoadLocal --> ActiveBucket["Compute active table bucket"]
ActiveBucket --> SyncCheck{"Is customer logged in and not table session?"}
SyncCheck -- "Yes" --> FetchDB["Fetch cart from API"]
SyncCheck -- "No" --> SkipSync["Skip DB sync"]
FetchDB --> UpdateState["Update cart state"]
SkipSync --> End([Ready for consumers])
UpdateState --> End
subgraph "Mutations"
Add["addToCart(item)"] --> LocalUpdate["Update local cart"]
Remove["removeFromCart(id)"] --> LocalUpdate
Clear["clearCart()"] --> LocalUpdate
Drop["removeLines(ids)"] --> LocalUpdate
end
LocalUpdate --> ServerSync{"In table session or not logged in?"}
ServerSync -- "Yes" --> End
ServerSync -- "No" --> APICall["Call cart API"]
APICall --> OnError{"Error?"}
OnError -- "Yes" --> Reload["Reload cart from DB"]
OnError -- "No" --> End
```

**Diagram sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

### Orders Context and Hook Usage
The OrderProvider loads menu, ingredients, and orders based on user roles. It supports coupon management, order creation, status updates, estimate nudges, deletion, and inventory operations.

Key behaviors:
- Role-aware order loading: customers see their history; staff see all orders.
- Polling interval keeps dashboards in sync.
- Creates orders with normalized payloads and optimistic UI updates.
- Updates menu stock and ingredient stock with server confirmation.

```mermaid
sequenceDiagram
participant Comp as "Component"
participant Hook as "useOrders"
participant Prov as "OrderProvider"
participant API as "ordersAPI/menuAPI/ingredientsAPI"
Comp->>Hook : useOrders()
Hook-->>Comp : { orders, menu, ingredients, createOrder, ... }
Comp->>Prov : createOrder(cart, table, waiter, params)
Prov->>API : POST orders.create(payload)
API-->>Prov : normalized order
Prov->>Prov : update local orders and notification
Prov-->>Comp : { success, orderId }
```

**Diagram sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

**Section sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

### Demo Data Context and Hook Usage
The DemoDataProvider provides reservations and catering data, guarded by role checks to avoid forbidden requests. It offers addReservation, updateReservationStatus, and addCateringOrder.

Key behaviors:
- Reads stored role from localStorage to decide which endpoints to call.
- Safely sets empty arrays on API failures.
- Returns structured results for success/error cases.

**Section sources**
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Dependency Analysis
The dependency graph shows how hooks depend on contexts and how providers depend on services and local storage. Consumers depend only on hooks.

```mermaid
graph LR
Hooks["useContextHooks.js"] --> Ctx["contexts.js"]
Hooks --> AuthProv["AuthContext.jsx"]
Hooks --> CartProv["CartContext.jsx"]
Hooks --> OrderProv["OrderContext.jsx"]
Hooks --> DemoProv["DemoDataContext.jsx"]
AuthProv --> API["services/api"]
CartProv --> API
OrderProv --> API
DemoProv --> API
App["App.jsx"] --> Hooks
Guard["ProtectedRoute.jsx"] --> Hooks
```

**Diagram sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)

## Performance Considerations
- Minimal hook overhead: useContextHooks.js contains no logic, reducing re-renders caused by hook changes.
- Provider-level memoization: CartProvider uses useCallback for setCart and loadCartFromDB to prevent unnecessary recalculations.
- Safe persistence: CartProvider wraps localStorage reads/writes with try/catch helpers to avoid blocking renders.
- Selective polling: OrderProvider polls orders at a fixed interval but avoids redundant calls when tokens are missing or roles are delivery.
- Optimistic updates: OrderProvider updates UI immediately and reconciles with server responses, falling back to reload on errors.
- Avoiding leaks: CartProvider restricts DB sync for table sessions and unauthenticated users to reduce network calls.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Token invalidation: When a 401 occurs, AuthProvider clears user state and sets authReady to true so ProtectedRoute can redirect without flashing.
- Cart sync failures: If DB load fails, CartProvider falls back to local cart and logs warnings; it retries after login/logout/unauthorized events.
- Menu fallback: OrderProvider uses a local mock menu if the backend is unavailable, ensuring browsing still works.
- Role-based access: DemoDataProvider skips restricted endpoints for non-admin roles to prevent 403 errors.

Debugging tips:
- Inspect localStorage keys: bb_token, bb_user, biryani_box_cart, biryani_box_table_carts, biryani_box_table, bb_coupons.
- Watch global events: bb:login, bb:logout, bb:unauthorized.
- Check console warnings for cart DB load failures and API errors.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Conclusion
The useContextHooks utility provides a clean, consistent interface to global state contexts. Providers encapsulate complex logic, error handling, persistence, and API interactions, while hooks keep components simple and focused. This separation improves maintainability, testability, and performance. Following the patterns shown here enables teams to extend the system with new feature-specific hooks and providers while preserving consistency across the application.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Creating a New Feature-Specific Hook
Steps:
- Define a new context in contexts.js using createContext().
- Create a provider component that manages state, side effects, and exposes actions.
- Export a new hook in useContextHooks.js that calls useContext with the new context.
- Consume the hook in components instead of importing the context directly.

Best practices:
- Keep hooks thin and declarative.
- Put business logic in providers.
- Normalize data shapes returned by APIs.
- Handle errors gracefully and provide fallbacks.

**Section sources**
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

### Extending Existing Hooks
Approaches:
- Add new fields or actions to the provider’s value object.
- Ensure backward compatibility by keeping existing properties unchanged.
- Document new behavior in provider comments and tests.

Example pattern:
- Extend CartProvider to include a new action like mergeCartWithRemote().
- Expose it through useCart so components can call it uniformly.

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)

### Testing Strategies
- Mock React contexts: Provide fake context values in test wrappers.
- Test provider logic: Assert state transitions after actions like login, addToCart, createOrder.
- Simulate API failures: Throw errors in mocked services and verify fallback behavior.
- Validate localStorage interactions: Ensure keys are read/written correctly.
- Use event simulation: Dispatch bb:login, bb:logout, bb:unauthorized to test global listeners.

[No sources needed since this section provides general guidance]

### Debugging Techniques
- Add logging around API calls and localStorage mutations.
- Use browser DevTools to inspect context values and component props.
- Monitor global events with window.addEventListener in development.
- Introduce temporary flags in providers to toggle verbose logging.

[No sources needed since this section provides general guidance]

### Best Practices for Hook Development
- Keep hooks pure and free of side effects.
- Centralize side effects in providers.
- Use consistent return shapes across hooks.
- Prefer functional updates for state to avoid stale closures.
- Wrap unsafe operations (localStorage, network) with try/catch.
- Provide meaningful error messages and fallbacks.

[No sources needed since this section provides general guidance]