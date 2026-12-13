# Customer Engagement

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [reviews.js](file://biryanibox-backend/routes/reviews.js)
- [Feedback.js](file://biryanibox-backend/routes/Feedback.js)
- [loyalty.js](file://biryanibox-backend/routes/loyalty.js)
- [giftCards.js](file://biryanibox-backend/routes/giftCards.js)
</cite>

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Data Retention and Privacy](#data-retention-and-privacy)
9. [Troubleshooting Guide](#troubleshooting-guide)
10. [Conclusion](#conclusion)

## Introduction
This document describes the customer engagement data model and its runtime behavior for notifications, reviews, feedback, loyalty, and gift cards. It explains how each entity is structured, how user-specific filtering works, how approvals and read states are tracked, how points and tiers progress automatically, and how gift cards enforce one-time use while maintaining a transaction history. It also covers retention, privacy, and performance considerations for high-volume notification and review queries.

## Project Structure
The customer engagement domain spans:
- A single Prisma schema defining entities such as Notification, Review, Feedback, LoyaltyTier, LoyaltyTransaction, GiftCard, and GiftCardTransaction.
- Express routes implementing inbox listing, marking read, featured review toggling, dual-track feedback replies, loyalty point earning and redemption, and gift card purchase, validation, partial redemption, and transaction history.

```mermaid
graph TB
subgraph "API Layer"
N["notifications.js"]
R["reviews.js"]
F["Feedback.js"]
L["loyalty.js"]
G["giftCards.js"]
end
subgraph "Data Layer"
S["schema.prisma"]
end
N --> S
R --> S
F --> S
L --> S
G --> S
```

**Diagram sources**
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [reviews.js:1-101](file://biryanibox-backend/routes/reviews.js#L1-L101)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [schema.prisma:457-755](file://biryanibox-backend/prisma/schema.prisma#L457-L755)

**Section sources**
- [schema.prisma:457-755](file://biryanibox-backend/prisma/schema.prisma#L457-L755)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [reviews.js:1-101](file://biryanibox-backend/routes/reviews.js#L1-L101)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)

## Core Components
- Notification: Per-user inbox with read/unread status and optimized indexes for inbox queries.
- Review: Rating system with optional order and menu item associations, featured flag, and staff-only featuring.
- Feedback: Dual-track approval workflow with separate owner and manager read/reply tracking and email responses.
- Loyalty program: Tier-based rewards, point accumulation ledger, automatic tier calculation, and referral bonuses.
- Gift Card: One-time use enforcement, balance tracking, expiry handling, and per-card transaction history.

**Section sources**
- [schema.prisma:457-755](file://biryanibox-backend/prisma/schema.prisma#L457-L755)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [reviews.js:1-101](file://biryanibox-backend/routes/reviews.js#L1-L101)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)

## Architecture Overview
The API layer exposes REST endpoints that validate inputs, enforce role-based access, and perform targeted database operations. The Prisma schema defines referential integrity, indexes, and timestamps.

```mermaid
sequenceDiagram
participant Client as "Client"
participant API as "Express Routes"
participant DB as "PostgreSQL via Prisma"
Client->>API : "GET /api/notifications"
API->>DB : "Query notifications by user_id"
DB-->>API : "Rows + unread count"
API-->>Client : "Inbox payload"
Client->>API : "PATCH /api/notifications/ : id/read"
API->>DB : "Mark is_read=true for owned row"
DB-->>API : "Updated row"
API-->>Client : "Success"
```

**Diagram sources**
- [notifications.js:8-51](file://biryanibox-backend/routes/notifications.js#L8-L51)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

## Detailed Component Analysis

### Notification Entity and Inbox System
- Fields include user-specific ownership, type, title, message, read status, and timestamps.
- Indexes optimize the common inbox patterns: filter by user and read status, and sort by creation time.
- Endpoints provide:
  - List recent notifications scoped to the authenticated user.
  - Count unread notifications for the same user.
  - Mark all unread as read for the user.
  - Mark a specific notification as read after verifying ownership.
  - Delete a notification only if it belongs to the current user.

```mermaid
flowchart TD
Start(["Request received"]) --> Scope["Filter by user_id"]
Scope --> ReadFlag{"is_read?"}
ReadFlag --> |List| Paginate["Order by created_at desc, take limit"]
ReadFlag --> |Count| UnreadCount["Count where is_read=false"]
Paginate --> Return["Return inbox items"]
UnreadCount --> Return
```

**Diagram sources**
- [notifications.js:8-31](file://biryanibox-backend/routes/notifications.js#L8-L31)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

**Section sources**
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

### Review Entity and Rating System
- Optional associations:
  - user_id links to the reviewer.
  - menu_item_id links to a dish.
  - order_id links to an order.
- Rating is required and validated server-side between 1 and 5.
- Featured flag can be toggled by staff roles; customer-supplied values are ignored.
- Creating a review updates the associated menu item’s average rating when a menu item is referenced.

```mermaid
classDiagram
class Review {
+string id
+string? user_id
+string? menu_item_id
+string? order_id
+int rating
+string? review_text
+string? reviewer_name
+string? reviewer_role
+bool is_featured
+datetime created_at
+datetime updatedAt
}
class User
class MenuItem
class Order
Review --> User : "optional author"
Review --> MenuItem : "optional dish"
Review --> Order : "optional order"
```

**Diagram sources**
- [schema.prisma:480-504](file://biryanibox-backend/prisma/schema.prisma#L480-L504)

```mermaid
sequenceDiagram
participant Client as "Client"
participant ReviewsAPI as "reviews.js"
participant DB as "PostgreSQL"
Client->>ReviewsAPI : "POST /api/reviews"
ReviewsAPI->>ReviewsAPI : "Validate rating 1..5"
ReviewsAPI->>DB : "Create Review"
alt menu_item_id provided
ReviewsAPI->>DB : "Aggregate avg rating"
ReviewsAPI->>DB : "Update menuItem.rating"
end
ReviewsAPI-->>Client : "Created review with relations"
```

**Diagram sources**
- [reviews.js:33-75](file://biryanibox-backend/routes/reviews.js#L33-L75)
- [schema.prisma:480-504](file://biryanibox-backend/prisma/schema.prisma#L480-L504)

**Section sources**
- [schema.prisma:480-504](file://biryanibox-backend/prisma/schema.prisma#L480-L504)
- [reviews.js:1-101](file://biryanibox-backend/routes/reviews.js#L1-L101)

### Feedback Entity and Dual-Track Approval Workflow
- Separate owner and manager tracks:
  - Owner track: is_read, read_by, read_at, owner_reply, owner_replied_by, owner_replied_at, reply_sent_email.
  - Manager track: manager_is_read, manager_read_by, manager_read_at, manager_reply, manager_replied_by, manager_replied_at, manager_reply_sent_email.
- Role-aware view normalizes which fields are exposed based on caller role.
- Endpoints support:
  - Public submission from customers.
  - Staff-only listing filtered by category and read state per role.
  - Marking read per role.
  - Bulk mark-all-read per role.
  - Reply per role with optional email response.
  - Owner-only deletion.

```mermaid
flowchart TD
Submit(["Customer submits feedback"]) --> Validate["Validate rating and email"]
Validate --> Create["Persist feedback (owner fields only)"]
Create --> Notify["Staff receives new feedback"]
StaffRead(["Owner or Manager reads"]) --> RoleCheck{"Role?"}
RoleCheck --> |Owner| OwnerRead["Set is_read, read_by, read_at"]
RoleCheck --> |Manager| ManagerRead["Set manager_is_read, manager_read_by, manager_read_at"]
Reply(["Staff replies"]) --> RoleReply{"Role?"}
RoleReply --> |Owner| OwnerReply["Set owner_reply, owner_replied_by, owner_replied_at"]
RoleReply --> |Manager| ManagerReply["Set manager_reply, manager_replied_by, manager_replied_at"]
OwnerReply --> EmailAttempt["Send email if configured"]
ManagerReply --> EmailAttempt
EmailAttempt --> Done(["Done"])
```

**Diagram sources**
- [Feedback.js:92-236](file://biryanibox-backend/routes/Feedback.js#L92-L236)
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)

**Section sources**
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)

### Loyalty Program Architecture
- Tiers define minimum points and discount percentages.
- Points rules award points for actions like placing orders, high-value orders, submitting feedback, and referrals.
- Automatic tier progression is computed client-side by comparing user points against tier thresholds.
- Ledger records every earn, redeem, expire, or adjust event with optional order linkage.

```mermaid
classDiagram
class LoyaltyTier {
+string id
+string name
+int min_points
+int? max_points
+float discount_percent
+string[] perks
}
class LoyaltyTransaction {
+string id
+string user_id
+string? order_id
+string type
+int points
+string? description
+datetime created_at
+datetime updatedAt
}
class User {
+int loyalty_points
}
LoyaltyTransaction --> User : "belongs to"
User --> LoyaltyTier : "current tier by min_points"
```

**Diagram sources**
- [schema.prisma:658-694](file://biryanibox-backend/prisma/schema.prisma#L658-L694)

```mermaid
sequenceDiagram
participant Client as "Client"
participant LoyaltyAPI as "loyalty.js"
participant DB as "PostgreSQL"
Client->>LoyaltyAPI : "POST /api/loyalty/earn"
LoyaltyAPI->>LoyaltyAPI : "Compute points by rule"
LoyaltyAPI->>DB : "Increment user.loyalty_points"
LoyaltyAPI->>DB : "Create LoyaltyTransaction (earn)"
alt bonus > 500
LoyaltyAPI->>DB : "Create bonus LoyaltyTransaction"
end
LoyaltyAPI-->>Client : "Ledger entries + total earned"
```

**Diagram sources**
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)
- [schema.prisma:658-694](file://biryanibox-backend/prisma/schema.prisma#L658-L694)

**Section sources**
- [schema.prisma:658-694](file://biryanibox-backend/prisma/schema.prisma#L658-L694)
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)

### Gift Card System
- Enforces one-time use through status transitions and redemption linkage.
- Tracks denomination, current balance, sender/receiver metadata, delivery method, expiry, and redemption details.
- Supports partial redemption; card remains active until balance reaches zero, then marked used.
- Transaction history records each usage with amount and optional order reference.

```mermaid
stateDiagram-v2
[*] --> Active
Active --> Expired : "expiry_date passed"
Active --> Used : "balance reaches 0"
Expired --> [*]
Used --> [*]
```

**Diagram sources**
- [giftCards.js:59-84](file://biryanibox-backend/routes/giftCards.js#L59-L84)
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)

```mermaid
sequenceDiagram
participant Client as "Client"
participant GC_API as "giftCards.js"
participant DB as "PostgreSQL"
Client->>GC_API : "POST /api/gift-cards/redeem"
GC_API->>DB : "Find active card by code"
GC_API->>GC_API : "Validate expiry and requested amount"
GC_API->>DB : "Update balance and status if fully used"
GC_API->>DB : "Create GiftCardTransaction"
GC_API-->>Client : "amount_used, remaining_balance, status"
```

**Diagram sources**
- [giftCards.js:203-263](file://biryanibox-backend/routes/giftCards.js#L203-L263)
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)

**Section sources**
- [schema.prisma:696-755](file://biryanibox-backend/prisma/schema.prisma#L696-L755)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)

## Dependency Analysis
- Notification depends on User; inbox queries filter by user_id and read status.
- Review optionally depends on User, MenuItem, and Order; menu item average rating is recalculated on create.
- Feedback references User and Order, plus multiple self-referencing User roles for read/reply tracking across owner and manager tracks.
- LoyaltyTransaction depends on User and optionally Order; tier progression is derived from User.loyalty_points.
- GiftCardTransaction depends on GiftCard and optionally Order; GiftCard status and balance drive redemption flow.

```mermaid
graph LR
User --> Notification
User --> Review
User --> Feedback
User --> LoyaltyTransaction
MenuItem --> Review
Order --> Review
Order --> Feedback
Order --> LoyaltyTransaction
Order --> GiftCardTransaction
GiftCard --> GiftCardTransaction
LoyaltyTier --> User
```

**Diagram sources**
- [schema.prisma:457-755](file://biryanibox-backend/prisma/schema.prisma#L457-L755)

**Section sources**
- [schema.prisma:457-755](file://biryanibox-backend/prisma/schema.prisma#L457-L755)

## Performance Considerations
- Notification inbox:
  - Use existing composite indexes on (user_id, is_read) and (user_id, created_at) to avoid full table scans.
  - Limit result sets with pagination or take limits to reduce payload size.
  - Batch mark-all-read operations to minimize round-trips.
- Review queries:
  - Filter by menu_item_id and is_featured using available indexes.
  - Avoid unnecessary joins; select only needed relation fields.
  - Recalculate averages only when a menu item association exists.
- Feedback:
  - Filter by category and role-specific read flags using existing indexes.
  - Use role-aware views to avoid exposing redundant fields.
- Loyalty:
  - Query transactions by user_id with created_at ordering; leverage index on (user_id, created_at).
  - Compute tier progression in memory from sorted tier list to avoid repeated DB calls.
- Gift Cards:
  - Validate by unique code; ensure status and expiry checks are early exits.
  - Record transactions immediately after balance update to maintain auditability.

[No sources needed since this section provides general guidance]

## Data Retention and Privacy
- Personal data:
  - Notifications store user_id and message content; scope all queries to the authenticated user.
  - Reviews may store reviewer_name and reviewer_role; allow staff to manage visibility and removal.
  - Feedback stores customer_name, customer_email, mobile_number, and messages; restrict access to authorized roles and sanitize outputs.
  - Loyalty stores user_id and points; protect endpoints with authentication and authorization.
  - Gift Cards store sender/receiver names and emails; treat as sensitive personal data.
- Retention recommendations:
  - Archive or purge old notifications beyond a defined retention window.
  - Anonymize or remove reviews tied to deleted users/orders where appropriate.
  - Redact or retain feedback according to legal and business requirements.
  - Audit loyalty transactions for compliance; consider archiving historical ledgers.
  - Securely archive gift card transactions and revoke codes after expiration or full redemption.
- Privacy controls:
  - Enforce role-based access for all endpoints.
  - Normalize and lowercase emails consistently to prevent duplicates and leakage.
  - Log minimal PII in error logs; mask sensitive fields in responses.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Notification not found:
  - Ensure the request includes a valid id and belongs to the authenticated user.
  - Verify the inbox endpoint filters by user_id before updating or deleting.
- Review rating invalid:
  - Confirm rating is an integer between 1 and 5.
  - Check that menu_item_id and order_id are valid strings when provided.
- Feedback reply fails:
  - Ensure the feedback has a customer_email before attempting email send.
  - Confirm the caller’s role matches the intended track (owner vs manager).
- Loyalty earn/redeem errors:
  - Validate user_id exists before incrementing/decrementing points.
  - For earn, verify order_id resolves to a real order or is null.
- Gift card validation or redemption issues:
  - Confirm code is uppercase and trimmed.
  - Check status is active and expiry_date is not in the past.
  - Ensure amount_to_use is positive and does not exceed balance.

**Section sources**
- [notifications.js:33-63](file://biryanibox-backend/routes/notifications.js#L33-L63)
- [reviews.js:33-98](file://biryanibox-backend/routes/reviews.js#L33-L98)
- [Feedback.js:125-236](file://biryanibox-backend/routes/Feedback.js#L125-L236)
- [loyalty.js:80-186](file://biryanibox-backend/routes/loyalty.js#L80-L186)
- [giftCards.js:59-279](file://biryanibox-backend/routes/giftCards.js#L59-L279)

## Conclusion
The customer engagement model provides robust, user-scoped, and role-aware features for notifications, reviews, feedback, loyalty, and gift cards. Indexes and careful query scoping support high-volume workloads. The dual-track feedback workflow, automatic tier progression, and one-time use gift card enforcement ensure operational clarity and data integrity. Applying the recommended retention and privacy practices will keep the system compliant and secure as it scales.

[No sources needed since this section summarizes without analyzing specific files]