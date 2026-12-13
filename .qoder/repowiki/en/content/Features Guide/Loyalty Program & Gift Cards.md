# Loyalty Program & Gift Cards

<cite>
**Referenced Files in This Document**
- [loyalty.js](file://biryanibox-backend/routes/loyalty.js)
- [giftCards.js](file://biryanibox-backend/routes/giftCards.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [GiftCards.jsx](file://biryanibox-frontend/src/pages/GiftCards.jsx)
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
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
This document explains the Loyalty Program and Gift Card system for Biryani Box. It covers tier-based rewards, point accumulation rules, tier progression, reward redemption, gift card purchase flow, balance checking, partial redemption during checkout, transaction tracking, coupon integration, and the customer loyalty dashboard. It also documents backend logic for point transactions, gift card validation, and fulfillment, along with example API endpoints and calculation flows.

## Project Structure
The loyalty and gift card features span a small set of focused backend routes, a Prisma data schema, and frontend pages that display balances, tiers, and purchase flows.

```mermaid
graph TB
subgraph "Frontend"
GH["GiftCards.jsx"]
OH["OrderHistory.jsx"]
CT["Cart.jsx"]
end
subgraph "Backend Routes"
LR["routes/loyalty.js"]
GR["routes/giftCards.js"]
end
subgraph "Data Layer"
PR["prisma/schema.prisma"]
end
GH --> GR
OH --> LR
CT --> GR
LR --> PR
GR --> PR
```

**Diagram sources**
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)
- [OrderHistory.jsx:692-937](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L692-L937)
- [Cart.jsx:603-1100](file://biryanibox-frontend/src/pages/Cart.jsx#L603-L1100)

**Section sources**
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)
- [OrderHistory.jsx:692-937](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L692-L937)
- [Cart.jsx:603-1100](file://biryanibox-frontend/src/pages/Cart.jsx#L603-L1100)

## Core Components
- Loyalty points rules and tier management are exposed through dedicated endpoints. Points are awarded for order placement, high-value orders, feedback, and referrals. Tiers are stored as database records and used to compute current and next tier status.
- Gift cards support purchase, email delivery, validation, partial or full redemption, and transaction history. They remain active until the balance reaches zero, at which point they are marked used.
- The frontend provides a gift card purchase flow, received/sent card views, and a loyalty dashboard showing points, tier progress, available coupons, and transaction history.

Key responsibilities:
- Backend routes handle business logic, input validation, ledger updates, and transaction recording.
- Prisma models define relational integrity between users, orders, loyalty transactions, gift cards, and gift card transactions.
- Frontend components render dashboards, orchestrate API calls, and manage user interactions such as applying coupons and redeeming gift cards.

**Section sources**
- [loyalty.js:10-186](file://biryanibox-backend/routes/loyalty.js#L10-L186)
- [giftCards.js:45-279](file://biryanibox-backend/routes/giftCards.js#L45-L279)
- [schema.prisma:81-87](file://biryanibox-backend/prisma/schema.prisma#L81-L87)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)
- [GiftCards.jsx:160-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L160-L546)
- [OrderHistory.jsx:692-937](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L692-L937)
- [Cart.jsx:603-1100](file://biryanibox-frontend/src/pages/Cart.jsx#L603-L1100)

## Architecture Overview
The system uses Express routes backed by Prisma and PostgreSQL. The frontend communicates via REST APIs. Data integrity is enforced through foreign keys and indexes on key columns.

```mermaid
sequenceDiagram
participant FE as "Frontend (GiftCards.jsx / OrderHistory.jsx)"
participant L as "Loyalty Route (loyalty.js)"
participant G as "Gift Card Route (giftCards.js)"
participant DB as "PostgreSQL (Prisma)"
FE->>L : GET /api/loyalty/ : userId
L->>DB : Read User + LoyaltyTier
DB-->>L : User points, tiers
L-->>FE : {points, current_tier, next_tier}
FE->>G : POST /api/gift-cards (purchase)
G->>DB : Create GiftCard + expiry
G-->>FE : {code, balance, status}
FE->>G : GET /api/gift-cards/validate/ : code
G->>DB : Find active card
DB-->>G : Card info
G-->>FE : {balance, denomination, status}
FE->>G : POST /api/gift-cards/redeem (partial/full)
G->>DB : Update balance, mark used if zero
G->>DB : Create GiftCardTransaction
G-->>FE : {amount_used, remaining_balance, status}
```

**Diagram sources**
- [loyalty.js:23-55](file://biryanibox-backend/routes/loyalty.js#L23-L55)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

## Detailed Component Analysis

### Loyalty Point Rules and Tier Progression
Points are awarded based on explicit rules. A bonus rule applies when an order exceeds a threshold. Tiers are stored in the database and sorted by minimum points; the current tier is determined by the highest threshold the user has met, and the next tier is the first tier above the current points.

```mermaid
flowchart TD
Start(["Earn Points"]) --> Rule{"Rule Type"}
Rule --> |order_placed| Base["+10 pts"]
Rule --> |feedback| Feedback["+5 pts"]
Rule --> |referral| Referral["+50 pts"]
Rule --> |custom| Custom["Use provided points"]
Base --> CheckHigh{"Order total > 500?"}
CheckHigh --> |Yes| Bonus["+25 pts bonus"]
CheckHigh --> |No| SkipBonus["No bonus"]
Feedback --> Total["Compute totalPts"]
Referral --> Total
Custom --> Total
Bonus --> Total
SkipBonus --> Total
Total --> UpdateUser["Increment user.loyalty_points"]
UpdateUser --> Ledger["Create LoyaltyTransaction(s)"]
Ledger --> End(["Done"])
```

**Diagram sources**
- [loyalty.js:10-21](file://biryanibox-backend/routes/loyalty.js#L10-L21)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)

Key behaviors:
- Points rules include base awards for order placement, feedback, and referral, plus a conditional bonus for high-value orders.
- The earn endpoint increments the user’s points atomically and records one or more ledger entries.
- Redemption decrements points only if sufficient balance exists and records a negative transaction.
- Referral award validates both referrer and referred user before crediting points.

API examples:
- GET /api/loyalty/rules returns the configured point rules.
- GET /api/loyalty/tiers returns all tiers ordered by minimum points.
- GET /api/loyalty/:userId returns user points, current tier, next tier, and points needed to reach the next tier.
- POST /api/loyalty/earn awards points based on rule and optional order total.
- POST /api/loyalty/redeem deducts points and records a redemption transaction.
- POST /api/loyalty/referral credits points for successful referral.

**Section sources**
- [loyalty.js:10-21](file://biryanibox-backend/routes/loyalty.js#L10-L21)
- [loyalty.js:23-55](file://biryanibox-backend/routes/loyalty.js#L23-L55)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)
- [loyalty.js:135-155](file://biryanibox-backend/routes/loyalty.js#L135-L155)
- [loyalty.js:157-184](file://biryanibox-backend/routes/loyalty.js#L157-L184)

### Gift Card Purchase, Validation, and Redemption
Gift cards are created with a unique code, denomination, initial balance equal to denomination, and a one-year expiry. The purchase flow can optionally detect the authenticated sender. Validation checks status and expiry without consuming the card. Redemption supports partial use; the card remains active until the balance reaches zero, after which it is marked used and linked to the redeeming order.

```mermaid
sequenceDiagram
participant Client as "Client"
participant GC as "Gift Card Route"
participant DB as "PostgreSQL"
Client->>GC : POST /api/gift-cards {denomination, receiver_email, ...}
GC->>DB : Create GiftCard (code, balance=denomination, expiry=+1y)
GC-->>Client : {code, balance, status}
Client->>GC : GET /api/gift-cards/validate/ : code
GC->>DB : Find active card, check expiry
DB-->>GC : Card info
GC-->>Client : {code, balance, denomination, status}
Client->>GC : POST /api/gift-cards/redeem {code, amount_to_use?, order_id?}
GC->>DB : Update balance, mark used if zero
GC->>DB : Create GiftCardTransaction
GC-->>Client : {amount_used, remaining_balance, status}
```

**Diagram sources**
- [giftCards.js:45-57](file://biryanibox-backend/routes/giftCards.js#L45-L57)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

API examples:
- POST /api/gift-cards creates a gift card and emails the code to the receiver.
- GET /api/gift-cards/validate/:code returns card details without consuming it.
- POST /api/gift-cards/redeem performs partial or full redemption and logs a transaction.
- GET /api/gift-cards/my lists active cards for the logged-in receiver.
- GET /api/gift-cards/sent lists cards sent by the logged-in sender.
- GET /api/gift-cards/:id/transactions lists redemption transactions for a card.

Frontend behavior:
- The Gift Cards page guides users through selecting an amount, entering sender and recipient details, reviewing, and sending. After purchase, the code is shown and can be copied. Received cards show balance, progress bar, and partial-use controls. Sent cards show status and redemption timestamps.

**Section sources**
- [giftCards.js:45-57](file://biryanibox-backend/routes/giftCards.js#L45-L57)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [GiftCards.jsx:160-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L160-L546)

### Customer Loyalty Dashboard
The dashboard displays total points, current tier, next tier, points-to-next, and how to earn points. It also shows reward coupons and transaction history.

```mermaid
flowchart TD
Load(["Load Dashboard"]) --> FetchPoints["Fetch user points and tiers"]
FetchPoints --> ComputeTier["Determine current and next tier"]
ComputeTier --> ShowPoints["Display points and redeemable value"]
ShowPoints --> ShowTiers["Show tier ladder and progress"]
ShowTiers --> ShowCoupons["List active reward coupons"]
ShowCoupons --> ShowTransactions["Render points transaction history"]
ShowTransactions --> End(["Dashboard Ready"])
```

**Diagram sources**
- [OrderHistory.jsx:692-937](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L692-L937)

Key behaviors:
- Points are displayed alongside an approximate redeemable value derived from points.
- Tier thresholds are computed locally in the frontend using defined ranges; the backend supplies points and tier metadata.
- Reward coupons are filtered into active vs used/expired sets.
- Transaction history is rendered from loyalty transactions returned by the backend.

**Section sources**
- [OrderHistory.jsx:692-937](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L692-L937)

### Coupon Integration and Promotional Campaign Management
Coupons are stored as part of the user record and applied during checkout. Orders track coupon discount amounts separately from gift card discounts and tier discounts. Promotional announcements may include offer fields, though the primary coupon mechanism integrates with reward coupons and order totals.

```mermaid
flowchart TD
Cart(["Cart"]) --> ApplyCoupon["Validate active reward coupon"]
ApplyCoupon --> ApplyGift["Validate gift card balance"]
ApplyGift --> ComputeDiscounts["Compute coupon_discount, gift_card_discount, tier_discount"]
ComputeDiscounts --> SubmitOrder["Submit order with breakdown"]
SubmitOrder --> Persist["Persist order with discount fields"]
Persist --> Track["Track usage in order history and dashboard"]
```

**Diagram sources**
- [Cart.jsx:603-1100](file://biryanibox-frontend/src/pages/Cart.jsx#L603-L1100)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

Key behaviors:
- Active reward coupons are validated against the logged-in user’s reward_coupons array.
- Gift card validation occurs before application; invalid or zero-balance cards are rejected.
- Order totals subtract coupon and gift card discounts, with separate fields persisted.
- The dashboard and order history reflect applied discounts.

**Section sources**
- [Cart.jsx:603-1100](file://biryanibox-frontend/src/pages/Cart.jsx#L603-L1100)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

### Backend Logic for Point Transactions and Gift Card Validation
Point transactions update the user’s loyalty_points atomically and create ledger entries. Gift card validation ensures the card is active and not expired. Redemption enforces partial or full use, updates balance, marks the card used when fully consumed, and records a transaction.

```mermaid
classDiagram
class User {
+String id
+Int loyalty_points
+Json reward_coupons
}
class LoyaltyTier {
+String name
+Int min_points
+Float discount_percent
+String[] perks
}
class LoyaltyTransaction {
+String user_id
+String order_id
+String type
+Int points
+String description
}
class GiftCard {
+String code
+Float denomination
+Float balance
+String status
+DateTime expiry_date
}
class GiftCardTransaction {
+String gift_card_id
+String order_id
+Float amount_used
}
User "1" --> "*" LoyaltyTransaction : "has many"
Order "1" --> "*" LoyaltyTransaction : "linked by order_id"
GiftCard "1" --> "*" GiftCardTransaction : "has many"
Order "1" --> "*" GiftCardTransaction : "linked by order_id"
```

**Diagram sources**
- [schema.prisma:81-87](file://biryanibox-backend/prisma/schema.prisma#L81-L87)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

Validation and safety patterns:
- Safe order ID resolution prevents failures when client-supplied order IDs reference purged orders.
- Expiry checks update card status to expired when necessary.
- Partial redemption clamps requested amounts to available balance and persists fractional usage.

**Section sources**
- [loyalty.js:72-78](file://biryanibox-backend/routes/loyalty.js#L72-L78)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)
- [giftCards.js:51-57](file://biryanibox-backend/routes/giftCards.js#L51-L57)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

## Dependency Analysis
The loyalty and gift card modules depend on shared utilities and middleware:

```mermaid
graph LR
LR["routes/loyalty.js"] --> AUTH["middleware/auth.js"]
LR --> SER["utils/serialize.js"]
LR --> PRISMA["config/prisma.js"]
GR["routes/giftCards.js"] --> AUTH
GR --> SER
GR --> PRISMA
GR --> EMAIL["Resend Email"]
PRISMA --> SCHEMA["prisma/schema.prisma"]
```

**Diagram sources**
- [loyalty.js:1-8](file://biryanibox-backend/routes/loyalty.js#L1-L8)
- [giftCards.js:1-8](file://biryanibox-backend/routes/giftCards.js#L1-L8)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

Key dependencies:
- Authentication middleware protects sensitive endpoints.
- Serialization helpers normalize IDs and fold relations for consistent responses.
- Prisma config connects to PostgreSQL and exposes typed models.
- Resend email service sends gift card codes asynchronously.

**Section sources**
- [loyalty.js:1-8](file://biryanibox-backend/routes/loyalty.js#L1-L8)
- [giftCards.js:1-8](file://biryanibox-backend/routes/giftCards.js#L1-L8)

## Performance Considerations
- Use indexed queries for frequent filters such as user_id, status, and created_at to minimize latency.
- Avoid unnecessary joins; fold relations only when required by the response shape.
- Prefer atomic updates for point increments/decrements to prevent race conditions.
- Validate inputs early to reduce database round-trips.
- For gift card redemption, clamp requested amounts to available balance to avoid extra retries.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Insufficient points: Ensure the user has enough loyalty_points before calling redeem. The backend returns a clear error when balance is insufficient.
- Invalid gift card code: Validate the code via the validate endpoint before attempting redemption. Expired or inactive cards return specific messages.
- Purged order references: If order_id refers to a deleted order, the safeOrderId helper stores null instead of failing the insert.
- Email delivery: If Resend is not configured, the server logs a message and continues creation; verify environment configuration for production.

Verification examples:
- Smoke tests confirm gift card creation, validation, partial redemption, transaction persistence, and reuse rejection.

**Section sources**
- [loyalty.js:135-155](file://biryanibox-backend/routes/loyalty.js#L135-L155)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [smoke.js:896-928](file://biryanibox-backend/scripts/smoke.js#L896-L928)

## Conclusion
The Loyalty Program and Gift Card system provides a robust, tiered rewards experience with clear point rules, transparent tier progression, and flexible gift card operations. Backend routes enforce data integrity, while the frontend offers intuitive dashboards and purchase flows. Coupon integration and promotional fields allow layered discounts, and transaction histories ensure traceability across points and gift card usage.

[No sources needed since this section summarizes without analyzing specific files]