# Profile Hub

<cite>
**Referenced Files in This Document**
- [ProfileHub.jsx](file://biryanibox-frontend/src/pages/ProfileHub.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [loyalty.js](file://biryanibox-backend/routes/loyalty.js)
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
The Profile Hub is a tabbed user profile experience that lets customers track active orders, review order history, manage rewards and loyalty points, submit feedback, read announcements, manage saved addresses, and edit personal information including password changes and OTP-based password recovery. It integrates with backend APIs for orders, users, addresses, feedback, announcements, and loyalty operations while managing local state and lightweight client-side spend tracking.

## Project Structure
The Profile Hub lives as a single React page component and coordinates data through a centralized API service layer. Backend routes expose endpoints for user profile updates, password changes, loyalty balance and transactions, and tier configuration.

```mermaid
graph TB
subgraph "Frontend"
PH["ProfileHub.jsx"]
API["services/api.js"]
end
subgraph "Backend"
U["routes/users.js"]
L["routes/loyalty.js"]
end
PH --> API
API --> U
API --> L
```

**Diagram sources**
- [ProfileHub.jsx:1-15](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L15)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [users.js:1-8](file://biryanibox-backend/routes/users.js#L1-L8)
- [loyalty.js:1-9](file://biryanibox-backend/routes/loyalty.js#L1-L9)

**Section sources**
- [ProfileHub.jsx:1-15](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L15)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)

## Core Components
- Tabbed interface: Live Tracking, Order History, Rewards, Feedback, Announcements, Addresses, Edit Profile.
- Data fetching: Centralized API service handles authentication headers, token expiration handling, and error normalization.
- Local state: Each tab manages its own loading, success, and error states; live tracking uses auto-refresh and silent background refresh.
- User editing: Personal info update, password change, and OTP-based forgot-password flow.
- Rewards: Points balance, tier progress, benefits, earning rules, and transaction history.
- Address management: Add and delete saved delivery addresses.
- Feedback: Star rating, category selection, and submission with optional loyalty point award.
- Announcements: Public announcements with expandable offer details.

**Section sources**
- [ProfileHub.jsx:41-49](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L41-L49)
- [ProfileHub.jsx:349-516](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L349-L516)
- [ProfileHub.jsx:518-634](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L518-L634)
- [ProfileHub.jsx:642-678](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L642-L678)
- [ProfileHub.jsx:680-1358](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L680-L1358)

## Architecture Overview
The Profile Hub orchestrates multiple tabs, each responsible for its own data lifecycle. The API service normalizes responses and errors, while backend routes enforce permissions and persist data.

```mermaid
sequenceDiagram
participant UI as "ProfileHub.jsx"
participant Svc as "api.js"
participant Users as "users.js"
participant Loy as "loyalty.js"
UI->>Svc : GET /users/me
Svc-->>UI : { name, email, phone }
UI->>Svc : PATCH /users/me (name, phone)
Svc->>Users : PATCH /users/me
Users-->>Svc : { success, data }
Svc-->>UI : normalized response
UI->>Svc : GET /loyalty/ : userId
Svc->>Loy : GET /loyalty/ : userId
Loy-->>Svc : { points, current_tier, next_tier }
Svc-->>UI : normalized response
UI->>Svc : POST /loyalty/earn (feedback rule)
Svc->>Loy : POST /loyalty/earn
Loy-->>Svc : { total_points_earned }
Svc-->>UI : normalized response
```

**Diagram sources**
- [ProfileHub.jsx:562-600](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L562-L600)
- [ProfileHub.jsx:536-560](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L536-L560)
- [api.js:12-69](file://biryanibox-frontend/src/services/api.js#L12-L69)
- [users.js:94-132](file://biryanibox-backend/routes/users.js#L94-L132)
- [loyalty.js:31-55](file://biryanibox-backend/routes/loyalty.js#L31-L55)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)

## Detailed Component Analysis

### Tabbed Interface and Navigation
- Tabs are defined with labels and icons, and the active tab is persisted to localStorage and can be deep-linked via URL query parameter.
- When switching tabs, the component loads relevant data using the API service.
- Live Tracking automatically refreshes at a faster interval when an order is dispatched or in transit, and falls back to a slower interval otherwise.

```mermaid
flowchart TD
Start(["Mount ProfileHub"]) --> ReadTab["Read ?tab from URL<br/>and localStorage"]
ReadTab --> SetActive["Set activeTab"]
SetActive --> LoadData["loadTab(activeTab)"]
LoadData --> |orders| FetchHistory["GET /orders/history/:id"]
LoadData --> |rewards| FetchLoyalty["GET /loyalty/:userId<br/>GET /loyalty/:userId/transactions"]
LoadData --> |addresses| FetchAddresses["GET /addresses"]
LoadData --> |announcements| FetchAnn["GET /announcements"]
FetchHistory --> RenderOrders["Render Order History"]
FetchLoyalty --> RenderRewards["Render Points + Tiers"]
FetchAddresses --> RenderAddresses["Render Saved Addresses"]
FetchAnn --> RenderAnn["Render Announcements"]
```

**Diagram sources**
- [ProfileHub.jsx:354-364](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L354-L364)
- [ProfileHub.jsx:469-516](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L469-L516)

**Section sources**
- [ProfileHub.jsx:41-49](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L41-L49)
- [ProfileHub.jsx:354-364](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L354-L364)
- [ProfileHub.jsx:469-516](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L469-L516)

### Live Order Tracking
- Displays all active orders with step-by-step progress tailored to order type (dine-in, pickup, delivery).
- Shows rider information, call link, and live location map link when available.
- Auto-refreshes more frequently when a rider is moving or awaiting payment.
- On completion, preloads order history and optionally switches to the Order History tab.

```mermaid
sequenceDiagram
participant UI as "ProfileHub.jsx"
participant Svc as "api.js"
participant Orders as "orders route"
UI->>Svc : GET /orders/live/ : customerId
Svc->>Orders : fetch active orders
Orders-->>Svc : { data, all }
Svc-->>UI : normalized list
Note over UI : Auto-refresh every 8s if dispatched/in_transit/picked_up/delivered<br/>else every 20s
UI->>Svc : GET /orders/live/ : customerId (silent)
Svc-->>UI : updated list
```

**Diagram sources**
- [ProfileHub.jsx:417-444](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L417-L444)
- [ProfileHub.jsx:446-467](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L446-L467)
- [api.js:110-131](file://biryanibox-frontend/src/services/api.js#L110-L131)

**Section sources**
- [ProfileHub.jsx:114-347](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L114-L347)
- [ProfileHub.jsx:417-467](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L417-L467)

### Order History
- Loads historical orders on tab switch.
- Displays order number, date/time, items count, discounts, total, and status badge.
- Uses localized formatting for dates and times.

**Section sources**
- [ProfileHub.jsx:724-767](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L724-L767)
- [ProfileHub.jsx:469-477](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L469-L477)

### Rewards and Loyalty Program
- Points balance and current tier are fetched from the loyalty endpoint.
- Tier progress shows Bronze, Silver, Gold ranges with visual bars.
- Benefits per tier are displayed, along with how-to-earn rules and recent transactions.
- Spend Reward Tracker maintains a local running total and coupon unlocks based on milestones.

```mermaid
classDiagram
class ProfileHub {
+activeTab
+loyalty
+txns
+allTiers
+userPoints
+currentTierName
}
class LoyaltyAPI {
+get(userId)
+transactions(userId)
+earn(body)
}
class LoyaltyRoute {
+GET / : userId
+GET / : userId/transactions
+POST /earn
}
ProfileHub --> LoyaltyAPI : "calls"
LoyaltyAPI --> LoyaltyRoute : "fetches"
```

**Diagram sources**
- [ProfileHub.jsx:478-508](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L478-L508)
- [ProfileHub.jsx:831-933](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L831-L933)
- [loyalty.js:31-55](file://biryanibox-backend/routes/loyalty.js#L31-L55)
- [loyalty.js:57-70](file://biryanibox-backend/routes/loyalty.js#L57-L70)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)

**Section sources**
- [ProfileHub.jsx:88-100](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L88-L100)
- [ProfileHub.jsx:478-508](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L478-L508)
- [ProfileHub.jsx:769-933](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L769-L933)
- [loyalty.js:10-16](file://biryanibox-backend/routes/loyalty.js#L10-L16)
- [loyalty.js:31-55](file://biryanibox-backend/routes/loyalty.js#L31-L55)
- [loyalty.js:80-133](file://biryanibox-backend/routes/loyalty.js#L80-L133)

### Feedback Submission
- Requires star rating and review text.
- Sends feedback with customer context and awards loyalty points upon success.
- Provides success state and option to submit another feedback.

```mermaid
flowchart TD
Start(["Submit Feedback"]) --> Validate["Validate rating and review"]
Validate --> |Invalid| ShowError["Show validation error"]
Validate --> |Valid| Submit["POST /feedback"]
Submit --> |Success| EarnPts["POST /loyalty/earn (feedback)"]
EarnPts --> Done["Show success and reset form"]
Submit --> |Error| ShowError
```

**Diagram sources**
- [ProfileHub.jsx:536-560](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L536-L560)
- [ProfileHub.jsx:936-1046](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L936-L1046)

**Section sources**
- [ProfileHub.jsx:536-560](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L536-L560)
- [ProfileHub.jsx:936-1046](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L936-L1046)

### Announcements
- Loads public announcements and renders them with badges for priority, festival, offers, and scheduled time.
- Expandable sections show offer scope and applicable items.

**Section sources**
- [ProfileHub.jsx:1048-1130](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1048-L1130)
- [ProfileHub.jsx:503-506](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L503-L506)

### Address Management
- Toggle add-address form and validate required fields.
- Create and delete addresses, with success/error messages.

**Section sources**
- [ProfileHub.jsx:518-534](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L518-L534)
- [ProfileHub.jsx:1132-1191](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1132-L1191)

### Edit Profile and Password Management
- Personal info update sends name and phone to the user profile endpoint and updates local auth context.
- Password change validates current/new passwords and enforces minimum length.
- Forgot-password flow sends OTP to email and resets password with OTP verification.

```mermaid
sequenceDiagram
participant UI as "ProfileHub.jsx"
participant Svc as "api.js"
participant Users as "users.js"
participant Auth as "auth route"
UI->>Svc : PATCH /users/me (name, phone)
Svc->>Users : PATCH /users/me
Users-->>Svc : { success, data }
Svc-->>UI : normalized response
UI->>Svc : PATCH /users/me/password (current, new)
Svc->>Users : PATCH /users/me/password
Users-->>Svc : { success, message }
Svc-->>UI : normalized response
UI->>Svc : POST /auth/forgot-password-otp (email)
Svc->>Auth : send OTP
Auth-->>Svc : { success }
Svc-->>UI : normalized response
UI->>Svc : POST /auth/reset-password-otp (email, otp, new_password)
Svc->>Auth : verify OTP and reset
Auth-->>Svc : { success }
Svc-->>UI : normalized response
```

**Diagram sources**
- [ProfileHub.jsx:562-600](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L562-L600)
- [ProfileHub.jsx:602-634](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L602-L634)
- [api.js:71-86](file://biryanibox-frontend/src/services/api.js#L71-L86)
- [users.js:94-132](file://biryanibox-backend/routes/users.js#L94-L132)

**Section sources**
- [ProfileHub.jsx:562-600](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L562-L600)
- [ProfileHub.jsx:602-634](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L602-L634)
- [ProfileHub.jsx:1193-1349](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1193-L1349)
- [users.js:94-132](file://biryanibox-backend/routes/users.js#L94-L132)

## Dependency Analysis
- Frontend dependencies:
  - ProfileHub depends on api.js for all HTTP calls and useAuth for user context.
  - Uses framer-motion for tab transitions and lucide-react for icons.
- Backend dependencies:
  - users.js exposes profile read/update, password change, and loyalty endpoints.
  - loyalty.js provides rules, tiers, balance, transactions, earn/redeem/referral operations.

```mermaid
graph LR
PH["ProfileHub.jsx"] --> API["api.js"]
API --> U["users.js"]
API --> L["loyalty.js"]
U --> DB["Prisma Postgres"]
L --> DB
```

**Diagram sources**
- [ProfileHub.jsx:1-15](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L15)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [users.js:1-8](file://biryanibox-backend/routes/users.js#L1-L8)
- [loyalty.js:1-9](file://biryanibox-backend/routes/loyalty.js#L1-L9)

**Section sources**
- [ProfileHub.jsx:1-15](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L15)
- [api.js:1-16](file://biryanibox-frontend/src/services/api.js#L1-L16)
- [users.js:1-8](file://biryanibox-backend/routes/users.js#L1-L8)
- [loyalty.js:1-9](file://biryanibox-backend/routes/loyalty.js#L1-L9)

## Performance Considerations
- Live tracking uses adaptive polling intervals to reduce network load while keeping rider movement visible.
- Silent background refresh avoids showing spinners for non-critical data reloads.
- Local spend tracking uses localStorage with safe wrappers to avoid blocking storage errors.
- Error paths catch failures gracefully and keep UI responsive.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Network issues: The API service throws a descriptive network error when fetch fails.
- Token expiration: A global 401 handler clears stale tokens and dispatches an unauthorized event.
- Validation errors: Forms display inline errors for missing fields, mismatched passwords, and invalid ratings.
- Permission restrictions: Backend routes return 401/403 for unauthorized actions; frontend surfaces messages.

**Section sources**
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)
- [ProfileHub.jsx:536-560](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L536-L560)
- [ProfileHub.jsx:562-600](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L562-L600)
- [users.js:112-132](file://biryanibox-backend/routes/users.js#L112-L132)

## Conclusion
The Profile Hub delivers a cohesive, tabbed profile experience with robust data fetching, local state management, and clear error handling. It supports real-time order tracking, comprehensive rewards visibility, address management, feedback submission, and secure profile edits including OTP-based password recovery. The design emphasizes responsiveness and accessibility through semantic forms, clear labels, and consistent visual feedback.

[No sources needed since this section summarizes without analyzing specific files]