# Frontend Documentation

<cite>
**Referenced Files in This Document**
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [Navbar.jsx](file://biryanibox-frontend/src/components/Navbar.jsx)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [Login.jsx](file://biryanibox-frontend/src/pages/Login.jsx)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [DesignSystem.jsx](file://biryanibox-frontend/src/pages/DesignSystem.jsx)
- [POS.jsx](file://biryanibox-frontend/src/components/POS.jsx)
- [useContextHooks.js](file://biryanibox-frontend/src/context/useContextHooks.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [OrderContext.jsx](file://biryanibox-frontend/src/context/OrderContext.jsx)
- [CartContext.jsx](file://biryanibox-frontend/src/context/CartContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [glass-system.css](file://biryanibox-frontend/src/styles/glass-system.css)
- [admin-theme.css](file://biryanibox-frontend/src/styles/admin-theme.css)
- [cart-light.css](file://biryanibox-frontend/src/styles/cart-light.css)
- [index.css](file://biryanibox-frontend/src/index.css)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [tailwind.config.js](file://biryanibox-frontend/tailwind.config.js)
</cite>

## Update Summary
**Changes Made**
- Added comprehensive documentation for the White Glassmorphism design system implementation
- Documented new CSS architecture with glass-system.css, admin-theme.css, and cart-light.css
- Enhanced POS component documentation with spice level selection feature
- Added Design System reference page documentation
- Updated styling configuration section with new design tokens and CSS variables
- Added new sections for design system primitives and component guidelines

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Design System Architecture](#design-system-architecture)
7. [Styling Configuration](#styling-configuration)
8. [Dependency Analysis](#dependency-analysis)
9. [Performance Considerations](#performance-considerations)
10. [Troubleshooting Guide](#troubleshooting-guide)
11. [Conclusion](#conclusion)
12. [Appendices](#appendices)

## Introduction
This document provides comprehensive frontend documentation for the Biryani Box React application. It explains the Vite build configuration, React Router setup, Tailwind CSS styling, Context API state management with custom hooks, component hierarchy, reusable UI components, page organization, and the API service layer for HTTP communication and error handling. The application now features a comprehensive White Glassmorphism design system with three distinct CSS architectures: glass-system.css for modern components, admin-theme.css for the ERP dashboard, and cart-light.css for customer-facing pages. It also documents routing guards for protected routes, authentication flows, user session management, and guidelines for adding new pages, components, and features while maintaining consistency with the design system.

## Project Structure
The frontend is a Vite + React application using React Router v6, Tailwind CSS, and Context-based global state. The entry point mounts providers around the app and renders the router tree. The application now includes a sophisticated design system with scoped CSS architectures.

Key structural elements:
- Application bootstrap and provider composition are defined at the root.
- Routing is centralized in the main App component with a new Design System route.
- Global state lives in Context providers (auth, orders/menu, cart).
- API calls are centralized in a single service module.
- Styling uses Tailwind with three specialized CSS architectures: glass-system.css, admin-theme.css, and cart-light.css.
- Design System reference page provides live examples of all design primitives.

```mermaid
graph TB
A["main.jsx<br/>Provider bootstrap"] --> B["App.jsx<br/>Router & Routes"]
B --> C["components/ProtectedRoute.jsx"]
B --> D["pages/*<br/>Home, Login, CustomerAuth, Cart, Checkout, etc."]
B --> E["pages/DesignSystem.jsx<br/>Design System Reference"]
D --> F["components/Navbar.jsx"]
D --> G["components/POS.jsx<br/>Enhanced with Spice Selection"]
D --> H["services/api.js"]
A --> I["context/AuthContext.jsx"]
A --> J["context/OrderContext.jsx"]
A --> K["context/CartContext.jsx"]
I --> H
J --> H
K --> H
L["styles/glass-system.css<br/>Modern Design Primitives"] --> E
M["styles/admin-theme.css<br/>ERP Dashboard Theme"] --> D
N["styles/cart-light.css<br/>Customer Pages Theme"] --> D
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [DesignSystem.jsx:1-450](file://biryanibox-frontend/src/pages/DesignSystem.jsx#L1-L450)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)

## Core Components
- Providers and Hooks
  - AuthContext: manages login/logout, token persistence, role-aware redirects, and normalized user state.
  - OrderContext: loads menu, ingredients, and orders; exposes order creation, status updates, and coupon logic.
  - CartContext: maintains per-table or account-scoped carts, syncs to backend when authenticated, and computes totals.
  - useContextHooks: exports useAuth, useOrders, useCart, useDemoData for consuming contexts.

- Routing and Guards
  - App.jsx defines public, rider, and staff routes with ProtectedRoute enforcing roles.
  - LoginGuard prevents already-authenticated users from visiting /customerAuth and redirects appropriately.
  - New Design System route at /design-system for static design reference without authentication.

- Reusable UI
  - Navbar handles navigation, profile dropdown, cart badge, and order mode toggles.
  - Home contains hero, menu categories, filters, announcements, and feedback sections.
  - POS component enhanced with spice level selection, delivery pricing, and kitchen preferences.

- API Service Layer
  - api.js centralizes fetch requests, headers, 401 handling, normalization helpers, and domain-specific modules (auth, menu, orders, cart, checkout, etc.).

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Architecture Overview
The application follows a layered architecture with an integrated design system:
- Presentation layer: Pages and shared components render UI using design system primitives.
- State layer: Context providers manage global state and side effects.
- Data layer: api.js encapsulates HTTP calls, error handling, and data normalization.
- Security layer: ProtectedRoute enforces role-based access; AuthContext persists tokens and normalizes user data.
- Design system layer: Three specialized CSS architectures provide consistent visual language across different user contexts.

```mermaid
graph TB
subgraph "Presentation"
P1["App.jsx"]
P2["Navbar.jsx"]
P3["Home.jsx"]
P4["Login.jsx"]
P5["CustomerAuth.jsx"]
P6["DesignSystem.jsx"]
P7["POS.jsx"]
end
subgraph "State"
S1["AuthContext.jsx"]
S2["OrderContext.jsx"]
S3["CartContext.jsx"]
S4["useContextHooks.js"]
end
subgraph "Security"
G1["ProtectedRoute.jsx"]
end
subgraph "Data"
D1["api.js"]
end
subgraph "Design System"
DS1["glass-system.css"]
DS2["admin-theme.css"]
DS3["cart-light.css"]
end
P1 --> G1
P1 --> P2
P1 --> P3
P1 --> P4
P1 --> P5
P1 --> P6
P2 --> S4
P3 --> S4
P4 --> S4
P5 --> S4
P6 --> DS1
P7 --> DS1
S1 --> D1
S2 --> D1
S3 --> D1
```

**Diagram sources**
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [DesignSystem.jsx:1-450](file://biryanibox-frontend/src/pages/DesignSystem.jsx#L1-L450)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

## Detailed Component Analysis

### Authentication Flow and Session Management
The authentication flow supports both customer and staff logins, OTP-based registration, and password reset via OTP.

```mermaid
sequenceDiagram
participant U as "User"
participant L as "Login.jsx"
participant CA as "AuthContext.jsx"
participant API as "api.js"
participant R as "App.jsx"
U->>L : Enter email/password
L->>CA : login(email, password)
CA->>API : POST /auth/login
API-->>CA : {user, token}
CA-->>L : result {success, user, token}
L->>CA : commitLogin(user, token)
CA->>API : GET /auth/me (on mount)
API-->>CA : normalized user
CA-->>R : authReady = true
R->>R : Redirect by role (/dashboard, /rider, /profile)
```

**Diagram sources**
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)

**Section sources**
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [CustomerAuth.jsx:1-563](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L563)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### Routing and Protected Routes
Routes are organized into public, rider, and staff sections. ProtectedRoute ensures only allowed roles can access specific routes and waits for authReady before redirecting. A new Design System route provides static access to design primitives without authentication.

```mermaid
flowchart TD
Start(["Route Rendered"]) --> CheckReady{"authReady?"}
CheckReady --> |No| Loading["Show verifying session…"]
CheckReady --> |Yes| HasUser{"Has user?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| RoleCheck{"Role allowed?"}
RoleCheck --> |No| Redirect["Redirect based on role"]
RoleCheck --> |Yes| Render["Render children"]
```

**Diagram sources**
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Menu, Orders, and Cart State
Menu and orders are managed in OrderContext; cart state is isolated in CartContext. The Home page integrates filtering, category tabs, and add-to-cart interactions.

```mermaid
classDiagram
class OrderContext {
+menu
+orders
+ingredients
+createOrder()
+updateOrderStatus()
+toggleMenuAvailability()
}
class CartContext {
+cart
+total
+addToCart()
+removeFromCart()
+clearCart()
}
class Home {
+filters
+categoryTabs
+addToCart()
}
OrderContext --> Home : "provides menu/orders"
CartContext --> Home : "provides cart actions"
```

**Diagram sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

**Section sources**
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

### Navigation and Mode Toggles
Navbar provides navigation links, profile dropdown, cart badge, and order mode toggles (dine-in/delivery). It respects table sessions and dispatches events to keep other components in sync.

```mermaid
sequenceDiagram
participant N as "Navbar.jsx"
participant LS as "localStorage"
participant W as "window events"
participant H as "Home.jsx"
N->>LS : setOrderMode(mode)
N->>W : dispatch bb_order_mode_change
H->>W : listen bb_menu_reset
N->>H : navigate + scrollIntoView
```

**Diagram sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

**Section sources**
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)

### Enhanced POS Component with Spice Level Selection
The POS component has been significantly enhanced with spice level selection, delivery pricing calculation, and kitchen preferences. It now includes:

- **Spice Level Picker**: Integrated SpicePicker component allowing customers to select spice levels (0-3) that are stored on the order and shown to chefs.
- **Delivery Pricing**: Dynamic delivery fee calculation based on distance using Google Maps integration.
- **Kitchen Preferences**: Special instructions and spice levels captured at the counter and displayed to the kitchen staff.
- **Enhanced Order Confirmation Modal**: Comprehensive modal showing order details, delivery information, and payment method.
- **Customer Notification Toast**: Real-time order confirmation notifications with order details and total.

```mermaid
sequenceDiagram
participant P as "POS.jsx"
participant SP as "SpicePicker"
participant API as "deliveryPricingAPI"
participant OC as "OrderContext"
P->>SP : setSpiceLevel(value)
P->>API : calculate(address, cartTotal)
API-->>P : {distance, duration, deliveryFee}
P->>OC : createOrder(cart, table, user, null, deliveryParams)
OC-->>P : orderResult
P->>P : showSuccessNotification()
```

**Diagram sources**
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)

**Section sources**
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)

## Design System Architecture

### White Glassmorphism Design System
The application now features a comprehensive White Glassmorphism design system implemented through three specialized CSS architectures:

#### Glass System (Modern Components)
The `glass-system.css` file serves as the single source of truth for the mandated visual language featuring pure white surfaces, hairline slate borders, orange accents, and restrained blur effects. It provides two layers:

1. **`.gl-*` primitives**: Used by new/rewritten components including buttons, cards, forms, tables, badges, and modals.
2. **`.admin-shell` hooks**: Upgrades the existing ERP shell to glass without touching the 9,800-line Dashboard markup.

Key features include:
- **Design Tokens**: Comprehensive CSS variables for colors, spacing, shadows, typography, and motion.
- **Scoped Application**: Nothing applies outside `.gl-scope` or `.gl-*` usage.
- **Accessibility**: Focus rings, reduced motion support, and proper contrast ratios.
- **Responsive Design**: Mobile-first approach with appropriate breakpoints.

#### Admin Theme (ERP Dashboard)
The `admin-theme.css` file provides a crisp white and slate responsive theme strictly scoped to `.admin-shell` and `html/body.admin-light-body`. It transforms the existing dark dashboard into a light theme while preserving all functionality.

Key features include:
- **Surface Remapping**: Converts dark backgrounds to white/slate tones.
- **Typography Enhancement**: Improved readability with proper contrast ratios.
- **Form Controls**: Light-themed native form controls and date pickers.
- **Card Utilities**: Elevated card components with hover effects.

#### Cart Light Theme (Customer Pages)
The `cart-light.css` file provides a light theme for customer-facing pages (cart, tracker, checkout, order history, profile) using an editorial ivory/charcoal/antique-gold palette.

Key features include:
- **Paper-like Surfaces**: Warm ivory backgrounds with charcoal ink.
- **Antique Gold Accents**: Heritage brand colors adapted for light backgrounds.
- **Status Colors**: Deepened semantic colors for better readability.
- **Shared Components**: Consistent styling across all customer pages.

```mermaid
graph TB
subgraph "Design System Layers"
DS1["glass-system.css<br/>Modern .gl-* Primitives"]
DS2["admin-theme.css<br/>ERP Dashboard Theme"]
DS3["cart-light.css<br/>Customer Pages Theme"]
end
subgraph "Application Contexts"
AC1["New Components<br/>POS, Design System Page"]
AC2["Dashboard Modules<br/>Existing ERP Shell"]
AC3["Customer Pages<br/>Cart, Checkout, Profile"]
end
DS1 --> AC1
DS2 --> AC2
DS3 --> AC3
```

**Diagram sources**
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

**Section sources**
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

### Design System Reference Page
The new `DesignSystem.jsx` page serves as a living contract for every panel that will be migrated onto the `.gl-*` primitives. It's a static-only page with no API calls or authentication requirements, perfect for design QA and development reference.

Key features include:
- **Live Token Showcase**: All ten design tokens displayed with their CSS variable names and hex values.
- **Component Gallery**: Complete examples of buttons, chips, badges, inputs, forms, and data tables.
- **Navigation Preview**: Interactive sidebar demonstrating active states and glass effects.
- **Modal Examples**: Functional modal components with proper accessibility attributes.
- **State Demonstrations**: Empty states, loading skeletons, and error states.

**Section sources**
- [DesignSystem.jsx:1-450](file://biryanibox-frontend/src/pages/DesignSystem.jsx#L1-L450)

## Styling Configuration

### Build and Styling Configuration
- Vite config defines plugins, manualChunks for code splitting, and chunk size warnings.
- Tailwind config extends colors, fonts, shadows, and background gradients.
- Three specialized CSS files provide context-specific theming without conflicts.

**Updated** Added comprehensive design system CSS architecture with three specialized stylesheets.

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

### Design Tokens and CSS Variables
The design system introduces a comprehensive set of CSS variables organized into logical groups:

- **Surfaces**: Pure white surfaces with translucent glass variants
- **Ink**: Slate-based text colors with proper contrast ratios
- **Lines**: Hairline borders in subtle gray tones
- **Accents**: Orange primary accent with complementary secondary colors
- **Status**: Semantic colors for success, warning, error, and info states
- **Radii**: Consistent border radius scale from xs to pill shapes
- **Elevation**: Soft, slate-tinted shadows never heavy
- **Motion**: Consistent timing functions and durations
- **Typography**: Font families and type scale definitions

**Section sources**
- [glass-system.css:18-85](file://biryanibox-frontend/src/styles/glass-system.css#L18-L85)

## Dependency Analysis
The frontend has clear separation between presentation, state, and data layers with an integrated design system. Dependencies flow from pages and components to context hooks, which in turn call the API service. The design system provides a consistent visual language across all layers.

```mermaid
graph LR
App["App.jsx"] --> PR["ProtectedRoute.jsx"]
App --> Pages["Pages"]
Pages --> Hooks["useContextHooks.js"]
Hooks --> ACtx["AuthContext.jsx"]
Hooks --> OCtx["OrderContext.jsx"]
Hooks --> CCtx["CartContext.jsx"]
ACtx --> API["api.js"]
OCtx --> API
CCtx --> API
Pages --> DS["Design System CSS"]
DS --> GS["glass-system.css"]
DS --> AT["admin-theme.css"]
DS --> CL["cart-light.css"]
```

**Diagram sources**
- [App.jsx:1-96](file://biryanibox-frontend/src/App.jsx#L1-L96)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Performance Considerations
- Code splitting: Vite manualChunks separates vendor libraries (React, framer-motion, lucide-react) and heavy pages (Dashboard, POS, Home, Auth) into dedicated chunks to improve initial load time.
- Chunk size warning limit is configured to avoid oversized bundles.
- Polling: OrderContext polls orders every 10 seconds for dashboard synchronization; ensure this is appropriate for your scale.
- Image optimization: Use optimized images and consider lazy loading for large assets.
- Avoid unnecessary re-renders: Memoize expensive computations in components and leverage React.memo where appropriate.
- **Design System Optimization**: CSS variables and scoped classes minimize style recalculation; backdrop-filter effects are optimized with reduced motion support.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Unauthorized: api.js clears stale tokens and dispatches a global event; AuthContext listens and resets user state. Ensure logout clears localStorage keys.
- Network errors: api.js wraps fetch errors with a descriptive message; verify server URL and connectivity.
- Cart sync failures: CartContext falls back to local storage if DB load fails; check permissions and token validity.
- Menu fallback: OrderContext uses mock menu when backend is unavailable; confirm backend availability for live data.
- **Design System Issues**: 
  - Glass effects not appearing: Ensure `.gl-scope` class is applied to parent container.
  - Admin theme conflicts: Verify `.admin-shell` wrapper is present around dashboard content.
  - Customer page styling: Check that `.cart-page` or `.light-page` classes are applied correctly.
  - Spice picker not working: Ensure SpicePicker component is properly imported and styled.

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

## Conclusion
The Biryani Box frontend is structured around a clean separation of concerns: routing and guards in App.jsx, global state in Context providers, and a centralized API service. The comprehensive White Glassmorphism design system provides three specialized CSS architectures for different user contexts, ensuring consistent visual language across the application. Tailwind CSS provides consistent theming, and Vite config optimizes bundle sizes. Following the patterns documented here, including the new design system primitives and CSS architecture, will help maintain consistency when adding new pages, components, and features.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Build and Styling Configuration
- Vite config defines plugins, manualChunks for code splitting, and chunk size warnings.
- Tailwind config extends colors, fonts, shadows, and background gradients.
- Three specialized CSS files provide context-specific theming without conflicts.

**Updated** Added comprehensive design system CSS architecture documentation.

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

### Guidelines for Adding New Pages, Components, and Features
- Add a new page:
  - Create a new file under src/pages with a default export component.
  - Register a route in App.jsx within the appropriate section (public, rider, or staff).
  - Wrap staff-only routes with ProtectedRoute and specify allowedRoles.
  - For design system pages, import glass-system.css and use `.gl-scope` wrapper.
- Add a reusable component:
  - Place it under src/components and export a default functional component.
  - Consume global state via useContextHooks (useAuth, useOrders, useCart).
  - Style with Tailwind classes following existing patterns OR use design system primitives (.gl-btn, .gl-card, etc.).
  - For admin components, wrap with `.admin-shell` class.
  - For customer components, use `.cart-page` or `.light-page` classes.
- Integrate with the API:
  - Add methods to the relevant module in api.js (e.g., ordersAPI, menuAPI).
  - Call these methods from context or components and handle errors consistently.
- Maintain consistency:
  - Follow naming conventions and folder structure.
  - Use existing hooks and contexts instead of duplicating logic.
  - Keep styling aligned with the Tailwind theme OR design system primitives.
  - For new features requiring spice selection, integrate SpicePicker component.
  - For delivery features, use deliveryPricingAPI for dynamic pricing calculation.

**Updated** Added design system integration guidelines and new component patterns.

[No sources needed since this section provides general guidance]

### Design System Usage Guidelines
- **Glass System Primitives**: Use `.gl-*` classes for new components (buttons, cards, forms, tables).
- **Admin Theme**: Wrap dashboard components with `.admin-shell` class for consistent ERP styling.
- **Customer Pages**: Apply `.cart-page` or `.light-page` classes to customer-facing components.
- **Design Tokens**: Always use CSS variables from the design system rather than hardcoded values.
- **Accessibility**: Leverage built-in focus rings, reduced motion support, and proper contrast ratios.
- **Reference**: Use the `/design-system` route for live examples and testing of design primitives.

**Section sources**
- [DesignSystem.jsx:1-450](file://biryanibox-frontend/src/pages/DesignSystem.jsx#L1-L450)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)