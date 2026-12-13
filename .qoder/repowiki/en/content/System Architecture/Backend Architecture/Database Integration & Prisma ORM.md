# Database Integration & Prisma ORM

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [server.js](file://biryanibox-backend/server.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [recipes.js](file://biryanibox-backend/routes/recipes.js)
- [seed.js](file://biryanibox-backend/utils/seed.js)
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
This document explains how the backend integrates with PostgreSQL using Prisma ORM. It covers client initialization, connection pooling, schema synchronization, migration strategy, data integrity constraints, query patterns, transaction handling, performance optimization, error handling, debugging SQL, seeding, testing strategies, and production deployment considerations. The goal is to make database integration clear for both developers and operators while remaining grounded in the actual implementation.

## Project Structure
The database layer lives under the backend service:
- Prisma schema defines models, relations, indexes, and table mappings.
- A shared Prisma client module initializes a single process-wide client instance.
- Routes use Prisma for queries and transactions.
- Background jobs run periodic tasks against Postgres via Prisma.
- A seed script populates demo data safely behind an explicit guard.

```mermaid
graph TB
subgraph "Backend Service"
Server["Express server<br/>server.js"]
Routes["API routes<br/>orders, checkout, recipes, etc."]
PrismaConfig["Prisma client singleton<br/>config/prisma.js"]
Seed["Seed utility<br/>utils/seed.js"]
end
subgraph "Database Layer"
Schema["Prisma schema<br/>prisma/schema.prisma"]
Migrations["Migration history<br/>prisma/migrations/*"]
Postgres["PostgreSQL"]
end
Server --> Routes
Routes --> PrismaConfig
PrismaConfig --> Schema
Schema --> Migrations
Migrations --> Postgres
Seed --> PrismaConfig
Routes --> Postgres
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Core Components
- Prisma client configuration:
  - Exports a single `PrismaClient` instance per Node process.
  - Uses environment variables for connection URLs.
  - Logs warnings and errors; log levels are consistent across environments.
- Prisma schema:
  - Defines all domain models, relations, indexes, unique constraints, and table names.
  - Uses string IDs compatible with legacy MongoDB ObjectId values during migration phases.
- Migration history:
  - Organized by phase folders under `prisma/migrations`.
- Transaction usage:
  - Checkout uses a transaction to atomically claim cart items, create order and items, deduct ingredient stock, and update loyalty points.
  - Recipe updates use a transaction to delete and re-insert recipe rows atomically.
- Background jobs:
  - Reservation and catering reminder jobs run on intervals and query Postgres through Prisma.
- Seeding:
  - Seed script clears and inserts demo data after an explicit safety check.

**Section sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [checkout.js:170-343](file://biryanibox-backend/routes/checkout.js#L170-L343)
- [recipes.js:50-83](file://biryanibox-backend/routes/recipes.js#L50-L83)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)

## Architecture Overview
The backend uses Express to serve REST endpoints. All persistent state is stored in PostgreSQL. Prisma acts as the type-safe query builder and connection manager. Migrations evolve the schema over time. Background jobs periodically scan tables and send notifications or emails.

```mermaid
sequenceDiagram
participant Client as "HTTP Client"
participant Express as "Express App<br/>server.js"
participant Route as "Checkout Route<br/>routes/checkout.js"
participant Prisma as "Prisma Client<br/>config/prisma.js"
participant DB as "PostgreSQL"
Client->>Express : POST /api/checkout
Express->>Route : Handle request
Route->>Prisma : $transaction(async tx => {...})
Prisma->>DB : Begin transaction
Route->>Prisma : tx.cartItem.deleteMany(...)
Prisma->>DB : DELETE cart_items WHERE user_id = ?
Route->>Prisma : tx.order.create(...)
Prisma->>DB : INSERT orders
Route->>Prisma : tx.orderItem.createMany(...)
Prisma->>DB : INSERT order_items
Route->>Prisma : tx.ingredient.update({ decrement })
Prisma->>DB : UPDATE ingredients SET stock = stock - ?
Route->>Prisma : tx.user.update({ increment })
Prisma->>DB : UPDATE users SET loyalty_points = loyalty_points + ?
Prisma-->>Route : Order created
Prisma->>DB : Commit transaction
Route-->>Express : Response { order, delivery, discount_summary }
Express-->>Client : 201 Created
```

**Diagram sources**
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)
- [checkout.js:170-343](file://biryanibox-backend/routes/checkout.js#L170-L343)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

## Detailed Component Analysis

### Prisma Client Initialization and Connection Pooling
- A single `PrismaClient` instance is created and cached on the global object in development to avoid leaking pools during hot reloads.
- Logging is configured to include warnings and errors.
- The datasource reads `DATABASE_URL` and `DIRECT_URL` from environment variables.

```mermaid
flowchart TD
Start(["Process start"]) --> LoadEnv["Load .env"]
LoadEnv --> InitClient["Create PrismaClient once"]
InitClient --> CacheDev{"NODE_ENV != 'production'?"}
CacheDev --> |Yes| StoreGlobal["Store prisma on globalThis"]
CacheDev --> |No| UseInstance["Use instance directly"]
StoreGlobal --> Ready(["Ready for requests"])
UseInstance --> Ready
```

**Diagram sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

**Section sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

### Schema Synchronization and Migration Strategy
- The schema declares all models, relations, and indexes.
- Migration folders represent phased migrations that evolved the schema from MongoDB to PostgreSQL.
- ID generation uses a deterministic 24-character hex default to remain compatible with legacy ObjectId references.
- Enumerated fields are stored as strings to preserve legacy values.

Key schema characteristics:
- Primary keys are 24-character hex strings generated at the database level.
- Many-to-many relationships are modeled via join tables (for example, menu items to ingredients).
- Foreign key cascades mirror historical behavior where appropriate.
- Indexes are added for frequent filters and sort columns.

```mermaid
erDiagram
USER ||--o{ ORDER : "OrderCustomer"
USER ||--o{ ORDER : "OrderWaiter"
USER ||--o{ ORDER : "OrderChef"
USER ||--o{ ORDER : "OrderServedBy"
USER ||--o{ CART_ITEM : "owns"
USER ||--o{ ADDRESS : "owns"
USER ||--o{ DELIVERY : "DeliveryDriver"
USER ||--o{ DELIVERY : "DeliveryCustomer"
USER ||--o{ DELIVERY : "DeliveryDispatchedBy"
MENU_ITEM ||--o{ ORDER_ITEM : "referenced_by"
MENU_ITEM ||--o{ CART_ITEM : "referenced_by"
MENU_ITEM ||--o{ MENU_RECIPE : "has_recipe"
INGREDIENT ||--o{ MENU_RECIPE : "used_in"
ORDER ||--o{ ORDER_ITEM : "contains"
ORDER ||--o| DELIVERY : "one_delivery"
ORDER ||--o{ LOYALTY_TRANSACTION : "earns"
GIFT_CARD ||--o{ GIFT_CARD_TRANSACTION : "transactions"
KITCHEN_STATION ||--o{ CHEF_PROFILE : "hosts"
KITCHEN_STATION ||--o{ CHEF_ORDER_ASSIGNMENT : "assigned_to"
KITCHEN_STATION ||--o{ CHEF_SHIFT : "scheduled_at"
```

**Diagram sources**
- [schema.prisma:31-1048](file://biryanibox-backend/prisma/schema.prisma#L31-L1048)

**Section sources**
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

### Data Integrity Constraints and Relationships
- Unique constraints:
  - User email uniqueness.
  - Menu item category+name index supports sorted listings.
  - Cart item uniqueness per user and menu item.
  - Delivery order uniqueness.
  - Gift card code uniqueness.
  - Kitchen station name uniqueness.
- Cascading deletes:
  - Cart items and addresses cascade with their owner.
  - Order items cascade with their order.
  - Menu recipe entries cascade with menu items and ingredients.
  - Notifications and loyalty transactions cascade with users.
- Set-null semantics:
  - Order references to users set null when the referenced user is deleted, preserving order history.
  - Review and feedback references set null when authors or related entities are removed.

These rules intentionally mirror prior MongoDB behavior to keep existing application logic stable during migration.

**Section sources**
- [schema.prisma:140-169](file://biryanibox-backend/prisma/schema.prisma#L140-L169)
- [schema.prisma:185-330](file://biryanibox-backend/prisma/schema.prisma#L185-L330)
- [schema.prisma:370-442](file://biryanibox-backend/prisma/schema.prisma#L370-L442)
- [schema.prisma:457-554](file://biryanibox-backend/prisma/schema.prisma#L457-L554)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)
- [schema.prisma:757-837](file://biryanibox-backend/prisma/schema.prisma#L757-L837)
- [schema.prisma:839-1048](file://biryanibox-backend/prisma/schema.prisma#L839-L1048)

### Query Building Patterns
Common patterns observed in routes:
- Filtering by status, dates, and roles using Prisma’s where clauses.
- Selecting only needed fields to reduce payload size.
- Using arrays and JSONB fields where legacy Mongo structures were embedded.
- Leveraging indexes defined in the schema for efficient lookups.

Examples:
- Background jobs filter reservations and catering orders by date ranges and status flags.
- Recipes route builds rows and upserts them with duplicate skipping.
- Checkout composes multiple writes inside a transaction.

**Section sources**
- [server.js:106-223](file://biryanibox-backend/server.js#L106-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [recipes.js:50-83](file://biryanibox-backend/routes/recipes.js#L50-L83)

### Transaction Handling
Transactions ensure atomicity across multiple writes:
- Checkout transaction:
  - Claims cart items.
  - Creates order and order items.
  - Deducts ingredient stock.
  - Updates user loyalty points and order count.
- Recipe update transaction:
  - Deletes existing recipe rows.
  - Inserts new recipe rows with duplicate skipping.

```mermaid
flowchart TD
Start(["Checkout Entry"]) --> ClaimCart["Delete cart items for user"]
ClaimCart --> CheckCount{"Claimed > 0?"}
CheckCount --> |No| RaceError["Return 409 Cart empty"]
CheckCount --> |Yes| CreateOrder["Create order"]
CreateOrder --> CreateItems["Create order items"]
CreateItems --> DeductStock["Deduct ingredient stock"]
DeductStock --> UpdateLoyalty["Increment loyalty points and order count"]
UpdateLoyalty --> Commit["Commit transaction"]
Commit --> PostTx["Gift card and loyalty transaction writes"]
PostTx --> Respond["Return order and summary"]
RaceError --> End(["Exit"])
Respond --> End
```

**Diagram sources**
- [checkout.js:170-343](file://biryanibox-backend/routes/checkout.js#L170-L343)

**Section sources**
- [checkout.js:170-343](file://biryanibox-backend/routes/checkout.js#L170-L343)
- [recipes.js:50-83](file://biryanibox-backend/routes/recipes.js#L50-L83)

### Performance Optimization Techniques
- Indexes:
  - Frequently filtered columns such as order status, customer id, created timestamps, notification user+read flags, and chef assignment combinations are indexed.
- Selective projections:
  - Background jobs select minimal fields to reduce memory and network overhead.
- Efficient bulk operations:
  - `createMany` and `updateMany` minimize round-trips.
- Deterministic IDs:
  - 24-character hex defaults avoid BSON casting issues during dual-database operation.
- Avoid unnecessary joins:
  - Embedded arrays in JSONB are used where no filtering is required, avoiding extra join tables.

**Section sources**
- [schema.prisma:140-169](file://biryanibox-backend/prisma/schema.prisma#L140-L169)
- [schema.prisma:254-270](file://biryanibox-backend/prisma/schema.prisma#L254-L270)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [schema.prisma:781-802](file://biryanibox-backend/prisma/schema.prisma#L781-L802)
- [server.js:106-223](file://biryanibox-backend/server.js#L106-L223)

### Error Handling for Database Operations
- Global error handler normalizes common errors:
  - Cast errors map to 404.
  - Duplicate key errors map to 400 with field details.
  - Validation errors aggregate messages.
- Route-level checks:
  - Checkout returns 409 for race conditions when the cart is already claimed.

```mermaid
flowchart TD
Request(["Incoming Request"]) --> TryBlock["Try route logic"]
TryBlock --> Success{"Success?"}
Success --> |Yes| Ok["Send success response"]
Success --> |No| CatchErr["Catch error"]
CatchErr --> Handler["Global error handler"]
Handler --> MapCode{"Error code/name"}
MapCode --> |CastError| NotFound["404 Resource not found"]
MapCode --> |Duplicate key| BadRequest["400 Field already exists"]
MapCode --> |ValidationError| BadRequestMsg["400 Validation message"]
MapCode --> |Other| Internal["500 Server error"]
NotFound --> End(["Response"])
BadRequest --> End
BadRequestMsg --> End
Internal --> End
```

**Diagram sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [checkout.js:257-263](file://biryanibox-backend/routes/checkout.js#L257-L263)

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [checkout.js:257-263](file://biryanibox-backend/routes/checkout.js#L257-L263)

### Debugging SQL Queries
- Prisma logs can be enabled to inspect generated SQL.
- The current configuration logs warnings and errors; enabling additional log levels helps diagnose slow or failing queries.
- When troubleshooting, correlate Prisma logs with database-side query plans and indexes.

[No sources needed since this section provides general guidance]

### Database Seeding
- The seed script requires an explicit environment flag to prevent accidental destructive runs.
- It connects to Postgres, clears dependent tables in correct order, and inserts demo users, stations, chefs, menu items, ingredients, tiers, and tables.
- It assigns waiter zones and prints login credentials for convenience.

```mermaid
flowchart TD
Start(["Run seed"]) --> Guard{"SEED_ALLOW_DESTRUCTIVE == '1'?"}
Guard --> |No| Abort["Exit with warning"]
Guard --> |Yes| Connect["Connect to Postgres"]
Connect --> Clear["Delete child rows first"]
Clear --> InsertUsers["Insert users"]
InsertUsers --> InsertStations["Insert kitchen stations"]
InsertStations --> InsertChefs["Insert chef profiles"]
InsertChefs --> InsertMenu["Insert menu items"]
InsertMenu --> InsertIngredients["Insert ingredients"]
InsertIngredients --> InsertTiers["Insert loyalty tiers"]
InsertTiers --> InsertTables["Insert restaurant tables"]
InsertTables --> AssignZones["Assign waiter zones"]
AssignZones --> Done(["Seed complete"])
```

**Diagram sources**
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)

**Section sources**
- [seed.js:1-647](file://biryanibox-backend/utils/seed.js#L1-L647)

### Testing Strategies
- Unit tests should mock Prisma calls for route handlers.
- Integration tests should spin up a test Postgres instance and apply migrations before running tests.
- Use the seed script in isolated test databases to populate deterministic data.
- Validate transactional behavior by asserting rollbacks on partial failures.

[No sources needed since this section provides general guidance]

### Production Deployment Considerations
- Ensure `DATABASE_URL` and `DIRECT_URL` are securely provided via environment variables.
- Keep Prisma client instantiation centralized to reuse connections.
- Enable appropriate logging levels in production.
- Run migrations as part of the deployment pipeline before starting the server.
- Monitor background jobs for failures and implement retries where necessary.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The backend depends on:
- Express for HTTP routing.
- Prisma for database access and type safety.
- Environment variables for configuration.
- Background jobs depend on Prisma and external notification/email services.

```mermaid
graph TB
Express["Express server"]
Routes["Routes"]
Prisma["Prisma client"]
Schema["Schema"]
Jobs["Background jobs"]
Email["Email service"]
Express --> Routes
Routes --> Prisma
Prisma --> Schema
Jobs --> Prisma
Jobs --> Email
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)

## Performance Considerations
- Prefer indexed columns in where clauses and sorting.
- Use selective projections to limit returned fields.
- Batch writes with `createMany` and `updateMany`.
- Keep transactions small and focused on related writes.
- Avoid unnecessary joins; use JSONB for embedded data that is not frequently filtered.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- If requests fail with “Resource not found,” check cast errors and missing records.
- If duplicate key errors occur, verify unique constraints and input validation.
- For checkout races, expect 409 when another request claims the cart first.
- For slow queries, enable Prisma logs and review indexes.
- For background job issues, check logs and ensure Prisma is connected before scheduling.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [checkout.js:257-263](file://biryanibox-backend/routes/checkout.js#L257-L263)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)

## Conclusion
The backend uses Prisma to provide a robust, type-safe interface to PostgreSQL. The schema enforces data integrity while preserving compatibility with legacy MongoDB behavior. Transactions protect critical business operations, and indexes support efficient queries. Seeding and background jobs demonstrate practical usage patterns. Following the guidance here will help maintain correctness, performance, and reliability as the system evolves.

## Appendices

### Prisma Client Configuration Reference
- Single instance per process.
- Logs warnings and errors.
- Reads connection URLs from environment variables.

**Section sources**
- [prisma.js:1-12](file://biryanibox-backend/config/prisma.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

### Migration History Reference
- Phased migration folders reflect incremental schema changes.
- Each folder contains SQL generated by Prisma for that phase.

[No sources needed since this section summarizes without analyzing specific files]