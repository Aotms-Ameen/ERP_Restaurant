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
</cite>

## Update Summary
**Changes Made**
- Enhanced URL handling section to document the new `joinUrl` helper function and sophisticated base URL normalization
- Updated architecture diagram to show URL processing flow with the joinUrl helper
- Added detailed troubleshooting guidance for environment variable configuration issues
- Expanded error handling documentation to include URL-related failures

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
This document explains the API service layer that powers HTTP communication between the frontend and backend. It covers centralized client configuration, request/response handling, authentication token management, error strategies, and the service methods for authentication, menu operations, order processing, and user management. It also provides guidance on making API calls from components, handling loading and error states, and implementing optimistic updates.

**Updated** Enhanced URL handling with robust base URL normalization using the `joinUrl` helper function to prevent deployment configuration issues and ensure consistent routing across different environments.

## Project Structure
The integration spans a thin, centralized frontend client and a modular Express backend:
- Frontend: A single service module exposes typed helpers per domain (auth, menu, orders, users, etc.). The Auth context manages tokens and user state. Login pages demonstrate usage patterns.
- Backend: An Express server mounts routes under /api/* with middleware for CORS, JSON parsing, JWT-based auth, role checks, and global error handling.

```mermaid
graph TB
subgraph "Frontend"
A["services/api.js<br/>Centralized client + joinUrl"]
B["context/AuthContext.jsx<br/>Token & user state"]
C["pages/Login.jsx<br/>Usage example"]
D["vite.config.js<br/>Build configuration"]
end
subgraph "Backend"
S["server.js<br/>Express app + routes mount"]
M["middleware/auth.js<br/>JWT protect/authorize/check-in"]
E["middleware/errorHandler.js<br/>Global errors"]
R1["routes/auth.js"]
R2["routes/orders.js"]
R3["routes/menu.js"]
R4["routes/users.js"]
end
A --> S
B --> A
C --> A
D --> A
S --> R1
S --> R2
S --> R3
S --> R4
S --> M
S --> E
```

**Diagram sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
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

**Section sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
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
  - JWT verification, optional protection for public endpoints, role authorization, and check-in enforcement for staff.
  - Global error handler mapping common errors to consistent JSON.

Key responsibilities:
- Token lifecycle: store in localStorage, attach to requests, clear on 401.
- Error normalization: map status codes and server messages into a consistent shape.
- Domain services: grouped by feature (auth, menu, orders, users, cart, checkout, etc.).
- **Enhanced URL handling**: robust base URL normalization and path joining to prevent doubled slashes and ensure consistent routing across different deployment environments.

**Section sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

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
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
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
  - authAPI, menuAPI, ingredientsAPI, ordersAPI, usersAPI, cartAPI, checkoutAPI, reservationsAPI, tablesAPI, shiftsAPI, announcementsAPI, feedbackAPI, contactAPI, notificationsAPI, cateringAPI, giftCardsAPI, addressesAPI, loyaltyAPI, leavesAPI, budgetAPI, wasteAPI, deliveryAPI, dashboardAPI, deliveryPricingAPI.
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
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)

**Section sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
- [api.js:80-166](file://biryanibox-frontend/src/services/api.js#L80-L166)
- [api.js:168-353](file://biryanibox-frontend/src/services/api.js#L168-L353)
- [api.js:355-578](file://biryanibox-frontend/src/services/api.js#L355-L578)

### Enhanced URL Handling Implementation
The `joinUrl` helper function provides robust URL construction that prevents common deployment issues:

- **Base URL normalization**: Strips trailing slashes from `VITE_API_URL` environment variable and trims whitespace
- **Path validation**: Ensures exactly one slash separator between base URL and path components
- **Fallback handling**: Defaults to `http://localhost:5000/api` if no environment variable is set
- **API segment detection**: Automatically adds `/api` segment if missing from base URL using regex pattern matching

This enhancement prevents doubled path prefixes like `https://host//api/...` and improves reliability across different deployment environments where `VITE_API_URL` environment variables may be configured inconsistently. The implementation includes:

1. **Whitespace trimming**: Removes leading/trailing spaces from environment variables
2. **Trailing slash removal**: Eliminates multiple trailing slashes from base URLs  
3. **API segment enforcement**: Ensures the `/api` prefix is present in the final URL
4. **Single slash joining**: Guarantees proper URL construction with exactly one separator

**Section sources**
- [api.js:1-8](file://biryanibox-frontend/src/services/api.js#L1-L8)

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
- Backend dependencies:
  - server.js mounts all route modules and middleware.
  - Routes depend on middleware/auth.js for JWT and role checks.
  - Global error handler centralizes error formatting.

```mermaid
graph LR
A["api.js"] --> B["AuthContext.jsx"]
A --> C["Login.jsx"]
D["server.js"] --> E["routes/auth.js"]
D --> F["routes/orders.js"]
D --> G["routes/menu.js"]
D --> H["routes/users.js"]
D --> I["middleware/auth.js"]
D --> J["middleware/errorHandler.js"]
K["vite.config.js"] --> A
```

**Diagram sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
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

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)

## Performance Considerations
- No automatic retry or caching in the client; consider adding retries for idempotent GETs and a simple in-memory or localStorage cache for read-only endpoints like menu.
- Batch operations are used on the backend (e.g., batch item lookup during order creation), reducing round-trips.
- Avoid unnecessary re-fetches by leveraging context state and local UI state before committing mutations.
- **Enhanced URL processing**: The `joinUrl` helper performs string manipulation once per request, minimizing overhead while ensuring reliable URL construction. The normalization process includes efficient regex operations and string trimming that have negligible performance impact.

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

**Section sources**
- [api.js:1-78](file://biryanibox-frontend/src/services/api.js#L1-L78)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Conclusion
The API service layer provides a clean, centralized client with robust error handling, token management, and enhanced URL processing capabilities. The backend enforces security through JWT, role checks, and check-in requirements, while returning consistent error shapes. Components should handle loading and error states, and implement optimistic updates with rollback on failure. For production, consider adding retries and caching where appropriate to improve resilience and performance.

**Updated** The enhanced URL handling with the `joinUrl` helper function ensures reliable API communication across different deployment environments, preventing common configuration issues that could cause authentication failures and routing problems. The sophisticated normalization process handles whitespace trimming, trailing slash removal, and API segment detection to provide consistent behavior regardless of how environment variables are configured.