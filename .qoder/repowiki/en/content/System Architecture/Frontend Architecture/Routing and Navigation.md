# Routing and Navigation

<cite>
**Referenced Files in This Document**
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
</cite>

## Update Summary
**Changes Made**
- Updated Performance Considerations section to reflect React.lazy() implementation with Suspense fallbacks
- Added new Lazy Loading Strategy section documenting the bundle optimization improvements
- Enhanced Architecture Overview diagram to show lazy loading pattern
- Updated Detailed Component Analysis to include lazy loading implementation details
- Added specific metrics about bundle size reduction from 344.91 kB to 230.30 kB

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Lazy Loading Strategy](#lazy-loading-strategy)
7. [Dependency Analysis](#dependency-analysis)
8. [Performance Considerations](#performance-considerations)
9. [Troubleshooting Guide](#troubleshooting-guide)
10. [Conclusion](#conclusion)

## Introduction
This document explains the routing and navigation system used by the BiryaniBox frontend. It covers React Router v6 configuration, route definitions, nested routing patterns, role-based access control using a protected route wrapper, login guard behavior, public/staff/rider navigation flows, URL parameter handling, query string usage, programmatic navigation techniques, and performance optimizations including React.lazy() with Suspense fallbacks for staff-only routes that reduce initial bundle size from 344.91 kB to 230.30 kB.

## Project Structure
The routing layer is centralized in the application root component. Public customer routes, staff dashboard routes, rider portal routes, and authentication guards are declared together. Protected routes wrap sensitive pages with role checks. Context provides authentication state consumed by guards and pages. Staff-only components are lazy-loaded to optimize initial bundle size.

```mermaid
graph TB
App["App.jsx<br/>Router + Routes + Suspense"] --> Public["Public Routes<br/>Home / Cart / Checkout / Auth / History / Gift Cards / Catering / Reservations / Contact / Profile"]
App --> LoginGuard["LoginGuard<br/>Redirects authenticated users"]
App --> StaffRoutes["Staff Routes<br/>/dashboard + /dashboard/*"]
App --> RiderRoutes["Rider Routes<br/>/rider + /delivery/hub redirect"]
StaffRoutes --> Dashboard["Dashboard.jsx<br/>(Lazy Loaded)"]
RiderRoutes --> DeliveryDashboard["DeliveryDashboard.jsx<br/>(Lazy Loaded)"]
LoginGuard --> CustomerAuth["CustomerAuth.jsx"]
Public --> Home["Home.jsx"]
Public --> Cart["Cart.jsx"]
Public --> Checkout["Checkout.jsx"]
Suspense["Suspense Fallback<br/>RouteFallback"] --> App
```

**Diagram sources**
- [App.jsx:38-107](file://biryanibox-frontend/src/App.jsx#L38-L107)
- [Dashboard.jsx:1-20](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L20)
- [DeliveryDashboard.jsx:1-12](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L12)
- [Home.jsx:1-15](file://biryanibox-frontend/src/pages/Home.jsx#L1-L15)
- [Cart.jsx:1-15](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L15)
- [Checkout.jsx:1-12](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L12)

**Section sources**
- [App.jsx:38-107](file://biryanibox-frontend/src/App.jsx#L38-L107)

## Core Components
- BrowserRouter (Router): Wraps the app and enables client-side routing with history-based URLs.
- Routes and Route: Declares all top-level paths and their elements.
- Navigate: Used for redirects from guards and within pages.
- ProtectedRoute: Guards routes based on authentication and allowed roles.
- LoginGuard: Redirects already-authenticated users away from login to appropriate dashboards.
- AuthContext: Provides user, authReady, and authentication actions consumed by guards and pages.
- Suspense: Wraps lazy-loaded components with fallback UI during loading states.

Key responsibilities:
- Centralized route declarations in the root component.
- Role-based protection via ProtectedRoute.
- Optimistic login form rendering while verifying token via authReady.
- Programmatic navigation using useNavigate and search params via useSearchParams.
- Lazy loading of staff-only components to reduce initial bundle size.

**Section sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Architecture Overview
The routing architecture uses React Router v6 with a single Router at the root. Public routes render without authentication. Sensitive routes are wrapped with ProtectedRoute, which waits for authReady before deciding whether to show content or redirect. The LoginGuard prevents authenticated users from accessing the login page by redirecting them to the correct destination based on role. Staff-only components are lazy-loaded with Suspense fallbacks to optimize initial bundle size.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant Router as "BrowserRouter"
participant App as "App.jsx"
participant Guard as "ProtectedRoute.jsx"
participant Auth as "AuthContext.jsx"
participant Lazy as "React.lazy()"
participant Page as "Page Component"
Browser->>Router : Navigate to /dashboard
Router->>App : Render Routes
App->>Guard : Wrap /dashboard with ProtectedRoute
Guard->>Auth : Read { user, authReady }
Auth-->>Guard : { user?, authReady? }
alt authReady false
Guard-->>Browser : Show loading spinner
else user missing
Guard-->>Browser : Navigate to /auth
else role not allowed
Guard-->>Browser : Navigate to / or /auth
else role allowed
App->>Lazy : Load Dashboard component
Lazy-->>App : Return component when ready
App->>Suspense : Show fallback during load
Suspense-->>Browser : Display "Plating the page…"
App->>Page : Render Dashboard when loaded
end
```

**Diagram sources**
- [App.jsx:38-107](file://biryanibox-frontend/src/App.jsx#L38-L107)
- [ProtectedRoute.jsx:5-36](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L36)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

## Detailed Component Analysis

### Root Router and Route Definitions
- Router configuration: Uses BrowserRouter with future flags for transition and relative splat path behavior.
- Public routes: Home, Cart, Checkout, CustomerAuth, OrderHistory, GiftCards, Catering, Reservations, Contact, Profile.
- Login guard: Wraps CustomerAuth to prevent authenticated users from seeing login.
- Rider portal: Protected route for delivery/rider roles; alias /delivery/hub redirects to /rider.
- Staff dashboard: Protected route for owner/manager/waiter/chef roles; nested wildcard /dashboard/* renders the same Dashboard component.
- Fallback: Unknown paths redirect to home.
- Lazy loading: Staff-only components (Dashboard, DeliveryDashboard, ProfileHub, Games, DesignSystem) are wrapped with React.lazy() and Suspense.

```mermaid
flowchart TD
Start(["App Entry"]) --> Router["BrowserRouter"]
Router --> Public["Public Routes"]
Router --> LoginGuard["LoginGuard -> CustomerAuth"]
Router --> Rider["ProtectedRoute allowedRoles=['delivery','rider'] -> DeliveryDashboard (Lazy)"]
Router --> Staff["ProtectedRoute allowedRoles=['owner','manager','waiter','chef'] -> Dashboard (Lazy)"]
Staff --> Nested["Wildcard /dashboard/* -> Dashboard"]
Router --> Fallback["* -> Navigate('/')"]
Suspense["Suspense with RouteFallback"] --> Router
```

**Diagram sources**
- [App.jsx:38-107](file://biryanibox-frontend/src/App.jsx#L38-L107)

**Section sources**
- [App.jsx:38-107](file://biryanibox-frontend/src/App.jsx#L38-L107)

### ProtectedRoute Component
ProtectedRoute enforces:
- Wait for authReady to avoid flash redirects.
- Redirect unauthenticated users to /auth.
- Redirect riders attempting to access staff routes to /rider.
- Redirect unauthorized roles to / for customers or /auth otherwise.

```mermaid
flowchart TD
Enter(["ProtectedRoute Entry"]) --> CheckReady{"authReady?"}
CheckReady --> |No| Loading["Show loading spinner"]
CheckReady --> |Yes| CheckUser{"user present?"}
CheckUser --> |No| ToAuth["Navigate('/auth')"]
CheckUser --> |Yes| CheckRole{"role in allowedRoles?"}
CheckRole --> |No| Redirect["Navigate('/' if customer, else '/auth')"]
CheckRole --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:5-36](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L36)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### LoginGuard Wrapper
LoginGuard ensures:
- If authReady is false, render children optimistically.
- If user exists, redirect based on role:
  - delivery/rider → /rider
  - owner/manager/waiter/chef → /dashboard
  - customer → /profile
- Otherwise, render the login page.

```mermaid
flowchart TD
Enter(["LoginGuard Entry"]) --> Ready{"authReady?"}
Ready --> |No| Children["Render children"]
Ready --> |Yes| HasUser{"user present?"}
HasUser --> |No| Children
HasUser --> |Yes| RoleCheck{"user.role"}
RoleCheck --> |delivery|rider| Rider["Navigate('/rider')"]
RoleCheck --> |owner/manager/waiter/chef| Staff["Navigate('/dashboard')"]
RoleCheck --> |customer| Profile["Navigate('/profile')"]
```

**Diagram sources**
- [App.jsx:31-49](file://biryanibox-frontend/src/App.jsx#L31-L49)

**Section sources**
- [App.jsx:31-49](file://biryanibox-frontend/src/App.jsx#L31-L49)

### Authentication Context and Auth Flow
AuthContext manages:
- Initial token verification via API when a token exists.
- Setting authReady after verification completes or fails.
- Handling global 401 events to clear user state.
- Normalizing user data and persisting tokens/user info.

```mermaid
sequenceDiagram
participant App as "App.jsx"
participant Auth as "AuthContext.jsx"
participant API as "authAPI.me()"
participant Storage as "localStorage"
App->>Auth : Mount Provider
Auth->>Storage : Read 'bb_token'
alt Token exists
Auth->>API : Call me()
API-->>Auth : User data
Auth->>Storage : Save 'bb_user'
else No token
Auth->>Auth : Set authReady = true
end
API-->>Auth : Finally set authReady = true
```

**Diagram sources**
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Public Routes: Home, Cart, Checkout
- Home:
  - Reads table number from query string (?table=...) to switch to a table menu view.
  - Uses useNavigate for programmatic navigation to cart and sections.
  - Integrates with cart context and order hooks.
- Cart:
  - Uses useNavigate to go back to menu preserving table query.
  - Handles guest checkout flow and order placement.
  - Displays live order tracking and success banner.
- Checkout:
  - Uses useNavigate to return to cart and home.
  - Applies dynamic delivery pricing and reward coupons.
  - Processes payment and shows confirmation.

```mermaid
sequenceDiagram
participant Home as "Home.jsx"
participant Cart as "Cart.jsx"
participant Checkout as "Checkout.jsx"
participant Router as "useNavigate"
Home->>Router : navigate('/cart')
Cart->>Router : navigate('/checkout')
Checkout->>Router : navigate('/')
Note over Home,Cart : Query ?table preserved for dine-in sessions
```

**Diagram sources**
- [Home.jsx:141-264](file://biryanibox-frontend/src/pages/Home.jsx#L141-L264)
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)

**Section sources**
- [Home.jsx:1-296](file://biryanibox-frontend/src/pages/Home.jsx#L1-L296)
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)

### Staff Routes: Dashboard
- Protected by allowedRoles ['owner', 'manager', 'waiter', 'chef'].
- Nested wildcard /dashboard/* renders the same Dashboard component, enabling internal tabs and sub-routes managed by the component itself.
- Uses useNavigate and useSearchParams for internal navigation and tab state synchronization.
- Lazy loaded with React.lazy() to reduce initial bundle size.

```mermaid
flowchart TD
StaffEntry["/dashboard"] --> Guard["ProtectedRoute allowedRoles=['owner','manager','waiter','chef']"]
Guard --> Lazy["React.lazy(() => import('./pages/Dashboard'))"]
Lazy --> Suspense["Suspense with RouteFallback"]
Suspense --> Dashboard["Dashboard.jsx"]
Dashboard --> Tabs["Internal Tabs & Subroutes"]
Dashboard --> SearchParams["useSearchParams for activeTab"]
```

**Diagram sources**
- [App.jsx:86-102](file://biryanibox-frontend/src/App.jsx#L86-L102)
- [Dashboard.jsx:1-20](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L20)

**Section sources**
- [App.jsx:86-102](file://biryanibox-frontend/src/App.jsx#L86-L102)
- [Dashboard.jsx:1-800](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L800)

### Rider Routes: DeliveryDashboard
- Protected by allowedRoles ['delivery', 'rider'].
- Alias /delivery/hub redirects to /rider.
- Uses useSearchParams to sync tab state with URL query parameters.
- Implements auto-refresh and visibility refresh for real-time updates.
- Lazy loaded with React.lazy() to reduce initial bundle size.

```mermaid
flowchart TD
RiderEntry["/rider"] --> Guard["ProtectedRoute allowedRoles=['delivery','rider']"]
Guard --> Lazy["React.lazy(() => import('./pages/DeliveryDashboard'))"]
Lazy --> Suspense["Suspense with RouteFallback"]
Suspense --> Delivery["DeliveryDashboard.jsx"]
Delivery --> Params["useSearchParams('tab')"]
Delivery --> Refresh["Auto-refresh + VisibilityRefresh"]
Alias["/delivery/hub"] --> Redirect["Navigate('/rider')"]
```

**Diagram sources**
- [App.jsx:75-84](file://biryanibox-frontend/src/App.jsx#L75-L84)
- [DeliveryDashboard.jsx:567-631](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L631)

**Section sources**
- [App.jsx:75-84](file://biryanibox-frontend/src/App.jsx#L75-L84)
- [DeliveryDashboard.jsx:1-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L800)

### URL Parameter Handling and Query Strings
- Table scanning: Home reads ?table=... to enter table menu mode and preserves it when navigating back to menu.
- Tab state: DeliveryDashboard syncs tab selection with URL query parameters using setSearchParams and useSearchParams.
- Programmatic navigation: All pages use useNavigate for transitions, including passing query strings where needed.

```mermaid
flowchart TD
Scan["Scan QR -> /?table=N"] --> Home["Home.jsx reads searchParams.get('table')"]
Home --> TableMode["TableMenuView(tableParam)"]
TableMode --> Cart["navigate('/cart')"]
Cart --> MenuBack["navigate('/?table=N')"]
Rider["DeliveryDashboard.jsx"] --> TabURL["setSearchParams({ tab })"]
Rider --> TabRead["useSearchParams('tab')"]
```

**Diagram sources**
- [Home.jsx:141-264](file://biryanibox-frontend/src/pages/Home.jsx#L141-L264)
- [DeliveryDashboard.jsx:567-579](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L579)

**Section sources**
- [Home.jsx:1-296](file://biryanibox-frontend/src/pages/Home.jsx#L1-L296)
- [DeliveryDashboard.jsx:1-800](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L1-L800)

### Programmatic Navigation Techniques
- useNavigate: Used across Home, Cart, Checkout, Dashboard, and DeliveryDashboard for transitions.
- Navigate component: Used in App.jsx for redirects from guards and fallback routes.
- Search params: useSearchParams for reading/writing query strings (e.g., table, tab).

Best practices observed:
- Preserve session context (e.g., table number) when navigating back to menu.
- Use replace flag for redirects that should not add history entries (guards).
- Debounce expensive operations (e.g., delivery pricing) to reduce network calls.

**Section sources**
- [App.jsx:31-49](file://biryanibox-frontend/src/App.jsx#L31-L49)
- [Home.jsx:141-264](file://biryanibox-frontend/src/pages/Home.jsx#L141-L264)
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)
- [DeliveryDashboard.jsx:567-579](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L567-L579)

## Lazy Loading Strategy

### Implementation Details
The application implements React.lazy() with Suspense fallbacks for staff-only routes to optimize initial bundle size. This reduces the initial JavaScript payload from 344.91 kB to 230.30 kB, representing a 33% reduction in bundle size.

**Lazy-loaded components:**
- Dashboard: Staff management interface
- DeliveryDashboard: Rider portal interface  
- ProfileHub: User profile management
- Games: Party games interface
- DesignSystem: Design reference documentation

**Suspense fallback:**
A custom RouteFallback component displays a loading indicator with the message "Plating the page…" while lazy components are being fetched and compiled.

```mermaid
flowchart TD
InitialLoad["Initial App Load"] --> PublicComponents["Public Components<br/>(Immediate)"]
InitialLoad --> LazyImports["React.lazy() Imports<br/>(Deferred)"]
PublicComponents --> FirstPaint["Fast First Paint<br/>(230.30 kB)"]
LazyImports --> RouteAccess["Route Access Required"]
RouteAccess --> ComponentFetch["Component Fetch"]
ComponentFetch --> ComponentCompile["Component Compile"]
ComponentCompile --> ComponentRender["Component Render"]
Suspense["Suspense Fallback"] --> ComponentRender
```

**Diagram sources**
- [App.jsx:18-29](file://biryanibox-frontend/src/App.jsx#L18-L29)

### Bundle Optimization Benefits
- **Reduced Initial Payload**: Staff-only features don't impact customer experience
- **Faster Time-to-Interactive**: Critical customer routes load immediately
- **Better Caching**: Separate chunks enable more efficient browser caching
- **Improved SEO**: Faster initial load improves search engine rankings

### Build Configuration
Vite's manualChunks configuration creates optimized bundles:
- `vendor-react`: React core libraries
- `vendor-ui`: UI libraries (framer-motion, lucide-react)
- `vendor`: Other node_modules
- `dashboard`: Staff dashboard component
- `pos`: Point of sale component
- `home`: Home page component
- `auth`: Authentication components

**Section sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [vite.config.js:15-55](file://biryanibox-frontend/vite.config.js#L15-L55)

## Dependency Analysis
Routing dependencies:
- App.jsx depends on react-router-dom (Router, Routes, Route, Navigate) and imports all page components.
- ProtectedRoute depends on AuthContext for user and authReady.
- Pages depend on contexts (useAuth, useCart, useOrders) and services (api modules).
- AuthContext depends on api.js for authentication endpoints.
- Suspense wraps lazy-loaded components for loading state management.

```mermaid
graph LR
App["App.jsx"] --> Pages["Pages (Home, Cart, Checkout, Dashboard, DeliveryDashboard)"]
App --> Guards["ProtectedRoute, LoginGuard"]
Guards --> Auth["AuthContext"]
Pages --> Auth
Pages --> Services["services/api"]
Auth --> Services
Suspense["Suspense"] --> LazyPages["Lazy Pages"]
LazyPages --> Pages
```

**Diagram sources**
- [App.jsx:1-17](file://biryanibox-frontend/src/App.jsx#L1-L17)
- [ProtectedRoute.jsx:1-4](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L4)
- [AuthContext.jsx:1-4](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L4)

**Section sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Performance Considerations
- **Lazy loading**: Staff-only components (Dashboard, DeliveryDashboard, ProfileHub, Games, DesignSystem) use React.lazy() with Suspense fallbacks, reducing initial bundle size from 344.91 kB to 230.30 kB (33% reduction).
- **Code splitting**: Vite's manualChunks configuration creates optimized bundles for different feature areas.
- **Memoization**: Use React.memo for stable components (e.g., Sidebar in Dashboard) to avoid unnecessary re-renders.
- **Debouncing**: Debounce expensive operations such as delivery fee calculation to limit API calls.
- **Polling strategy**: Use interval-based polling with visibility refresh to keep rider data fresh without excessive requests.
- **Avoid redundant renders**: Ensure guards wait for authReady to prevent flash redirects and unnecessary re-renders.

**Updated** Added specific metrics about bundle size optimization and lazy loading implementation.

Recommendations:
- Implement lazy loading for protected routes to improve first paint performance.
- Keep ProtectedRoute minimal and fast; move heavy UI out of guards.
- Optimize search param updates to avoid unnecessary re-renders.
- Cache frequently accessed data locally when safe (e.g., table numbers, user preferences).
- Monitor bundle sizes regularly to ensure lazy loading continues to provide benefits.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Flash redirect to login: Ensure authReady is true before making redirect decisions in ProtectedRoute.
- Riders redirected to staff dashboard: Verify allowedRoles logic and role mapping in ProtectedRoute.
- Lost table session after ordering: Preserve ?table query when navigating back to menu from Cart.
- Stale cart items: Handle stale item IDs gracefully and prompt user to confirm before retrying.
- Delivery pricing errors: Debounce address changes and display error states clearly.
- Lazy loading issues: Ensure Suspense is properly configured around lazy components and fallback UI is visible during loading.

Debugging tips:
- Inspect URL query parameters for table and tab state.
- Check localStorage for tokens and user data consistency.
- Monitor API responses for 401 events and ensure user state is cleared.
- Use browser dev tools to track navigation and redirects.
- Check Network tab for lazy component loading and bundle sizes.
- Verify Suspense fallback appears correctly during component loading.

**Section sources**
- [ProtectedRoute.jsx:5-36](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L5-L36)
- [AuthContext.jsx:18-38](file://biryanibox-frontend/src/context/AuthContext.jsx#L18-L38)
- [Cart.jsx:796-800](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L800)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)

## Conclusion
The routing and navigation system combines React Router v6 with role-based guards and context-driven authentication to deliver a secure and responsive experience across public, staff, and rider flows. ProtectedRoute and LoginGuard enforce access control while maintaining smooth user interactions. URL parameters and programmatic navigation enable flexible workflows such as table scanning and tab synchronization. Performance optimizations including React.lazy() with Suspense fallbacks, debouncing, memoization, and strategic code splitting significantly enhance scalability and responsiveness, reducing initial bundle size by 33% while maintaining excellent user experience.

[No sources needed since this section summarizes without analyzing specific files]