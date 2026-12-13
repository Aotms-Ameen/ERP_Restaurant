# Pages and Views

<cite>
**Referenced Files in This Document**
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
- [Checkout.jsx](file://biryanibox-frontend/src/pages/Checkout.jsx)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [ProfileHub.jsx](file://biryanibox-frontend/src/pages/ProfileHub.jsx)
- [OrderHistory.jsx](file://biryanibox-frontend/src/pages/OrderHistory.jsx)
- [GiftCards.jsx](file://biryanibox-frontend/src/pages/GiftCards.jsx)
- [Catering.jsx](file://biryanibox-frontend/src/pages/Catering.jsx)
- [Reservations.jsx](file://biryanibox-frontend/src/pages/Reservations.jsx)
- [Contact.jsx](file://biryanibox-frontend/src/pages/Contact.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [DeliveryDashboard.jsx](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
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
This document provides comprehensive documentation for all page components in the Biryani Box frontend application. It covers customer-facing pages, staff dashboards, delivery portals, routing configuration, state management patterns, data fetching strategies, user interaction flows, error handling, loading states, responsive design considerations, and guidelines for creating new pages following established patterns.

## Project Structure
The frontend is a React application using React Router for navigation, Context API for shared state (authentication, cart, orders, demo data), and Tailwind CSS for styling. The root component wraps the app with providers and defines routes for public, authenticated, and staff-only areas.

```mermaid
graph TB
A["main.jsx<br/>Providers"] --> B["App.jsx<br/>Router + Routes"]
B --> C["Home.jsx"]
B --> D["Cart.jsx"]
B --> E["Checkout.jsx"]
B --> F["CustomerAuth.jsx"]
B --> G["ProfileHub.jsx"]
B --> H["OrderHistory.jsx"]
B --> I["GiftCards.jsx"]
B --> J["Catering.jsx"]
B --> K["Reservations.jsx"]
B --> L["Contact.jsx"]
B --> M["Dashboard.jsx"]
B --> N["DeliveryDashboard.jsx"]
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Core Components
- Routing and guards: App.jsx defines public routes, protected staff routes, rider portal, and login guard logic.
- Shared contexts: Auth, Order, Cart, and Demo Data are provided at the root level and consumed via hooks.
- Common UI patterns: Loading spinners, flash messages, step-based flows, and responsive layouts are consistently used across pages.

Key responsibilities:
- App.jsx: Route definitions, role-based redirects, and protected route wrappers.
- main.jsx: Provider composition and app bootstrap.
- useContextHooks.js: Unified access to contexts.
- CartContext.jsx: Local storage-safe cart helpers and table-scoped carts.

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)
- [CartContext.jsx:1-35](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L35)

## Architecture Overview
The application follows a layered architecture:
- Presentation layer: Page components render UI and handle user interactions.
- State layer: Contexts provide global state (auth, cart, orders).
- Service layer: API clients call backend endpoints for data operations.
- Routing layer: React Router manages navigation and guards.

```mermaid
graph TB
subgraph "Presentation"
P1["Home.jsx"]
P2["Cart.jsx"]
P3["Checkout.jsx"]
P4["CustomerAuth.jsx"]
P5["ProfileHub.jsx"]
P6["OrderHistory.jsx"]
P7["GiftCards.jsx"]
P8["Catering.jsx"]
P9["Reservations.jsx"]
P10["Contact.jsx"]
P11["Dashboard.jsx"]
P12["DeliveryDashboard.jsx"]
end
subgraph "State"
S1["AuthContext"]
S2["CartContext"]
S3["OrderContext"]
S4["DemoDataContext"]
end
subgraph "Services"
SVC["api.js<br/>ordersAPI, usersAPI, giftCardsAPI,<br/>reservationsAPI, contactAPI, menuAPI"]
end
P1 --> S1
P2 --> S2
P3 --> S2
P4 --> S1
P5 --> S1
P6 --> S3
P7 --> S1
P8 --> S4
P9 --> S1
P10 --> S1
P11 --> S1
P12 --> S1
P1 --> SVC
P2 --> SVC
P3 --> SVC
P4 --> SVC
P5 --> SVC
P6 --> SVC
P7 --> SVC
P8 --> SVC
P9 --> SVC
P10 --> SVC
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)

## Detailed Component Analysis

### Home
Purpose:
- Landing page with sections for story, ingredients, craft, menu, QR access, and contact.
- Supports table-scanned mode via query string `?table=<number>` to show a focused menu view.
- Displays a previous-order popup for returning customers and quick-add behavior.

Routing parameters:
- Query string: `table` — sets table session and navigates to table menu view.

Data fetching:
- Uses order context to read recent paid/served/completed orders for the reorder popup.

User interactions:
- Add-to-cart from hero or menu section.
- Navigate to cart or full landing page.
- Smooth scroll to sections.

Error handling and loading:
- Graceful fallback when order data shape is unexpected.
- No explicit loading spinner; relies on context data availability.

Responsive design:
- Uses responsive classes and mobile-first layout patterns.

Guidelines:
- Keep table-scanned flow isolated from marketing content.
- Preserve table session across navigation back to menu.

**Section sources**
- [Home.jsx:1-296](file://biryanibox-frontend/src/pages/Home.jsx#L1-L296)

### Cart
Purpose:
- Full cart management, order placement, live order tracking, rewards, gift cards, coupons, loyalty tiers, and delivery pricing.

State management:
- Local history for rewards and active order persistence.
- Delivery pricing calculation debounced by address changes.
- Gift card validation and partial redemption.
- Loyalty tier discount computation.

Data fetching:
- Tables availability, delivery pricing, gift card validation, loyalty info.

User interactions:
- Apply coupon, apply gift card, select payment method, choose dine-in/pickup/delivery modes.
- Contact form prefill for guests and members.
- Place order with guest or member flows.

Error handling:
- Menu item staleness handling with stale IDs.
- Validation errors for table, address, payment method, and contact details.

Loading states:
- Pricing loading indicator, tables loading, placing order spinner.

Responsive design:
- Mobile-friendly forms and summary sidebar.

Navigation:
- Back to menu preserves table session.
- Track order opens tracker inline or full-page.

**Section sources**
- [Cart.jsx:1-800](file://biryanibox-frontend/src/pages/Cart.jsx#L1-L800)

### Checkout
Purpose:
- Secure checkout with delivery address, notes, knock bell preference, dynamic delivery fee, reward coupons, and payment selection.

State management:
- Step-based flow (details vs success).
- Dynamic delivery fee calculation with debounce.
- Coupon application and removal.

Data fetching:
- User reward coupons, delivery pricing.

User interactions:
- Toggle order type, enter address, apply coupon, select payment method, submit checkout.

Error handling:
- Address required for delivery, generic error display.

Loading states:
- Processing button disabled during submission.

Responsive design:
- Two-column layout on desktop, stacked on mobile.

Navigation:
- Back to cart, auto-redirect to home after success.

**Section sources**
- [Checkout.jsx:1-405](file://biryanibox-frontend/src/pages/Checkout.jsx#L1-L405)

### CustomerAuth
Purpose:
- Sign-in, registration with OTP, forgot password reset flow.

State management:
- Mode switching between sign-in and register.
- OTP sending and verification.
- Forgot password steps.

Data fetching:
- Authentication APIs for login, register OTP, verify OTP, forgot password OTP, reset password.

User interactions:
- Submit credentials, send OTP, verify OTP, reset password.

Error handling:
- Field validation, credential errors, OTP errors.

Loading states:
- Busy indicators for network calls.

Responsive design:
- Centered card layout suitable for mobile and desktop.

Navigation:
- Role-based redirect after successful authentication.

**Section sources**
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)

### ProfileHub
Purpose:
- Central hub for live order tracking, order history, rewards, feedback, announcements, addresses, and profile editing.

State management:
- Tabbed interface with URL sync (`?tab=`).
- Auto-refresh for live orders and tab data.
- Points and tier calculations.

Data fetching:
- Live orders, order history, loyalty info, transactions, tiers, addresses, announcements.

User interactions:
- Switch tabs, refresh data, add/edit/delete addresses, submit feedback, update profile, change password, forgot password OTP.

Error handling:
- Network failures handled gracefully per tab.
- Validation for feedback and profile updates.

Loading states:
- Spinner for initial loads; silent background refresh avoids flicker.

Responsive design:
- Responsive grid and collapsible sections.

Navigation:
- Deep-link into specific tabs via query string.

**Section sources**
- [ProfileHub.jsx:1-800](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L1-L800)

### OrderHistory
Purpose:
- Dedicated order history view with live tracking cards, announcements, feedback form, addresses, and rewards.

State management:
- Live order card with delivery-aware step mapping.
- Announcements expand/collapse.
- Addresses CRUD and default setting.
- Rewards points and milestone tracking.

Data fetching:
- Orders, announcements, feedback, addresses, loyalty transactions.

User interactions:
- Refresh live card, submit feedback, manage addresses, view rewards.

Error handling:
- Error messages for feedback submission and address operations.

Loading states:
- Spinners for list loads and form submissions.

Responsive design:
- Card-based layout adapts to screen sizes.

Navigation:
- Links to other sections within the same page.

**Section sources**
- [OrderHistory.jsx:1-800](file://biryanibox-frontend/src/pages/OrderHistory.jsx#L1-L800)

### GiftCards
Purpose:
- Purchase, receive, and redeem gift cards with partial use support.

State management:
- Multi-step purchase flow (amount, sender/recipient, review, success).
- Tabs for received and sent cards.
- Partial redemption amount input.

Data fetching:
- My cards, sent cards, purchase, redeem.

User interactions:
- Select amount, fill sender/recipient, review, send, copy code, redeem partial amount.

Error handling:
- Validation for required fields and redeem amounts.

Loading states:
- Loading indicators during purchase and redeem.

Responsive design:
- Grid layout for cards and steps.

Navigation:
- Internal tabs and success actions.

**Section sources**
- [GiftCards.jsx:1-546](file://biryanibox-frontend/src/pages/GiftCards.jsx#L1-L546)

### Catering
Purpose:
- Corporate catering quote request with package selection or custom menu builder.

State management:
- Builder mode toggle (packages vs custom).
- Selected items quantity and quote value calculation.
- Form state for quote request.

Data fetching:
- Menu items with search and category filter.

User interactions:
- Choose package or build custom menu, adjust quantities, submit quote request.

Error handling:
- Validation for name, email, phone, and menu selection.

Loading states:
- Menu loading indicator.

Responsive design:
- Grid for packages and menu items.

Navigation:
- Internal steps and success feedback.

**Section sources**
- [Catering.jsx:1-475](file://biryanibox-frontend/src/pages/Catering.jsx#L1-L475)

### Reservations
Purpose:
- Reserve a table and view personal reservations.

State management:
- New reservation form and my reservations list.
- Time slot picker with search.
- Auto-refresh for reservations.

Data fetching:
- Create reservation, get reservations filtered by email.

User interactions:
- Fill form, submit reservation, cancel pending reservation, refresh list.

Error handling:
- Validation for required fields and cancellation confirmation.

Loading states:
- Spinner for list load and submission.

Responsive design:
- Form and list adapt to screen sizes.

Navigation:
- Tabs between new reservation and my reservations.

**Section sources**
- [Reservations.jsx:1-451](file://biryanibox-frontend/src/pages/Reservations.jsx#L1-L451)

### Contact
Purpose:
- Contact form and business information display.

State management:
- Form state and submission status.

Data fetching:
- Send message via contact API.

User interactions:
- Fill form, submit message, view success state.

Error handling:
- Validation and error display.

Loading states:
- Spinner during submission.

Responsive design:
- Two-column layout on desktop, stacked on mobile.

Navigation:
- External links for phone/email and website.

**Section sources**
- [Contact.jsx:1-204](file://biryanibox-frontend/src/pages/Contact.jsx#L1-L204)

### Dashboard
Purpose:
- Staff dashboard for managing orders, customers, and operational tasks.

State management:
- Local state for dashboard panels and filters.

Data fetching:
- Backend integration for staff-specific data.

User interactions:
- View and manage orders, switch panels.

Error handling:
- Error boundaries and fallback UI.

Loading states:
- Spinners for data loads.

Responsive design:
- Dashboard layout adapts to different screens.

Navigation:
- Protected route for staff roles.

**Section sources**
- [Dashboard.jsx:8448-8473](file://biryanibox-frontend/src/pages/Dashboard.jsx#L8448-L8473)

### DeliveryDashboard
Purpose:
- Rider portal for available orders, active deliveries, completed, skipped, and stats.

State management:
- Tab state synced with URL query string `?tab=`.
- Multiple lists for available, active, completed, skipped orders.
- Stats and refresh controls.

Data fetching:
- Available orders, my active, completed, stats, skipped.

User interactions:
- Switch tabs, refresh data, view order details.

Error handling:
- Promise.allSettled handles partial failures.

Loading states:
- Refreshing indicator and individual list loaders.

Responsive design:
- List and card layouts for mobile and desktop.

Navigation:
- URL-synced tabs and protected route for riders.

**Section sources**
- [DeliveryDashboard.jsx:550-608](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L550-L608)

## Dependency Analysis
Component dependencies:
- Pages consume contexts via hooks for auth, cart, orders, and demo data.
- Services module provides API clients used across pages.
- App.jsx wires routes and guards around pages.

```mermaid
graph LR
App["App.jsx"] --> Home["Home.jsx"]
App --> Cart["Cart.jsx"]
App --> Checkout["Checkout.jsx"]
App --> CustomerAuth["CustomerAuth.jsx"]
App --> ProfileHub["ProfileHub.jsx"]
App --> OrderHistory["OrderHistory.jsx"]
App --> GiftCards["GiftCards.jsx"]
App --> Catering["Catering.jsx"]
App --> Reservations["Reservations.jsx"]
App --> Contact["Contact.jsx"]
App --> Dashboard["Dashboard.jsx"]
App --> DeliveryDashboard["DeliveryDashboard.jsx"]
Home --> Hooks["useContextHooks.js"]
Cart --> Hooks
Checkout --> Hooks
CustomerAuth --> Hooks
ProfileHub --> Hooks
OrderHistory --> Hooks
GiftCards --> Hooks
Catering --> Hooks
Reservations --> Hooks
Contact --> Hooks
Dashboard --> Hooks
DeliveryDashboard --> Hooks
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)

## Performance Considerations
- Debounced delivery fee calculation prevents excessive API calls.
- Silent auto-refresh intervals avoid blocking UI while keeping data fresh.
- Local storage usage for cart and rewards reduces server load.
- Use of AnimatePresence and motion components enhances perceived performance without heavy reflows.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues:
- Stale menu items in cart: Handle stale item IDs and prompt user to confirm.
- Delivery pricing errors: Show error banner and allow retry.
- Gift card validation failures: Display clear error messages and prevent invalid redemptions.
- Reservation conflicts: Validate required fields and show confirmation before cancellation.

Mitigations:
- Consistent error states and user feedback.
- Loading indicators during network requests.
- Graceful fallbacks for missing data.

**Section sources**
- [Cart.jsx:796-800](file://biryanibox-frontend/src/pages/Cart.jsx#L796-L800)
- [Checkout.jsx:92-122](file://biryanibox-frontend/src/pages/Checkout.jsx#L92-L122)
- [GiftCards.jsx:31-48](file://biryanibox-frontend/src/pages/GiftCards.jsx#L31-L48)
- [Reservations.jsx:189-208](file://biryanibox-frontend/src/pages/Reservations.jsx#L189-L208)

## Conclusion
The Biryani Box frontend organizes customer-facing and staff pages with clear separation of concerns, robust state management through contexts, and consistent patterns for data fetching, error handling, and responsive design. Routing and guards ensure appropriate access control, while reusable utilities simplify common workflows like delivery pricing, gift card redemption, and loyalty rewards. Following the established patterns will streamline adding new pages and maintaining consistency across the application.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Routing Parameters and Navigation
- Public routes: `/`, `/cart`, `/checkout`, `/auth`, `/history`, `/gift-cards`, `/catering`, `/reservations`, `/contact`, `/profile`.
- Staff routes: `/dashboard`, `/dashboard/*` (protected).
- Rider routes: `/rider`, `/delivery/hub` (redirects to `/rider`).
- Query strings:
  - `?table=<number>` in Home for table-scanned menu.
  - `?tab=<value>` in DeliveryDashboard and ProfileHub for tab synchronization.

**Section sources**
- [App.jsx:42-86](file://biryanibox-frontend/src/App.jsx#L42-L86)
- [Home.jsx:148-150](file://biryanibox-frontend/src/pages/Home.jsx#L148-L150)
- [DeliveryDashboard.jsx:570-579](file://biryanibox-frontend/src/pages/DeliveryDashboard.jsx#L570-L579)
- [ProfileHub.jsx:354-364](file://biryanibox-frontend/src/pages/ProfileHub.jsx#L354-L364)

### Guidelines for Creating New Pages
- Add route in App.jsx under appropriate section (public, staff, rider).
- Wrap staff/rider routes with ProtectedRoute as needed.
- Consume contexts via useContextHooks for auth, cart, orders, and demo data.
- Implement loading states, error handling, and responsive layouts.
- Use consistent patterns for forms, lists, and feedback messages.
- Persist relevant state in local storage only when necessary and safe.

**Section sources**
- [App.jsx:54-86](file://biryanibox-frontend/src/App.jsx#L54-L86)
- [useContextHooks.js:1-7](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L7)