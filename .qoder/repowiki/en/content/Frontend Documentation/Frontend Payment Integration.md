# Frontend Payment Integration

<cite>
**Referenced Files in This Document**
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [razorpay.js](file://biryanibox-frontend/src/utils/razorpay.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [payments.js](file://biryanibox-backend/routes/payments.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [razorpayService.js](file://biryanibox-backend/services/razorpayService.js)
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
This document explains the frontend payment integration for placing orders and collecting online payments through Razorpay. It covers how the checkout UI collects order details, creates an order, opens the Razorpay modal, verifies the payment server-side, and displays success or pending states. It also documents the backend endpoints that support this flow, including signature verification, idempotent session reuse, and webhook handling.

## Project Structure
The payment integration spans two projects:
- Frontend React application with a dedicated checkout page, Razorpay utility, API client, and cart/order contexts.
- Backend Express routes for checkout and payments, plus a Razorpay service for provider calls and signature verification.

```mermaid
graph TB
subgraph "Frontend"
A["Checkout.jsx"]
B["utils/razorpay.js"]
C["services/api.js"]
D["context/CartContext.jsx"]
E["context/OrderContext.jsx"]
end
subgraph "Backend"
F["routes/checkout.js"]
G["routes/payments.js"]
H["services/razorpayService.js"]
end
A --> C
A --> B
D --> C
E --> C
C --> F
C --> G
G --> H
```

**Diagram sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-300](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L300)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

## Core Components
- Checkout page: Collects delivery/pickup/dine-in preferences, spice level, special instructions, reward coupons, and dynamic delivery pricing. Creates the order, then initiates online payment if needed.
- Razorpay utility: Lazily loads the Razorpay script, opens the modal with a server-created session, and returns either a successful signed payload or a dismissal flag.
- API client: Provides typed methods for checkout and payments, including create and verify sessions.
- Cart context: Maintains cart items, totals, and persistence across table sessions and user logins.
- Order context: Manages order creation, status updates, and polling for dashboards.
- Backend checkout route: Validates cart, applies discounts, calculates delivery fees, creates order and items, deducts stock, awards loyalty points, and returns order data.
- Backend payments route: Creates Razorpay order, verifies signature, fetches provider payment state, updates order and payment records, and handles webhooks.
- Razorpay service: Performs REST calls to Razorpay, computes HMAC signatures, and validates webhooks.

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [api.js:172-186](file://biryanibox-frontend/src/services/api.js#L172-L186)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-300](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L300)
- [checkout.js:22-351](file://biryanibox-backend/routes/checkout.js#L22-L351)
- [payments.js:34-321](file://biryanibox-backend/routes/payments.js#L34-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

## Architecture Overview
The payment flow is split into two phases:
1. Order creation: The frontend submits checkout details; the backend validates, computes totals, persists order and items, deducts stock, and awards loyalty points.
2. Online payment: For card/UPI, the frontend requests a Razorpay session, opens the modal, and verifies the signature on the backend. Cash orders remain unpaid until settled at the counter.

```mermaid
sequenceDiagram
participant U as "User"
participant FE as "Checkout.jsx"
participant API as "services/api.js"
participant CO as "routes/checkout.js"
participant PM as "routes/payments.js"
participant RP as "services/razorpayService.js"
participant RZ as "Razorpay Gateway"
U->>FE : Submit checkout form
FE->>API : POST /checkout (order details)
API->>CO : Route to checkout handler
CO-->>API : { order, discount summary }
API-->>FE : Order created
alt Card or UPI
FE->>API : POST /payments/create (order_id)
API->>PM : Create provider order
PM->>RP : createOrder(amount, receipt, notes)
RP->>RZ : REST call
RZ-->>RP : Provider order
PM-->>API : Session { key_id, razorpay_order_id, amount, currency }
API-->>FE : Session
FE->>FE : openRazorpayCheckout(session)
FE->>RZ : Open modal
RZ-->>FE : Signed response or dismissed
FE->>API : POST /payments/verify (signed payload)
API->>PM : Verify signature + fetch payment
PM->>RP : verifyCheckoutSignature()
PM->>RP : fetchPayment(paymentId)
RP-->>PM : Provider payment state
PM-->>API : Paid or error
API-->>FE : Verified result
else Cash
FE->>FE : Show confirmation without gateway
end
```

**Diagram sources**
- [Checkout.jsx:111-204](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L204)
- [razorpay.js:59-100](file://biryanibox-frontend/src/utils/razorpay.js#L59-L100)
- [api.js:172-186](file://biryanibox-frontend/src/services/api.js#L172-L186)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [payments.js:34-200](file://biryanibox-backend/routes/payments.js#L34-L200)
- [razorpayService.js:71-114](file://biryanibox-backend/services/razorpayService.js#L71-L114)

## Detailed Component Analysis

### Checkout Page
Responsibilities:
- Normalize order type from navbar mode.
- Load available reward coupons for the current user.
- Compute dynamic delivery fee when address changes.
- Validate inputs and submit checkout payload.
- Create order, clear cart, show success screen.
- Initiate online payment for card/UPI using Razorpay session and verification.

Key behaviors:
- Delivery address triggers debounced pricing calculation.
- Spice level and special instructions are stored on the order.
- Reward coupon selection updates the grand total.
- After order creation, cash orders navigate back automatically; card/UPI trigger payment.
- If the modal is dismissed, the order remains confirmed and the success screen offers retry.

```mermaid
flowchart TD
Start(["Checkout Entry"]) --> Validate["Validate Inputs<br/>Address for delivery"]
Validate --> |Valid| Submit["POST /checkout"]
Validate --> |Invalid| Error["Show validation error"]
Submit --> Created{"Order created?"}
Created --> |No| HandleError["Display error"]
Created --> |Yes| ClearCart["Clear cart"]
ClearCart --> Step2["Show success step"]
Step2 --> Method{"Payment method"}
Method --> |Cash| AutoNav["Auto navigate home"]
Method --> |Card/UPI| Pay["Create Razorpay session<br/>Open modal<br/>Verify signature"]
Pay --> Result{"Verified?"}
Result --> |Yes| Paid["Show paid banner"]
Result --> |No| Pending["Show pending + retry"]
Pending --> Pay
```

**Diagram sources**
- [Checkout.jsx:160-204](file://biryanibox-frontend/src/pages/Checkout.jsx#L160-L204)
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)

### Razorpay Utility
Responsibilities:
- Lazy-load the Razorpay global script once and cache it.
- Open the modal with a server-provided session.
- Return a signed payload on success, or a dismissal flag when the user closes the modal.
- Reject on gateway-reported failures.

Important details:
- Script injection avoids duplicate loads and handles race conditions.
- Modal escape is disabled to prevent accidental dismissal during payment.
- The utility does not perform verification; that must happen on the backend.

```mermaid
flowchart TD
Entry(["openRazorpayCheckout"]) --> Load["loadRazorpay()"]
Load --> Ready{"Script ready?"}
Ready --> |No| Reject["Reject with error"]
Ready --> |Yes| Configure["Configure Razorpay options"]
Configure --> Open["rzp.open()"]
Open --> Outcome{"Outcome"}
Outcome --> |handler| Resolve["Resolve with signed response"]
Outcome --> |dismissed| Dismiss["Resolve { dismissed: true }"]
Outcome --> |failed| Fail["Reject with error"]
```

**Diagram sources**
- [razorpay.js:8-48](file://biryanibox-frontend/src/utils/razorpay.js#L8-L48)
- [razorpay.js:59-100](file://biryanibox-frontend/src/utils/razorpay.js#L59-L100)

**Section sources**
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)

### API Client
Responsibilities:
- Provide typed methods for checkout and payments.
- Attach authorization headers and handle 401 by clearing stale tokens.
- Normalize errors and carry machine-readable codes.

Relevant methods:
- Checkout: validate, process, invoice.
- Payments: create, verify, status.

**Section sources**
- [api.js:27-71](file://biryanibox-frontend/src/services/api.js#L27-L71)
- [api.js:172-186](file://biryanibox-frontend/src/services/api.js#L172-L186)

### Cart Context
Responsibilities:
- Maintain per-table carts and account-backed carts.
- Persist local cart and sync with the database for logged-in customers.
- Expose add/remove/clear operations and compute totals.

Relevance to payment:
- Total is used to display subtotal and inform dynamic delivery pricing.
- Clearing the cart happens after successful order creation.

**Section sources**
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

### Order Context
Responsibilities:
- Manage orders, menu, ingredients, and customer notifications.
- Poll orders for dashboards and update statuses.
- Provide helper functions for creating orders and updating estimates.

Relevance to payment:
- Normalizes order responses and exposes order fields used by dashboards and trackers.

**Section sources**
- [OrderContext.jsx:1-300](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L300)

### Backend Checkout Route
Responsibilities:
- Validate cart contents and availability.
- Apply gift card and reward coupon discounts.
- Calculate delivery fee via pricing service.
- Create order and order items within a transaction.
- Deduct ingredient stock and award loyalty points.
- Return order data and discount summary.

Key safeguards:
- Prevents double-checkout by deleting cart rows first and checking count.
- Uses transactions to ensure consistency across order, items, and stock.
- Stores final total and payment status based on method.

```mermaid
flowchart TD
Enter(["POST /checkout"]) --> ValidateCart["Load cart & validate items"]
ValidateCart --> Discounts["Apply gift card & reward coupon"]
Discounts --> Pricing["Calculate delivery fee"]
Pricing --> FinalTotal["Compute final total"]
FinalTotal --> StockCheck["Check recipe stock"]
StockCheck --> Transaction["Transaction: claim cart, create order & items, deduct stock, award points"]
Transaction --> GiftCardCommit["Commit gift card deduction"]
GiftCardCommit --> Loyalty["Create loyalty transaction"]
Loyalty --> DeliveryRecord["Create delivery record if delivery"]
DeliveryRecord --> Respond["Return order + discount summary"]
```

**Diagram sources**
- [checkout.js:22-51](file://biryanibox-backend/routes/checkout.js#L22-L51)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)

**Section sources**
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)

### Backend Payments Route
Responsibilities:
- Create a Razorpay order tied to the existing order row.
- Reuse an existing provider order if the session was abandoned but still valid.
- Verify the signed payload from the frontend.
- Fetch provider payment state to confirm amount and capture status.
- Update payment and order records atomically.
- Handle webhooks for captured, failed, and refund events.

Security and robustness:
- Authorizes the caller against the order’s customer.
- Verifies HMAC signature and cross-checks provider payment amount.
- Idempotently marks already-paid orders.
- Webhook signature verification uses raw body bytes.

```mermaid
flowchart TD
Create(["POST /payments/create"]) --> LoadOrder["Load order & authorize"]
LoadOrder --> CheckState{"Already paid or cancelled?"}
CheckState --> |Yes| Conflict["Return conflict"]
CheckState --> |No| ProviderOrder["Create provider order"]
ProviderOrder --> SaveSession["Save payment session"]
SaveSession --> Session["Return session"]
Verify(["POST /payments/verify"]) --> LoadOrderV["Load order & authorize"]
LoadOrderV --> FindPayment["Find payment session"]
FindPayment --> SigCheck["Verify HMAC signature"]
SigCheck --> |Fail| MarkFailed["Mark payment failed"]
SigCheck --> |Pass| FetchProvider["Fetch provider payment"]
FetchProvider --> AmountMatch{"Amount matches?"}
AmountMatch --> |No| Reject["Reject mismatch"]
AmountMatch --> |Yes| CaptureCheck{"Captured or authorized?"}
CaptureCheck --> |No| RetryLater["Ask to retry later"]
CaptureCheck --> |Yes| Commit["Update payment & order as paid"]
Commit --> Success["Return verified result"]
```

**Diagram sources**
- [payments.js:34-200](file://biryanibox-backend/routes/payments.js#L34-L200)

**Section sources**
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)

### Razorpay Service
Responsibilities:
- Wrap REST calls to Razorpay with Basic auth and timeouts.
- Create orders and fetch payments.
- Verify checkout signature and webhook signature using HMAC-SHA256.
- Surface provider errors with descriptive messages.

Design choices:
- No SDK dependency; uses Node fetch and crypto.
- Constant-time comparison for signatures.
- Centralized configuration checks for keys and webhook secret.

**Section sources**
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

## Dependency Analysis
Frontend dependencies:
- Checkout depends on CartContext for cart state and total, API client for checkout and payments, and Razorpay utility for opening the modal.
- API client provides centralized request handling and error normalization.

Backend dependencies:
- Checkout route depends on Prisma models and services for inventory and loyalty.
- Payments route depends on Prisma models and Razorpay service for provider interactions.
- Razorpay service depends on environment variables for keys and secrets.

```mermaid
graph LR
Checkout["Checkout.jsx"] --> Api["services/api.js"]
Checkout --> RazorpayUtil["utils/razorpay.js"]
Api --> CheckoutRoute["routes/checkout.js"]
Api --> PaymentsRoute["routes/payments.js"]
PaymentsRoute --> RazorpaySvc["services/razorpayService.js"]
```

**Diagram sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:172-186](file://biryanibox-frontend/src/services/api.js#L172-L186)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [razorpayService.js:1-114](file://biryanibox-backend/services/razorpayService.js#L1-L114)

## Performance Considerations
- Debounce delivery pricing calculations to avoid excessive requests while typing.
- Lazily load the Razorpay script only when a payment is initiated.
- Use transactions in the backend to minimize partial writes and improve consistency.
- Cache the Razorpay script globally to prevent duplicate injections.
- Avoid sending sensitive amounts from the frontend; always read from the order on the backend.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Network error during checkout: Ensure the backend is running and reachable; the API client throws a network error message.
- Invalid credentials (401): The API client clears stale tokens and surfaces login errors; re-authenticate.
- Cart empty on concurrent checkouts: The backend deletes cart rows first; a zero count indicates another request already claimed the cart.
- Signature mismatch: The backend rejects verification if the HMAC does not match; ensure the signed payload comes from the Razorpay modal.
- Payment not complete yet: The backend requires the provider payment to be captured or authorized; prompt the user to retry.
- Webhook not processed: Ensure the webhook secret is configured and the endpoint receives raw body bytes before JSON parsing.

**Section sources**
- [api.js:27-71](file://biryanibox-frontend/src/services/api.js#L27-L71)
- [checkout.js:189-271](file://biryanibox-backend/routes/checkout.js#L189-L271)
- [payments.js:114-200](file://biryanibox-backend/routes/payments.js#L114-L200)
- [payments.js:233-318](file://biryanibox-backend/routes/payments.js#L233-L318)
- [razorpayService.js:29-69](file://biryanibox-backend/services/razorpayService.js#L29-L69)

## Conclusion
The frontend payment integration follows a secure, server-authoritative model: the order is created first, the amount is derived from the backend, and the Razorpay modal is opened with a server-provided session. Verification occurs on the backend with HMAC signature checks and provider payment state validation. The design supports cash, card, and UPI flows, handles dismissed modals gracefully, and includes webhook support for asynchronous provider events.

[No sources needed since this section summarizes without analyzing specific files]