# Gift Cards

<cite>
**Referenced Files in This Document**
- [GiftCards.jsx](file://biryanibox-frontend/src/pages/GiftCards.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [giftCards.js](file://biryanibox-backend/routes/giftCards.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [smoke.js](file://biryanibox-backend/scripts/smoke.js)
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
This document explains the Gift Cards feature end to end. It covers how users purchase gift cards, select denominations, enter recipient information, and receive codes via email. It also documents code generation, partial redemption, balance tracking, transaction history, checkout integration, security measures, backend API behavior, and responsive design for mobile use.

## Project Structure
The Gift Cards feature spans a React frontend page, an API client layer, Express routes, and Postgres models through Prisma.

```mermaid
graph TB
subgraph "Frontend"
GC["GiftCards.jsx"]
API["services/api.js"]
CART["Cart.jsx"]
end
subgraph "Backend"
ROUTE["routes/giftCards.js"]
PRISMA["prisma/schema.prisma"]
end
GC --> API
CART --> API
API --> ROUTE
ROUTE --> PRISMA
```

**Diagram sources**
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)
- [api.js:260-270](file://biryanibox-frontend/src/services/api.js#L260-L270)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)

**Section sources**
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)
- [api.js:260-270](file://biryanibox-frontend/src/services/api.js#L260-L270)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)

## Core Components
- Frontend Gift Cards page: multi-step purchase flow, received/sent card views, partial redemption UI, auto-refresh, and copy-to-clipboard.
- API client: centralized gift card endpoints including purchase, validate, redeem, my cards, sent cards, and single card retrieval.
- Backend routes: validation, purchase with unique code generation and email delivery, partial/full redemption, transaction recording, and transaction history.
- Data models: GiftCard and GiftCardTransaction stored in Postgres with indexes and relations to orders and users.

Key responsibilities:
- Purchase: create a card, generate a unique code, set expiry, persist metadata, and send email.
- Redemption: support partial or full use, update balance, mark used when fully spent, record transactions.
- Validation: read-only check for active status and expiry without consuming funds.
- History: list transactions per card with related order references.

**Section sources**
- [GiftCards.jsx:160-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L160-L546)
- [api.js:260-270](file://biryanibox-frontend/src/services/api.js#L260-L270)
- [giftCards.js:59-279](file://biryanibox-backend/routes/giftCards.js#L59-L279)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)

## Architecture Overview
The gift card system is a typical client-server flow with secure authentication, email delivery, and transactional updates.

```mermaid
sequenceDiagram
participant User as "User"
participant Page as "GiftCards.jsx"
participant Client as "api.js"
participant Route as "giftCards.js"
participant DB as "Postgres (Prisma)"
participant Email as "Resend Email"
User->>Page : Select denomination + sender/recipient
Page->>Client : POST /gift-cards (purchase)
Client->>Route : POST /gift-cards
Route->>DB : Create GiftCard (code, balance, expiry)
Route-->>Client : { success, data }
Route->>Email : Send gift card email
Route-->>Page : Card created response
Page->>Client : GET /gift-cards/my or /sent
Client->>Route : GET /gift-cards/my|/sent
Route->>DB : Query cards by user/email
DB-->>Route : Cards
Route-->>Page : Cards list
User->>Page : Enter amount to redeem
Page->>Client : POST /gift-cards/redeem
Client->>Route : POST /gift-cards/redeem
Route->>DB : Update balance, status, record transaction
DB-->>Route : Updated card + transaction
Route-->>Page : { amount_used, remaining_balance, status }
```

**Diagram sources**
- [GiftCards.jsx:199-220](file://biryanibox-frontend/src/pages/GiftCards.jsx#L199-L220)
- [api.js:260-270](file://biryanibox-frontend/src/services/api.js#L260-L270)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

## Detailed Component Analysis

### Gift Card Purchase Flow
The purchase flow guides users through selecting a denomination, entering sender and recipient details, reviewing, and sending. The frontend validates required fields, calls the purchase endpoint, and shows the generated code on success.

```mermaid
flowchart TD
Start(["Start Purchase"]) --> Step1["Step 1: Select Amount"]
Step1 --> Step2["Step 2: Sender & Recipient Details"]
Step2 --> Step3["Step 3: Review & Confirm"]
Step3 --> Validate{"All fields valid?"}
Validate --> |No| ShowError["Show validation error"]
ShowError --> Step2
Validate --> |Yes| CallPurchase["Call POST /gift-cards"]
CallPurchase --> Success{"Purchase succeeded?"}
Success --> |No| HandleError["Display error message"]
HandleError --> Step3
Success --> |Yes| ShowCode["Show generated code<br/>and confirm email sent"]
ShowCode --> End(["End"])
```

**Diagram sources**
- [GiftCards.jsx:387-534](file://biryanibox-frontend/src/pages/GiftCards.jsx#L387-L534)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)

Key behaviors:
- Denomination selection supports preset values and custom input.
- Sender fields can be pre-filled from the logged-in user.
- Receiver email is mandatory; the code is emailed immediately after creation.
- On success, the generated code is displayed and can be copied.

**Section sources**
- [GiftCards.jsx:164-226](file://biryanibox-frontend/src/pages/GiftCards.jsx#L164-L226)
- [GiftCards.jsx:387-534](file://biryanibox-frontend/src/pages/GiftCards.jsx#L387-L534)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)

### Gift Card Generation and Delivery
Unique codes are generated server-side using cryptographic randomness. Each card receives a one-year expiry and is persisted before asynchronous email delivery.

```mermaid
flowchart TD
GenStart(["Create Gift Card"]) --> Generate["Generate unique code"]
Generate --> SetExpiry["Set expiry_date = now + 1 year"]
SetExpiry --> Persist["Persist GiftCard row"]
Persist --> EmailSend["Send email via Resend"]
EmailSend --> MarkSent["Mark email_sent = true"]
MarkSent --> GenEnd(["Done"])
```

**Diagram sources**
- [giftCards.js:45-49](file://biryanibox-backend/routes/giftCards.js#L45-L49)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)

Notes:
- Code format uses random hex segments prefixed with a brand token.
- Expiry is calculated once at creation time.
- Email delivery is non-blocking; failure does not prevent card creation.

**Section sources**
- [giftCards.js:45-49](file://biryanibox-backend/routes/giftCards.js#L45-L49)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)

### Gift Card Redemption and Balance Management
Redemption supports partial or full use. The backend validates the code, checks status and expiry, computes usage, updates balance, marks the card used when balance reaches zero, and records a transaction.

```mermaid
flowchart TD
RedeemStart(["Redeem Request"]) --> ValidateCode["Validate code and status"]
ValidateCode --> CheckExpiry{"Expired?"}
CheckExpiry --> |Yes| Expire["Mark expired and reject"]
CheckExpiry --> |No| CalcAmount["Compute amount_to_use vs balance"]
CalcAmount --> UpdateCard["Update balance and status if fully used"]
UpdateCard --> RecordTx["Record GiftCardTransaction"]
RecordTx --> RedeemEnd(["Return amount_used, remaining_balance, status"])
```

**Diagram sources**
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

Frontend behavior:
- Users can enter a specific amount or choose quick amounts up to the current balance.
- Success messages show amount used and remaining balance.
- Auto-refresh updates balances shortly after redemption.

**Section sources**
- [GiftCards.jsx:24-158](file://biryanibox-frontend/src/pages/GiftCards.jsx#L24-L158)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

### Checkout Integration
During checkout, users can apply a gift card code to reduce the order total. The cart page displays applied card info, allows partial amount selection, and shows remaining balance.

```mermaid
sequenceDiagram
participant Cart as "Cart.jsx"
participant Client as "api.js"
participant Route as "giftCards.js"
Cart->>Client : Validate gift card code
Client->>Route : GET /gift-cards/validate/ : code
Route-->>Client : { success, data : { code, balance, ... } }
Cart->>Client : Apply selected amount
Client->>Route : POST /gift-cards/redeem
Route-->>Client : { amount_used, remaining_balance, status }
Cart-->>Cart : Update totals and display remaining balance
```

**Diagram sources**
- [Cart.jsx:1100-1155](file://biryanibox-frontend/src/pages/Cart.jsx#L1100-L1155)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

**Section sources**
- [Cart.jsx:1100-1155](file://biryanibox-frontend/src/pages/Cart.jsx#L1100-L1155)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)

### Transaction History
Each redemption creates a transaction linked to the gift card and optionally to an order. The transaction history endpoint returns these records with folded order references.

```mermaid
erDiagram
GIFT_CARD {
string id PK
string code UK
float denomination
float balance
string status
datetime expiry_date
boolean email_sent
datetime redeemed_at
}
GIFT_CARD_TRANSACTION {
string id PK
string gift_card_id FK
string order_id FK
float amount_used
datetime used_at
}
ORDER {
string id PK
string order_number UK
float total
}
GIFT_CARD ||--o{ GIFT_CARD_TRANSACTION : "has many"
ORDER ||--o{ GIFT_CARD_TRANSACTION : "referenced by"
```

**Diagram sources**
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)
- [giftCards.js:265-277](file://biryanibox-backend/routes/giftCards.js#L265-L277)

**Section sources**
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)
- [giftCards.js:265-277](file://biryanibox-backend/routes/giftCards.js#L265-L277)

### Security Measures and Fraud Prevention
Security controls include:
- Unique, cryptographically generated codes.
- Status enforcement: only active cards can be redeemed.
- Expiry checks that mark expired cards and reject redemption.
- Protected endpoints requiring authentication where applicable.
- Lowercasing and trimming receiver emails to ensure consistent matching.
- Optional detection of logged-in sender to link purchases to users.

Validation and protection points:
- Validation endpoint returns card info without consuming funds.
- Redemption rejects invalid codes, already used/expired cards, and invalid amounts.
- Transactions are recorded for auditability.

**Section sources**
- [giftCards.js:45-49](file://biryanibox-backend/routes/giftCards.js#L45-L49)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

### Responsive Design and Mobile Capabilities
The Gift Cards page uses Tailwind CSS utilities and responsive grid layouts to adapt across devices. Key responsive patterns:
- Grid switches from single column on small screens to two columns on medium and larger screens.
- Buttons and inputs scale appropriately for touch interactions.
- Copy-to-clipboard and quick-pick buttons are optimized for mobile usability.

Mobile-friendly features:
- Partial-use input and quick amounts are easy to tap.
- Auto-refresh runs silently in the background without blocking UI.
- Sent and Received tabs provide clear navigation on smaller viewports.

**Section sources**
- [GiftCards.jsx:254-341](file://biryanibox-frontend/src/pages/GiftCards.jsx#L254-L341)
- [GiftCards.jsx:285-341](file://biryanibox-frontend/src/pages/GiftCards.jsx#L285-L341)

## Dependency Analysis
The gift card feature depends on several layers:

```mermaid
graph LR
A["GiftCards.jsx"] --> B["api.js"]
B --> C["giftCards.js"]
C --> D["schema.prisma"]
C --> E["Resend Email"]
A --> F["Cart.jsx"]
F --> B
```

**Diagram sources**
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)
- [api.js:260-270](file://biryanibox-frontend/src/services/api.js#L260-L270)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)
- [Cart.jsx:1100-1155](file://biryanibox-frontend/src/pages/Cart.jsx#L1100-L1155)

Coupling and cohesion:
- Frontend components depend on a single API client module for gift card operations.
- Backend routes encapsulate all gift card business logic, keeping models and email concerns together.
- Data models define clear relations between gift cards, transactions, orders, and users.

External dependencies:
- Resend for email delivery.
- Prisma for database access and relation folding.
- Authentication middleware protects certain endpoints.

**Section sources**
- [api.js:260-270](file://biryanibox-frontend/src/services/api.js#L260-L270)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)

## Performance Considerations
- Silent auto-refresh polls every 30 seconds to keep balances current without showing loading spinners.
- Redemption updates are atomic: balance, status, and transaction are written in sequence.
- Validation endpoint avoids side effects, making it safe for frequent checkout checks.
- Indexes on status, sent_by_user_id, and gift_card_id optimize common queries.

Recommendations:
- Consider rate limiting purchase and redemption endpoints to prevent abuse.
- Cache frequently accessed card metadata for short-lived sessions if needed.
- Monitor email delivery failures and implement retries for critical notifications.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Invalid or missing receiver email: Ensure receiver_email is provided; the backend requires it for creation.
- Redeem fails due to invalid amount: Verify amount_to_use is positive and less than or equal to the current balance.
- Card marked expired: Check expiry_date; expired cards cannot be redeemed.
- Reuse of spent card: After full redemption, the card status becomes used and further redemptions return a not found error.
- Email not received: Email sending is asynchronous; verify Resend configuration and logs.

Verification flows validated by smoke tests:
- Creation persists correct balance and lowercased receiver email.
- Validation returns expected card data.
- Partial redemption reduces balance and keeps card active.
- Full redemption marks card used and records transaction.
- Reusing a spent card returns a 404.

**Section sources**
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [smoke.js:896-928](file://biryanibox-backend/scripts/smoke.js#L896-L928)

## Conclusion
The Gift Cards feature provides a complete lifecycle from purchase to redemption, with robust validation, secure code generation, partial-use support, and transaction history. The frontend offers an intuitive, responsive experience, while the backend enforces security and integrity through protected endpoints, expiry checks, and relational data modeling. Integration with checkout enables seamless application of credits, and email delivery ensures recipients receive their codes promptly.