# Server Configuration & Middleware

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
- [auth.js](file://biryanibox-backend/routes/auth.js)
- [package.json](file://biryanibox-backend/package.json)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
</cite>

## Update Summary
**Changes Made**
- Updated CORS allowed origins to include the new ERP system domain `https://erp.aotms.com`.
- Enhanced documentation for dynamic origin validation with trailing slash normalization.
- Added troubleshooting guidance for ERP integration CORS issues.
- Updated section sources to reflect current implementation details.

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
This document explains how the Express server is initialized and configured, focusing on CORS policy with dynamic origin validation, JSON and URL-encoded body parsing limits, request routing, error handling middleware, and global error catching patterns. It also provides guidance for middleware composition order, security headers, performance settings, CORS enforcement, input validation strategies, and error sanitization. **Updated** to include raw body parsing for webhook signature verification, development server proxy configurations, and ERP system integration support.

## Project Structure
The backend entry point initializes Express, loads environment configuration, configures CORS with ERP system support, sets up specialized raw body parsing for webhooks, parses standard request bodies, mounts API routes, registers a root health endpoint, and installs a global error handler before starting the HTTP server. Background jobs are started after the server begins listening.

```mermaid
graph TB
A["server.js<br/>Express app bootstrap"] --> B["CORS middleware<br/>dynamic origin check + ERP support"]
A --> C["Raw body parsers<br/>Webhook endpoints"]
A --> D["Body parsers<br/>JSON + URL-encoded"]
A --> E["Route modules<br/>/api/*"]
A --> F["Root endpoint<br/>GET /"]
A --> G["Global error handler<br/>errorHandler.js"]
A --> H["Background jobs<br/>reservation + catering"]
I["vite.config.js<br/>dev server proxy"] --> J["WhatsApp automation<br/>development proxy"]
K["package.json<br/>dependencies"] --> A
```

**Diagram sources**
- [server.js:1-388](file://biryanibox-backend/server.js#L1-L388)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)

**Section sources**
- [server.js:1-388](file://biryanibox-backend/server.js#L1-L388)
- [vite.config.js:1-55](file://biryanibox-frontend/vite.config.js#L1-L55)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components
- CORS policy with dynamic origin validation, Vercel deployment detection, and ERP system integration support.
- Raw body parsing for webhook endpoints requiring signature verification.
- JSON body parser with a 10 MB limit.
- URL-encoded body parser with extended mode enabled.
- Route mounting under `/api/*`.
- Global error handling middleware.
- Environment-driven client URL support used across authentication flows.
- Development server proxy for WhatsApp automation endpoints.

Key implementation references:
- CORS setup and allowed origins including ERP domain: [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)
- Raw body parsing for webhooks: [server.js:45-52](file://biryanibox-backend/server.js#L45-L52)
- Body parsing configuration: [server.js:54-55](file://biryanibox-backend/server.js#L54-L55)
- Route mounting: [server.js:57-87](file://biryanibox-backend/server.js#L57-L87)
- Root health endpoint: [server.js:89](file://biryanibox-backend/server.js#L89)
- Error handler integration: [server.js:125](file://biryanibox-backend/server.js#L125), [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- Client URL usage in auth routes: [auth.js:546-547](file://biryanibox-backend/routes/auth.js#L546-L547)
- Development proxy configuration: [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)

**Section sources**
- [server.js:14-388](file://biryanibox-backend/server.js#L14-L388)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [auth.js:546-547](file://biryanibox-backend/routes/auth.js#L546-L547)
- [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)

## Architecture Overview
The request lifecycle passes through CORS with ERP system support, specialized raw body parsers for webhooks, standard body parsers, route handlers, and finally the global error handler. The CORS function performs strict origin checks while allowing non-browser requests, any Vercel deployment origin, and the newly added ERP system domain. Webhook endpoints receive raw body content for signature verification before other middleware processes the request.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant ERP as "ERP System"
participant DevProxy as "Vite dev proxy"
participant Server as "Express server.js"
participant CORS as "CORS middleware"
participant RawParser as "Raw body parser"
participant Routes as "Route handlers"
participant Err as "errorHandler.js"
Browser->>Server : HTTP Request
ERP->>Server : HTTP Request (ERP Integration)
Server->>CORS : Check Origin
alt Allowed or no Origin header
CORS-->>Server : Allow
Server->>RawParser : Check webhook path
alt Webhook endpoint
RawParser-->>Server : Keep raw body
Server->>Routes : Parse + dispatch
else Standard endpoint
Server->>Routes : Parse body + dispatch
end
Routes-->>Server : Response or throw
else Disallowed Origin
CORS-->>Server : Deny (no CORS headers)
Server-->>Browser : Blocked by browser
end
Server->>Err : Unhandled errors
Err-->>Browser : Sanitized error response
DevProxy->>Server : Proxy WhatsApp automation
```

**Diagram sources**
- [server.js:14-55](file://biryanibox-backend/server.js#L14-L55)
- [server.js:57-125](file://biryanibox-backend/server.js#L57-L125)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)

## Detailed Component Analysis

### CORS Policy and Dynamic Origin Validation
**Updated** The CORS configuration now includes support for the ERP system integration domain `https://erp.aotms.com` alongside existing frontend origins and Vercel deployments.

- Allowed origins include local development URLs, known production domains, the new ERP system domain, and additional values from `CLIENT_URL` split by commas.
- Origins are normalized by trimming whitespace and removing trailing slashes using `.map(o => o.trim().replace(/\/+$/, '')).filter(Boolean)` transformation.
- Requests without an `Origin` header are permitted to support server-to-server clients.
- Any Vercel deployment URL matching the expected pattern is accepted.
- Credentials are enabled; only specific methods and headers are allowed.

```mermaid
flowchart TD
Start(["Request enters CORS"]) --> HasOrigin{"Has 'Origin' header?"}
HasOrigin --> |No| Allow["Allow request"]
HasOrigin --> |Yes| Normalize["Normalize origin<br/>trim + remove trailing slash"]
Normalize --> InList{"In ALLOWED_ORIGINS?<br/>(includes ERP domain)"}
InList --> |Yes| Allow
InList --> |No| IsVercel{"Matches Vercel pattern?"}
IsVercel --> |Yes| Allow
IsVercel --> |No| Block["Block (no CORS headers)"]
```

**Diagram sources**
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)

**Section sources**
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)

### Raw Body Parsing for Webhook Signature Verification
Meta and payment webhooks require exact byte preservation for HMAC signature verification. The server uses `express.raw()` middleware specifically for these endpoints before the general JSON parser runs.

- Razorpay webhook endpoint (`/api/payments/webhook`) accepts raw JSON with a 1 MB limit.
- Meta WhatsApp webhook endpoint (`/api/whatsapp-automation/webhook`) accepts raw JSON with a 5 MB limit.
- These raw parsers run before the general JSON parser to preserve exact request bytes.
- Other routes continue to receive parsed JSON objects via the standard `express.json()` middleware.

```mermaid
flowchart TD
Request(["Incoming Request"]) --> PathCheck{"Path matches webhook?"}
PathCheck --> |"/api/payments/webhook"| Raw10MB["Raw parser<br/>1 MB limit"]
PathCheck --> |"/api/whatsapp-automation/webhook"| Raw5MB["Raw parser<br/>5 MB limit"]
PathCheck --> |Other paths| JsonParser["JSON parser<br/>10 MB limit"]
Raw10MB --> Handler["Webhook handler"]
Raw5MB --> Handler
JsonParser --> Handler
```

**Diagram sources**
- [server.js:45-55](file://biryanibox-backend/server.js#L45-L55)

**Section sources**
- [server.js:45-55](file://biryanibox-backend/server.js#L45-L55)

### JSON Parsing Limits and URL Encoding Configuration
- JSON body size is limited to 10 MB via the JSON parser.
- URL-encoded bodies are parsed with extended mode enabled.
- These parsers run after webhook-specific raw parsers so `req.body` is available for regular routes.
- Webhook endpoints bypass JSON parsing to preserve exact bytes for signature verification.

Practical implications:
- Large payloads up to 10 MB can be processed for regular endpoints.
- Form submissions using `application/x-www-form-urlencoded` are supported.
- Webhook signatures remain valid due to raw body preservation.

**Section sources**
- [server.js:45-55](file://biryanibox-backend/server.js#L45-L55)

### Request Routing and Composition Order
- All API routes are mounted under `/api/*`, keeping endpoints organized by feature.
- The root endpoint returns a simple status message.
- The global error handler is registered last, ensuring it catches unhandled errors from earlier middleware and routes.

Recommended composition order:
1. CORS (with ERP system support)
2. Webhook raw body parsers
3. Standard body parsers (JSON + URL-encoded)
4. Feature routes
5. Health/root endpoints
6. Global error handler

**Section sources**
- [server.js:45-125](file://biryanibox-backend/server.js#L45-L125)

### Error Handling Middleware Integration and Global Error Catching
- The error handler normalizes common error types into user-friendly messages and appropriate status codes.
- It handles Prisma-specific errors including unique constraint violations (P2002), not found errors (P2025), and foreign key violations (P2003).
- It always responds with a consistent JSON shape containing `success` and `message`.

```mermaid
flowchart TD
Enter(["Error thrown"]) --> P2002{"P2002 Unique constraint?"}
P2002 --> |Yes| Conflict["409 Record already exists"]
P2002 --> |No| P2025{"P2025 Not found?"}
P2025 --> |Yes| NotFound["404 Resource not found"]
P2025 --> |No| P2003{"P2003 Foreign key violation?"}
P2003 --> |Yes| BadReq["400 Referenced record missing"]
P2003 --> |No| Default["500 Server Error"]
Conflict --> Respond["Send sanitized JSON"]
NotFound --> Respond
BadReq --> Respond
Default --> Respond
```

**Diagram sources**
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)

**Section sources**
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)

### Security Headers Setup
- No explicit security headers are set at the application level in the analyzed files.
- For production hardening, consider adding headers such as `Strict-Transport-Security`, `X-Content-Type-Options`, `X-Frame-Options`, and `Referrer-Policy` before routes.

### Performance Optimization Settings
- JSON body size is capped at 10 MB to prevent excessive memory use.
- URL encoding uses extended mode for nested objects.
- Webhook endpoints use smaller raw body limits (1 MB and 5 MB) to balance security and functionality.
- Background jobs run after the server starts listening to avoid blocking startup.

### CORS Policy Enforcement and Request Validation Strategies
- CORS enforces an allowlist plus Vercel wildcard acceptance and permits non-origin requests for server-to-server calls.
- The ERP system domain `https://erp.aotms.com` is now included in the allowed origins list.
- Input validation is performed within route handlers, including email normalization, password length checks, OTP verification, and role resolution.

Examples of validation patterns:
- Email normalization and format checks.
- Password minimum length enforcement.
- OTP expiry and safe comparison.
- Role resolution and privilege checks.

**Section sources**
- [server.js:14-43](file://biryanibox-backend/server.js#L14-L43)
- [auth.js:31-53](file://biryanibox-backend/routes/auth.js#L31-L53)
- [auth.js:183-249](file://biryanibox-backend/routes/auth.js#L183-L249)
- [auth.js:253-315](file://biryanibox-backend/routes/auth.js#L253-L315)
- [auth.js:319-381](file://biryanibox-backend/routes/auth.js#L319-L381)
- [auth.js:384-422](file://biryanibox-backend/routes/auth.js#L384-L422)

### Error Sanitization Techniques
- The global error handler strips internal details and returns a uniform JSON structure.
- Specific database and validation errors are mapped to concise messages.
- Sensitive fields like passwords and tokens are excluded from responses in route handlers.

**Section sources**
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [auth.js:513-515](file://biryanibox-backend/routes/auth.js#L513-L515)

### Development Server Proxy Settings
The Vite development server includes proxy configuration for party games endpoints during local development.

- The proxy configuration forwards requests to the Next.js development server running on port 3000.
- WebSocket support is enabled for real-time communication.
- The `changeOrigin` setting is disabled to maintain the original host header.
- This setup facilitates testing party games features locally without CORS issues.

```mermaid
flowchart TD
DevClient["Frontend Dev Client"] --> ViteProxy["Vite Dev Proxy"]
ViteProxy --> Target["Next.js Dev Server<br/>localhost:3000"]
Target --> Response["Development Response"]
```

**Diagram sources**
- [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)

**Section sources**
- [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)

## Dependency Analysis
The backend depends on Express, CORS, dotenv, Prisma client, and several utilities. The package manifest lists core runtime dependencies that influence server behavior.

```mermaid
graph LR
Pkg["package.json"] --> Expr["express"]
Pkg --> Cors["cors"]
Pkg --> Dotenv["dotenv"]
Pkg --> Prisma["@prisma/client"]
Pkg --> Jwt["jsonwebtoken"]
Pkg --> Multer["multer"]
Pkg --> Mail["nodemailer"]
Pkg --> Resend["resend"]
Pkg --> Validator["express-validator"]
```

**Diagram sources**
- [package.json:16-30](file://biryanibox-backend/package.json#L16-L30)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Performance Considerations
- Keep CORS early to short-circuit disallowed origins quickly.
- Place webhook raw body parsers before standard body parsers to preserve exact bytes.
- Use the 10 MB JSON limit judiciously; consider per-route limits if some endpoints accept large uploads.
- Avoid heavy work in global middleware; keep it focused on cross-cutting concerns.
- Background jobs should start after the server is ready to avoid startup delays.
- Configure development proxies to minimize CORS issues during local development.
- Monitor ERP system integration traffic separately for performance optimization.

## Troubleshooting Guide
Common issues and resolutions:

- CORS blocked requests:
  - Ensure the frontend origin is included in `ALLOWED_ORIGINS` or matches the Vercel pattern.
  - Verify `CLIENT_URL` contains the correct comma-separated list without trailing slashes.
  - Confirm credentials and allowed headers/methods match the client's requests.
  - **Updated**: For ERP system integration, verify that `https://erp.aotms.com` is properly listed in the allowed origins and that the ERP system sends the correct `Origin` header.

- ERP system integration issues:
  - Ensure the ERP system domain `https://erp.aotms.com` is included in the CORS allowed origins list.
  - Verify that the ERP system is sending proper CORS headers and credentials.
  - Check that the ERP system is not appending trailing slashes to the origin URL.
  - Monitor server logs for `[CORS] Blocked origin:` warnings related to the ERP domain.

- Webhook signature verification failures:
  - Ensure webhook endpoints use raw body parsing to preserve exact request bytes.
  - Verify the webhook secret is correctly configured in environment variables.
  - Check that the webhook payload hasn't been modified by intermediate middleware.

- JSON payload too large:
  - Increase the JSON limit if necessary, but balance against memory constraints.
  - Validate content type and size at the route level for stricter control.
  - Consider using streaming for very large file uploads.

- URL-encoded forms not parsed:
  - Ensure `extended: true` is set and the request uses `application/x-www-form-urlencoded`.

- Errors not reaching the handler:
  - Confirm the error handler is registered after routes.
  - Ensure async route handlers pass errors to `next(err)` or return promises that reject.

- Client URL mismatches in auth flows:
  - Verify `CLIENT_URL` is set correctly for password reset links and other redirects.

- Development proxy issues:
  - Ensure the target development server is running on the specified port.
  - Check network connectivity between the Vite dev server and the target.
  - Verify WebSocket connections if real-time features are being tested.

**Section sources**
- [server.js:14-55](file://biryanibox-backend/server.js#L14-L55)
- [server.js:57-125](file://biryanibox-backend/server.js#L57-L125)
- [errorHandler.js:1-32](file://biryanibox-backend/middleware/errorHandler.js#L1-L32)
- [auth.js:546-547](file://biryanibox-backend/routes/auth.js#L546-L547)
- [vite.config.js:7-14](file://biryanibox-frontend/vite.config.js#L7-L14)

## Conclusion
The server configuration establishes a secure and predictable request pipeline: CORS with dynamic origin validation including ERP system support, specialized raw body parsing for webhook signature verification, bounded JSON parsing, structured route mounting, and robust global error handling. Input validation occurs within route handlers, and sensitive data is sanitized in responses. Development server proxy settings facilitate local testing of party games features. The addition of the ERP system domain `https://erp.aotms.com` enables seamless integration while maintaining the existing security posture through strict origin validation and trailing slash normalization. For production readiness, add security headers, refine per-route limits, monitor background job health, ensure webhook signature verification remains intact, and monitor ERP integration traffic patterns.