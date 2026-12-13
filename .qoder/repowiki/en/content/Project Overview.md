# Project Overview

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [AOTMS/package.json](file://AOTMS/package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)
- [server.js](file://biryanibox-backend/server.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [App.jsx (Frontend)](file://biryanibox-frontend/src/App.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [App.jsx (AOTMS)](file://AOTMS/src/App.jsx)
- [biryaniData.js](file://AOTMS/src/data/biryaniData.js)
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

Biryani Box is a full-stack restaurant management system that connects customers, staff, kitchen operations, delivery logistics, reservations, catering services, and business analytics into one cohesive ecosystem. The project is organized as a monorepo containing three distinct applications:

- **AOTMS**: A marketing and storytelling site with an embedded menu and cart experience.
- **biryanibox-frontend**: The main React application for customer ordering, staff dashboards, rider portals, reservations, catering, gift cards, loyalty, and analytics.
- **biryanibox-backend**: An Express.js API backed by Prisma and PostgreSQL that serves all domains including orders, inventory, deliveries, shifts, feedback, announcements, budgeting, waste tracking, and reporting.

The system supports multiple order types, including dine-in, pickup, and delivery. It also provides operational tools such as shift check-in/out, table management, chef assignments, reservation automation, catering reminders, and dashboard analytics.

This overview explains the purpose of each application, how they interact, and how common workflows like customer ordering and staff check-in are implemented across the stack.

## Project Structure

The repository follows a feature-oriented monorepo structure. Each subdirectory contains its own package configuration, build tooling, and source code.

```mermaid
graph TB
Root["Monorepo Root"]
AOTMS["AOTMS<br/>Marketing Site"]
Frontend["biryanibox-frontend<br/>Main React App"]
Backend["biryanibox-backend<br/>Express + Prisma + PostgreSQL"]
Database["PostgreSQL via Prisma"]
Root --> AOTMS
Root --> Frontend
Root --> Backend
Backend --> Database
Frontend --> Backend
AOTMS --> Backend
```

**Diagram sources**
- [package.json:1-6](file://package.json#L1-L6)
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

### Application Boundaries

| Application | Role | Primary Technology | Key Responsibilities |
|---|---|---|---|
| AOTMS | Marketing and brand storytelling site | React + Vite | Hero storytelling, ingredients, craft narrative, static menu showcase, QR access section, embedded checkout drawer |
| biryanibox-frontend | Main customer and staff application | React + Vite + Tailwind + React Router | Customer ordering, authentication, cart, checkout, reservations, catering, gift cards, delivery dashboard, staff dashboard, profile hub |
| biryanibox-backend | REST API and background jobs | Express + Prisma + PostgreSQL | Authentication, menu, orders, cart, checkout, reservations, tables, deliveries, shifts, users, notifications, feedback, announcements, budget, waste, loyalty, gift cards, dashboard reports |

**Section sources**
- [AOTMS/package.json:1-25](file://AOTMS/package.json#L1-L25)
- [biryanibox-frontend/package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [biryanibox-backend/package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components

The Biryani Box system is composed of three primary layers:

1. **Presentation Layer**
   - AOTMS provides a cinematic marketing experience with scroll-driven storytelling and a lightweight cart drawer.
   - The frontend app provides authenticated routing, role-based access, and pages for customers, staff, and riders.

2. **API Layer**
   - The backend exposes domain routes under `/api`, including auth, menu, orders, cart, checkout, reservations, tables, deliveries, shifts, users, notifications, feedback, announcements, budget, waste, loyalty, gift cards, and dashboard endpoints.
   - Background jobs run on server startup to handle reservation auto-reservation and catering reminders.

3. **Data Layer**
   - Prisma models define the PostgreSQL schema, including users, menu items, orders, order items, cart items, addresses, ingredients, recipes, deliveries, notifications, reviews, feedback, reservations, restaurant tables, catering orders, loyalty tiers, loyalty transactions, gift cards, gift card transactions, chef profiles, chef order assignments, chef shifts, shift logs, leaves, announcements, budget entries, and waste logs.

```mermaid
classDiagram
class User {
+string id
+string name
+string email
+string role
+boolean is_active
+boolean is_checked_in
+datetime last_checkin_at
+datetime last_checkout_at
}
class MenuItem {
+string id
+string name
+float price
+string category
+boolean is_available
+int stock
}
class Order {
+string id
+string order_number
+string status
+string order_type
+float total
+datetime created_at
}
class Delivery {
+string id
+string order_id
+string status
+float delivery_fee
+datetime created_at
}
class Reservation {
+string id
+string customer_name
+datetime date
+string time
+int guests
+string status
}
class CateringOrder {
+string id
+string customer_name
+datetime event_date
+int guest_count
+string status
}
User "1" --> "*" Order : "places"
MenuItem "1" --> "*" OrderItem : "belongs to"
Order "1" --> "0..1" Delivery : "has"
User "1" --> "*" Reservation : "makes"
User "1" --> "*" CateringOrder : "submits"
```

**Diagram sources**
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)
- [schema.prisma:140-169](file://biryanibox-backend/prisma/schema.prisma#L140-L169)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:385-442](file://biryanibox-backend/prisma/schema.prisma#L385-L442)
- [schema.prisma:571-598](file://biryanibox-backend/prisma/schema.prisma#L571-L598)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [schema.prisma:1-800](file://biryanibox-backend/prisma/schema.prisma#L1-L800)

## Architecture Overview

The system uses a clear separation between client applications and the backend API. The frontend communicates with the backend through a centralized API service layer. The backend manages authentication, authorization, data persistence, background scheduling, and cross-domain coordination.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant AOTMS as "AOTMS App"
participant Frontend as "Main Frontend App"
participant API as "Express API"
participant DB as "PostgreSQL"
Browser->>AOTMS : Open marketing site
AOTMS->>API : GET /api/menu
API->>DB : Query menu items
DB-->>API : Menu records
API-->>AOTMS : Menu JSON
Browser->>Frontend : Navigate to checkout
Frontend->>API : POST /api/checkout
API->>DB : Create order and related records
DB-->>API : Order confirmation
API-->>Frontend : Order number and loyalty points
```

**Diagram sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [server.js:47-87](file://biryanibox-backend/server.js#L47-L87)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)

### System Boundaries

- **AOTMS** is primarily a presentation layer with local cart state and optional integration with the backend menu and checkout flows.
- **Frontend** handles user sessions, route guards, cart context, order history, reservations, catering, gift cards, delivery dashboard, and staff dashboard.
- **Backend** owns business logic, database migrations, background jobs, CORS configuration, error handling, and API contracts.

**Section sources**
- [App.jsx (Frontend):1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [server.js:14-87](file://biryanibox-backend/server.js#L14-L87)

## Detailed Component Analysis

### AOTMS Marketing Site

AOTMS is a React application built with Vite. Its root component composes navigation, scrollytelling sections, ingredient storytelling, craft narrative, menu display, QR access, contact section, footer, and a checkout drawer. Cart state is stored locally and synchronized with the drawer UI.

Key responsibilities:
- Scroll-driven storytelling beats
- Static menu data export
- Local cart management
- Checkout drawer mode switching
- Navigation helpers for smooth scrolling

```mermaid
flowchart TD
Start(["AOTMS App Mount"]) --> LoadCart["Load Local Cart"]
LoadCart --> RenderSections["Render Storytelling Sections"]
RenderSections --> MenuDisplay["Render Menu Items"]
MenuDisplay --> AddToCart{"User Adds Item?"}
AddToCart --> |Yes| UpdateLocalCart["Update Local Cart State"]
UpdateLocalCart --> DrawerOpen["Open Checkout Drawer"]
AddToCart --> |No| ContinueScroll["Continue Scrolling"]
DrawerOpen --> CheckoutFlow["Proceed to Checkout or Bag View"]
```

**Diagram sources**
- [App.jsx (AOTMS):1-144](file://AOTMS/src/App.jsx#L1-L144)
- [biryaniData.js:150-546](file://AOTMS/src/data/biryaniData.js#L150-L546)

**Section sources**
- [App.jsx (AOTMS):1-144](file://AOTMS/src/App.jsx#L1-L144)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)

### Main Frontend Application

The main frontend app defines public routes for customers, protected routes for staff and riders, and a login guard that redirects authenticated users based on their role.

Key responsibilities:
- Route protection by role
- Login guard behavior
- Public customer pages
- Staff dashboard routes
- Rider portal routes

```mermaid
flowchart TD
AppStart(["App Mount"]) --> CheckAuth["Check Auth Token"]
CheckAuth --> HasToken{"Token Present?"}
HasToken --> |No| PublicRoutes["Public Routes"]
HasToken --> |Yes| RoleCheck["Determine User Role"]
RoleCheck --> IsStaff{"Owner, Manager, Waiter, Chef?"}
IsStaff --> |Yes| DashboardRoute["Navigate to Dashboard"]
IsStaff --> |No| IsRider{"Delivery or Rider?"}
IsRider --> |Yes| RiderRoute["Navigate to Rider Portal"]
IsRider --> |No| ProfileRoute["Navigate to Profile"]
PublicRoutes --> Home["Home Page"]
```

**Diagram sources**
- [App.jsx (Frontend):1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

**Section sources**
- [App.jsx (Frontend):1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Customer Ordering Workflow

The customer ordering workflow begins on the home page, where users can browse popular items and add them to the cart. The checkout page validates order type, calculates dynamic delivery pricing, applies reward coupons, and submits the order to the backend.

```mermaid
sequenceDiagram
participant Customer as "Customer"
participant Home as "Home Page"
participant Cart as "Cart Context"
participant Checkout as "Checkout Page"
participant API as "API Service"
participant Backend as "Express API"
Customer->>Home : Browse menu
Home->>Cart : Add item to cart
Customer->>Checkout : Proceed to checkout
Checkout->>API : Calculate delivery pricing
API->>Backend : POST delivery-pricing/calculate
Backend-->>API : Fee breakdown
Checkout->>API : POST checkout
API->>Backend : Process order
Backend-->>API : Order confirmation
API-->>Checkout : Order number and points
Checkout->>Customer : Show success screen
```

**Diagram sources**
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:161-166](file://biryanibox-frontend/src/services/api.js#L161-L166)
- [api.js:437-457](file://biryanibox-frontend/src/services/api.js#L437-L457)

**Section sources**
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### Staff Check-In Process

Staff check-in is handled through the shifts API. The frontend calls the check-in endpoint, which records the current timestamp and updates the user’s checked-in status. The backend maintains shift logs and supports active shift queries.

```mermaid
sequenceDiagram
participant Staff as "Staff Member"
participant Frontend as "Frontend App"
participant ShiftsAPI as "Shifts API"
participant Backend as "Express API"
participant DB as "PostgreSQL"
Staff->>Frontend : Click Check In
Frontend->>ShiftsAPI : POST /shifts/checkin
ShiftsAPI->>Backend : Create shift log
Backend->>DB : Insert shift record
DB-->>Backend : Success
Backend-->>ShiftsAPI : Updated user check-in status
ShiftsAPI-->>Frontend : Confirmation
Frontend->>Staff : Show active shift
```

**Diagram sources**
- [api.js:199-208](file://biryanibox-frontend/src/services/api.js#L199-L208)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

**Section sources**
- [api.js:199-208](file://biryanibox-frontend/src/services/api.js#L199-L208)
- [schema.prisma:31-138](file://biryanibox-backend/prisma/schema.prisma#L31-L138)

### Background Jobs

The backend starts two background jobs after the server listens:

- **Reservation Auto-Reserve Job**: Runs every five minutes, finds confirmed reservations within a thirty-minute window, marks associated tables as reserved, notifies waiters, and notifies owners or managers.
- **Catering Reminder Job**: Runs every hour, finds catering events scheduled for tomorrow, sends in-app notifications to staff, emails owners and managers, emails chefs, and marks the reminder as sent.

```mermaid
flowchart TD
ServerStart(["Server Listen"]) --> StartJobs["Start Background Jobs"]
StartJobs --> ReservationJob["Reservation Job Every 5 Minutes"]
StartJobs --> CateringJob["Catering Job Every Hour"]
ReservationJob --> FindUpcoming["Find Confirmed Reservations"]
FindUpcoming --> WithinWindow{"Within 30 Minutes?"}
WithinWindow --> |Yes| ReserveTable["Mark Table Reserved"]
ReserveTable --> NotifyWaiter["Notify Waiter"]
NotifyWaiter --> NotifyManagers["Notify Owners/Managers"]
NotifyManagers --> MarkProcessed["Mark Reservation Processed"]
WithinWindow --> |No| Skip["Skip"]
CateringJob --> FindTomorrow["Find Tomorrow's Events"]
FindTomorrow --> SendNotifications["Send In-App Notifications"]
SendNotifications --> SendEmails["Send Emails to Staff"]
SendEmails --> MarkReminderSent["Mark Reminder Sent"]
```

**Diagram sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Dependency Analysis

The frontend depends on the backend API for all persistent operations. The backend depends on Prisma and PostgreSQL for data persistence. AOTMS can operate with local cart state but integrates with the same backend for menu and checkout when needed.

```mermaid
graph LR
AOTMS["AOTMS"] --> API["Express API"]
Frontend["Frontend App"] --> API
API --> Prisma["Prisma Client"]
Prisma --> Postgres["PostgreSQL"]
```

**Diagram sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [server.js:1-12](file://biryanibox-backend/server.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

**Section sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [server.js:1-12](file://biryanibox-backend/server.js#L1-L12)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Performance Considerations

- Use environment variables for API base URLs to avoid hardcoding endpoints.
- Keep frontend requests minimal by leveraging normalized response helpers.
- Avoid unnecessary re-renders by keeping cart and auth state localized.
- Use Prisma indexes defined in the schema for frequent queries such as status, customer_id, and created_at.
- Background jobs should remain lightweight; avoid heavy email sending inside tight loops without rate limiting.
- CORS configuration should list only required origins to reduce overhead.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

Common issues and their likely causes:

- **CORS blocked origin**: Ensure the browser origin matches one of the allowed origins or the `CLIENT_URL` environment variable.
- **401 Unauthorized**: The API clears stale tokens and dispatches an unauthorized event. Verify token storage and session refresh.
- **Menu not loading**: Confirm the backend is running and the menu route is accessible.
- **Checkout fails**: Validate delivery address for delivery orders and ensure the backend pricing endpoint responds.
- **Background job errors**: Check database connectivity and environment variables for email providers.

**Section sources**
- [server.js:14-42](file://biryanibox-backend/server.js#L14-L42)
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Conclusion

Biryani Box is a complete restaurant management ecosystem built as a monorepo with three focused applications. The marketing site tells the brand story, the main frontend delivers customer and staff experiences, and the backend provides a robust API with background automation. Together, they support ordering, reservations, catering, delivery, staff operations, and analytics. The architecture is modular, the data model is explicit, and the workflows are designed for real-world restaurant operations.

[No sources needed since this section summarizes without analyzing specific files]