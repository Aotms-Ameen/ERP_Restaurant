# Google Sign-In Integration

<cite>
**Referenced Files in This Document**
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [CustomerAuth.jsx](file://biryanibox-frontend/src/pages/CustomerAuth.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [auth.js](file://biryanibox-backend/middleware/auth.js)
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
This document explains the end-to-end Google Sign-In integration for Biryani Box. It covers how the frontend loads Google Identity Services, obtains a signed ID token, and exchanges it with the backend. The backend verifies the token via Google’s tokeninfo endpoint, creates or signs in a user, and returns a JWT session that the rest of the application consumes uniformly.

## Project Structure
The integration spans two packages:
- Frontend (React + Vite): UI for Google sign-in, script loading, and session handling.
- Backend (Express + Prisma): Token verification, user lookup/creation, and JWT issuance.

```mermaid
graph TB
subgraph "Frontend"
FUI["CustomerAuth.jsx<br/>Google button & popup"]
FCTX["AuthContext.jsx<br/>Session state & commitLogin"]
FSVC["api.js<br/>authAPI.googleLogin()"]
end
subgraph "Backend"
BROUTE["routes/auth.js<br/>POST /api/auth/google"]
BMW["middleware/auth.js<br/>JWT verify & protect"]
BSERV["server.js<br/>CORS & route mount"]
end
FUI --> FSVC
FSVC --> BROUTE
BROUTE --> BMW
BROUTE --> BSERV
FCTX --> FSVC
```

**Diagram sources**
- [CustomerAuth.jsx:103-159](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L103-L159)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [server.js:44-78](file://biryanibox-backend/server.js#L44-L78)

**Section sources**
- [CustomerAuth.jsx:1-398](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L1-L398)
- [api.js:1-460](file://biryanibox-frontend/src/services/api.js#L1-L460)
- [auth.js:1-678](file://biryanibox-backend/routes/auth.js#L1-L678)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [server.js:1-319](file://biryanibox-backend/server.js#L1-L319)

## Core Components
- Frontend Google button and popup flow: Loads Google Identity Services on demand, initializes with client ID, and calls the backend with the credential.
- Backend Google endpoint: Validates the ID token audience and email verification, finds or creates a user, and issues a JWT session.
- Session management: AuthContext persists tokens and user data; middleware protects routes using JWT.

Key responsibilities:
- CustomerAuth.jsx: UI, error states, redirect by role, Google script lifecycle.
- api.js: Centralized fetch wrapper, auth endpoints including googleLogin.
- routes/auth.js: POST /api/auth/google handler, token verification, user creation/sign-in.
- middleware/auth.js: JWT verification and role-based guards used elsewhere in the API.
- server.js: CORS configuration and mounting of /api/auth routes.

**Section sources**
- [CustomerAuth.jsx:103-159](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L103-L159)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)
- [server.js:14-48](file://biryanibox-backend/server.js#L14-L48)

## Architecture Overview
The Google Sign-In flow uses Google Identity Services to obtain an ID token from the browser, which is then verified server-side against Google. No local crypto is required beyond standard JWT signing for subsequent sessions.

```mermaid
sequenceDiagram
participant User as "User"
participant FE as "CustomerAuth.jsx"
participant GSI as "Google Identity Services"
participant BE as "routes/auth.js (/api/auth/google)"
participant DB as "Prisma (Postgres)"
participant MW as "middleware/auth.js"
User->>FE : Click "Continue with Google"
FE->>GSI : Initialize + prompt() (popup)
GSI-->>FE : credential (ID token)
FE->>BE : POST { credential }
BE->>BE : Verify aud/email_verified via tokeninfo
alt New user
BE->>DB : Create user (customer, verified)
else Existing user
BE->>DB : Find user by email
end
BE->>MW : signToken(user) -> JWT
BE-->>FE : { success, token, user }
FE->>FE : commitLogin(token, user)
Note over FE,MW : Subsequent requests include Authorization : Bearer <token>
```

**Diagram sources**
- [CustomerAuth.jsx:103-159](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L103-L159)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Detailed Component Analysis

### Frontend: Google Sign-In UI and Script Loading
- Dynamically loads Google Identity Services script only when needed.
- Initializes with client ID from environment and sets a popup UX mode.
- On success, posts the credential to the backend and commits the login.
- Handles suppressed prompts and network errors gracefully.

```mermaid
flowchart TD
Start(["Click 'Continue with Google'"]) --> CheckEnv{"VITE_GOOGLE_CLIENT_ID set?"}
CheckEnv --> |No| ShowErr["Show config error"]
CheckEnv --> |Yes| LoadScript["Load Google script"]
LoadScript --> InitGSI["Initialize accounts.id with client_id"]
InitGSI --> Prompt["prompt() to show account chooser"]
Prompt --> Callback{"Credential received?"}
Callback --> |No| CloseBusy["Reset busy state"]
Callback --> |Yes| PostBackend["POST /api/auth/google with credential"]
PostBackend --> Commit["commitLogin(token, user)"]
Commit --> Redirect["redirectByRole(user.role)"]
```

**Diagram sources**
- [CustomerAuth.jsx:15-40](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L15-L40)
- [CustomerAuth.jsx:103-159](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L103-L159)

**Section sources**
- [CustomerAuth.jsx:15-40](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L15-L40)
- [CustomerAuth.jsx:103-159](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L103-L159)

### Backend: Google Endpoint and Token Verification
- Accepts a Google credential (ID token).
- Verifies audience matches configured client ID and that the email is verified.
- Finds existing user or creates a new customer account (verified, no password).
- Returns a JWT and normalized user payload.

```mermaid
flowchart TD
A(["POST /api/auth/google"]) --> B["Validate request body"]
B --> C["Fetch profile via Google tokeninfo"]
C --> D{"aud == GOOGLE_CLIENT_ID?"}
D --> |No| E401["Return 401: wrong app"]
D --> |Yes| F{"email_verified == true?"}
F --> |No| E401
F --> |Yes| G["Normalize email"]
G --> H["Find user by email"]
H --> I{"User exists?"}
I --> |No| J["Create user (customer, verified, avatar_url)"]
I --> |Yes| K["Use existing user"]
J --> L["Issue JWT + user payload"]
K --> L
L --> M(["Return {success, token, user}"])
```

**Diagram sources**
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)

**Section sources**
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)

### Session Management and Protected Routes
- AuthContext persists token and user, validates on load, and exposes commitLogin.
- Middleware extracts and verifies JWT, attaching user to requests.
- Other routes use protect/authorize to enforce access.

```mermaid
classDiagram
class AuthContext {
+user
+loading
+error
+authReady
+login(email, password)
+commitLogin(user, token)
+register(...)
+logout()
}
class ApiClient {
+googleLogin(body)
+login(body)
+me()
+logout()
}
class JwtMiddleware {
+protect(req,res,next)
+optionalProtect(req,res,next)
+authorize(...roles)(req,res,next)
}
AuthContext --> ApiClient : "uses"
JwtMiddleware ..> ApiClient : "used by protected routes"
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:1-97](file://biryanibox-backend/middleware/auth.js#L1-L97)

## Dependency Analysis
- Frontend depends on:
  - Google Identity Services (loaded dynamically).
  - Environment variable VITE_GOOGLE_CLIENT_ID.
  - Backend endpoint POST /api/auth/google.
- Backend depends on:
  - Environment variable GOOGLE_CLIENT_ID.
  - Google OAuth2 tokeninfo endpoint for verification.
  - Prisma for user persistence.
  - JWT library for issuing sessions.

```mermaid
graph LR
FE["CustomerAuth.jsx"] -- "POST /api/auth/google" --> BE["routes/auth.js"]
FE -- "load script" --> GSI["Google Identity Services"]
BE -- "verify token" --> GOOG["oauth2.googleapis.com/tokeninfo"]
BE -- "persist/read" --> PRISMA["Prisma (Postgres)"]
BE -- "issue JWT" --> JWT["jsonwebtoken"]
```

**Diagram sources**
- [CustomerAuth.jsx:15-40](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L15-L40)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)

**Section sources**
- [CustomerAuth.jsx:15-40](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L15-L40)
- [api.js:71-89](file://biryanibox-frontend/src/services/api.js#L71-L89)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)

## Performance Considerations
- Lazy load Google script to avoid blocking initial page render.
- Use popup UX mode to minimize layout shifts and allow custom-styled buttons.
- Server-side token verification is lightweight (single HTTP call to Google), avoiding local signature validation.
- Reuse normalized user payload to reduce repeated field mapping.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Missing client IDs:
  - Frontend shows configuration error if VITE_GOOGLE_CLIENT_ID is not set.
  - Backend returns 503 if GOOGLE_CLIENT_ID is missing.
- Wrong audience:
  - Backend returns 401 if token was issued for another app.
- Unverified email:
  - Backend returns 401 if email_verified is not true.
- Network failures:
  - Backend returns 502 if Google tokeninfo cannot be reached.
- Suppressed prompt:
  - Frontend detects suppression and informs the user to retry or use email/password.

Operational checks:
- Ensure CORS allows your frontend origin in server.js.
- Confirm /api/auth routes are mounted under /api/auth in server.js.
- Validate environment variables on both sides.

**Section sources**
- [CustomerAuth.jsx:126-159](file://biryanibox-frontend/src/pages/CustomerAuth.jsx#L126-L159)
- [auth.js:424-501](file://biryanibox-backend/routes/auth.js#L424-L501)
- [server.js:14-48](file://biryanibox-backend/server.js#L14-L48)

## Conclusion
The Google Sign-In integration is secure and minimal: the frontend delegates identity verification to Google, and the backend performs audience and email verification before issuing a JWT. Users are automatically created as verified customers when they sign in for the first time. The same session shape is returned as regular login, so downstream routes remain unchanged.

[No sources needed since this section summarizes without analyzing specific files]