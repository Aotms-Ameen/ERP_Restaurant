# Frontend Architecture

<cite>
**Referenced Files in This Document**
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [DemoDataContext.jsx](file://biryanibox-frontend/src/context/DemoDataContext.jsx)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [tailwind.config.js](file://biryanibox-frontend/tailwind.config.js)
- [AOTMS App.jsx](file://AOTMS/src/App.jsx)
- [AOTMS Navbar.jsx](file://AOTMS/src/components/Navbar.jsx)
- [AOTMS vite.config.js](file://AOTMS/vite.config.js)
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
This document describes the frontend architecture for two related applications:
- The main React application under biryanibox-frontend, which supports customer and staff operations including authentication, cart, orders, reservations, catering, gift cards, and dashboards.
- The AOTMS marketing site under AOTMS, a standalone single-page marketing experience with scroll-driven storytelling, menu browsing, and a local cart drawer.

The documentation explains component composition using functional components and hooks, global state via Context API, routing with React Router, build configuration with Vite, Tailwind CSS integration, and strategies to avoid prop drilling. It also clarifies how the dual-application structure separates marketing from operational features while sharing common design principles.

## Project Structure
The repository contains two independent Vite-based React applications:
- biryanibox-frontend: Customer and staff-facing application with context providers, protected routes, and multiple pages.
- AOTMS: Marketing site with a single-page layout, local cart state, and section navigation.

```mermaid
graph TB
subgraph "Main Frontend"
M_main["main.jsx"]
M_app["App.jsx"]
M_auth["AuthContext.jsx"]
M_cart["CartContext.jsx"]
M_order["OrderContext.jsx"]
M_demo["DemoDataContext.jsx"]
M_routes["React Router Routes"]
end
subgraph "AOTMS Marketing Site"
A_app["AOTMS App.jsx"]
A_navbar["AOTMS Navbar.jsx"]
end
M_main --> M_app
M_main --> M_auth
M_main --> M_order
M_main --> M_cart
M_main --> M_demo
M_app --> M_routes
A_app --> A_navbar
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [AOTMS Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

## Core Components
The main frontend uses a layered provider pattern:
- AuthProvider manages user session, token persistence, login/register/logout, and role-aware redirects.
- OrderProvider loads menu, ingredients, and orders; exposes order lifecycle methods and coupon logic.
- CartProvider maintains per-table carts, syncs with backend when authenticated, and computes totals.
- DemoDataProvider provides reservations, catering, gift cards, deliveries, and order history data.

These contexts are exported from contexts.js and wrapped around the app in main.jsx.

Key responsibilities:
- Authentication: token validation, user normalization, event-driven logout handling.
- Orders: role-aware loading (customer vs staff), polling, status updates, estimates, financial metrics.
- Cart: table-scoped isolation, server sync, safe localStorage helpers, total computation.
- Demo data: reservations CRUD, conditional catering fetch based on role.

**Section sources**
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)

## Architecture Overview
The main frontend is a React application bootstrapped by main.jsx, which mounts the root element and wraps App with all context providers. App.jsx configures React Router with public and protected routes, redirecting users based on roles. The AOTMS marketing site is a separate Vite project with its own App.jsx that composes sections and manages a local cart.

```mermaid
graph TB
subgraph "Bootstrap"
B_main["main.jsx<br/>createRoot + StrictMode"]
B_providers["Providers:<br/>AuthProvider, OrderProvider,<br/>CartProvider, DemoDataProvider"]
end
subgraph "Routing"
R_router["BrowserRouter"]
R_public["Public Routes:<br/>Home, Cart, Checkout, Auth,<br/>History, Gift Cards, Catering,<br/>Reservations, Contact, Profile"]
R_protected["Protected Routes:<br/>Dashboard, Rider Portal"]
end
subgraph "State"
S_auth["AuthContext"]
S_order["OrderContext"]
S_cart["CartContext"]
S_demo["DemoDataContext"]
end
B_main --> B_providers
B_providers --> R_router
R_router --> R_public
R_router --> R_protected
R_public --> S_auth
R_public --> S_order
R_public --> S_cart
R_public --> S_demo
R_protected --> S_auth
R_protected --> S_order
R_protected --> S_cart
R_protected --> S_demo
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Detailed Component Analysis

### Main Frontend Application Routing and Guards
The main application defines public routes for customers and protected routes for staff and riders. A LoginGuard prevents already-authenticated users from accessing the login page and redirects them according to their role. ProtectedRoute enforces allowed roles for dashboard and rider portal.

```mermaid
flowchart TD
Start(["App Entry"]) --> Router["BrowserRouter"]
Router --> PublicRoutes["Public Routes"]
Router --> CustomerAuth["CustomerAuth Route"]
Router --> RiderPortal["Rider Portal (Protected)"]
Router --> StaffDashboard["Staff Dashboard (Protected)"]
CustomerAuth --> LoginGuard["LoginGuard"]
LoginGuard --> CheckAuthReady{"authReady?"}
CheckAuthReady --> |No| ShowForm["Show Login Form"]
CheckAuthReady --> |Yes| HasUser{"Has user?"}
HasUser --> |Yes| RoleCheck{"Role check"}
RoleCheck --> |delivery/rider| RedirectRider["Navigate to /rider"]
RoleCheck --> |owner/manager/waiter/chef| RedirectDash["Navigate to /dashboard"]
RoleCheck --> |customer| RedirectProfile["Navigate to /profile"]
HasUser --> |No| ShowForm
RiderPortal --> GuardRider["ProtectedRoute allowedRoles=['delivery','rider']"]
StaffDashboard --> GuardStaff["ProtectedRoute allowedRoles=['owner','manager','waiter','chef']"]
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

### Context Providers Pattern
The contexts.js file exports four contexts: AuthContext, OrderContext, CartContext, and DemoDataContext. Each provider encapsulates state and actions, exposing them through Provider value. main.jsx wraps the entire app with these providers to avoid prop drilling.

```mermaid
classDiagram
class AuthProvider {
+user
+loading
+error
+authReady
+login()
+commitLogin()
+register()
+logout()
+updateUser()
}
class OrderProvider {
+orders
+ingredients
+menu
+coupons
+availableCoupons
+usedCoupons
+createOrder()
+updateOrderStatus()
+acknowledgeOrder()
+deleteOrder()
+updateOrderEstimate()
+applyCoupon()
+dismissCustomerNotification()
}
class CartProvider {
+cart
+total
+tableNumber
+setTableNumber()
+addToCart()
+removeFromCart()
+removeLines()
+clearCart()
}
class DemoDataProvider {
+reservations
+cateringOrders
+giftCards
+deliveries
+orderHistory
+addReservation()
+updateReservationStatus()
+addCateringOrder()
}
AuthProvider --> OrderProvider : "wraps"
OrderProvider --> CartProvider : "wraps"
CartProvider --> DemoDataProvider : "wraps"
```

**Diagram sources**
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)

**Section sources**
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)

### Authentication Flow
Authentication persists tokens and user data in localStorage, validates sessions on load, and listens for unauthorized events to clear state. Login returns normalized user data without an immediate me() call to avoid race conditions; commitLogin finalizes the session after role confirmation. Logout clears tokens and related storage.

```mermaid
sequenceDiagram
participant UI as "Login Page"
participant Auth as "AuthProvider"
participant API as "authAPI"
participant Storage as "localStorage"
UI->>Auth : login(emailOrRole, password)
Auth->>API : authAPI.login({ email, password })
API-->>Auth : { user, token }
Auth->>Storage : set bb_token, bb_user
Auth-->>UI : { success, user, token }
Note over Auth,Storage : commitLogin(user, token) called after role confirmed
UI->>Auth : commitLogin(user, token)
Auth->>Storage : persist token and user
Auth-->>UI : dispatch 'bb : login' event
Note over Auth,API : On 401, api interceptor dispatches 'bb : unauthorized'
Auth->>Auth : setUser(null), setAuthReady(true)
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Cart State Management and Table Isolation
CartProvider isolates carts per table number, keeping guest QR sessions device-local while syncing account carts for authenticated customers. It uses safe localStorage helpers, computes totals, and handles add/remove/clear operations with optimistic UI and fallback to local state on network errors.

```mermaid
flowchart TD
Init(["Initialize CartProvider"]) --> LoadLocal["Load local carts from localStorage"]
LoadLocal --> DetectTable{"Is there a table number?"}
DetectTable --> |Yes| LocalOnly["Keep cart device-local"]
DetectTable --> |No| CheckAuth{"Is customer logged in?"}
CheckAuth --> |No| UseLocal["Use local cart only"]
CheckAuth --> |Yes| FetchDB["Fetch cart from DB"]
FetchDB --> SyncSuccess{"Sync success?"}
SyncSuccess --> |Yes| SetServer["Set server cart"]
SyncSuccess --> |No| Fallback["Fallback to local cart"]
AddItem["Add to Cart"] --> UpdateLocal["Update local cart"]
UpdateLocal --> InTable{"In table session or not logged in?"}
InTable --> |Yes| SkipSync["Skip server sync"]
InTable --> |No| CallAPI["Call cartAPI.add"]
CallAPI --> OnError{"Network error?"}
OnError --> |Yes| Reload["Reload cart from DB"]
OnError --> |No| Done["Done"]
RemoveItem["Remove from Cart"] --> UpdateQty["Decrease quantity or remove line"]
UpdateQty --> InTable2{"In table session or not logged in?"}
InTable2 --> |Yes| SkipSync2["Skip server sync"]
InTable2 --> |No| CallAPI2["Call cartAPI.update or remove"]
CallAPI2 --> OnError2{"Network error?"}
OnError2 --> |Yes| Reload2["Reload cart from DB"]
OnError2 --> |No| Done2["Done"]
```

**Diagram sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

### Orders and Menu Data
OrderProvider loads menu items and ingredients, with role-aware order fetching: customers see their own history, staff see all orders. It polls every 10 seconds for live updates, manages coupons locally, and exposes order creation, status updates, estimate adjustments, and deletion.

```mermaid
sequenceDiagram
participant UI as "Dashboard / Pages"
participant Order as "OrderProvider"
participant MenuAPI as "menuAPI"
participant IngredientAPI as "ingredientsAPI"
participant OrderAPI as "ordersAPI"
UI->>Order : Mount
Order->>MenuAPI : getAll()
MenuAPI-->>Order : menu items
Order->>IngredientAPI : getAll() (staff only)
IngredientAPI-->>Order : ingredients
Order->>OrderAPI : history(userId) if customer
OrderAPI-->>Order : normalized orders
Order->>OrderAPI : getAll() if staff
OrderAPI-->>Order : normalized orders
UI->>Order : createOrder(cart, table, waiter, params)
Order->>OrderAPI : create(payload)
OrderAPI-->>Order : new order
Order-->>UI : notification with orderId
UI->>Order : updateOrderStatus(orderId, status)
Order->>OrderAPI : updateStatus(orderId, status)
OrderAPI-->>Order : updated order
Order-->>UI : merged order state
```

**Diagram sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

**Section sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

### AOTMS Marketing Site Composition
AOTMS is a standalone marketing site composed of sections: hero scrollytelling, ingredients, craft, menu, QR access, contact, and footer. It manages a local cart persisted to localStorage and opens a checkout drawer for bag or checkout modes. Navigation uses smooth scrolling to sections rather than client-side routing.

```mermaid
graph TB
A_App["AOTMS App.jsx"]
A_Navbar["Navbar.jsx"]
A_Scrolly["ScrollytellingStage"]
A_Ingredients["IngredientsSection"]
A_Craft["CraftSection"]
A_Menu["MenuSection"]
A_QR["QrAccessSection"]
A_Contact["ContactSection"]
A_Footer["Footer"]
A_Drawer["CheckoutDrawer"]
A_App --> A_Navbar
A_App --> A_Scrolly
A_App --> A_Ingredients
A_App --> A_Craft
A_App --> A_Menu
A_App --> A_QR
A_App --> A_Contact
A_App --> A_Footer
A_App --> A_Drawer
A_Navbar --> A_App
A_Menu --> A_Drawer
```

**Diagram sources**
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [AOTMS Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)

**Section sources**
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [AOTMS Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)

## Dependency Analysis
The main frontend depends on:
- React Router for navigation and route guards.
- Context API for global state across providers.
- Vite for development and production builds with manual chunking for performance.
- Tailwind CSS for styling and responsive design.

AOTMS depends on:
- Vite for development and production builds.
- Functional components and hooks for local state management.
- Lucide icons for UI elements.

```mermaid
graph LR
subgraph "Main Frontend Dependencies"
D_router["react-router-dom"]
D_context["React Context API"]
D_vite["Vite + @vitejs/plugin-react"]
D_tailwind["Tailwind CSS"]
end
subgraph "AOTMS Dependencies"
A_vite["Vite + @vitejs/plugin-react"]
A_icons["lucide-react"]
end
D_router --> MainApp["App.jsx"]
D_context --> Providers["Context Providers"]
D_vite --> Build["Build Config"]
D_tailwind --> Styles["Styling"]
A_vite --> A_Build["AOTMS Build Config"]
A_icons --> A_UI["AOTMS UI"]
```

**Diagram sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [AOTMS vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [AOTMS vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

## Performance Considerations
- Code splitting: Vite manualChunks separates React core, UI libraries, vendor code, and heavy pages like Dashboard, POS, Home, and Auth into distinct chunks to reduce initial bundle size.
- Polling: OrderProvider polls orders every 10 seconds; ensure this interval is appropriate for your deployment scale.
- Local-first cart: CartProvider keeps table carts device-local and only syncs account carts for authenticated users, reducing unnecessary network calls.
- Safe storage: All localStorage reads/writes use try/catch wrappers to prevent crashes on quota or parsing errors.
- Optimistic updates: Order status and estimate changes update UI immediately and reconcile with server responses.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Token invalidation: When any request returns 401, the api interceptor dispatches a global event; AuthProvider listens and clears user state, ensuring ProtectedRoute can redirect correctly.
- Cart sync failures: If DB load fails, CartProvider falls back to local cart and logs warnings; retry on login/logout/unauthorized events.
- Menu fallback: If menu API fails, OrderProvider sets MOCK_MENU so customers can still browse.
- Role mismatches: Login avoids immediate me() call to prevent race conditions; commitLogin finalizes session after role confirmation.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

## Conclusion
The frontend architecture combines a robust main application with a focused marketing site. The main app leverages React Router, Context API, and Vite for scalable state management and optimized builds. Tailwind CSS provides consistent styling and responsive patterns. The AOTMS site remains lightweight with local state and scroll-driven navigation. Together, they deliver a cohesive experience for both marketing and operational needs while maintaining clear separation of concerns.

[No sources needed since this section summarizes without analyzing specific files]