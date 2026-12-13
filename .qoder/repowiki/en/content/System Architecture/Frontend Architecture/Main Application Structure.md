# Main Application Structure

<cite>
**Referenced Files in This Document**
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [contexts.js](file://biryanibox-frontend/src/context/contexts.js)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [package.json](file://biryanibox-frontend/package.json)
- [index.html](file://biryanibox-frontend/index.html)
- [AOTMS main.jsx](file://AOTMS/src/main.jsx)
- [AOTMS App.jsx](file://AOTMS/src/App.jsx)
- [AOTMS vite.config.js](file://AOTMS/vite.config.js)
- [AOTMS package.json](file://AOTMS/package.json)
- [AOTMS index.html](file://AOTMS/index.html)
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
This document explains the main React application structure for the Biryanibox frontend and the standalone AOTMS marketing site. It covers the entry points, component hierarchy, routing configuration, role-based access control, dual-application architecture, build configuration with Vite, and development workflow. The goal is to make the bootstrap process, navigation patterns, and module organization clear for both new contributors and maintainers.

## Project Structure
The repository contains two independent React applications:
- biryanibox-frontend: Customer ordering, staff dashboard, and delivery operations.
- AOTMS: Standalone marketing site with a scroll-driven experience and cart drawer.

```mermaid
graph TB
subgraph "Biryanibox Frontend"
FE_main["biryanibox-frontend/src/main.jsx"]
FE_App["biryanibox-frontend/src/App.jsx"]
FE_Proto["biryanibox-frontend/src/components/ProtectedRoute.jsx"]
FE_AuthCtx["biryanibox-frontend/src/context/AuthContext.jsx"]
FE_API["biryanibox-frontend/src/services/api.js"]
FE_Vite["biryanibox-frontend/vite.config.js"]
FE_Pkg["biryanibox-frontend/package.json"]
FE_HTML["biryanibox-frontend/index.html"]
end
subgraph "AOTMS Marketing Site"
AO_main["AOTMS/src/main.jsx"]
AO_App["AOTMS/src/App.jsx"]
AO_Vite["AOTMS/vite.config.js"]
AO_Pkg["AOTMS/package.json"]
AO_HTML["AOTMS/index.html"]
end
FE_HTML --> FE_main --> FE_App --> FE_Proto
FE_App --> FE_AuthCtx
FE_AuthCtx --> FE_API
FE_Vite --> FE_App
FE_Pkg --> FE_Vite
AO_HTML --> AO_main --> AO_App
AO_Vite --> AO_App
AO_Pkg --> AO_Vite
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [index.html:1-28](file://biryanibox-frontend/index.html#L1-L28)
- [AOTMS main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [AOTMS vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [AOTMS package.json:1-25](file://AOTMS/package.json#L1-L25)
- [AOTMS index.html:1-24](file://AOTMS/index.html#L1-L24)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AOTMS main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

## Core Components
- Entry point (biryanibox-frontend):
  - Creates the React root and wraps the app with providers for authentication, orders, cart, and demo data.
  - Renders the top-level App component inside StrictMode.
- Top-level routing (biryanibox-frontend):
  - Uses BrowserRouter (aliased as Router) with modern v7 flags.
  - Declares public routes, protected routes, and redirects.
  - Implements LoginGuard to redirect already-authenticated users based on roles.
- Role-based protection:
  - ProtectedRoute waits for authReady, then enforces allowedRoles and redirects appropriately.
- Contexts:
  - AuthContext initializes user state from localStorage, validates token via API, exposes login/register/logout/updateUser, and dispatches global events for unauthorized states.
  - useContextHooks provides convenient hooks for contexts.
- API layer:
  - Centralized fetch wrapper with headers, 401 handling, and normalized responses.
  - Organized API modules for auth, menu, orders, cart, checkout, reservations, tables, shifts, announcements, feedback, contact, notifications, catering, gift cards, addresses, loyalty, leaves, budget, waste, deliveries, and dashboard.

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Architecture Overview
The frontend uses a provider-wrapped tree with React Router at the top. Authentication is validated on startup; protected routes guard staff-only areas. The AOTMS site is a separate React app without routing or auth, focused on storytelling and a cart drawer.

```mermaid
graph TB
HTML["index.html<br/>mount #root"] --> MAIN["main.jsx<br/>createRoot + Providers"]
MAIN --> APP["App.jsx<br/>BrowserRouter + Routes"]
APP --> PUBLIC["Public Routes<br/>Home, Cart, Checkout, Auth, History,<br/>Gift Cards, Catering, Reservations,<br/>Contact, Profile"]
APP --> GUARD["LoginGuard<br/>redirect by role"]
APP --> PROTECTED["ProtectedRoute<br/>allowedRoles check"]
PROTECTED --> DASH["Dashboard"]
PROTECTED --> RIDER["DeliveryDashboard"]
AUTHCTX["AuthProvider<br/>AuthContext.jsx"] --> API["api.js<br/>authAPI.me()"]
```

**Diagram sources**
- [index.html:1-28](file://biryanibox-frontend/index.html#L1-L28)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Detailed Component Analysis

### Application Bootstrap (biryanibox-frontend)
- main.jsx:
  - Imports core styles and App.
  - Wraps App with AuthProvider, OrderProvider, CartProvider, DemoDataProvider.
  - Renders into #root using createRoot.
- index.html:
  - Provides the #root container and loads the module entrypoint.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant HTML as "index.html"
participant Main as "main.jsx"
participant Providers as "Providers"
participant App as "App.jsx"
participant Router as "React Router"
Browser->>HTML : Load page
HTML->>Main : Import /src/main.jsx
Main->>Providers : Create Root + wrap App
Providers-->>App : Render App
App->>Router : Initialize BrowserRouter
Router-->>Browser : Resolve initial route
```

**Diagram sources**
- [index.html:1-28](file://biryanibox-frontend/index.html#L1-L28)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [index.html:1-28](file://biryanibox-frontend/index.html#L1-L28)

### Routing and Navigation Patterns (biryanibox-frontend)
- BrowserRouter setup:
  - Enables v7_startTransition and v7_relativeSplatPath for improved behavior.
- Route definitions:
  - Public customer routes: Home, Cart, Checkout, Auth, OrderHistory, GiftCards, Catering, Reservations, Contact, Profile.
  - Staff login guarded by LoginGuard to avoid showing login when already authenticated.
  - Rider portal (/rider) protected for delivery/rider roles.
  - Staff dashboard (/dashboard and /dashboard/*) protected for owner/manager/waiter/chef roles.
  - Catch-all route redirects to /.
- LoginGuard:
  - If authReady is false, renders children to avoid blank flash.
  - If user exists, redirects based on role: rider/delivery → /rider; owner/manager/waiter/chef → /dashboard; customer → /profile.

```mermaid
flowchart TD
Start(["App mounts"]) --> GuardCheck{"Already logged in?"}
GuardCheck --> |No| ShowLogin["Render LoginGuard children"]
GuardCheck --> |Yes| RoleCheck{"Role"}
RoleCheck --> |delivery|rider["Navigate to /rider"]
RoleCheck --> |owner/manager/waiter/chef| dash["Navigate to /dashboard"]
RoleCheck --> |customer| profile["Navigate to /profile"]
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

### Role-Based Access Control (ProtectedRoute)
- Behavior:
  - Waits for authReady before making decisions.
  - Redirects unauthenticated users to /auth.
  - Redirects riders to /rider if they attempt to access staff dashboard.
  - Redirects unauthorized roles to / or /auth depending on current role.
- UI:
  - Shows a loading spinner while verifying session.

```mermaid
flowchart TD
Enter(["Enter ProtectedRoute"]) --> Ready{"authReady?"}
Ready --> |No| Loading["Show loading indicator"]
Ready --> |Yes| HasUser{"Has user?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| IsRider{"Is rider/delivery?"}
IsRider --> |Yes & not allowed| ToRider["Navigate to /rider"]
IsRider --> |No| Allowed{"Role in allowedRoles?"}
Allowed --> |No| ToDefault["Navigate to / or /auth"]
Allowed --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Authentication Flow (AuthContext)
- Initialization:
  - Reads persisted user from localStorage.
  - If token exists, calls authAPI.me() to validate and normalize user.
  - Sets authReady after verification or early exit.
- Global 401 handling:
  - Listens for bb:unauthorized event to clear user state immediately.
- Login/Register/Logout:
  - login returns success with user and token; commitLogin persists token and user and dispatches login event.
  - register persists token/user and refreshes full user via me().
  - logout clears local storage and user state.
- User updates:
  - updateUser merges fields and persists changes.

```mermaid
sequenceDiagram
participant UI as "UI Components"
participant Ctx as "AuthContext"
participant API as "api.js"
participant LS as "localStorage"
UI->>Ctx : login(email, password)
Ctx->>API : authAPI.login(body)
API-->>Ctx : {user, token}
Ctx->>LS : persist token + user
Ctx-->>UI : {success, user, token}
Note over Ctx,API : On mount, Ctx calls authAPI.me() to verify session
Ctx->>API : authAPI.me()
API-->>Ctx : normalized user
Ctx->>LS : update bb_user
Ctx-->>UI : authReady = true
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [contexts.js:1-7](file://biryanibox-frontend/src/context/contexts.js#L1-L7)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### AOTMS Marketing Site (Standalone App)
- Entry point:
  - Simple React DOM root creation with StrictMode and App.
- App composition:
  - Manages a local cart state persisted to localStorage.
  - Renders Navbar, ScrollytellingStage, IngredientsSection, CraftSection, MenuSection, QrAccessSection, ContactSection, Footer.
  - Controls a CheckoutDrawer for bag and checkout modes.
- Build:
  - Vite config sets base path and dev server port.

```mermaid
graph LR
AO_HTML["AOTMS/index.html"] --> AO_MAIN["AOTMS/src/main.jsx"]
AO_MAIN --> AO_APP["AOTMS/src/App.jsx"]
AO_APP --> NAV["Navbar"]
AO_APP --> STAGE["ScrollytellingStage"]
AO_APP --> SECTIONS["Ingredients/Craft/Menu/Qr/Contact"]
AO_APP --> FOOTER["Footer"]
AO_APP --> DRAWER["CheckoutDrawer"]
```

**Diagram sources**
- [AOTMS index.html:1-24](file://AOTMS/index.html#L1-L24)
- [AOTMS main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

**Section sources**
- [AOTMS main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [AOTMS App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [AOTMS vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [AOTMS package.json:1-25](file://AOTMS/package.json#L1-L25)

## Dependency Analysis
- Frontend dependencies:
  - Runtime: react, react-dom, react-router-dom, framer-motion, lucide-react, qrcode.
  - Dev: @vitejs/plugin-react, autoprefixer, postcss, tailwindcss, vite.
- AOTMS dependencies:
  - Runtime: react, react-dom, lucide-react, qrcode.
  - Dev: @vitejs/plugin-react, sharp, vite.

```mermaid
graph TB
PkgFE["frontend/package.json"] --> DepsFE["react, react-dom, react-router-dom,<br/>framer-motion, lucide-react, qrcode"]
PkgAO["aotms/package.json"] --> DepsAO["react, react-dom, lucide-react, qrcode"]
ViteFE["frontend/vite.config.js"] --> Chunks["manualChunks: vendor-react,<br/>vendor-ui, vendor, dashboard, pos, home, auth"]
```

**Diagram sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

**Section sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [AOTMS package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

## Performance Considerations
- Code splitting:
  - Manual chunks group React core, UI libraries, and heavy pages (Dashboard, POS, Home, Auth).
  - Chunk size warning limit set to reduce bundle surprises.
- Vendor chunking:
  - Keeps React ecosystem together to avoid runtime errors.
- Development:
  - Use Vite dev server for fast HMR; preview builds locally with vite preview.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Blank screen during auth:
  - Ensure authReady is true before rendering protected content; ProtectedRoute shows a spinner until ready.
- Unexpected redirects:
  - Verify LoginGuard logic and allowedRoles in ProtectedRoute match expected user roles.
- 401 loops:
  - api.js clears tokens on 401 and dispatches bb:unauthorized; ensure AuthContext listens and resets state.
- LocalStorage issues:
  - api.js uses safeLS helpers; confirm browser storage permissions and clear stale entries on logout.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Conclusion
The Biryanibox frontend bootstraps with a provider tree and React Router, enforcing role-based access through ProtectedRoute and LoginGuard. The API layer centralizes requests and error handling, while Vite config optimizes bundles via manual chunks. The AOTMS marketing site is a lightweight, standalone React app with its own entry point and build settings. Together, these structures support customer ordering, staff operations, and marketing needs with clear separation and robust navigation.