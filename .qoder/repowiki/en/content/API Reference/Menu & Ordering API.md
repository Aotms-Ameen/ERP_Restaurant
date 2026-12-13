# Menu & Ordering API

<cite>
**Referenced Files in This Document**
- [menu.js](file://biryanibox-backend/routes/menu.js)
- [cart.js](file://biryanibox-backend/routes/cart.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [server.js](file://biryanibox-backend/server.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [spice.js](file://biryanibox-backend/utils/spice.js)
- [supabase.js](file://biryanibox-backend/config/supabase.js)
</cite>

## Update Summary
**Changes Made**
- Added documentation for new image upload endpoint (`POST /api/menu/upload-image`)
- Updated menu management section to include image upload functionality with Supabase Storage integration
- Enhanced order processing documentation to include special instructions handling
- Added details about instruction sanitization and validation
- Updated practical scenarios to reflect new capabilities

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
This document provides comprehensive API documentation for menu browsing, cart management, and order processing endpoints. It covers:
- Menu item retrieval, filtering, categorization, and image upload capabilities
- Cart operations including add/remove items, quantity updates, and persistence
- Order lifecycle from creation to fulfillment with status transitions and real-time tracking
- Checkout flow, discount handling, delivery pricing integration, and order confirmation workflows
- Special instructions handling for enhanced customer customization
- Request/response schemas and practical ordering scenarios

The backend is an Express application using Prisma over PostgreSQL with Supabase Storage for image management. The frontend communicates via a centralized API client and React pages for cart and checkout flows.

## Project Structure
The relevant modules are organized by domain:
- Menu routes handle CRUD, availability/stock controls, and image upload functionality
- Cart routes manage per-user cart lines and totals
- Orders routes implement order creation, history, live tracking, status transitions, ratings, financials, and special instructions handling
- Checkout routes validate carts, process orders, and generate invoices
- Prisma schema defines the data model across MenuItem, CartItem, Order, OrderItem, Delivery, Ingredient, MenuRecipe, and related entities
- Server wires route modules under /api/*
- Frontend API client exposes typed helpers consumed by Cart and Checkout pages

```mermaid
graph TB
subgraph "Frontend"
FE_API["API Client<br/>services/api.js"]
FE_CART["Cart Page<br/>pages/Cart.jsx"]
FE_CHECKOUT["Checkout Page<br/>pages/Checkout.jsx"]
FE_DASHBOARD["Dashboard<br/>with image upload"]
end
subgraph "Backend (Express)"
SRV["server.js"]
R_MENU["routes/menu.js"]
R_CART["routes/cart.js"]
R_ORDERS["routes/orders.js"]
R_CHECKOUT["routes/checkout.js"]
UTILS["utils/spice.js"]
SUPABASE["config/supabase.js"]
end
subgraph "Data Layer"
PRISMA["Prisma Client"]
DB[("PostgreSQL")]
STORAGE[("Supabase Storage")]
end
FE_CART --> FE_API
FE_CHECKOUT --> FE_API
FE_DASHBOARD --> FE_API
FE_API --> SRV
SRV --> R_MENU
SRV --> R_CART
SRV --> R_ORDERS
SRV --> R_CHECKOUT
R_MENU --> PRISMA
R_MENU --> SUPABASE
R_CART --> PRISMA
R_ORDERS --> PRISMA
R_ORDERS --> UTILS
R_CHECKOUT --> PRISMA
PRISMA --> DB
SUPABASE --> STORAGE
```

**Diagram sources**
- [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [orders.js:1-1283](file://biryanibox-backend/routes/orders.js#L1-L1283)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [supabase.js:1-33](file://biryanibox-backend/config/supabase.js#L1-L33)

**Section sources**
- [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)

## Core Components
- Menu API: list, filter, search, single item, admin create/update/delete, availability toggle, stock update, **image upload**
- Cart API: get cart, add item (upsert), update quantity (remove if qty < 1), remove line, clear cart
- Orders API: create order (signed-in and guest), history, live tracking, public tracker, status transitions, rating, delete, financials, **special instructions handling**
- Checkout API: validate cart, process checkout (gift card + reward coupon + dynamic delivery fee), invoice
- Image Upload: secure multipart file upload to Supabase Storage with size validation and type filtering
- Special Instructions: sanitized free-text field for customer customization requests

Key behaviors:
- Menu filtering supports category, veg/halal flags, spice level, availability, and substring search on name/description
- **Image uploads support JPG, PNG, WebP, and AVIF formats with 5MB limit, stored in Supabase Storage**
- Cart enforces uniqueness per user+item; adding increments existing quantity
- Orders support dine-in, pickup, and delivery; include contact details, discounts, delivery fields, and **sanitized special instructions**
- Status transitions are role-gated and validated against allowed next states
- Real-time tracking uses polling or dedicated endpoints; guests use a public tracker
- **Special instructions are cleaned and truncated to 500 characters for kitchen display**

**Section sources**
- [menu.js:23-197](file://biryanibox-backend/routes/menu.js#L23-L197)
- [cart.js:27-115](file://biryanibox-backend/routes/cart.js#L27-L115)
- [orders.js:106-1283](file://biryanibox-backend/routes/orders.js#L106-L1283)
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)
- [spice.js:21-26](file://biryanibox-backend/utils/spice.js#L21-L26)

## Architecture Overview
The system follows a layered architecture:
- Presentation layer: React pages (Cart, Checkout, Dashboard with image upload)
- API client: Centralized fetch wrapper with auth, error normalization, and helper methods
- Backend routes: Express routers per domain
- Data access: Prisma ORM over PostgreSQL
- File storage: Supabase Storage for menu images
- Background jobs: Reservation and catering reminders (not part of this doc's scope)

```mermaid
sequenceDiagram
participant UI as "Cart/Checkout/Dashboard UI"
participant API as "API Client"
participant ORD as "Orders Router"
participant CHK as "Checkout Router"
participant CART as "Cart Router"
participant MENU as "Menu Router"
participant SUPA as "Supabase Storage"
participant DB as "PostgreSQL"
UI->>API : POST /api/menu/upload-image (multipart)
API->>MENU : POST /menu/upload-image
MENU->>SUPA : Upload file buffer
SUPA-->>MENU : Public URL
MENU-->>API : {success, data : {url, path}}
API-->>UI : Image URL for form state
UI->>API : GET /api/menu?filters
API->>MENU : GET /menu
MENU->>DB : Query menu_items
DB-->>MENU : Rows
MENU-->>API : {success,count,data}
API-->>UI : Menu list
UI->>API : POST /api/cart/items
API->>CART : POST /cart/items
CART->>DB : Upsert cart_item
DB-->>CART : Row
CART-->>API : {success,data}
API-->>UI : Updated cart line
UI->>API : POST /api/checkout
API->>CHK : POST /checkout
CHK->>DB : Transaction (claim cart, create order, deduct stock, loyalty)
DB-->>CHK : Order
CHK-->>API : {success,data : {order,...}}
API-->>UI : Confirmation
UI->>API : GET /api/orders/live/ : customerId
API->>ORD : GET /orders/live/ : customerId
ORD->>DB : Query orders + items + delivery
DB-->>ORD : Rows
ORD-->>API : {success,data,all}
API-->>UI : Live order state
```

**Diagram sources**
- [menu.js:81-133](file://biryanibox-backend/routes/menu.js#L81-L133)
- [menu.js:23-56](file://biryanibox-backend/routes/menu.js#L23-L56)
- [cart.js:40-95](file://biryanibox-backend/routes/cart.js#L40-L95)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [orders.js:207-254](file://biryanibox-backend/routes/orders.js#L207-L254)

## Detailed Component Analysis

### Menu Browsing API
Endpoints:
- GET /api/menu — list with filters
- GET /api/menu/:id — single item
- POST /api/menu — create (owner/manager)
- PUT /api/menu/:id — update (owner/manager)
- PATCH /api/menu/:id/availability — toggle availability (owner/manager)
- PATCH /api/menu/:id/stock — set stock (owner/manager)
- DELETE /api/menu/:id — delete (owner)
- **POST /api/menu/upload-image — upload dish photo to Supabase Storage (owner/manager)**

Filters and query parameters:
- category: string
- isVeg: boolean string ("true"/"false")
- isHalal: boolean string
- spiceLevel: number
- available: boolean string
- search: substring match on name and description

Request/response patterns:
- List returns { success: true, count: number, data: MenuItem[] }
- Single returns { success: true, data: MenuItem }
- Admin mutations return updated item wrapped in { success: true, data: ... }
- **Image upload returns { success: true, data: { url: string, path: string } }**

Notes:
- Unknown keys in request bodies are ignored via field whitelisting
- Search uses case-insensitive contains on name/description
- Items are ordered by category then name
- **Image uploads require authentication and owner/manager role**
- **Supported image types: JPG, PNG, WebP, AVIF with 5MB size limit**
- **Images are stored in Supabase Storage bucket with random suffixes to prevent overwrites**

```mermaid
flowchart TD
Start(["GET /api/menu"]) --> Parse["Parse query params:<br/>category, isVeg, isHalal,<br/>spiceLevel, available, search"]
Parse --> BuildWhere["Build where clause"]
BuildWhere --> Search{"search provided?"}
Search --> |Yes| ORClause["Add OR condition on name/description"]
Search --> |No| SkipOR["Skip OR condition"]
ORClause --> Query["Query menu_items with orderBy"]
SkipOR --> Query
Query --> Respond["Return { success, count, data }"]
UploadStart(["POST /api/menu/upload-image"]) --> Multer["Multer middleware<br/>validate file type & size"]
Multer --> StorageCheck{"Storage configured?"}
StorageCheck --> |No| Err503["503 - Storage not configured"]
StorageCheck --> |Yes| EnsureBucket["Ensure menu bucket exists"]
EnsureBucket --> GeneratePath["Generate unique path<br/>with timestamp + random suffix"]
GeneratePath --> Upload["Upload to Supabase Storage"]
Upload --> GetUrl["Get public URL"]
GetUrl --> Respond201["201 - { success, data: {url, path} }"]
```

**Diagram sources**
- [menu.js:23-47](file://biryanibox-backend/routes/menu.js#L23-L47)
- [menu.js:81-133](file://biryanibox-backend/routes/menu.js#L81-L133)

**Section sources**
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)

### Image Upload Endpoint
New endpoint for secure image upload:
- **POST /api/menu/upload-image** - Upload dish photos to Supabase Storage

Authentication & Authorization:
- Requires authentication (`protect` middleware)
- Restricted to owner and manager roles (`authorize('owner', 'manager')`)

File Validation:
- Accepts multipart/form-data with `image` field
- Supported formats: JPG, PNG, WebP, AVIF
- Maximum file size: 5 MB
- Invalid files return 400 with descriptive error messages

Storage Integration:
- Uses Supabase Storage service-role client for server-side uploads
- Creates unique paths with timestamp and random hex suffix
- Stores files in configurable bucket (default: `menu-images`)
- Returns public URL for immediate use in menu items

Error Handling:
- 400: Invalid file type or size exceeded
- 400: No image file received
- 503: Storage not configured on server
- 502: Supabase upload failed

Response format:
```json
{
  "success": true,
  "data": {
    "url": "https://...public-url...",
    "path": "menu/1234567890-abcdef12-dish.jpg"
  }
}
```

**Section sources**
- [menu.js:81-133](file://biryanibox-backend/routes/menu.js#L81-L133)
- [supabase.js:1-33](file://biryanibox-backend/config/supabase.js#L1-L33)

### Cart Management API
Endpoints:
- GET /api/cart — retrieve current user's cart with total
- POST /api/cart/items — add item (increment if exists)
- PUT /api/cart/items/:menuItemId — update quantity (delete if qty < 1)
- DELETE /api/cart/items/:menuItemId — remove line
- DELETE /api/cart — clear cart

Behavior:
- Add item validates existence and availability; increments quantity if already present
- Update quantity removes line when quantity < 1
- Total computed server-side from persisted quantities and menu prices
- All endpoints require authentication

Request/response patterns:
- GET returns { success: true, data: CartLine[], total: number }
- Mutations return { success: true, data: CartLine } or messages

```mermaid
flowchart TD
A(["POST /api/cart/items"]) --> Validate["Validate menu_item_id and quantity"]
Validate --> Exists{"MenuItem exists and available?"}
Exists --> |No| Err["404 or 400 error"]
Exists --> |Yes| Find["Find existing cart line by (user_id, menu_item_id)"]
Find --> Found{"Found?"}
Found --> |Yes| Inc["Increment quantity"]
Found --> |No| Create["Create new cart line"]
Inc --> Resp["Return updated line"]
Create --> Resp
```

**Diagram sources**
- [cart.js:40-70](file://biryanibox-backend/routes/cart.js#L40-L70)

**Section sources**
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)

### Order Processing API
Endpoints:
- POST /api/orders — signed-in customers and staff POS
- POST /api/orders/guest — table-QR guest ordering
- GET /api/orders — filtered listing (role-aware)
- GET /api/orders/history/:customerId — customer order history
- GET /api/orders/live/:customerId — active orders for a customer
- GET /api/orders/track/:id — public tracker for guest orders
- PATCH /api/orders/:id/status — transition order status
- PATCH /api/orders/:id/confirm — accept/reject pending_confirmation
- PATCH /api/orders/:id/rating — submit rating/feedback
- DELETE /api/orders/:id — delete (owner)
- GET /api/orders/financials — revenue/profit/breakeven analytics

Order creation highlights:
- Accepts items, order_type, table_number, contact details, discounts, delivery fields, **and special_instructions**
- Validates items exist and are available; rejects stale or unavailable items
- Computes subtotal, applies gift card and reward coupon, calculates dynamic delivery fee
- Persists order and items, deducts ingredient stock, awards loyalty points, clears cart (for checkout path)
- Notifies chefs, managers, and riders based on order type
- **Sanitizes and truncates special instructions to 500 characters**

Status transitions:
- Defined by VALID_TRANSITIONS and enforced by role permissions
- Dine-in: pending → start_cooking → completed_cooking → served → paid
- Pickup/Delivery: pending → start_cooking → completed_cooking → dispatched → delivered → paid
- Roles gate each transition; chef can only start cooking their accepted order; waiter zone constraints apply

Real-time updates:
- Live endpoint returns active orders with items and optional delivery record
- Public tracker endpoint serves minimal fields for guest tracking

```mermaid
stateDiagram-v2
[*] --> pending
pending --> start_cooking : "chef accepts"
start_cooking --> completed_cooking : "chef finishes"
completed_cooking --> dispatched : "waiter/manager/owner"
dispatched --> delivered : "rider completes"
delivered --> paid : "rider marks paid"
completed_cooking --> served : "waiter/manager/owner (dine-in)"
served --> paid : "waiter/manager/owner"
pending --> cancelled : "manager/owner"
start_cooking --> cancelled : "manager/owner"
paid --> [*]
cancelled --> [*]
```

**Diagram sources**
- [orders.js:83-104](file://biryanibox-backend/routes/orders.js#L83-L104)
- [orders.js:868-1153](file://biryanibox-backend/routes/orders.js#L868-L1153)

**Section sources**
- [orders.js:1-1283](file://biryanibox-backend/routes/orders.js#L1-L1283)

### Special Instructions Handling
Enhanced order processing includes customer customization requests:

Input Processing:
- Accepts `special_instructions` field in order creation requests
- Sanitizes input using `cleanInstructions()` utility function
- Normalizes whitespace and trims to 500 characters maximum
- Returns undefined for empty/null values

Validation & Storage:
- Instructions are stored in `orders.special_instructions` column
- Cleaned text prevents excessive whitespace and potential injection issues
- Length limiting ensures readability on kitchen displays and tickets

Frontend Integration:
- Checkout page includes textarea for special instructions (max 500 chars)
- Dashboard displays instructions in order details and kitchen view
- Instructions shown alongside other order customization fields

Usage Examples:
- Customer requests: "no onions", "extra raita", "pack separately"
- Kitchen receives clean, readable instructions
- Staff can see customer preferences during preparation and serving

```mermaid
flowchart TD
Input["Customer Input:<br/>special_instructions"] --> Clean["cleanInstructions()<br/>normalize whitespace<br/>trim to 500 chars"]
Clean --> Store["Store in orders.special_instructions"]
Store --> Display["Display in:<br/>- Kitchen view<br/>- Order details<br/>- Staff dashboard"]
```

**Diagram sources**
- [spice.js:21-26](file://biryanibox-backend/utils/spice.js#L21-L26)
- [orders.js:723-727](file://biryanibox-backend/routes/orders.js#L723-L727)

**Section sources**
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [orders.js:534-746](file://biryanibox-backend/routes/orders.js#L534-L746)

### Checkout Flow API
Endpoints:
- POST /api/checkout/validate — validate cart contents and stock
- POST /api/checkout — place order with discounts and delivery fee
- GET /api/checkout/invoice/:orderId — generate invoice summary

Flow:
- Validate ensures all items exist, are available, and have sufficient ingredients
- Gift card validation and partial usage supported; expiry handled
- Reward coupon discount applied after gift card deduction
- Dynamic delivery fee calculated via pricing service; fallback used on errors
- Transactional order creation claims cart, creates order + items, deducts stock, awards loyalty points
- Post-transaction gift card balance update and transaction recording
- Auto-creates delivery record for delivery orders

```mermaid
sequenceDiagram
participant UI as "Checkout UI"
participant API as "API Client"
participant CHK as "Checkout Router"
participant DB as "PostgreSQL"
UI->>API : POST /api/checkout/validate
API->>CHK : POST /checkout/validate
CHK->>DB : Load cart + recipes + ingredients
DB-->>CHK : Cart rows
CHK-->>API : { success, message, total }
UI->>API : POST /api/checkout
API->>CHK : POST /checkout
CHK->>DB : $transaction (claim cart, create order, create items, deduct stock, award loyalty)
DB-->>CHK : Order
CHK->>DB : Update gift card balance + create transaction
CHK->>DB : Create delivery record (if delivery)
CHK-->>API : { success, data : {order,delivery,discount_summary} }
API-->>UI : Confirmation
```

**Diagram sources**
- [checkout.js:21-343](file://biryanibox-backend/routes/checkout.js#L21-L343)

**Section sources**
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)

### Practical Ordering Scenarios

#### Scenario A: Guest diner scans table QR and places an order
- Steps:
  - Browse menu with filters
  - Add items to cart (requires auth; guest flow uses table session)
  - Submit contact details (name, phone, optional email)
  - **Optionally add special instructions for customization**
  - Place order via POST /api/orders/guest
  - Track order via GET /api/orders/track/:id
- Validation:
  - Contact fields required for guest orders
  - Table must exist; order_type inferred from context
  - Stale/unavailable items rejected with specific codes

#### Scenario B: Signed-in customer checks out with gift card and reward coupon
- Steps:
  - Validate cart via POST /api/checkout/validate
  - Apply gift card code; partial usage supported
  - Apply reward coupon discount
  - Calculate dynamic delivery fee for delivery orders
  - **Add special instructions for kitchen customization**
  - Place order via POST /api/checkout
  - Receive order confirmation with discount summary and loyalty points earned

#### Scenario C: Staff POS creates an order for a customer
- Steps:
  - Select items and customer
  - Provide contact details and payment method
  - **Capture special instructions from customer**
  - Place order via POST /api/orders
  - Kitchen notified immediately; status transitions managed by staff roles

#### Scenario D: Manager uploads menu item image
- Steps:
  - Select image file (JPG, PNG, WebP, AVIF, max 5MB)
  - Upload via POST /api/menu/upload-image
  - Receive public URL and storage path
  - Use URL when creating/updating menu item
  - Image appears in menu listings and order history

**Section sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [checkout.js:82-343](file://biryanibox-backend/routes/checkout.js#L82-L343)
- [Cart.jsx:731-800](file://biryanibox-frontend/src/pages/Cart.jsx#L731-L800)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [menu.js:81-133](file://biryanibox-backend/routes/menu.js#L81-L133)

## Dependency Analysis
- Routes depend on Prisma models defined in schema.prisma
- Orders route integrates with notification utilities and Resend for emails
- Checkout route integrates with delivery pricing service for dynamic fees
- **Menu route integrates with Supabase Storage for image management**
- **Orders route uses spice utility for instruction sanitization**
- Frontend API client centralizes base URL, token injection, and error normalization

```mermaid
graph LR
M["menu.js"] --> P["schema.prisma"]
M --> S["supabase.js"]
C["cart.js"] --> P
O["orders.js"] --> P
O --> U["utils/spice.js"]
X["checkout.js"] --> P
O --> N["utils/notify.js"]
O --> E["Resend (email)"]
X --> DP["services/deliveryPricingService.js"]
FE["api.js"] --> S["server.js"]
```

**Diagram sources**
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)
- [cart.js:1-116](file://biryanibox-backend/routes/cart.js#L1-L116)
- [orders.js:1-1283](file://biryanibox-backend/routes/orders.js#L1-L1283)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)
- [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [supabase.js:1-33](file://biryanibox-backend/config/supabase.js#L1-L33)

**Section sources**
- [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- [orders.js:1-1283](file://biryanibox-backend/routes/orders.js#L1-L1283)
- [checkout.js:1-343](file://biryanibox-backend/routes/checkout.js#L1-L343)

## Performance Considerations
- Menu listing uses indexed ordering by category and name; search uses efficient substring matching
- **Image uploads use memory storage (multer.memoryStorage) to avoid disk I/O overhead**
- **Supabase Storage handles large file transfers asynchronously with CDN caching**
- Cart operations avoid N+1 queries by projecting relations and folding them client-side
- Orders listing batches item and delivery records to reduce round-trips
- Checkout uses a database transaction to ensure atomicity of cart claim, order creation, stock deduction, and loyalty updates
- Dynamic delivery pricing includes fallback logic to prevent blocking on external service failures
- **Instruction sanitization is lightweight string processing with O(n) complexity**

## Troubleshooting Guide
Common issues and resolutions:
- Stale menu items in cart:
  - Error code MENU_ITEM_NOT_FOUND returned during order creation; client should drop stale lines and prompt confirmation
- Unavailable items:
  - 400 with code MENU_ITEM_UNAVAILABLE; remove or replace items before checkout
- Insufficient stock:
  - 400 with message indicating ingredient shortage; adjust quantities or restock ingredients
- Cart empty race condition:
  - 409 with code CART_EMPTY indicates another checkout claimed the cart first; refresh cart and retry
- Invalid status transition:
  - 400 with message explaining current status cannot move to requested status; verify role and allowed transitions
- Role not permitted:
  - 403 with message specifying role restrictions; ensure correct user role for the operation
- **Image upload failures:**
  - 400: Check file format (JPG/PNG/WebP/AVIF) and size (≤5MB)
  - 503: Verify Supabase configuration (SUPABASE_URL, SUPABASE_SECRET_KEY)
  - 502: Check Supabase bucket permissions and network connectivity
- **Special instructions issues:**
  - Instructions truncated to 500 characters automatically
  - Excessive whitespace normalized for better readability
  - Empty/null values stored as undefined to save space

**Section sources**
- [orders.js:565-591](file://biryanibox-backend/routes/orders.js#L565-L591)
- [checkout.js:159-170](file://biryanibox-backend/routes/checkout.js#L159-L170)
- [checkout.js:187-263](file://biryanibox-backend/routes/checkout.js#L187-L263)
- [orders.js:868-940](file://biryanibox-backend/routes/orders.js#L868-L940)
- [menu.js:84-133](file://biryanibox-backend/routes/menu.js#L84-L133)

## Conclusion
The Menu & Ordering API provides a robust foundation for menu browsing, cart management, and end-to-end order processing. It enforces strong validation, role-based access control, and consistent status transitions while supporting multiple order types and real-time tracking. The checkout flow integrates gift cards, reward coupons, and dynamic delivery pricing within a transactional boundary to ensure data integrity. 

**Recent enhancements include:**
- **Secure image upload endpoint with Supabase Storage integration for rich menu presentations**
- **Special instructions handling for customer customization requests with proper sanitization and validation**
- **Enhanced menu management capabilities with visual asset support**

Frontend components leverage these endpoints through a centralized API client, enabling smooth user experiences across guest and signed-in flows. The addition of image upload and special instructions features significantly improves the customer experience by allowing visual menu browsing and personalized order customization.