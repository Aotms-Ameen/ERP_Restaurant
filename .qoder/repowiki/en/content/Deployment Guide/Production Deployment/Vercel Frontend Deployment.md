# Vercel Frontend Deployment

<cite>
**Referenced Files in This Document**
- [vercel.json](file://biryanibox-frontend/vercel.json)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [package.json](file://biryanibox-frontend/package.json)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [siteConfig.js](file://biryanibox-frontend/src/config/siteConfig.js)
- [vite.config.js](file://AOTMS/vite.config.js)
- [package.json](file://AOTMS/package.json)
- [App.jsx](file://AOTMS/src/App.jsx)
- [siteConfig.js](file://AOTMS/src/config/siteConfig.js)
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
This document provides a comprehensive guide to deploying the Biryani Box frontend applications on Vercel. It covers configuration for React Router, build optimizations with Vite, environment variable management, domain and SSL setup, caching and CDN behavior, deployment triggers, and troubleshooting strategies. Two frontends are covered:
- biryanibox-frontend (React + React Router SPA)
- AOTMS (React marketing/ordering site)

## Project Structure
The repository contains two independent Vite-based React applications that can be deployed separately on Vercel:
- biryanibox-frontend: A single-page application using React Router with client-side routing.
- AOTMS: A static React site with optional base path support for subpath deployments.

```mermaid
graph TB
subgraph "Vercel Deployments"
V["Vercel Platform"]
end
subgraph "Frontend Apps"
FE["biryanibox-frontend<br/>React + React Router"]
AOT["AOTMS<br/>React Static Site"]
end
subgraph "Build & Runtime"
VITE["Vite Build"]
HTML["index.html"]
CHUNKS["JS/CSS Chunks"]
end
V --> FE
V --> AOT
FE --> VITE
AOT --> VITE
VITE --> HTML
VITE --> CHUNKS
```

[No sources needed since this diagram shows conceptual workflow, not actual code structure]

## Core Components
- Vercel rewrites for client-side routing: The SPA requires all routes to fall back to index.html so React Router can handle navigation after load.
- Vite build optimization: Code splitting via manualChunks, chunk size warnings, and plugin usage.
- Environment variables: Public-only variables exposed at build time; site URL resolution logic for QR codes and assets.
- Base path handling: AOTMS supports configurable base paths for subpath deployments.

Key files:
- [vercel.json](file://biryanibox-frontend/vercel.json)
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [package.json](file://biryanibox-frontend/package.json)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [siteConfig.js](file://biryanibox-frontend/src/config/siteConfig.js)
- [vite.config.js](file://AOTMS/vite.config.js)
- [package.json](file://AOTMS/package.json)
- [App.jsx](file://AOTMS/src/App.jsx)
- [siteConfig.js](file://AOTMS/src/config/siteConfig.js)

**Section sources**
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [siteConfig.js:1-74](file://biryanibox-frontend/src/config/siteConfig.js#L1-L74)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [siteConfig.js:1-74](file://AOTMS/src/config/siteConfig.js#L1-L74)

## Architecture Overview
At runtime, Vercel serves the built static assets from its global CDN. For the SPA, any non-file request is rewritten to index.html, allowing React Router to take over client-side routing.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant Vercel as "Vercel Edge"
participant CDN as "Vercel CDN"
participant App as "React App"
Browser->>Vercel : GET /dashboard
Vercel->>CDN : Check cache for /dashboard
alt Cache miss or no file
Vercel->>CDN : Serve index.html (rewrite rule)
else Cache hit
Vercel-->>Browser : Cached asset
end
CDN-->>Browser : index.html
Browser->>App : Load JS/CSS chunks
App->>App : React Router resolves route
App-->>Browser : Rendered page
```

**Diagram sources**
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Detailed Component Analysis

### Vercel Configuration for SPA Routing
- Purpose: Ensure all routes resolve to index.html so React Router can handle navigation.
- Behavior: Any path is rewritten to index.html; Vercel then serves the SPA entry point.

```mermaid
flowchart TD
Start(["Incoming Request"]) --> CheckFile{"Static File Exists?"}
CheckFile --> |Yes| Serve["Serve Asset"]
CheckFile --> |No| Rewrite["Rewrite to index.html"]
Rewrite --> ServeIndex["Serve SPA Entry"]
Serve --> End(["Response"])
ServeIndex --> End
```

**Diagram sources**
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

**Section sources**
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)

### Vite Build Optimization (biryanibox-frontend)
- Plugins: React plugin enabled.
- Code splitting: Manual chunks group React core, UI libraries, and app pages to improve caching and reduce initial bundle size.
- Chunk size warning limit configured to avoid oversized bundles.

```mermaid
flowchart TD
Entry["Entry Point"] --> Split["Manual Chunks"]
Split --> VendorReact["vendor-react"]
Split --> VendorUI["vendor-ui"]
Split --> Vendor["vendor"]
Split --> Pages["Page-specific chunks"]
Pages --> Dashboard["dashboard"]
Pages --> POS["pos"]
Pages --> Home["home"]
Pages --> Auth["auth"]
Split --> Output["Optimized Build Artifacts"]
```

**Diagram sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)

### Environment Variables and Site URL Resolution
- Public variables: VITE_PUBLIC_SITE_URL is used to determine the public HTTPS site URL for QR codes and links.
- Fallbacks: If not set, the current window location origin is used; otherwise, a verified deployed URL constant is used.
- Asset URLs: Built under Vite’s BASE_URL to support root or subpath deployments.

```mermaid
flowchart TD
Start(["resolveDeployedSiteUrl"]) --> Custom{"Custom URL provided?"}
Custom --> |Yes| Validate["Validate HTTPS + Public Host"]
Validate --> Valid{"Valid?"}
Valid --> |Yes| ReturnCustom["Return Custom URL"]
Valid --> |No| EnvCheck["Check VITE_PUBLIC_SITE_URL"]
EnvCheck --> EnvValid{"Valid?"}
EnvValid --> |Yes| ReturnEnv["Return Env URL"]
EnvValid --> |No| WindowCheck["Use window.location.origin"]
WindowCheck --> BaseURL["Combine with BASE_URL"]
BaseURL --> ReturnBase["Return Resolved URL"]
Custom --> |No| EnvCheck
```

**Diagram sources**
- [siteConfig.js:1-74](file://biryanibox-frontend/src/config/siteConfig.js#L1-L74)

**Section sources**
- [siteConfig.js:1-74](file://biryanibox-frontend/src/config/siteConfig.js#L1-L74)

### Base Path Handling (AOTMS)
- Base path: Configured via VITE_BASE_PATH to support subpath deployments.
- Development server port: Fixed for local development.

```mermaid
flowchart TD
Start(["Build AOTMS"]) --> BasePath["Set base from VITE_BASE_PATH"]
BasePath --> DevServer["Dev server on port 5173"]
DevServer --> Output["Static Assets under base"]
```

**Diagram sources**
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

**Section sources**
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [package.json:1-25](file://AOTMS/package.json#L1-L25)

### React Router Setup (biryanibox-frontend)
- Client-side routing: Routes defined for customer, staff, and delivery portals.
- Guards: Login guard and protected routes enforce role-based access.

```mermaid
classDiagram
class App {
+Router
+Routes
+LoginGuard()
+ProtectedRoute()
}
class Routes {
+Home
+Cart
+Checkout
+CustomerAuth
+Dashboard
+DeliveryDashboard
+GiftCards
+Catering
+Reservations
+Contact
+ProfileHub
}
App --> Routes : "declares"
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Dependency Analysis
- Build-time dependencies:
  - Vite and @vitejs/plugin-react for both apps.
  - Tailwind, PostCSS, Autoprefixer for styling pipeline in biryanibox-frontend.
  - Sharp for image processing in AOTMS scripts.
- Runtime dependencies:
  - React, React DOM, React Router for SPA.
  - Lucide icons and QR code generation utilities.

```mermaid
graph LR
subgraph "biryanibox-frontend"
PkgFE["package.json"]
ViteFE["vite.config.js"]
Router["React Router"]
Tailwind["Tailwind + PostCSS"]
end
subgraph "AOTMS"
PkgAOT["package.json"]
ViteAOT["vite.config.js"]
Sharp["sharp (dev)"]
end
PkgFE --> ViteFE
ViteFE --> Router
PkgFE --> Tailwind
PkgAOT --> ViteAOT
PkgAOT --> Sharp
```

**Diagram sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

**Section sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)

## Performance Considerations
- Code splitting:
  - Group React core and React Router into a shared vendor chunk to maximize browser caching across updates.
  - Separate heavy UI libraries (e.g., lucide-react) into their own chunk.
  - Split large pages (Dashboard, POS, Home, Auth) into dedicated chunks to reduce initial payload.
- Chunk size warnings:
  - Limit set to prevent oversized bundles from reaching production.
- Asset handling:
  - Use Vite’s BASE_URL to ensure correct asset paths in root or subpath deployments.
  - Resolve public site URL via environment variables or window origin for QR codes and external links.
- Caching strategy:
  - Rely on Vercel’s CDN caching for static assets.
  - Use content-hashed filenames generated by Vite for long-term caching.
  - Configure rewrites only for SPA fallback; do not rewrite API endpoints.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Blank page or 404 on deep links:
  - Ensure SPA rewrite rule exists so all routes fall back to index.html.
  - Verify React Router is correctly initialized and routes are defined.
- Incorrect asset paths in subpath deployments:
  - Confirm Vite base path is set and assetUrl utility uses BASE_URL.
  - For AOTMS, set VITE_BASE_PATH appropriately in Vercel environment variables.
- QR codes pointing to invalid URLs:
  - Set VITE_PUBLIC_SITE_URL to a valid HTTPS public URL.
  - Ensure resolveDeployedSiteUrl returns a public HTTPS host without localhost or private IPs.
- Build failures due to missing devDependencies:
  - Ensure Tailwind, PostCSS, Autoprefixer are present for biryanibox-frontend.
  - Ensure sharp is available for AOTMS scripts if used during build.

**Section sources**
- [vercel.json:1-1](file://biryanibox-frontend/vercel.json#L1-L1)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [siteConfig.js:1-74](file://biryanibox-frontend/src/config/siteConfig.js#L1-L74)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [siteConfig.js:1-74](file://AOTMS/src/config/siteConfig.js#L1-L74)

## Conclusion
By configuring Vercel rewrites for client-side routing, leveraging Vite’s code splitting and base path support, and managing environment variables for public URLs, both biryanibox-frontend and AOTMS can be reliably deployed to Vercel. Follow the steps below for a smooth deployment process.

## Appendices

### Step-by-Step Deployment Process

- Prepare each app directory:
  - biryanibox-frontend: Ensure vercel.json rewrite rule exists and vite.config.js includes manualChunks.
  - AOTMS: Ensure vite.config.js sets base from VITE_BASE_PATH.

- Configure Vercel project settings:
  - Framework Preset: Vite.
  - Build Command: npm run build (or yarn build).
  - Output Directory: dist.
  - Install Command: npm install (or yarn install).

- Environment variables per project:
  - VITE_PUBLIC_SITE_URL: Set to your production HTTPS URL for QR codes and links.
  - VITE_BASE_PATH: For AOTMS subpath deployments, set to the subpath (e.g., /aotms).
  - Other public-only variables required by the apps.

- Domain and SSL:
  - Add custom domains in Vercel dashboard; SSL is automatically provisioned.
  - Ensure DNS records point to Vercel.

- Deployment triggers:
  - Connect Git repository; pushes to main branch trigger builds.
  - Preview deployments for pull requests.

- Caching and CDN:
  - Rely on Vercel’s global CDN for static assets.
  - Keep rewrite rules minimal to avoid interfering with API calls.

- Monitoring:
  - Use Vercel Analytics and Lighthouse CI to monitor performance.
  - Inspect bundle sizes and chunk distribution in build logs.

[No sources needed since this section provides general guidance]