# Commerce Models

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [addresses.js](file://biryanibox-backend/routes/addresses.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [ingredients.js](file://biryanibox-backend/routes/ingredients.js)
- [recipes.js](file://biryanibox-backend/routes/recipes.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [migrate-mongo.js](file://biryanibox-backend/scripts/archive/migrate-mongo.js)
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
This document describes the commerce data models used by the Biryani Box backend: CartItem, Address, Delivery, Ingredient, and MenuRecipe. It explains entity fields, constraints, referential integrity, validation rules, workflow transitions, and performance-oriented indexing. The goal is to make these models understandable for both developers and non-technical readers while remaining grounded in the actual schema and route implementations.

## Project Structure
The commerce domain spans a Prisma schema and several Express routes that enforce business rules around cart operations, address management, delivery workflows, ingredient inventory, and recipe composition.

```mermaid
graph TB
subgraph "Prisma Schema"
A["CartItem"]
B["Address"]
C["Delivery"]
D["Ingredient"]
E["MenuRecipe"]
F["MenuItem"]
G["Order"]
H["User"]
end
subgraph "Routes"
R1["cart.js"]
R2["addresses.js"]
R3["deliveries.js"]
R4["ingredients.js"]
R5["recipes.js"]
R6["checkout.js"]
R7["orders.js"]
end
A --> F
A --> H
B --> H
C --> G
C --> H
E --> F
E --> D
R1 --> A
R2 --> B
R3 --> C
R4 --> D
R5 --> E
R6 --> A
R6 --> E
R6 --> D
R7 --> C
```

**Diagram sources**
- [schema.prisma:290-442](file://biryanibox-backend/prisma/schema.prisma#L290-L442)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [checkout.js:228-264](file://biryanibox-backend/routes/checkout.js#L228-L264)
- [orders.js:1025-1046](file://biryanibox-backend/routes/orders.js#L1025-L1046)

**Section sources**
- [schema.prisma:290-442](file://biryanibox-backend/prisma/schema.prisma#L290-L442)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [checkout.js:228-264](file://biryanibox-backend/routes/checkout.js#L228-L264)
- [orders.js:1025-1046](file://biryanibox-backend/routes/orders.js#L1025-L1046)

## Core Components
- CartItem: Per-user shopping cart entries with a unique constraint on the user-item pair and cascade deletion when the owning user or menu item is removed.
- Address: Structured customer addresses with legacy denormalized full-line support and default-address management.
- Delivery: One-to-one with Order, tracking driver assignment, status lifecycle, dispatch gating, and real-time location updates.
- Ingredient: Inventory records with stock levels, minimum thresholds, cost, supplier, and expiry tracking.
- MenuRecipe: Junction table linking MenuItem to Ingredient with per-serving quantity; enforces uniqueness and cascades on parent deletion.

**Section sources**
- [schema.prisma:290-442](file://biryanibox-backend/prisma/schema.prisma#L290-L442)

## Architecture Overview
The commerce layer uses Prisma as the data access layer over PostgreSQL. Routes validate inputs, enforce authorization, and translate Mongoose-era behaviors into relational constraints and transactions.

```mermaid
sequenceDiagram
participant Client as "Client"
participant CartRoute as "cart.js"
participant DB as "PostgreSQL"
participant Checkout as "checkout.js"
participant Recipe as "recipes.js"
participant Ingredient as "ingredients.js"
Client->>CartRoute : POST /api/cart/items
CartRoute->>DB : Upsert (user_id, menu_item_id)
DB-->>CartRoute : CartItem row
CartRoute-->>Client : Created or updated item
Client->>Checkout : POST /api/checkout
Checkout->>DB : Create Order + OrderItems
Checkout->>Recipe : Read MenuRecipe rows
Recipe-->>Checkout : qty_per_serving per ingredient
Checkout->>DB : Decrement Ingredient.stock
Checkout-->>Client : Order created
```

**Diagram sources**
- [cart.js:40-70](file://biryanibox-backend/routes/cart.js#L40-L70)
- [checkout.js:228-264](file://biryanibox-backend/routes/checkout.js#L228-L264)
- [recipes.js:13-27](file://biryanibox-backend/routes/recipes.js#L13-L27)
- [ingredients.js:98-110](file://biryanibox-backend/routes/ingredients.js#L98-L110)

## Detailed Component Analysis

### CartItem
- Purpose: Represents items added to a user’s cart.
- Key fields:
  - id: Primary key generated by the database.
  - user_id: Foreign key to User.
  - menu_item_id: Foreign key to MenuItem.
  - quantity: Integer count, defaults to 1.
  - added_at: Timestamp when added.
- Constraints:
  - Unique constraint on (user_id, menu_item_id) prevents duplicate items per user.
  - Cascade delete on both User and MenuItem ensures orphaned rows are removed automatically.
- Validation and behavior:
  - Route validates quantity as a positive number.
  - Adding an existing item increments its quantity instead of creating a duplicate.
  - Updating sets absolute quantity; setting below 1 removes the row.
  - Deleting by menu item or clearing the cart removes all rows scoped to the current user.

```mermaid
classDiagram
class CartItem {
+string id
+string user_id
+string menu_item_id
+int quantity
+datetime added_at
}
class User {
+string id
}
class MenuItem {
+string id
}
CartItem --> User : "belongsTo"
CartItem --> MenuItem : "belongsTo"
```

**Diagram sources**
- [schema.prisma:290-304](file://biryanibox-backend/prisma/schema.prisma#L290-L304)

```mermaid
flowchart TD
Start(["POST /api/cart/items"]) --> ValidateQty["Validate quantity >= 1"]
ValidateQty --> |Invalid| ReturnError["Return 400"]
ValidateQty --> |Valid| FindMenu["Find MenuItem"]
FindMenu --> |Not found| NotFound["Return 404"]
FindMenu --> |Found| CheckAvailable{"Is available?"}
CheckAvailable --> |No| NotAvailable["Return 400"]
CheckAvailable --> |Yes| LookupKey["Lookup by (user_id, menu_item_id)"]
LookupKey --> Exists{"Row exists?"}
Exists --> |Yes| Increment["Increment quantity"]
Exists --> |No| Create["Create CartItem"]
Increment --> Done(["Return updated item"])
Create --> Done
ReturnError --> End(["Exit"])
NotFound --> End
NotAvailable --> End
```

**Diagram sources**
- [cart.js:40-70](file://biryanibox-backend/routes/cart.js#L40-L70)

**Section sources**
- [schema.prisma:290-304](file://biryanibox-backend/prisma/schema.prisma#L290-L304)
- [cart.js:21-70](file://biryanibox-backend/routes/cart.js#L21-L70)
- [cart.js:72-113](file://biryanibox-backend/routes/cart.js#L72-L113)

### Address
- Purpose: Stores structured customer addresses with optional legacy denormalization.
- Key fields:
  - id: Primary key.
  - user_id: Foreign key to User.
  - label: Optional friendly name.
  - street, city, state, pincode: Structured address components.
  - address_line: Legacy denormalized full line built from structured fields.
  - type: Default "home".
  - is_default: Boolean flag indicating the default address.
  - created_at: Timestamp.
- Constraints and behavior:
  - Cascade delete on User removes all addresses when the owner is deleted.
  - Index on user_id optimizes per-user queries.
  - Default address management:
    - Creating or updating an address recomputes address_line from structured fields, falling back to client-provided value or "N/A".
    - Setting is_default clears other defaults for the same user before marking the new one.
    - Dedicated PATCH endpoint toggles default safely.

```mermaid
classDiagram
class Address {
+string id
+string user_id
+string label
+string street
+string city
+string state
+string pincode
+string address_line
+string type
+boolean is_default
+datetime created_at
}
class User {
+string id
}
Address --> User : "belongsTo"
```

**Diagram sources**
- [schema.prisma:306-330](file://biryanibox-backend/prisma/schema.prisma#L306-L330)

```mermaid
flowchart TD
Start(["POST /api/addresses"]) --> PickFields["Pick whitelisted fields"]
PickFields --> BuildLine["Build address_line from structured fields"]
BuildLine --> IsDefault{"is_default set?"}
IsDefault --> |Yes| ClearDefaults["Clear other defaults for user"]
IsDefault --> |No| CreateAddr["Create Address"]
ClearDefaults --> CreateAddr
CreateAddr --> Done(["Return created address"])
```

**Diagram sources**
- [addresses.js:19-56](file://biryanibox-backend/routes/addresses.js#L19-L56)

**Section sources**
- [schema.prisma:306-330](file://biryanibox-backend/prisma/schema.prisma#L306-L330)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [migrate-mongo.js:210-229](file://biryanibox-backend/scripts/archive/migrate-mongo.js#L210-L229)

### Delivery
- Purpose: Tracks delivery lifecycle for each order, including driver assignment, dispatch gating, status transitions, and live location.
- Key fields:
  - id: Primary key.
  - order_id: Unique foreign key to Order; one delivery per order.
  - driver_id: Nullable foreign key to User (rider).
  - customer_id: Nullable foreign key to User (customer).
  - customer_name, customer_email, phone, delivery_address, delivery_notes, knock_bell: Delivery details.
  - status: String enum-like values: pending, assigned, picked_up, in_transit, delivered, paid, failed.
  - rejected_by: Array of driver ids who skipped this delivery.
  - distance_km, estimated_mins, current_location, rider_lat, rider_lng, last_location_at: Location and timing.
  - waiter_dispatched, dispatched_at, dispatched_by: Dispatch gate and audit.
  - order_placed_at, accepted_at, assigned_at, picked_up_at, in_transit_at, delivered_at, paid_at: Lifecycle timestamps.
  - createdAt, updatedAt: Mongoose-style timestamps.
- Constraints and behavior:
  - Unique constraint on order_id ensures exactly one delivery per order.
  - Cascade delete on Order removes the delivery; SetNull on User relations preserves history.
  - Status transitions enforced by route:
    - Accepting a pending delivery assigns a driver and sets assigned_at.
    - Dispatch requires status "assigned"; sets waiter_dispatched and notifies the driver.
    - Pickup requires waiter_dispatched; sets picked_up_at.
    - In-transit sets in_transit_at.
    - Delivered sets delivered_at and syncs Order status.
    - Paid sets paid_at and completes the flow.
  - Real-time location updates via dedicated patch endpoint; coordinates stored and timestamped.
  - Indices on status and driver_id optimize queue and dashboard queries.

```mermaid
stateDiagram-v2
[*] --> pending
pending --> assigned : "driver accepts"
assigned --> assigned : "waiter dispatches"
assigned --> picked_up : "dispatch gate passed"
picked_up --> in_transit : "on the way"
in_transit --> delivered : "arrives"
delivered --> paid : "payment collected"
pending --> failed : "failure"
assigned --> failed : "failure"
picked_up --> failed : "failure"
in_transit --> failed : "failure"
delivered --> failed : "failure"
```

**Diagram sources**
- [deliveries.js:295-358](file://biryanibox-backend/routes/deliveries.js#L295-L358)

```mermaid
sequenceDiagram
participant Rider as "Rider App"
participant Deliveries as "deliveries.js"
participant DB as "PostgreSQL"
participant Orders as "orders.js"
Rider->>Deliveries : POST / : id/accept
Deliveries->>DB : UpdateMany where status=pending
DB-->>Deliveries : claimed.count
Deliveries-->>Rider : assigned delivery
Deliveries->>Orders : Notify staff
Orders-->>Deliveries : Staff notified
Rider->>Deliveries : PATCH / : id/dispatch
Deliveries->>DB : Set waiter_dispatched + timestamps
Deliveries->>Orders : Update Order.status = dispatched
Deliveries-->>Rider : Dispatched confirmation
```

**Diagram sources**
- [deliveries.js:199-227](file://biryanibox-backend/routes/deliveries.js#L199-L227)
- [deliveries.js:256-293](file://biryanibox-backend/routes/deliveries.js#L256-L293)
- [orders.js:1025-1046](file://biryanibox-backend/routes/orders.js#L1025-L1046)

**Section sources**
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [orders.js:1025-1046](file://biryanibox-backend/routes/orders.js#L1025-L1046)
- [migrate-mongo.js:264-307](file://biryanibox-backend/scripts/archive/migrate-mongo.js#L264-L307)

### Ingredient
- Purpose: Tracks inventory items with stock levels, thresholds, costs, categories, suppliers, and expiry dates.
- Key fields:
  - id: Primary key.
  - name: Ingredient name.
  - unit: Unit of measure.
  - stock: Current stock level.
  - min_stock: Reorder threshold.
  - unit_cost: Cost per unit.
  - category: Category grouping.
  - date_added, expiry_date: Dates for lifecycle and freshness.
  - supplier: Supplier name.
  - notes: Free-form notes.
  - created_at, updatedAt: Timestamps.
- Constraints and behavior:
  - No explicit unique index on name; import logic resolves existing rows by name and updates by id.
  - Stock updates exposed via PATCH endpoint; numeric casting applied.
  - Reorder forecast endpoint computes needsReorder based on stock < min_stock.
  - Delete cascades to MenuRecipe rows, aligning with historical behavior.

```mermaid
classDiagram
class Ingredient {
+string id
+string name
+string unit
+float stock
+float min_stock
+float unit_cost
+string category
+datetime date_added
+datetime expiry_date
+string supplier
+string notes
+datetime created_at
+datetime updatedAt
}
```

**Diagram sources**
- [schema.prisma:344-368](file://biryanibox-backend/prisma/schema.prisma#L344-L368)

**Section sources**
- [schema.prisma:344-368](file://biryanibox-backend/prisma/schema.prisma#L344-L368)
- [ingredients.js:1-161](file://biryanibox-backend/routes/ingredients.js#L1-L161)
- [migrate-mongo.js:231-250](file://biryanibox-backend/scripts/archive/migrate-mongo.js#L231-L250)

### MenuRecipe
- Purpose: Junction table linking MenuItem to Ingredient with per-serving quantity.
- Key fields:
  - id: Primary key.
  - menu_item_id: Foreign key to MenuItem.
  - ingredient_id: Foreign key to Ingredient.
  - qty_per_serving: Quantity of ingredient per serving.
- Constraints and behavior:
  - Unique constraint on (menu_item_id, ingredient_id) prevents duplicate ingredient lines per menu item.
  - Cascade delete on both MenuItem and Ingredient removes related recipe rows.
  - Route supports:
    - Listing recipes for a menu item.
    - Creating multiple recipe rows atomically using createMany with skipDuplicates.
    - Replacing all recipe rows for a menu item within a transaction.
    - Deleting all recipe rows for a menu item.

```mermaid
classDiagram
class MenuRecipe {
+string id
+string menu_item_id
+string ingredient_id
+float qty_per_serving
}
class MenuItem {
+string id
}
class Ingredient {
+string id
}
MenuRecipe --> MenuItem : "belongsTo"
MenuRecipe --> Ingredient : "belongsTo"
```

**Diagram sources**
- [schema.prisma:370-383](file://biryanibox-backend/prisma/schema.prisma#L370-L383)

```mermaid
flowchart TD
Start(["PUT /api/recipes/:menuItemId"]) --> BuildRows["Build recipe rows"]
BuildRows --> Transaction["Start transaction"]
Transaction --> DeleteOld["Delete existing rows for menu item"]
DeleteOld --> InsertNew["Insert new rows with skipDuplicates"]
InsertNew --> Commit["Commit transaction"]
Commit --> List["List updated recipes"]
List --> Done(["Return recipes"])
```

**Diagram sources**
- [recipes.js:59-72](file://biryanibox-backend/routes/recipes.js#L59-L72)

**Section sources**
- [schema.prisma:370-383](file://biryanibox-backend/prisma/schema.prisma#L370-L383)
- [recipes.js:1-83](file://biryanibox-backend/routes/recipes.js#L1-L83)
- [migrate-mongo.js:252-261](file://biryanibox-backend/scripts/archive/migrate-mongo.js#L252-L261)

## Dependency Analysis
- CartItem depends on User and MenuItem; cascade deletes keep the cart consistent.
- Address depends on User; cascade deletes remove stale addresses.
- Delivery depends on Order and User; unique order_id ties it to exactly one order.
- MenuRecipe depends on MenuItem and Ingredient; unique pair prevents duplicates.
- Checkout consumes MenuRecipe to decrement Ingredient stock inside a transaction, ensuring atomicity between order creation and inventory deduction.

```mermaid
graph LR
User --> CartItem
MenuItem --> CartItem
User --> Address
Order --> Delivery
User --> Delivery
MenuItem --> MenuRecipe
Ingredient --> MenuRecipe
MenuItem --> Checkout
Ingredient --> Checkout
MenuRecipe --> Checkout
```

**Diagram sources**
- [schema.prisma:290-442](file://biryanibox-backend/prisma/schema.prisma#L290-L442)
- [checkout.js:228-264](file://biryanibox-backend/routes/checkout.js#L228-L264)

**Section sources**
- [schema.prisma:290-442](file://biryanibox-backend/prisma/schema.prisma#L290-L442)
- [checkout.js:228-264](file://biryanibox-backend/routes/checkout.js#L228-L264)

## Performance Considerations
- Indexes:
  - Address.user_id: Optimizes per-user address queries.
  - Delivery.status and Delivery.driver_id: Optimize queue and dashboard filtering.
  - MenuItem.category and MenuItem.name: Supports sorted menu listings.
  - Order.customer_id, Order.status, Order.created_at: Support common order queries.
- Transactions:
  - Checkout wraps order creation and ingredient stock decrements in a transaction to prevent partial updates.
- Bulk operations:
  - Recipes use createMany with skipDuplicates to handle insert races efficiently.
  - Replace operation uses a transaction to atomically delete and re-insert recipe rows.
- Query shaping:
  - Routes select only needed fields (e.g., ORDER_SUMMARY, DRIVER_SUMMARY) to reduce payload size.
- Denormalization:
  - Address.address_line avoids repeated concatenation at read time.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Duplicate cart items:
  - Symptom: Attempting to add the same menu item twice.
  - Resolution: The unique constraint on (user_id, menu_item_id) causes the route to increment quantity instead of creating a duplicate.
- Missing menu item in cart:
  - Symptom: Adding a cart item returns 404.
  - Resolution: Ensure the menu item exists and is available; the route checks availability before insertion.
- Default address conflicts:
  - Symptom: Multiple default addresses for a user.
  - Resolution: Creating or updating an address with is_default clears other defaults for the same user.
- Delivery pickup blocked:
  - Symptom: Driver cannot pick up because dispatcher has not acted.
  - Resolution: Waiter/manager must dispatch the delivery first; the route enforces the dispatch gate.
- Ingredient stock mismatch after checkout:
  - Symptom: Stock not decremented after order placed.
  - Resolution: Verify the transaction succeeded; stock deduction occurs inside the same transaction as order creation.

**Section sources**
- [cart.js:40-70](file://biryanibox-backend/routes/cart.js#L40-L70)
- [addresses.js:37-71](file://biryanibox-backend/routes/addresses.js#L37-L71)
- [deliveries.js:295-358](file://biryanibox-backend/routes/deliveries.js#L295-L358)
- [checkout.js:228-264](file://biryanibox-backend/routes/checkout.js#L228-L264)

## Conclusion
The commerce models provide a robust foundation for cart management, address handling, delivery workflows, inventory control, and recipe composition. Relational constraints ensure data integrity, while route-level validations and transactions preserve business correctness. Strategic indexing and query shaping improve performance across high-frequency operations such as listing, filtering, and checkout processing.

[No sources needed since this section summarizes without analyzing specific files]