# Business Operations API

<cite>
**Referenced Files in This Document**
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [Budget.js](file://biryanibox-backend/routes/Budget.js)
- [Waste.js](file://biryanibox-backend/routes/Waste.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [smoke.js](file://biryanibox-backend/scripts/smoke.js)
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
This document provides comprehensive API documentation for business analytics and reporting endpoints in the Biryani Box backend. It covers dashboard data aggregation, financial reporting, performance metrics, budget management, waste tracking, and inventory reporting. It also explains analytics data structures, report generation workflows, KPI calculations, trend analysis, and integration examples from the frontend.

The backend exposes REST endpoints under `/api`. Authentication is enforced by middleware, and authorization restricts sensitive routes to owner or manager roles unless otherwise specified. Aggregation logic uses parameterized raw SQL through Prisma to ensure safe execution while supporting complex grouping, joins, and column comparisons that are not expressible with the ORM query builder alone.

## Project Structure
The relevant implementation spans three layers:
- Routes define HTTP endpoints, parse query parameters, enforce authentication/authorization, and return JSON responses.
- A dedicated reporting service contains all aggregation queries used by dashboard endpoints.
- The Prisma schema defines Postgres tables and relationships consumed by those queries.
- The frontend calls these endpoints via a shared API client and renders dashboards, finance views, and reports.

```mermaid
graph TB
subgraph "Frontend"
FE_Dashboard["Dashboard.jsx"]
FE_API["services/api.js"]
end
subgraph "Backend Routes"
R_Dashboard["routes/dashboard.js"]
R_Budget["routes/Budget.js"]
R_Waste["routes/Waste.js"]
end
subgraph "Reporting Service"
S_Reports["services/reports/dashboardReports.js"]
end
subgraph "Data Layer"
DB["PostgreSQL (Prisma schema)"]
end
FE_Dashboard --> FE_API
FE_API --> R_Dashboard
FE_API --> R_Budget
FE_API --> R_Waste
R_Dashboard --> S_Reports
R_Budget --> DB
R_Waste --> DB
S_Reports --> DB
```

**Diagram sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)
- [Dashboard.jsx:6183-6203](file://biryanibox-frontend/src/pages/Dashboard.jsx#L6183-L6203)

**Section sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)
- [Dashboard.jsx:6183-6203](file://biryanibox-frontend/src/pages/Dashboard.jsx#L6183-L6203)

## Core Components
- Dashboard Command Hub: Aggregates revenue, order pipeline, top dishes, cancelled orders, calendar orders, and chart buckets.
- Financial Reporting: Computes revenue, cost of goods, gross profit, and profit margin.
- Revenue Trending: Returns time-bucketed revenue points for daily, weekly, or monthly periods.
- Top Items: Lists best-selling menu items since today.
- Staff Performance: Summarizes waiter orders/revenue and driver deliveries/ratings.
- Inventory Alerts: Identifies low-stock menu items and ingredients.
- Budget Management: CRUD and bulk import of budget entries with filtering and summary totals.
- Waste Tracking: Logs ingredient/menu item waste, validates inputs, computes total loss, and lists logs with filters.

These components share common patterns:
- Parameterized date ranges computed from `period`, `from`, and `to` query parameters.
- Protected routes using `protect` and `authorize('owner', 'manager')` except where explicitly allowed for chefs.
- Raw SQL executed through Prisma’s `$queryRaw` with bound parameters.
- Consistent response envelope `{ success: true, data: ... }` or `{ success: false, message: ... }`.

**Section sources**
- [dashboard.js:15-249](file://biryanibox-backend/routes/dashboard.js#L15-L249)
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [Budget.js:31-162](file://biryanibox-backend/routes/Budget.js#L31-L162)
- [Waste.js:27-96](file://biryanibox-backend/routes/Waste.js#L27-L96)

## Architecture Overview
The dashboard endpoint orchestrates multiple aggregation queries and returns a unified payload for the Command Hub UI. Financials, revenue trends, top items, staff performance, and inventory alerts are separate endpoints that reuse the same reporting service.

```mermaid
sequenceDiagram
participant FE as "Frontend Dashboard.jsx"
participant API as "services/api.js"
participant RT as "routes/dashboard.js"
participant RP as "services/reports/dashboardReports.js"
participant DB as "PostgreSQL"
FE->>API : GET /dashboard/command-hub?period=...&from=&to=&calendar_date=...
API->>RT : Forward request with token
RT->>RT : getDateRange(period, from, to)
RT->>RP : revenueTotals(start, end)
RP->>DB : SELECT SUM(total), COUNT(*) FROM orders WHERE status='paid' AND created_at BETWEEN start AND end
DB-->>RP : {total, count}
RT->>RP : revenueChart(start, end, unit)
RP->>DB : GROUP BY date_trunc(unit, created_at)
DB-->>RP : bucketed revenue points
RT->>RP : pipelineByStatus(start, end)
RP->>DB : GROUP BY status
DB-->>RP : status counts
RT->>RP : cancelledOrders(start, end, limit)
RP->>DB : COUNT + LEFT JOIN users
DB-->>RP : count + rows
RT->>RP : topDishes(start, end, null)
RP->>DB : JOIN order_items + orders, GROUP BY menu_item_id
DB-->>RP : dish rankings
RT-->>FE : {success, data : {...}}
```

**Diagram sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboardReports.js:27-183](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L183)

## Detailed Component Analysis

### Dashboard Command Hub
- Endpoint: `GET /api/dashboard/command-hub`
- Authorization: owner, manager
- Query parameters:
  - `period`: `day | week | month | year | custom`
  - `from`: `YYYY-MM-DD` (for custom range)
  - `to`: `YYYY-MM-DD` (for custom range)
  - `calendar_date`: `YYYY-MM-DD` (optional; returns all orders for that day)
- Response fields include:
  - `period`, `date_range.start`, `date_range.end`
  - `revenue`, `paid_count`, `avg_order_value`
  - `revenue_chart`: array of `{ _id: { hour|day|month }, revenue, orders }`
  - `total_orders`, `total_all_orders`, `pipeline.{status}`
  - `cancelled_count`, `cancelled_orders[]`
  - `calendar_date`, `calendar_paid_total`, `calendar_orders[]`
  - `top_dishes`, `top_dishes_10`, `top_dishes_all`

Key behaviors:
- Date range resolution supports explicit `from`/`to` and built-in presets.
- Chart bucketing maps period to `hour`, `day`, or `month` units.
- Pipeline counts paid orders for `total_orders` and all statuses for `total_all_orders`.
- Calendar view includes customer details when available and sums only paid orders for revenue.

```mermaid
flowchart TD
Start(["GET /dashboard/command-hub"]) --> Parse["Parse period, from, to, calendar_date"]
Parse --> Range["Compute start/end timestamps"]
Range --> Rev["Revenue totals (paid orders)"]
Rev --> Chart["Revenue chart by date_trunc(unit)"]
Chart --> Pipeline["Order pipeline by status"]
Pipeline --> Cancelled["Cancelled orders count + list"]
Cancelled --> TopDishes["Top dishes by quantity"]
TopDishes --> Calendar{"calendar_date provided?"}
Calendar --> |Yes| CalOrders["Fetch all orders for date"]
Calendar --> |No| SkipCal["Skip calendar"]
CalOrders --> BuildResponse["Build unified payload"]
SkipCal --> BuildResponse
BuildResponse --> End(["Return JSON"])
```

**Diagram sources**
- [dashboard.js:15-163](file://biryanibox-backend/routes/dashboard.js#L15-L163)
- [dashboardReports.js:27-183](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L183)

**Section sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboardReports.js:27-183](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L183)

### Financial Reporting
- Endpoint: `GET /api/dashboard/financials`
- Authorization: owner, manager
- Response fields:
  - `revenue`: sum of paid order totals
  - `cost_of_goods`: computed via join across orders, order_items, menu_recipes, and ingredients
  - `gross_profit`: `revenue - cost_of_goods`
  - `profit_margin`: percentage based on revenue
  - `total_paid_orders`: count of paid orders

KPI calculation notes:
- Cost of goods multiplies recipe quantities per serving by order item quantities and ingredient unit costs.
- Only paid orders contribute to revenue and COGS.

**Section sources**
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)

### Revenue Trend Analysis
- Endpoint: `GET /api/dashboard/revenue?period=daily|weekly|monthly`
- Authorization: owner, manager
- Behavior:
  - Uses `REVENUE_PERIODS` mapping to determine days back, truncation unit, and `_id` keys.
  - Returns an array of points with `_id.year/month/day/week`, `revenue`, and `orders`.

Trend analysis:
- Daily: last 7 days grouped by day.
- Weekly: last 28 days grouped by ISO week.
- Monthly: last 180 days grouped by month.

**Section sources**
- [dashboard.js:205-214](file://biryanibox-backend/routes/dashboard.js#L205-L214)
- [dashboardReports.js:77-107](file://biryanibox-backend/services/reports/dashboardReports.js#L77-L107)

### Top Items
- Endpoint: `GET /api/dashboard/top-items`
- Authorization: owner, manager
- Behavior:
  - Aggregates menu items sold since today’s start-of-day.
  - Returns top 10 items by quantity with name, total quantity, and total revenue.

**Section sources**
- [dashboard.js:216-223](file://biryanibox-backend/routes/dashboard.js#L216-L223)
- [dashboardReports.js:185-207](file://biryanibox-backend/services/reports/dashboardReports.js#L185-L207)

### Staff Performance
- Endpoint: `GET /api/dashboard/staff-performance`
- Authorization: owner, manager
- Response:
  - `waiters[]`: id, name, role, orders, revenue
  - `drivers[]`: id, name, deliveries, rating

Metrics:
- Waiter performance counts orders and sums revenue where waiter is assigned.
- Driver performance counts delivered deliveries and carries driver rating.

**Section sources**
- [dashboard.js:225-231](file://biryanibox-backend/routes/dashboard.js#L225-L231)
- [dashboardReports.js:258-299](file://biryanibox-backend/services/reports/dashboardReports.js#L258-L299)

### Inventory Alerts
- Endpoint: `GET /api/dashboard/inventory-alerts`
- Authorization: owner, manager
- Response:
  - `low_menu_items[]`: menu items where stock <= min_stock and is_available is true
  - `low_ingredients[]`: ingredients where stock <= min_stock
  - `total_alerts`: combined length

Alert logic:
- Column-to-column comparison requires raw SQL because it cannot be expressed safely through the ORM without preview features.

**Section sources**
- [dashboard.js:233-246](file://biryanibox-backend/routes/dashboard.js#L233-L246)
- [dashboardReports.js:301-318](file://biryanibox-backend/services/reports/dashboardReports.js#L301-L318)

### Budget Management
- Endpoints:
  - `GET /api/budget` — list entries with optional `period`, `entry_type`, `from`, `to`
  - `GET /api/budget/summary` — totals for income and expenses within optional date range
  - `POST /api/budget` — create entry
  - `PUT /api/budget/:id` — update entry
  - `DELETE /api/budget/:id` — delete entry
  - `POST /api/budget/bulk` — import rows from Excel-like JSON array
- Authorization: owner, manager
- Data model fields:
  - `title`, `amount`, `category`, `entry_type`, `period`, `date`, `notes`, `created_by`
- Bulk import behavior:
  - Validates title, amount > 0, entry_type in allowed set, category normalization, period normalization.
  - Inserts valid rows with `skipDuplicates`; returns imported count, skipped count, and row-level errors.

Export capability:
- The route does not provide a direct export endpoint; however, the frontend can fetch all entries and render/export them locally.

**Section sources**
- [Budget.js:31-162](file://biryanibox-backend/routes/Budget.js#L31-L162)
- [schema.prisma:953-978](file://biryanibox-backend/prisma/schema.prisma#L953-L978)

### Waste Tracking
- Endpoints:
  - `GET /api/waste` — list logs with optional `from`, `to`, `reason`, `item_type`
  - `POST /api/waste` — log waste
  - `DELETE /api/waste/:id` — delete log
- Authorization:
  - List: owner, manager, chef
  - Create: authenticated user
  - Delete: owner, manager
- Validation:
  - Requires `item_name` and numeric `quantity_wasted`.
  - Computes `total_loss = unit_cost_at_time * quantity_wasted`.
  - Normalizes `item_type` default to `ingredient` and `reason` default to `spoilage`.
- Relations:
  - Optional foreign keys to `ingredient` and `menuItem`; validated before insert to avoid dangling references.
  - Includes `loggedBy` user card.

**Section sources**
- [Waste.js:27-96](file://biryanibox-backend/routes/Waste.js#L27-L96)
- [schema.prisma:980-1010](file://biryanibox-backend/prisma/schema.prisma#L980-L1010)

### Analytics Data Structures
Common shapes returned by reporting endpoints:
- Revenue point: `{ _id: { year?, month?, day?, hour?, week? }, revenue: number, orders: number }`
- Dish ranking: `{ _id: string, name: string, total_qty: number, total_revenue: number, order_count?: number }`
- Pipeline map: `{ pending, pending_confirmation, start_cooking, completed_cooking, served, paid, cancelled, dispatched, delivered }`
- Financial summary: `{ revenue, cost_of_goods, gross_profit, profit_margin, total_paid_orders }`
- Budget summary: `{ totalExpenses, totalIncome, entries[] }`
- Waste list: `{ count, totalLoss, data[] }` where each item includes `item_name`, `quantity_wasted`, `unit`, `unit_cost_at_time`, `total_loss`, `reason`, `notes`, and optional relations.

**Section sources**
- [dashboardReports.js:27-336](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L336)
- [Budget.js:51-63](file://biryanibox-backend/routes/Budget.js#L51-L63)
- [Waste.js:27-49](file://biryanibox-backend/routes/Waste.js#L27-L49)

### Report Generation Workflows
- Command Hub workflow:
  - Resolve date range from period or custom dates.
  - Run parallel aggregations for revenue totals, chart buckets, pipeline counts, cancellations, and top dishes.
  - Optionally fetch calendar orders for a specific date.
  - Assemble and return unified payload.
- Financial workflow:
  - Sum paid order totals.
  - Join order items with menu recipes and ingredients to compute cost of goods.
  - Derive gross profit and profit margin.
- Revenue trend workflow:
  - Map period to window size, truncation unit, and output keys.
  - Group paid orders by truncated timestamp and aggregate revenue and order counts.

```mermaid
flowchart TD
A["Start report generation"] --> B["Resolve date range"]
B --> C["Run parallel aggregations"]
C --> D["Format chart buckets"]
D --> E["Assemble pipeline and cancellation stats"]
E --> F["Optionally fetch calendar orders"]
F --> G["Return unified payload"]
```

**Diagram sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboardReports.js:27-183](file://biryanibox-backend/services/reports/dashboardReports.js#L27-L183)

### Export Capabilities
- Budget: No server-side export endpoint; clients can fetch all entries and export locally.
- Ingredients: An export CSV helper exists in the frontend API client pointing to `/ingredients/export`.
- Dashboard: No direct export endpoint; clients can download generated charts or tables from the UI.

**Section sources**
- [api.js:100-108](file://biryanibox-frontend/src/services/api.js#L100-L108)
- [Budget.js:31-162](file://biryanibox-backend/routes/Budget.js#L31-L162)

### KPI Calculations and Trend Analysis
- Average Order Value: `revenue / paid_count`
- Profit Margin: `(gross_profit / revenue) * 100`
- Revenue Trends: Bucketed by hour/day/week/month depending on period.
- Top Items: Ranked by total quantity sold; includes revenue contribution.
- Staff Performance: Orders and revenue per waiter; deliveries and ratings per driver.

**Section sources**
- [dashboard.js:67-70](file://biryanibox-backend/routes/dashboard.js#L67-L70)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:77-107](file://biryanibox-backend/services/reports/dashboardReports.js#L77-L107)
- [dashboardReports.js:258-299](file://biryanibox-backend/services/reports/dashboardReports.js#L258-L299)

### Business Intelligence Features
- Order pipeline visibility across statuses.
- Cancellation tracking with customer context.
- Calendar-based order inspection for a single day.
- Low-stock alerts for menu items and ingredients.
- Finance center combining budget entries and waste logs.

**Section sources**
- [dashboard.js:71-163](file://biryanibox-backend/routes/dashboard.js#L71-L163)
- [dashboard.js:233-246](file://biryanibox-backend/routes/dashboard.js#L233-L246)
- [Dashboard.jsx:6726-6735](file://biryanibox-frontend/src/pages/Dashboard.jsx#L6726-L6735)

### Examples of Dashboard Integration and Report Customization
- Frontend integration:
  - The dashboard page calls `/dashboard/command-hub` with `period`, optional `from`/`to`, and optional `calendar_date`.
  - It auto-refreshes every 30 seconds and displays local analytics while the API loads.
  - The finance tab loads both budget entries and waste logs concurrently.
- Customization:
  - Period selection changes chart granularity and date windows.
  - Calendar date selection narrows order listing to a specific day.
  - Budget and waste filters support date ranges, reasons, and item types.

```mermaid
sequenceDiagram
participant UI as "Dashboard.jsx"
participant API as "services/api.js"
participant RT as "routes/dashboard.js"
UI->>API : commandHub({ period, from, to, calendar_date })
API->>RT : GET /dashboard/command-hub
RT-->>API : { success, data }
API-->>UI : data
UI->>UI : Render charts, pipeline, top dishes, calendar
UI->>API : refresh every 30s
```

**Diagram sources**
- [Dashboard.jsx:6183-6203](file://biryanibox-frontend/src/pages/Dashboard.jsx#L6183-L6203)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)

**Section sources**
- [Dashboard.jsx:6183-6203](file://biryanibox-frontend/src/pages/Dashboard.jsx#L6183-L6203)
- [Dashboard.jsx:6726-6735](file://biryanibox-frontend/src/pages/Dashboard.jsx#L6726-L6735)
- [api.js:342-353](file://biryanibox-frontend/src/services/api.js#L342-L353)

## Dependency Analysis
- Route dependencies:
  - `dashboard.js` depends on `dashboardReports.js` for all aggregation queries.
  - `Budget.js` and `Waste.js` depend directly on Prisma models defined in `schema.prisma`.
- Data dependencies:
  - Dashboard queries rely on `orders`, `order_items`, `menu_recipes`, `ingredients`, `users`, and `deliveries`.
  - Budget and waste logs reference `budget_entries` and `waste_logs` respectively.
- Security dependencies:
  - All dashboard endpoints require `protect` and `authorize('owner', 'manager')`.
  - Budget and waste endpoints enforce similar authorization except waste creation allows any authenticated user.

```mermaid
graph LR
RT_Dashboard["routes/dashboard.js"] --> RP_Reports["services/reports/dashboardReports.js"]
RT_Budget["routes/Budget.js"] --> PRISMA["prisma/schema.prisma"]
RT_Waste["routes/Waste.js"] --> PRISMA
RP_Reports --> PRISMA
```

**Diagram sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

**Section sources**
- [dashboard.js:1-249](file://biryanibox-backend/routes/dashboard.js#L1-L249)
- [dashboardReports.js:1-336](file://biryanibox-backend/services/reports/dashboardReports.js#L1-L336)
- [Budget.js:1-162](file://biryanibox-backend/routes/Budget.js#L1-L162)
- [Waste.js:1-96](file://biryanibox-backend/routes/Waste.js#L1-L96)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

## Performance Considerations
- Aggregation efficiency:
  - Single-pass overview counts replace multiple countDocuments and aggregations.
  - Revenue chart and trend queries use `date_trunc` and `GROUP BY` to minimize client-side processing.
  - Top dishes and top items use indexed joins on `order_items` and `orders`.
- Safety and correctness:
  - All raw SQL uses bound parameters to prevent injection.
  - Column-to-column comparisons are isolated in the reporting service.
- Frontend optimization:
  - Auto-refresh avoids blocking UI updates.
  - Local analytics provide instant display while API responses load.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Authentication failures:
  - 401 responses clear stored tokens and notify the frontend to re-authenticate.
- Missing records:
  - Budget and waste delete operations use `deleteMany` semantics consistent with legacy Mongoose behavior.
  - Not found handling for budget updates returns a 404 with a clear message.
- Validation errors:
  - Waste creation rejects missing or invalid `quantity_wasted` and requires `item_name`.
  - Budget bulk import returns row-level errors and skips invalid rows.

**Section sources**
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)
- [Budget.js:75-90](file://biryanibox-backend/routes/Budget.js#L75-L90)
- [Waste.js:51-84](file://biryanibox-backend/routes/Waste.js#L51-L84)

## Conclusion
The Business Operations API provides robust analytics and reporting capabilities for dashboard visualization, financial insights, performance metrics, budget control, and waste tracking. Aggregation logic is centralized, secure, and optimized for PostgreSQL. The frontend integrates seamlessly with well-defined endpoints, supports customization through period and date filters, and offers real-time updates for operational dashboards.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### API Reference Summary

#### Dashboard Endpoints
- `GET /api/dashboard/command-hub`
  - Auth: owner, manager
  - Params: `period`, `from`, `to`, `calendar_date`
  - Returns: aggregated revenue, chart buckets, pipeline, cancellations, calendar orders, top dishes
- `GET /api/dashboard/overview`
  - Auth: owner, manager
  - Returns: total orders, today orders, customers, pending orders, revenue totals
- `GET /api/dashboard/financials`
  - Auth: owner, manager
  - Returns: revenue, cost of goods, gross profit, profit margin, paid order count
- `GET /api/dashboard/revenue?period=daily|weekly|monthly`
  - Auth: owner, manager
  - Returns: time-bucketed revenue points
- `GET /api/dashboard/top-items`
  - Auth: owner, manager
  - Returns: top 10 menu items by quantity
- `GET /api/dashboard/staff-performance`
  - Auth: owner, manager
  - Returns: waiter and driver performance metrics
- `GET /api/dashboard/inventory-alerts`
  - Auth: owner, manager
  - Returns: low-stock menu items and ingredients

**Section sources**
- [dashboard.js:55-246](file://biryanibox-backend/routes/dashboard.js#L55-L246)
- [smoke.js:388-401](file://biryanibox-backend/scripts/smoke.js#L388-L401)

#### Budget Endpoints
- `GET /api/budget`
- `GET /api/budget/summary`
- `POST /api/budget`
- `PUT /api/budget/:id`
- `DELETE /api/budget/:id`
- `POST /api/budget/bulk`

All require owner or manager authorization.

**Section sources**
- [Budget.js:31-162](file://biryanibox-backend/routes/Budget.js#L31-L162)

#### Waste Endpoints
- `GET /api/waste`
- `POST /api/waste`
- `DELETE /api/waste/:id`

Authorization varies by operation.

**Section sources**
- [Waste.js:27-96](file://biryanibox-backend/routes/Waste.js#L27-L96)