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
- [ai-view.tsx](file://whatsappaotms/frontend/src/features/ai-assistant/ai-view.tsx)
- [analytics-view.tsx](file://whatsappaotms/frontend/src/features/analytics/components/analytics-view.tsx)
- [use-onboarding-progress.ts](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts)
- [use-whatsapp-status.ts](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts)
- [use-workspace-role.ts](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts)
</cite>

## Update Summary
**Changes Made**
- Added comprehensive documentation for the new AI assistant feature with agent management, training panels, and playground functionality
- Documented analytics dashboard with Meta integration, template cost tracking, and spend visualization
- Enhanced authentication flow documentation with workspace role management and onboarding progress tracking
- Added WhatsApp status monitoring hook for real-time connection state management
- Updated architecture diagrams to reflect the expanded feature set including AI, analytics, CRM, campaigns, and team management
- Documented new hooks for onboarding progress, WhatsApp status, and workspace role management
- Added comprehensive lib utilities documentation for API integration, Supabase client, spreadsheet reading, template shaping, and money formatting

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [AI Assistant Feature](#ai-assistant-feature)
7. [Analytics Dashboard](#analytics-dashboard)
8. [Authentication and Role Management](#authentication-and-role-management)
9. [WhatsApp Integration Hooks](#whatsapp-integration-hooks)
10. [Design System Architecture](#design-system-architecture)
11. [Styling Configuration](#styling-configuration)
12. [Dependency Analysis](#dependency-analysis)
13. [Performance Considerations](#performance-considerations)
14. [Troubleshooting Guide](#troubleshooting-guide)
15. [Conclusion](#conclusion)
16. [Appendices](#appendices)

## Introduction
This document provides comprehensive frontend documentation for the Biryani Box React application and its expanded featureset. The application now includes a sophisticated multi-feature architecture with AI assistant capabilities, analytics dashboard, enhanced authentication with workspace roles, WhatsApp integration, and comprehensive business tools. The frontend is built with Vite + React using Context-based global state management, Tailwind CSS styling, and a comprehensive White Glassmorphism design system. The application supports multiple user contexts from customer-facing pages to staff dashboards and advanced business automation features.

## Project Structure
The frontend is a Vite + React application using React Router v6, Tailwind CSS, and Context-based global state. The entry point mounts providers around the app and renders the router tree. The application now includes a sophisticated design system with scoped CSS architectures and extensive feature modules.

Key structural elements:
- Application bootstrap and provider composition are defined at the root
- Routing is centralized in the main App component with lazy-loaded routes
- Global state lives in Context providers (auth, orders/menu, cart)
- API calls are centralized in a single service module
- Styling uses Tailwind with three specialized CSS architectures
- New feature modules include AI assistant, analytics, CRM, campaigns, and WhatsApp automation
- Comprehensive hooks system for onboarding, WhatsApp status, and workspace roles

```mermaid
graph TB
A["main.jsx<br/>Provider bootstrap"] --> B["App.jsx<br/>Router & Routes"]
B --> C["components/ProtectedRoute.jsx"]
B --> D["pages/*<br/>Home, Login, CustomerAuth, etc."]
B --> E["features/*<br/>AI, Analytics, CRM, etc."]
D --> F["components/Navbar.jsx"]
D --> G["components/POS.jsx"]
E --> H["hooks/*<br/>Onboarding, WhatsApp, Roles"]
E --> I["lib/*<br/>API, Supabase, Utils"]
A --> J["context/AuthContext.jsx"]
A --> K["context/OrderContext.jsx"]
A --> L["context/CartContext.jsx"]
J --> M["services/api.js"]
K --> M
L --> M
N["styles/glass-system.css<br/>Modern Design Primitives"] --> E
O["styles/admin-theme.css<br/>ERP Dashboard Theme"] --> D
P["styles/cart-light.css<br/>Customer Pages Theme"] --> D
```

**Diagram sources**
- [main.jsx:1-26](file://biryanibox-frontend/src/main.jsx#L1-L26)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [ai-view.tsx:1-646](file://whatsappaotms/frontend/src/features/ai-assistant/ai-view.tsx#L1-L646)
- [analytics-view.tsx:1-714](file://whatsappaotms/frontend/src/features/analytics/components/analytics-view.tsx#L1-L714)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)

**Section sources**
- [main.jsx:1-26](file://biryanibox-frontend/src/main.jsx#L1-L26)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)

## Core Components
- Providers and Hooks
  - AuthContext: manages login/logout, token persistence, role-aware redirects, and normalized user state
  - OrderContext: loads menu, ingredients, and orders; exposes order creation, status updates, and coupon logic
  - CartContext: maintains per-table or account-scoped carts, syncs to backend when authenticated, and computes totals
  - useContextHooks: exports useAuth, useOrders, useCart, useDemoData for consuming contexts

- Routing and Guards
  - App.jsx defines public, rider, and staff routes with ProtectedRoute enforcing roles
  - LoginGuard prevents already-authenticated users from visiting /customerAuth and redirects appropriately
  - New Design System route at /design-system for static design reference without authentication

- Reusable UI
  - Navbar handles navigation, profile dropdown, cart badge, and order mode toggles
  - Home contains hero, menu categories, filters, announcements, and feedback sections
  - POS component enhanced with spice level selection, delivery pricing, and kitchen preferences

- API Service Layer
  - api.js centralizes fetch requests, headers, 401 handling, normalization helpers, and domain-specific modules

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [Navbar.jsx:1-272](file://biryanibox-frontend/src/components/Navbar.jsx#L1-L272)
- [Home.jsx:1-800](file://biryanibox-frontend/src/pages/Home.jsx#L1-L800)
- [POS.jsx:1-1078](file://biryanibox-frontend/src/components/POS.jsx#L1-L1078)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Architecture Overview
The application follows a layered architecture with an integrated design system and expanded feature modules:
- Presentation layer: Pages and shared components render UI using design system primitives
- State layer: Context providers manage global state and side effects
- Data layer: api.js encapsulates HTTP calls, error handling, and data normalization
- Security layer: ProtectedRoute enforces role-based access; AuthContext persists tokens and normalizes user data
- Design system layer: Three specialized CSS architectures provide consistent visual language across different user contexts
- Feature layer: Modular feature components for AI assistant, analytics, CRM, campaigns, and WhatsApp automation
- Hook layer: Specialized hooks for onboarding progress, WhatsApp status, and workspace role management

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
P8["AI View"]
P9["Analytics View"]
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
subgraph "Features"
F1["AI Assistant"]
F2["Analytics"]
F3["CRM"]
F4["Campaigns"]
F5["WhatsApp"]
end
subgraph "Hooks"
H1["useOnboardingProgress"]
H2["useWhatsAppStatus"]
H3["useWorkspaceRole"]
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
P1 --> P8
P1 --> P9
P2 --> S4
P3 --> S4
P4 --> S4
P5 --> S4
P8 --> H3
P9 --> H2
P8 --> DS1
P9 --> DS1
S1 --> D1
S2 --> D1
S3 --> D1
F1 --> H1
F1 --> H2
F1 --> H3
F2 --> H2
```

**Diagram sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [ai-view.tsx:1-646](file://whatsappaotms/frontend/src/features/ai-assistant/ai-view.tsx#L1-L646)
- [analytics-view.tsx:1-714](file://whatsappaotms/frontend/src/features/analytics/components/analytics-view.tsx#L1-L714)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)

## Detailed Component Analysis

### Authentication Flow and Session Management
The authentication flow supports both customer and staff logins, OTP-based registration, and password reset via OTP. Enhanced with workspace role management for granular access control.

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
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)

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
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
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

- **Spice Level Picker**: Integrated SpicePicker component allowing customers to select spice levels (0-3) that are stored on the order and shown to chefs
- **Delivery Pricing**: Dynamic delivery fee calculation based on distance using Google Maps integration
- **Kitchen Preferences**: Special instructions and spice levels captured at the counter and displayed to the kitchen staff
- **Enhanced Order Confirmation Modal**: Comprehensive modal showing order details, delivery information, and payment method
- **Customer Notification Toast**: Real-time order confirmation notifications with order details and total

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

## AI Assistant Feature
The AI assistant feature provides intelligent automated responses through configurable agents that can be trained with business knowledge and activated for different channels.

### Agent Management
The AI view component manages multiple agents with different capabilities:
- **Agent Creation**: Owners can create agents bound to specific channel accounts (WhatsApp or Instagram)
- **Training Panel**: Upload and index business documents for knowledge retrieval
- **Playground**: Test agent responses before activation
- **Activity Tracking**: Monitor agent performance and conversation metrics
- **Reply Mode Control**: Configure automatic vs manual response modes

### Role-Based Access Control
The AI assistant implements strict role-based permissions:
- **Owner**: Full control over agent creation, training, and activation
- **Admin/Manager**: Read-only access to agent configuration
- **Employee**: Limited read-only access to agent activity

### Channel Integration
Agents can be bound to different communication channels:
- **WhatsApp**: Business messaging with template support
- **Instagram**: Social media engagement and customer service

```mermaid
sequenceDiagram
participant U as "User"
participant AV as "AiView"
participant API as "AI API"
participant AG as "Agent"
U->>AV : Create agent
AV->>API : createAgent({name, channelAccountId})
API-->>AV : {agent}
AV->>AG : Initialize agent
U->>AV : Train agent (upload documents)
AV->>API : Index documents
API-->>AV : Training complete
U->>AV : Activate agent
AV->>API : activateAgent(agentId)
API-->>AV : Agent active
```

**Diagram sources**
- [ai-view.tsx:1-646](file://whatsappaotms/frontend/src/features/ai-assistant/ai-view.tsx#L1-L646)

**Section sources**
- [ai-view.tsx:1-646](file://whatsappaotms/frontend/src/features/ai-assistant/ai-view.tsx#L1-L646)

## Analytics Dashboard
The analytics dashboard provides comprehensive insights into WhatsApp Business spending, message delivery metrics, and template performance with Meta integration.

### Key Features
- **Spend Tracking**: Monitor WhatsApp Business costs with currency conversion
- **Template Analytics**: Track individual template performance and usage
- **Message Metrics**: Analyze sent, delivered, and read rates
- **Monthly Trends**: Visualize spending patterns over time
- **Sync Management**: Manual and scheduled synchronization with Meta's reporting API

### Data Sources
- **Meta API Integration**: Direct connection to WhatsApp Business template analytics
- **Stored Snapshots**: Cached data for historical analysis
- **Account-Level Reconciliation**: Total account charges separate from template costs

### Filtering and Reporting
- **Date Range Selection**: Custom date ranges with preset options (7, 30, 90 days)
- **Category Filtering**: Filter by template categories (Marketing, Utility, Authentication)
- **Currency Support**: Multi-currency display with proper formatting
- **Export Capabilities**: Template-level data export for further analysis

```mermaid
sequenceDiagram
participant U as "User"
participant AN as "AnalyticsView"
participant API as "Analytics API"
participant META as "Meta API"
U->>AN : Click Sync Now
AN->>API : syncAnalytics()
API->>META : Fetch template analytics
META-->>API : Raw analytics data
API-->>AN : Processed report
AN->>AN : Update charts and tables
```

**Diagram sources**
- [analytics-view.tsx:1-714](file://whatsappaotms/frontend/src/features/analytics/components/analytics-view.tsx#L1-L714)

**Section sources**
- [analytics-view.tsx:1-714](file://whatsappaotms/frontend/src/features/analytics/components/analytics-view.tsx#L1-L714)

## Authentication and Role Management
Enhanced authentication system with workspace role management and onboarding progress tracking.

### Workspace Role Management
The `useWorkspaceRole` hook provides granular access control:
- **Role Detection**: Automatic detection of user role within workspace context
- **Status Tracking**: Loading, ready, and failed states for role resolution
- **Retry Mechanism**: Built-in retry functionality for failed role checks
- **Auto-Retry**: Automatic retry after 1.5 seconds for transient failures

### Onboarding Progress
The `useOnboardingProgress` hook tracks setup completion:
- **Step Tracking**: Monitors onboarding steps with completion status
- **WhatsApp Integration**: Real-time connection status from WhatsApp API
- **Progress Calculation**: Automatic calculation of completed vs remaining steps
- **Honest Status**: Only marks steps as complete when actual API signals confirm completion

### Connection Status Monitoring
The `useWhatsAppStatus` hook provides real-time connection monitoring:
- **Live Updates**: WebSocket-style updates without polling overhead
- **Cache Management**: Module-level store for shared connection state
- **Error Handling**: Graceful fallback to last known state on network issues
- **Event-Driven**: Reacts to connection changes and route navigation

```mermaid
flowchart TD
A["Component Mount"] --> B["useWorkspaceRole()"]
B --> C["fetchWorkspaceRole()"]
C --> D{"Role Available?"}
D --> |Yes| E["role = 'OWNER'/'ADMIN'/'EMPLOYEE'"]
D --> |No| F["status = 'loading'"]
F --> G["Auto-retry after 1.5s"]
G --> H{"Retry Success?"}
H --> |Yes| E
H --> |No| I["status = 'failed'"]
I --> J["Show Retry Button"]
E --> K["Enable Owner Controls"]
```

**Diagram sources**
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)

**Section sources**
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)

## WhatsApp Integration Hooks
Specialized hooks for managing WhatsApp Business integration and connection status.

### Connection Status Hook
The `useWhatsAppStatus` hook provides real-time connection monitoring:
- **Single Source of Truth**: Module-level store ensures consistent state across components
- **Event-Driven Updates**: Reacts to connection changes without polling
- **Graceful Degradation**: Falls back to last known state on network failures
- **Build-Time Safe**: Avoids hydration mismatches with server-side rendering

### Onboarding Progress Hook
The `useOnboardingProgress` hook tracks setup completion:
- **API-Driven Completion**: Only marks steps complete when API confirms
- **Real-Time Updates**: Reflects actual connection status changes
- **Progress Calculation**: Automatic computation of completion percentages
- **Honest Reporting**: Never guesses completion status

```mermaid
sequenceDiagram
participant C as "Component"
participant H as "useWhatsAppStatus"
participant S as "Store"
participant A as "API"
C->>H : Hook call
H->>S : subscribeWhatsAppStatus()
S-->>H : Initial state (null)
H->>A : fetchWhatsAppStatus()
A-->>H : Connection status
H->>S : Update store
S-->>H : New state
H-->>C : ConnectionStatus
Note over C,S : Event-driven updates on connection changes
```

**Diagram sources**
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)

**Section sources**
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)

## Design System Architecture

### White Glassmorphism Design System
The application now features a comprehensive White Glassmorphism design system implemented through three specialized CSS architectures:

#### Glass System (Modern Components)
The `glass-system.css` file serves as the single source of truth for the mandated visual language featuring pure white surfaces, hairline slate borders, orange accents, and restrained blur effects. It provides two layers:

1. **`.gl-*` primitives**: Used by new/rewritten components including buttons, cards, forms, tables, badges, and modals
2. **`.admin-shell` hooks**: Upgrades the existing ERP shell to glass without touching the 9,800-line Dashboard markup

Key features include:
- **Design Tokens**: Comprehensive CSS variables for colors, spacing, shadows, typography, and motion
- **Scoped Application**: Nothing applies outside `.gl-scope` or `.gl-*` usage
- **Accessibility**: Focus rings, reduced motion support, and proper contrast ratios
- **Responsive Design**: Mobile-first approach with appropriate breakpoints

#### Admin Theme (ERP Dashboard)
The `admin-theme.css` file provides a crisp white and slate responsive theme strictly scoped to `.admin-shell` and `html/body.admin-light-body`. It transforms the existing dark dashboard into a light theme while preserving all functionality.

Key features include:
- **Surface Remapping**: Converts dark backgrounds to white/slate tones
- **Typography Enhancement**: Improved readability with proper contrast ratios
- **Form Controls**: Light-themed native form controls and date pickers
- **Card Utilities**: Elevated card components with hover effects

#### Cart Light Theme (Customer Pages)
The `cart-light.css` file provides a light theme for customer-facing pages (cart, tracker, checkout, order history, profile) using an editorial ivory/charcoal/antique-gold palette.

Key features include:
- **Paper-like Surfaces**: Warm ivory backgrounds with charcoal ink
- **Antique Gold Accents**: Heritage brand colors adapted for light backgrounds
- **Status Colors**: Deepened semantic colors for better readability
- **Shared Components**: Consistent styling across all customer pages

```mermaid
graph TB
subgraph "Design System Layers"
DS1["glass-system.css<br/>Modern .gl-* Primitives"]
DS2["admin-theme.css<br/>ERP Dashboard Theme"]
DS3["cart-light.css<br/>Customer Pages Theme"]
end
subgraph "Application Contexts"
AC1["New Components<br/>POS, Design System Page, AI, Analytics"]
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
- **Live Token Showcase**: All ten design tokens displayed with their CSS variable names and hex values
- **Component Gallery**: Complete examples of buttons, chips, badges, inputs, forms, and data tables
- **Navigation Preview**: Interactive sidebar demonstrating active states and glass effects
- **Modal Examples**: Functional modal components with proper accessibility attributes
- **State Demonstrations**: Empty states, loading skeletons, and error states

**Section sources**
- [DesignSystem.jsx:1-450](file://biryanibox-frontend/src/pages/DesignSystem.jsx#L1-L450)

## Styling Configuration

### Build and Styling Configuration
- Vite config defines plugins, manualChunks for code splitting, and chunk size warnings
- Tailwind config extends colors, fonts, shadows, and background gradients
- Three specialized CSS files provide context-specific theming without conflicts

**Updated** Added comprehensive design system CSS architecture with three specialized stylesheets and support for new feature modules.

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
The frontend has clear separation between presentation, state, and data layers with an integrated design system and expanded feature modules. Dependencies flow from pages and components to context hooks, which in turn call the API service. The design system provides a consistent visual language across all layers.

```mermaid
graph LR
App["App.jsx"] --> PR["ProtectedRoute.jsx"]
App --> Pages["Pages"]
App --> Features["Features"]
Pages --> Hooks["useContextHooks.js"]
Features --> NewHooks["New Hooks"]
Hooks --> ACtx["AuthContext.jsx"]
Hooks --> OCtx["OrderContext.jsx"]
Hooks --> CCtx["CartContext.jsx"]
ACtx --> API["api.js"]
OCtx --> API
CCtx --> API
NewHooks --> Lib["Lib Utilities"]
Pages --> DS["Design System CSS"]
Features --> DS
DS --> GS["glass-system.css"]
DS --> AT["admin-theme.css"]
DS --> CL["cart-light.css"]
```

**Diagram sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)

**Section sources**
- [useContextHooks.js:1-8](file://biryanibox-frontend/src/context/useContextHooks.js#L1-L8)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Performance Considerations
- Code splitting: Vite manualChunks separates vendor libraries (React, framer-motion, lucide-react) and heavy pages (Dashboard, POS, Home, Auth) into dedicated chunks to improve initial load time
- Chunk size warning limit is configured to avoid oversized bundles
- Polling: OrderContext polls orders every 10 seconds for dashboard synchronization; ensure this is appropriate for your scale
- Image optimization: Use optimized images and consider lazy loading for large assets
- Avoid unnecessary re-renders: Memoize expensive computations in components and leverage React.memo where appropriate
- **Design System Optimization**: CSS variables and scoped classes minimize style recalculation; backdrop-filter effects are optimized with reduced motion support
- **Feature Optimization**: Lazy loading for AI assistant and analytics features; event-driven hooks eliminate polling overhead
- **Hook Optimization**: useSyncExternalStore for efficient state sharing across components; debounced auto-retry mechanisms

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- 401 Unauthorized: api.js clears stale tokens and dispatches a global event; AuthContext listens and resets user state. Ensure logout clears localStorage keys
- Network errors: api.js wraps fetch errors with a descriptive message; verify server URL and connectivity
- Cart sync failures: CartContext falls back to local storage if DB load fails; check permissions and token validity
- Menu fallback: OrderContext uses mock menu when backend is unavailable; confirm backend availability for live data
- **Design System Issues**: 
  - Glass effects not appearing: Ensure `.gl-scope` class is applied to parent container
  - Admin theme conflicts: Verify `.admin-shell` wrapper is present around dashboard content
  - Customer page styling: Check that `.cart-page` or `.light-page` classes are applied correctly
  - Spice picker not working: Ensure SpicePicker component is properly imported and styled
- **AI Assistant Issues**:
  - Agent creation failing: Verify owner role and available channel accounts
  - Training not indexing: Check document format and size limits
  - Playground errors: Ensure agent is created and has indexed material
- **Analytics Issues**:
  - Sync failures: Verify WhatsApp Business account connection and Meta API access
  - Missing data: Check date range coverage and Meta's 90-day retention policy
  - Currency display: Confirm Meta returns billing currency information
- **Hook Issues**:
  - Role detection failures: Use retry mechanism and check workspace membership
  - WhatsApp status not updating: Verify event listeners and connection state
  - Onboarding progress stuck: Check API signals and connection status

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [CartContext.jsx:1-156](file://biryanibox-frontend/src/context/CartContext.jsx#L1-L156)
- [OrderContext.jsx:1-290](file://biryanibox-frontend/src/context/OrderContext.jsx#L1-L290)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)

## Conclusion
The Biryani Box frontend is structured around a clean separation of concerns: routing and guards in App.jsx, global state in Context providers, and a centralized API service. The comprehensive White Glassmorphism design system provides three specialized CSS architectures for different user contexts, ensuring consistent visual language across the application. The expanded feature set includes AI assistant capabilities, analytics dashboard, enhanced authentication with workspace roles, and WhatsApp integration hooks. Tailwind CSS provides consistent theming, and Vite config optimizes bundle sizes. Following the patterns documented here, including the new design system primitives, CSS architecture, and feature modules, will help maintain consistency when adding new pages, components, and features.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Build and Styling Configuration
- Vite config defines plugins, manualChunks for code splitting, and chunk size warnings
- Tailwind config extends colors, fonts, shadows, and background gradients
- Three specialized CSS files provide context-specific theming without conflicts

**Updated** Added comprehensive design system CSS architecture documentation and support for new feature modules.

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)

### Guidelines for Adding New Pages, Components, and Features
- Add a new page:
  - Create a new file under src/pages with a default export component
  - Register a route in App.jsx within the appropriate section (public, rider, or staff)
  - Wrap staff-only routes with ProtectedRoute and specify allowedRoles
  - For design system pages, import glass-system.css and use `.gl-scope` wrapper
- Add a reusable component:
  - Place it under src/components and export a default functional component
  - Consume global state via useContextHooks (useAuth, useOrders, useCart)
  - Style with Tailwind classes following existing patterns OR use design system primitives (.gl-btn, .gl-card, etc.)
  - For admin components, wrap with `.admin-shell` class
  - For customer components, use `.cart-page` or `.light-page` classes
- Integrate with the API:
  - Add methods to the relevant module in api.js (e.g., ordersAPI, menuAPI)
  - Call these methods from context or components and handle errors consistently
- Maintain consistency:
  - Follow naming conventions and folder structure
  - Use existing hooks and contexts instead of duplicating logic
  - Keep styling aligned with the Tailwind theme OR design system primitives
  - For new features requiring spice selection, integrate SpicePicker component
  - For delivery features, use deliveryPricingAPI for dynamic pricing calculation
- **New Feature Integration**:
  - For AI assistant features, use useWorkspaceRole hook for permission checking
  - For analytics features, integrate useWhatsAppStatus for connection monitoring
  - For onboarding flows, use useOnboardingProgress for step tracking
  - Leverage new lib utilities for API integration, Supabase client, and formatting

**Updated** Added design system integration guidelines, new component patterns, and feature-specific integration instructions.

[No sources needed since this section provides general guidance]

### Design System Usage Guidelines
- **Glass System Primitives**: Use `.gl-*` classes for new components (buttons, cards, forms, tables)
- **Admin Theme**: Wrap dashboard components with `.admin-shell` class for consistent ERP styling
- **Customer Pages**: Apply `.cart-page` or `.light-page` classes to customer-facing components
- **Design Tokens**: Always use CSS variables from the design system rather than hardcoded values
- **Accessibility**: Leverage built-in focus rings, reduced motion support, and proper contrast ratios
- **Reference**: Use the `/design-system` route for live examples and testing of design primitives
- **Feature Integration**: Use appropriate hooks and utilities for new feature development

**Section sources**
- [DesignSystem.jsx:1-450](file://biryanibox-frontend/src/pages/DesignSystem.jsx#L1-L450)
- [glass-system.css:1-725](file://biryanibox-frontend/src/styles/glass-system.css#L1-L725)
- [admin-theme.css:1-377](file://biryanibox-frontend/src/styles/admin-theme.css#L1-L377)
- [cart-light.css:1-230](file://biryanibox-frontend/src/styles/cart-light.css#L1-L230)
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)

### New Hooks and Utilities Reference
- **useWorkspaceRole**: Provides workspace role detection with status tracking and retry functionality
- **useWhatsAppStatus**: Manages WhatsApp connection status with event-driven updates
- **useOnboardingProgress**: Tracks setup completion with API-driven verification
- **Lib Utilities**: Comprehensive utilities for API integration, Supabase client, spreadsheet reading, template shaping, and money formatting

**Section sources**
- [use-workspace-role.ts:1-164](file://whatsappaotms/frontend/src/hooks/use-workspace-role.ts#L1-L164)
- [use-whatsapp-status.ts:1-56](file://whatsappaotms/frontend/src/hooks/use-whatsapp-status.ts#L1-L56)
- [use-onboarding-progress.ts:1-41](file://whatsappaotms/frontend/src/hooks/use-onboarding-progress.ts#L1-L41)