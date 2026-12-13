# Financial Reporting and Analytics

<cite>
**Referenced Files in This Document**
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [dashboardReports.js](file://biryanibox-backend/services/reports/dashboardReports.js)
- [recipes.js](file://biryanibox-backend/routes/recipes.js)
- [ingredients.js](file://biryanibox-backend/routes/ingredients.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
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
This document explains the financial reporting and analytics features for the order management system. It covers:
- Revenue tracking from paid orders
- Cost of goods calculation based on recipes and ingredient unit costs
- Profit margin analysis
- Breakeven point calculations
- The financial endpoints that expose metrics such as total revenue, cost of goods sold (COGS), net profit, average order value, and contribution margin per order
- Fixed cost configuration via environment variables, monthly targets, and performance indicators
- Examples of data queries, report generation, and integration with dashboard displays for business owners and managers

## Project Structure
The financial reporting functionality spans backend routes, a dedicated reporting service, Prisma schema definitions, and frontend dashboards.

```mermaid
graph TB
subgraph "Backend"
A["routes/orders.js"]
B["routes/dashboard.js"]
C["services/reports/dashboardReports.js"]
D["routes/recipes.js"]
E["routes/ingredients.js"]
F["config/prisma.js"]
G["prisma/schema.prisma"]
end
subgraph "Frontend"
H["pages/Dashboard.jsx"]
I["services/api.js"]
J["context/OrderContext.jsx"]
end
A --> C
B --> C
C --> F
F --> G
D --> F
E --> F
H --> I
I --> B
I --> A
J --> I
```

**Diagram sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:185-260](file://biryanibox-backend/prisma/schema.prisma#L185-L260)
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)

**Section sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:185-260](file://biryanibox-backend/prisma/schema.prisma#L185-L260)
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)

## Core Components
- Financial endpoint for orders: /api/orders/financials
  - Calculates total revenue from paid orders
  - Computes COGS by joining order items to menu recipes and ingredients
  - Derives profit, profit margin, average order value, contribution margin, and breakeven metrics
  - Uses fixed costs from environment variable MONTHLY_FIXED_COSTS
- Dashboard financial endpoint: /api/dashboard/financials
  - Aggregates revenue, COGS, gross profit, profit margin, and paid order count using optimized raw SQL
- Reporting service: services/reports/dashboardReports.js
  - Provides efficient financials() function using joins across orders, order_items, menu_recipes, and ingredients
- Recipe and ingredient routes:
  - Recipes define how much of each ingredient is used per serving
  - Ingredients store unit_cost used in COGS calculations
- Frontend integration:
  - Dashboard.jsx renders break-even analysis and KPIs
  - api.js exposes dashboard financials endpoint
  - OrderContext.jsx provides getFinancialMetrics helper for components

**Section sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)

## Architecture Overview
The financial reporting pipeline integrates multiple layers:
- API layer exposes protected endpoints for owners/managers
- Reporting service executes parameterized raw SQL for complex aggregations
- Database layer uses Prisma models and Postgres tables
- Frontend consumes endpoints and visualizes metrics

```mermaid
sequenceDiagram
participant FE as "Frontend Dashboard"
participant API as "Express Routes"
participant RPT as "Reporting Service"
participant DB as "PostgreSQL via Prisma"
FE->>API : GET /api/dashboard/financials
API->>RPT : financials()
RPT->>DB : SELECT SUM(total) FROM orders WHERE status='paid'
RPT->>DB : JOIN order_items/menu_recipes/ingredients for COGS
DB-->>RPT : {revenue, paidOrders, costOfGoods}
RPT-->>API : {revenue, paidOrders, costOfGoods}
API-->>FE : {revenue, cost_of_goods, gross_profit, profit_margin, total_paid_orders}
Note over FE,API : Protected by auth middleware; owner/manager roles required
```

**Diagram sources**
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)

## Detailed Component Analysis

### Financial Endpoint: /api/orders/financials
- Purpose: Provide comprehensive financial metrics including revenue, COGS, profit, profit margin, average order value, and breakeven analysis
- Access: Protected; requires owner or manager role
- Key calculations:
  - Revenue: Sum of total for all paid orders
  - COGS: For each order item, sum qty_per_serving * quantity * ingredient.unit_cost across matching menu recipes
  - Profit: Revenue minus COGS
  - Average order value: Revenue divided by number of paid orders
  - Contribution margin: Average order value minus average cost per order
  - Breakeven: Orders needed = ceil(fixedCosts / contributionMargin); revenueNeeded = ordersNeeded * avgOrderValue
  - Fixed costs: Read from environment variable MONTHLY_FIXED_COSTS (default 5000)

```mermaid
flowchart TD
Start(["GET /api/orders/financials"]) --> FetchPaid["Fetch paid orders"]
FetchPaid --> CalcRevenue["Sum totals -> revenue"]
CalcRevenue --> LoopItems["For each order item"]
LoopItems --> FindRecipes["Find menu recipes for menu_item_id"]
FindRecipes --> AddCOGS["Add qty_per_serving * quantity * unit_cost"]
AddCOGS --> NextItem{"More items?"}
NextItem --> |Yes| LoopItems
NextItem --> |No| ComputeProfit["profit = revenue - costOfGoods"]
ComputeProfit --> AvgOV["avgOrderValue = revenue / paidOrders.length"]
AvgOV --> AvgCPO["avgCostPerOrder = costOfGoods / paidOrders.length"]
AvgCPO --> CM["contributionMargin = avgOrderValue - avgCostPerOrder"]
CM --> BE["breakevenOrders = ceil(fixedCosts / contributionMargin)"]
BE --> BRE["breakevenRevenue = breakevenOrders * avgOrderValue"]
BRE --> Respond["Return JSON with metrics"]
```

**Diagram sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)

**Section sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)

### Dashboard Financial Endpoint: /api/dashboard/financials
- Purpose: Provide aggregated financial metrics optimized for dashboard display
- Access: Protected; requires owner or manager role
- Metrics returned:
  - revenue: Total revenue from paid orders
  - cost_of_goods: COGS computed via joins
  - gross_profit: revenue - cost_of_goods
  - profit_margin: percentage derived from gross_profit / revenue
  - total_paid_orders: Count of paid orders

```mermaid
sequenceDiagram
participant FE as "Frontend"
participant Route as "dashboard.js"
participant Reports as "dashboardReports.js"
participant DB as "PostgreSQL"
FE->>Route : GET /api/dashboard/financials
Route->>Reports : financials()
Reports->>DB : Query revenue (SUM total WHERE status='paid')
Reports->>DB : Query COGS (JOIN order_items/menu_recipes/ingredients)
DB-->>Reports : {revenue, paidOrders, costOfGoods}
Reports-->>Route : {revenue, paidOrders, costOfGoods}
Route-->>FE : {revenue, cost_of_goods, gross_profit, profit_margin, total_paid_orders}
```

**Diagram sources**
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)

**Section sources**
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)

### Data Models and Relationships
Key entities involved in financial reporting:
- Order: Stores order totals and status
- OrderItem: Links orders to menu items and quantities
- MenuRecipe: Defines ingredient usage per serving for menu items
- Ingredient: Contains unit_cost used in COGS calculations

```mermaid
erDiagram
ORDER {
string id PK
float subtotal
float total
string status
string order_type
datetime created_at
}
ORDER_ITEM {
string id PK
string order_id FK
string menu_item_id FK
int quantity
float unit_price
}
MENU_RECIPE {
string id PK
string menu_item_id FK
string ingredient_id FK
float qty_per_serving
}
INGREDIENT {
string id PK
string name
float unit_cost
int stock
}
ORDER ||--o{ ORDER_ITEM : "has"
ORDER_ITEM }o--|| MENU_RECIPE : "links via menu_item_id"
MENU_RECIPE }o--|| INGREDIENT : "uses"
```

**Diagram sources**
- [schema.prisma:185-260](file://biryanibox-backend/prisma/schema.prisma#L185-L260)

**Section sources**
- [schema.prisma:185-260](file://biryanibox-backend/prisma/schema.prisma#L185-L260)

### Recipe and Ingredient Management
- Recipes route supports listing, creating, updating, and deleting recipe entries per menu item
- Ingredients route supports CRUD operations, CSV import/export, reorder forecasting, and stock updates
- Unit cost from ingredients directly impacts COGS calculations

```mermaid
classDiagram
class RecipesRouter {
+listRecipes(where)
+buildRows(menuItemId, ingredients)
+GET "/"
+GET "/ : menuItemId"
+POST "/ : menuItemId"
+PUT "/ : menuItemId"
+DELETE "/ : menuItemId"
}
class IngredientsRouter {
+pickIngredientFields(body)
+GET "/reorder-forecast"
+GET "/export"
+GET "/"
+GET "/ : id"
+POST "/"
+PUT "/ : id"
+PATCH "/ : id/stock"
+DELETE "/ : id"
+POST "/import"
}
RecipesRouter --> PrismaClient : "queries menu_recipes"
IngredientsRouter --> PrismaClient : "queries ingredients"
```

**Diagram sources**
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)

**Section sources**
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)

### Frontend Integration and Visualization
- Dashboard.jsx includes a Break-Even Analysis section with:
  - Fixed costs derived from total expenses and waste loss
  - Variable cost rate estimated from expenses and paid orders
  - Contribution margin and breakeven units/revenue
  - SVG line chart showing revenue vs total cost and break-even point
  - KPI cards for fixed costs, break-even orders, and break-even revenue
- api.js exposes dashboard financials endpoint
- OrderContext.jsx provides getFinancialMetrics helper to fetch revenue, COGS, profit, and profit margin

```mermaid
flowchart TD
FE_Load["Dashboard loads"] --> CallAPI["Call /api/dashboard/financials"]
CallAPI --> RenderKPIs["Render KPIs: revenue, COGS, profit, margin"]
RenderKPIs --> RenderChart["Render Break-Even Chart"]
RenderChart --> UpdateTargets["Update monthly targets and progress"]
```

**Diagram sources**
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)

**Section sources**
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)

## Dependency Analysis
- Backend dependencies:
  - Express routes depend on Prisma client configured in config/prisma.js
  - Reporting service depends on raw SQL queries against PostgreSQL
  - Recipes and ingredients routes depend on Prisma models defined in schema.prisma
- Frontend dependencies:
  - Dashboard.jsx consumes api.js endpoints
  - OrderContext.jsx wraps API calls and provides metrics to components

```mermaid
graph LR
OrdersRoute["orders.js"] --> Reports["dashboardReports.js"]
DashboardRoute["dashboard.js"] --> Reports
Reports --> PrismaConfig["config/prisma.js"]
PrismaConfig --> Schema["schema.prisma"]
RecipesRoute["recipes.js"] --> PrismaConfig
IngredientsRoute["ingredients.js"] --> PrismaConfig
FrontendAPI["api.js"] --> DashboardRoute
FrontendAPI --> OrdersRoute
OrderContext["OrderContext.jsx"] --> FrontendAPI
DashboardPage["Dashboard.jsx"] --> FrontendAPI
```

**Diagram sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:185-260](file://biryanibox-backend/prisma/schema.prisma#L185-L260)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)

**Section sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:185-260](file://biryanibox-backend/prisma/schema.prisma#L185-L260)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [api.js:347-353](file://biryanibox-frontend/src/services/api.js#L347-L353)
- [OrderContext.jsx:251-264](file://biryanibox-frontend/src/context/OrderContext.jsx#L251-L264)
- [Dashboard.jsx:7256-7355](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7256-L7355)

## Performance Considerations
- Optimized SQL aggregation in dashboardReports.js replaces N+1 query patterns
- Parameterized raw SQL ensures safe and efficient execution
- Joins across orders, order_items, menu_recipes, and ingredients minimize round trips
- Environment-based fixed costs avoid additional database reads
- Frontend caching and context providers reduce redundant API calls

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Authentication errors: Ensure requests include valid tokens and user has owner/manager role
- Missing data: Verify paid orders exist and have associated recipes and ingredients
- Zero metrics: Check if revenue or COGS are zero due to missing data or incorrect filters
- Environment configuration: Confirm MONTHLY_FIXED_COSTS is set correctly for accurate breakeven calculations
- Database connectivity: Validate Prisma client configuration and database URL

**Section sources**
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboardReports.js:231-256](file://biryanibox-backend/services/reports/dashboardReports.js#L231-L256)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Conclusion
The financial reporting and analytics system provides comprehensive insights into revenue, COGS, profit margins, and breakeven points. By leveraging optimized SQL queries, robust recipe and ingredient management, and intuitive frontend visualizations, business owners and managers can make informed decisions to improve profitability and operational efficiency.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Example Queries and Report Generation
- Retrieve financial metrics:
  - GET /api/dashboard/financials
  - Returns revenue, cost_of_goods, gross_profit, profit_margin, total_paid_orders
- Analyze revenue trends:
  - GET /api/dashboard/revenue?period=daily|weekly|monthly
  - Returns time-series data for revenue and order counts
- Monitor top-performing items:
  - GET /api/dashboard/top-items
  - Returns top-selling menu items with quantities and revenue

**Section sources**
- [dashboard.js:187-203](file://biryanibox-backend/routes/dashboard.js#L187-L203)
- [dashboard.js:205-214](file://biryanibox-backend/routes/dashboard.js#L205-L214)
- [dashboard.js:216-223](file://biryanibox-backend/routes/dashboard.js#L216-L223)