# Staff Pages

<cite>
**Referenced Files in This Document**
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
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
This document explains the staff-facing pages with a focus on the Dashboard component. It covers the dashboard layout, real-time order management interface, kitchen coordination features, and staff performance metrics. It also documents role-based access control, data visualization components, interactive elements for order processing, authentication requirements, data refresh mechanisms, backend integration for real-time updates, and guidelines for extending the dashboard with additional tools and monitoring capabilities.

## Project Structure
The staff dashboard is implemented as a single large React page that composes multiple modules:
- Sidebar navigation filtered by role
- Header with notifications, manual refresh, and user info
- Command Hub overview with revenue charts, pipeline stats, top dishes, and calendar view
- Orders table with role-aware status transitions
- Chef Kitchen module for cooking queue and ingredient stock
- Waiter My Orders and Bonus modules
- Shift check-in/out badge used across modules

```mermaid
graph TB
subgraph "Frontend"
A["Dashboard.jsx<br/>Layout + Modules"]
B["ProtectedRoute.jsx<br/>Role guard"]
C["AuthContext.jsx<br/>Session + /me"]
D["api.js<br/>HTTP client + helpers"]
end
subgraph "Backend"
E["middleware/auth.js<br/>JWT protect + authorize"]
F["routes/dashboard.js<br/>Command Hub endpoints"]
G["services/reports/dashboardReports.js<br/>SQL reports"]
end
A --> D
B --> C
C --> D
D --> F
F --> G
F --> E
```

**Diagram sources**
- [Dashboard.jsx:1-25](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L25)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

**Section sources**
- [Dashboard.jsx:1-25](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L25)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Core Components
- Role-aware sidebar: filters menu items by role and waiter zone; includes sign-out and unread announcement count.
- Header: notification bell with auto-refresh, manual refresh button, and user profile display.
- Order table: shows orders with role-based actions, zone filtering for waiters, detail modal, and live cook timer.
- Chef Kitchen: per-chef cooking queue, claim protection, ETA nudging, and ingredient stock reduction.
- Waiter modules: My Orders list and Bonus calculation with tiered rates and progress to next tier.
- Shift badge: check-in/out with background refresh.
- Command Hub: revenue totals, chart, pipeline counts, cancelled orders, top dishes, and calendar day view.

Key responsibilities:
- Data fetching and normalization through api.js
- Real-time UI via polling hooks and optimistic updates
- Role-based visibility and action gating
- Backend aggregation for reporting and performance metrics

**Section sources**
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)
- [Dashboard.jsx:154-267](file://biryanibox-frontend/src/pages/Dashboard.jsx#L154-L267)
- [Dashboard.jsx:330-368](file://biryanibox-frontend/src/pages/Dashboard.jsx#L330-L368)
- [Dashboard.jsx:370-414](file://biryanibox-frontend/src/pages/Dashboard.jsx#L370-L414)
- [Dashboard.jsx:687-1033](file://biryanibox-frontend/src/pages/Dashboard.jsx#L687-L1033)
- [Dashboard.jsx:1035-1282](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1035-L1282)
- [Dashboard.jsx:1402-1599](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1402-L1599)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)

## Architecture Overview
The dashboard uses a layered architecture:
- Frontend state and UI are managed in Dashboard.jsx with context hooks for auth and orders.
- HTTP requests go through api.js, which attaches JWT tokens and handles 401 errors.
- Backend routes enforce authentication and authorization, then delegate report queries to services/reports.
- Reports use raw SQL via Prisma for aggregations not expressible in the query API.

```mermaid
sequenceDiagram
participant User as "Staff User"
participant FE as "Dashboard.jsx"
participant API as "api.js"
participant Route as "routes/dashboard.js"
participant Auth as "middleware/auth.js"
participant Report as "services/reports/dashboardReports.js"
participant DB as "PostgreSQL"
User->>FE : Open Dashboard
FE->>API : GET /dashboard/command-hub?period=...
API->>Route : Forward request with Authorization header
Route->>Auth : protect() + authorize('owner','manager')
Auth-->>Route : req.user or 401/403
Route->>Report : revenueTotals(), revenueChart(), pipelineByStatus(), etc.
Report->>DB : Raw SQL aggregations
DB-->>Report : Rows
Report-->>Route : Aggregated data
Route-->>API : JSON payload
API-->>FE : Response normalized by frontend helpers
FE->>FE : Render charts, pipeline, calendar, top dishes
```

**Diagram sources**
- [api.js:25-69](file://biryanibox-frontend/src/services/api.js#L25-L69)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [dashboardReports.js:27-107](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L107)

## Detailed Component Analysis

### Dashboard Layout and Navigation
- Sidebar renders menu items filtered by role and hides Riders Hub for dine-in waiters.
- Active tab persists in URL search params and localStorage per role.
- Header includes NotificationBell, manual refresh, and user info.
- ShiftCheckinBadge appears above content and polls active shift status.

```mermaid
flowchart TD
Start(["Mount Dashboard"]) --> LoadTab["Resolve default tab from URL/localStorage"]
LoadTab --> RenderSidebar["Render Sidebar filtered by role"]
RenderSidebar --> RenderHeader["Render Header with Bell + Refresh"]
RenderHeader --> RenderContent["Render active module based on tab"]
RenderContent --> PollShift["Poll shifts/my-active every 60s"]
PollShift --> End(["Idle until user navigates or refreshes"])
```

**Diagram sources**
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)
- [Dashboard.jsx:236-267](file://biryanibox-frontend/src/pages/Dashboard.jsx#L236-L267)
- [Dashboard.jsx:277-327](file://biryanibox-frontend/src/pages/Dashboard.jsx#L277-L327)

**Section sources**
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)
- [Dashboard.jsx:236-267](file://biryanibox-frontend/src/pages/Dashboard.jsx#L236-L267)
- [Dashboard.jsx:277-327](file://biryanibox-frontend/src/pages/Dashboard.jsx#L277-L327)

### Real-Time Order Management Interface
- OrderTable displays orders with columns for order number, table, items, total, status, served-by, spice level, customer requirements, time, and cook duration.
- Status transitions depend on order type (dine-in, delivery, pickup/takeaway) and user role.
- Zone filtering ensures waiters only see and act on their assigned tables or delivery/pickup orders.
- Detail modal shows items, money breakdown, contact info, timings, and notes.
- Live cook timer updates elapsed time while cooking; estimated prep time can be nudged by chefs.

```mermaid
flowchart TD
A["Order row rendered"] --> B{"User role?"}
B --> |Chef| C["Show Start Cooking / Mark Done"]
B --> |Waiter| D{"Zone match?"}
D --> |Yes| E["Show Serve / Paid (dine-in)<br/>At Counter / Completed (pickup)"]
D --> |No| F["Hide actions, show Other Zone"]
B --> |Manager/Owner| G["Show Dispatch/Served/Paid/Canceled"]
C --> H["Call updateOrderStatus(id, next)"]
E --> H
G --> H
H --> I["Optimistic UI update via OrderContext"]
I --> J["Background refresh keeps data in sync"]
```

**Diagram sources**
- [Dashboard.jsx:687-1033](file://biryanibox-frontend/src/pages/Dashboard.jsx#L687-L1033)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)

**Section sources**
- [Dashboard.jsx:370-414](file://biryanibox-frontend/src/pages/Dashboard.jsx#L370-L414)
- [Dashboard.jsx:687-1033](file://biryanibox-frontend/src/pages/Dashboard.jsx#L687-L1033)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)

### Kitchen Coordination Features
- ChefKitchenModule shows pending and chef-owned cooking orders.
- Claiming an order sets chef_id; other chefs cannot claim it.
- While cooking, chefs can adjust estimated prep time in 10-minute steps.
- Ingredient stock panel allows reducing stock after use with validation and feedback.

```mermaid
classDiagram
class ChefKitchenModule {
+orders
+updateOrderStatus(id,status)
+ingredients
+onEstimate(id,delta)
-statusFilter
-localIngredients
-detailOrder
}
class OrderDetailModal {
+order
+onClose()
}
class ChefPrepTime {
+order
+onEstimate(id,delta)
}
ChefKitchenModule --> OrderDetailModal : "opens"
ChefKitchenModule --> ChefPrepTime : "renders while cooking"
```

**Diagram sources**
- [Dashboard.jsx:1035-1282](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1035-L1282)

**Section sources**
- [Dashboard.jsx:1035-1282](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1035-L1282)

### Staff Performance Metrics
- Command Hub aggregates revenue, paid count, average order value, revenue chart, pipeline counts, cancelled orders, top dishes, and calendar day totals.
- Financials endpoint returns revenue, cost of goods, gross profit, and margin.
- Staff performance endpoint returns waiter orders/revenue and driver deliveries/rating.

```mermaid
sequenceDiagram
participant FE as "Overview (Dashboard.jsx)"
participant API as "api.js"
participant Route as "routes/dashboard.js"
participant Report as "dashboardReports.js"
FE->>API : GET /dashboard/command-hub?period=week
API->>Route : Forward with JWT
Route->>Report : revenueTotals(), revenueChart(), pipelineByStatus(), cancelledOrders(), topDishes()
Report-->>Route : Aggregations
Route-->>FE : JSON with charts and lists
FE->>API : GET /dashboard/financials
API->>Route : Forward
Route->>Report : financials()
Report-->>Route : Revenue, COGS, profit
Route-->>FE : Financial summary
FE->>API : GET /dashboard/staff-performance
API->>Route : Forward
Route->>Report : staffPerformance()
Report-->>Route : Waiters + Drivers
Route-->>FE : Performance tables
```

**Diagram sources**
- [dashboard.js:55-249](file://biryanibox-backend/routes/dashboard.js#L55-L249)
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)

**Section sources**
- [dashboard.js:55-249](file://biryanibox-backend/routes/dashboard.js#L55-L249)
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)

### Authentication and Role-Based Access Control
- ProtectedRoute waits for authReady, redirects unauthenticated users to /auth, and enforces allowedRoles.
- AuthContext loads session via /auth/me, normalizes user fields, and listens for global 401 events to clear state.
- Backend middleware.protect verifies JWT and resolves user; authorize checks role against allowed roles.
- requireCheckIn enforces shift check-in for staff roles except owner and customer.

```mermaid
flowchart TD
A["User opens protected route"] --> B{"authReady?"}
B --> |No| C["Show loading spinner"]
B --> |Yes| D{"user present?"}
D --> |No| E["Navigate to /auth"]
D --> |Yes| F{"allowedRoles includes user.role?"}
F --> |No| G["Navigate to / or /auth"]
F --> |Yes| H["Render children"]
H --> I["Backend protect() + authorize() on each API call"]
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)

### Data Visualization Components
- Revenue chart buckets by hour/day/month/year using date_trunc and EXTRACT.
- Pipeline counts grouped by status for the selected period.
- Top dishes aggregated from order_items joined with orders.
- Financials compute revenue, cost of goods, and profit margin.
- Staff performance lists waiter orders/revenue and driver deliveries/rating.

```mermaid
flowchart TD
A["Period selector"] --> B["Compute start/end dates"]
B --> C["Revenue chart via date_trunc(unit)"]
B --> D["Pipeline counts GROUP BY status"]
B --> E["Top dishes JOIN order_items + orders"]
B --> F["Financials SUM(total) + COGS join"]
B --> G["Staff performance JOIN users + deliveries"]
```

**Diagram sources**
- [dashboardReports.js:47-107](file://biryanibox-backend/services/reports/dashboardReports.js#L47-L107)
- [dashboardReports.js:157-207](file://biryanibox-backend/services/reports/dashboardReports.js#L157-L207)
- [dashboardReports.js:231-299](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L299)

**Section sources**
- [dashboardReports.js:47-107](file://biryanibox-backend/services/reports/dashboardReports.js#L47-L107)
- [dashboardReports.js:157-207](file://biryanibox-backend/services/reports/dashboardReports.js#L157-L207)
- [dashboardReports.js:231-299](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L299)

### Interactive Elements for Order Processing
- Accept/Reject for pending_confirmation orders by owner/manager/dine-in waiter.
- Next-status buttons vary by order type and role; dispatch requires rider assignment for delivery.
- Cook duration cell shows live elapsed time and final cook minutes.
- Chef prep-time nudge updates estimated_cooking_minutes optimistically and confirms via API.

```mermaid
flowchart TD
A["Click action button"] --> B{"Next status valid?"}
B --> |No| C["Disable or hide button"]
B --> |Yes| D{"Delivery + dispatched?"}
D --> |Yes| E{"Rider assigned?"}
E --> |No| F["Show 'Awaiting rider'"]
E --> |Yes| G["Call updateOrderStatus(id,next)"]
D --> |No| G
G --> H["Optimistic update in context"]
H --> I["Background refresh reconciles state"]
```

**Diagram sources**
- [Dashboard.jsx:721-800](file://biryanibox-frontend/src/pages/Dashboard.jsx#L721-L800)
- [Dashboard.jsx:947-1017](file://biryanibox-frontend/src/pages/Dashboard.jsx#L947-L1017)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)

**Section sources**
- [Dashboard.jsx:721-800](file://biryanibox-frontend/src/pages/Dashboard.jsx#L721-L800)
- [Dashboard.jsx:947-1017](file://biryanibox-frontend/src/pages/Dashboard.jsx#L947-L1017)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)

### Authentication Requirements
- Frontend: login stores token and user; ProtectedRoute guards routes; AuthContext validates session on load and clears on 401.
- Backend: protect extracts Bearer token, verifies JWT, resolves user, and attach to req.user; authorize restricts by role; requireCheckIn enforces shift check-in for staff.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)

### Data Refresh Mechanisms
- useAutoRefresh hook performs silent background polling for notifications, announcements, and shift status.
- Manual refresh button triggers re-fetch of current module data.
- Order updates use optimistic UI updates followed by server reconciliation.
- Delivery records are polled periodically to gate dispatch availability.

**Section sources**
- [Dashboard.jsx:26-35](file://biryanibox-frontend/src/pages/Dashboard.jsx#L26-L35)
- [Dashboard.jsx:156-234](file://biryanibox-frontend/src/pages/Dashboard.jsx#L156-L234)
- [Dashboard.jsx:277-327](file://biryanibox-frontend/src/pages/Dashboard.jsx#L277-L327)
- [Dashboard.jsx:9052-9070](file://biryanibox-frontend/src/pages/Dashboard.jsx#L9052-L9070)

### Integration with Backend Services for Real-Time Updates
- All dashboard data comes from REST endpoints under /api/dashboard/* and /api/orders/*, secured by JWT.
- Reports use raw SQL for complex aggregations; responses are shaped to match frontend expectations.
- Frontend normalizes order and ingredient payloads for consistent consumption across modules.

**Section sources**
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)
- [api.js:355-428](file://biryanibox-frontend/src/services/api.js#L355-L428)
- [dashboard.js:55-249](file://biryanibox-backend/routes/dashboard.js#L55-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

## Dependency Analysis
- Dashboard.jsx depends on:
  - useContextHooks for auth and orders
  - api.js for all HTTP calls
  - lucide-react icons and framer-motion animations
- Backend routes depend on:
  - middleware/auth for security
  - services/reports for SQL-driven analytics
- Frontend API layer centralizes error handling, token injection, and 401 cleanup.

```mermaid
graph LR
Dashboard["Dashboard.jsx"] --> Hooks["useContextHooks"]
Dashboard --> API["api.js"]
API --> Routes["routes/dashboard.js"]
Routes --> Auth["middleware/auth.js"]
Routes --> Reports["services/reports/dashboardReports.js"]
```

**Diagram sources**
- [Dashboard.jsx:1-25](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L25)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

**Section sources**
- [Dashboard.jsx:1-25](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L25)
- [api.js:1-86](file://biryanibox-frontend/src/services/api.js#L1-L86)
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)

## Performance Considerations
- Use useMemo for derived lists and stats to avoid unnecessary recalculations.
- Prefer optimistic updates for status changes to keep UI responsive.
- Keep polling intervals reasonable (e.g., 15–60 seconds) to balance freshness and network load.
- Backend uses efficient raw SQL aggregations instead of N+1 loops.
- Limit initial render size (e.g., slice top dishes, limit ingredients shown).

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- 401 Unauthorized:
  - Frontend clears token and user state; ensure /auth/login path is handled without clearing during login attempts.
  - Backend reject invalid/expired tokens; verify JWT_SECRET and token presence in Authorization header.
- Check-in required:
  - Staff roles must check in; owner and customer are exempt. If blocked, prompt user to check in via ShiftCheckinBadge.
- Dispatch gated:
  - Delivery orders require an assigned rider before dispatch; ensure delivery record status is assigned.
- Data mismatch:
  - Normalize order and ingredient payloads consistently; verify backend response shape matches frontend expectations.

**Section sources**
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)
- [auth.js:58-97](file://biryanibox-backend/middleware/auth.js#L58-L97)
- [Dashboard.jsx:947-1017](file://biryanibox-frontend/src/pages/Dashboard.jsx#L947-L1017)

## Conclusion
The staff dashboard integrates role-aware navigation, real-time order management, kitchen coordination, and comprehensive reporting. Authentication and authorization are enforced both on the frontend and backend. Data refresh is achieved through polling and optimistic updates, while backend reports leverage efficient SQL aggregations. Extending the dashboard involves adding new tabs, updating sidebar role filters, and wiring new endpoints through api.js and backend routes.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Guidelines for Extending the Dashboard
- Add a new tab:
  - Define a sidebar item with id, label, icon, and roles.
  - Implement a module component and render it when activeTab matches.
  - Persist tab selection in URL search params and localStorage per role.
- Add a new metric:
  - Create a backend endpoint in routes/dashboard.js.
  - Implement aggregation in services/reports/dashboardReports.js using raw SQL.
  - Expose via api.js and consume in the new module.
- Add interactive controls:
  - Use optimistic updates in context, then confirm via API.
  - Provide clear error feedback and disable controls during network activity.
- Security:
  - Protect new endpoints with protect and authorize.
  - Enforce check-in where appropriate using requireCheckIn.

**Section sources**
- [Dashboard.jsx:65-152](file://biryanibox-frontend/src/pages/Dashboard.jsx#L65-L152)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)
- [dashboard.js:55-249](file://biryanibox-backend/routes/dashboard.js#L55-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)