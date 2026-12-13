# Customer Authentication

<cite>
**Referenced Files in This Document**
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [userService.js](file://biryanibox-backend/services/userService.js)
- [auth middleware](file://biryanibox-backend/middleware/auth.js)
</cite>

## Update Summary
**Changes Made**
- Removed all documentation related to customer registration functionality from the authentication page
- Updated component analysis to reflect single-purpose sign-in and forgot password interface
- Removed references to registration form UI, OTP verification for registration, role selection dropdown, and related state variables/handlers
- Updated architecture diagrams to show current authentication flow without registration steps
- Simplified validation documentation to focus on email/password validation only
- Updated troubleshooting guide to remove registration-specific issues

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
This document explains the Customer Authentication page and its focused authentication flow. The component now provides a streamlined interface exclusively for sign-in and password recovery features:
- Single-purpose interface for email/password sign-in with Google authentication support
- Forgot password functionality with OTP-based verification
- Form validation for email addresses and passwords
- Backend authentication endpoints, JWT token handling, and session management
- Role-based access control and redirect logic after successful authentication
- Protected route behavior
- Security practices including password hashing, OTP expiration, and secure session handling

## Project Structure
The authentication feature spans a React frontend component, an API client layer, a global authentication context, protected routing, and backend routes plus middleware.

```mermaid
graph TB
subgraph "Frontend"
CA["CustomerAuth.jsx"]
AC["AuthContext.jsx"]
PR["ProtectedRoute.jsx"]
API["services/api.js"]
end
subgraph "Backend"
AR["routes/auth.js"]
UM["middleware/auth.js"]
US["services/userService.js"]
end
CA --> API
AC --> API
PR --> AC
API --> AR
AR --> US
AR --> UM
```

**Diagram sources**
- [CustomerAuth.jsx:1-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L398)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [api.js:1-460](file://biryanibox-frontend/src/services/api.js#L1-L460)
- [auth.js:1-678](file://biryanibox-backend/routes/auth.js#L1-L678)
- [auth middleware:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

**Section sources**
- [CustomerAuth.jsx:1-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L398)
- [api.js:1-460](file://biryanibox-frontend/src/services/api.js#L1-L460)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [auth.js:1-678](file://biryanibox-backend/routes/auth.js#L1-L678)
- [auth middleware:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

## Core Components
- **CustomerAuth.jsx**: Focused sign-in interface with Google authentication, forgot password panel, and form validation. No longer includes registration functionality.
- **api.js**: HTTP client with Bearer token injection, 401 handling, and auth endpoint wrappers including login, Google sign-in, and forgot/reset flows.
- **AuthContext.jsx**: Global user state, login/logout, token persistence, and initial session verification via `/auth/me`.
- **ProtectedRoute.jsx**: Guards routes by authentication and role; prevents redirect loops and redirects riders appropriately.
- **Backend auth.js**: Endpoints for login, Google authentication, forgot/reset flows, refresh, and profile retrieval. Registration endpoints remain available but are not used by the customer auth page.
- **userService.js**: Password hashing, matching, OTP generation, name normalization, and JWT signing.
- **Middleware auth.js**: Token extraction, JWT verification, role authorization, and check-in enforcement.

**Section sources**
- [CustomerAuth.jsx:1-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L398)
- [api.js:1-460](file://biryanibox-frontend/src/services/api.js#L1-L460)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [auth.js:1-678](file://biryanibox-backend/routes/auth.js#L1-L678)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)
- [auth middleware:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Architecture Overview
The authentication flow combines frontend validation, API calls, server-side checks, and JWT-based sessions. The customer authentication page now focuses exclusively on sign-in and password recovery operations.

```mermaid
sequenceDiagram
participant U as "User"
participant CA as "CustomerAuth.jsx"
participant API as "api.js"
participant BE as "auth.js"
participant US as "userService.js"
participant MW as "middleware/auth.js"
U->>CA : Enter credentials or use Google
CA->>API : POST /auth/login or /auth/google
API->>BE : Forward request with credentials
BE->>US : matchPassword / signToken
BE-->>API : { success, token?, user? }
API-->>CA : Response payload
CA->>CA : Validate, show errors, update UI
CA->>API : POST /auth/forgot-password-otp (forgot password)
API->>BE : Generate OTP, send email
BE-->>API : { success }
API-->>CA : Success
CA->>API : POST /auth/reset-password-otp
API->>BE : Verify OTP, reset password
BE-->>API : { success }
API-->>CA : Success
CA->>API : POST /auth/me (initial session check)
API->>MW : protect() verifies JWT
MW-->>API : req.user
API-->>CA : User profile
CA->>CA : commitLogin(), set localStorage, redirect
```

**Diagram sources**
- [CustomerAuth.jsx:86-203](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L86-L203)
- [api.js:72-89](file://biryanibox-frontend/src/services/api.js#L72-L89)
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:610-675](file://biryanibox-backend/routes/auth.js#L610-L675)
- [userService.js:12-76](file://biryanibox-backend/services/userService.js#L12-L76)
- [auth middleware:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)

## Detailed Component Analysis

### CustomerAuth.jsx: Sign-In Interface and Validation
**Updated** - Component now focuses exclusively on sign-in and forgot password functionality.

- **Sign In**: Validates email and password presence, supports both traditional email/password and Google authentication, calls login, and commits session on success.
- **Google Authentication**: Integrates Google Identity Services for one-click sign-in with automatic credential verification.
- **Forgot Password**: Two-step process using OTP verification:
  - Step 1 sends OTP to registered email
  - Step 2 validates OTP, new password length, and confirmation match before resetting
- **Redirect logic** maps roles to appropriate destinations:
  - Rider/delivery → rider portal
  - Owner/manager/waiter/chef → dashboard
  - Others → home

```mermaid
flowchart TD
Start(["Form Submit"]) --> Mode{"Authentication Method"}
Mode --> |Email/Password| SignIn["Validate email & password"]
Mode --> |Google| GoogleAuth["Call /auth/google"]
SignIn --> CallLogin["Call /auth/login"]
CallLogin --> LoginOK{"Success?"}
LoginOK --> |Yes| Commit["commitLogin(user, token)<br/>redirectByRole(role)"]
LoginOK --> |No| ShowErr["Show error message"]
GoogleAuth --> GoogleOK{"Success?"}
GoogleOK --> |Yes| Commit
GoogleOK --> |No| ShowErr
Commit --> End(["Navigate by role"])
ShowErr --> End
```

**Diagram sources**
- [CustomerAuth.jsx:86-203](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L86-L203)

**Section sources**
- [CustomerAuth.jsx:52-203](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L52-L203)
- [CustomerAuth.jsx:205-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L205-L398)

### API Client: Token Injection and Error Handling
- Adds `Authorization: Bearer <token>` when a token exists in localStorage.
- On 401:
  - For login routes, throws the server's message so the UI can display it.
  - For other routes, clears stored tokens and dispatches a global unauthorized event.
- Wraps auth endpoints for login, Google sign-in, forgot/reset flows, profile, and logout.

```mermaid
flowchart TD
Req(["Request"]) --> AddHeader["Attach Bearer token if present"]
AddHeader --> Fetch["fetch(BASE + path)"]
Fetch --> Status{"Status"}
Status --> |401| LoginPath{"Is login path?"}
LoginPath --> |Yes| ThrowMsg["Throw server message"]
LoginPath --> |No| Clear["Clear bb_token & bb_user<br/>Dispatch 'bb:unauthorized'"]
Clear --> Throw401["Throw '401'"]
Status --> |Other| Parse["Parse JSON"]
Parse --> Ok{"res.ok?"}
Ok --> |No| Err["Throw Error with code/data"]
Ok --> |Yes| Return["Return data"]
```

**Diagram sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [api.js:72-89](file://biryanibox-frontend/src/services/api.js#L72-L89)

**Section sources**
- [api.js:1-69](file://biryanibox-frontend/src/services/api.js#L1-L69)
- [api.js:72-89](file://biryanibox-frontend/src/services/api.js#L72-L89)

### AuthContext: Session Management and State Normalization
- Initializes user from localStorage and verifies session by calling `/auth/me`.
- Listens for global `bb:unauthorized` event to clear state on expired/invalid tokens.
- `login()` returns `{ success, user, token }` without background `/me` call to avoid race conditions.
- `commitLogin()` persists token and user, updates state, and dispatches `bb:login`.
- `logout()` calls server and clears local storage.

```mermaid
classDiagram
class AuthContext {
+user
+loading
+error
+authReady
+login(emailOrRole, password)
+commitLogin(user, token)
+logout()
+updateUser(updates)
}
```

**Diagram sources**
- [AuthContext.jsx:5-149](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L149)

**Section sources**
- [AuthContext.jsx:5-149](file://biryanibox-frontend/src/context/AuthContext.jsx#L5-L149)

### ProtectedRoute: Guarding Routes and Redirect Logic
- Waits for `authReady` to prevent flash redirects during initial session verification.
- Redirects unauthenticated users to `/auth`.
- Redirects riders away from staff-only pages to `/rider`.
- If allowedRoles are provided and user role is not allowed, navigates to home or `/auth` depending on role.

```mermaid
flowchart TD
CheckReady{"authReady?"}
CheckReady --> |No| Loading["Show verifying session"]
CheckReady --> |Yes| HasUser{"Has user?"}
HasUser --> |No| ToAuth["Navigate to /auth"]
HasUser --> |Yes| IsRider{"Role is delivery/rider?"}
IsRider --> |Yes| ToRider["Navigate to /rider"]
IsRider --> |No| Allowed{"allowedRoles includes role?"}
Allowed --> |No| ToHomeOrAuth["Navigate to '/' or '/auth'"]
Allowed --> |Yes| Render["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Backend Authentication: Endpoints, Validation, and Security
**Updated** - Focus on authentication endpoints used by the customer auth page.

- **Login**: `/auth/login` normalizes email, matches password, enforces verification, active status, and approval flags, then issues JWT.
- **Google Authentication**: `/auth/google` verifies Google ID tokens and creates/signs in users automatically.
- **Password Recovery**: 
  - `/auth/forgot-password-otp`: Emits hashed reset token and link via OTP
  - `/auth/reset-password-otp`: Validates token and expiry, hashes new password
- **Profile and Session**:
  - `/auth/me`: Returns sanitized user data
  - `/auth/refresh`: Reissues token for active/approved users
  - `/auth/logout`: Handles logout requests

```mermaid
flowchart TD
A["POST /auth/login"] --> VL["Normalize email<br/>Find user"]
VL --> ML["matchPassword"]
ML --> S1{"Verified, active, approved?"}
S1 --> |Yes| TL["signToken(user)"]
TL --> RL["{ token, user }"]
S1 --> |No| RE["401/403 error"]
B["POST /auth/google"] --> GV["Verify Google ID token"]
GV --> GU["Get user profile"]
GU --> CU{"User exists?"}
CU --> |Yes| SL["Sign in existing user"]
CU --> |No| NU["Create customer account"]
SL --> GL["Issue JWT"]
NU --> GL
GL --> R2["{ token, user }"]
C["POST /auth/forgot-password-otp"] --> CE["Check email exists"]
CE --> GO["Generate OTP<br/>Send email"]
GO --> RC["{ success }"]
D["POST /auth/reset-password-otp"] --> DV["Validate email, OTP, password"]
DV --> RV["Reset password<br/>Mark verified"]
RV --> RS["{ success }"]
```

**Diagram sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [auth.js:610-675](file://biryanibox-backend/routes/auth.js#L610-L675)

**Section sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [auth.js:610-675](file://biryanibox-backend/routes/auth.js#L610-L675)

### Password Storage and Comparison
- Passwords are hashed using bcrypt with salt rounds configured in the service layer.
- Matching handles malformed hashes gracefully to avoid 500 errors.

```mermaid
flowchart TD
Input["Plain password"] --> Hash["bcrypt.genSalt + bcrypt.hash"]
Store["Store hash in DB"]
Compare["bcrypt.compare(plain, hash)"]
Compare --> Result{"Match?"}
Result --> |Yes| Allow["Allow login"]
Result --> |No| Deny["Deny login"]
```

**Diagram sources**
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)

**Section sources**
- [userService.js:12-30](file://biryanibox-backend/services/userService.js#L12-L30)

### JWT Handling and Session Management
- Tokens include user id and role, signed with environment secret and expiration.
- Middleware extracts Bearer token, verifies signature, resolves user from database, and attaches sanitized user to request.
- Frontend injects token into requests and clears state on 401.

```mermaid
sequenceDiagram
participant FE as "Frontend api.js"
participant BE as "auth middleware"
participant DB as "Database"
FE->>BE : Request with Authorization : Bearer <token>
BE->>BE : jwt.verify(token)
BE->>DB : Find user by decoded id
DB-->>BE : User record
BE-->>FE : Next handler with req.user
```

**Diagram sources**
- [auth middleware:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)

**Section sources**
- [auth middleware:16-35](file://biryanibox-backend/middleware/auth.js#L16-L35)
- [userService.js:69-76](file://biryanibox-backend/services/userService.js#L69-L76)
- [api.js:10-16](file://biryanibox-frontend/src/services/api.js#L10-L16)

### Role-Based Access Control and Redirects
- Frontend redirectByRole maps roles to routes:
  - Rider/delivery → `/rider`
  - Owner/manager/waiter/chef → `/dashboard`
  - Others → `/`
- ProtectedRoute enforces allowedRoles and prevents redirect loops.

```mermaid
flowchart TD
Role{"User role"} --> |delivery|rider["/rider"]
Role --> |owner| dash["/dashboard"]
Role --> |manager| dash
Role --> |waiter| dash
Role --> |chef| dash
Role --> |customer| home["/"]
```

**Diagram sources**
- [CustomerAuth.jsx:76-84](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L76-L84)
- [ProtectedRoute.jsx:24-33](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L24-L33)

**Section sources**
- [CustomerAuth.jsx:76-84](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L76-L84)
- [ProtectedRoute.jsx:24-33](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L24-L33)

## Dependency Analysis
- CustomerAuth depends on:
  - useAuth hook from AuthContext
  - authAPI from services/api.js
  - React Router navigate
- AuthContext depends on:
  - authAPI for login/me/logout
  - LocalStorage for token and user persistence
- ProtectedRoute depends on:
  - useAuth for user and authReady
- Backend auth.js depends on:
  - userService for hashing, OTP, and JWT
  - Prisma for user queries
  - Nodemailer/Resend for OTP emails
  - Middleware for JWT verification

```mermaid
graph LR
CA["CustomerAuth.jsx"] --> AC["AuthContext.jsx"]
CA --> API["api.js"]
AC --> API
PR["ProtectedRoute.jsx"] --> AC
API --> AR["auth.js"]
AR --> US["userService.js"]
AR --> MW["middleware/auth.js"]
```

**Diagram sources**
- [CustomerAuth.jsx:1-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L398)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [api.js:1-460](file://biryanibox-frontend/src/services/api.js#L1-L460)
- [auth.js:1-678](file://biryanibox-backend/routes/auth.js#L1-L678)
- [auth middleware:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

**Section sources**
- [CustomerAuth.jsx:1-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L398)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [api.js:1-460](file://biryanibox-frontend/src/services/api.js#L1-L460)
- [auth.js:1-678](file://biryanibox-backend/routes/auth.js#L1-L678)
- [auth middleware:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [userService.js:1-85](file://biryanibox-backend/services/userService.js#L1-L85)

## Performance Considerations
- Avoid unnecessary network calls:
  - Login returns full user data; do not trigger a concurrent `/auth/me` that races with UI state.
- Use minimal payloads for authentication endpoints; only required fields should be sent.
- Prefer client-side validation for immediate feedback; keep server-side validation authoritative.
- Keep token refresh lightweight; reissue only when needed.
- Google authentication loads script on demand to improve initial page load performance.

## Troubleshooting Guide
Common issues and resolutions:
- Invalid credentials:
  - Ensure email is trimmed and normalized; backend rejects empty or invalid formats.
  - Confirm password meets minimum length and matches stored hash.
- Google sign-in failures:
  - Check VITE_GOOGLE_CLIENT_ID configuration in frontend environment.
  - Verify GOOGLE_CLIENT_ID is set on the backend server.
  - Ensure Google Identity Services script loads successfully.
- OTP failures:
  - OTP must be entered within 10 minutes; expired codes require a new request.
  - Safe comparison prevents timing attacks; ensure exact input.
- Email delivery:
  - Resend requires a verified domain; SMTP fallback is used when configured.
  - In production without providers, an error is thrown; configure RESEND_API_KEY or SMTP_* variables.
- Token expiration:
  - 401 responses clear stored tokens and dispatch unauthorized event; re-authenticate.
- Role mismatches:
  - Riders are redirected to `/rider`; customers go to home.

**Section sources**
- [auth.js:383-422](file://biryanibox-backend/routes/auth.js#L383-L422)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [auth.js:610-675](file://biryanibox-backend/routes/auth.js#L610-L675)
- [api.js:18-69](file://biryanibox-frontend/src/services/api.js#L18-L69)
- [CustomerAuth.jsx:86-203](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L86-L203)

## Conclusion
The Customer Authentication page provides a streamlined, single-purpose interface focused exclusively on sign-in and password recovery functionality. The removal of registration features has simplified the user experience while maintaining robust security through email/password validation, Google authentication integration, and OTP-based password recovery. The backend continues to enforce role restrictions and duplicate detection where applicable, while JWT tokens enable secure, stateless sessions. Protected routes enforce access control and prevent redirect loops. Following the security best practices outlined here ensures safe credential storage, resilient session management, and reliable error handling across the authentication flow.