# Component Library

<cite>
**Referenced Files in This Document**
- [Navbar.jsx](file://biryanibox-frontend/src/components/Navbar.jsx)
- [Footer.jsx](file://biryanibox-frontend/src/components/Footer.jsx)
- [POS.jsx](file://biryanibox-frontend/src/components/POS.jsx)
- [SpiceMeter.jsx](file://biryanibox-frontend/src/components/SpiceMeter.jsx)
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [glass-system.css](file://biryanibox-frontend/src/styles/glass-system.css)
- [tailwind.config.js](file://biryanibox-frontend/tailwind.config.js)
</cite>

## Update Summary
**Changes Made**
- Updated POS component documentation to reflect SpiceMeter integration for spice level selection
- Added comprehensive documentation for the new SpiceMeter component with spice level picker functionality
- Enhanced kitchen preferences capture documentation including spice levels and special instructions
- Updated glassmorphism styling system documentation with new design tokens and components
- Added detailed examples of spice level integration throughout the POS workflow
- Updated architecture diagrams to include SpiceMeter component relationships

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
This document explains the reusable UI components that power the Biryani Box frontend. It focuses on how to use each component, what props and events it supports, how state flows through the global context system, and how styling and responsive behavior are implemented with Tailwind CSS and the glassmorphism design system. The documented components are:

- Navbar: navigation bar with authentication-aware actions, mobile menu, and table-session awareness.
- Footer: site information block with contact details, hours, and branding.
- POS: point-of-sale interface for dine-in, pickup, and delivery orders with cart management, payment selection, order confirmation, and integrated spice level selection via SpiceMeter.
- SpiceMeter: reusable spice level indicator and picker component for consistent heat level selection across the application.
- TableQR: QR code generator and preview for table ordering, including download, print, and copy link.
- ProtectedRoute: route guard that enforces authentication and role-based access.

The goal is to help developers integrate these components consistently while respecting shared state, event handling, and design tokens from the glassmorphism design system.

## Project Structure
The components live under `biryanibox-frontend/src/components`. Global state is provided by React contexts under `src/context`, and styling uses both Tailwind CSS configured in `tailwind.config.js` and the glassmorphism design system defined in `glass-system.css`.

```mermaid
graph TB
subgraph "Components"
NAV["Navbar.jsx"]
FTR["Footer.jsx"]
POS["POS.jsx"]
SPICE["SpiceMeter.jsx"]
TQR["TableQR.jsx"]
PR["ProtectedRoute.jsx"]
end
subgraph "Contexts"
AUTH["AuthContext.jsx"]
ORD["OrderContext.jsx"]
CART["CartContext.jsx"]
HOOKS["useContextHooks.js"]
end
subgraph "Styling"
TW["tailwind.config.js"]
GLASS["glass-system.css"]
end
NAV --> HOOKS
POS --> HOOKS
POS --> SPICE
PR --> HOOKS
SPICE -.-> GLASS
POS -.-> GLASS
TQR -.-> GLASS
FTR -.-> TW
NAV -.-> TW
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)
- [TableQR.jsx:1-241](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L241)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)
- [TableQR.jsx:1-241](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L241)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

## Core Components
This section summarizes each component's purpose, props, events, and integration points.

- Navbar
  - Purpose: Top navigation with logo, links, cart badge, profile dropdown, sign-in/sign-out, and mobile menu.
  - Props: None required; reads auth and cart from context.
  - Events: Internal navigation via React Router; dispatches custom window events for order mode changes.
  - Integration: Uses `useAuth` and `useCart`; navigates to `/cart`, `/auth`, `/profile`, `/dashboard`.

- Footer
  - Purpose: Static footer with brand, location, phone, website, hours, and security note.
  - Props: None.
  - Events: None.
  - Styling: Fully Tailwind-based layout and typography.

- POS
  - Purpose: Point-of-sale screen for adding items to a local cart, selecting order type (dine-in, pickup, delivery), choosing payment method, validating inputs, and placing orders with integrated spice level selection.
  - Props: `user`, `onBack`.
  - Events: Triggers order creation via `createOrder` from `useOrders`; shows success and customer notification toast.
  - Integration: Reads menu from `useOrders`; uses `tablesAPI` and `deliveryPricingAPI`; updates local cart and order state with kitchen preferences including spice levels.

- SpiceMeter
  - Purpose: Reusable spice level indicator and picker component providing consistent heat level selection across the application.
  - Props: `level`, `size`, `showLabel`, `className`, `muted`, `emptyColor` for meter; `value`, `onChange`, `name`, `disabled`, `compact` for picker.
  - Events: `onChange` callback for picker component when spice level is selected.
  - Integration: Used throughout POS for spice level selection and displays spice indicators on menu items.

- TableQR
  - Purpose: Generate, preview, download, print, and copy QR codes for table menus.
  - Props: `table` object; exposes `TableQRThumb` and `TableQRModal`.
  - Events: Open/close modal; copy link; download PNG; print.
  - Output: URL built from `VITE_PUBLIC_URL` or current origin with `?table=` query.

- ProtectedRoute
  - Purpose: Guard routes based on authentication and roles.
  - Props: `children`, `allowedRoles`.
  - Behavior: Waits for `authReady`, redirects unauthenticated users to `/auth`, handles rider/delivery routing, and enforces allowed roles.

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Footer.jsx:1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)
- [TableQR.jsx:1-241](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L241)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

## Architecture Overview
The components rely on three primary contexts and now include the SpiceMeter component for consistent spice level handling:

- AuthContext: Manages user session, login/logout, and `authReady` flag.
- OrderContext: Provides menu, orders, coupons, and order lifecycle methods like `createOrder` with kitchen preferences support.
- CartContext: Manages per-table carts, syncs with backend when logged in as customer, and exposes total and table number.
- SpiceMeter: Centralized spice level management with normalization utilities and consistent visual representation.

```mermaid
classDiagram
class Navbar {
+state isScrolled
+state isMobileMenuOpen
+state isProfileOpen
+state orderMode
+handleNavClick(href)
+handleLogout()
}
class POS {
+props user
+props onBack
+state cart
+state orderMode
+state selectedTable
+state paymentMethod
+state spiceLevel
+state orderInstructions
+handlePlaceOrder()
+confirmPlaceOrder()
}
class SpiceMeter {
+props level
+props size
+props showLabel
+normalizeSpice(input)
+spiceMeta(input)
}
class SpicePicker {
+props value
+props onChange
+props name
+props disabled
+props compact
}
class TableQR {
+props table
+export TableQRThumb(table, onOpen)
+export TableQRModal(table, onClose)
+tableMenuUrl(table)
+tableDisplayName(table)
}
class ProtectedRoute {
+props children
+props allowedRoles
+render()
}
class AuthContext {
+state user
+state authReady
+login(emailOrRole, password)
+logout()
}
class OrderContext {
+state menu
+state orders
+createOrder(cart, table, waiter, customerName, deliveryParams)
}
class CartContext {
+state cart
+state tableNumber
+addToCart(item)
+removeFromCart(itemId)
+clearCart()
}
Navbar --> AuthContext : "uses"
Navbar --> CartContext : "uses"
POS --> OrderContext : "uses"
POS --> CartContext : "reads tableNumber"
POS --> SpiceMeter : "integrates"
POS --> SpicePicker : "uses"
ProtectedRoute --> AuthContext : "uses"
SpicePicker --> SpiceMeter : "contains"
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)
- [TableQR.jsx:1-241](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L241)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

## Detailed Component Analysis

### Navbar
Navbar provides top-level navigation, profile actions, and mobile menu. It adapts to whether a customer is scanning a table QR by computing a special home link that preserves the `?table=` parameter.

Key behaviors:
- Scroll detection toggles background blur and shadow.
- Desktop nav includes links and right-side actions (open status, cart badge, profile dropdown).
- Profile dropdown shows Profile Hub, Dashboard (for non-customer roles), and Sign Out.
- Mobile menu includes order mode toggle and navigation links.
- Custom events update order mode across the app.

Props:
- None required.

Events:
- `handleNavClick(href)` navigates and scrolls appropriately.
- `handleLogout()` calls `logout()` from `useAuth` and navigates to home.

Usage patterns:
- Wrap application content with providers so `useAuth` and `useCart` work.
- Use `getOrderType` / `setOrderTypeLS` aliases for backward compatibility.

Responsive considerations:
- Hidden desktop links on small screens; hamburger opens mobile menu.
- Backdrop blur and compact spacing for mobile.

Tailwind styling:
- Uses theme colors (`primary`, `bg-main`, `text-muted`) and utility classes for layout, transitions, and shadows.

```mermaid
sequenceDiagram
participant User as "User"
participant Nav as "Navbar"
participant Router as "React Router"
participant Auth as "AuthContext"
participant Cart as "CartContext"
User->>Nav : Click "Sign In"
Nav->>Router : navigate("/auth")
User->>Nav : Click profile avatar
Nav->>Nav : Toggle profile dropdown
User->>Nav : Click "Dashboard"
Nav->>Router : navigate("/dashboard")
User->>Nav : Click "Sign Out"
Nav->>Auth : logout()
Nav->>Router : navigate("/")
```

**Diagram sources**
- [Navbar.jsx:113-219](file://biryanibox-frontend/src/components/Navbar.jsx#L113-L219)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:122-129](file://biryanibox-frontend/src/context/AuthContext.jsx#L122-L129)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)

### Footer
Footer displays static site information using Tailwind grid and icons. It does not require props or events.

Props:
- None.

Events:
- None.

Usage patterns:
- Place at the bottom of page layouts.
- Update text and links directly in the component if needed.

Responsive considerations:
- Single column on small screens; multi-column grid on medium and large screens.

Tailwind styling:
- Uses theme colors and spacing utilities; decorative gradient blur behind content.

**Section sources**
- [Footer.jsx:1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)

### POS
POS is the central point-of-sale interface. It manages local cart state, order type selection, table selection, delivery form, payment method selection, validation, and order confirmation with integrated spice level selection and kitchen preferences.

**Updated** Enhanced with SpiceMeter integration for spice level selection and improved kitchen preferences capture.

Props:
- `user`: Current authenticated user object.
- `onBack`: Optional callback to navigate back.

State:
- Local cart array.
- Order mode: `dinein`, `pickup`, `delivery`.
- Selected table for dine-in.
- Delivery fields: name, email, address, phone, notes, error.
- Payment method: `cash`, `card`, `upi`.
- Spice level: `spiceLevel` (0-3 scale) with default value of 2 (Medium).
- Kitchen instructions: `orderInstructions` for special requests.
- Delivery pricing data and loading/error states.

Key functions:
- `addToCart(item)`, `removeFromCart(itemId)`: Manage local cart quantities.
- `handlePlaceOrder()`: Validates cart, payment method, and delivery fields; opens confirmation modal.
- `confirmPlaceOrder()`: Calls `createOrder` from `useOrders` with appropriate parameters including spice level and kitchen instructions; resets state and shows success.
- `loadTables()`: Fetches available tables from API.
- `autoCalcDistance(address)`: Debounced call to delivery pricing API.

Integration:
- Menu comes from `useOrders`.
- Tables and delivery pricing come from services.
- Customer notification toast is driven by `customerNotification` from `useOrders`.
- SpiceMeter and SpicePicker provide consistent spice level selection.

Responsive considerations:
- Grid layout switches from single column to multi-column on larger screens.
- Category tabs scroll horizontally on small screens.

Tailwind styling:
- Uses theme colors, backdrop blur, rounded corners, and animations for modals and toasts.
- Integrates glassmorphism design system for consistent visual appearance.

```mermaid
flowchart TD
Start(["POS Entry"]) --> SelectMode["Select Order Mode<br/>Dine-In | Pickup | Delivery"]
SelectMode --> DineIn{"Dine-In?"}
DineIn --> |Yes| PickTable["Pick Available Table"]
DineIn --> |No| DeliveryForm{"Delivery Form"}
DeliveryForm --> |Yes| FillFields["Fill Name, Email, Address, Phone"]
DeliveryForm --> |No| PickupExtras["Pickup Extras"]
FillFields --> CalcFee["Auto-Calculate Delivery Fee"]
CalcFee --> SpiceSelection["Select Spice Level<br/>via SpicePicker"]
PickTable --> SpiceSelection
PickupExtras --> SpiceSelection
SpiceSelection --> Instructions["Add Kitchen Instructions"]
Instructions --> Validate["Validate Fields & Payment Method"]
Validate --> ConfirmModal["Show Confirmation Modal"]
ConfirmModal --> PlaceOrder["Call createOrder(cart, table, user.name, null, deliveryParams)<br/>with spiceness & instructions"]
PlaceOrder --> Success["Reset State & Show Success Toast"]
Success --> End(["POS Exit"])
```

**Diagram sources**
- [POS.jsx:84-267](file://biryanibox-frontend/src/components/POS.jsx#L84-L267)
- [OrderContext.jsx:121-171](file://biryanibox-frontend/src/context/OrderContext.jsx#L121-L171)

**Section sources**
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)

### SpiceMeter
SpiceMeter provides a unified approach to displaying and selecting spice levels throughout the application. It ensures consistency between menu items, POS interface, and order data.

**New** Added to support spice level selection and display across all components.

Props:
- `level`: Spice level value (0-3) or string normalization ("mild", "medium", "hot").
- `size`: Icon size in pixels (default: 14).
- `showLabel`: Boolean to display text label alongside flames.
- `className`: Additional CSS classes for customization.
- `muted`: Boolean to reduce visual prominence.
- `emptyColor`: Color for unfilled flame icons.

SpicePicker Props:
- `value`: Current spice level value.
- `onChange`: Callback function when spice level changes.
- `name`: Form field name attribute.
- `disabled`: Boolean to disable interaction.
- `compact`: Boolean for smaller tile layout.

Key features:
- Normalizes various input formats (numeric 0-3, string values like "mild"/"medium"/"hot").
- Provides consistent visual representation with flame icons.
- Accessible with proper ARIA labels and keyboard navigation.
- Supports both display-only and interactive modes.

Usage patterns:
- Display spice levels on menu items using `SpiceMeter` component.
- Allow customers to select spice levels using `SpicePicker` component.
- Integrate with form submissions to capture spice preferences.

```mermaid
sequenceDiagram
participant Menu as "Menu Item"
participant Meter as "SpiceMeter"
participant Picker as "SpicePicker"
participant Form as "Form Submit"
Menu->>Meter : Display spice_level
Meter-->>Menu : Render flame icons
Picker->>Picker : User selects spice level
Picker->>Form : onChange(value)
Form->>Form : normalizeSpice(value)
Form-->>Picker : Confirmed value
```

**Diagram sources**
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)

**Section sources**
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)

### TableQR
TableQR generates QR codes for table menus and provides utilities for previewing, downloading, printing, and copying links.

Props:
- `table`: Object containing `label` or `table_number`, optionally `capacity` and `type`.

Exports:
- `TableQRThumb({ table, onOpen })`: Small clickable thumbnail showing a generated QR preview.
- `TableQRModal({ table, onClose })`: Full-screen modal with QR image, link preview, download PNG, print, and copy link.
- `tableMenuUrl(table)`: Builds the storefront URL with `?table=` query.
- `tableDisplayName(table)`: Human-friendly display name for the table.

Behavior:
- Generates QR data URLs asynchronously.
- Handles errors gracefully and shows loader while generating.
- Copies link to clipboard and prints a clean layout.

Responsive considerations:
- Modal scales to viewport height and centers content.

Tailwind styling:
- Dark theme with subtle borders and hover effects.

```mermaid
sequenceDiagram
participant Admin as "Admin"
participant Thumb as "TableQRThumb"
participant Modal as "TableQRModal"
participant QR as "qrcode lib"
participant Store as "Storefront"
Admin->>Thumb : Click thumbnail
Thumb->>Modal : onOpen()
Modal->>QR : toDataURL(url, options)
QR-->>Modal : dataUrl
Admin->>Modal : Download PNG
Modal->>Store : Open ?table= link
Admin->>Modal : Copy Link
Modal->>Store : Clipboard writeText(url)
```

**Diagram sources**
- [TableQR.jsx:29-241](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L241)

**Section sources**
- [TableQR.jsx:1-241](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L241)

### ProtectedRoute
ProtectedRoute guards routes based on authentication and roles.

Props:
- `children`: Content to render when access is granted.
- `allowedRoles`: Array of roles permitted to view the route.

Behavior:
- Shows a spinner while `authReady` is false.
- Redirects unauthenticated users to `/auth`.
- Routes riders/delivery users away from staff-only pages.
- Enforces `allowedRoles`; otherwise redirects to home or `/auth`.

Usage patterns:
- Wrap protected pages with `<ProtectedRoute allowedRoles={['staff', 'admin']} />`.

Tailwind styling:
- Minimal spinner and muted text for loading state.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

## Dependency Analysis
Components depend on contexts and services:

- Navbar depends on `useAuth` and `useCart` for user state and cart badge.
- POS depends on `useOrders` for menu and order creation, plus services for tables and delivery pricing, and integrates SpiceMeter for spice level handling.
- SpiceMeter provides centralized spice level utilities used across the application.
- TableQR depends on `qrcode` library and environment variables for storefront URL.
- ProtectedRoute depends on `useAuth` for session and role checks.

```mermaid
graph LR
NAV["Navbar.jsx"] --> HOOKS["useContextHooks.js"]
POS["POS.jsx"] --> HOOKS
POS --> SPICE["SpiceMeter.jsx"]
PR["ProtectedRoute.jsx"] --> HOOKS
HOOKS --> AUTH["AuthContext.jsx"]
HOOKS --> ORD["OrderContext.jsx"]
HOOKS --> CART["CartContext.jsx"]
POS --> SVC["services/api.js"]
TQR["TableQR.jsx"] --> ENV["import.meta.env.VITE_PUBLIC_URL"]
SPICE --> GLASS["glass-system.css"]
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [SpiceMeter.jsx:1-134](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L1-L134)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [TableQR.jsx:1-241](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L241)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)

## Performance Considerations
- Debounce delivery fee calculation to avoid excessive API calls while typing an address.
- Use memoization for derived values such as category lists.
- Keep local cart operations fast; only sync with backend when necessary (logged-in customer, not in table session).
- Avoid re-rendering heavy sections by splitting into smaller components and using conditional rendering.
- Prefer Tailwind utility classes over custom CSS for faster build-time optimization.
- SpiceMeter normalization is lightweight and cached for repeated calls.
- Glassmorphism backdrop-filter effects are optimized with reduced motion media queries.

## Troubleshooting Guide
Common issues and resolutions:

- Navbar profile dropdown not closing: Ensure click handlers toggle `isProfileOpen` and close on navigation or logout.
- POS order placement fails: Verify payment method is selected and delivery fields are valid; check `deliveryError` messages.
- Spice level not saving: Ensure `spiceLevel` state is properly passed to `createOrder` in `deliveryParams.spiceness`.
- SpiceMeter not displaying correctly: Check that `level` prop receives numeric values 0-3 or normalized string values.
- Delivery fee not calculating: Ensure address length meets minimum threshold and backend pricing service is reachable; inspect `geoLoading` and `geoError`.
- Table QR not pointing to correct storefront: Set `VITE_PUBLIC_URL` in deployment environment; verify `tableMenuUrl` output.
- ProtectedRoute redirect loop: Confirm `authReady` becomes true after initial `/me` verification; ensure `allowedRoles` matches user role.
- Glassmorphism styling not applied: Ensure `glass-system.css` is imported and `.gl-scope` class is applied to root elements.

**Section sources**
- [POS.jsx:204-267](file://biryanibox-frontend/src/components/POS.jsx#L204-L267)
- [SpiceMeter.jsx:17-27](file://biryanibox-frontend/src/components/SpiceMeter.jsx#L17-L27)
- [TableQR.jsx:9-18](file://biryanibox-frontend/src/components/TableQR.jsx#L9-L18)
- [ProtectedRoute.jsx:8-33](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L8-L33)
- [glass-system.css:88-98](file://biryanibox-frontend/src/styles/glass-system.css#L88-L98)

## Conclusion
These components provide a cohesive, accessible, and responsive foundation for the Biryani Box frontend. They integrate cleanly with global contexts for authentication, orders, and cart state, and they leverage both Tailwind CSS and the glassmorphism design system for consistent styling. The addition of SpiceMeter ensures consistent spice level handling throughout the application, from menu display to order confirmation. By following the usage patterns and troubleshooting tips outlined here, teams can extend and compose these components effectively across the application while maintaining design consistency and accessibility standards.