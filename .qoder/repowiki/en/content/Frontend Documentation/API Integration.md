# API Integration

<cite>
**Referenced Files in This Document**
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [Login.jsx](file://biryanibox-frontend/src/pages/Login.jsx)
- [server.js](file://biryanibox-backend/server.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [menu.js](file://biryanibox-backend/routes/menu.js)
- [users.js](file://biryanibox-backend/routes/users.js)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [media-field.jsx](file://biryanibox-frontend/src/features/chatbots/components/media-field.jsx)
- [ai-assistant api.js](file://biryanibox-frontend/src/features/ai-assistant/api.js)
- [chatbots api.js](file://biryanibox-frontend/src/features/chatbots/api.js)
- [leads-pane.jsx](file://biryanibox-frontend/src/features/leads/leads-pane.jsx)
</cite>

## Update Summary
**Changes Made**
- Added comprehensive documentation for the new leadsAPI module that handles unauthenticated order booking with keepalive support
- Enhanced error handling documentation to include improved response robustness patterns and defensive programming practices
- Updated component examples to show defensive programming practices for handling malformed data from backend services
- Expanded troubleshooting guide with additional scenarios for API response validation and URL configuration issues
- Documented enhanced URL handling improvements using the joinUrl helper function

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
This document explains the API service layer that powers HTTP communication between the frontend and backend. It covers centralized client configuration, request/response handling, authentication token management, error strategies, and the service methods for authentication, menu operations, order processing, user management, and lead tracking. It also provides guidance on making API calls from components, handling loading and error states, and implementing optimistic updates.

The API layer has been enhanced with improved response robustness across multiple components, including defensive programming patterns to handle malformed data from backend services gracefully, and a new public leads API module for unauthenticated order booking with keepalive support.

## Project Structure
The integration spans a thin, centralized frontend client and a modular Express backend:
- Frontend: A single service module exposes typed helpers per domain (auth, menu, orders, users, leads, etc.). The Auth context manages tokens and user state. Login pages demonstrate usage patterns.
- Backend: An Express server mounts routes under /api/* with middleware for CORS, JSON parsing, JWT-based auth, role checks, and global error handling.

```mermaid
graph TB
subgraph "Frontend"
A["services/api.js<br/>Centralized client + joinUrl"]
B["context/AuthContext.jsx<br/>Token & user state"]
C["pages/Login.jsx<br/>Usage example"]
D["vite.config.js<br/>Build configuration"]
E["features/chatbots/components/media-field.jsx<br/>Defensive data handling"]
F["features/ai-assistant/api.js<br/>Feature-specific API wrapper"]
G["features/chatbots/api.js<br/>Chatbot API wrapper"]
H["features/leads/leads-pane.jsx<br/>Lead management UI"]
end
subgraph "Backend"
S["server.js<br/>Express app + routes mount"]
M["middleware/auth.js<br/>JWT protect/authorize/check-in"]
E["middleware/errorHandler.js<br/>Global errors"]
R1["routes/auth.js"]
R2["routes/orders.js"]
R3["routes/menu.js"]
R4["routes/users.js"]
R5["routes/leads.js"]
end
A --> S
B --> A
C --> A
D --> A
E --> A
F --> A
G --> A
H --> A
S --> R1
S --> R2
S --> R3
S --> R4
S --> R5
S --> M
S --> E
```

**Diagram sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)
- [media-field.jsx:1-162](file://biryanibox-frontend/src/features/chatbots/components/media-field.jsx#L1-L162)
- [ai-assistant api.js:1-103](file://biryanibox-frontend/src/features/ai-assistant/api.js#L1-L103)
- [chatbots api.js:1-66](file://biryanibox-frontend/src/features/chatbots/api.js#L1-L66)
- [leads-pane.jsx:1-581](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L1-L581)

**Section sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Core Components
- Centralized API client:
  - Base URL resolution with robust normalization using `joinUrl` helper function.
  - Safe localStorage accessors with error handling.
  - Header builder injecting Authorization when a token exists.
  - Global 401 interceptor that clears stale tokens and dispatches a global event.
  - Unified request wrapper that normalizes responses and errors.
- Authentication context:
  - Loads user on startup via /auth/me if a token exists.
  - Listens for global 401 to clear session.
  - Provides login/register/logout/updateUser helpers.
- Backend middleware:
  - JWT verification, optional protection for public endpoints, role checks, and check-in enforcement for staff.
  - Global error handler mapping common errors to consistent JSON.

Key responsibilities:
- Token lifecycle: store in localStorage, attach to requests, clear on 401.
- Error normalization: map status codes and server messages into a consistent shape.
- Domain services: grouped by feature (auth, menu, orders, users, cart, checkout, leads, etc.).
- **Enhanced URL handling**: robust base URL normalization and path joining to prevent doubled slashes and ensure consistent routing across different deployment environments.
- **Improved response robustness**: defensive programming patterns to handle malformed data gracefully, preventing runtime errors when receiving unexpected data structures from backend services.
- **Public API endpoints**: specialized modules like leadsAPI for unauthenticated operations with background processing support.

**Section sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [media-field.jsx:34-41](file://biryanibox-frontend/src/features/chatbots/components/media-field.jsx#L34-L41)

## Architecture Overview
The flow begins at the component or page, which calls a method from the centralized API client. The client processes URLs through the `joinUrl` helper for robust path joining, attaches headers, performs fetch, handles 401, and returns normalized data or throws an error. On the backend, Express applies CORS, parses JSON, routes to controllers, enforces auth and roles, and finally passes unhandled errors to the global handler.

```mermaid
sequenceDiagram
participant UI as "Component/Page"
participant Client as "services/api.js"
participant JoinURL as "joinUrl helper"
participant Server as "server.js"
participant AuthMW as "middleware/auth.js"
participant Route as "routes/*.js"
participant ErrMW as "middleware/errorHandler.js"
UI->>Client : call domain method (e.g., authAPI.login)
Client->>JoinURL : normalize BASE + path
JoinURL-->>Client : clean URL without doubled slashes
Client->>Server : fetch(normalized URL, headers)
Server->>AuthMW : protect/optionalProtect/authorize
AuthMW-->>Server : req.user or 401/403
Server->>Route : route handler
Route-->>Server : { success, data } or throw
Server->>ErrMW : unhandled error
ErrMW-->>Server : { success : false, message }
Server-->>Client : JSON response
Client-->>UI : data or throw normalized error
```

**Diagram sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [server.js:14-87](file://biryanibox-backend/server.js#L14-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Detailed Component Analysis

### Centralized API Client (services/api.js)
Responsibilities:
- **Enhanced URL handling**: Base URL from environment with robust normalization, safe localStorage helpers.
- **Robust joinUrl helper**: Strips trailing slashes from base URLs and ensures exactly one slash separator between base and path components.
- Header builder adds Authorization when token exists.
- Global 401 interceptor clears tokens and emits a global event.
- Unified request wrapper:
  - Wraps fetch, catches network errors.
  - Handles 401 specially for login vs other routes.
  - Returns empty data for 404 on cart endpoints.
  - Normalizes non-ok responses into errors carrying code and data.
- Domain modules:
  - authAPI, menuAPI, ingredientsAPI, ordersAPI, usersAPI, cartAPI, checkoutAPI, reservationsAPI, tablesAPI, shiftsAPI, announcementsAPI, feedbackAPI, contactAPI, notificationsAPI, cateringAPI, giftCardsAPI, addressesAPI, loyaltyAPI, leavesAPI, budgetAPI, wasteAPI, deliveryAPI, dashboardAPI, deliveryPricingAPI, **leadsAPI**.
  - Helpers normalize orders and ingredients for UI consumption.

Error strategy:
- Network failures throw a descriptive error.
- 401 clears tokens and throws a generic error; login routes surface server-provided messages.
- Non-ok responses carry machine-readable code and full payload for callers to branch logic.

Caching policy:
- No built-in caching; callers can implement cache layers around these methods.

Retry mechanism:
- Not implemented in the client; callers may add retries for idempotent GETs.

Examples of service methods:
- Authentication: login, register, sendOTP, verifyOTP, me, logout, forgotPassword, forgotPasswordOTP, resetPasswordOTP.
- Menu: getAll, getOne, create, update, toggleAvailability, updateStock, delete.
- Orders: liveOrder, getAll, getOne, create, createGuest, track, updateStatus, setEstimate, confirmOrder, rate, delete, financials, history, waiterOrders, chefOrders, getByCustomer.
- Users: getAll, getOne, create, update, updateMe, changeMyPassword, toggleStatus, delete, changePassword, getLoyalty, updateLoyalty, getCustomers, addRewardCoupon, useRewardCoupon.
- **Leads**: recordBooking - handles order booking leads without authentication, using keepalive for background processing.

```mermaid
flowchart TD
Start(["request(path, options)"]) --> NormalizeURL["Normalize URL with joinUrl"]
NormalizeURL --> BuildHeaders["Build headers with token"]
BuildHeaders --> Fetch["fetch(normalized URL)"]
Fetch --> NetOK{"Network OK?"}
NetOK --> |No| ThrowNet["Throw 'Network error'"]
NetOK --> |Yes| StatusCheck{"status === 401?"}
StatusCheck --> |Yes| ClearAuth["Clear tokens + emit 'bb:unauthorized'"]
ClearAuth --> Throw401["Throw '401'"]
StatusCheck --> |No| Cart404{"path starts with '/cart' && 404?"}
Cart404 --> |Yes| ReturnEmpty["Return { success:false, data:[], message:'Not found' }"]
Cart404 --> |No| ParseJSON["Parse JSON body"]
ParseJSON --> Ok{"res.ok?"}
Ok --> |No| NormalizeErr["Create Error with code/data/message"]
NormalizeErr --> ThrowErr["Throw normalized error"]
Ok --> |Yes| ReturnData["Return data"]
```

**Diagram sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)

**Section sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)

### New Leads API Module
The leadsAPI module provides public endpoints for recording order bookings as leads without requiring authentication. This is essential for table guests who don't have accounts but need their booking information captured.

Key features:
- **Public endpoint**: No authentication required, allowing guest ordering flows to capture lead data
- **Keepalive support**: Uses browser's keepalive feature to ensure background processing completes even if the user closes the tab
- **Non-blocking**: Records booking information asynchronously without blocking the main user flow
- **Data transformation**: Converts order line items into chatbot session notes automatically

Implementation details:
- POST `/leads/order-booking` endpoint
- Accepts booking body with customer information and order details
- Returns immediately while processing continues in background
- Integrates with WhatsApp automation system for follow-up communications

```mermaid
flowchart TD
A["Guest completes order"] --> B["Call leadsAPI.recordBooking()"]
B --> C["POST /leads/order-booking with keepalive"]
C --> D["Server stores lead data"]
D --> E["Convert order lines to chatbot session note"]
E --> F["Background processing continues"]
F --> G["WhatsApp automation integration"]
```

**Diagram sources**
- [api.js:191-204](file://biryanibox-frontend/src/services/api.js#L191-L204)

**Section sources**
- [api.js:191-204](file://biryanibox-frontend/src/services/api.js#L191-L204)

### Enhanced URL Handling Implementation
The `joinUrl` helper function provides robust URL construction that prevents common deployment issues:

- **Base URL normalization**: Strips trailing slashes from `VITE_API_URL` environment variable and trims whitespace
- **Path validation**: Ensures exactly one slash separator between base URL and path components
- **Fallback handling**: Defaults to `http://localhost:5000/api` if no environment variable is set
- **API segment detection**: Automatically adds `/api` segment if missing from base URL using regex pattern matching

This enhancement prevents doubled path prefixes like `https://host//api/...` and improves reliability across different deployment environments where `VITE_API_URL` environment variables may be configured inconsistently.

**Section sources**
- [api.js:1-8](file://biryanibox-frontend/src/services/api.js#L1-L8)

### Improved Response Robustness Patterns
Components now implement defensive programming practices to handle malformed data from backend services:

- **Type validation**: Using `Array.isArray()` checks before filtering arrays to prevent runtime errors
- **Graceful degradation**: Treating invalid data shapes as empty arrays instead of crashing
- **Safe property access**: Using optional chaining and null checks for nested properties
- **Error boundaries**: Catching and logging errors while maintaining application stability

Example implementation in media-field component:
```javascript
const usable = (Array.isArray(library) ? library : []).filter((asset) => (
  pictures
    ? asset.kind === 'image'
    : asset.kind === 'video' || (asset.kind === 'document' && /pdf$/i.test(asset.mime || ''))
));
```

This pattern ensures that even if the backend returns malformed data (like a string instead of an array), the component degrades gracefully rather than throwing exceptions.

Additional defensive patterns are used throughout the codebase:
- OrderContext uses `Array.isArray(res.data) ? res.data : []` for order data validation
- Chatbots API validates library data with `Array.isArray(value) ? value : []`
- Leads pane validates incoming data with `Array.isArray(next) ? next : []`
- Cart page validates restore items with `Array.isArray(data?.restore_items) ? data.restore_items : []`

**Section sources**
- [media-field.jsx:34-41](file://biryanibox-frontend/src/features/chatbots/components/media-field.jsx#L34-L41)
- [chatbots api.js:21-27](file://biryanibox-frontend/src/features/chatbots/api.js#L21-L27)
- [leads-pane.jsx:140-154](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L140-L154)

### Feature-Specific API Wrappers
The AI assistant and chatbots features use dedicated API wrapper files that provide feature-specific functionality:

**AI Assistant API Wrapper** (`features/ai-assistant/api.js`):
- Wraps whatsappAutomationAPI.ai methods with feature-specific logic
- Provides error reading utilities with fallback messages
- Handles state management for assistant settings and sources
- Includes utility functions for fetching runs with pagination

**Chatbots API Wrapper** (`features/chatbots/api.js`):
- Wraps whatsappAutomationAPI.bots methods with feature-specific logic
- Provides defensive data handling for media libraries
- Includes greeting and settings management utilities
- Implements error reading with contextual fallback messages

These wrappers demonstrate the pattern of creating feature-specific abstractions over the centralized API client while maintaining defensive programming practices.

**Section sources**
- [ai-assistant api.js:1-103](file://biryanibox-frontend/src/features/ai-assistant/api.js#L1-L103)
- [chatbots api.js:1-66](file://biryanibox-frontend/src/features/chatbots/api.js#L1-L66)

### Authentication Context (context/AuthContext.jsx)
Responsibilities:
- Initialize user from localStorage and validate via /auth/me.
- Listen for global 401 to clear state.
- Provide login/register/logout/updateUser.
- Commit login only after role validation in the calling page.

Token management:
- Stores token and user in localStorage.
- Clears on logout or 401.

Usage pattern:
- Pages call login() first without persisting state, then commitLogin() after verifying role permissions.

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### Login Page (pages/Login.jsx)
Demonstrates:
- Calling login() to verify credentials without touching state.
- Validating returned role against selected tab.
- Committing login only when role matches.
- Forgot password OTP flow using authAPI.forgotPasswordOTP and resetPasswordOTP.

**Section sources**
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)

### Backend Middleware (auth.js, errorHandler.js)
- JWT verification and extraction.
- Optional protection for public endpoints (guest ordering).
- Role-based authorization.
- Check-in enforcement for staff roles.
- Global error handler mapping CastError, duplicate key, and validation errors to consistent JSON.

**Section sources**
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

### Routes: Auth (routes/auth.js)
Endpoints:
- POST /send-otp, POST /verify-otp, POST /register, POST /login, POST /logout, GET /me, POST /refresh, POST /forgot-password, POST /reset-password, POST /forgot-password-otp, POST /reset-password-otp.

Behavior:
- Validates inputs, manages OTP lifecycles, signs tokens, and returns consistent payloads.
- Uses Resend or SMTP for email delivery with graceful fallbacks.

**Section sources**
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)

### Routes: Orders (routes/orders.js)
Highlights:
- Complex permission rules and status transitions.
- Public tracker endpoint for guest orders.
- Order creation validates items, computes totals, deducts inventory, notifies staff, and sets table status.
- Financials, history, live tracking, and role-scoped lists.

**Section sources**
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)

### Routes: Menu (routes/menu.js)
Highlights:
- Whitelisted fields for Prisma safety.
- CRUD plus availability and stock toggles.
- Protected by JWT and role checks.

**Section sources**
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)

### Routes: Users (routes/users.js)
Highlights:
- Field whitelisting and coercion for dates/numbers.
- Role-scoped visibility and mutation permissions.
- Password change endpoints and loyalty adjustments.

**Section sources**
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

## Dependency Analysis
- Frontend dependencies:
  - api.js is consumed by contexts and pages.
  - AuthContext depends on api.authAPI.
  - Login page uses both AuthContext and api.authAPI.
  - Media-field component demonstrates defensive data handling patterns.
  - Feature-specific API wrappers (ai-assistant, chatbots) depend on centralized api.js.
  - Leads pane uses defensive programming patterns for data validation.
- Backend dependencies:
  - server.js mounts all route modules and middleware.
  - Routes depend on middleware/auth.js for JWT and role checks.
  - Global error handler centralizes error formatting.

```mermaid
graph LR
A["api.js"] --> B["AuthContext.jsx"]
A --> C["Login.jsx"]
A --> D["media-field.jsx"]
A --> E["ai-assistant/api.js"]
A --> F["chatbots/api.js"]
A --> G["leads-pane.jsx"]
H["server.js"] --> I["routes/auth.js"]
H --> J["routes/orders.js"]
H --> K["routes/menu.js"]
H --> L["routes/users.js"]
H --> M["routes/leads.js"]
H --> N["middleware/auth.js"]
H --> O["middleware/errorHandler.js"]
P["vite.config.js"] --> A
```

**Diagram sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [Login.jsx:1-276](file://biryanibox-frontend/src/pages/Login.jsx#L1-L276)
- [media-field.jsx:1-162](file://biryanibox-frontend/src/features/chatbots/components/media-field.jsx#L1-L162)
- [ai-assistant api.js:1-103](file://biryanibox-frontend/src/features/ai-assistant/api.js#L1-L103)
- [chatbots api.js:1-66](file://biryanibox-frontend/src/features/chatbots/api.js#L1-L66)
- [leads-pane.jsx:1-581](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L1-L581)
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [auth.js:1-599](file://biryanibox-backend/routes/auth.js#L1-L599)
- [orders.js:1-800](file://biryanibox-backend/routes/orders.js#L1-L800)
- [menu.js:1-120](file://biryanibox-backend/routes/menu.js#L1-L120)
- [users.js:1-307](file://biryanibox-backend/routes/users.js#L1-L307)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Performance Considerations
- No automatic retry or caching in the client; consider adding retries for idempotent GETs and a simple in-memory or localStorage cache for read-only endpoints like menu.
- Batch operations are used on the backend (e.g., batch item lookup during order creation), reducing round-trips.
- Avoid unnecessary re-fetches by leveraging context state and local UI state before committing mutations.
- **Enhanced URL processing**: The `joinUrl` helper performs string manipulation once per request, minimizing overhead while ensuring reliable URL construction.
- **Background processing**: The leadsAPI uses keepalive to offload processing to the background, improving perceived performance for users.
- **Defensive programming**: Type checking and validation patterns add minimal overhead while preventing expensive error recovery scenarios.
- **Feature-specific wrappers**: Dedicated API wrappers reduce redundant error handling and data validation logic across components.

## Troubleshooting Guide
Common issues and resolutions:
- **URL Configuration Issues**:
  - Symptom: Requests fail with 404 errors despite correct backend setup.
  - Cause: Inconsistent `VITE_API_URL` configuration with trailing slashes, whitespace, or missing `/api` segment.
  - Action: The enhanced `joinUrl` helper automatically normalizes URLs, but ensure your environment variable is set correctly. Common formats: `https://api.example.com`, `https://api.example.com/`, `https://api.example.com/api`. The system will handle variations like ` https://api.example.com/ ` (with spaces) and convert them to proper URLs.
- Network errors:
  - Symptom: "Network error — is the server running?"
  - Action: Ensure backend is reachable and CORS allows the origin.
- 401 Unauthorized:
  - Behavior: Tokens cleared globally; login flows show server-provided messages.
  - Action: Re-authenticate; ensure JWT_SECRET and token expiry are configured correctly.
- 404 on cart endpoints:
  - Behavior: Silently returns empty data to avoid crashes.
  - Action: Validate cart contents before checkout.
- Validation and duplicate-key errors:
  - Backend maps to 400 with descriptive messages.
  - Action: Show field-level errors to users.
- **Malformed Data Handling**:
  - Symptom: Runtime errors when components receive unexpected data types from backend.
  - Cause: Backend services returning inconsistent data structures (e.g., string instead of array).
  - Action: Implement defensive programming patterns like `Array.isArray()` checks before filtering. Components should degrade gracefully rather than crash.
- **Lead Recording Failures**:
  - Symptom: Order bookings not appearing in lead tracking system.
  - Cause: Background processing failures or network timeouts.
  - Action: Check browser console for keepalive errors; verify backend lead processing is running; implement retry logic for critical operations.
- **Feature API Wrapper Issues**:
  - Symptom: AI assistant or chatbot features not responding properly.
  - Cause: Improper error handling in feature-specific API wrappers.
  - Action: Use the provided `readError` utilities and ensure defensive data validation patterns are implemented.

Error response format:
- Success: { success: true, data: ... } or { success: true, message: ... }
- Failure: { success: false, message: ..., code?: string, data?: any }

Status code handling:
- 401: Clear tokens, throw generic error; login routes surface message.
- 404: For cart, return empty data; otherwise throw normalized error.
- 403: Role or check-in required; propagate message to UI.
- 5xx: Global error handler formats to consistent JSON.

Recovery patterns:
- Use try/catch around API calls to display user-friendly messages.
- For optimistic updates, revert local state on error and prompt retry.
- **Defensive data handling**: Always validate data types before processing, especially when dealing with external API responses.
- **Graceful degradation**: Components should handle malformed data by showing fallback UI rather than crashing.
- **Feature isolation**: Use feature-specific API wrappers to contain error handling and maintain separation of concerns.

**Section sources**
- [api.js:1-798](file://biryanibox-frontend/src/services/api.js#L1-L798)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [media-field.jsx:34-41](file://biryanibox-frontend/src/features/chatbots/components/media-field.jsx#L34-L41)
- [ai-assistant api.js:99-103](file://biryanibox-frontend/src/features/ai-assistant/api.js#L99-L103)
- [chatbots api.js:62-66](file://biryanibox-frontend/src/features/chatbots/api.js#L62-L66)

## Conclusion
The API service layer provides a clean, centralized client with robust error handling, token management, enhanced URL processing capabilities, and improved response robustness. The backend enforces security through JWT, role checks, and check-in requirements, while returning consistent error shapes. Components should handle loading and error states, implement optimistic updates with rollback on failure, and use defensive programming patterns to handle malformed data gracefully.

For production deployments, consider adding retries and caching where appropriate to improve resilience and performance. The new leadsAPI module enables seamless integration with the WhatsApp automation system for capturing order bookings without requiring user authentication, while the enhanced response robustness patterns ensure the application remains stable even when receiving unexpected data structures from backend services.

The combination of robust URL handling, defensive programming practices, comprehensive error handling, and feature-specific API wrappers creates a resilient API integration layer that can handle various deployment scenarios and data inconsistencies gracefully. The enhanced architecture supports both authenticated and unauthenticated workflows while maintaining consistent error handling and data validation patterns throughout the application.