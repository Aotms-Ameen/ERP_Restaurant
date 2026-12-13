# Checkout Page

<cite>
**Referenced Files in This Document**
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [deliveryPricing.js](file://biryanibox-backend/routes/deliveryPricing.js)
- [deliveryPricingService.js](file://biryanibox-backend/services/deliveryPricingService.js)
- [addresses.js](file://biryanibox-backend/routes/addresses.js)
- [razorpay.js](file://biryanibox-frontend/src/utils/razorpay.js)
- [payments.js](file://biryanibox-backend/routes/payments.js)
- [spice.js](file://biryanibox-backend/utils/spice.js)
</cite>

## Update Summary
**Changes Made**
- Added comprehensive documentation for special instructions support throughout the checkout flow
- Enhanced payment integration section with Razorpay implementation details
- Updated mobile responsiveness improvements and UI enhancements
- Added detailed payment processing flow with verification and error handling
- Expanded form validation for delivery details and special instructions
- Updated order submission payload to include new fields

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Special Instructions Support](#special-instructions-support)
7. [Payment Integration](#payment-integration)
8. [Mobile Responsiveness](#mobile-responsiveness)
9. [Dependency Analysis](#dependency-analysis)
10. [Performance Considerations](#performance-considerations)
11. [Troubleshooting Guide](#troubleshooting-guide)
12. [Security and Compliance](#security-and-compliance)
13. [Conclusion](#conclusion)

## Introduction
This document explains the enhanced Checkout page component with special instructions support, integrated payment processing, and improved mobile responsiveness. The checkout experience now includes comprehensive order review, delivery address management, payment method selection with Razorpay integration, dynamic delivery pricing, validation, order submission with special instructions, confirmation, and robust error handling. It documents the complete integration with backend checkout, delivery pricing, payment APIs, and address management services.

## Project Structure
The enhanced checkout experience spans a React frontend page with mobile-responsive design, API client layer, Razorpay payment integration, and comprehensive backend routes plus pricing and payment services.

```mermaid
graph TB
subgraph "Frontend"
FC["Checkout.jsx"]
FA["api.js"]
FR["razorpay.js"]
end
subgraph "Backend"
RC["routes/checkout.js"]
RP["routes/deliveryPricing.js"]
RS["services/deliveryPricingService.js"]
RA["routes/addresses.js"]
PM["routes/payments.js"]
SP["utils/spice.js"]
end
FC --> FA
FC --> FR
FA --> RC
FA --> RP
FA --> RA
FA --> PM
RC --> RS
RC --> SP
RP --> RS
PM --> SP
```

**Diagram sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Core Components
- **Enhanced Checkout page**: Multi-step UI with special instructions support, spice level selection, knock bell preference, coupon application, Razorpay payment integration, and mobile-responsive design.
- **API client**: Centralized HTTP wrapper with token injection, 401 handling, and typed endpoints for checkout, addresses, delivery pricing, and payments.
- **Razorpay integration**: Client-side payment modal with signature verification and error handling.
- **Backend checkout route**: Validates cart, applies discounts, computes final total, persists order atomically with special instructions, awards loyalty points, and creates delivery records when applicable.
- **Payment service**: Handles Razorpay order creation, signature verification, webhook processing, and payment status tracking.
- **Delivery pricing service**: Calculates fees using Google Distance Matrix or Haversine fallback, enforces distance caps, peak/late-night surcharges, small-order fees, free-delivery thresholds, and surge multipliers.
- **Address management API**: CRUD for user-scoped saved addresses with default flagging and normalized address line generation.
- **Spice utility**: Normalizes spice levels and cleans special instructions for storage.

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:161-166](file://biryanibox-frontend/src/services/api.js#L161-L166)
- [api.js:272-279](file://biryanibox-frontend/src/services/api.js#L272-L279)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)
- [api.js:182-186](file://biryanibox-frontend/src/services/api.js#L182-L186)
- [checkout.js:21-80](file://biryanibox-backend/routes/checkout.js#L21-L80)
- [checkout.js:82-351](file://biryanibox-backend/routes/checkout.js#L82-L351)
- [payments.js:34-321](file://biryanibox-backend/routes/payments.js#L34-L321)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [addresses.js:26-100](file://biryanibox-backend/routes/addresses.js#L26-L100)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Architecture Overview
The enhanced checkout flow integrates UI state, API calls, Razorpay payment processing, and server-side business logic with special instructions support.

```mermaid
sequenceDiagram
participant U as "User"
participant C as "Checkout.jsx"
participant R as "razorpay.js"
participant A as "api.js"
participant D as "deliveryPricing.js"
participant S as "deliveryPricingService.js"
participant X as "checkout.js"
participant P as "payments.js"
participant SP as "spice.js"
U->>C : Enter delivery address & special instructions
C->>A : POST /delivery-pricing/calculate(destination, subtotal)
A->>D : Route to calculate endpoint
D->>S : calculateDeliveryPrice()
S-->>D : {distance, duration, deliveryFee, breakdown}
D-->>A : {success, data}
A-->>C : Pricing result
U->>C : Submit order with special instructions
C->>A : POST /checkout(payload with special_instructions)
A->>X : Process checkout
X->>SP : cleanInstructions(special_instructions)
X->>S : calculateDeliveryPrice() (final fee)
X->>X : Validate cart, stock, discounts
X->>X : Create order + items, deduct stock, award points
X-->>A : {order, delivery, discount_summary}
A-->>C : Success response
C->>P : POST /payments/create(order_id)
P->>P : Create Razorpay order
P-->>C : {key_id, razorpay_order_id, amount}
C->>R : openRazorpayCheckout(session)
R->>R : Load Razorpay SDK
R-->>C : Payment response
C->>P : POST /payments/verify(signature)
P->>P : Verify signature & update payment
P-->>C : {status : 'paid'}
C->>C : Show confirmation screen
```

**Diagram sources**
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)
- [api.js:182-186](file://biryanibox-frontend/src/services/api.js#L182-L186)
- [razorpay.js:59-101](file://biryanibox-frontend/src/utils/razorpay.js#L59-L101)
- [deliveryPricing.js:39-61](file://biryanibox-backend/routes/deliveryPricing.js#L39-L61)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [checkout.js:82-351](file://biryanibox-backend/routes/checkout.js#L82-L351)
- [payments.js:34-321](file://biryanibox-backend/routes/payments.js#L34-L321)
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)

## Detailed Component Analysis

### Enhanced Checkout Page Component
Responsibilities:
- Manage step-based UI and form state for delivery address, special instructions, knock preference, spice level, and payment method.
- Load available reward coupons for the authenticated user.
- Debounced calculation of delivery fee when address changes.
- Order summary sidebar with itemized costs, dynamic delivery fee, coupon discount, and grand total.
- Submission payload includes payment method, order type, optional delivery fields, special instructions, spice level, and discount fields.
- On success, show confirmation with order number, loyalty points earned, coupon redemption notice, and payment status.

**Updated** Enhanced with special instructions support, spice level selection, and improved mobile-responsive layout.

Validation rules on the frontend:
- Delivery orders require a non-empty delivery address before submission.
- Special instructions limited to 500 characters with real-time counter.
- Form uses HTML required attributes for address input.
- Error messages are displayed from API responses or local checks.

Order summary calculations:
- Subtotal from cart context.
- Delivery fee shown dynamically; added only for delivery orders.
- Coupon discount subtracted if applied.
- Grand total computed as max(0, subtotal + deliveryFee - couponDiscount).

Payment method selection:
- Card, UPI, Cash options presented; selection stored in state.
- Backend determines actual payment method and may override to mixed/gift_card when applicable.
- Razorpay integration handles card/UPI payments with signature verification.

```mermaid
flowchart TD
Start(["Open Checkout"]) --> Mode{"Order Type?"}
Mode --> |Delivery| Addr["Enter delivery address"]
Mode --> |Pickup| PickupInfo["Show pickup location info"]
Addr --> Calc["Debounced delivery pricing"]
Calc --> Summary["Render order summary"]
PickupInfo --> Summary
Summary --> Instructions["Add special instructions"]
Instructions --> Spice["Select spice level"]
Spice --> Submit["Submit order"]
Submit --> Valid{"Address present?"}
Valid --> |No| Err["Show validation error"]
Valid --> |Yes| Call["POST /checkout"]
Call --> Pay{"Payment method?"}
Pay --> |Cash| Done(["Show confirmation"])
Pay --> |Card/UPI| Razorpay["Process Razorpay payment"]
Razorpay --> Verified["Verify payment signature"]
Verified --> Done
```

**Diagram sources**
- [Checkout.jsx:18-44](file://biryanibox-frontend/src/pages/Checkout.jsx#L18-L44)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)
- [Checkout.jsx:151-312](file://biryanibox-frontend/src/pages/Checkout.jsx#L151-L312)
- [Checkout.jsx:315-353](file://biryanibox-frontend/src/pages/Checkout.jsx#L315-L353)
- [Checkout.jsx:368-378](file://biryanibox-frontend/src/pages/Checkout.jsx#L368-L378)

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)

### Special Instructions Support

**New Section** The checkout process now supports comprehensive special instructions that are preserved throughout the order lifecycle.

Features:
- Free-text field for customer requests (allergies, no onions, extra raita, cutlery, etc.)
- 500-character limit with real-time character counter
- Server-side sanitization and normalization
- Storage in order database and display in kitchen tickets
- Integration with spice level preferences

Implementation:
- Frontend textarea with maxLength constraint and live counter
- Backend `cleanInstructions()` function normalizes whitespace and truncates to 500 chars
- Database column `special_instructions` stores sanitized text
- Displayed in order details and kitchen workflow

```mermaid
flowchart TD
Input["Customer enters special instructions"] --> Validate["Frontend validation (maxLength=500)"]
Validate --> Submit["Submit with order payload"]
Submit --> Clean["Backend cleanInstructions()"]
Clean --> Normalize["Normalize whitespace & trim"]
Normalize --> Truncate["Truncate to 500 chars"]
Truncate --> Store["Store in database"]
Store --> Display["Display in kitchen tickets & order details"]
```

**Diagram sources**
- [Checkout.jsx:368-378](file://biryanibox-frontend/src/pages/Checkout.jsx#L368-L378)
- [checkout.js:95](file://biryanibox-backend/routes/checkout.js#L95)
- [checkout.js:227](file://biryanibox-backend/routes/checkout.js#L227)
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)

**Section sources**
- [Checkout.jsx:368-378](file://biryanibox-frontend/src/pages/Checkout.jsx#L368-L378)
- [checkout.js:95](file://biryanibox-backend/routes/checkout.js#L95)
- [checkout.js:227](file://biryanibox-backend/routes/checkout.js#L227)
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)

### Payment Integration

**New Section** Integrated Razorpay payment processing with comprehensive error handling and verification.

Payment Flow:
- Order is created first, then payment is processed separately
- Razorpay session created via `/payments/create` endpoint
- Payment modal opens with customer pre-filled information
- Signature verification ensures payment authenticity
- Webhook handling for async payment events
- Fallback to cash payment option

Razorpay Integration:
- Lazy loading of Razorpay SDK to avoid initial bundle bloat
- Session-based payment with server-side amount validation
- Customer information pre-fill from auth context
- Error handling for failed payments and network issues
- Payment status polling and verification

```mermaid
sequenceDiagram
participant C as "Checkout.jsx"
participant R as "razorpay.js"
participant P as "payments.js"
participant Z as "Razorpay Gateway"
C->>P : POST /payments/create(order_id)
P->>Z : Create Razorpay order
Z-->>P : {razorpay_order_id, amount}
P-->>C : {key_id, razorpay_order_id, amount}
C->>R : openRazorpayCheckout(session)
R->>R : Load Razorpay SDK
R->>Z : Open payment modal
Z-->>R : Payment response
R-->>C : {razorpay_payment_id, signature}
C->>P : POST /payments/verify(signature)
P->>P : Verify signature & amount
P->>P : Update payment & order status
P-->>C : {status : 'paid'}
```

**Diagram sources**
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)
- [razorpay.js:59-101](file://biryanibox-frontend/src/utils/razorpay.js#L59-L101)
- [payments.js:34-321](file://biryanibox-backend/routes/payments.js#L34-L321)

**Section sources**
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [api.js:182-186](file://biryanibox-frontend/src/services/api.js#L182-L186)

### Mobile Responsiveness

**New Section** Enhanced mobile-first design with responsive layouts and touch-friendly interactions.

Responsive Features:
- Grid layouts adapt from desktop (3-column) to mobile (single column)
- Touch-friendly button sizes and spacing
- Optimized form inputs for mobile keyboards
- Sticky order summary on desktop, scrollable on mobile
- Responsive typography and spacing
- Improved accessibility with proper ARIA labels

UI Enhancements:
- Animated transitions between steps using Framer Motion
- Loading states and error feedback optimized for mobile
- Compact payment method selection for smaller screens
- Improved delivery address input for mobile devices
- Better visual hierarchy for order summary on mobile

```mermaid
flowchart TD
Desktop["Desktop Layout"] --> Grid["3-column grid layout"]
Grid --> Sticky["Sticky order summary"]
Mobile["Mobile Layout"] --> Single["Single column stack"]
Single --> Scroll["Scrollable content"]
Touch["Touch Optimization"] --> Buttons["Larger touch targets"]
Touch --> Forms["Optimized form inputs"]
```

**Diagram sources**
- [Checkout.jsx:208-222](file://biryanibox-frontend/src/pages/Checkout.jsx#L208-L222)
- [Checkout.jsx:438-475](file://biryanibox-frontend/src/pages/Checkout.jsx#L438-L475)

**Section sources**
- [Checkout.jsx:208-222](file://biryanibox-frontend/src/pages/Checkout.jsx#L208-L222)
- [Checkout.jsx:438-475](file://biryanibox-frontend/src/pages/Checkout.jsx#L438-L475)

### Delivery Pricing Integration
Behavior:
- Frontend debounces address changes and calls the pricing endpoint with destination and subtotal.
- Backend route delegates to the pricing service which resolves distance via Google Distance Matrix or Haversine fallback.
- Service enforces configuration-driven rules: base price, per-km charge, peak/late-night surcharges, small-order fee, free-delivery threshold, surge multiplier, and maximum delivery distance.
- Errors include out-of-range destinations and network timeouts.

```mermaid
flowchart TD
In(["calculateDeliveryPrice(destination, orderValue)"]) --> Resolve["Resolve destination string"]
Resolve --> TryGoogle["Try Google Distance Matrix"]
TryGoogle --> |Success| UseGoogle["Use Google distance/duration"]
TryGoogle --> |Fail| LatLngCheck{"Coordinates provided?"}
LatLngCheck --> |Yes| Haversine["Haversine + road factor"]
LatLngCheck --> |No| DefaultEst["Default estimated values"]
UseGoogle --> Cap{"Within max_delivery_km?"}
Haversine --> Cap
DefaultEst --> Cap
Cap --> |No| OutOfRange["Return error with distanceKm"]
Cap --> |Yes| Compute["Compute base + distance + time charges"]
Compute --> Surge{"Surge active?"}
Surge --> |Yes| ApplySurge["Apply surge multiplier"]
Surge --> |No| SmallOrder["Apply small-order fee if below threshold"]
ApplySurge --> SmallOrder
SmallOrder --> Free{"Above free-delivery threshold?"}
Free --> |Yes| ZeroFee["Set deliveryFee = 0"]
Free --> |No| FinalFee["Round(rawFee + smallOrderFee)"]
ZeroFee --> Return(["Return pricing result"])
FinalFee --> Return
OutOfRange --> ReturnErr(["Return error object"])
```

**Diagram sources**
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [deliveryPricingService.js:77-96](file://biryanibox-backend/services/deliveryPricingService.js#L77-L96)
- [deliveryPricingService.js:98-111](file://biryanibox-backend/services/deliveryPricingService.js#L98-L111)
- [deliveryPricing.js:39-61](file://biryanibox-backend/routes/deliveryPricing.js#L39-L61)

**Section sources**
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [Checkout.jsx:64-82](file://biryanibox-frontend/src/pages/Checkout.jsx#L64-L82)

### Address Management API
Capabilities:
- List, create, update, set default, and delete addresses scoped to the authenticated user.
- Normalizes structured fields into a single address_line while preserving individual components.
- Ensures only one default address per user by clearing previous defaults when a new one is set.

Usage in checkout:
- The checkout page accepts a freeform delivery address string for simplicity; saved addresses can be managed through this API elsewhere in the app.

```mermaid
classDiagram
class AddressesAPI {
+getAll()
+create(body)
+update(id, body)
+setDefault(id)
+delete(id)
}
class AddressModel {
+label
+street
+city
+state
+pincode
+type
+is_default
+address_line
}
AddressesAPI --> AddressModel : "persists"
```

**Diagram sources**
- [addresses.js:26-100](file://biryanibox-backend/routes/addresses.js#L26-L100)
- [api.js:272-279](file://biryanibox-frontend/src/services/api.js#L272-L279)

**Section sources**
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [api.js:272-279](file://biryanibox-frontend/src/services/api.js#L272-L279)

### Order Submission and Confirmation
Flow:
- Frontend builds payload with payment method, order type, delivery fields, special instructions, spice level, and discount fields.
- Backend validates delivery address for delivery orders, loads cart, verifies menu availability and stock, applies gift card and reward coupon discounts, computes final total, and persists order atomically.
- Loyalty points are awarded based on final total; delivery record is created for delivery orders.
- Frontend shows confirmation with order number, loyalty points earned, coupon redemption notice, and payment status.

**Updated** Enhanced with special instructions, spice level, and payment integration.

```mermaid
sequenceDiagram
participant F as "Checkout.jsx"
participant A as "api.js"
participant R as "checkout.js"
participant P as "deliveryPricingService.js"
participant S as "spice.js"
F->>A : POST /checkout({payment_method, order_type, delivery_address, delivery_notes, special_instructions, spiceness, knock_bell, coupon_code, coupon_discount})
A->>R : Route handler
R->>R : Validate delivery address and cart
R->>S : cleanInstructions(special_instructions)
R->>P : calculateDeliveryPrice(delivery_address, subtotal)
P-->>R : {deliveryFee, distanceKm}
R->>R : Apply gift card and reward coupon discounts
R->>R : Deduct stock, create order + items, award loyalty points
R-->>A : {order, delivery, discount_summary}
A-->>F : Success
F->>F : Show confirmation screen
```

**Diagram sources**
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [checkout.js:82-351](file://biryanibox-backend/routes/checkout.js#L82-L351)
- [deliveryPricingService.js:125-229](file://biryanibox-backend/services/deliveryPricingService.js#L125-L229)
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)

**Section sources**
- [checkout.js:82-351](file://biryanibox-backend/routes/checkout.js#L82-L351)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)

## Dependency Analysis
Key dependencies:
- Checkout.jsx depends on api.js for checkout, delivery pricing, users, and payments endpoints.
- api.js centralizes request handling, token injection, and error normalization.
- Backend checkout route depends on deliveryPricingService for fee computation, spice utility for instruction cleaning, and Prisma models for persistence.
- Delivery pricing route exposes calculation and config endpoints used by the frontend.
- Address management route provides CRUD operations scoped to the authenticated user.
- Payment route handles Razorpay integration with signature verification and webhook processing.

```mermaid
graph LR
Checkout["Checkout.jsx"] --> APIClient["api.js"]
Checkout --> Razorpay["razorpay.js"]
APIClient --> CheckoutRoute["routes/checkout.js"]
APIClient --> PricingRoute["routes/deliveryPricing.js"]
APIClient --> AddressesRoute["routes/addresses.js"]
APIClient --> PaymentsRoute["routes/payments.js"]
CheckoutRoute --> PricingService["services/deliveryPricingService.js"]
CheckoutRoute --> SpiceUtil["utils/spice.js"]
PricingRoute --> PricingService
PaymentsRoute --> SpiceUtil
```

**Diagram sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

**Section sources**
- [Checkout.jsx:1-552](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L552)
- [api.js:1-479](file://biryanibox-frontend/src/services/api.js#L1-L479)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:1-351](file://biryanibox-backend/routes/checkout.js#L1-L351)
- [deliveryPricing.js:1-92](file://biryanibox-backend/routes/deliveryPricing.js#L1-L92)
- [deliveryPricingService.js:1-231](file://biryanibox-backend/services/deliveryPricingService.js#L1-L231)
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)
- [payments.js:1-321](file://biryanibox-backend/routes/payments.js#L1-L321)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Performance Considerations
- Debounced delivery pricing reduces unnecessary API calls while typing.
- Google Distance Matrix has a timeout guard; fallback to Haversine ensures responsiveness.
- Atomic transaction prevents partial state updates during order creation.
- Avoid redundant re-renders by keeping pricing state minimal and clearing it when not needed.
- Lazy loading of Razorpay SDK avoids initial bundle bloat.
- Character counter for special instructions provides immediate feedback without additional API calls.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Empty cart: Backend returns a clear message; ensure cart is populated before checkout.
- Menu item removed or unavailable: Validation fails early; refresh menu or remove invalid items.
- Insufficient stock: Backend rejects with specific ingredient shortage; adjust quantities or restock.
- Delivery out of range: Pricing service returns error with distance; inform customer or reduce order area.
- Network errors: API wrapper throws a descriptive error; verify server connectivity and environment variables.
- 401 unauthorized: Token cleared automatically; prompt user to log in again.
- Payment failures: Razorpay modal handles errors gracefully; retry option available.
- Special instructions too long: Frontend enforces 500-character limit with counter.
- Payment signature mismatch: Backend verifies signature; restart payment process if failed.

**Section sources**
- [api.js:25-69](file://biryanibox-frontend/src/services/api.js#L25-L69)
- [checkout.js:21-80](file://biryanibox-backend/routes/checkout.js#L21-L80)
- [checkout.js:82-351](file://biryanibox-backend/routes/checkout.js#L82-L351)
- [deliveryPricingService.js:48-75](file://biryanibox-backend/services/deliveryPricingService.js#L48-L75)
- [payments.js:117-200](file://biryanibox-backend/routes/payments.js#L117-L200)
- [razorpay.js:92-96](file://biryanibox-frontend/src/utils/razorpay.js#L92-L96)

## Security and Compliance
- Authentication: All checkout and pricing endpoints are protected; tokens are injected via headers.
- Authorization: Address and pricing config endpoints enforce ownership and role checks where applicable.
- Data minimization: Only necessary fields are sent to the backend; sensitive payment details are not transmitted directly in the payload.
- Encryption: UI indicates Stripe encryption standard; payment processing uses certified Razorpay provider's SDK and never stores raw card data.
- Transaction safety: Order creation, item insertion, stock deduction, and loyalty updates occur within a database transaction to maintain consistency.
- Input validation: Server-side validation guards against missing delivery addresses, invalid gift cards, out-of-range deliveries, and special instructions length limits.
- Payment security: Razorpay signature verification ensures payment authenticity; webhook signatures validated server-side.
- PCI-DSS compliance: Payment processing handled by certified Razorpay gateway; no sensitive card data touches the application servers.

**Section sources**
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)
- [checkout.js:82-351](file://biryanibox-backend/routes/checkout.js#L82-L351)
- [deliveryPricing.js:72-90](file://biryanibox-backend/routes/deliveryPricing.js#L72-L90)
- [addresses.js:26-100](file://biryanibox-backend/routes/addresses.js#L26-L100)
- [payments.js:117-200](file://biryanibox-backend/routes/payments.js#L117-L200)
- [spice.js:23-26](file://biryanibox-backend/utils/spice.js#L23-L26)

## Conclusion
The enhanced Checkout page orchestrates a robust, secure, and user-friendly ordering process with comprehensive special instructions support, integrated Razorpay payment processing, and mobile-responsive design. It integrates dynamic delivery pricing, comprehensive validation, atomic order persistence, special instructions handling, payment verification, and clear confirmation feedback. By following the documented flows and error-handling strategies, teams can maintain reliability, performance, and compliance throughout the enhanced checkout journey.

[No sources needed since this section summarizes without analyzing specific files]