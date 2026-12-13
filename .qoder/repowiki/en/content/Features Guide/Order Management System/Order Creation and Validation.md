# Order Creation and Validation

<cite>
**Referenced Files in This Document**
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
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
This document explains the complete order creation and validation flow from cart to database for Biryani Box. It covers input validation, order types, automatic waiter assignment, dynamic delivery pricing, discount application, inventory deduction, ingredient stock updates, guest ordering via QR codes, and authenticated customer checkout. The goal is to make the end-to-end process understandable for both technical and non-technical readers while providing precise references to the source files that implement each behavior.

## Project Structure
The order creation path spans three main layers:
- Frontend checkout UI and API client
- Backend routes handling cart, checkout, orders, and pricing
- Database schema defining orders, items, ingredients, recipes, tables, and related entities

```mermaid
graph TB
subgraph "Frontend"
Checkout["Checkout.jsx"]
CartCtx["CartContext.jsx"]
ApiClient["api.js"]
TableQR["TableQR.jsx"]
end
subgraph "Backend"
CartRoute["routes/cart.js"]
CheckoutRoute["routes/checkout.js"]
OrdersRoute["routes/orders.js"]
PricingSvc["services/deliveryPricingService.js"]
end
subgraph "Database"
Schema["prisma/schema.prisma"]
end
Checkout --> ApiClient
CartCtx --> ApiClient
TableQR --> Checkout
ApiClient --> CartRoute
ApiClient --> CheckoutRoute
ApiClient --> OrdersRoute
CheckoutRoute --> PricingSvc
OrdersRoute --> PricingSvc
OrdersRoute --> Schema
CheckoutRoute --> Schema
CartRoute --> Schema
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [CartContext.jsx:63-147](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L147)
- [api.js:110-166](file://biryanibox-frontend/src/services/api.js#L110-L166)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [schema.prisma:185-288](file://biryanibox-backend/prisma/schema.prisma#L185-L288)

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [TableQR.jsx:1-211](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L211)

## Core Components
- Cart management: adds, updates, removes, and clears items; persists per-user or per-table sessions.
- Checkout route: validates cart, applies gift cards and reward coupons, computes dynamic delivery fee, checks stock, creates order atomically, deducts ingredients, awards loyalty points, and returns a summary.
- Orders route: shared POST handler for authenticated customers/staff and public guest orders; validates contact details, menu items, table assignment, resolves waiter, calculates totals, persists order and items, deducts ingredients, notifies kitchen and staff, and marks dine-in tables occupied.
- Delivery pricing service: calculates distance, time, base and distance charges, peak/late-night surcharges, surge multiplier, small-order fee, free-delivery threshold, and final delivery fee.
- Prisma schema: defines Order, OrderItem, MenuItem, CartItem, Ingredient, MenuRecipe, RestaurantTable, Delivery, GiftCard, LoyaltyTransaction, and related relations.

Key responsibilities:
- Input validation: items, contact fields, table number, delivery address, order type constraints.
- Automatic waiter assignment: by table label or numeric match; fallback to waiter with no assigned tables for delivery/pickup/takeaway.
- Dynamic pricing: Google Distance Matrix when available; otherwise Haversine estimate with road factor.
- Discounts: gift card balance applied first, then reward coupon capped at remaining subtotal.
- Inventory: recipe-based ingredient decrement on successful order creation.
- Notifications: chefs, managers, owners, waiters, and riders depending on order type and status transitions.

**Section sources**
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [schema.prisma:185-288](file://biryanibox-backend/prisma/schema.prisma#L185-L288)

## Architecture Overview
The order creation architecture supports two primary flows:
- Authenticated checkout: user selects order type, optionally applies gift card and reward coupon, enters delivery address if needed, and submits. The backend validates, prices, stocks, and persists the order atomically.
- Guest QR ordering: a guest scans a table QR, lands on the storefront with the table pre-selected, fills contact details, and submits without an account. The backend enforces stricter rules (must be dine-in from a real table), auto-assigns waiter, and persists the order.

```mermaid
sequenceDiagram
participant User as "Customer / Guest"
participant Frontend as "Checkout.jsx"
participant Client as "api.js"
participant CheckoutRoute as "routes/checkout.js"
participant OrdersRoute as "routes/orders.js"
participant Pricing as "deliveryPricingService.js"
participant DB as "Prisma schema"
Note over User,Frontend : "Guest scans Table QR -> storefront with table set"
User->>Frontend : "Select items, choose order type, fill contact/address"
Frontend->>Client : "POST /checkout or POST /orders/guest"
alt Authenticated checkout
Client->>CheckoutRoute : "POST /checkout"
CheckoutRoute->>DB : "Validate cart, gift card, stock"
CheckoutRoute->>Pricing : "calculateDeliveryPrice(address, subtotal)"
Pricing-->>CheckoutRoute : "deliveryFee, distanceKm, breakdown"
CheckoutRoute->>DB : "Create order + items, deduct ingredients, award points"
CheckoutRoute-->>Frontend : "Order, delivery record, discount summary"
else Guest QR ordering
Client->>OrdersRoute : "POST /orders/guest"
OrdersRoute->>DB : "Validate contact, items, table existence"
OrdersRoute->>Pricing : "calculateDeliveryPrice(address, subtotal) if delivery"
Pricing-->>OrdersRoute : "deliveryFee, distanceKm, breakdown"
OrdersRoute->>DB : "Create order + items, deduct ingredients, notify kitchen"
OrdersRoute-->>Frontend : "Created order with items"
end
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [api.js:110-166](file://biryanibox-frontend/src/services/api.js#L110-L166)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [schema.prisma:185-288](file://biryanibox-backend/prisma/schema.prisma#L185-L288)

## Detailed Component Analysis

### Order Types and Validation Rules
Order types supported:
- Dine-in: requires a valid table number; table marked occupied immediately after order creation; waiter auto-assigned based on table.
- Delivery: requires a delivery address; dynamic delivery fee computed; rider notifications; delivery record created later during cooking start.
- Pickup/Takeaway: treated similarly; no delivery address required; special handling for pickup extra items; notified to the “no-table” waiter.

Validation highlights:
- Items must exist and be available; stale or unavailable items return specific errors.
- Contact name and phone are mandatory for guests and authenticated customers; email optional but validated if provided.
- Delivery address required for delivery orders; out-of-range addresses rejected by pricing service.
- Guests may only place dine-in orders from a real table; other order types require authentication.

```mermaid
flowchart TD
Start(["Order Creation Entry"]) --> ValidateItems["Validate menu items<br/>exist and available"]
ValidateItems --> ItemsValid{"All items valid?"}
ItemsValid --> |No| ReturnItemError["Return item error<br/>MENU_ITEM_NOT_FOUND or MENU_ITEM_UNAVAILABLE"]
ItemsValid --> |Yes| ValidateContact["Validate contact fields<br/>name + phone required"]
ValidateContact --> ContactValid{"Contact valid?"}
ContactValid --> |No| ReturnContactError["Return contact error"]
ContactValid --> |Yes| ResolveType["Resolve order type<br/>dine-in | delivery | pickup | takeaway"]
ResolveType --> TypeCheck{"Is delivery?"}
TypeCheck --> |Yes| AddressRequired["Require delivery address"]
AddressRequired --> AddressValid{"Address present?"}
AddressValid --> |No| ReturnAddressError["Return address error"]
AddressValid --> |Yes| PriceDelivery["Call pricing service"]
TypeCheck --> |No| SkipPrice["Skip delivery pricing"]
SkipPrice --> GuestCheck{"Guest?"}
PriceDelivery --> GuestCheck
GuestCheck --> |Yes & not dine-in| ReturnGuestError["Reject: scan table QR for dine-in"]
GuestCheck --> |No| AssignWaiter["Auto-assign waiter by table"]
AssignWaiter --> PersistOrder["Persist order + items"]
PersistOrder --> DeductStock["Deduct ingredients via recipes"]
DeductStock --> Notify["Notify kitchen, managers, waiters, riders"]
Notify --> Done(["Order Created"])
```

**Diagram sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

**Section sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)

### Automatic Waiter Assignment Logic
Waiter assignment rules:
- If a table number is present and resolvable, the waiter linked to that table is used.
- If no waiter is resolved and the actor is a waiter, assign the acting waiter.
- For takeaway/delivery/pickup, the “no-table” waiter is selected among active waiters who have no assigned tables.

Label and numeric matching:
- Supports labels like “Table 7” and numeric values like “7”.
- Resolves to the numeric table number for consistency across queries.

```mermaid
flowchart TD
A["Start waiter resolution"] --> HasTable{"Has table_number?"}
HasTable --> |No| IsTakeaway{"order_type is takeaway/delivery/pickup?"}
IsTakeaway --> |Yes| FindNoTableWaiter["Find waiter with no assigned tables"]
IsTakeaway --> |No| None["No waiter assigned"]
HasTable --> |Yes| ResolveNum["Parse numeric table number"]
ResolveNum --> LookupTable["Lookup restaurant table by number"]
LookupTable --> Found{"Table found?"}
Found --> |Yes| UseTableWaiter["Use table.waiter_id"]
Found --> |No| FallbackNumeric["Fallback to numeric match"]
FallbackNumeric --> UseTableWaiter
UseTableWaiter --> End(["Assigned waiter"])
FindNoTableWaiter --> End
None --> End
```

**Diagram sources**
- [orders.js:46-81](file://biryanibox-backend/routes/orders.js#L46-L81)
- [orders.js:631-665](file://biryanibox-backend/routes/orders.js#L631-L665)

**Section sources**
- [orders.js:46-81](file://biryanibox-backend/routes/orders.js#L46-L81)
- [orders.js:631-665](file://biryanibox-backend/routes/orders.js#L631-L665)

### Dynamic Delivery Fee Calculation
The pricing engine:
- Attempts Google Distance Matrix using configured origin coordinates; falls back to Haversine straight-line distance multiplied by a 1.25 road factor.
- Applies base price, per-kilometer charge beyond base kilometers, peak hour surcharge, late night surcharge, surge multiplier, and small-order fee.
- Honors free delivery threshold; returns breakdown including source (“google” or “estimated”).

Inputs:
- Destination string or lat/lng object.
- Order subtotal used for small-order and free-delivery logic.

Outputs:
- Delivery fee, distance, duration, free delivery flag, and detailed breakdown.

```mermaid
flowchart TD
PStart["calculateDeliveryPrice(destination, orderValue)"] --> GetConfig["Load pricing config"]
GetConfig --> DestStr["Build destination string"]
DestStr --> TryGoogle["Try Google Distance Matrix"]
TryGoogle --> GoogleOK{"Google OK?"}
GoogleOK --> |Yes| UseGoogle["Use google distance/duration"]
GoogleOK --> |No| HasLatLng{"Has lat/lng?"}
HasLatLng --> |Yes| Haversine["Haversine * 1.25 road factor"]
HasLatLng --> |No| DefaultEst["Default ~5 km / ~25 mins"]
UseGoogle --> CapCheck{"distance > max_delivery_km?"}
Haversine --> CapCheck
DefaultEst --> CapCheck
CapCheck --> |Yes| Reject["Return error with distance text"]
CapCheck --> |No| ComputeBase["base + distanceCharge"]
ComputeBase --> TimeCharge["Apply peak/late-night surcharge"]
TimeCharge --> Surge["Apply surge multiplier if active"]
Surge --> SmallOrder["Add small-order fee if below threshold"]
SmallOrder --> FreeCheck{"orderValue >= free_delivery_threshold?"}
FreeCheck --> |Yes| Free["deliveryFee = 0"]
FreeCheck --> |No| Charge["deliveryFee = round(rawFee + smallOrderFee)"]
Free --> Return["Return {deliveryFee, distance, duration, breakdown}"]
Charge --> Return
```

**Diagram sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

**Section sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

### Discount Application: Coupons and Gift Cards
Discount rules:
- Gift card balance is deducted before reward coupon so the coupon applies to the reduced amount.
- Reward coupon discount is clamped to zero minimum and cannot exceed the remaining subtotal after gift card usage.
- Payment method is set to mixed when both gift card and coupon are used; otherwise gift_card or cash/card based on selection.

Checkout vs guest flow:
- Authenticated checkout uses gift card code and reward coupon fields; backend validates gift card status and expiry, then computes final total.
- Guest flow does not apply gift cards or coupons; discounts are ignored for non-customer roles.

```mermaid
flowchart TD
DStart["Compute discounts"] --> GiftCard{"gift_card_code provided?"}
GiftCard --> |Yes| ValidateGC["Validate active gift card and expiry"]
ValidateGC --> GCUsed["giftCardUsed = min(balance, subtotal)"]
GiftCard --> |No| AfterGC["afterGiftCard = subtotal"]
GCUsed --> AfterGC
AfterGC --> Coupon["couponDiscount = clamp(0, rawCouponDiscount, afterGiftCard)"]
Coupon --> FinalTotal["finalTotal = max(0, subtotal - giftCardUsed - couponDiscount + deliveryFee)"]
FinalTotal --> PaymentMethod{"Both gift card and coupon?"}
PaymentMethod --> |Yes| Mixed["payment_method = 'mixed'"]
PaymentMethod --> |No| Single["payment_method = 'gift_card' or selected method"]
Mixed --> Done(["Final total and payment method set"])
Single --> Done
```

**Diagram sources**
- [checkout.js:114-176](file://biryanibox-backend/routes/checkout.js#L114-L176)
- [orders.js:621-630](file://biryanibox-backend/routes/orders.js#L621-L630)

**Section sources**
- [checkout.js:114-176](file://biryanibox-backend/routes/checkout.js#L114-L176)
- [orders.js:621-630](file://biryanibox-backend/routes/orders.js#L621-L630)

### Inventory Deduction and Ingredient Stock Updates
Ingredient deduction:
- For each ordered item, fetch all associated recipes and decrement ingredient stock by qty_per_serving × quantity.
- In authenticated checkout, this occurs inside a transaction alongside order creation and item insertion to ensure atomicity.
- In guest/order creation route, ingredient decrements run after order persistence; failures here do not roll back the order row.

Stock validation:
- Checkout validates sufficient stock before creating the order; insufficient stock returns an error.
- Menu item availability is checked; unavailable items block checkout.

```mermaid
flowchart TD
SStart["Inventory update"] --> LoadRecipes["Load menu recipes for each item"]
LoadRecipes --> LoopIngredients["For each recipe"]
LoopIngredients --> Decrement["Decrement ingredient.stock by qty_per_serving × quantity"]
Decrement --> NextRecipe{"More recipes?"}
NextRecipe --> |Yes| LoopIngredients
NextRecipe --> |No| SEnd(["Stock updated"])
```

**Diagram sources**
- [checkout.js:159-170](file://biryanibox-backend/routes/checkout.js#L159-L170)
- [checkout.js:233-244](file://biryanibox-backend/routes/checkout.js#L233-L244)
- [orders.js:715-726](file://biryanibox-backend/routes/orders.js#L715-L726)

**Section sources**
- [checkout.js:159-170](file://biryanibox-backend/routes/checkout.js#L159-L170)
- [checkout.js:233-244](file://biryanibox-backend/routes/checkout.js#L233-L244)
- [orders.js:715-726](file://biryanibox-backend/routes/orders.js#L715-L726)

### Guest Ordering via QR Codes
Guest flow:
- Table QR generates a URL with the table parameter; scanning opens the storefront with the table pre-selected.
- Guest orders must be dine-in and reference a real table; otherwise they are rejected.
- Contact name and phone are required; email optional.
- Waiter auto-assignment follows table lookup; dine-in table is marked occupied immediately.

```mermaid
sequenceDiagram
participant Guest as "Guest"
participant QR as "TableQR.jsx"
participant Storefront as "Storefront"
participant OrdersRoute as "routes/orders.js"
participant DB as "Prisma schema"
QR->>Storefront : "Open URL with ?table=<label>"
Storefront->>OrdersRoute : "POST /orders/guest {items, table_number, contact}"
OrdersRoute->>DB : "Validate table exists and is real"
OrdersRoute->>DB : "Create order + items, mark table occupied"
OrdersRoute-->>Storefront : "Order created"
```

**Diagram sources**
- [TableQR.jsx:15-25](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L25)
- [orders.js:518-560](file://biryanibox-backend/routes/orders.js#L518-L560)
- [orders.js:644-661](file://biryanibox-backend/routes/orders.js#L644-L661)
- [orders.js:759-762](file://biryanibox-backend/routes/orders.js#L759-L762)

**Section sources**
- [TableQR.jsx:15-25](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L25)
- [orders.js:518-560](file://biryanibox-backend/routes/orders.js#L518-L560)
- [orders.js:644-661](file://biryanibox-backend/routes/orders.js#L644-L661)
- [orders.js:759-762](file://biryanibox-backend/routes/orders.js#L759-L762)

### Authenticated Customer Ordering Flow
Authenticated flow:
- Cart is loaded from the database; items are validated for availability and stock.
- Gift card and reward coupon are applied; dynamic delivery fee is calculated for delivery orders.
- Order and items are created atomically within a transaction; ingredients are decremented; loyalty points awarded; cart cleared.
- Delivery records are created for delivery orders; notifications sent to relevant roles.

```mermaid
sequenceDiagram
participant Customer as "Customer"
participant CheckoutUI as "Checkout.jsx"
participant CheckoutRoute as "routes/checkout.js"
participant Pricing as "deliveryPricingService.js"
participant DB as "Prisma schema"
CheckoutUI->>CheckoutRoute : "POST /checkout {order_type, delivery_address, gift_card_code, coupon_discount}"
CheckoutRoute->>DB : "Load cart, validate items and stock"
CheckoutRoute->>Pricing : "calculateDeliveryPrice(address, subtotal)"
Pricing-->>CheckoutRoute : "deliveryFee, distanceKm"
CheckoutRoute->>DB : "Transaction : create order + items, deduct ingredients, award points"
CheckoutRoute->>DB : "Update gift card balance and create transaction"
CheckoutRoute-->>CheckoutUI : "Order, delivery record, discount summary"
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [schema.prisma:185-288](file://biryanibox-backend/prisma/schema.prisma#L185-L288)

**Section sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)

### API Examples: Requests and Responses
- Create order (authenticated):
  - Request: POST /checkout with order_type, delivery_address (if delivery), gift_card_code, coupon_discount, payment_method.
  - Response: success, order data, delivery record (for delivery), discount summary, loyalty points earned.
- Create order (guest):
  - Request: POST /orders/guest with items, table_number, order_type, customer_name, customer_phone, customer_email, spiceness, delivery_address (if delivery).
  - Response: success, created order with items.
- Delivery pricing:
  - Request: POST /delivery-pricing/calculate with destination and orderValue.
  - Response: distance, duration, deliveryFee, freeDelivery, breakdown.

These examples reflect the payloads and responses implemented in the frontend API client and backend routes.

**Section sources**
- [api.js:110-166](file://biryanibox-frontend/src/services/api.js#L110-L166)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

### Validation Error Handling
Common validation errors:
- Empty cart or missing items: returns a clear message.
- Stale or unavailable menu items: returns specific codes such as MENU_ITEM_NOT_FOUND and MENU_ITEM_UNAVAILABLE.
- Missing contact details: full name and phone required for guests and customers; invalid email format rejected.
- Missing delivery address for delivery orders: rejected with a descriptive message.
- Out-of-range delivery location: pricing service returns an error with distance text.
- Insufficient stock: checkout validates and rejects with ingredient name.

Error propagation:
- Frontend wraps network errors and carries machine-readable codes where available.
- Backend returns structured JSON with success flag, message, and optional code/data for specific failures.

**Section sources**
- [orders.js:547-591](file://biryanibox-backend/routes/orders.js#L547-L591)
- [orders.js:602-619](file://biryanibox-backend/routes/orders.js#L602-L619)
- [checkout.js:21-50](file://biryanibox-backend/routes/checkout.js#L21-L50)
- [checkout.js:98-109](file://biryanibox-backend/routes/checkout.js#L98-L109)
- [checkout.js:159-170](file://biryanibox-backend/routes/checkout.js#L159-L170)
- [api.js:55-68](file://biryanibox-frontend/src/services/api.js#L55-L68)

## Dependency Analysis
Component dependencies:
- Frontend Checkout depends on api.js for checkout, orders, and delivery pricing endpoints.
- Backend checkout route depends on cart route patterns and pricing service; it also writes to Order, OrderItem, Ingredient, MenuRecipe, GiftCard, LoyaltyTransaction, and Delivery.
- Orders route depends on pricing service, notification utilities, and Prisma models for orders, items, ingredients, recipes, tables, users, and deliveries.
- Pricing service depends on Prisma for delivery pricing configuration and optional Google Maps API.

```mermaid
graph LR
CheckoutJSX["Checkout.jsx"] --> ApiJS["api.js"]
ApiJS --> CheckoutRoute["routes/checkout.js"]
ApiJS --> OrdersRoute["routes/orders.js"]
ApiJS --> PricingAPI["deliveryPricingService.js"]
CheckoutRoute --> PricingAPI
OrdersRoute --> PricingAPI
CheckoutRoute --> Schema["prisma/schema.prisma"]
OrdersRoute --> Schema
PricingAPI --> Schema
```

**Diagram sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [orders.js:1-1249](file://biryanibox-backend/routes/orders.js#L1-L1249)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [schema.prisma:1-1048](file://biryanibox-backend/prisma/schema.prisma#L1-L1048)

## Performance Considerations
- Batch fetching: orders list and history batch-fetch delivery records and items to reduce N+1 queries.
- Transactional safety: authenticated checkout performs order creation, item insertion, ingredient deduction, and loyalty updates within a single transaction.
- Pricing fallback: when Google API is unavailable, the service falls back to estimated distances to avoid blocking checkout.
- Cart deduplication: cart operations use unique constraints to prevent duplicate rows and minimize redundant updates.
- Notification efficiency: notifications are sent in batches to multiple roles to reduce overhead.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Cart empty at checkout: ensure items were added and persisted; check for 401/403 handling in the API client.
- Stale menu items: remove lines reported by the server; the frontend exposes removeLines to drop dead items.
- Delivery fee calculation fails: verify destination string length and formatting; check environment variables for Google Maps API key; fall back to estimated pricing.
- Gift card expired or invalid: confirm status and expiry_date; backend updates status to expired when applicable.
- Insufficient stock: review ingredient stock levels and recipe quantities; adjust menu item availability or restock ingredients.
- Guest order rejected: ensure table_number corresponds to a real table and order_type is dine-in.

**Section sources**
- [api.js:55-68](file://biryanibox-frontend/src/services/api.js#L55-L68)
- [CartContext.jsx:132-141](file://biryanibox-frontend/src/context/CartContext.jsx#L132-L141)
- [checkout.js:114-176](file://biryanibox-backend/routes/checkout.js#L114-L176)
- [orders.js:547-591](file://biryanibox-backend/routes/orders.js#L547-L591)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)

## Conclusion
The order creation and validation system integrates cart management, robust input validation, dynamic delivery pricing, flexible discount application, and reliable inventory updates. It supports both authenticated customers and guests via QR codes, with automatic waiter assignment and comprehensive notifications. The architecture ensures data integrity through transactions and provides clear error handling to guide users and operators toward quick resolution.

[No sources needed since this section summarizes without analyzing specific files]