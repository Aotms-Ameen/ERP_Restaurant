# Catering Services

<cite>
**Referenced Files in This Document**
- [Catering.jsx](file://biryanibox-frontend/src/pages/Catering.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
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
This document explains the Catering Services page and its backend integration for event booking, quotation generation, scheduling, and follow-up communication. It covers:
- Event details form fields including guest count, menu selection, and special requirements
- Package tiers and custom menu builder
- Quotation calculation based on package or selected items
- Scheduling interface for event date and time
- Contact and follow-up workflow
- Backend API endpoints for booking management and quotation sending
- Validation rules, capacity constraints, and availability considerations
- Responsive design patterns used for mobile-friendly catering inquiries

## Project Structure
The catering feature spans a React frontend page, an API service layer, and a Node/Express backend route with Prisma data access.

```mermaid
graph TB
subgraph "Frontend"
CAT["Catering.jsx"]
API["services/api.js"]
DASH["Dashboard.jsx"]
end
subgraph "Backend"
ROUTE["routes/catering.js"]
PRISMA["Prisma Postgres"]
EMAIL["Resend Email"]
NOTIFY["In-app Notifications"]
end
CAT --> API
DASH --> API
API --> ROUTE
ROUTE --> PRISMA
ROUTE --> EMAIL
ROUTE --> NOTIFY
```

**Diagram sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

**Section sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

## Core Components
- Catering page UI: package selection, custom menu builder, quote summary, and request form
- Menu loading and filtering from the menu API
- Quote estimation logic based on package price-per-head or selected item servings
- Form validation for required fields and menu selection
- Submission to backend via the catering API
- Backend persistence, notifications, email acknowledgements, and quotation workflows

Key responsibilities:
- Frontend handles user interactions, local state, and client-side validation
- Backend validates input shape, persists orders, sends emails, and manages status transitions
- Dashboard provides admin operations for creating orders and sending quotations

**Section sources**
- [Catering.jsx:14-182](file://biryanibox-frontend/src/pages/Catering.jsx#L14-L182)
- [Catering.jsx:184-475](file://biryanibox-frontend/src/pages/Catering.jsx#L184-L475)
- [catering.js:19-115](file://biryanibox-backend/routes/catering.js#L19-L115)
- [Dashboard.jsx:4699-4727](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4699-L4727)

## Architecture Overview
The catering flow connects the customer-facing page to the backend through a typed API layer. The backend persists orders, triggers notifications, and sends confirmation emails. Admins can send quotations and update order status.

```mermaid
sequenceDiagram
participant User as "Customer"
participant Page as "Catering.jsx"
participant APILayer as "api.js"
participant Route as "catering.js"
participant DB as "Postgres (Prisma)"
participant Notify as "Notifications"
participant Mail as "Resend Email"
User->>Page : Select package or build custom menu
Page->>APILayer : GET /menu (load items)
APILayer-->>Page : Menu items
User->>Page : Fill event details and submit
Page->>APILayer : POST /catering {customer_name,email,phone,event_date,guest_count,menu_selection,package_id,quote_value}
APILayer->>Route : Create order
Route->>DB : Insert cateringOrder (status=pending)
Route->>Notify : Notify owners/managers
Route->>Mail : Send acknowledgement email
Route-->>APILayer : 201 Created + order
APILayer-->>Page : success + message
Page-->>User : Show success and estimated quote
```

**Diagram sources**
- [Catering.jsx:85-182](file://biryanibox-frontend/src/pages/Catering.jsx#L85-L182)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)

## Detailed Component Analysis

### Catering Event Booking Form
The form collects:
- Customer name, email, phone
- Event type
- Event date (minimum is today)
- Guest count (minimum enforced by HTML)
- Special requirements/notes

Validation:
- Required fields: name, email, phone
- Menu selection required: either a package or at least one custom item
- Guest count must be numeric and at least 10
- Event date cannot be in the past

Submission:
- Builds payload with normalized guest count, menu selection string, package id, and estimated quote value
- Calls addCateringOrder via demo context; backend creates order and returns success

```mermaid
flowchart TD
Start(["Submit Request"]) --> ValidateName["Validate Name"]
ValidateName --> ValidName{"Valid?"}
ValidName --> |No| ErrName["Show error: Name required"]
ValidName --> |Yes| ValidateEmail["Validate Email"]
ValidateEmail --> ValidEmail{"Valid?"}
ValidEmail --> |No| ErrEmail["Show error: Email required"]
ValidEmail --> |Yes| ValidatePhone["Validate Phone"]
ValidatePhone --> ValidPhone{"Valid?"}
ValidPhone --> |No| ErrPhone["Show error: Phone required"]
ValidPhone --> |Yes| ValidateMenu["Validate Menu Selection"]
ValidateMenu --> ValidMenuSel{"Package or Items?"}
ValidMenuSel --> |No| ErrMenu["Show error: Select package or items"]
ValidMenuSel --> |Yes| BuildPayload["Build Payload"]
BuildPayload --> Submit["POST /catering"]
Submit --> Success["Show success and reset form"]
Submit --> Fail["Show server error"]
```

**Diagram sources**
- [Catering.jsx:145-182](file://biryanibox-frontend/src/pages/Catering.jsx#L145-L182)
- [Catering.jsx:369-412](file://biryanibox-frontend/src/pages/Catering.jsx#L369-L412)

**Section sources**
- [Catering.jsx:76-84](file://biryanibox-frontend/src/pages/Catering.jsx#L76-L84)
- [Catering.jsx:145-182](file://biryanibox-frontend/src/pages/Catering.jsx#L145-L182)
- [Catering.jsx:369-412](file://biryanibox-frontend/src/pages/Catering.jsx#L369-L412)

### Catering Package Selection and Customization
Packages:
- Basic Spread: small gatherings, per-head pricing
- Premium Feast: full service for weddings/events
- Royal Banquet: luxury experience with live counter

Custom menu builder:
- Search and category filter
- Add/remove servings per item
- Live summary of selected items
- Estimated quote computed from selected items and guest count

```mermaid
classDiagram
class Packages {
+id
+name
+desc
+guests
+price_per_head
+items[]
+badge
+color
+badgeColor
}
class CustomMenu {
+search
+categoryFilter
+selectedItems{itemId : qty}
+adjustQty(id, delta)
+totalCustomItems()
}
class CateringForm {
+formData
+handleSubmit()
+quoteValue
}
CateringForm --> Packages : "selects"
CateringForm --> CustomMenu : "builds"
```

**Diagram sources**
- [Catering.jsx:14-49](file://biryanibox-frontend/src/pages/Catering.jsx#L14-L49)
- [Catering.jsx:259-333](file://biryanibox-frontend/src/pages/Catering.jsx#L259-L333)
- [Catering.jsx:118-136](file://biryanibox-frontend/src/pages/Catering.jsx#L118-L136)

**Section sources**
- [Catering.jsx:14-49](file://biryanibox-frontend/src/pages/Catering.jsx#L14-L49)
- [Catering.jsx:259-333](file://biryanibox-frontend/src/pages/Catering.jsx#L259-L333)

### Quotation Generation System
Quotation logic:
- Package mode: price_per_head × guest_count
- Custom mode: sum(item.price × qty) ÷ totalServings × guest_count
- Displayed as estimated quote before submission
- Sent to backend as quote_value alongside other fields

```mermaid
flowchart TD
ModeSelect["Mode: Package vs Custom"] --> PackageMode{"Package Selected?"}
PackageMode --> |Yes| CalcPkg["Quote = price_per_head × guests"]
PackageMode --> |No| CustomMode["Compute costPerServing from selected items"]
CustomMode --> CalcCustom["Quote = costPerServing × guests"]
CalcPkg --> Display["Display Estimated Quote"]
CalcCustom --> Display
Display --> Submit["Include quote_value in payload"]
```

**Diagram sources**
- [Catering.jsx:118-136](file://biryanibox-frontend/src/pages/Catering.jsx#L118-L136)
- [Catering.jsx:164-170](file://biryanibox-frontend/src/pages/Catering.jsx#L164-L170)

**Section sources**
- [Catering.jsx:118-136](file://biryanibox-frontend/src/pages/Catering.jsx#L118-L136)
- [Catering.jsx:164-170](file://biryanibox-frontend/src/pages/Catering.jsx#L164-L170)

### Scheduling Interface
Event date:
- Date picker with minimum set to today
- Stored as ISO date string and converted to Date on backend

Time slots:
- No dedicated time slot selector in the public form
- Backend supports delivery_time field for internal use
- Admin dashboard allows creation with delivery_time

Availability checking:
- Public page does not implement real-time availability checks
- Backend reminder system ensures events scheduled for tomorrow are flagged and staff notified

```mermaid
flowchart TD
PickDate["Pick Event Date >= Today"] --> StoreDate["Store ISO Date String"]
StoreDate --> BackendConvert["Backend converts to Date"]
BackendConvert --> Schedule["Schedule Order"]
Schedule --> Reminders["Reminders for Tomorrow"]
```

**Diagram sources**
- [Catering.jsx:389-391](file://biryanibox-frontend/src/pages/Catering.jsx#L389-L391)
- [catering.js:28-42](file://biryanibox-backend/routes/catering.js#L28-L42)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

**Section sources**
- [Catering.jsx:389-391](file://biryanibox-frontend/src/pages/Catering.jsx#L389-L391)
- [catering.js:28-42](file://biryanibox-backend/routes/catering.js#L28-L42)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### Contact Form and Follow-Up Communication
Contact fields:
- Name, email, phone, event type, notes

Follow-up:
- Backend sends acknowledgement email to customer
- Owners/managers receive in-app notifications
- Admin can send quotation via PATCH endpoint, which also emails the customer
- Status updates trigger cancellation or completion emails

```mermaid
sequenceDiagram
participant Admin as "Admin"
participant Route as "catering.js"
participant Mail as "Resend Email"
participant Notify as "Notifications"
Admin->>Route : PATCH /catering/ : id/send-quotation {total_price,quotation_message,status}
Route->>Mail : Send quotation email to customer
Route->>Notify : Update order status
Route-->>Admin : Success response
```

**Diagram sources**
- [catering.js:231-282](file://biryanibox-backend/routes/catering.js#L231-L282)

**Section sources**
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [catering.js:231-282](file://biryanibox-backend/routes/catering.js#L231-L282)

### Integration with Catering Backend API
API methods exposed:
- GET /catering (list orders)
- GET /catering/:id (single order)
- POST /catering (create order)
- PUT /catering/:id (update order)
- PATCH /catering/:id/status (update status)
- PATCH /catering/:id/send-quotation (send quotation and optional status change)
- PATCH /catering/:id/price (update price)
- DELETE /catering/:id (delete order)
- GET /catering/send-reminders (trigger reminders)

Frontend usage:
- Menu loading via menuAPI.getAll
- Catering submission via addCateringOrder in demo context calling cateringAPI.create
- Admin operations via Dashboard.jsx using cateringAPI.sendQuotation

```mermaid
graph LR
CAT["Catering.jsx"] --> API["api.js cateringAPI"]
API --> R["routes/catering.js"]
R --> DB["Postgres"]
R --> MAIL["Resend"]
R --> NOTI["Notifications"]
DASH["Dashboard.jsx"] --> API
```

**Diagram sources**
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:47-115](file://biryanibox-backend/routes/catering.js#L47-L115)
- [Dashboard.jsx:4699-4727](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4699-L4727)

**Section sources**
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:47-115](file://biryanibox-backend/routes/catering.js#L47-L115)
- [Dashboard.jsx:4699-4727](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4699-L4727)

### Validation, Capacity Constraints, and Availability Checking
Validation:
- Client-side required fields: name, email, phone
- Menu selection required: package or items
- Guest count minimum enforced by HTML min attribute
- Event date minimum enforced by HTML min attribute

Capacity constraints:
- Packages indicate guest ranges but do not enforce hard limits on the frontend
- Backend does not validate guest_count against package ranges
- No explicit capacity check in backend routes

Availability checking:
- No real-time availability check on the frontend
- Backend reminder system flags events scheduled for tomorrow and notifies staff and customers

```mermaid
flowchart TD
Input["Form Inputs"] --> ClientVal["Client Validation"]
ClientVal --> Pass{"All Required Fields?"}
Pass --> |No| ErrorUI["Show Field Errors"]
Pass --> |Yes| Submit["Submit to Backend"]
Submit --> Persist["Persist Order"]
Persist --> Reminder["Reminder Job for Tomorrow"]
```

**Diagram sources**
- [Catering.jsx:145-182](file://biryanibox-frontend/src/pages/Catering.jsx#L145-L182)
- [Catering.jsx:389-394](file://biryanibox-frontend/src/pages/Catering.jsx#L389-L394)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

**Section sources**
- [Catering.jsx:145-182](file://biryanibox-frontend/src/pages/Catering.jsx#L145-L182)
- [Catering.jsx:389-394](file://biryanibox-frontend/src/pages/Catering.jsx#L389-L394)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### Responsive Design for Mobile Catering Inquiry
Responsive patterns:
- Grid layouts adapt from single column on mobile to multi-column on larger screens
- Buttons and inputs scale appropriately for touch targets
- Summary cards and feature blocks stack vertically on small devices
- Animations and transitions enhance UX without impacting performance

Examples:
- Step sections use responsive grids and flexbox
- Search and filter controls wrap gracefully
- Feature cards display icons and text clearly on all screen sizes

**Section sources**
- [Catering.jsx:184-475](file://biryanibox-frontend/src/pages/Catering.jsx#L184-L475)

## Dependency Analysis
Component relationships:
- Catering.jsx depends on menuAPI for menu data and uses demo context for adding orders
- api.js centralizes HTTP requests and normalizes responses
- catering.js handles CRUD, notifications, and email workflows
- Dashboard.jsx performs admin actions like creating orders and sending quotations

```mermaid
graph TB
CAT["Catering.jsx"] --> MENU["menuAPI.getAll"]
CAT --> DEMO["useDemoData.addCateringOrder"]
DEMO --> API["api.cateringAPI.create"]
API --> ROUTE["routes/catering.js POST"]
ROUTE --> DB["Postgres"]
ROUTE --> MAIL["Resend"]
ROUTE --> NOTI["Notifications"]
DASH["Dashboard.jsx"] --> API
```

**Diagram sources**
- [Catering.jsx:85-95](file://biryanibox-frontend/src/pages/Catering.jsx#L85-L95)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [Dashboard.jsx:4699-4727](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4699-L4727)

**Section sources**
- [Catering.jsx:85-95](file://biryanibox-frontend/src/pages/Catering.jsx#L85-L95)
- [api.js:246-258](file://biryanibox-frontend/src/services/api.js#L246-L258)
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [Dashboard.jsx:4699-4727](file://biryanibox-frontend/src/pages/Dashboard.jsx#L4699-L4727)

## Performance Considerations
- Menu auto-refresh runs every minute silently to keep items current without blocking UI
- Memoized computations prevent unnecessary recalculations of filtered menus and quote values
- Client-side validation reduces network calls by catching errors early
- Backend uses efficient queries and guards to avoid duplicate reminders

Recommendations:
- Debounce search input if menu grows large
- Cache menu results locally when appropriate
- Add server-side guest count validation aligned with package ranges
- Implement real-time availability checks if needed

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues:
- Missing required fields: ensure name, email, and phone are filled
- No menu selection: select a package or add at least one item
- Invalid date: pick a future date
- Network errors: verify server is running and API URL is correct
- Quotation not sent: admin must send quotation via PATCH endpoint

Backend behaviors:
- Orders created with status pending
- Acknowledgement email sent to customer
- Managers and owners notified via in-app notifications
- Reminders triggered for events scheduled for tomorrow

**Section sources**
- [Catering.jsx:145-182](file://biryanibox-frontend/src/pages/Catering.jsx#L145-L182)
- [catering.js:69-115](file://biryanibox-backend/routes/catering.js#L69-L115)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

## Conclusion
The Catering Services page provides a streamlined booking experience with clear package options, a flexible custom menu builder, and instant quote estimates. The backend ensures robust order management, automated notifications, and professional follow-up communications. While client-side validation and responsive design improve usability, additional server-side validations and availability checks can further strengthen reliability and operational clarity.

[No sources needed since this section summarizes without analyzing specific files]