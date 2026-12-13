# API Endpoints Reference

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [menu.js](file://biryanibox-backend/routes/menu.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [giftCards.js](file://biryanibox-backend/routes/giftCards.js)
- [deliveries.js](file://biryanibox-backend/routes/deliveries.js)
- [addresses.js](file://biryanibox-backend/routes/addresses.js)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [spice.js](file://biryanibox-backend/utils/spice.js)
</cite>

## Update Summary
**Changes Made**
- Enhanced Menu endpoints with new image upload functionality via POST /api/menu/upload-image
- Improved Orders endpoints with special customer instructions handling through cleanInstructions utility
- Updated API service layer documentation to reflect better error handling patterns and Supabase storage integration
- Added comprehensive documentation for the new image upload endpoint and instruction sanitization features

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
This document provides a comprehensive reference for the Biryani Box REST API. It covers authentication, users, menu, orders, cart, checkout, reservations, catering, gift cards, deliveries, addresses, and tables. For each endpoint, it specifies HTTP methods, URL patterns, request/response schemas, authentication requirements, business logic, error responses, status codes, and usage examples. It also documents service layer interactions and data validation patterns used across endpoints.

## Project Structure
The backend is an Express application that mounts route modules under /api prefixes. Middleware handles CORS, JSON parsing, JWT-based authentication, role checks, shift check-in enforcement, and centralized error handling. Background jobs run on startup for reservation auto-reservation and catering reminders.

```mermaid
graph TB
Client["Client App"] --> Server["Express Server<br/>/api/* routes"]
Server --> AuthMW["Auth Middleware<br/>protect / authorize / requireCheckIn"]
Server --> Routes["Route Modules<br/>auth, users, menu, orders, cart,<br/>checkout, reservations, catering,<br/>gift-cards, deliveries, addresses, tables"]
Routes --> Prisma["Prisma Postgres Client"]
Routes --> Notify["Notification Utilities"]
Routes --> Storage["Supabase Storage<br/>Menu Image Upload"]
Server --> Jobs["Background Jobs<br/>Reservation Auto-Reserve<br/>Catering Reminder"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Core Components
- Authentication middleware:
  - protect: validates JWT and attaches user to req.user; returns 401 when missing or invalid.
  - optionalProtect: allows guest flows (e.g., table QR ordering) without failing on missing token.
  - authorize(...roles): enforces role-based access control.
  - requireCheckIn: staff roles must be checked in; owner and customer are exempt; self-heals via active shift log.
- Error handler:
  - Normalizes CastError, duplicate key, and validation errors into consistent JSON responses.

Key behaviors:
- Token extraction from Authorization header with Bearer scheme.
- User resolution against Postgres and safe projection of public fields.
- Role aliases and privilege controls for signup and management.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Architecture Overview
The API follows a layered structure:
- Entry point server.js mounts all route modules and starts background jobs.
- Route modules implement domain-specific endpoints with input whitelisting and Prisma queries.
- Middleware enforces security and operational constraints.
- Service utilities handle notifications, email delivery, and file storage operations.

```mermaid
sequenceDiagram
participant C as "Client"
participant S as "Server"
participant A as "Auth Middleware"
participant R as "Route Module"
participant DB as "Postgres (Prisma)"
participant N as "Notify/Email"
participant ST as "Supabase Storage"
C->>S : HTTP Request
S->>A : protect / authorize / requireCheckIn
A-->>S : req.user or error
S->>R : Dispatch to route handler
R->>DB : Query/Update
DB-->>R : Data
R->>ST : File Upload (Menu Images)
ST-->>R : Public URL
R->>N : Optional notifications/emails
R-->>C : JSON Response
```

**Diagram sources**
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)
- [auth.js:23-97](file://biryanibox-backend/middleware/auth.js#L23-L97)

## Detailed Component Analysis

### Authentication Endpoints
Base path: /api/auth

- POST /api/auth/send-otp
  - Purpose: Step 1 of registration; creates or refreshes a pending account and emails OTP.
  - Auth: None
  - Request schema: { email, name?, first_name?, last_name?, mobile?, phone?, role? }
  - Response: { success, message }
  - Business logic: Validates email, resolves role (self-service vs privileged), stores pending password, sends OTP via Resend or SMTP fallback.
  - Errors: 400 invalid email, 403 privileged role not allowed, 409 already registered, 502 email delivery failure.

- POST /api/auth/verify-otp
  - Purpose: Step 2 of registration; verifies OTP, sets real password, issues session.
  - Auth: None
  - Request schema: { email, otp, password, name?, first_name?, last_name?, mobile?, phone? }
  - Response: { success, token, user }
  - Business logic: Validates OTP expiry, hashes password, updates verified state, signs JWT.
  - Errors: 400 invalid/expired OTP, 409 already registered.

- POST /api/auth/register
  - Purpose: Direct signup without email verification (legacy).
  - Auth: None
  - Request schema: { name, first_name?, last_name?, email, mobile?, phone?, role?, password }
  - Response: { success, token, user }
  - Business logic: Validates fields, resolves role, creates user with hashed password.
  - Errors: 400 validation, 403 privileged role, 409 duplicate.

- POST /api/auth/login
  - Purpose: Authenticate user and issue session.
  - Auth: None
  - Request schema: { email, password }
  - Response: { success, token, user }
  - Business logic: Verifies credentials, checks is_verified, is_active, is_approved.
  - Errors: 400 missing fields, 401 invalid credentials, 403 deactivated or awaiting approval.

- POST /api/auth/logout
  - Purpose: Logout (client-side token discard).
  - Auth: Required (protect)
  - Request schema: none
  - Response: { success, message }

- GET /api/auth/me
  - Purpose: Get current user profile.
  - Auth: Required (protect)
  - Response: { success, data }

- POST /api/auth/refresh
  - Purpose: Refresh session token.
  - Auth: Required (protect)
  - Response: { success, token }
  - Errors: 403 inactive or unapproved.

- POST /api/auth/forgot-password
  - Purpose: Send reset link via email.
  - Auth: None
  - Request schema: { email }
  - Response: { success, message }
  - Errors: 400 missing email, 404 no user, 502 email failure.

- POST /api/auth/reset-password
  - Purpose: Reset password using token.
  - Auth: None
  - Request schema: { token, password }
  - Response: { success, token }
  - Errors: 400 invalid/expired token, 400 weak password.

- POST /api/auth/forgot-password-otp
  - Purpose: Send OTP for password reset.
  - Auth: None
  - Request schema: { email }
  - Response: { success, message }
  - Errors: 400 missing email, 404 no user, 502 email failure.

- POST /api/auth/reset-password-otp
  - Purpose: Set new password after OTP verification.
  - Auth: None
  - Request schema: { email, otp, new_password }
  - Response: { success, message }
  - Errors: 400 missing fields, 400 invalid/expired OTP, 404 no user.

Usage example:
- To register with OTP: send-otp → verify-otp → receive token and user payload.
- To login: login → store token in Authorization header for subsequent requests.

**Section sources**
- [auth.js:181-599](file://biryanibox-backend/routes/auth.js#L181-L599)

### Users Endpoints
Base path: /api/users

- GET /api/users
  - Auth: Required (protect, authorize owner|manager|waiter)
  - Query: { role? }
  - Response: { success, count, data[] }
  - Business logic: Manager filters by managed roles; waiter sees only delivery riders.

- GET /api/users/me
  - Auth: Required (protect)
  - Response: { success, data }

- PATCH /api/users/me
  - Auth: Required (protect)
  - Request schema: { name?, phone?, avatar_url? }
  - Response: { success, data }

- PATCH /api/users/me/password
  - Auth: Required (protect)
  - Request schema: { current_password, new_password }
  - Response: { success, message }
  - Errors: 400 missing fields, 401 incorrect current password.

- GET /api/users/:id
  - Auth: Required (protect)
  - Response: { success, data }
  - Errors: 404 not found.

- POST /api/users
  - Auth: Required (protect)
  - Request schema: { role, ...userFields, password? }
  - Response: { success, data }
  - Business logic: Whitelist fields, coerce dates/numbers, hash password, enforce manage permission.
  - Errors: 400 missing role, 403 unauthorized role creation.

- PUT /api/users/:id
  - Auth: Required (protect)
  - Request schema: { ...userFields, role? }
  - Response: { success, data }
  - Business logic: Validate target role permissions before update.
  - Errors: 404 not found, 403 unauthorized.

- PATCH /api/users/:id/status
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { is_active, disabled_reason? }
  - Response: { success, data }

- PATCH /api/users/:id/password
  - Auth: Required (protect)
  - Request schema: { currentPassword/newPassword or current_password/new_password }
  - Response: { success, message }
  - Errors: 404 not found, 401 incorrect current password (non-owner).

- DELETE /api/users/:id
  - Auth: Required (protect, authorize owner|manager)
  - Response: { success, message }
  - Errors: 404 not found, 400 cannot delete owner.

- GET /api/users/:id/loyalty
  - Auth: Required (protect)
  - Response: { success, data: { points, transactions[] } }

- PATCH /api/users/:id/loyalty
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { points, description? }
  - Response: { success, data }
  - Business logic: Increment loyalty points atomically and record transaction.

Data validation patterns:
- Field whitelists and type coercion for dates and numbers.
- Safe projection excludes sensitive fields.

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

### Menu Endpoints
Base path: /api/menu

- GET /api/menu
  - Auth: None
  - Query: { category?, isVeg?, isHalal?, spiceLevel?, search?, available? }
  - Response: { success, count, data[] }
  - Business logic: Case-insensitive search across name and description; filters by availability and attributes.

- GET /api/menu/:id
  - Auth: None
  - Response: { success, data }
  - Errors: 404 not found.

- **POST /api/menu/upload-image** *(New)*
  - Auth: Required (protect, authorize owner|manager)
  - Content-Type: multipart/form-data
  - Request schema: { image: File } (JPG, PNG, WebP, AVIF formats supported, max 5MB)
  - Response: { success, data: { url, path } }
  - Business logic: Validates image format and size, uploads to Supabase Storage bucket, generates unique filename with timestamp and random suffix, returns public URL for client to save as menu item image_url.
  - Errors: 400 unsupported image type or file too large, 400 no image file received, 503 storage not configured, 502 upload failed.

- POST /api/menu
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { name, description, price, category, image_url?, prep_time?, rating?, spice_level?, is_veg?, is_halal?, stock?, min_stock?, is_available? }
  - Response: { success, data }
  - Business logic: Field whitelist; create item.

- PUT /api/menu/:id
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: same as POST subset
  - Response: { success, data }
  - Errors: 404 not found.

- PATCH /api/menu/:id/availability
  - Auth: Required (protect, authorize owner|manager)
  - Response: { success, data }
  - Business logic: Toggle is_available.

- PATCH /api/menu/:id/stock
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { stock }
  - Response: { success, data }

- DELETE /api/menu/:id
  - Auth: Required (protect, authorize owner)
  - Response: { success, message }
  - Errors: 404 not found.

**Updated** Added new image upload endpoint for menu items with Supabase Storage integration and enhanced error handling.

**Section sources**
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)

### Orders Endpoints
Base path: /api/orders

- GET /api/orders/financials
  - Auth: Required (protect, authorize owner|manager)
  - Response: { success, data: { revenue, costOfGoods, profit, profitMargin, totalOrders, avgOrderValue, breakeven } }
  - Business logic: Aggregates paid orders, computes COGS via recipes and ingredients, calculates breakeven metrics.

- GET /api/orders/history/:customerId
  - Auth: Required (protect)
  - Access: Customers can only view their own history.
  - Response: { success, data[] }
  - Business logic: Includes items and delivery records for delivery orders.

- GET /api/orders/live/:customerId
  - Auth: Required (protect)
  - Access: Customers can only view their own live orders.
  - Response: { success, data, all[] }
  - Business logic: Excludes completed statuses; includes waiter/chef/servedBy relations and delivery info.

- GET /api/orders/my-waiter-orders/:waiterId
  - Auth: Required (protect)
  - Query: { period? }
  - Response: { success, data[] }
  - Business logic: Filters served/paid orders within time window.

- GET /api/orders/my-chef-orders/:chefId
  - Auth: Required (protect)
  - Query: { period? }
  - Response: { success, data[] }
  - Business logic: Filters cooking-related statuses within time window.

- GET /api/orders
  - Auth: Required (protect)
  - Query: { status?, table?, waiter_id?, chef_id?, order_type?, period?, customer_id? }
  - Response: { success, count, data[] }
  - Business logic: Role-scoped filtering; waiter zone restrictions; chef visibility; includes items and delivery records.

- GET /api/orders/track/:id
  - Auth: Optional (optionalProtect)
  - Response: { success, data: { _id, order_number, status, order_type, table_number, total, customer_name, created_at, updated_at, items[] } }
  - Business logic: Public tracker for guest orders; minimal fields.

- GET /api/orders/:id
  - Auth: Required (protect)
  - Response: { success, data }
  - Business logic: Includes customer, waiter, chef, items, and delivery for delivery orders.

- POST /api/orders
  - Auth: Required (protect, requireCheckIn)
  - Request schema: { items[], table_number?, order_type?, payment_method?, spiceness?, delivery_address?, delivery_notes?, distance_km?, knock_bell?, pickup_extra_items?, customer_name, customer_phone, customer_email?, coupon_code?, coupon_discount?, gift_card_discount?, special_instructions? }
  - Response: { success, data: { order, items[] } }
  - Business logic: Guest flow via /guest; validates contact details; validates menu items and availability; dynamic delivery pricing; auto-assign waiter; deduct ingredients; notify chefs/managers/waiters/riders; mark table occupied for dine-in; sanitize special instructions.
  - Errors: 400 validation, 403 guest restrictions, 404 stale menu items, 422 pricing engine error.

- POST /api/orders/guest
  - Auth: Optional (optionalProtect)
  - Same schema as POST /api/orders but allows guests from table QR.

- PATCH /api/orders/:id/confirm
  - Auth: Required (protect, requireCheckIn, authorize owner|manager|waiter)
  - Request schema: { action: 'accept'|'reject', quotation_message? }
  - Response: { success, data }
  - Business logic: Accept/reject dine-in orders; notifies relevant parties.

Status transitions and permissions:
- Defined VALID_TRANSITIONS and STATUS_PERMISSIONS govern allowed next states and actor roles.
- Dine-in/takeaway vs delivery/pickup have different flows.

Service layer interactions:
- Delivery pricing via services/deliveryPricingService.
- Notifications via utils/notify.
- Special instructions sanitization via utils/spice.cleanInstructions.

**Updated** Enhanced with special customer instructions handling through the cleanInstructions utility that sanitizes and limits instruction length for kitchen display.

**Section sources**
- [orders.js:1-1272](file://biryanibox-backend/routes/orders.js#L1-L1272)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

### Cart Endpoints
Base path: /api/cart

- GET /api/cart
  - Auth: Required (protect)
  - Response: { success, data[], total }
  - Business logic: Populates menu item summaries and computes total.

- POST /api/cart/items
  - Auth: Required (protect)
  - Request schema: { menu_item_id, quantity? }
  - Response: { success, data }
  - Business logic: Upserts by (user_id, menu_item_id); validates availability.
  - Errors: 400 invalid quantity, 404 menu item not found, 400 unavailable.

- PUT /api/cart/items/:menuItemId
  - Auth: Required (protect)
  - Request schema: { quantity }
  - Response: { success, data }
  - Business logic: Quantity < 1 removes item; otherwise updates.
  - Errors: 400 invalid quantity, 404 cart item not found.

- DELETE /api/cart/items/:menuItemId
  - Auth: Required (protect)
  - Response: { success, message }

- DELETE /api/cart
  - Auth: Required (protect)
  - Response: { success, message }

**Section sources**
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)

### Checkout Endpoints
Base path: /api/checkout

- POST /api/checkout/validate
  - Auth: Required (protect)
  - Response: { success, message, total? }
  - Business logic: Validates cart items, availability, and ingredient stock; returns issues if any.
  - Errors: 400 empty cart or issues.

- GET /api/checkout/invoice/:orderId
  - Auth: Required (protect)
  - Response: { success, data: { invoice_number, order, items[], subtotal, coupon_discount, gift_card_discount, delivery_fee, grand_total, issued_at } }
  - Errors: 404 not found.

- POST /api/checkout
  - Auth: Required (protect)
  - Request schema: { payment_method?, gift_card_code?, order_type?, delivery_address?, delivery_notes?, knock_bell?, pickup_extra_items?, coupon_code?, coupon_discount?, special_instructions? }
  - Response: { success, data: { order, delivery?, message, loyalty_points_earned, delivery_fee, discount_summary } }
  - Business logic: Gift card handling, reward coupon discount, dynamic delivery pricing, stock check, transactional order creation, loyalty award, delivery record creation, special instructions sanitization.
  - Errors: 400 validation, 409 cart race condition, 422 pricing error.

Service layer interactions:
- Delivery pricing via services/deliveryPricingService.
- Transactional writes via Prisma $transaction.
- Special instructions sanitization via utils/spice.cleanInstructions.

**Updated** Enhanced with special customer instructions handling through the cleanInstructions utility.

**Section sources**
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)

### Reservations Endpoints
Base path: /api/reservations

- GET /api/reservations/check-conflict
  - Auth: Required (protect)
  - Query: { table_assigned, date, time, exclude_id? }
  - Response: { success, hasConflict, conflicts[] }
  - Business logic: Checks ±30 minute conflicts on same table and date.

- GET /api/reservations/public/search
  - Auth: None
  - Query: { name?, phone?, email? }
  - Response: { success, count, data[] }

- GET /api/reservations
  - Auth: Required (protect)
  - Query: { status?, date?, email? }
  - Response: { success, count, data[] }
  - Business logic: Customer scope by email; staff filters by status/date/email.

- GET /api/reservations/:id
  - Auth: Required (protect)
  - Response: { success, data }
  - Errors: 404 not found.

- POST /api/reservations
  - Auth: None
  - Request schema: { customer_name, email, phone, date, time, guests, notes?, status?, table_assigned?, table_reserved?, quotation_message? }
  - Response: { success, data }
  - Business logic: Creates pending reservation; notifies managers; sends acknowledgement email.

- PUT /api/reservations/:id
  - Auth: Required (protect)
  - Request schema: same as POST subset
  - Response: { success, data }
  - Errors: 404 not found.

- PATCH /api/reservations/:id
  - Auth: Required (protect)
  - Request schema: same as POST subset
  - Response: { success, data }
  - Business logic: Sends completion or cancellation emails based on status changes.
  - Errors: 404 not found.

- PATCH /api/reservations/:id/status
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { status }
  - Response: { success, data }
  - Errors: 404 not found.

- PATCH /api/reservations/:id/confirm
  - Auth: Required (protect, authorize owner|manager|waiter)
  - Request schema: { quotation_message?, table_assigned? }
  - Response: { success, data, message }
  - Business logic: Conflict check; confirm and email customer.
  - Errors: 409 conflict, 404 not found.

- PATCH /api/reservations/:id/table
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { table_assigned }
  - Response: { success, data }
  - Errors: 404 not found.

- DELETE /api/reservations/:id
  - Auth: Required (protect, authorize owner|manager)
  - Response: { success, message }
  - Errors: 404 not found.

**Section sources**
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)

### Catering Endpoints
Base path: /api/catering

- GET /api/catering
  - Auth: Required (protect, authorize owner|manager)
  - Query: { status? }
  - Response: { success, count, data[] }

- GET /api/catering/:id([ObjectId])
  - Auth: Required (protect)
  - Response: { success, data }
  - Errors: 404 not found.

- POST /api/catering
  - Auth: None
  - Request schema: { customer_name, email, phone, event_type, event_date, delivery_time?, guest_count, venue, menu_items, menu_selection?, package_id?, quote_value?, budget?, total_price?, status?, notes?, reminder_24h_sent? }
  - Response: { success, data, message }
  - Business logic: Creates pending request; notifies managers; sends acknowledgement email.

- PUT /api/catering/:id
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: same as POST subset
  - Response: { success, data }
  - Errors: 404 not found.

- PATCH /api/catering/:id/status
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { status }
  - Response: { success, data }
  - Business logic: Enforces quotation before confirmation; sends cancellation/completion emails.
  - Errors: 400 missing quotation, 404 not found.

- PATCH /api/catering/:id/send-quotation
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { total_price?, quotation_message?, status? }
  - Response: { success, data, message }
  - Business logic: Updates price and status; emails customer.
  - Errors: 404 not found.

- PATCH /api/catering/:id/price
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { total_price }
  - Response: { success, data }
  - Errors: 404 not found.

- DELETE /api/catering/:id
  - Auth: Required (protect, authorize owner)
  - Response: { success, message }
  - Errors: 404 not found.

- GET /api/catering/send-reminders
  - Auth: Required (protect, authorize owner|manager)
  - Response: { success, message }
  - Business logic: Finds tomorrow's events; notifies staff and customers; marks reminder sent.

**Section sources**
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

### Gift Cards Endpoints
Base path: /api/gift-cards

- GET /api/gift-cards/validate/:code
  - Auth: None
  - Response: { success, data: { code, balance, denomination, status, receiver_name, sender_name } }
  - Errors: 404 not found, 400 inactive/expired.

- GET /api/gift-cards
  - Auth: Required (protect, authorize owner|manager)
  - Response: { success, count, data[] }

- GET /api/gift-cards/my
  - Auth: Required (protect)
  - Response: { success, data[] }

- GET /api/gift-cards/sent
  - Auth: Required (protect)
  - Response: { success, data[] }

- GET /api/gift-cards/:id
  - Auth: Required (protect)
  - Response: { success, data }
  - Errors: 404 not found.

- POST /api/gift-cards
  - Auth: None
  - Request schema: { denomination, sender_name?, sender_email?, receiver_name?, receiver_email?, purchased_by?, recipient_name?, recipient_contact?, delivery_method? }
  - Response: { success, data }
  - Business logic: Generates unique code; detects logged-in sender; emails receiver asynchronously.
  - Errors: 400 missing denomination or receiver email.

- POST /api/gift-cards/redeem
  - Auth: Required (protect)
  - Request schema: { code, amount_to_use?, order_id? }
  - Response: { success, data: { amount_used, remaining_balance, status, message } }
  - Business logic: Partial/full redemption; updates card status; records transaction.
  - Errors: 400 invalid code/amount, 404 not found/expired.

- GET /api/gift-cards/:id/transactions
  - Auth: Required (protect)
  - Response: { success, data[] }

**Section sources**
- [giftCards.js:1-279](file://biryanibox-backend/routes/giftCards.js#L1-L279)

### Deliveries Endpoints
Base path: /api/deliveries

- GET /api/deliveries/geocode
  - Auth: Required (protect)
  - Query: { q }
  - Response: { success, data[] }
  - Business logic: Server-side geocoding proxy to avoid browser User-Agent restrictions.
  - Errors: 400 missing query.

- GET /api/deliveries/available
  - Auth: Required (protect)
  - Response: { success, count, data[] }
  - Business logic: Pending deliveries; rider exclusion for rejected.

- GET /api/deliveries/completed
  - Auth: Required (protect)
  - Response: { success, data[] }
  - Business logic: Delivered/paid; rider filter.

- GET /api/deliveries/my-active
  - Auth: Required (protect)
  - Response: { success, data }
  - Business logic: Active delivery for current driver.

- GET /api/deliveries/my-skipped
  - Auth: Required (protect, authorize delivery)
  - Response: { success, data[] }

- GET /api/deliveries/stats
  - Auth: Required (protect)
  - Response: { success, data: { total_deliveries, today_deliveries, total_earnings, today_earnings, total_skipped } }

- GET /api/deliveries/live-locations
  - Auth: Required (protect, authorize owner|manager|waiter)
  - Response: { success, data[] }

- PATCH /api/deliveries/:id/location
  - Auth: Required (protect, authorize delivery)
  - Request schema: { lat?, lng?, address? }
  - Response: { success, data }
  - Business logic: Updates location and coordinates; ownership check.
  - Errors: 404 not found, 403 not your delivery.

- GET /api/deliveries/:id
  - Auth: Required (protect)
  - Response: { success, data }
  - Errors: 404 not found.

- POST /api/deliveries/:id/accept
  - Auth: Required (protect, authorize delivery)
  - Response: { success, data }
  - Business logic: Atomic claim; notifies managers.
  - Errors: 400 no longer available.

- POST /api/deliveries/:id/skip
  - Auth: Required (protect, authorize delivery)
  - Response: { success, data, message }
  - Business logic: Skip with idempotency; notifies managers.
  - Errors: 404 not found.

- PATCH /api/deliveries/:id/dispatch
  - Auth: Required (protect, authorize waiter|manager|owner)
  - Response: { success, data, message }
  - Business logic: Marks dispatched; advances order status; notifies rider.
  - Errors: 404 not found, 400 not accepted yet.

- PATCH /api/deliveries/:id/status
  - Auth: Required (protect, authorize delivery|manager|owner|waiter)
  - Request schema: { status, current_location? }
  - Response: { success, data }
  - Business logic: Status transitions with timestamps; dispatch gate for pickup; sync order status; notify stakeholders.
  - Errors: 400 invalid status, 404 not found, 403 not your delivery.

- GET /api/deliveries
  - Auth: Required (protect)
  - Query: { status?, driver_id? }
  - Response: { success, count, data[] }
  - Business logic: Role-scoped filters; rider exclusions.

- POST /api/deliveries
  - Auth: Required (protect)
  - Request schema: { driver_id?, customer_id?, customer_name?, customer_email?, phone?, delivery_address?, delivery_notes?, knock_bell?, distance_km?, estimated_mins?, current_location?, delivery_fee?, dispatched_by?, order_id }
  - Response: { success, data }
  - Business logic: Creates pending delivery; guards duplicates.
  - Errors: 409 duplicate delivery.

**Section sources**
- [deliveries.js:1-403](file://biryanibox-backend/routes/deliveries.js#L1-L403)

### Addresses Endpoints
Base path: /api/addresses

- GET /api/addresses
  - Auth: Required (protect)
  - Response: { success, data[] }

- POST /api/addresses
  - Auth: Required (protect)
  - Request schema: { label?, street?, city?, state?, pincode?, type?, is_default? }
  - Response: { success, data }
  - Business logic: Sets default flag; builds address_line from structured fields.

- PUT /api/addresses/:id
  - Auth: Required (protect)
  - Request schema: same as POST subset
  - Response: { success, data }
  - Errors: 404 not found.

- PATCH /api/addresses/:id/default
  - Auth: Required (protect)
  - Response: { success, data }
  - Errors: 404 not found.

- DELETE /api/addresses/:id
  - Auth: Required (protect)
  - Response: { success, message }
  - Errors: 404 not found.

**Section sources**
- [addresses.js:1-103](file://biryanibox-backend/routes/addresses.js#L1-L103)

### Tables Endpoints
Base path: /api/tables

- GET /api/tables
  - Auth: None
  - Response: { success, count, data[] }
  - Business logic: Includes waiter relation.

- GET /api/tables/available
  - Auth: None
  - Response: { success, count, data[] }

- GET /api/tables/my-tables
  - Auth: Required (protect, authorize waiter)
  - Response: { success, data[] }

- GET /api/tables/waiter-zone/:waiterId
  - Auth: Required (protect)
  - Response: { success, data: { tables, tableNumbers, isDeliveryWaiter, zoneLabel } }

- POST /api/tables
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { label, capacity?, type?, waiter_id? }
  - Response: { success, data }
  - Business logic: Duplicate label check; auto-assign table_number; validate waiter.
  - Errors: 400 missing label or duplicate label, 400 invalid waiter.

- PATCH /api/tables/:id/status
  - Auth: Required (protect)
  - Request schema: { status }
  - Response: { success, data }
  - Business logic: Waiter ownership check.
  - Errors: 404 not found, 403 not your table.

- PATCH /api/tables/:id/assign-waiter
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { waiter_id? }
  - Response: { success, data }
  - Errors: 404 not found, 400 invalid waiter.

- POST /api/tables/assign-waiters-bulk
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { assignments?: [{ table_number, waiter_id }], zone?: number, waiter_id? }
  - Response: { success, data[] }
  - Business logic: Zone shortcut or array-based assignment.
  - Errors: 400 invalid zone or assignments.

- PATCH /api/tables/assign-waiter-tables
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { table_ids[], waiter_id? }
  - Response: { success, data[] }
  - Errors: 400 invalid array.

- PUT /api/tables/:id
  - Auth: Required (protect, authorize owner|manager)
  - Request schema: { label?, capacity?, type?, waiter_id? }
  - Response: { success, data }
  - Business logic: Label uniqueness; field updates; waiter validation.
  - Errors: 404 not found, 400 duplicate label or invalid waiter.

- DELETE /api/tables/:id
  - Auth: Required (protect, authorize owner)
  - Response: { success, message }
  - Business logic: Soft delete via is_active.
  - Errors: 404 not found.

**Section sources**
- [tables.js:1-348](file://biryanibox-backend/routes/tables.js#L1-L348)

## Dependency Analysis
- Route modules depend on:
  - Prisma client for Postgres operations.
  - Auth middleware for JWT validation, role checks, and shift check-in.
  - Notification utilities for in-app alerts and email delivery.
  - Services for delivery pricing calculations.
  - Supabase Storage for menu image uploads.
  - Spice utilities for instruction sanitization and spice normalization.
- Cross-cutting concerns:
  - Input whitelisting and type coercion ensure schema compatibility.
  - Consistent error shaping via errorHandler.
  - Background jobs coordinate with Prisma and notification utilities.
  - File upload validation and storage integration for enhanced media handling.

```mermaid
graph LR
Auth["Auth Middleware"] --> Routes["Route Modules"]
Routes --> Prisma["Prisma Client"]
Routes --> Notify["Notify Utilities"]
Routes --> Pricing["Delivery Pricing Service"]
Routes --> Storage["Supabase Storage"]
Routes --> Spice["Spice Utilities"]
Server["Server Mounts Routes"] --> Routes
Server --> Jobs["Background Jobs"]
```

**Diagram sources**
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [server.js:44-87](file://biryanibox-backend/server.js#L44-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Performance Considerations
- Batch queries: Order history and live endpoints batch-fetch related data to reduce round trips.
- Transactions: Checkout uses Prisma $transaction to ensure atomicity of order creation, stock deduction, and loyalty updates.
- Indexing: Queries use selective projections and filters to minimize data transfer.
- Fallbacks: Delivery pricing falls back to a safe fee when the service is unavailable.
- Idempotency: Delivery accept/skip and cart checkout include guards to prevent races and duplicates.
- Memory optimization: Menu image uploads use memory storage with 5MB limit to avoid disk cleanup overhead.
- Storage efficiency: Supabase Storage provides CDN-backed image hosting with caching headers.

## Troubleshooting Guide
Common errors and resolutions:
- 401 Not authorized: Missing or invalid JWT; ensure Authorization header contains a valid Bearer token.
- 403 Forbidden: Role insufficient or shift check-in required; verify role and check-in status.
- 404 Not found: Resource does not exist; verify IDs and scoping rules.
- 409 Conflict: Duplicate keys or cart race conditions; retry with fresh data.
- 422 Unprocessable Entity: Delivery pricing error; check address and pricing service configuration.
- Email failures: 502 indicates provider issues; check RESEND_API_KEY or SMTP settings.
- Image upload failures: 400 for unsupported formats or size limits, 503 for storage configuration issues, 502 for Supabase connectivity problems.

Operational tips:
- Use GET /api/orders/track/:id for guest tracking without exposing sensitive data.
- Leverage GET /api/deliveries/live-locations for real-time map updates.
- Monitor background job logs for reservation and catering reminders.
- Verify Supabase Storage configuration for menu image upload functionality.
- Check spice normalization for consistent heat level handling across the system.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)

## Conclusion
The Biryani Box API provides a comprehensive set of endpoints covering authentication, users, menu, orders, cart, checkout, reservations, catering, gift cards, deliveries, addresses, and tables. Endpoints enforce robust authentication, authorization, and data validation patterns while integrating with Postgres via Prisma. Service layer interactions include delivery pricing, notifications, Supabase storage for images, and spice normalization utilities. The architecture supports both authenticated and guest flows, with clear error handling and status codes for reliable client integration. Recent enhancements include improved menu image upload capabilities and enhanced special customer instructions handling for better kitchen communication.