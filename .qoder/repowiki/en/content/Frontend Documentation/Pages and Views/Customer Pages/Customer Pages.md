# Customer Pages

<cite>
**Referenced Files in This Document**
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [ProfileHub.jsx](file://biryanibox-frontend/src/pages/ProfileHub.jsx)
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
- [GiftCards.jsx](file://biryanibox-frontend/src/pages/GiftCards.jsx)
- [Catering.jsx](file://biryanibox-frontend/src/pages/Catering.jsx)
- [Reservations.jsx](file://biryanibox-frontend/src/pages/Reservations.jsx)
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
This document explains all customer-facing pages in the Biryani Box application, including routing, data flows, validation, error handling, and responsive design considerations. It covers Home, Cart, Checkout, CustomerAuth, ProfileHub, OrderHistory, GiftCards, Catering, and Reservations.

## Project Structure
The frontend is a React application using React Router for navigation. Public routes include Home, Cart, Checkout, Auth, History, Gift Cards, Catering, Reservations, and Profile. Staff-only routes are protected by role-based guards.

```mermaid
graph TB
A["App.jsx<br/>Routes"] --> B["Home.jsx"]
A --> C["Cart.jsx"]
A --> D["Checkout.jsx"]
A --> E["CustomerAuth.jsx"]
A --> F["ProfileHub.jsx"]
A --> G["OrderHistory.jsx"]
A --> H["GiftCards.jsx"]
A --> I["Catering.jsx"]
A --> J["Reservations.jsx"]
```

**Diagram sources**
- [App.jsx:38-86](file://biryanibox-frontend/src/App.jsx#L38-L86)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Core Components
- Routing and Guards: Centralized routes with login guard and role-based protection.
- Contexts: Auth, Cart, Orders, and Demo Data contexts provide shared state across pages.
- Services: API wrappers (orders, addresses, gift cards, loyalty, delivery pricing, etc.) used by pages.

Key responsibilities:
- App.jsx defines public and protected routes and redirects based on user role.
- Context hooks supply cart, auth, orders, and demo data to components.
- Pages implement UI, validation, and calls to services.

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Architecture Overview
High-level flow for customer journeys:
- Browse menu and add items to cart from Home or table QR view.
- Manage cart, apply coupons/gift cards, choose order type, and place order.
- Track orders live; view history and rewards.
- Manage profile, addresses, feedback, announcements.
- Purchase/send gift cards.
- Request catering quotes.
- Reserve tables.

```mermaid
sequenceDiagram
participant U as "User"
participant H as "Home.jsx"
participant CTX as "useCart / useOrders"
participant CART as "Cart.jsx"
participant CHK as "Checkout.jsx"
participant ORD as "ordersAPI"
participant DEL as "deliveryPricingAPI"
U->>H : Open landing page
H->>CTX : Read menu, show hero/menu sections
H->>CTX : Add item to cart
U->>CART : Go to cart
CART->>DEL : Calculate delivery fee (if delivery)
CART->>ORD : Place order (guest or logged-in)
ORD-->>CART : Order created + tracking id
U->>CHK : Optional checkout step
CHK->>ORD : Process payment/order
ORD-->>CHK : Confirmation
```

**Diagram sources**
- [Home.jsx:141-296](file://biryanibox-frontend/src/pages/Home.jsx#L141-L296)
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)

## Detailed Component Analysis

### Home Page
Responsibilities:
- Hero section with “Order Now” that adds a signature item to cart and navigates to Cart.
- Menu sections, ingredients/craft storytelling, QR access, contact section.
- Previous-order popup for returning customers to reorder last paid/served/completed order.
- Table QR mode: when URL has ?table=N, shows a compact menu view tied to that table session.

Routing:
- Public route at /.
- Table menu view uses same component but renders a focused menu with table banner and floating cart.

Data fetching:
- Reads menu and orders via context hooks.
- Displays previous order if available and prompts reorder within a timed popup.

Validation and errors:
- Graceful fallbacks when order shapes vary; ignores unexpected data.

Responsive design:
- Uses CSS classes for landing body and layout; scroll-to-section helpers.

```mermaid
flowchart TD
Start(["Home Load"]) --> CheckTable{"?table present?"}
CheckTable --> |Yes| TableMenu["Render TableMenuView"]
CheckTable --> |No| Landing["Render Landing Sections"]
Landing --> Hero["Hero 'Order Now'"]
Hero --> AddItem["Add signature item to cart"]
AddItem --> NavigateCart["Navigate to /cart"]
TableMenu --> MenuOnly["Show MenuSection only"]
MenuOnly --> FloatCart["Floating cart button"]
```

**Diagram sources**
- [Home.jsx:67-139](file://biryanibox-frontend/src/pages/Home.jsx#L67-L139)
- [Home.jsx:141-296](file://biryanibox-frontend/src/pages/Home.jsx#L141-L296)

**Section sources**
- [Home.jsx:1-296](file://biryanibox-frontend/src/pages/Home.jsx#L1-L296)

### Cart Page
Responsibilities:
- Item management: add/remove lines, quantity controls, totals.
- Order modes: dine-in, pickup, delivery.
- Contact form before placing order (name, phone, optional email).
- Coupons and gift card integration; loyalty tier discount.
- Delivery pricing calculation with debounce.
- Live order tracker inline or full-page after placement.
- Success banner with track/new order actions.

Routing:
- Public route at /cart.

Data fetching:
- Tables availability for dine-in.
- Delivery pricing API for dynamic fees.
- Gift card validation/redeem.
- Orders create/tracking endpoints.

Validation and errors:
- Required fields per order type (table for dine-in, address for delivery, payment method).
- Phone/email validation.
- Handles stale menu items gracefully by prompting confirmation.

Responsive design:
- Mobile-first grid layouts, sticky summary sidebar on desktop.

```mermaid
sequenceDiagram
participant U as "User"
participant CART as "Cart.jsx"
participant TBL as "tablesAPI"
participant DEL as "deliveryPricingAPI"
participant ORD as "ordersAPI"
participant GC as "giftCardsAPI"
U->>CART : Open cart
CART->>TBL : Get available tables (dine-in)
CART->>DEL : Calculate delivery fee (delivery)
U->>CART : Fill contact details
CART->>GC : Validate gift card (optional)
CART->>ORD : Create order (guest or logged-in)
ORD-->>CART : orderId, orderNumber
CART->>GC : Redeem partial amount (optional)
CART-->>U : Show success banner + tracker
```

**Diagram sources**
- [Cart.jsx:434-800](file://biryanibox-frontend/src/pages/Cart.jsx#L434-L800)

**Section sources**
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)

### Checkout Page
Responsibilities:
- Step-based checkout: details, payment, confirmation.
- Delivery address input with dynamic fee calculation.
- Pickup info display.
- Reward coupon application.
- Payment method selection (card, UPI, cash).
- Order confirmation and auto-return to home.

Routing:
- Public route at /checkout.

Data fetching:
- Delivery pricing API for dynamic fee.
- Users API to load reward coupons.
- Checkout API to process order.

Validation and errors:
- Requires delivery address for delivery orders.
- Shows loading states and error messages.

Responsive design:
- Two-column layout on desktop; stacked on mobile.

```mermaid
flowchart TD
A["Open /checkout"] --> B{"Order Type"}
B --> |Delivery| C["Enter Address"]
B --> |Pickup| D["Show Pickup Info"]
C --> E["Calculate Fee (debounce)"]
D --> F["Select Payment Method"]
E --> F
F --> G["Apply Coupon (optional)"]
G --> H["Submit Order"]
H --> I["Confirmation + Auto Redirect"]
```

**Diagram sources**
- [Checkout.jsx:13-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L13-L122)
- [Checkout.jsx:126-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L126-L405)

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)

### CustomerAuth Page
Responsibilities:
- Sign In with email/password.
- Register with OTP verification.
- Forgot Password flow with OTP reset.
- Role-based redirect after login.

Routing:
- Public route at /auth.
- Protected variant at /customerAuth with LoginGuard.

Data fetching:
- Auth API for send OTP, verify OTP, forgot password OTP, reset password.

Validation and errors:
- Field validations (email, password length, OTP).
- Error messages for invalid credentials/OTP.

Responsive design:
- Centered card layout suitable for mobile and desktop.

```mermaid
sequenceDiagram
participant U as "User"
participant AUTH as "CustomerAuth.jsx"
participant API as "authAPI"
U->>AUTH : Enter credentials
AUTH->>API : Send OTP / Verify OTP / Reset Password
API-->>AUTH : Token/User or Error
AUTH->>AUTH : commitLogin()
AUTH-->>U : Redirect by role
```

**Diagram sources**
- [CustomerAuth.jsx:19-203](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L19-L203)
- [CustomerAuth.jsx:205-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L205-L563)

**Section sources**
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

### ProfileHub Page
Responsibilities:
- Tabs: Live Tracking, Order History, Rewards, Feedback, Announcements, Addresses, Edit Profile.
- Live order polling with adaptive refresh rate.
- Loyalty points and tiers display.
- Address CRUD and default setting.
- Feedback submission with rating.
- Profile update and password change.
- Forgot-password OTP inside Edit Profile.

Routing:
- Public route at /profile.

Data fetching:
- Orders live/history APIs.
- Loyalty transactions and tiers.
- Addresses CRUD.
- Feedback and announcements.

Validation and errors:
- Form validations for feedback, profile, password.
- Silent background refresh avoids loading spinners.

Responsive design:
- Tabbed interface with responsive grids.

```mermaid
flowchart TD
P["ProfileHub"] --> L["Live Orders (poll)"]
P --> O["Order History"]
P --> R["Rewards & Tiers"]
P --> A["Addresses CRUD"]
P --> F["Feedback"]
P --> N["Announcements"]
P --> E["Edit Profile & Password"]
```

**Diagram sources**
- [ProfileHub.jsx:349-636](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L349-L636)
- [ProfileHub.jsx:642-800](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L642-L800)

**Section sources**
- [ProfileHub.jsx:1-800](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L800)

### OrderHistory Page
Responsibilities:
- Live order card with status timeline per order type (dine-in, delivery, pickup).
- Announcements section.
- Inline feedback form.
- Addresses tab with CRUD and default setting.
- Rewards tab with points, tiers, milestone tracker, and coupon list.

Routing:
- Public route at /history.

Data fetching:
- Orders history/live APIs.
- Announcements API.
- Feedback API.
- Addresses API.
- Loyalty transactions.

Validation and errors:
- Star rating required for feedback.
- Email/mobile required for feedback.
- Address validations.

Responsive design:
- Card-based layout with collapsible sections.

```mermaid
flowchart TD
H["OrderHistory"] --> LC["Live Order Card"]
H --> ANN["Announcements"]
H --> FB["Inline Feedback"]
H --> AD["Addresses"]
H --> RW["Rewards & Coupons"]
```

**Diagram sources**
- [OrderHistory.jsx:100-254](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L100-L254)
- [OrderHistory.jsx:257-623](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L257-L623)
- [OrderHistory.jsx:689-800](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L689-L800)

**Section sources**
- [OrderHistory.jsx:1-800](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L800)

### GiftCards Page
Responsibilities:
- Buy gift cards with multi-step flow (amount, sender/recipient, review, success).
- View received and sent cards.
- Partial redemption with balance carryover.
- Copy code functionality.

Routing:
- Public route at /gift-cards.

Data fetching:
- Gift cards purchase, my cards, sent cards, redeem.

Validation and errors:
- Sender/recipient fields required.
- Amount validation against balance.

Responsive design:
- Two-column layout on desktop; stacked on mobile.

```mermaid
flowchart TD
S1["Step 1: Select Amount"] --> S2["Step 2: Sender & Recipient"]
S2 --> S3["Step 3: Review"]
S3 --> S4["Step 4: Success + Code"]
S4 --> V["View Sent/Received Cards"]
V --> R["Redeem Partial Amount"]
```

**Diagram sources**
- [GiftCards.jsx:160-226](file://biryanibox-frontend/src/pages/GiftCards.jsx#L160-L226)
- [GiftCards.jsx:235-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L235-L546)

**Section sources**
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)

### Catering Page
Responsibilities:
- Choose package or build custom menu.
- Estimate quote based on selections and guest count.
- Submit quote request with validation.
- Display current catering orders.

Routing:
- Public route at /catering.

Data fetching:
- Menu API for items.
- Demo context for catering orders.

Validation and errors:
- Name, email, phone required.
- Must select package or at least one item.

Responsive design:
- Grid layouts for packages and menu builder.

```mermaid
flowchart TD
C["Catering"] --> M["Choose Menu (Package/Custom)"]
M --> Q["Estimate Quote"]
Q --> F["Submit Quote Request"]
F --> O["Display Current Orders"]
```

**Diagram sources**
- [Catering.jsx:62-182](file://biryanibox-frontend/src/pages/Catering.jsx#L62-L182)
- [Catering.jsx:184-475](file://biryanibox-frontend/src/pages/Catering.jsx#L184-L475)

**Section sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)

### Reservations Page
Responsibilities:
- New reservation form with time slot picker.
- My Reservations view filtered by logged-in user’s email.
- Cancel reservation with confirmation modal.

Routing:
- Public route at /reservations.

Data fetching:
- Reservations API (filter by email).

Validation and errors:
- Name, email, phone, date, time required.
- Client-side filter ensures privacy.

Responsive design:
- Form and list views adapt to screen size.

```mermaid
flowchart TD
R["Reservations"] --> NF["New Reservation Form"]
R --> MR["My Reservations (filtered)"]
MR --> CN["Cancel with Confirmation"]
```

**Diagram sources**
- [Reservations.jsx:124-227](file://biryanibox-frontend/src/pages/Reservations.jsx#L124-L227)
- [Reservations.jsx:230-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L230-L451)

**Section sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)

## Dependency Analysis
- Pages depend on context hooks for shared state (auth, cart, orders, demo data).
- API services encapsulate HTTP calls; pages call them directly.
- Routing centralizes navigation and guards.

```mermaid
graph LR
APP["App.jsx"] --> HOME["Home.jsx"]
APP --> CART["Cart.jsx"]
APP --> CHECKOUT["Checkout.jsx"]
APP --> AUTH["CustomerAuth.jsx"]
APP --> PROFILE["ProfileHub.jsx"]
APP --> HISTORY["OrderHistory.jsx"]
APP --> GIFTS["GiftCards.jsx"]
APP --> CATER["Catering.jsx"]
APP --> RES["Reservations.jsx"]
CART --> ORDERS["ordersAPI"]
CART --> DEL["deliveryPricingAPI"]
CART --> GC["giftCardsAPI"]
CHECKOUT --> DEL
CHECKOUT --> USERS["usersAPI"]
PROFILE --> ORDERS
PROFILE --> ADDRS["addressesAPI"]
PROFILE --> LOY["loyaltyAPI"]
HISTORY --> ORDERS
HISTORY --> ADDRS
HISTORY --> FEED["feedbackAPI"]
HISTORY --> ANN["announcementsAPI"]
HISTORY --> LOY
GIFTS --> GC
CATER --> MENU["menuAPI"]
RES --> RESAPI["reservationsAPI"]
```

**Diagram sources**
- [App.jsx:38-86](file://biryanibox-frontend/src/App.jsx#L38-L86)
- [Cart.jsx:1-15](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L15)
- [Checkout.jsx:1-12](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L12)
- [ProfileHub.jsx:1-15](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L15)
- [OrderHistory.jsx:1-15](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L15)
- [GiftCards.jsx:1-12](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L12)
- [Catering.jsx:1-13](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L13)
- [Reservations.jsx:1-11](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L11)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Performance Considerations
- Debounced delivery fee calculation (800ms) to avoid excessive API calls.
- Adaptive polling intervals for live orders (faster when dispatched/in-transit).
- Silent auto-refresh patterns to prevent loading spinners during background updates.
- Local storage for active order persistence and spend history to reduce server load.
- Conditional rendering and early returns to minimize unnecessary re-renders.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Stale menu items in cart: The cart handles MENU_ITEM_NOT_FOUND by prompting confirmation and dropping dead lines.
- Missing delivery fee: Ensure address meets minimum length; check pricingError state and retry.
- Gift card validation fails: Confirm code is valid and has balance; handle error message and retry.
- Live order not updating: Verify network connectivity; manual refresh button available in trackers.
- Authentication redirects: After login, users are redirected based on role; ensure correct role mapping.

**Section sources**
- [Cart.jsx:796-800](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L800)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)
- [ProfileHub.jsx:417-444](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L417-L444)

## Conclusion
The customer-facing pages provide a cohesive experience for browsing, ordering, tracking, and managing accounts. Robust validation, error handling, and responsive design ensure usability across devices. Integration with backend services enables dynamic pricing, loyalty rewards, gift cards, and real-time order tracking.

[No sources needed since this section summarizes without analyzing specific files]