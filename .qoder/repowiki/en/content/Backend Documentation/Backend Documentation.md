# Backend Documentation

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [package.json](file://biryanibox-backend/package.json)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [supabase.js](file://biryanibox-backend/config/supabase.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [serialize.js](file://biryanibox-backend/utils/serialize.js)
- [spice.js](file://biryanibox-backend/utils/spice.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [menu.js](file://biryanibox-backend/routes/menu.js)
- [checkout.js](file://biryanibox-backend/routes/checkout.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
</cite>

## Update Summary
**Changes Made**
- Added new Supabase Storage integration section for image uploads with format validation and 5MB limits
- Updated order handling documentation to include special instructions support
- Enhanced financial reporting section with revenue, cost of goods, and profit analysis
- Added new middleware and utility functions for image processing and instruction sanitization
- Updated dependency analysis to include Supabase client and multer configuration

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
This document describes the backend for Biryani Box, an Express.js API server backed by PostgreSQL through Prisma ORM. It covers server configuration, middleware chain, routing structure, JWT authentication with role-based access control, database schema design, service layer utilities, error handling, logging, background jobs, and guidance for extending the API surface safely. The system now includes a comprehensive image upload system using Supabase Storage, enhanced order handling with special instructions, and improved financial reporting capabilities.

## Project Structure
The backend lives under `biryanibox-backend`. The entry point is `server.js`, which configures CORS, JSON parsing, mounts route modules, starts background jobs, and wires a global error handler. Routes are grouped by domain under `routes/`. Shared logic is split into `middleware/`, `services/`, `utils/`, and `config/`. Database models live in `prisma/schema.prisma` and migrations under `prisma/migrations/`.

```mermaid
graph TB
Client["Client Apps"] --> Server["Express App<br/>server.js"]
Server --> CORS["CORS Middleware"]
Server --> Body["JSON / URL Encoders"]
Server --> Routes["Route Modules<br/>routes/*"]
Routes --> AuthMW["Auth Middleware<br/>middleware/auth.js"]
Routes --> DB["Prisma Client<br/>config/prisma.js"]
Routes --> Services["User Service<br/>services/userService.js"]
Routes --> Utils["Serialization & Notify<br/>utils/*"]
Routes --> Storage["Supabase Storage<br/>config/supabase.js"]
Server --> Jobs["Background Jobs<br/>server.js"]
Jobs --> DB
Jobs --> Utils
Server --> Err["Global Error Handler<br/>middleware/errorHandler.js"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components
- Server bootstrap and middleware pipeline:
  - Loads environment variables, initializes Prisma, sets up CORS with dynamic origin allowlist, parses JSON and URL-encoded bodies, mounts all routes, registers a root health endpoint, and installs the global error handler.
  - Starts two background jobs at startup: reservation auto-reserve and catering reminder.
- Authentication and authorization:
  - JWT verification, optional token resolution, role-based guards, and staff check-in enforcement.
- Data access:
  - Single Prisma client instance reused across the process.
- Image storage:
  - Supabase Storage integration for secure, scalable image hosting with format validation and size limits.
- Utilities:
  - Password hashing, OTP generation, JWT signing, name field normalization, response serialization to keep `_id` compatibility, fire-and-forget notification helpers, spice level normalization, and instruction sanitization.
- Route modules:
  - Domain-specific routers for auth, users, menu, orders, cart, checkout, reservations, catering, deliveries, addresses, tables, notifications, chefs, kitchen, loyalty, reviews, contact, dashboard, shifts, announcements, feedback, leaves, budget, waste, and delivery pricing.

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Architecture Overview
The API follows a layered pattern:
- HTTP layer (Express): request parsing, CORS, routing, and error handling.
- Middleware layer: authentication, authorization, and check-in enforcement.
- Route layer: input validation, business orchestration, and response shaping.
- Service layer: reusable primitives such as password hashing, OTP, and JWT signing.
- Storage layer: Supabase Storage for images with format validation and size limits.
- Data layer: Prisma ORM against PostgreSQL.
- Background jobs: scheduled tasks for reservations and catering reminders.

```mermaid
sequenceDiagram
participant C as "Client"
participant E as "Express"
participant A as "Auth Middleware"
participant R as "Route Handler"
participant S as "UserService"
participant ST as "Supabase Storage"
participant P as "Prisma Client"
participant N as "Notify Utility"
C->>E : "HTTP Request"
E->>A : "protect / authorize"
A->>P : "Resolve user by JWT id"
P-->>A : "User row"
A-->>R : "req.user attached"
R->>S : "Business helper calls"
S-->>R : "Hashed values / tokens"
R->>ST : "Image upload (if needed)"
ST-->>R : "Public URL"
R->>P : "Query / Mutation"
P-->>R : "Result"
R->>N : "Optional side effects"
N-->>R : "Fire-and-forget result"
R-->>C : "JSON Response"
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Detailed Component Analysis

### Server Configuration and Middleware Chain
- Environment and database:
  - `.env` values are loaded; Prisma client is initialized once per process and cached on `globalThis` during development to avoid pool leaks.
- CORS:
  - Allowed origins include local dev URLs, Vercel preview domains, and a configurable comma-separated list from `CLIENT_URL`. Credentials and common headers/methods are enabled.
- Body parsing:
  - JSON body limit set to 10 MB; URL-encoded bodies parsed with extended mode.
- Routing:
  - All domain routes are mounted under `/api/*`.
- Health endpoint:
  - Root path returns a simple status object.
- Global error handler:
  - Installed last to catch unhandled errors and normalize responses.
- Background jobs:
  - Reservation job runs every 5 minutes and at startup.
  - Catering reminder job runs every hour and at startup.

```mermaid
flowchart TD
Start(["Server Startup"]) --> Env["Load .env"]
Env --> Prisma["Initialize Prisma Client"]
Prisma --> CORS["Configure CORS"]
CORS --> Parse["Parse JSON / URL Bodies"]
Parse --> Mount["Mount Route Modules"]
Mount --> Health["Register Health Endpoint"]
Health --> Err["Install Global Error Handler"]
Err --> Listen["Listen on PORT"]
Listen --> Jobs["Start Background Jobs"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Authentication System and Role-Based Access Control
- Token handling:
  - Tokens are extracted from the `Authorization: Bearer <token>` header.
  - `protect` verifies the token, resolves the user from Postgres, attaches `req.user`, and rejects unauthorized requests.
  - `optionalProtect` allows guest flows where a valid token enriches the request but missing or invalid tokens do not fail the request.
- Authorization:
  - `authorize(...roles)` enforces that `req.user.role` is in the allowed set.
- Check-in enforcement:
  - Staff roles (`manager`, `waiter`, `chef`, `delivery`) must be checked in. Owners and customers bypass this rule.
  - The system first checks the `is_checked_in` flag, then falls back to an active shift log row and self-heals the flag if needed.

```mermaid
flowchart TD
Req(["Incoming Request"]) --> Extract["Extract Bearer Token"]
Extract --> HasToken{"Token present?"}
HasToken --> |No| Unauthorized["401 Not authorized"]
HasToken --> |Yes| Verify["Verify JWT and resolve user"]
Verify --> Found{"User found?"}
Found --> |No| Unauthorized
Found --> Attach["Attach req.user"]
Attach --> RoleCheck{"Role allowed?"}
RoleCheck --> |No| Forbidden["403 Role not authorized"]
RoleCheck --> |Yes| CheckIn{"Staff role needs check-in?"}
CheckIn --> |No| Next["Proceed to route"]
CheckIn --> |Yes| Flag{"is_checked_in true?"}
Flag --> |Yes| Next
Flag --> |No| ShiftLog{"Active shift log?"}
ShiftLog --> |Yes| SelfHeal["Set is_checked_in = true"] --> Next
ShiftLog --> |No| Blocked["403 Check-in required"]
```

**Diagram sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Image Upload System with Supabase Storage
**Updated** New image upload system supporting multiple formats with Supabase Storage integration.

- Storage configuration:
  - Supabase client created with service role for server-only operations.
  - Bucket lifecycle management with automatic creation and public access.
  - File size limit of 5MB enforced at both multer and Supabase levels.
- Format validation:
  - Supports JPG, PNG, WebP, and AVIF formats only.
  - MIME type validation prevents unsupported file types.
  - Random suffix generation prevents filename collisions.
- Upload workflow:
  - Multer buffers files in memory (no local disk storage).
  - Path generation includes timestamp and random bytes for uniqueness.
  - Public URL retrieval for immediate frontend use.
- Error handling:
  - Graceful fallback when Supabase is not configured.
  - Specific error messages for size limits and unsupported formats.
  - Race condition handling for bucket creation.

```mermaid
flowchart TD
Upload["Image Upload Request"] --> Multer["Multer Validation<br/>Size: 5MB, Formats"]
Multer --> Valid{"Valid format?"}
Valid --> |No| Error["400 Bad Request"]
Valid --> |Yes| Config{"Supabase configured?"}
Config --> |No| Unavailable["503 Service Unavailable"]
Config --> |Yes| Bucket["Ensure Bucket Exists"]
Bucket --> Upload["Upload to Supabase"]
Upload --> Success["Return Public URL"]
```

**Diagram sources**
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [menu.js:19-133](file://biryanibox-backend/routes/menu.js#L19-L133)

**Section sources**
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)

### Enhanced Order Handling with Special Instructions
**Updated** Orders now support customer special instructions with sanitization and formatting.

- Instruction processing:
  - Free-text special instructions accepted from checkout forms.
  - Sanitization removes excessive whitespace and truncates to 500 characters.
  - Integration with kitchen ticket printing systems.
- Order creation flow:
  - Instructions stored alongside other order metadata.
  - Available for both signed-in customers and guest QR ordering.
  - Displayed to kitchen staff and delivery personnel.
- Spice level normalization:
  - Accepts both numeric (0-3) and text ("mild", "medium", "hot") inputs.
  - Normalizes to standardized words for consistent display.
  - Handles edge cases and invalid inputs gracefully.

```mermaid
flowchart TD
Order["Order Creation"] --> Input["Customer Input"]
Input --> Clean["Sanitize Instructions<br/>cleanInstructions()"]
Clean --> Normalize["Normalize Spice Level<br/>normalizeSpiceWord()"]
Normalize --> Store["Store in Order Record"]
Store --> Kitchen["Display to Kitchen Staff"]
```

**Diagram sources**
- [checkout.js:84-348](file://biryanibox-backend/routes/checkout.js#L84-L348)
- [orders.js:523-815](file://biryanibox-backend/routes/orders.js#L523-L815)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

**Section sources**
- [checkout.js:1-348](file://biryanibox-backend/routes/checkout.js#L1-L348)
- [orders.js:1-1272](file://biryanibox-backend/routes/orders.js#L1-L1272)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

### Improved Financial Reporting
**Updated** Enhanced financial analytics with revenue tracking, cost analysis, and profitability metrics.

- Revenue calculation:
  - Aggregates total revenue from paid orders.
  - Tracks average order value and order counts.
  - Real-time updates as orders are completed.
- Cost of goods analysis:
  - Calculates COGS based on ingredient costs and recipe quantities.
  - Batch queries to avoid N+1 database problems.
  - Handles deleted menu items gracefully.
- Profitability metrics:
  - Gross profit calculation (revenue minus COGS).
  - Profit margin percentage.
  - Break-even analysis with fixed costs and contribution margins.
- Dashboard integration:
  - REST endpoint for admin dashboards.
  - Protected by owner/manager role authorization.
  - Comprehensive data for financial decision-making.

```mermaid
flowchart TD
Revenue["Paid Orders"] --> Calculate["Calculate Total Revenue"]
COGS["Recipe Ingredients"] --> CostCalc["Calculate Cost of Goods"]
Calculate --> Profit["Compute Profit"]
CostCalc --> Profit
Profit --> Metrics["Generate Financial Metrics"]
Metrics --> Dashboard["Admin Dashboard"]
```

**Diagram sources**
- [orders.js:107-173](file://biryanibox-backend/routes/orders.js#L107-L173)

**Section sources**
- [orders.js:107-173](file://biryanibox-backend/routes/orders.js#L107-L173)

### Database Schema Design with Prisma ORM
Key modeling decisions:
- IDs:
  - All primary keys are 24-character lowercase hex strings generated via a database function to remain compatible with legacy MongoDB ObjectId values while new rows are created by Prisma.
- Enums:
  - Enum-like fields are stored as plain strings to preserve legacy values and avoid runtime cast failures during migration phases.
- Timestamps:
  - Column names mirror Mongoose conventions (`created_at`, `updated_at`, or `createdAt`/`updatedAt` where the original schema used them).
- Relations and constraints:
  - Foreign key relations use `onDelete` semantics chosen to match historical behavior: `Cascade` for ephemeral child data, `SetNull` for references that should survive deletion.
  - Indexes and unique constraints replicate Mongo indexes and uniqueness rules.

Representative entities and relationships:
- User:
  - Central entity with roles, verification flags, loyalty fields, and multiple relations to orders, addresses, notifications, reviews, chef profiles, shifts, leaves, announcements, budgets, waste logs, loyalty transactions, gift cards, and restaurant tables.
- MenuItem:
  - Menu catalog with availability, stock, ratings, and recipe links.
- Order and OrderItem:
  - Orders capture price breakdowns, statuses, timestamps, delivery details, and special instructions; items snapshot menu data at purchase time.
- CartItem and Address:
  - Per-user shopping state and saved addresses.
- Ingredient and MenuRecipe:
  - Inventory and recipes linking ingredients to menu items.
- Delivery:
  - Delivery lifecycle tracking with driver assignment, location updates, and dispatch gates.
- Notification, Review, Feedback:
  - In-app notifications, dish reviews, and multi-role feedback workflows.
- Reservation and RestaurantTable:
  - Table management and reservation scheduling with auto-reservation support.
- CateringOrder:
  - Catering event bookings with reminder guard flags.
- LoyaltyTier, LoyaltyTransaction, GiftCard, GiftCardTransaction:
  - Loyalty tiers, point transactions, gift card issuance and redemption.
- ChefProfile, ChefOrderAssignment, KitchenStation, ShiftLog:
  - Chef profiles, order assignments, stations, and shift logs.
- Leave, Announcement, ContactMessage, BudgetEntry, WasteLog, DeliveryPricing:
  - Back-office features including leave requests, announcements, contact messages, budget entries, waste logs, and delivery pricing.

```mermaid
erDiagram
USER ||--o{ ORDER : "places"
USER ||--o{ CART_ITEM : "owns"
USER ||--o{ ADDRESS : "owns"
USER ||--o{ NOTIFICATION : "receives"
USER ||--o{ REVIEW : "writes"
USER ||--o{ FEEDBACK : "submits"
USER ||--o{ LOYALTY_TRANSACTION : "earns"
USER ||--o{ GIFT_CARD : "sends"
USER ||--o{ RESERVATION : "makes"
USER ||--o{ DELIVERY : "orders"
USER ||--o{ CHEF_PROFILE : "has"
USER ||--o{ SHIFT_LOG : "logs"
USER ||--o{ LEAVE : "requests"
USER ||--o{ ANNOUNCEMENT : "reads"
USER ||--o{ BUDGET_ENTRY : "creates"
USER ||--o{ WASTE_LOG : "records"
MENU_ITEM ||--o{ ORDER_ITEM : "included in"
MENU_ITEM ||--o{ REVIEW : "rated by"
MENU_ITEM ||--o{ MENU_RECIPE : "uses"
INGREDIENT ||--o{ MENU_RECIPE : "used in"
ORDER ||--o{ ORDER_ITEM : "contains"
ORDER ||--o| DELIVERY : "fulfilled by"
ORDER ||--o{ LOYALTY_TRANSACTION : "earns"
ORDER ||--o{ GIFT_CARD_TRANSACTION : "redeems"
GIFT_CARD ||--o{ GIFT_CARD_TRANSACTION : "consumed by"
RESTAURANT_TABLE ||--o{ RESERVATION : "assigned to"
USER ||--o{ RESTAURANT_TABLE : "waiter"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:140-169](file://biryanibox-backend/prisma/schema.prisma#L140-L169)
- [schema.prisma:185-330](file://biryanibox-backend/prisma/schema.prisma#L185-L330)
- [schema.prisma:344-442](file://biryanibox-backend/prisma/schema.prisma#L344-L442)
- [schema.prisma:457-554](file://biryanibox-backend/prisma/schema.prisma#L457-L554)
- [schema.prisma:571-656](file://biryanibox-backend/prisma/schema.prisma#L571-L656)
- [schema.prisma:658-800](file://biryanibox-backend/prisma/schema.prisma#L658-L800)

**Section sources**
- [schema.prisma:1-800](file://biryanibox-backend/prisma/schema.prisma#L1-L800)

### Service Layer Pattern and Utility Functions
- UserService:
  - Provides password hashing and comparison, OTP generation, JWT signing, and name field normalization. These replace Mongoose hooks and ensure consistent behavior across routes.
- Serialization:
  - Adds `_id` aliases for backward compatibility, strips sensitive fields from user objects, and folds Prisma relations into legacy populate shapes.
- Notifications:
  - Fire-and-forget helpers that sanitize inputs, create single or bulk notifications, and swallow errors so critical operations are not blocked by side effects.
- Spice Processing:
  - Normalizes spice level inputs between numeric and text formats.
  - Sanitizes free-text instructions for kitchen displays.
  - Handles edge cases and invalid inputs gracefully.

```mermaid
classDiagram
class UserService {
+hashPassword(plain) string
+matchPassword(plain, hash) boolean
+resolveNameFields(fields, existing) object
+generateOtp() object
+signToken(user) string
}
class Serialize {
+withId(value) any
+withIds(value) any
+publicUser(user) object
+publicUsers(users) array
+foldRelations(value, relations) any
}
class Notify {
+notify(data) Promise~object~
+notifyMany(rows) Promise~object~
}
class SpiceUtils {
+normalizeSpiceWord(input) string
+cleanInstructions(input) string
}
class PrismaClient {
+user
+menuItem
+order
+notification
}
UserService --> PrismaClient : "uses via config"
Serialize --> PrismaClient : "shapes results"
Notify --> PrismaClient : "creates notifications"
```

**Diagram sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

**Section sources**
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

### Authentication Endpoints and Flow
Endpoints covered by the auth router include OTP-based registration, direct registration, login, logout, profile retrieval, token refresh, and password reset flows using both email links and OTPs. Email delivery supports Resend and SMTP with fallback behavior.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Auth as "Auth Router"
participant Svc as "UserService"
participant DB as "Prisma Client"
participant Mail as "Email Provider"
Client->>Auth : "POST /send-otp"
Auth->>DB : "Upsert pending user"
Auth->>Mail : "Send OTP email"
Mail-->>Auth : "Delivery result"
Auth-->>Client : "OTP sent"
Client->>Auth : "POST /verify-otp"
Auth->>DB : "Validate OTP and update user"
Auth->>Svc : "Sign JWT"
Auth-->>Client : "Session token + user"
Client->>Auth : "POST /login"
Auth->>DB : "Find user and verify password"
Auth->>Svc : "Sign JWT"
Auth-->>Client : "Session token + user"
Client->>Auth : "POST /forgot-password"
Auth->>DB : "Store reset token"
Auth->>Mail : "Send reset link"
Mail-->>Auth : "Delivery result"
Auth-->>Client : "Reset email sent"
Client->>Auth : "POST /reset-password"
Auth->>DB : "Validate token and update password"
Auth->>Svc : "Sign JWT"
Auth-->>Client : "New session token"
```

**Diagram sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

### Users and Menu Route Examples
- Users:
  - List, read own profile, update profile, change password, read by ID, create/update/delete staff, manage status, adjust loyalty points, and fetch loyalty history. Input fields are whitelisted and coerced before being written to the database.
- Menu:
  - Public listing with filters, search, and sorting; protected CRUD endpoints for owners/managers; availability and stock toggles. Now includes image upload functionality with Supabase Storage integration.

```mermaid
flowchart TD
UReq["Users Request"] --> Validate["Whitelist and coerce fields"]
Validate --> Authorize["Role-based authorization"]
Authorize --> Persist["Prisma mutation"]
Persist --> Shape["Strip sensitive fields and add _id alias"]
Shape --> URes["Users Response"]
MReq["Menu Request"] --> Filters["Build query filters"]
Filters --> Query["Prisma findMany/findUnique"]
Query --> Serialize["Add _id alias"]
Serialize --> MRes["Menu Response"]
ImgReq["Image Upload"] --> Multer["Multer Validation"]
Multer --> Storage["Supabase Storage"]
Storage --> ImgRes["Public URL Response"]
```

**Diagram sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)

### Background Job Processing
- Reservation auto-reserve:
  - Every 5 minutes, scans confirmed reservations within a 30-minute window, marks associated tables reserved, notifies waiters and managers, and sets a guard flag to prevent reprocessing.
- Catering reminder:
  - Every hour, finds catering events scheduled for tomorrow with reminders not yet sent, sends in-app notifications to staff, emails owners/managers/chefs, and sets a guard flag.

```mermaid
flowchart TD
Start(["Job Scheduler"]) --> Scan["Scan relevant records"]
Scan --> Filter{"Within time window and not processed?"}
Filter --> |No| Wait["Wait until next interval"]
Filter --> |Yes| Action["Perform actions<br/>update DB, notify staff/email"]
Action --> Mark["Set guard flag"]
Mark --> Wait
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Dependency Analysis
- Runtime dependencies:
  - Express, CORS, dotenv, Prisma client, bcryptjs, jsonwebtoken, express-validator, multer, nodemailer, csv-parser, resend, @supabase/supabase-js.
- Module coupling:
  - Routes depend on middleware for auth and on services/utilities for shared logic.
  - Background jobs depend on Prisma and notification utilities.
  - Error handler centralizes error normalization.
  - Menu routes depend on Supabase Storage for image uploads.

```mermaid
graph LR
Server["server.js"] --> Routes["routes/*"]
Routes --> AuthMW["middleware/auth.js"]
Routes --> PrismaCfg["config/prisma.js"]
Routes --> SupabaseCfg["config/supabase.js"]
Routes --> UserService["services/userService.js"]
Routes --> Serialize["utils/serialize.js"]
Routes --> Notify["utils/notify.js"]
Routes --> SpiceUtils["utils/spice.js"]
Server --> ErrorHandler["middleware/errorHandler.js"]
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Performance Considerations
- Connection reuse:
  - Prisma client is cached on `globalThis` during development to avoid connection pool leaks when using watch modes.
- Query efficiency:
  - Prisma schemas define indexes on frequently filtered columns (e.g., user roles, order status, notification inboxes, menu category/name).
- Payload limits:
  - JSON body size is capped to 10 MB to protect memory usage.
- Side effects:
  - Notification writes are fire-and-forget to avoid blocking critical operations; failures are logged without propagating.
- Background jobs:
  - Guard flags prevent duplicate processing; intervals are tuned to operational needs (5 minutes for reservations, hourly for catering reminders).
- Image uploads:
  - Memory storage avoids disk I/O bottlenecks.
  - Supabase handles large-scale image serving efficiently.
  - Format validation reduces storage overhead.
- Financial calculations:
  - Batch queries prevent N+1 database problems.
  - Efficient aggregation of revenue and cost data.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Common error mappings:
  - CastError becomes a 404 resource-not-found response.
  - Duplicate key errors become 400 with the offending field named.
  - Validation errors aggregate messages into a single string.
- Authentication issues:
  - Missing or invalid tokens return 401; role mismatches return 403; staff without check-in receive a specific message indicating the requirement.
- Email delivery:
  - If no provider is configured in production, password reset and OTP flows throw an explicit error; in development, OTP codes may be printed to logs when providers are skipped.
- Background jobs:
  - Errors are caught and logged; guard flags ensure idempotency even if a job retries after partial work.
- Image upload issues:
  - Supabase not configured returns 503; check environment variables.
  - File size exceeds limit returns 400 with specific message.
  - Unsupported format rejected with clear error.
- Order processing:
  - Special instructions sanitized to prevent injection attacks.
  - Spice level normalization handles various input formats.

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

## Conclusion
The Biryani Box backend uses a clear separation of concerns: Express handles HTTP concerns, middleware secures requests, routes orchestrate business logic, services provide reusable primitives, and Prisma manages data access. JWT-based authentication with role-based guards and check-in enforcement ensures secure access. The schema preserves legacy compatibility while introducing strong relational integrity. Background jobs automate operational tasks, and centralized error handling plus fire-and-forget notifications improve reliability. The new Supabase Storage integration provides scalable image hosting, enhanced order handling captures customer preferences, and improved financial reporting enables data-driven business decisions.

## Appendices

### Adding a New Route
- Create a new module under `routes/` exporting an Express router.
- Mount it in `server.js` under `/api/<domain>`.
- Use `protect` and `authorize` from `middleware/auth.js` to secure endpoints.
- Whitelist and coerce input fields before writing to the database.
- Return responses shaped with `withId`/`withIds` from `utils/serialize.js`.
- For side effects, use `notify`/`notifyMany` from `utils/notify.js`.
- For image uploads, integrate with Supabase Storage using the established patterns.

**Section sources**
- [server.js:47-76](file://biryanibox-backend/server.js#L47-L76)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [serialize.js:1-77](file://biryanibox-backend/utils/serialize.js#L1-L77)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)

### Implementing Middleware
- Place reusable logic in `middleware/`.
- For authentication, follow the pattern in `middleware/auth.js`: extract token, verify JWT, resolve user, attach `req.user`, and handle errors consistently.
- For authorization, compose role checks with `authorize(...)`.
- For check-in requirements, use `requireCheckIn` to enforce staff presence.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

### Extending the API Surface
- Add new Prisma models only when necessary; maintain snake_case column names and 24-char hex IDs for compatibility.
- Keep enum-like fields as strings to preserve legacy values.
- Define indexes and unique constraints matching historical Mongo behavior.
- Update routes to use Prisma queries and serialize responses consistently.
- For file uploads, implement Multer validation and Supabase Storage integration.
- For complex data processing, add utility functions in `utils/` following existing patterns.

**Section sources**
- [schema.prisma:1-800](file://biryanibox-backend/prisma/schema.prisma#L1-L800)
- [menu.js:1-197](file://biryanibox-backend/routes/menu.js#L1-L197)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

### Security Considerations
- Enforce HTTPS in production and restrict CORS origins explicitly.
- Store passwords securely using bcrypt with appropriate salt rounds.
- Use short-lived JWTs and rotate secrets via environment variables.
- Validate and whitelist all inputs before persistence.
- Avoid returning sensitive fields; strip hashes and tokens from responses.
- Sanitize free-text inputs to prevent injection attacks.
- Validate file formats and sizes for uploads.
- Use service role credentials server-side only.

[No sources needed since this section provides general guidance]

### Input Validation and Error Handling
- Prefer explicit whitelists over broad acceptance of request bodies.
- Coerce types early (dates, numbers) and reject invalid values with clear messages.
- Centralize error mapping in the global error handler for consistent client responses.
- Validate file uploads with Multer and format restrictions.
- Sanitize free-text inputs for security and display purposes.

**Section sources**
- [users.js:22-55](file://biryanibox-backend/routes/users.js#L22-L55)
- [menu.js:7-21](file://biryanibox-backend/routes/menu.js#L7-L21)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [spice.js:21-26](file://biryanibox-backend/utils/spice.js#L21-L26)

### Logging Approaches
- Console logging is used throughout for OTP delivery, email sending, job execution, and errors.
- Background jobs log outcomes and errors without failing the main request flow.
- Email providers log delivery results and skip gracefully in development.
- Image upload operations log success and failure states.
- Financial calculations log performance metrics.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [menu.js:84-133](file://biryanibox-backend/routes/menu.js#L84-L133)

### Performance Optimization Techniques
- Reuse Prisma client instances.
- Leverage database indexes defined in the schema.
- Cap payload sizes and parse only what is needed.
- Use fire-and-forget notifications to avoid blocking critical paths.
- Tune background job intervals and guard flags to reduce redundant work.
- Implement batch queries for financial calculations.
- Use memory storage for temporary file processing.
- Cache Supabase client and bucket initialization.

[No sources needed since this section provides general guidance]

### Image Upload Implementation Guide
- Configure Supabase environment variables (SUPABASE_URL, SUPABASE_SECRET_KEY).
- Use Multer with memory storage and format validation.
- Implement bucket existence checking and creation.
- Generate unique filenames with timestamps and random suffixes.
- Handle upload errors gracefully with appropriate HTTP status codes.
- Return public URLs for immediate frontend use.

**Section sources**
- [supabase.js:1-67](file://biryanibox-backend/config/supabase.js#L1-L67)
- [menu.js:19-133](file://biryanibox-backend/routes/menu.js#L19-L133)

### Order Processing Enhancement Guide
- Accept special instructions in checkout and order creation endpoints.
- Sanitize instructions using cleanInstructions utility.
- Normalize spice levels using normalizeSpiceWord utility.
- Store instructions alongside other order metadata.
- Display instructions to kitchen staff and delivery personnel.

**Section sources**
- [checkout.js:84-348](file://biryanibox-backend/routes/checkout.js#L84-L348)
- [orders.js:523-815](file://biryanibox-backend/routes/orders.js#L523-L815)
- [spice.js:1-29](file://biryanibox-backend/utils/spice.js#L1-L29)

### Financial Reporting Implementation Guide
- Implement revenue aggregation from paid orders.
- Calculate cost of goods using recipe ingredients and unit costs.
- Provide break-even analysis with configurable fixed costs.
- Create protected endpoints for admin dashboards.
- Optimize queries to avoid N+1 database problems.

**Section sources**
- [orders.js:107-173](file://biryanibox-backend/routes/orders.js#L107-L173)