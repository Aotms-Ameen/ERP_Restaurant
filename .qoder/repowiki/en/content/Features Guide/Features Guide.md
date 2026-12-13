# Features Guide

<cite>
**Referenced Files in This Document**
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [loyalty.js](file://biryanibox-backend/routes/loyalty.js)
- [giftCards.js](file://biryanibox-backend/routes/giftCards.js)
- [shifts.js](file://biryanibox-backend/routes/shifts.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [addresses.js](file://biryanibox-backend/routes/addresses.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [server.js](file://biryanibox-backend/server.js)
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
This guide documents the major features of the Biryani Box system: order management, delivery management, reservations, catering, loyalty program, gift cards, and staff management. It explains user workflows, status transitions, conflict detection, automated reminders, and integration points across the backend API and database schema.

## Project Structure
The backend is an Express application with feature-based route modules under `routes/`, shared middleware under `middleware/`, a Prisma data layer, and background jobs for reservations and catering reminders. The server wires all routes and starts periodic tasks.

```mermaid
graph TB
Client["Client Apps<br/>Web / Mobile"] --> Server["Express Server<br/>server.js"]
Server --> Orders["Orders Route<br/>orders.js"]
Server --> Deliveries["Deliveries Route<br/>deliveries.js"]
Server --> Reservations["Reservations Route<br/>reservations.js"]
Server --> Catering["Catering Route<br/>catering.js"]
Server --> Loyalty["Loyalty Route<br/>loyalty.js"]
Server --> GiftCards["Gift Cards Route<br/>giftCards.js"]
Server --> Shifts["Shifts Route<br/>shifts.js"]
Server --> Users["Users Route<br/>users.js"]
Server --> Tables["Tables Route<br/>tables.js"]
Server --> Addresses["Addresses Route<br/>addresses.js"]
Server --> Auth["Auth Middleware<br/>auth.js"]
Server --> DB["PostgreSQL via Prisma<br/>schema.prisma"]
Server --> Jobs["Background Jobs<br/>server.js"]
```

**Diagram sources**
- [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- [auth.js:23-56](file://biryanibox-backend/middleware/auth.js#L23-L56)
- [schema.prisma:25-29](file://biryanibox-backend/prisma/schema.prisma#L25-L29)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Core Components
- Order Management: multi-role lifecycle, kitchen queue, waiter/chef assignment, live tracking, financials, and guest QR ordering.
- Delivery Management: driver acceptance, dispatch gate, real-time location updates, stats, and live map endpoints.
- Reservations: table availability, conflict detection within ±30 minutes, automated table reservation, email notifications.
- Catering: event booking, quotation workflow, menu customization, reminder automation to staff and customers.
- Loyalty Program: tier-based rewards, point rules, earn/redeem/referral transactions, and transaction history.
- Gift Cards: code generation, validation, partial/full redemption, transaction ledger, and email delivery.
- Staff Management: shift check-in/out, active shifts, attendance flags, role-based access control, and performance fields.

**Section sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)
- [deliveries.js:69-153](file://biryanibox-backend/routes/deliveries.js#L69-L153)
- [reservations.js:55-103](file://biryanibox-backend/routes/reservations.js#L55-L103)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [loyalty.js:10-55](file://biryanibox-backend/routes/loyalty.js#L10-L55)
- [giftCards.js:45-84](file://biryanibox-backend/routes/giftCards.js#L45-L84)
- [shifts.js:30-114](file://biryanibox-backend/routes/shifts.js#L30-L114)

## Architecture Overview
The system uses role-based authorization, Prisma-managed Postgres tables, and scheduled background jobs. Orders integrate with inventory (ingredient stock), delivery pricing service, and notification utilities. Reservations and catering use email via Resend and in-app notifications.

```mermaid
sequenceDiagram
participant C as "Customer"
participant O as "Orders API"
participant P as "Prisma/DB"
participant N as "Notifications"
participant D as "Delivery Pricing Service"
C->>O : POST /api/orders
O->>P : Validate menu items & create order + items
O->>D : calculateDeliveryPrice() if delivery
D-->>O : deliveryFee or error
O->>P : Deduct ingredient stock
O->>N : Notify chefs, managers, riders/waiters
O-->>C : 201 Created with order + items
```

**Diagram sources**
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)

**Section sources**
- [orders.js:1-104](file://biryanibox-backend/routes/orders.js#L1-L104)
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)

## Detailed Component Analysis

### Order Management System
- Lifecycle and Status Transitions
  - States include pending, start_cooking, completed_cooking, dispatched, delivered, served, paid, cancelled.
  - Valid transitions are enforced per order type; dine-in/takeaway flow differs from delivery/pickup.
  - Role permissions restrict who can transition states (chef, waiter, manager, owner, delivery).

- Multi-Role Processing Workflow
  - Customers place orders; guests can order via table QR without signing in.
  - Waiters see only their zone’s orders; delivery waiters handle pickup/delivery.
  - Chefs receive immediate notifications when orders land in the kitchen queue.
  - Managers/owners get informational copies.

- Live Tracking and History
  - Customer live endpoint returns active orders with optional delivery record including rider location.
  - Public tracker endpoint exposes minimal order details for guest tracking.
  - Order history aggregates items and delivery records efficiently.

- Financials and Inventory
  - Financials endpoint computes revenue, cost of goods, profit margin, and breakeven metrics.
  - Ingredient stock is decremented on order creation based on menu recipes.

- Integration Points
  - Delivery pricing service calculates dynamic fees.
  - Notifications sent to chefs, managers, owners, and riders/waiters.
  - Table status set to occupied for dine-in orders.

```mermaid
flowchart TD
Start(["Place Order"]) --> Validate["Validate Items & Contact Details"]
Validate --> Price["Compute Subtotal & Delivery Fee"]
Price --> CreateOrder["Create Order + Items"]
CreateOrder --> DeductStock["Deduct Ingredients"]
DeductStock --> Notify["Notify Chefs / Managers / Riders"]
Notify --> DineIn{"Dine-in?"}
DineIn --> |Yes| OccupyTable["Mark Table Occupied"]
DineIn --> |No| End(["Return Order"])
OccupyTable --> End
```

**Diagram sources**
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)

**Section sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)
- [orders.js:106-153](file://biryanibox-backend/routes/orders.js#L106-L153)
- [orders.js:155-254](file://biryanibox-backend/routes/orders.js#L155-L254)
- [orders.js:321-434](file://biryanibox-backend/routes/orders.js#L321-L434)
- [orders.js:436-501](file://biryanibox-backend/routes/orders.js#L436-L501)
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)

### Delivery Management System
- Driver Assignment and Acceptance
  - Drivers view available deliveries and accept one at a time; race condition guarded by status update.
  - Skipped deliveries notify managers and track skip history.

- Dispatch Gate
  - Waiter/manager must dispatch before a driver can pick up; enforces operational control.

- Real-Time Tracking
  - Drivers update current location; live locations endpoint serves owner/manager dashboards.
  - Delivery status changes sync order status for accurate customer tracking.

- Stats and Completed Deliveries
  - Per-driver statistics include total deliveries, earnings, and skipped counts.
  - Completed list filters by status and driver scope.

```mermaid
sequenceDiagram
participant R as "Rider App"
participant D as "Deliveries API"
participant W as "Waiter/Manager"
participant O as "Orders API"
R->>D : GET /available
R->>D : POST / : id/accept
D-->>R : Assigned delivery
W->>D : PATCH / : id/dispatch
D->>O : Update order status to dispatched
D-->>W : Dispatched confirmation
R->>D : PATCH / : id/status (picked_up/in_transit/delivered/paid)
D->>O : Sync order status
D-->>R : Updated delivery
```

**Diagram sources**
- [deliveries.js:69-153](file://biryanibox-backend/routes/deliveries.js#L69-L153)
- [deliveries.js:199-293](file://biryanibox-backend/routes/deliveries.js#L199-L293)
- [deliveries.js:295-359](file://biryanibox-backend/routes/deliveries.js#L295-L359)

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)

### Reservation System
- Table Availability and Conflict Detection
  - Conflict check queries existing confirmed/pending reservations within ±30 minutes for the same table.
  - Frontend can call conflict check before confirming.

- Automated Assignment
  - Background job runs every 5 minutes to auto-reserve tables within 30 minutes of reservation time.
  - Notifies assigned waiter and managers/owners.

- Email Notifications
  - Confirmation, completion, and cancellation emails are sent to customers.

```mermaid
flowchart TD
Submit["Submit Reservation"] --> CheckConflict["Check Conflicts (±30 min)"]
CheckConflict --> |Conflict| Reject["Reject with conflicts"]
CheckConflict --> |OK| Create["Create Pending Reservation"]
Create --> NotifyStaff["Notify Managers"]
NotifyStaff --> EmailAck["Send Acknowledgement Email"]
EmailAck --> Confirm["Confirm Reservation"]
Confirm --> AutoReserve["Auto Reserve Table (Job)"]
AutoReserve --> NotifyWaiter["Notify Waiter"]
```

**Diagram sources**
- [reservations.js:55-103](file://biryanibox-backend/routes/reservations.js#L55-L103)
- [reservations.js:289-351](file://biryanibox-backend/routes/reservations.js#L289-L351)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

### Catering Management
- Event Booking and Menu Customization
  - Customers submit requests with event details, guest count, venue, and menu selections.
  - Owners/managers send quotations and confirm orders; price enforcement prevents confirmation without a quote.

- Reminder Notifications
  - Hourly job scans events happening tomorrow and sends in-app notifications and emails to staff and customers.
  - Guard flag ensures reminders are not sent twice.

- Completion and Cancellation Emails
  - Completion and cancellation flows send tailored HTML emails to customers.

```mermaid
sequenceDiagram
participant Cust as "Customer"
participant Cat as "Catering API"
participant Job as "Reminder Job"
participant Staff as "Staff In-App"
participant Mail as "Email Service"
Cust->>Cat : POST /catering (event details)
Cat->>Mail : Send acknowledgement
Cat->>Staff : Notify managers/owners
Note over Job,Cat : Every hour
Job->>Cat : Find events tomorrow
Cat->>Staff : Notify chefs/managers/owners
Cat->>Mail : Email staff + customer
Cat->>Cat : Mark reminder_24h_sent = true
```

**Diagram sources**
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

**Section sources**
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

### Loyalty Program
- Tier-Based Rewards
  - Tiers define minimum points and perks; current and next tiers computed per user.

- Point Accumulation Rules
  - Earn points for order placed, order above threshold, feedback, referral, or custom rules.
  - Extra bonus points automatically awarded for high-value orders.

- Redemption and Referrals
  - Redeem points against orders; referrals award points to referrer upon successful referred user lookup.

- Transaction Ledger
  - All earn/redeem/referral actions recorded with descriptions and optional order references.

```mermaid
classDiagram
class LoyaltyTier {
+string name
+int min_points
+float discount_percent
+string[] perks
}
class LoyaltyTransaction {
+string user_id
+string order_id
+string type
+int points
+string description
}
class User {
+int loyalty_points
+int order_count
+float total_spent
}
LoyaltyTier --> User : "tiers determine benefits"
LoyaltyTransaction --> User : "ledger entries"
LoyaltyTransaction --> Order : "optional reference"
```

**Diagram sources**
- [loyalty.js:10-55](file://biryanibox-backend/routes/loyalty.js#L10-L55)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)
- [loyalty.js:135-186](file://biryanibox-backend/routes/loyalty.js#L135-L186)
- [schema.prisma:658-694](file://biryanibox-backend/prisma/schema.prisma#L658-L694)

**Section sources**
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [schema.prisma:658-694](file://biryanibox-backend/prisma/schema.prisma#L658-L694)

### Gift Card Functionality
- Code Generation and Validation
  - Unique codes generated; validation checks active status and expiry.

- Purchase and Email Delivery
  - Purchase creates card with balance and sends email to receiver; marks email_sent asynchronously.

- Partial or Full Redemption
  - Supports amount_to_use; card marked used when balance reaches zero; transaction recorded.

- Transaction History
  - Per-card transactions include order references and amounts used.

```mermaid
flowchart TD
Purchase["Purchase Gift Card"] --> GenerateCode["Generate Unique Code"]
GenerateCode --> CreateCard["Create Card + Balance"]
CreateCard --> SendEmail["Send Email to Receiver"]
SendEmail --> Validate["Validate Code at Checkout"]
Validate --> Redeem["Redeem (Partial/Full)"]
Redeem --> RecordTx["Record Transaction"]
RecordTx --> Done(["Complete"])
```

**Diagram sources**
- [giftCards.js:45-84](file://biryanibox-backend/routes/giftCards.js#L45-L84)
- [giftCards.js:131-201](file://biryanibox-backend/routes/giftCards.js#L131-L201)
- [giftCards.js:203-279](file://biryanibox-backend/routes/giftCards.js#L203-L279)

**Section sources**
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)

### Staff Management Features
- Shift Tracking and Attendance
  - Check-in creates active shift and sets user flag; checkout computes duration and completes shift.
  - Active shifts listing and personal active shift retrieval.

- Role-Based Access Control
  - Owner/manager can manage users and roles; waiter has limited read-only access for riders.
  - Password change endpoints enforce current password verification.

- Performance Metrics Fields
  - User model includes delivery_count, driver_rating, order_count, total_spent for analytics.

```mermaid
sequenceDiagram
participant S as "Staff Member"
participant SH as "Shifts API"
participant U as "Users API"
S->>SH : POST /checkin
SH->>U : Set is_checked_in = true
SH-->>S : Active shift created
S->>SH : POST /checkout
SH->>U : Set is_checked_in = false
SH-->>S : Completed shift with duration
```

**Diagram sources**
- [shifts.js:87-153](file://biryanibox-backend/routes/shifts.js#L87-L153)
- [users.js:143-205](file://biryanibox-backend/routes/users.js#L143-L205)
- [auth.js:58-97](file://biryanibox-backend/middleware/auth.js#L58-L97)

**Section sources**
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Dependency Analysis
- Cross-Module Dependencies
  - Orders depend on menu items, ingredients, delivery pricing, and notifications.
  - Deliveries depend on orders and drivers; dispatch gate integrates with orders status.
  - Reservations depend on restaurant tables and users; background job depends on reservations and tables.
  - Catering depends on users and notifications; reminder job depends on catering orders.
  - Loyalty and gift cards depend on users and orders; transactions link back to orders.
  - Shifts depend on users; auth middleware enforces check-in using shift logs.

```mermaid
graph LR
Orders["Orders"] --> Menu["MenuItems"]
Orders --> Ingredients["Ingredients"]
Orders --> Pricing["Delivery Pricing"]
Orders --> Notify["Notifications"]
Deliveries["Deliveries"] --> Orders
Deliveries --> Drivers["Users (delivery)"]
Reservations["Reservations"] --> Tables["RestaurantTables"]
Reservations --> Users["Users"]
Catering["Catering"] --> Users
Loyalty["Loyalty"] --> Users
Loyalty --> Orders
GiftCards["GiftCards"] --> Users
GiftCards --> Orders
Shifts["Shifts"] --> Users
Auth["Auth Middleware"] --> Shifts
```

**Diagram sources**
- [orders.js:503-791](file://biryanibox-backend/routes/orders.js#L503-L791)
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [loyalty.js:1-186](file://biryanibox-backend/routes/loyalty.js#L1-L186)
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)
- [shifts.js:1-235](file://biryanibox-backend/routes/shifts.js#L1-L235)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [server.js:47-87](file://biryanibox-backend/server.js#L47-L87)

## Performance Considerations
- Batch Queries: Order history and live endpoints batch-fetch related records to reduce round-trips.
- Indexes: Database indexes on frequently filtered columns (status, user_id, order_id) improve query speed.
- Fallbacks: Delivery pricing errors fall back to distance-based fee calculation to avoid blocking orders.
- Guards: Reminder jobs use guard flags to prevent duplicate sends; conflict checks limit time windows.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Common Errors
  - 401 Unauthorized: Missing or invalid JWT token.
  - 403 Forbidden: Insufficient role or check-in required.
  - 404 Not Found: Resource does not exist; ensure IDs are valid.
  - 409 Conflict: Duplicate delivery for an order or conflicting reservation.
  - 422 Unprocessable Entity: Delivery pricing engine returned an error.

- Debugging Tips
  - Verify environment variables for email (Resend) and JWT secret.
  - Check CORS configuration for frontend origins.
  - Use public tracker endpoint to validate order visibility.
  - Review background job logs for reservation and catering reminders.

**Section sources**
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [orders.js:604-619](file://biryanibox-backend/routes/orders.js#L604-L619)
- [deliveries.js:380-403](file://biryanibox-backend/routes/deliveries.js#L380-L403)

## Conclusion
Biryani Box provides a comprehensive suite of features spanning order processing, delivery logistics, reservations, catering, loyalty rewards, gift cards, and staff management. The system leverages role-based access control, Prisma-managed Postgres schemas, and background jobs to deliver robust workflows with clear integration points and reliable error handling.

[No sources needed since this section summarizes without analyzing specific files]