# Analytics Dashboard

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [package.json](file://biryanibox-backend/package.json)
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
This document explains the analytics dashboard for the Biryani Box restaurant management system. It covers how the frontend requests data, how the Express backend routes and authorizes access, how raw SQL reports are computed against Postgres via Prisma, and how results are returned to the Command Hub UI. The focus is on clarity: each layer’s responsibility, its inputs and outputs, and where performance or security considerations matter.

## Project Structure
The analytics dashboard spans two repositories:

- Backend (`biryanibox-backend`)
  - Entry server registers `/api/dashboard` routes.
  - Route handlers authorize owner/manager access and delegate report computation.
  - Report functions execute parameterized raw SQL through Prisma.
- Frontend (`biryanibox-frontend`)
  - `Dashboard.jsx` renders the Command Hub and related modules.
  - `api.js` normalizes the API base URL and exposes a `dashboardAPI` client.

```mermaid
graph TB
FE["Frontend<br/>Dashboard.jsx"] --> API["Frontend API Client<br/>api.js"]
API --> BE["Express Server<br/>server.js"]
BE --> ROUTE["Dashboard Routes<br/>routes/dashboard.js"]
ROUTE --> REPORTS["Report Queries<br/>services/reports/dashboardReports.js"]
REPORTS --> DB["Postgres via Prisma"]
```

**Diagram sources**
- [server.js:58-87](file://biryanibox-backend/server.js#L58-L87)
- [dashboard.js:1-10](file://biryanibox-backend/routes/dashboard.js#L1-L10)
- [dashboardReports.js:1-25](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L25)
- [api.js:377-388](file://biryanibox-frontend/src/services/api.js#L377-L388)

**Section sources**
- [server.js:58-87](file://biryanibox-backend/server.js#L58-L87)
- [package.json:1-15](file://biryanibox-backend/package.json#L1-L15)

## Core Components
- Express server
  - Mounts `/api/dashboard` and other route groups.
  - Configures CORS, JSON parsing, webhook raw bodies, health check, and background jobs.
- Dashboard routes
  - Protect endpoints with authentication and restrict to owner/manager roles.
  - Compute date ranges from `period`, `from`, and `to`.
  - Delegate aggregation queries to the report service.
- Report service
  - Encapsulates all raw SQL used by the dashboard.
  - Uses bound parameters and explicit casts to avoid injection and serialization issues.
- Frontend API client
  - Normalizes `VITE_API_URL` into a stable base path.
  - Exposes `dashboardAPI.commandHub`, `overview`, `financials`, `revenue`, `topItems`, `staffPerformance`, and `inventoryAlerts`.
- Dashboard UI
  - Renders overview tiles, charts, pipeline counts, top dishes, staff performance, and inventory alerts.
  - Includes auto-refresh hooks and role-based navigation.

**Section sources**
- [server.js:58-87](file://biryanibox-backend/server.js#L58-L87)
- [dashboard.js:15-53](file://biryanibox-backend/routes/dashboard.js#L15-L53)
- [dashboardReports.js:27-381](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L381)
- [api.js:377-388](file://biryanibox-frontend/src/services/api.js#L377-L388)
- [Dashboard.jsx:33-42](file://biryanibox-frontend/src/pages/Dashboard.jsx#L33-L42)

## Architecture Overview
The dashboard follows a layered request flow:

```mermaid
sequenceDiagram
participant UI as "Dashboard UI"
participant Client as "api.js"
participant Server as "server.js"
participant Route as "routes/dashboard.js"
participant Reports as "services/reports/dashboardReports.js"
participant DB as "Postgres (Prisma)"
UI->>Client : Call dashboardAPI.commandHub(params)
Client->>Server : GET /api/dashboard/command-hub?period=...
Server->>Route : Express dispatch
Route->>Route : protect + authorize(owner|manager)
Route->>Reports : revenueTotals, revenueChart, pipelineByStatus, cancelledOrders, topDishes
Reports->>DB : Parameterized $queryRaw SQL
DB-->>Reports : Aggregated rows
Reports-->>Route : Normalized objects
Route-->>Client : { success, data }
Client-->>UI : Parsed response
```

**Diagram sources**
- [api.js:377-388](file://biryanibox-frontend/src/services/api.js#L377-L388)
- [server.js:58-87](file://biryanibox-backend/server.js#L58-L87)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboardReports.js:27-153](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L153)

## Detailed Component Analysis

### Express Server and Route Registration
- Registers `/api/dashboard` and mounts the dashboard router.
- Ensures webhook endpoints receive raw JSON bodies before global JSON parsing.
- Provides a health endpoint that verifies database connectivity.

Key responsibilities:
- CORS configuration for multiple origins.
- Global middleware ordering so webhooks remain verifiable.
- Background job initialization for catering reminders and reservation auto-reservation.

**Section sources**
- [server.js:14-55](file://biryanibox-backend/server.js#L14-L55)
- [server.js:58-87](file://biryanibox-backend/server.js#L58-L87)
- [server.js:99-123](file://biryanibox-backend/server.js#L99-L123)

### Dashboard Route Layer
Responsibilities:
- Parse query parameters (`period`, `from`, `to`, `calendar_date`).
- Compute start/end date ranges.
- Map period to chart bucket unit (`hour`, `day`, `month`).
- Authorize owner/manager only.
- Aggregate multiple report calls concurrently using `Promise.all`.
- Return normalized payloads including revenue, chart buckets, pipeline counts, cancellations, calendar orders, and top dishes.

Important behaviors:
- `total_orders` reflects paid orders; `total_all_orders` sums every status row.
- Calendar orders are optional and include customer names via LEFT JOIN.
- Top dishes are sliced into 5, 10, and full lists for different UI contexts.

**Section sources**
- [dashboard.js:15-53](file://biryanibox-backend/routes/dashboard.js#L15-L53)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)

### Report Service: Raw SQL Aggregations
Responsibilities:
- Provide reusable functions for revenue totals, time-bucketed charts, order pipelines, cancellations, top dishes, financials, staff performance, and inventory alerts.
- Use parameterized SQL to prevent injection.
- Cast numeric types to safe JavaScript numbers.
- Fill empty time buckets so charts render continuous lines.

Highlights:
- Revenue chart uses `date_trunc` with whitelisted units and returns `_id` keys matching the frontend’s expectations.
- Bucket gap-filling caps growth to avoid allocating hundreds of points for all-time ranges.
- Financials compute cost of goods via joins across orders, order items, menu recipes, and ingredients.
- Inventory alerts compare `stock <= min_stock` directly in SQL.

```mermaid
flowchart TD
Start(["Report Function Entry"]) --> Params["Validate Parameters"]
Params --> Query["Execute Parameterized SQL"]
Query --> Rows{"Rows Returned?"}
Rows --> |No| Empty["Return Zeroes or Empty Arrays"]
Rows --> |Yes| Normalize["Cast Numbers and Build Objects"]
Normalize --> FillGaps{"Time Series Gap Fill?"}
FillGaps --> |Yes| Pad["Insert Missing Buckets"]
FillGaps --> |No| Skip["Keep Sparse Rows"]
Pad --> Return(["Return Normalized Data"])
Skip --> Return
Empty --> Return
```

**Diagram sources**
- [dashboardReports.js:27-153](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L153)
- [dashboardReports.js:255-302](file://biryanibox-backend/services/reports/dashboardReports.js#L255-L302)
- [dashboardReports.js:347-364](file://biryanibox-backend/services/reports/dashboardReports.js#L347-L364)

**Section sources**
- [dashboardReports.js:27-153](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L153)
- [dashboardReports.js:155-253](file://biryanibox-backend/services/reports/dashboardReports.js#L155-L253)
- [dashboardReports.js:255-302](file://biryanibox-backend/services/reports/dashboardReports.js#L255-L302)
- [dashboardReports.js:304-364](file://biryanibox-backend/services/reports/dashboardReports.js#L304-L364)

### Frontend API Client
Responsibilities:
- Normalize `VITE_API_URL` to a canonical base path.
- Attach bearer tokens and handle 401 responses.
- Provide typed helpers for dashboard endpoints.

Dashboard endpoints exposed:
- `commandHub(params)`
- `overview()`
- `financials()`
- `revenue(period)`
- `topItems()`
- `staffPerformance()`
- `inventoryAlerts()`

Error handling:
- Network errors throw descriptive messages.
- 401 clears local auth state and throws a consistent error.
- Non-OK responses carry `code` and `data` for caller-specific reactions.

**Section sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
- [api.js:377-388](file://biryanibox-frontend/src/services/api.js#L377-L388)

### Dashboard UI
Responsibilities:
- Render the Command Hub with overview tiles, charts, pipeline counts, top dishes, staff performance, and inventory alerts.
- Auto-refresh data silently in the background.
- Show notifications, shift status, and kitchen flow indicators.
- Role-based sidebar navigation and permission checks.

Key patterns:
- `useAutoRefresh` hook performs periodic updates without showing loading spinners.
- Status labels and colors map order states consistently.
- Order detail modal displays items, money breakdown, contact info, timings, and special instructions.

**Section sources**
- [Dashboard.jsx:33-42](file://biryanibox-frontend/src/pages/Dashboard.jsx#L33-L42)
- [Dashboard.jsx:44-70](file://biryanibox-frontend/src/pages/Dashboard.jsx#L44-L70)
- [Dashboard.jsx:73-203](file://biryanibox-frontend/src/pages/Dashboard.jsx#L73-L203)
- [Dashboard.jsx:205-326](file://biryanibox-frontend/src/pages/Dashboard.jsx#L205-L326)
- [Dashboard.jsx:400-443](file://biryanibox-frontend/src/pages/Dashboard.jsx#L400-L443)
- [Dashboard.jsx:595-749](file://biryanibox-frontend/src/pages/Dashboard.jsx#L595-L749)

## Dependency Analysis
High-level dependencies:

```mermaid
graph LR
DashboardJSX["Dashboard.jsx"] --> APIJS["api.js"]
APIJS --> SERVERJS["server.js"]
SERVERJS --> DASHBOARDJS["routes/dashboard.js"]
DASHBOARDJS --> REPORTSJS["services/reports/dashboardReports.js"]
REPORTSJS --> PRISMA["@prisma/client"]
```

**Diagram sources**
- [Dashboard.jsx:1-29](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L29)
- [api.js:377-388](file://biryanibox-frontend/src/services/api.js#L377-L388)
- [server.js:58-87](file://biryanibox-backend/server.js#L58-L87)
- [dashboard.js:1-10](file://biryanibox-backend/routes/dashboard.js#L1-L10)
- [dashboardReports.js:19-25](file://biryanibox-backend/services/reports/dashboardReports.js#L19-L25)

Coupling and cohesion:
- The route layer is thin and focused on authorization, parameter normalization, and orchestration.
- The report service encapsulates complex SQL, keeping routes readable and reviewable.
- The frontend API client centralizes URL normalization and error handling.

External integrations:
- Postgres via Prisma for all data access.
- Razorpay and Meta webhooks use raw body parsing before JSON middleware.

**Section sources**
- [dashboard.js:1-10](file://biryanibox-backend/routes/dashboard.js#L1-L10)
- [dashboardReports.js:1-25](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L25)
- [server.js:45-55](file://biryanibox-backend/server.js#L45-L55)

## Performance Considerations
- Concurrent report calls: The command hub uses `Promise.all` to fetch revenue chart, pipeline, cancellations, and top dishes simultaneously.
- Time-series padding: Bucket gap filling prevents sparse series from rendering single-point charts while capping allocation for large ranges.
- Numeric safety: All counts are cast to integers to avoid BigInt serialization issues.
- Efficient joins: Cost-of-goods calculation replaces N+1 loops with a single join across four tables.
- Auto-refresh: Silent background refresh avoids blocking UI updates.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:

- 401 Unauthorized
  - Cause: Expired or missing token.
  - Resolution: The API client clears local auth state and throws a consistent error. Re-authenticate.

- 404 Not Found
  - Cause: Incorrect API base path or missing route.
  - Resolution: Ensure `VITE_API_URL` resolves to a valid `/api` prefix. The client normalizes trailing slashes and missing `/api`.

- Database Unreachable
  - Cause: Prisma connection failure.
  - Resolution: Check `/api/health`; it reports database status and latency.

- Webhook Verification Failures
  - Cause: Body not kept raw or HMAC mismatch.
  - Resolution: Confirm webhook routes run before global JSON parsing and secrets are configured.

- Empty Charts
  - Cause: No paid orders in range or sparse series.
  - Resolution: Verify date range and bucket unit mapping; gap filling ensures continuous lines when possible.

**Section sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
- [server.js:99-123](file://biryanibox-backend/server.js#L99-L123)
- [server.js:45-55](file://biryanibox-backend/server.js#L45-L55)
- [dashboardReports.js:47-89](file://biryanibox-backend/services/reports/dashboardReports.js#L47-L89)

## Conclusion
The analytics dashboard integrates a clean separation of concerns: the frontend client handles URL normalization and error propagation, the Express server manages routing and authorization, and the report service encapsulates complex SQL aggregations. Together they deliver reliable, performant insights for owners and managers while maintaining security and maintainability.

[No sources needed since this section summarizes without analyzing specific files]