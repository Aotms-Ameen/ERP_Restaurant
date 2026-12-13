# Application Structure

<cite>
**Referenced Files in This Document**
- [vite.config.js](file://biryanibox-frontend/vite.config.js)
- [package.json](file://biryanibox-frontend/package.json)
- [main.jsx](file://biryanibox-frontend/src/main.jsx)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [ProtectedRoute.jsx](file://biryanibox-frontend/src/components/ProtectedRoute.jsx)
- [AuthContext.jsx](file://biryanibox-frontend/src/context/AuthContext.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [tailwind.config.js](file://biryanibox-frontend/tailwind.config.js)
- [postcss.config.js](file://biryanibox-frontend/postcss.config.js)
- [index.css](file://biryanibox-frontend/src/index.css)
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
10. [Appendices](#appendices)

## Introduction
This document explains the Biryani Box frontend application structure and how it is bootstrapped using Vite, React, React Router v6, and Tailwind CSS. It covers the entry point configuration, component initialization, routing setup with guards, styling architecture, file organization conventions, build configuration, environment variables, development workflow, and guidelines for adding new features consistently.

## Project Structure
The frontend lives under biryanibox-frontend and follows a feature-oriented layout:
- src/pages: route-level components (Home, Cart, Checkout, Dashboard, etc.)
- src/components: shared UI and logic components (Navbar, Footer, ProtectedRoute, POS, TableQR)
- src/context: global state providers and hooks (Auth, Order, Cart, DemoData)
- src/services: API client layer
- Public assets and HTML are at the project root
- Build tooling includes Vite, PostCSS, Tailwind, and Autoprefixer

```mermaid
graph TB
A["index.html"] --> B["src/main.jsx"]
B --> C["src/App.jsx"]
C --> D["React Router Routes"]
D --> E["Pages<br/>src/pages/*"]
C --> F["Components<br/>src/components/*"]
C --> G["Context Providers<br/>src/context/*"]
H["Tailwind + PostCSS<br/>tailwind.config.js / postcss.config.js"] --> I["src/index.css"]
I --> B
J["Vite Config<br/>vite.config.js"] --> K["Build Output"]
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [postcss.config.js:1-6](file://biryanibox-frontend/postcss.config.js#L1-L6)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

**Section sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

## Core Components
- Bootstrap and providers: The app mounts via createRoot and wraps App with StrictMode and context providers for authentication, orders, cart, and demo data.
- Routing: App.jsx configures BrowserRouter, defines public routes, protected routes, nested dashboard routes, and a catch-all redirect.
- Auth guard: ProtectedRoute enforces authentication and role-based access, showing a loading indicator while verifying session.
- Styling: Tailwind is configured and imported through index.css; design tokens and utilities are centralized there.
- API client: services/api.js centralizes HTTP requests, token handling, error normalization, and domain-specific endpoints.

Key responsibilities:
- main.jsx: Mounts React, applies providers, and imports global styles.
- App.jsx: Defines routes and navigation guards.
- ProtectedRoute.jsx: Guards routes by auth state and roles.
- AuthContext.jsx: Manages user lifecycle, token persistence, and session verification.
- api.js: Encapsulates fetch calls, headers, 401 handling, and normalized responses.
- tailwind.config.js and postcss.config.js: Configure Tailwind scanning, theme extensions, and PostCSS plugins.
- index.css: Global resets, design tokens, animations, and reusable utility classes.

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [postcss.config.js:1-6](file://biryanibox-frontend/postcss.config.js#L1-L6)
- [index.css:1-387](file://biryanibox-frontend/src/index.css#L1-L387)

## Architecture Overview
High-level flow from bootstrap to rendered pages:
- Vite serves the dev server and builds output based on vite.config.js.
- index.html loads the bundle that starts at src/main.jsx.
- main.jsx renders App inside providers.
- App.jsx sets up React Router and renders page components.
- Pages use contexts and call api.js for backend communication.
- Tailwind compiles styles defined in index.css and referenced throughout components.

```mermaid
sequenceDiagram
participant Dev as "Developer"
participant Vite as "Vite Dev Server"
participant Root as "createRoot"
participant App as "App.jsx"
participant Router as "React Router"
participant Page as "Page Component"
participant API as "services/api.js"
participant Backend as "Backend API"
Dev->>Vite : npm run dev
Vite-->>Dev : Local URL ready
Dev->>Vite : Open URL
Vite->>Root : Load bundle
Root->>App : Render App with providers
App->>Router : Define Routes
Router->>Page : Match path and render
Page->>API : Call endpoint(s)
API->>Backend : HTTP request with token
Backend-->>API : JSON response
API-->>Page : Normalized data
Page-->>Router : Update UI
```

**Diagram sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Detailed Component Analysis

### Bootstrap and Provider Initialization
- Entry point: main.jsx creates the React root, imports global styles, and wraps App with AuthProvider, OrderProvider, CartProvider, and DemoDataProvider.
- StrictMode ensures development-time checks.
- Global styles are applied via index.css which initializes Tailwind base, components, and utilities.

```mermaid
flowchart TD
Start(["main.jsx"]) --> ImportStyles["Import index.css"]
ImportStyles --> CreateRoot["createRoot(document.getElementById('root'))"]
CreateRoot --> WrapProviders["Wrap App with providers"]
WrapProviders --> RenderApp["Render <App />"]
RenderApp --> End(["App mounted"])
```

**Diagram sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [index.css:1-387](file://biryanibox-frontend/src/index.css#L1-L387)

**Section sources**
- [main.jsx:1-22](file://biryanibox-frontend/src/main.jsx#L1-L22)
- [index.css:1-387](file://biryanibox-frontend/src/index.css#L1-L387)

### React Router v6 Setup and Navigation Patterns
- BrowserRouter is used with future flags enabled for transition and splat behavior.
- Public routes include Home, Cart, Checkout, CustomerAuth, OrderHistory, GiftCards, Catering, Reservations, Contact, Profile.
- Staff login route uses LoginGuard to redirect already-authenticated users to their appropriate dashboard or profile.
- Protected routes enforce roles:
  - /rider requires delivery or rider roles.
  - /dashboard and /dashboard/* require owner, manager, waiter, or chef roles.
- Catch-all redirects unknown paths to /.

```mermaid
flowchart TD
A["App.jsx"] --> B["BrowserRouter"]
B --> C["Public Routes"]
B --> D["LoginGuard Route"]
B --> E["Protected Route: /rider"]
B --> F["Protected Route: /dashboard and /dashboard/*"]
B --> G["Catch-all -> /"]
C --> C1["Home, Cart, Checkout, Auth, History, GiftCards, Catering, Reservations, Contact, Profile"]
D --> D1["CustomerAuth wrapped"]
E --> E1["DeliveryDashboard"]
F --> F1["Dashboard"]
```

**Diagram sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

**Section sources**
- [App.jsx:1-92](file://biryanibox-frontend/src/App.jsx#L1-L92)

### Route Guards and Role-Based Access
- ProtectedRoute waits for authReady before making decisions to avoid flash redirects.
- If not authenticated, it navigates to /auth.
- Riders attempting staff routes are redirected to /rider.
- If roles do not match allowedRoles, it navigates to / for customers or /auth otherwise.

```mermaid
flowchart TD
Start(["ProtectedRoute"]) --> CheckReady{"authReady?"}
CheckReady --> |No| ShowLoading["Show 'Verifying session…'"]
CheckReady --> |Yes| CheckUser{"user exists?"}
CheckUser --> |No| ToAuth["Navigate to /auth"]
CheckUser --> |Yes| CheckRole{"role matches allowedRoles?"}
CheckRole --> |No| Redirect["Navigate to / or /auth"]
CheckRole --> |Yes| RenderChildren["Render children"]
```

**Diagram sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)

### Authentication Context and Session Lifecycle
- On mount, if a token exists, AuthContext calls /auth/me to verify and normalize user data.
- On 401 or invalid token, it clears local storage and dispatches an unauthorized event.
- Login and register methods handle token and user persistence, then commit state after role validation.
- Logout clears tokens and related local storage keys.
- updateUser merges changes and persists updated user.

```mermaid
sequenceDiagram
participant App as "App"
participant Auth as "AuthProvider"
participant API as "authAPI.me()"
participant LS as "localStorage"
App->>Auth : Initialize
Auth->>LS : Read bb_token
alt Token exists
Auth->>API : GET /auth/me
API-->>Auth : User data
Auth->>LS : Save bb_user
else No token
Auth->>Auth : Set authReady = true
end
Note over Auth : Listens for bb : unauthorized to clear state
```

**Diagram sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)

### API Client Layer and Error Handling
- Base URL comes from VITE_API_URL or defaults to localhost.
- Headers include Authorization when a token is present.
- Centralized 401 handling clears tokens and dispatches an unauthorized event.
- Special handling for login/register endpoints returns meaningful errors.
- Cart 404 returns empty data gracefully.
- Non-ok responses throw normalized errors with code and data.

```mermaid
flowchart TD
Req["request(path, options)"] --> Fetch["fetch(BASE + path)"]
Fetch --> StatusCheck{"status === 401?"}
StatusCheck --> |Yes| ClearAuth["Clear tokens and dispatch bb:unauthorized"]
ClearAuth --> Throw401["Throw '401'"]
StatusCheck --> |No| ParseJSON["Parse JSON"]
ParseJSON --> OkCheck{"res.ok?"}
OkCheck --> |No| ThrowErr["Throw normalized error with code/data"]
OkCheck --> |Yes| ReturnData["Return data"]
```

**Diagram sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

**Section sources**
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

### Tailwind CSS Integration and Styling Architecture
- Tailwind scans content patterns in tailwind.config.js and extends theme with custom colors, fonts, shadows, and background gradients.
- PostCSS config enables Tailwind and Autoprefixer.
- index.css imports Tailwind directives, defines design tokens, base resets, animations, and reusable utilities like buttons, glass cards, and scrollbars.

```mermaid
graph LR
TWC["tailwind.config.js"] --> TW["Tailwind CLI"]
PC["postcss.config.js"] --> TW
CSS["src/index.css"] --> TW
TW --> OUT["Compiled CSS"]
OUT --> APP["Components use Tailwind classes"]
```

**Diagram sources**
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [postcss.config.js:1-6](file://biryanibox-frontend/postcss.config.js#L1-L6)
- [index.css:1-387](file://biryanibox-frontend/src/index.css#L1-L387)

**Section sources**
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [postcss.config.js:1-6](file://biryanibox-frontend/postcss.config.js#L1-L6)
- [index.css:1-387](file://biryanibox-frontend/src/index.css#L1-L387)

## Dependency Analysis
- Runtime dependencies: React, React DOM, React Router DOM, Framer Motion, Lucide React, QRCode.
- Development dependencies: Vite, @vitejs/plugin-react, Tailwind CSS, PostCSS, Autoprefixer.
- Vite plugin-react enables JSX support.
- Tailwind and PostCSS are wired together to process index.css.

```mermaid
graph TB
Pkg["package.json"] --> Deps["Dependencies"]
Pkg --> DevDeps["Dev Dependencies"]
Vite["vite.config.js"] --> Plugin["@vitejs/plugin-react"]
Tail["tailwind.config.js"] --> Styles["Tailwind Theme"]
Post["postcss.config.js"] --> Compile["PostCSS Pipeline"]
IndexCSS["index.css"] --> Compiled["Final CSS"]
```

**Diagram sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [postcss.config.js:1-6](file://biryanibox-frontend/postcss.config.js#L1-L6)

**Section sources**
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

## Performance Considerations
- Code splitting: Manual chunks group React core, UI libraries, and heavy pages (Dashboard, POS, Home, Auth).
- Chunk size warning limit set to 700 KB to keep bundles reasonable.
- Vendor chunking reduces cache busting frequency for stable third-party libraries.
- Lazy-loading large pages can further reduce initial load time.

Recommendations:
- Keep heavy libraries in vendor chunks as configured.
- Add manualChunks entries for newly added heavy pages or components.
- Monitor bundle sizes during development and adjust chunkSizeWarningLimit if needed.

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)

## Troubleshooting Guide
Common issues and resolutions:
- Blank screen on protected routes: Ensure authReady becomes true; check network errors and localStorage tokens.
- 401 loops: Verify api.js interceptor clears tokens and dispatches bb:unauthorized; ensure AuthContext listens and updates state.
- Tailwind classes missing: Confirm tailwind.config.js content paths include your files and PostCSS pipeline runs.
- Environment variable not applied: Ensure VITE_API_URL is set in .env and rebuild/restart dev server.

Debugging steps:
- Inspect localStorage keys bb_token and bb_user.
- Check browser console for fetch errors and normalized error codes.
- Validate route guards and allowedRoles in App.jsx and ProtectedRoute.jsx.

**Section sources**
- [ProtectedRoute.jsx:1-38](file://biryanibox-frontend/src/components/ProtectedRoute.jsx#L1-L38)
- [AuthContext.jsx:1-150](file://biryanibox-frontend/src/context/AuthContext.jsx#L1-L150)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)

## Conclusion
The Biryani Box frontend is structured around a clean bootstrap process, robust routing with guards, centralized authentication state, and a consistent styling system powered by Tailwind. Vite’s configuration provides effective code splitting and performance tuning. Following the documented conventions will help maintain consistency and scalability as new features are added.

## Appendices

### Build Configuration Options
- Plugins: react plugin for JSX support.
- Build:
  - manualChunks groups React core, UI libraries, and specific pages.
  - chunkSizeWarningLimit set to 700 KB.

Environment Variables:
- VITE_API_URL: Base URL for backend API; falls back to localhost if unset.

Development Workflow:
- npm run dev: Start Vite dev server.
- npm run build: Production build.
- npm run preview: Preview production build locally.

Guidelines for Adding New Features:
- Place route-level components in src/pages with PascalCase names.
- Put shared UI in src/components with descriptive names.
- Use src/context for global state; expose hooks via useContextHooks where applicable.
- Add API endpoints in src/services/api.js grouped by domain.
- Extend Tailwind theme in tailwind.config.js and add reusable utilities in index.css.
- For heavy new pages, add manualChunks entries in vite.config.js to optimize bundle size.

**Section sources**
- [vite.config.js:1-47](file://biryanibox-frontend/vite.config.js#L1-L47)
- [package.json:1-27](file://biryanibox-frontend/package.json#L1-L27)
- [api.js:1-457](file://biryanibox-frontend/src/services/api.js#L1-L457)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [index.css:1-387](file://biryanibox-frontend/src/index.css#L1-L387)