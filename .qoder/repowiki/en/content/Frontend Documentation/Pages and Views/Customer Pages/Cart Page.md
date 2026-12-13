# Cart Page

<cite>
**Referenced Files in This Document**
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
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
This document explains the Cart page component and its surrounding cart system. It covers item management, quantity controls, removal, real-time price calculations, persistence with `localStorage` and React context, order summary totals, empty-cart handling, checkout initiation, error handling for invalid quantities and stock availability, authentication requirements, responsive design, and accessibility considerations.

## Project Structure
The cart feature spans three layers:

- Frontend page: `Cart.jsx` renders the cart UI, handles user interactions, and orchestrates checkout.
- Frontend state layer: `CartContext.jsx` provides cart state, persistence, and server synchronization.
- Backend API: `routes/cart.js` validates and persists authenticated customer carts.

```mermaid
graph TB
subgraph "Frontend"
A["Cart.jsx"]
B["CartContext.jsx"]
C["services/api.js"]
end
subgraph "Backend"
D["routes/cart.js"]
end
A --> B
A --> C
B --> C
C --> D
```

**Diagram sources**
- [Cart.jsx:1-10](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L10)
- [CartContext.jsx:1-10](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L10)
- [api.js:37-69](file://biryanibox-frontend/src/services/api.js#L37-L69)
- [cart.js:1-20](file://biryanibox-backend/routes/cart.js#L1-L20)

**Section sources**
- [Cart.jsx:1-10](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L10)
- [CartContext.jsx:1-10](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L10)
- [cart.js:1-20](file://biryanibox-backend/routes/cart.js#L1-L20)

## Core Components
- **Cart page**: Renders items, controls, summaries, delivery/pickup/dine-in options, rewards, gift cards, loyalty discounts, contact form, and order placement.
- **Cart context**: Provides `cart`, `total`, `addToCart`, `removeFromCart`, `removeLines`, `clearCart`, `tableNumber`, and syncs to `localStorage` and backend when applicable.
- **Backend cart routes**: Validate inputs, enforce availability, update or remove lines, and return totals.

Key responsibilities:
- Real-time subtotal and grand total computation.
- Per-table local carts for guests scanning QR codes.
- Authenticated customer cart sync to database.
- Delivery fee calculation with debounced address input.
- Rewards, gift card, and loyalty discount application.
- Contact details validation before placing orders.
- Error handling for stale menu items and invalid inputs.

**Section sources**
- [Cart.jsx:434-516](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L516)
- [CartContext.jsx:36-156](file://biryanibox-frontend/src/context/CartContext.jsx#L36-L156)
- [cart.js:27-116](file://biryanibox-backend/routes/cart.js#L27-L116)

## Architecture Overview
The cart flow integrates UI, state, and backend services:

```mermaid
sequenceDiagram
participant U as "User"
participant P as "Cart.jsx"
participant CTX as "CartContext.jsx"
participant API as "services/api.js"
participant S as "Backend routes/cart.js"
U->>P : Add / Remove / Update Quantity
P->>CTX : addToCart/removeFromCart/clearCart
alt Guest or table session
CTX->>CTX : Persist to localStorage only
else Authenticated customer
CTX->>API : cart.add/update/remove
API->>S : POST/PUT/DELETE /api/cart/items
S-->>API : success or validation error
API-->>CTX : response
CTX->>CTX : Refresh from DB on failure
end
P->>P : Recalculate totals (subtotal, service fee, delivery fee, discounts)
P->>P : Show summary, errors, and place-order flow
```

**Diagram sources**
- [Cart.jsx:986-1013](file://biryanibox-frontend/src/pages/Cart.jsx#L986-L1013)
- [CartContext.jsx:105-147](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L147)
- [api.js:37-69](file://biryanibox-frontend/src/services/api.js#L37-L69)
- [cart.js:40-116](file://biryanibox-backend/routes/cart.js#L40-L116)

## Detailed Component Analysis

### Cart Item Management
- Items are rendered with image, name, category, unit price, and line total.
- Quantity controls call `addToCart` (plus) and `removeFromCart` (minus).
- Removing an item decrements quantity; at zero, the line is removed.
- Line totals update instantly based on `item.price * item.quantity`.

```mermaid
flowchart TD
Start(["User clicks + or -"]) --> CallCtx["Call addToCart/removeFromCart"]
CallCtx --> LocalUpdate["Update local cart array"]
LocalUpdate --> IsTableOrGuest{"Table session or not logged in?"}
IsTableOrGuest --> |Yes| PersistLocal["Persist to localStorage only"]
IsTableOrGuest --> |No| SyncServer["Sync via cart API"]
SyncServer --> ServerOK{"Server OK?"}
ServerOK --> |Yes| Done(["UI updated"])
ServerOK --> |No| RefreshDB["Refresh cart from DB"]
RefreshDB --> Done
PersistLocal --> Done
```

**Diagram sources**
- [Cart.jsx:986-1013](file://biryanibox-frontend/src/pages/Cart.jsx#L986-L1013)
- [CartContext.jsx:105-147](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L147)

**Section sources**
- [Cart.jsx:986-1013](file://biryanibox-frontend/src/pages/Cart.jsx#L986-L1013)
- [CartContext.jsx:105-147](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L147)

### Cart State Persistence and Context Integration
- The context maintains a per-table cart map keyed by `tableNumber`; the empty key represents online/takeaway carts.
- Local storage keys include:
  - `biryani_box_table_carts`: per-table cart buckets.
  - `biryani_box_cart`: fallback bucket for non-table sessions.
  - `biryani_box_table`: current table number.
- For authenticated customers, the context also syncs to the backend cart endpoints. On failure, it refreshes from the database.
- Authentication events (`bb:login`, `bb:logout`, `bb:unauthorized`) trigger a cart refresh.

```mermaid
classDiagram
class CartProvider {
+state carts
+state tableNumber
+addToCart(item)
+removeFromCart(itemId)
+removeLines(ids)
+clearCart()
+loadCartFromDB(force)
+total
}
class CartPage {
+useCart()
+openContactForm()
+placeOrder(contact)
}
CartPage --> CartProvider : "consumes"
```

**Diagram sources**
- [CartContext.jsx:36-156](file://biryanibox-frontend/src/context/CartContext.jsx#L36-L156)
- [Cart.jsx:434-516](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L516)

**Section sources**
- [CartContext.jsx:23-61](file://biryanibox-frontend/src/context/CartContext.jsx#L23-L61)
- [CartContext.jsx:63-103](file://biryanibox-frontend/src/context/CartContext.jsx#L63-L103)
- [CartContext.jsx:105-156](file://biryanibox-frontend/src/context/CartContext.jsx#L105-L156)

### Cart Summary and Real-Time Price Calculations
- Subtotal is computed from the cart array.
- Service fee is added.
- Delivery fee is calculated dynamically when the order mode is delivery and the address is valid; it is debounced to avoid excessive calls.
- Discounts:
  - Reward code applied manually.
  - Gift card partial redemption.
  - Loyalty tier percentage discount.
- Grand total combines subtotal, service fee, delivery fee, and all discounts.

```mermaid
flowchart TD
A["Cart items"] --> B["Subtotal = sum(price × qty)"]
B --> C["Add SERVICE_FEE"]
C --> D{"Order type == delivery?"}
D --> |Yes| E["Fetch pricing by address (debounced)"]
E --> F["deliveryFee"]
D --> |No| G["deliveryFee = 0"]
F --> H["Apply coupon discount"]
G --> H
H --> I["Apply gift card discount"]
I --> J["Apply loyalty tier discount"]
J --> K["Grand Total = subtotal + service + delivery - discounts"]
```

**Diagram sources**
- [Cart.jsx:594-605](file://biryanibox-frontend/src/pages/Cart.jsx#L594-L605)
- [Cart.jsx:535-556](file://biryanibox-frontend/src/pages/Cart.jsx#L535-L556)
- [Cart.jsx:1021-1038](file://biryanibox-frontend/src/pages/Cart.jsx#L1021-L1038)

**Section sources**
- [Cart.jsx:594-605](file://biryanibox-frontend/src/pages/Cart.jsx#L594-L605)
- [Cart.jsx:535-556](file://biryanibox-frontend/src/pages/Cart.jsx#L535-L556)
- [Cart.jsx:1021-1038](file://biryanibox-frontend/src/pages/Cart.jsx#L1021-L1038)

### Empty Cart Handling and Continue Shopping
- When the cart is empty, the page shows a friendly message and a “Browse Menu” button.
- If there is a previously placed order, a “Track Order” option is available even when the cart is empty.
- “Back to Menu” navigates back to the menu, preserving table context if present.

**Section sources**
- [Cart.jsx:964-983](file://biryanibox-frontend/src/pages/Cart.jsx#L964-L983)
- [Cart.jsx:860-866](file://biryanibox-frontend/src/pages/Cart.jsx#L860-L866)

### Checkout Flow Initiation and Navigation to Payment Processing
- Clicking “Place Order” opens a contact details modal requiring name and phone, with optional email.
- Before submission, the page validates:
  - Non-guest users must be authenticated; otherwise they are redirected to `/auth`.
  - Dine-in requires a selected table.
  - Delivery requires an address.
  - Payment method must be selected.
- After successful order creation:
  - Success banner appears.
  - User can track the order or start a new order.
  - Active order data is persisted in `localStorage` for tracking.
- The separate Checkout page exists but the primary flow here places orders directly after contact confirmation.

```mermaid
sequenceDiagram
participant U as "User"
participant P as "Cart.jsx"
participant S as "ordersAPI"
participant L as "localStorage"
U->>P : Click "Place Order"
P->>P : openContactForm()
P->>P : Validate fields and prerequisites
P->>S : create(order payload)
S-->>P : orderId, orderNumber
P->>L : saveActiveOrder({orderId, orderNum, items, total})
P->>P : clearCart(), showSuccessBanner()
U->>P : Click "Track Order"
P->>P : Render LiveOrderTracker
```

**Diagram sources**
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)
- [Cart.jsx:731-813](file://biryanibox-frontend/src/pages/Cart.jsx#L731-L813)
- [Cart.jsx:838-853](file://biryanibox-frontend/src/pages/Cart.jsx#L838-L853)

**Section sources**
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)
- [Cart.jsx:731-813](file://biryanibox-frontend/src/pages/Cart.jsx#L731-L813)
- [Cart.jsx:838-853](file://biryanibox-frontend/src/pages/Cart.jsx#L838-L853)

### Error Handling for Invalid Quantities, Stock Availability, and Authentication
- Backend validates quantity as a positive number and checks menu item availability.
- If a cart line references a menu item no longer available, the frontend detects `MENU_ITEM_NOT_FOUND` with `stale_item_ids`, removes those lines, and prompts the user to review and retry.
- Unauthenticated guests ordering outside a table session are redirected to `/auth`.
- Input validation includes phone length and email format.

```mermaid
flowchart TD
A["Submit order"] --> B["Validate contact fields"]
B --> C{"Auth required?"}
C --> |No guest without table| D["Redirect to /auth"]
C --> |Yes| E["Validate dine-in table or delivery address"]
E --> F["Call ordersAPI.create"]
F --> G{"Error code MENU_ITEM_NOT_FOUND?"}
G --> |Yes| H["removeLines(staleIds), show error"]
G --> |No| I["Handle success or generic error"]
```

**Diagram sources**
- [cart.js:40-95](file://biryanibox-backend/routes/cart.js#L40-L95)
- [Cart.jsx:796-813](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L813)
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)

**Section sources**
- [cart.js:40-95](file://biryanibox-backend/routes/cart.js#L40-L95)
- [Cart.jsx:796-813](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L813)
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)

### Responsive Design for Mobile Cart Experiences
- The layout uses responsive classes to stack content vertically on small screens and switch to a two-column layout on larger screens.
- Buttons and controls scale appropriately for touch targets.
- Inline live tracker collapses and expands for compact views.

[No sources needed since this section describes general UI behavior]

### Accessibility Features for Screen Readers
- Interactive elements use semantic buttons and labels where appropriate.
- Inputs have descriptive placeholders and labels.
- Error messages are displayed near relevant controls.
- Focus management is handled through standard form behaviors.

[No sources needed since this section describes general UI behavior]

## Dependency Analysis
- `Cart.jsx` depends on:
  - `CartContext` for cart state and operations.
  - `useAuth` for user identity and authentication gating.
  - `services/api` for orders, tables, gift cards, loyalty, and delivery pricing APIs.
- `CartContext.jsx` depends on:
  - `services/api` for cart endpoints.
  - `localStorage` for persistence.
- Backend `routes/cart.js` depends on Prisma and auth middleware.

```mermaid
graph LR
Cart["Cart.jsx"] --> Ctx["CartContext.jsx"]
Cart --> Api["services/api.js"]
Ctx --> Api
Api --> Backend["routes/cart.js"]
```

**Diagram sources**
- [Cart.jsx:1-10](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L10)
- [CartContext.jsx:1-10](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L10)
- [api.js:37-69](file://biryanibox-frontend/src/services/api.js#L37-L69)
- [cart.js:1-20](file://biryanibox-backend/routes/cart.js#L1-L20)

**Section sources**
- [Cart.jsx:1-10](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L10)
- [CartContext.jsx:1-10](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L10)
- [api.js:37-69](file://biryanibox-frontend/src/services/api.js#L37-L69)
- [cart.js:1-20](file://biryanibox-backend/routes/cart.js#L1-L20)

## Performance Considerations
- Delivery fee calculation is debounced to reduce network requests while typing.
- Cart updates are immediate locally; server sync occurs only for authenticated customers outside table sessions.
- Stale menu item detection avoids repeated failures by removing dead lines automatically.
- Live order tracker polls periodically and stops when the order is complete.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- **Invalid quantity**: Backend returns a validation error; ensure quantity is a positive number.
- **Item not available**: Backend rejects unavailable items; verify `is_available` status.
- **Stale menu items**: Frontend removes lines with `MENU_ITEM_NOT_FOUND` and informs the user.
- **Authentication issues**: Unauthenticated guests without a table session are redirected to `/auth`.
- **Delivery fee errors**: Debounced request may fail; check address length and network connectivity.

**Section sources**
- [cart.js:40-95](file://biryanibox-backend/routes/cart.js#L40-L95)
- [Cart.jsx:796-813](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L813)
- [Cart.jsx:681-729](file://biryanibox-frontend/src/pages/Cart.jsx#L681-L729)

## Conclusion
The Cart page provides a robust, accessible, and responsive shopping experience. It manages cart state efficiently with local persistence and selective server sync, computes accurate totals including dynamic delivery fees and discounts, and guides users through a validated checkout flow. Error handling ensures resilience against invalid inputs and menu changes, while the live order tracker enhances post-purchase visibility.