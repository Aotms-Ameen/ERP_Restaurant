# Loyalty & Rewards API

<cite>
**Referenced Files in This Document**
- [loyalty.js](file://biryanibox-backend/routes/loyalty.js)
- [giftCards.js](file://biryanibox-backend/routes/giftCards.js)
- [reviews.js](file://biryanibox-backend/routes/reviews.js)
- [Feedback.js](file://biryanibox-backend/routes/Feedback.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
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
10. [Appendices](#appendices)

## Introduction
This document provides comprehensive API documentation for the loyalty program and rewards features of Biryani Box. It covers point accumulation, tier progression, reward redemption, gift card purchasing and redemption, transaction history, review submission and rating systems, customer feedback management, and related data models. The goal is to help developers integrate loyalty mechanics, coupon-like promotions, and customer engagement workflows into their applications.

## Project Structure
The loyalty and rewards functionality lives primarily under the backend routes:
- Loyalty points, tiers, transactions, and referral bonuses are implemented in `routes/loyalty.js`.
- Gift card purchase, validation, partial redemption, and transaction history are implemented in `routes/giftCards.js`.
- Reviews and ratings are implemented in `routes/reviews.js`.
- Customer feedback with owner/manager replies is implemented in `routes/Feedback.js`.
- Data models for loyalty, gift cards, reviews, and feedback are defined in `prisma/schema.prisma`.

```mermaid
graph TB
subgraph "Backend Routes"
L["Loyalty Routes<br/>points, tiers, earn, redeem, referral"]
G["Gift Card Routes<br/>purchase, validate, redeem, transactions"]
R["Review Routes<br/>list, create, feature, delete"]
F["Feedback Routes<br/>submit, read, reply, mark-all-read"]
end
subgraph "Data Layer"
P["Prisma Client"]
DB[("PostgreSQL")]
end
L --> P
G --> P
R --> P
F --> P
P --> DB
```

**Diagram sources**
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [reviews.js:1-101](file://biryanibox-backend/routes/reviews.js#L1-L101)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

**Section sources**
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [reviews.js:1-101](file://biryanibox-backend/routes/reviews.js#L1-L101)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

## Core Components
- Loyalty Points and Tiers:
  - Rules endpoint exposes point rules for earning points.
  - Tier listing returns all tiers sorted by minimum points.
  - User profile endpoint returns current tier, next tier, points to next tier, and applicable rules.
  - Earn endpoint awards points based on rule and optionally bonus for high-value orders.
  - Redeem endpoint deducts points and records a ledger entry.
  - Referral endpoint awards points when a referred user exists.
  - Transactions endpoint lists earned/redeemed entries with order references.

- Gift Cards:
  - Validation endpoint checks code, status, and expiry without consuming the card.
  - Purchase endpoint creates a card, generates a unique code, sets expiry, and emails the recipient.
  - My cards and sent cards endpoints list active cards or cards purchased by the authenticated user.
  - Redeem endpoint supports partial use; marks card used when balance reaches zero.
  - Transaction history endpoint lists usage per card with order references.

- Reviews and Ratings:
  - List endpoint supports filtering by featured and menu item.
  - Create endpoint validates rating, updates menu item average rating, and folds relations.
  - Feature toggle and delete endpoints are restricted to staff roles.

- Feedback Management:
  - Public submit endpoint normalizes category and stores feedback.
  - Owner/Manager endpoints support role-aware read flags, reply storage, and email notifications.
  - Mark-all-read bulk operation supports both owner and manager roles.

**Section sources**
- [loyalty.js:18-186](file://biryanibox-backend/routes/loyalty.js#L18-L186)
- [giftCards.js:59-279](file://biryanibox-backend/routes/giftCards.js#L59-L279)
- [reviews.js:17-101](file://biryanibox-backend/routes/reviews.js#L17-L101)
- [Feedback.js:71-236](file://biryanibox-backend/routes/Feedback.js#L71-L236)

## Architecture Overview
The system uses Express routes backed by Prisma and PostgreSQL. Authentication middleware protects sensitive endpoints. Email integration via Resend sends gift card codes and feedback replies asynchronously.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Loyalty as "Loyalty Route"
participant Gift as "Gift Card Route"
participant Review as "Review Route"
participant Feed as "Feedback Route"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
participant Email as "Resend Email"
Client->>Loyalty : POST /api/loyalty/earn
Loyalty->>Prisma : Update user points + create ledger
Prisma->>DB : Persist changes
Loyalty-->>Client : { success, data, total_points_earned }
Client->>Gift : POST /api/gift-cards (purchase)
Gift->>Prisma : Create card + set expiry
Gift->>Email : Send code to receiver
Gift-->>Client : { success, data }
Client->>Review : POST /api/reviews (create)
Review->>Prisma : Save review + update avg rating
Review-->>Client : { success, data }
Client->>Feed : POST /api/feedback (public)
Feed->>Prisma : Save normalized feedback
Feed-->>Client : { success, data }
```

**Diagram sources**
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [reviews.js:33-75](file://biryanibox-backend/routes/reviews.js#L33-L75)
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)

## Detailed Component Analysis

### Loyalty Program Endpoints
- GET /api/loyalty/rules
  - Purpose: Return point earning rules.
  - Response includes rule keys and point values.

- GET /api/loyalty/tiers
  - Purpose: List all loyalty tiers ordered by minimum points.
  - Use case: Display tier ladder and thresholds.

- GET /api/loyalty/:userId
  - Purpose: Retrieve user loyalty profile including current tier, next tier, points to next tier, and rules.
  - Requires authentication for protected access.

- GET /api/loyalty/:userId/transactions
  - Purpose: Fetch loyalty ledger entries for a user, folded with order references.
  - Ordering is newest first.

- POST /api/loyalty/earn
  - Purpose: Award points based on rule; auto-bonus for orders above threshold.
  - Input fields include user_id, order_id, rule, order_total, description.
  - Creates ledger entries and increments user points.

- POST /api/loyalty/redeem
  - Purpose: Deduct points and record redemption ledger entry.
  - Validates sufficient points before deduction.

- POST /api/loyalty/referral
  - Purpose: Award points to referrer when referred user exists.
  - Normalizes email and verifies referred user role.

```mermaid
flowchart TD
Start(["POST /api/loyalty/earn"]) --> ValidateRule["Validate rule and compute base points"]
ValidateRule --> CheckBonus{"Order total > threshold?"}
CheckBonus --> |Yes| AddBonus["Add bonus points"]
CheckBonus --> |No| SkipBonus["Skip bonus"]
AddBonus --> UpdatePoints["Increment user loyalty_points"]
SkipBonus --> UpdatePoints
UpdatePoints --> VerifyUser{"User exists?"}
VerifyUser --> |No| NotFound["Return 404"]
VerifyUser --> |Yes| CreateLedger["Create earn ledger row(s)"]
CreateLedger --> Respond["Return success with ledger rows and total earned"]
NotFound --> End(["End"])
Respond --> End
```

**Diagram sources**
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)

**Section sources**
- [loyalty.js:18-186](file://biryanibox-backend/routes/loyalty.js#L18-L186)

### Gift Card Endpoints
- GET /api/gift-cards/validate/:code
  - Purpose: Validate card code, status, and expiry without consuming it.
  - Returns code, balance, denomination, status, and names.

- GET /api/gift-cards
  - Purpose: Admin-only listing of all gift cards.
  - Requires owner or manager authorization.

- GET /api/gift-cards/my
  - Purpose: List active gift cards assigned to the authenticated user’s email.

- GET /api/gift-cards/sent
  - Purpose: List gift cards purchased by the authenticated user.

- GET /api/gift-cards/:id
  - Purpose: Retrieve a specific gift card by id.

- POST /api/gift-cards
  - Purpose: Purchase a gift card, generate unique code, set expiry, and email receiver.
  - Supports optional logged-in sender detection and delivery method.

- POST /api/gift-cards/redeem
  - Purpose: Redeem partial or full balance; mark card used when balance reaches zero.
  - Records transaction and returns remaining balance.

- GET /api/gift-cards/:id/transactions
  - Purpose: List redemption transactions for a card, folded with order references.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Gift as "Gift Card Route"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
participant Email as "Resend Email"
Client->>Gift : POST /api/gift-cards (purchase)
Gift->>Prisma : Create card with code, balance, expiry
Gift->>Email : Send code to receiver_email
Gift-->>Client : { success, data }
Client->>Gift : POST /api/gift-cards/redeem
Gift->>Prisma : Update balance; mark used if zero
Gift->>Prisma : Create gift_card_transaction
Gift-->>Client : { amount_used, remaining_balance, status }
```

**Diagram sources**
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)

**Section sources**
- [giftCards.js:59-279](file://biryanibox-backend/routes/giftCards.js#L59-L279)

### Reviews and Rating System
- GET /api/reviews
  - Purpose: List reviews with optional filters for featured and menu item.
  - Includes user and menu item details.

- POST /api/reviews
  - Purpose: Submit a review with validated rating; update menu item average rating.
  - Staff can set featured flag; customers cannot override it.

- PATCH /api/reviews/:id/featured
  - Purpose: Toggle featured status; restricted to owner/manager.

- DELETE /api/reviews/:id
  - Purpose: Delete a review; restricted to owner/manager.

```mermaid
flowchart TD
Start(["POST /api/reviews"]) --> ValidateRating["Validate rating integer 1..5"]
ValidateRating --> BuildData["Build review data from request"]
BuildData --> CreateReview["Create review in DB"]
CreateReview --> UpdateAvg{"Has menu_item_id?"}
UpdateAvg --> |Yes| ComputeAvg["Aggregate average rating"]
ComputeAvg --> SetAvg["Update menuItem.rating"]
UpdateAvg --> |No| SkipAvg["Skip average update"]
SetAvg --> FoldRelations["Fold relations for response"]
SkipAvg --> FoldRelations
FoldRelations --> Respond["Return created review"]
```

**Diagram sources**
- [reviews.js:33-75](file://biryanibox-backend/routes/reviews.js#L33-L75)

**Section sources**
- [reviews.js:17-101](file://biryanibox-backend/routes/reviews.js#L17-L101)

### Customer Feedback Management
- GET /api/feedback
  - Purpose: Role-aware listing with filters for read status and category.
  - Attaches virtual role fields for owner/manager views.

- POST /api/feedback
  - Purpose: Public submission; normalizes category and validates required fields.

- PATCH /api/feedback/:id/read
  - Purpose: Mark feedback as read for caller’s role only.

- PATCH /api/feedback/mark-all-read
  - Purpose: Bulk mark unread feedback as read for caller’s role.

- POST /api/feedback/:id/reply
  - Purpose: Save reply under caller’s role field and optionally send email notification.

- DELETE /api/feedback/:id
  - Purpose: Delete feedback; restricted to owner.

```mermaid
sequenceDiagram
participant Client as "Client App"
participant Feed as "Feedback Route"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
participant Email as "Resend Email"
Client->>Feed : POST /api/feedback (public)
Feed->>Prisma : Normalize category + save feedback
Feed-->>Client : { success, data }
Client->>Feed : POST /api/feedback/ : id/reply (owner/manager)
Feed->>Prisma : Save role-specific reply + timestamps
Feed->>Email : Send reply email to customer
Feed-->>Client : { success, data, email_sent }
```

**Diagram sources**
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)
- [Feedback.js:158-224](file://biryanibox-backend/routes/Feedback.js#L158-L224)

**Section sources**
- [Feedback.js:71-236](file://biryanibox-backend/routes/Feedback.js#L71-L236)

## Dependency Analysis
- Routes depend on Prisma client for database operations.
- Authentication middleware protects sensitive endpoints.
- Email service integrates via Resend for gift card codes and feedback replies.
- Data models define relationships between users, orders, reviews, feedback, loyalty transactions, and gift cards.

```mermaid
classDiagram
class User {
+string id
+string name
+string email
+int loyalty_points
+int order_count
+float total_spent
}
class Order {
+string id
+string order_number
+float subtotal
+float total
+string status
}
class LoyaltyTier {
+string id
+string name
+int min_points
+int max_points
+float discount_percent
+string[] perks
}
class LoyaltyTransaction {
+string id
+string user_id
+string order_id
+string type
+int points
+string description
}
class GiftCard {
+string id
+string code
+float denomination
+float balance
+string status
+datetime expiry_date
}
class GiftCardTransaction {
+string id
+string gift_card_id
+string order_id
+float amount_used
}
class Review {
+string id
+string user_id
+string menu_item_id
+string order_id
+int rating
+string review_text
+bool is_featured
}
class Feedback {
+string id
+string customer_id
+string customer_email
+int rating
+string message
+string category
}
User "1" --> "*" LoyaltyTransaction : "has"
Order "1" --> "*" LoyaltyTransaction : "referenced by"
User "1" --> "*" GiftCard : "sent_by_user_id"
GiftCard "1" --> "*" GiftCardTransaction : "has"
Order "1" --> "*" GiftCardTransaction : "redeemed_by_order_id"
User "1" --> "*" Review : "author"
MenuItem "1" --> "*" Review : "target"
User "1" --> "*" Feedback : "customer"
Order "1" --> "*" Feedback : "linked"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:480-504](file://biryanibox-backend/prisma/schema.prisma#L480-L504)
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

**Section sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:480-504](file://biryanibox-backend/prisma/schema.prisma#L480-L504)
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)

## Performance Considerations
- Ledger writes:
  - Point earnings may create multiple ledger rows (base and bonus). Batched writes reduce round-trips but still require individual inserts for auditability.
- Relation folding:
  - Folding order references avoids N+1 queries by pre-selecting needed fields.
- Expiry checks:
  - Gift card validation and redemption perform date comparisons; ensure indexes on status and expiry where possible.
- Aggregation:
  - Menu item average rating uses aggregation; consider caching averages if review volume is high.
- Email sending:
  - Asynchronous email sends avoid blocking responses; handle failures gracefully and log errors.

## Troubleshooting Guide
- Insufficient points:
  - Redemption returns a 400 error when user points are less than requested.
- Invalid or expired gift card:
  - Validation returns 400 for inactive or expired cards; redemption also checks expiry and marks expired.
- Unknown user or order:
  - Earn and referral endpoints return 404 if user does not exist; stale order ids are safely nullified.
- Review rating validation:
  - Non-integer or out-of-range ratings return 400.
- Feedback normalization:
  - Category normalization maps common inputs to canonical values; missing email returns 400.

**Section sources**
- [loyalty.js:136-155](file://biryanibox-backend/routes/loyalty.js#L136-L155)
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [reviews.js:33-75](file://biryanibox-backend/routes/reviews.js#L33-L75)
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)

## Conclusion
The loyalty and rewards APIs provide a robust foundation for point-based engagement, tier progression, gift card commerce, and customer feedback. By leveraging clear endpoints, safe reference handling, and role-aware operations, integrators can implement engaging reward programs while maintaining data integrity and performance.

## Appendices

### Loyalty Tier Calculation Summary
- Current tier is determined by finding the highest tier whose minimum points are less than or equal to the user’s points.
- Next tier is the lowest tier with a minimum points greater than the user’s points.
- Points to next tier equals next tier’s minimum points minus current points.

```mermaid
flowchart TD
A["User points"] --> B["Load tiers sorted by min_points"]
B --> C["Find current tier: last tier <= points"]
B --> D["Find next tier: first tier > points"]
C --> E["Compute points_to_next = next.min_points - points"]
D --> E
E --> F["Return current_tier, next_tier, points_to_next"]
```

**Diagram sources**
- [loyalty.js:23-55](file://biryanibox-backend/routes/loyalty.js#L23-L55)

### Coupon and Promotional Campaign Integration Notes
- The schema includes fields for coupon discounts and tier discounts on orders, indicating support for promotional campaigns.
- Announcements model includes offer fields such as discount percentage, scope, and target items, enabling campaign-driven promotions.
- Frontend displays announcements with offer badges and integrates them into order flows.

**Section sources**
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:896-932](file://biryanibox-backend/prisma/schema.prisma#L896-L932)