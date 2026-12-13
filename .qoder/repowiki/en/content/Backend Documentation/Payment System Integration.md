# Payment System Integration

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [payments.js](file://biryanibox-backend/routes/payments.js)
- [razorpayService.js](file://biryanibox-backend/services/razorpayService.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [razorpay.js](file://biryanibox-frontend/src/utils/razorpay.js)
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [README.md](file://biryanibox-backend/README.md)
</cite>

## Update Summary
**Changes Made**
- Enhanced payment mode detection section to reflect automatic Razorpay environment detection (test/live/unconfigured)
- Updated payment session API documentation to include mode information in responses
- Added test mode badge functionality for improved user feedback
- Enhanced error handling and troubleshooting guidance for payment configuration issues
- Updated architecture diagrams to show mode propagation throughout the payment flow

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Payment Mode Detection](#payment-mode-detection)
7. [Table Token Integration](#table-token-integration)
8. [User Feedback Enhancements](#user-feedback-enhancements)
9. [Dependency Analysis](#dependency-analysis)
10. [Performance Considerations](#performance-considerations)
11. [Troubleshooting Guide](#troubleshooting-guide)
12. [Conclusion](#conclusion)

## Introduction
This document explains the payment system integration for Biryani Box, focusing on how online payments are created, verified, and reconciled with orders using Razorpay. It covers both backend and frontend responsibilities, database models, security checks, webhook handling, and error flows. The goal is to make the end-to-end flow understandable for developers and operators without requiring deep prior knowledge of the codebase.

**Updated** Enhanced with automatic payment mode detection that distinguishes between test and live environments, comprehensive table token integration for secure dine-in ordering, and improved user feedback for edge cases including test mode indicators.

## Project Structure
The payment integration spans three main areas:
- Backend Express routes that create provider sessions, verify signatures, query order payment status, and handle webhooks.
- A Razorpay service layer that performs HTTP calls, computes HMAC signatures, validates webhooks, and detects payment environment mode.
- Frontend checkout UI that collects customer input, opens the Razorpay modal, and posts verification results back to the server.
- Table QR token system that provides secure authentication for dine-in customers scanning table codes.

```mermaid
graph TB
subgraph "Frontend"
FE_Checkout["Checkout.jsx"]
FE_Cart["Cart.jsx"]
FE_Razorpay["utils/razorpay.js"]
FE_TableQR["components/TableQR.jsx"]
end
subgraph "Backend"
BE_Payments["routes/payments.js"]
BE_Service["services/razorpayService.js"]
BE_Schema["prisma/schema.prisma"]
BE_Checkout["routes/checkout.js"]
BE_Tables["routes/tables.js"]
end
subgraph "External"
RP_API["Razorpay API"]
DB["Database"]
end
FE_Checkout --> BE_Payments
FE_Cart --> BE_Payments
FE_Checkout --> FE_Razorpay
FE_TableQR --> BE_Tables
FE_Razorpay --> RP_API
BE_Payments --> BE_Service
BE_Payments --> DB
BE_Service --> RP_API
BE_Checkout --> DB
BE_Tables --> DB
```

**Diagram sources**
- [payments.js:1-347](file://biryanibox-backend/routes/payments.js#L1-L347)
- [razorpayService.js:1-138](file://biryanibox-backend/services/razorpayService.js#L1-L138)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [Checkout.jsx:1-560](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L560)
- [Cart.jsx:1-1778](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L1778)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [TableQR.jsx:1-153](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L153)

**Section sources**
- [README.md:1-163](file://biryanibox-backend/README.md#L1-L163)

## Core Components
- Payments route: Creates a Razorpay order session, verifies checkout signature, returns order payment status, and processes webhooks.
- Razorpay service: Encapsulates API calls, Basic auth, HMAC verification for checkout and webhooks, error normalization, and payment mode detection.
- Checkout route: Computes final totals, determines payment method, creates orders atomically, and sets initial payment status.
- Frontend Checkout page: Collects delivery details, spice preferences, coupons, and orchestrates the Razorpay modal and verification.
- Cart page: Handles guest checkout with table tokens, manages payment mode detection, and provides enhanced user feedback.
- Razorpay utility: Lazily loads the Razorpay script, opens the modal, and returns the signed payload or dismissal result.
- Table QR component: Manages QR token generation, validation, and expiry for secure dine-in ordering.
- Database schema: Defines Order fields for payment tracking and a dedicated Payment model for provider records.

Key responsibilities:
- Server-side amount authority: Amounts always come from the Order row, never from client input.
- Signature verification: Both checkout callback and webhook payloads are validated before state changes.
- Idempotency and retries: Reusing existing provider orders and safe transitions prevent duplicate charges.
- Transactional integrity: Order creation, item insertion, stock deduction, and loyalty updates occur within a single transaction.
- Environment detection: Automatic detection of test vs live payment modes based on Razorpay key prefixes.
- Secure table access: QR tokens provide time-limited authentication for dine-in customers.
- **Enhanced**: Mode propagation ensures clients receive accurate payment environment information.

**Section sources**
- [payments.js:1-347](file://biryanibox-backend/routes/payments.js#L1-L347)
- [razorpayService.js:1-138](file://biryanibox-backend/services/razorpayService.js#L1-L138)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [Checkout.jsx:1-560](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L560)
- [Cart.jsx:1-1778](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L1778)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [TableQR.jsx:1-153](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L153)
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)

## Architecture Overview
The payment flow follows a strict separation between client and server trust boundaries. The client never decides the charge amount; it only initiates a session and submits a signed payload. The server authorizes the request, verifies cryptographic signatures, reconciles with the provider, and updates both Payment and Order records atomically.

```mermaid
sequenceDiagram
participant Client as "Checkout.jsx / Cart.jsx"
participant FE as "utils/razorpay.js"
participant API as "payments.js"
participant Svc as "razorpayService.js"
participant DB as "Prisma (Order/Payment)"
participant RP as "Razorpay API"
Client->>API : POST /api/payments/create {order_id}
API->>Svc : Detect payment mode
Svc-->>API : mode (test/live/unconfigured)
API->>DB : Load Order (amount authoritative)
API->>Svc : Create provider order (paise)
Svc->>RP : POST /orders
RP-->>Svc : Provider order id
Svc-->>API : Provider order
API->>DB : Upsert Payment (created)
API-->>Client : Session {key_id, razorpay_order_id, amount, currency, mode, order}
Client->>FE : openRazorpayCheckout(session)
FE->>RP : Open modal
RP-->>FE : Signed payload or failure
FE-->>Client : {razorpay_order_id, razorpay_payment_id, razorpay_signature}
Client->>API : POST /api/payments/verify {payload}
API->>Svc : Verify checkout signature
Svc-->>API : true/false
API->>RP : Fetch payment by id
RP-->>API : Payment entity
API->>DB : Update Payment (paid) + Order (payment_status=paid)
API-->>Client : Verified result
RP-->>API : Webhook events (captured/refund)
API->>DB : Update Payment/Order based on event
```

**Diagram sources**
- [payments.js:34-200](file://biryanibox-backend/routes/payments.js#L34-L200)
- [payments.js:233-318](file://biryanibox-backend/routes/payments.js#L233-L318)
- [razorpayService.js:71-103](file://biryanibox-backend/services/razorpayService.js#L71-L103)
- [Checkout.jsx:111-158](file://biryanibox-frontend/src/pages/Checkout.jsx#L111-L158)
- [Cart.jsx:829-886](file://biryanibox-frontend/src/pages/Cart.jsx#L829-L886)
- [razorpay.js:59-100](file://biryanibox-frontend/src/utils/razorpay.js#L59-L100)

## Detailed Component Analysis

### Payments Route
Responsibilities:
- Authorize customers to pay only their own orders.
- Derive amount from the Order row and convert rupees to paise once.
- Reuse an existing provider order if a session was already created.
- Create a Payment record and return a session for the frontend.
- Verify the checkout signature, reconcile with the provider, and update Payment and Order atomically.
- Expose a read-only endpoint for payment status.
- Process webhooks for captured, failed, and refund events.
- Return payment mode information alongside session data.

Security and correctness highlights:
- Amount authority: The server reads `order.total` and converts to paise; client values are ignored.
- Signature verification: HMAC-SHA256 over `razorpay_order_id|razorpay_payment_id`.
- Provider reconciliation: Fetches the actual payment to confirm amount and capture state.
- Safe transitions: Prevents downgrading a paid order on failures; uses transactions for consistency.
- Webhook ordering: Mounted with raw body parsing before JSON middleware so HMAC is computed over exact bytes.
- **Enhanced**: Mode propagation includes `mode` field alongside `key_id` to ensure client uses matching environment.

Error handling:
- 404 when order is missing.
- 403 when the user cannot pay the order.
- 409 for cancelled or already-paid orders.
- 400 for invalid signatures or mismatched amounts.
- 402 when the provider reports an incomplete payment.
- 503 when webhook secret is not configured; 500 for processing errors.

```mermaid
flowchart TD
Start(["POST /create"]) --> LoadOrder["Load Order by id"]
LoadOrder --> Found{"Order found?"}
Found -- No --> NotFound["404 Not Found"]
Found -- Yes --> Auth["Authorize customer"]
Auth --> Allowed{"Authorized?"}
Allowed -- No --> Forbidden["403 Forbidden"]
Allowed -- Yes --> StateCheck{"Cancelled or Paid?"}
StateCheck -- Cancelled --> ConflictCancel["409 Cancelled"]
StateCheck -- Paid --> ConflictPaid["409 Already Paid"]
StateCheck -- OK --> Amount["Convert total to paise"]
Amount --> Positive{"Amount > 0?"}
Positive -- No --> BadAmount["400 Nothing to pay"]
Positive -- Yes --> FloorCheck{"Amount >= ₹1?"}
FloorCheck -- No --> TooSmall["400 AMOUNT_TOO_SMALL"]
FloorCheck -- Yes --> Existing{"Existing 'created' session?"}
Existing -- Yes --> Reuse["Reuse provider order"]
Existing -- No --> CreateProvider["Create provider order"]
CreateProvider --> UpsertPayment["Upsert Payment (created)"]
Reuse --> ReturnSession["Return session with mode"]
UpsertPayment --> ReturnSession
ReturnSession --> End(["Response"])
```

**Diagram sources**
- [payments.js:34-112](file://biryanibox-backend/routes/payments.js#L34-L112)

**Section sources**
- [payments.js:1-347](file://biryanibox-backend/routes/payments.js#L1-L347)

### Razorpay Service Layer
Responsibilities:
- Provide configuration checks for API keys and webhook secret.
- Build Basic auth headers and call the Razorpay REST API with timeouts.
- Normalize provider errors into structured objects with codes and messages.
- Create provider orders and fetch payment details.
- Verify checkout signature and webhook signature using HMAC-SHA256.
- Detect payment environment mode from Razorpay key prefixes.

Design notes:
- Avoids SDK dependency by using native fetch and crypto.
- Uses constant-time comparison for signatures.
- Distinguishes network, provider, and configuration errors with explicit codes.
- **Enhanced**: Mode detection reads from key prefix (`rzp_test_` / `rzp_live_`) instead of separate configuration, returning `'unconfigured'` or `'unknown'` for missing keys.

**Section sources**
- [razorpayService.js:1-138](file://biryanibox-backend/services/razorpayService.js#L1-L138)

### Checkout Route
Responsibilities:
- Validate cart items and menu availability.
- Compute subtotal, gift card usage, coupon discount, and dynamic delivery fee.
- Determine payment method: cash, gift card, mixed, or gateway-backed methods.
- Create order and items inside a transaction, deduct ingredient stock, and award loyalty points.
- Set initial payment status: `cod` for cash, `unpaid` for gateway payments.

Integration with payments:
- Gateway payments remain `unpaid` until `/api/payments/verify` confirms the signature and provider state.
- Cash orders are immediately marked `cod`, bypassing online verification.

**Section sources**
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)

### Frontend Checkout Page
Responsibilities:
- Collect order type, delivery address, notes, knock preference, spice level, special instructions, and reward coupons.
- Call the checkout endpoint to place the order.
- For non-cash methods, create a payment session and open the Razorpay modal.
- Submit the signed payload to `/api/payments/verify`.
- Display success, pending, or failed states and allow retry.
- **Enhanced**: Shows "Test mode" badge when payment mode is detected as test, providing clear visual feedback about the payment environment.

User experience considerations:
- Closing the modal leaves the order intact; the success screen offers a retry.
- Delivery pricing is debounced and shown inline.
- Coupon application is immediate; backend validation remains authoritative.
- **Enhanced**: Improved error messaging and payment status indicators with test mode awareness.

**Section sources**
- [Checkout.jsx:1-560](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L560)

### Frontend Cart Page
Responsibilities:
- Handle guest checkout with table token validation.
- Manage payment session creation and Razorpay modal orchestration.
- Track payment mode and display appropriate user feedback.
- Provide enhanced error handling and retry mechanisms.
- **Enhanced**: Improved payment mode detection and user feedback for edge cases, including test mode indicators.

Key features:
- Guest checkout support via table QR codes.
- Real-time payment status tracking.
- Enhanced error handling for various payment scenarios.
- **New**: Test mode detection and user notification through the `session.mode` field.

**Section sources**
- [Cart.jsx:1-1778](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L1778)

### Frontend Razorpay Utility
Responsibilities:
- Lazily load the Razorpay global script and cache it.
- Handle race conditions where the global disappears after a hard reload.
- Open the modal with server-provided session data.
- Resolve with the signed payload or `{ dismissed: true }`; reject on gateway failure.

Reliability patterns:
- Single script injection guard.
- Promise settling ensures one outcome even if multiple callbacks fire.
- Clear error messages for network or loading failures.

**Section sources**
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)

### Data Model and Relationships
The payment domain centers around two models:
- Order: Holds business totals, payment method, and payment status.
- Payment: Stores provider identifiers, amount in paise, signature, method, and lifecycle status.

Relationships:
- One Payment per Order via unique constraints.
- Optional User linkage for auditability.
- Cascade delete on Payment when its Order is removed.

```mermaid
erDiagram
ORDER {
string id PK
string order_number UK
float subtotal
float total
string status
string payment_method
string payment_status
datetime paid_at
}
PAYMENT {
string id PK
string order_id UK FK
string user_id
string provider
string provider_order_id UK
string provider_payment_id UK
string signature
int amount
string currency
string status
string method
datetime verified_at
}
ORDER ||--o| PAYMENT : "has one"
```

**Diagram sources**
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)

**Section sources**
- [schema.prisma:186-279](file://biryanibox-backend/prisma/schema.prisma#L186-L279)
- [schema.prisma:1058-1094](file://biryanibox-backend/prisma/schema.prisma#L1058-L1094)

## Payment Mode Detection

### Enhanced Mode Detection System
The payment system now automatically detects whether it's operating in test or live mode based on Razorpay key prefixes, eliminating manual configuration drift and preventing accidental live charges during development.

**How it works:**
- The `razorpayService.mode()` function examines the Razorpay key ID prefix
- `rzp_test_` prefix → returns `'test'` mode
- `rzp_live_` prefix → returns `'live'` mode  
- Missing or unknown prefix → returns `'unconfigured'` or `'unknown'`

**Server-side implementation:**
- Boot logging shows current mode: `[Payments] Razorpay mode: test — test keys charge no money`
- Production warnings when test keys are used in production environment
- Configuration endpoint exposes mode without exposing secrets via `/api/payments/config`

**Client-side integration:**
- `POST /api/payments/create` returns `mode` field alongside `key_id`
- Frontend displays "Test mode" badge when mode is detected as test
- Ensures browser never holds a key that disagrees with server configuration
- Payment session responses include mode information for consistent user feedback

**Security benefits:**
- Prevents accidental live charges during development
- Provides clear visual feedback about payment environment
- Eliminates configuration drift between server and client
- **Enhanced**: Comprehensive error handling for unconfigured payment systems

**Section sources**
- [razorpayService.js:15-24](file://biryanibox-backend/services/razorpayService.js#L15-L24)
- [server.js:115-126](file://biryanibox-backend/server.js#L115-L126)
- [payments.js:77-116](file://biryanibox-backend/routes/payments.js#L77-L116)
- [payments.js:215-226](file://biryanibox-backend/routes/payments.js#L215-L226)
- [Cart.jsx:833-840](file://biryanibox-frontend/src/pages/Cart.jsx#L833-L840)
- [Checkout.jsx:516-518](file://biryanibox-frontend/src/pages/Checkout.jsx#L516-L518)

## Table Token Integration

### Secure Dine-In Ordering System
The table token system provides secure, time-limited authentication for dine-in customers scanning QR codes at restaurant tables.

**Token Generation & Management:**
- Staff generates QR tokens through the dashboard interface
- Tokens are cryptographically random (18 bytes base64url encoded)
- Each token has a configurable expiry (default 30 days)
- Tokens are stored securely in the database with expiration timestamps

**QR Code Flow:**
- Table QR component generates URLs with embedded tokens: `/?table=N&qr=<token>`
- Frontend validates tokens against server-side database
- Expired tokens are rejected with appropriate user feedback
- Token caching reduces database queries for repeated scans

**Security Features:**
- Tokens are staff-only endpoints, never exposed in normal table payloads
- Server validates tokens against QR token database before processing orders
- Stale or expired cards are refused at the server level
- Unique constraints prevent token reuse across different tables

**Integration Points:**
- Cart page includes `table_token` in order payload for dine-in orders
- Backend validates tokens before accepting orders
- Table QR component handles token refresh and expiry management
- Success banner maintains table session context for repeat orders

**User Experience:**
- Seamless ordering experience for dine-in customers
- Visual feedback for token validity and expiry
- Graceful fallback when tokens are unavailable
- Persistent table session across order cycles

**Section sources**
- [TableQR.jsx:16-51](file://biryanibox-frontend/src/components/TableQR.jsx#L16-L51)
- [Cart.jsx:896-897](file://biryanibox-frontend/src/pages/Cart.jsx#L896-L897)
- [schema.prisma:1-9](file://biryanibox-backend/prisma/migrations/20261204121500_table_qr_tokens/migration.sql#L1-L9)

## User Feedback Enhancements

### Improved Error Handling and Status Indicators
The payment system now provides enhanced user feedback for various edge cases and error scenarios, with particular focus on payment mode visibility.

**Payment Mode Feedback:**
- "Test mode" badge displayed prominently when operating in test environment
- Clear messaging about test charges not being real money
- Visual distinction between test and live payment flows
- Consistent mode indication across all payment-related UI components

**Edge Case Handling:**
- Insufficient funds detection with specific error messages
- Network connectivity issues with retry suggestions
- Invalid payment signatures with clear next steps
- Expired payment sessions with automatic renewal prompts
- **Enhanced**: Better error handling for unconfigured payment systems

**Status Communication:**
- Real-time payment status updates during modal interactions
- Clear success/failure indicators with actionable next steps
- Order tracking integration for post-payment visibility
- Retry mechanisms for transient failures
- **Enhanced**: Test mode awareness in all payment status displays

**Accessibility Improvements:**
- Screen reader friendly error messages
- High contrast status indicators
- Consistent error message formatting
- Keyboard navigation support for payment flows

**Section sources**
- [Cart.jsx:492-494](file://biryanibox-frontend/src/pages/Cart.jsx#L492-L494)
- [Checkout.jsx:516-518](file://biryanibox-frontend/src/pages/Checkout.jsx#L516-L518)
- [payments.js:57-63](file://biryanibox-backend/routes/payments.js#L57-L63)

## Dependency Analysis
The payment subsystem depends on:
- Prisma client for Order and Payment queries and transactions.
- Razorpay service for provider interactions and signature verification.
- Frontend utilities for script loading and modal orchestration.
- Checkout route for order creation and initial payment status determination.
- Table QR service for secure dine-in authentication.

```mermaid
graph LR
CheckoutJSX["Checkout.jsx"] --> PaymentsRoute["payments.js"]
CheckoutJSX --> RazorpayUtil["utils/razorpay.js"]
CartJSX["Cart.jsx"] --> PaymentsRoute
CartJSX --> RazorpayUtil
TableQR["TableQR.jsx"] --> TablesRoute["tables.js"]
RazorpayUtil --> RazorpayAPI["Razorpay API"]
PaymentsRoute --> RazorpayService["razorpayService.js"]
PaymentsRoute --> Prisma["Prisma (Order/Payment)"]
RazorpayService --> RazorpayAPI
CheckoutRoute["checkout.js"] --> Prisma
TablesRoute --> Prisma
```

**Diagram sources**
- [payments.js:1-347](file://biryanibox-backend/routes/payments.js#L1-L347)
- [razorpayService.js:1-138](file://biryanibox-backend/services/razorpayService.js#L1-L138)
- [Checkout.jsx:1-560](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L560)
- [Cart.jsx:1-1778](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L1778)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [TableQR.jsx:1-153](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L153)

**Section sources**
- [payments.js:1-347](file://biryanibox-backend/routes/payments.js#L1-L347)
- [razorpayService.js:1-138](file://biryanibox-backend/services/razorpayService.js#L1-L138)
- [Checkout.jsx:1-560](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L560)
- [Cart.jsx:1-1778](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L1778)
- [razorpay.js:1-101](file://biryanibox-frontend/src/utils/razorpay.js#L1-L101)
- [checkout.js:83-351](file://biryanibox-backend/routes/checkout.js#L83-L351)
- [TableQR.jsx:1-153](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L153)

## Performance Considerations
- Lazy script loading: The Razorpay script is loaded only when needed and cached to avoid duplicate injections.
- Debounced pricing: Delivery fee calculation is throttled to reduce unnecessary API calls while typing.
- Minimal network calls: The server reuses existing provider orders to avoid creating abandoned sessions.
- Transactional writes: Order creation, item insertion, stock deduction, and loyalty updates are grouped in a single transaction to reduce round-trips and ensure consistency.
- Timeout protection: Provider calls use a timeout to avoid hanging requests under poor connectivity.
- **Enhanced**: Token caching for QR codes reduces database queries for repeated table scans.
- **Enhanced**: Payment mode detection is performed once at startup and cached for subsequent requests.
- **Enhanced**: Mode information is included in payment session responses to avoid additional configuration calls.

## Troubleshooting Guide
Common issues and resolutions:
- "Razorpay is not configured": Ensure environment variables for key ID and secret are set.
- "Webhook secret is not configured": Configure the webhook secret; otherwise, the webhook endpoint returns 503.
- "Signature verification failed": Check that the correct webhook secret and checkout secret are used; verify HMAC computation matches the expected format.
- "Payment does not match this order": The provider payment amount or order id differs from the stored session; restart the payment flow.
- "Payment is not complete yet": The provider has not finalized capture; prompt the user to retry after a short delay.
- "Could not reach Razorpay": Network or DNS issue; check connectivity and retry.
- Duplicate or abandoned sessions: The create endpoint reuses an existing 'created' session with the same amount; no new provider order is minted.
- **"Test mode" unexpected charges**: Verify Razorpay key prefix and environment configuration.
- **QR token expired**: Generate a new token from the staff dashboard; expired tokens are automatically rejected.
- **Payment mode mismatch**: Ensure frontend receives the same mode as the server; check network responses.
- **"Unconfigured" mode**: Check that RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are properly set in environment variables.

Operational tips:
- Inspect the Payment record's `status`, `error_code`, and `error_message` for diagnostics.
- Use the order payment status endpoint to reflect pending vs paid states in the UI.
- Confirm webhook mounting order: raw body parsing must precede JSON parsing so HMAC is computed over exact bytes.
- Monitor boot logs for payment mode detection and configuration warnings.
- Use the public config endpoint to verify payment setup without exposing secrets.
- **Enhanced**: Check for production warnings when test keys are deployed to production environments.
- **Enhanced**: Verify that the `/api/payments/config` endpoint returns the expected mode value.

**Section sources**
- [payments.js:34-200](file://biryanibox-backend/routes/payments.js#L34-L200)
- [payments.js:233-318](file://biryanibox-backend/routes/payments.js#L233-L318)
- [razorpayService.js:29-69](file://biryanibox-backend/services/razorpayService.js#L29-L69)
- [server.js:115-126](file://biryanibox-backend/server.js#L115-L126)

## Conclusion
The payment integration enforces strong security and consistency by keeping monetary authority on the server, verifying all provider responses cryptographically, and updating related records atomically. The frontend focuses on user experience and reliable modal handling, while the backend coordinates provider sessions, signature verification, and reconciliation through well-defined endpoints and a lean service layer. 

**Enhanced capabilities** now include automatic payment mode detection that prevents accidental live charges, comprehensive table token integration for secure dine-in ordering, and improved user feedback for edge cases. With proper configuration and monitoring, this design supports robust online payments for dine-in, pickup, and delivery orders while providing clear operational visibility and security guarantees. The enhanced mode detection system ensures that test and live environments are clearly distinguished, preventing costly mistakes during development and deployment.