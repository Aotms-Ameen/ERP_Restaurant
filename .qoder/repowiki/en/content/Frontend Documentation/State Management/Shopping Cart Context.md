# Shopping Cart Context

<cite>
**Referenced Files in This Document**
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [DemoDataContext.jsx](file://biryanibox-frontend/src/context/DemoDataContext.jsx)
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
This document explains the shopping cart state management system built around `CartContext`. It covers:
- Adding, removing, updating quantities, and calculating totals
- Dual cart behavior for customer accounts and table-based QR ordering
- Persistence to `localStorage` across sessions
- Synchronization with the backend cart API
- Validation and error handling during checkout
- Integration points in menu components, checkout flow, and real-time order tracking
- Performance tips for large carts and debugging strategies

## Project Structure
The cart logic lives primarily in the frontend context layer and is consumed by pages and components:
- `CartContext.jsx` provides cart state, operations, persistence, and server sync
- `useContextHooks.js` exposes a convenient `useCart()` hook
- `Cart.jsx` renders the cart UI, handles validation, rewards, gift cards, and placing orders
- `Checkout.jsx` performs final checkout processing and clears the cart
- `TableQR.jsx` generates table-specific URLs that set the table session
- `api.js` defines the cart endpoints used by the context
- `DemoDataContext.jsx` provides reservation and catering data; it does not manage cart items but shares the same provider pattern

```mermaid
graph TB
A["CartContext.jsx"] --> B["useContextHooks.js"]
A --> C["api.js (cartAPI)"]
D["Cart.jsx"] --> B
E["Checkout.jsx"] --> B
F["TableQR.jsx"] --> G["URL ?table=N"]
G --> A
H["DemoDataContext.jsx"] -. "same provider pattern" .-> A
```

**Diagram sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:152-159](file://biryanibox-frontend/src/services/api.js#L152-L159)
- [Cart.jsx:434-450](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L450)
- [Checkout.jsx:13-20](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L20)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:152-159](file://biryanibox-frontend/src/services/api.js#L152-L159)
- [Cart.jsx:434-450](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L450)
- [Checkout.jsx:13-20](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L20)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Core Components
- CartProvider: Holds cart items per table bucket, persists to `localStorage`, syncs with backend when appropriate, and exposes operations.
- useCart(): Hook that gives components access to `cart`, `total`, `addToCart`, `removeFromCart`, `removeLines`, `clearCart`, `tableNumber`, `setTableNumber`, and `syncing`.
- Cart page: Renders items, validates inputs, applies discounts, places orders, and manages post-order tracking.
- Checkout page: Finalizes payment, calculates delivery fees, applies coupons, and clears the cart after success.
- TableQR: Generates table-scannable URLs that set the table session so guests can order without an account.

Key responsibilities:
- State shape: array of `{ id, _id, name, price, quantity, category, image_url }`
- Active bucket: empty string for online/takeaway, or table number for QR sessions
- Persistence keys: `biryani_box_cart`, `biryani_box_table_carts`, `biryani_box_table`
- Server sync: only for logged-in customers outside table sessions

**Section sources**
- [CartContext.jsx:23-61](file://biryanibox-frontend/src/context/CartContext.jsx#L23-L61)
- [CartContext.jsx:105-156](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [Cart.jsx:434-450](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L450)
- [Checkout.jsx:13-20](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L20)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

## Architecture Overview
The cart uses a dual strategy:
- Local-first: every change updates React state and writes to `localStorage` immediately
- Server-synced: for authenticated customers outside a table session, changes are mirrored to the backend cart API
- Table isolation: each table has its own cart bucket; scanning a different table never mixes items

```mermaid
sequenceDiagram
participant Menu as "Menu Item"
participant Hooks as "useCart()"
participant Provider as "CartProvider"
participant LS as "localStorage"
participant API as "cartAPI"
Menu->>Hooks : addToCart(item)
Hooks->>Provider : call addToCart(item)
Provider->>Provider : update local cart + total
Provider->>LS : persist active bucket
alt Logged-in customer and not table session
Provider->>API : POST /cart/items
API-->>Provider : success or error
opt Error
Provider->>API : GET /cart (refresh)
end
else Guest or table session
Provider-->>Menu : no server call
end
```

**Diagram sources**
- [CartContext.jsx:105-116](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L116)
- [CartContext.jsx:58-61](file://biryanibox-frontend/src/context/CartContext.jsx#L58-L61)
- [api.js:152-159](file://biryanibox-frontend/src/services/api.js#L152-L159)

## Detailed Component Analysis

### CartContext: Operations, Persistence, and Sync
- Add item: merges by id, increments quantity if present, otherwise appends new line
- Remove item: decrements quantity; removes line when quantity reaches zero
- Remove lines: bulk drop by ids; used when server reports stale menu items
- Clear cart: resets current bucket; also calls server clear for non-table sessions
- Total: computed from `price * quantity` sum
- Persistence: writes both the table-bucket map and legacy single-cart key
- Sync: loads from DB on mount and on auth events; skips DB load inside table sessions

```mermaid
flowchart TD
Start(["Operation Entry"]) --> Mode{"Table session or guest?"}
Mode --> |Yes| LocalOnly["Update local state<br/>Persist to localStorage"]
Mode --> |No| AuthCheck{"Customer logged in?"}
AuthCheck --> |No| LocalOnly
AuthCheck --> |Yes| CallAPI["Call cartAPI add/remove/update/clear"]
CallAPI --> Success{"Success?"}
Success --> |Yes| Done(["Done"])
Success --> |No| Refresh["Refresh cart from DB"]
Refresh --> Done
LocalOnly --> Done
```

**Diagram sources**
- [CartContext.jsx:105-147](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L147)
- [CartContext.jsx:63-91](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L91)

**Section sources**
- [CartContext.jsx:5-21](file://biryanibox-frontend/src/context/CartContext.jsx#L5-L21)
- [CartContext.jsx:23-61](file://biryanibox-frontend/src/context/CartContext.jsx#L23-L61)
- [CartContext.jsx:63-91](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L91)
- [CartContext.jsx:105-156](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L156)

### Cart Page: Validation, Discounts, and Order Placement
- Reads cart via `useCart()`, displays items, and allows quantity edits
- Validates contact details, table selection, delivery address, and payment method
- Applies reward coupons, gift card balance, and loyalty tier discount
- Calculates grand total including service fee and dynamic delivery fee
- Places order using either guest or authenticated endpoint
- On success, saves order snapshot, clears cart, and shows tracking options

```mermaid
sequenceDiagram
participant User as "User"
participant CartPage as "Cart.jsx"
participant CartCtx as "CartContext"
participant Orders as "ordersAPI"
participant Gift as "giftCardsAPI"
User->>CartPage : Open Contact Form
CartPage->>CartPage : Validate fields
CartPage->>CartCtx : Snapshot cart items
CartPage->>Orders : createGuest or create(payload)
Orders-->>CartPage : orderId, order_number
CartPage->>Gift : redeem(partial amount)
CartPage->>CartCtx : clearCart()
CartPage-->>User : Show success + Track Order
```

**Diagram sources**
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)
- [Cart.jsx:731-790](file://biryanibox-frontend/src/pages/Cart.jsx#L731-L790)
- [Cart.jsx:790-800](file://biryanibox-frontend/src/pages/Cart.jsx#L790-L800)
- [api.js:111-131](file://biryanibox-frontend/src/services/api.js#L111-L131)

**Section sources**
- [Cart.jsx:434-450](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L450)
- [Cart.jsx:594-605](file://biryanibox-frontend/src/pages/Cart.jsx#L594-L605)
- [Cart.jsx:611-679](file://biryanibox-frontend/src/pages/Cart.jsx#L611-L679)
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)
- [Cart.jsx:731-800](file://biryanibox-frontend/src/pages/Cart.jsx#L731-L800)

### Checkout Page: Finalization and Clearing
- Loads available reward coupons for the user
- Computes subtotal, dynamic delivery fee, coupon discount, and grand total
- Submits checkout payload with payment method, order type, address, notes, and knock preference
- Clears cart on success and navigates back

```mermaid
flowchart TD
Enter(["Open Checkout"]) --> LoadCoupons["Load user coupons"]
LoadCoupons --> Compute["Compute subtotal + delivery fee + coupon discount"]
Compute --> Submit{"Valid?"}
Submit --> |No| ShowError["Show validation error"]
Submit --> |Yes| Place["POST /checkout"]
Place --> Clear["Clear cart"]
Clear --> Success["Show confirmation"]
```

**Diagram sources**
- [Checkout.jsx:46-55](file://biryanibox-frontend/src/pages/Checkout.jsx#L46-L55)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)

**Section sources**
- [Checkout.jsx:13-20](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L20)
- [Checkout.jsx:41-45](file://biryanibox-frontend/src/pages/Checkout.jsx#L41-L45)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)

### Table-Based QR Ordering Flow
- TableQR generates a URL with `?table=N`
- The storefront reads the table parameter and sets the active cart bucket
- Guests can place orders without an account; their cart remains isolated to the scanned table

```mermaid
sequenceDiagram
participant Staff as "Staff Dashboard"
participant QR as "TableQR.jsx"
participant Browser as "Browser"
participant Storefront as "Storefront App"
participant CartCtx as "CartContext"
Staff->>QR : Generate QR for table N
QR-->>Browser : URL "?table=N"
Browser->>Storefront : Open URL
Storefront->>CartCtx : Set tableNumber = N
Note over CartCtx : Active bucket becomes "N"<br/>Items do not mix with other tables
```

**Diagram sources**
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [CartContext.jsx:37-45](file://biryanibox-frontend/src/context/CartContext.jsx#L37-L45)

**Section sources**
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [CartContext.jsx:37-45](file://biryanibox-frontend/src/context/CartContext.jsx#L37-L45)

### DemoDataContext Relationship
- Provides reservations, catering orders, gift cards, deliveries, and order history
- Does not directly manage cart items
- Shares the same provider/hook pattern used elsewhere in the app

**Section sources**
- [DemoDataContext.jsx:1-84](file://biryanibox-frontend/src/context/DemoDataContext.jsx#L1-L84)

## Dependency Analysis
- `CartContext` depends on:
  - `contexts` for `CartContext.Provider`
  - `services/api.js` for `cartAPI`
  - `localStorage` for persistence
- Consumers depend on `useCart()` hook
- Pages depend on `ordersAPI`, `giftCardsAPI`, `deliveryPricingAPI`, and `tablesAPI`

```mermaid
graph LR
CartCtx["CartContext.jsx"] --> API["api.js (cartAPI)"]
CartCtx --> LS["localStorage"]
CartPage["Cart.jsx"] --> CartCtx
CheckoutPage["Checkout.jsx"] --> CartCtx
TableQR["TableQR.jsx"] --> URL["?table=N"]
URL --> CartCtx
```

**Diagram sources**
- [CartContext.jsx:1-4](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L4)
- [api.js:152-159](file://biryanibox-frontend/src/services/api.js#L152-L159)
- [Cart.jsx:434-450](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L450)
- [Checkout.jsx:13-20](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L20)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

**Section sources**
- [CartContext.jsx:1-4](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L4)
- [api.js:152-159](file://biryanibox-frontend/src/services/api.js#L152-L159)
- [Cart.jsx:434-450](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L450)
- [Checkout.jsx:13-20](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L20)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

## Performance Considerations
- Keep cart operations pure and fast:
  - Use functional updates to avoid stale closures
  - Avoid unnecessary re-renders by memoizing derived values where possible
- Large carts:
  - Prefer virtualized lists in UI rendering
  - Debounce heavy calculations like delivery pricing
- Network efficiency:
  - Batch remove operations when dropping multiple stale lines
  - Refresh from DB only on failure paths to minimize requests
- Persistence:
  - Write once per state change; avoid redundant writes
  - Migrate legacy keys gracefully

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Items disappear after refresh:
  - Ensure `localStorage` keys are present and valid JSON
  - Check that `loadCartFromDB` runs after login events
- Stale menu items block checkout:
  - Use `removeLines(ids)` to drop dead lines before retrying
- Table cart mixing with another table:
  - Confirm `tableNumber` is set correctly and buckets are isolated
- Delivery fee not showing:
  - Verify address length and debounce timer
  - Check API response structure for `deliveryFee`

**Section sources**
- [CartContext.jsx:63-91](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L91)
- [CartContext.jsx:132-141](file://biryanibox-frontend/src/context/CartContext.jsx#L132-L141)
- [Cart.jsx:535-556](file://biryanibox-frontend/src/pages/Cart.jsx#L535-L556)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)

## Conclusion
The cart system combines local-first state with selective server synchronization, enabling seamless experiences for both logged-in customers and table guests. It isolates table sessions, persists safely, and integrates cleanly with checkout, rewards, gift cards, and delivery pricing. For robustness, handle stale items, validate inputs early, and keep network calls minimal.

[No sources needed since this section summarizes without analyzing specific files]