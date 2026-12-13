# Production Deployment

<cite>
**Referenced Files in This Document**
- [package.json](file://package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/README.md](file://biryanibox-backend/README.md)
- [biryanibox-frontend/src/services/api.js](file://biryanibox-frontend/src/services/api.js)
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
This document provides production deployment guidance for the Biryani Box application, covering:
- Vercel deployment configuration for the React frontend applications
- Backend deployment strategies for Express.js on Vercel Functions and traditional platforms
- Supabase database provisioning, connection pooling, and security configuration
- SSL certificate setup, domain configuration, and CDN optimization
- Build process optimization, asset compression, and caching strategies
- Environment isolation, secret management, and security headers configuration

The repository contains a React frontend built with Vite, an Express.js backend using Prisma and PostgreSQL (Supabase), and a secondary AOTMS site that demonstrates public URL validation patterns.

## Project Structure
The project is organized into three primary areas:
- Root workspace package containing shared dependencies
- Frontend application under biryanibox-frontend
- Backend API under biryanibox-backend
- AOTMS site under AOTMS (public URL resolution utilities)

```mermaid
graph TB
subgraph "Frontend"
FE_PKG["biryanibox-frontend/package.json"]
FE_VITE["biryanibox-frontend/vite.config.js"]
FE_VERCEL["biryanibox-frontend/vercel.json"]
FE_API["biryanibox-frontend/src/services/api.js"]
end
subgraph "Backend"
BE_PKG["biryanibox-backend/package.json"]
BE_SERVER["biryanibox-backend/server.js"]
BE_PRISMA_CFG["biryanibox-backend/config/prisma.js"]
BE_SCHEMA["biryanibox-backend/prisma/schema.prisma"]
BE_AUTH["biryanibox-backend/middleware/auth.js"]
end
subgraph "Shared"
ROOT_PKG["package.json"]
end
FE_PKG --> FE_VITE
FE_PKG --> FE_VERCEL
FE_API --> BE_SERVER
BE_PKG --> BE_SERVER
BE_SERVER --> BE_PRISMA_CFG
BE_PRISMA_CFG --> BE_SCHEMA
BE_SERVER --> BE_AUTH
ROOT_PKG --> FE_PKG
ROOT_PKG --> BE_PKG
```

**Diagram sources**
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)
- [biryanibox-frontend/src/services/api.js](file://biryanibox-frontend/src/services/api.js)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [package.json](file://package.json)

**Section sources**
- [package.json](file://package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)

## Core Components
Key components relevant to production deployment:
- Frontend build tooling and routing via Vite and Vercel rewrites
- Backend entry point with CORS, JSON parsing, route mounting, and background jobs
- Prisma client initialization with connection pooling considerations
- Authentication middleware for JWT verification and role-based access
- Database schema defining Postgres models used by Prisma
- Frontend API client configuring base URLs and token handling

**Section sources**
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-frontend/src/services/api.js](file://biryanibox-frontend/src/services/api.js)

## Architecture Overview
High-level architecture shows how the frontend communicates with the backend, which connects to Supabase via Prisma. The frontend uses Vite for building and Vercel for hosting; the backend runs as an Express server or can be adapted to serverless functions.

```mermaid
graph TB
Client["Browser / Mobile App"]
VercelFE["Vercel Hosting<br/>Static Assets + SPA Routing"]
ViteBuild["Vite Build<br/>Code Splitting + Chunking"]
VercelRewrite["vercel.json<br/>SPA Rewrite Rule"]
FEAPI["Frontend API Client<br/>Base URL + Token Handling"]
BEExpress["Express Server<br/>CORS + Routes + Background Jobs"]
PrismaClient["Prisma Client<br/>Connection Pooling"]
Supabase["Supabase PostgreSQL<br/>DATABASE_URL + DIRECT_URL"]
Client --> VercelFE
VercelFE --> ViteBuild
VercelFE --> VercelRewrite
VercelFE --> FEAPI
FEAPI --> BEExpress
BEExpress --> PrismaClient
PrismaClient --> Supabase
```

**Diagram sources**
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)
- [biryanibox-frontend/src/services/api.js](file://biryanibox-frontend/src/services/api.js)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

## Detailed Component Analysis

### Vercel Frontend Deployment Configuration
- Build settings are defined in Vite configuration, including manual chunking for vendor libraries and app-level code splitting.
- Vercel rewrite rule ensures single-page application routing by redirecting all routes to index.html.
- Environment variables include VITE_API_URL for backend connectivity and optional VITE_PUBLIC_SITE_URL for public URL resolution.

```mermaid
flowchart TD
Start(["Vercel Build"]) --> ViteConfig["vite.config.js<br/>manualChunks + chunkSizeWarningLimit"]
ViteConfig --> Output["Static Assets + JS Bundles"]
Output --> Deploy["Deploy to Vercel"]
Deploy --> Rewrite["vercel.json<br/>rewrite /(.*) -> /index.html"]
Rewrite --> Serve["Serve SPA at root path"]
```

**Diagram sources**
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)

**Section sources**
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)
- [biryanibox-frontend/vercel.json](file://biryanibox-frontend/vercel.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)

### Backend Deployment Strategies
- Express server initializes CORS with allowed origins from environment variables and hardcoded values, parses JSON and URL-encoded bodies, mounts route modules, and starts background jobs.
- Prisma client is initialized once per process with logging tuned for production.
- Database schema defines Postgres models consumed by Prisma; migrations are managed via Prisma CLI scripts.

```mermaid
sequenceDiagram
participant Client as "Client"
participant BE as "Express Server"
participant Auth as "Auth Middleware"
participant Prisma as "Prisma Client"
participant DB as "Supabase PostgreSQL"
Client->>BE : HTTP Request (/api/*)
BE->>BE : CORS + Body Parsing
BE->>Auth : protect() / authorize()
Auth->>Prisma : resolveUser(token)
Prisma->>DB : Query users
DB-->>Prisma : User record
Prisma-->>Auth : Public user shape
Auth-->>BE : req.user attached
BE->>Prisma : Route handler queries
Prisma->>DB : CRUD operations
DB-->>Prisma : Results
Prisma-->>BE : Data
BE-->>Client : JSON Response
```

**Diagram sources**
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

**Section sources**
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)

### Supabase Database Provisioning and Security
- Prisma datasource reads DATABASE_URL and DIRECT_URL from environment variables.
- Connection pooling is handled by Prisma client instance reuse within the process.
- Schema defines models with indexes and relations aligned with existing MongoDB behavior.

```mermaid
erDiagram
USER {
string id PK
string name
string email UK
boolean is_active
string role
datetime created_at
datetime updated_at
}
ORDER {
string id PK
string order_number UK
float subtotal
float total
string status
datetime created_at
datetime updated_at
}
MENU_ITEM {
string id PK
string name
float price
string category
boolean is_available
datetime created_at
datetime updated_at
}
USER ||--o{ ORDER : places
ORDER ||--o{ MENU_ITEM : contains
```

**Diagram sources**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

**Section sources**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-backend/README.md](file://biryanibox-backend/README.md)

### Environment Variables and Secret Management
- Backend requires PORT, DATABASE_URL, DIRECT_URL, JWT_SECRET, CLIENT_URL, and optional RESEND_API_KEY for email notifications.
- Frontend uses VITE_API_URL to target the backend API base path.
- Allowed origins for CORS are derived from CLIENT_URL and additional hardcoded entries.

```mermaid
flowchart TD
EnvVars[".env / Platform Secrets"]
BEEnv["Backend ENV<br/>PORT, DATABASE_URL, DIRECT_URL,<br/>JWT_SECRET, CLIENT_URL, RESEND_API_KEY"]
FEEnv["Frontend ENV<br/>VITE_API_URL, VITE_PUBLIC_SITE_URL"]
CORS["CORS Origin Resolution"]
APIBase["Frontend API Base URL"]
EnvVars --> BEEnv
EnvVars --> FEEnv
BEEnv --> CORS
FEEnv --> APIBase
```

**Diagram sources**
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/README.md](file://biryanibox-backend/README.md)
- [biryanibox-frontend/src/services/api.js](file://biryanibox-frontend/src/services/api.js)

**Section sources**
- [biryanibox-backend/README.md](file://biryanibox-backend/README.md)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-frontend/src/services/api.js](file://biryanibox-frontend/src/services/api.js)

### SSL Certificates, Domain Configuration, and CDN Optimization
- Vercel automatically provisions SSL certificates for custom domains configured in the platform dashboard.
- Ensure custom domains are added and verified in Vercel; HTTPS will be enforced automatically.
- CDN optimization is provided by Vercel’s edge network; static assets built by Vite are cached efficiently.

[No sources needed since this section provides general guidance]

### Build Process Optimization, Asset Compression, and Caching Strategies
- Vite manualChunks groups React core, UI libraries, and other node_modules into separate chunks to improve caching and parallel loading.
- chunkSizeWarningLimit helps prevent oversized bundles.
- Vercel serves optimized static assets with appropriate cache headers.

```mermaid
flowchart TD
Source["Source Code"]
Vite["Vite Build"]
Chunks["Manual Chunks<br/>vendor-react, vendor-ui, vendor,<br/>dashboard, pos, home, auth"]
Compress["Asset Compression"]
Cache["CDN Caching"]
Deploy["Vercel Deployment"]
Source --> Vite
Vite --> Chunks
Chunks --> Compress
Compress --> Cache
Cache --> Deploy
```

**Diagram sources**
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)

**Section sources**
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)

### Security Headers Configuration
- CORS is configured explicitly with allowed origins, methods, and headers.
- JWT authentication middleware validates tokens and enforces role-based access.
- Error handling middleware centralizes error responses.

```mermaid
classDiagram
class AuthMiddleware {
+protect(req, res, next)
+optionalProtect(req, res, next)
+authorize(...roles)(req, res, next)
+requireCheckIn(req, res, next)
-resolveUser(token)
-extractToken(req)
}
class ExpressServer {
+use(cors())
+use(express.json())
+mountRoutes()
+startBackgroundJobs()
}
class PrismaClient {
+query(model)
+transaction(callback)
}
ExpressServer --> AuthMiddleware : "uses"
ExpressServer --> PrismaClient : "queries"
```

**Diagram sources**
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)

**Section sources**
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)

## Dependency Analysis
The root package includes @supabase/server as a dependency, while the frontend and backend have their own dependency sets. The frontend depends on React, Framer Motion, Lucide icons, QR code generation, and React Router. The backend depends on Express, Prisma, Supabase JS client, JWT, bcryptjs, and email services.

```mermaid
graph TB
Root["Root package.json<br/>@supabase/server"]
FE["Frontend package.json<br/>React, Framer Motion, Lucide, QR, Router"]
BE["Backend package.json<br/>Express, Prisma, Supabase JS, JWT, bcryptjs, Resend"]
Root --> FE
Root --> BE
```

**Diagram sources**
- [package.json](file://package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)

**Section sources**
- [package.json](file://package.json)
- [biryanibox-frontend/package.json](file://biryanibox-frontend/package.json)
- [biryanibox-backend/package.json](file://biryanibox-backend/package.json)

## Performance Considerations
- Use Vite manualChunks to split large dependencies and reduce initial load time.
- Enable Prisma connection pooling by reusing a single PrismaClient instance per process.
- Configure CORS only for necessary origins to minimize overhead.
- Leverage Vercel’s CDN for static asset caching and edge delivery.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- CORS errors: Verify CLIENT_URL includes the correct frontend origin without trailing slashes.
- 401 Unauthorized: Ensure Authorization header contains a valid Bearer token and JWT_SECRET matches between backend and client expectations.
- Database connection failures: Confirm DATABASE_URL and DIRECT_URL are correctly set and accessible from the deployment environment.
- Build warnings: Adjust chunkSizeWarningLimit or refactor imports if bundle sizes exceed thresholds.

**Section sources**
- [biryanibox-backend/server.js](file://biryanibox-backend/server.js)
- [biryanibox-backend/middleware/auth.js](file://biryanibox-backend/middleware/auth.js)
- [biryanibox-backend/config/prisma.js](file://biryanibox-backend/config/prisma.js)
- [biryanibox-frontend/vite.config.js](file://biryanibox-frontend/vite.config.js)

## Conclusion
This deployment guide outlines the essential steps to deploy Biryani Box in production:
- Configure Vite and Vercel for optimal frontend builds and routing
- Deploy the Express backend with proper CORS, JWT authentication, and Prisma connection pooling
- Provision Supabase with secure environment variables and migration management
- Optimize performance through code splitting, asset compression, and CDN caching
- Secure the application with strict CORS policies, JWT validation, and environment isolation

[No sources needed since this section summarizes without analyzing specific files]