# Workspace Shell & Dashboard

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [dashboard.js](file://biryanibox-backend/routes/dashboard.js)
- [App.jsx](file://biryanibox-frontend/src/App.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [workspace-shell.tsx](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx)
- [access-provider.tsx](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx)
- [command-palette.tsx](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx)
- [notifications-menu.tsx](file://whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx)
- [sidebar-nav.tsx](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx)
- [top-bar.tsx](file://whatsappaotms/frontend/src/components/workspace/shell/top-bar.tsx)
- [dashboard-board.tsx](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx)
- [charts.tsx](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx)
- [panels.tsx](file://whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx)
- [spend-card.tsx](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx)
- [workspace-nav.ts](file://whatsappaotms/frontend/src/config/workspace-nav.ts)
- [workspaces.controller.ts](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts)
- [auth.service.ts](file://whatsappaotms/Backend/src/auth/auth.service.ts)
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

This document explains the workspace shell and dashboard layer across three cooperating parts of the repository:

- The **Biryani Box Express backend**, which exposes dashboard aggregation endpoints and background jobs.
- The **Biryani Box React frontend**, whose staff dashboard renders the Command Hub, order pipeline, kitchen flow, notifications, and role-based navigation.
- The **WhatsApp/AOTMS Next.js workspace shell**, which provides a separate signed-in chrome with access-controlled sidebar navigation, top bar, command palette, notification feed, and module gating.

The goal is to make it clear how a logged-in user reaches the dashboard, how the shell decides what navigation is visible, how dashboard data flows from Prisma through Express into the React UI, where the WhatsApp workspace shell differs from the restaurant dashboard, and how the new dashboard board, charts, panels, and spend card present live Meta analytics.

## Project Structure

The relevant workspace shell and dashboard code lives in two frontends and one backend:

| Layer | Responsibility | Key Files |
|---|---|---|
| Biryani Box backend | REST API, CORS, health check, background jobs, dashboard aggregation routes | `biryanibox-backend/server.js`, `biryanibox-backend/routes/dashboard.js` |
| Biryani Box frontend | Staff dashboard, route guards, lazy-loaded pages, notification bell, kitchen flow | `biryanibox-frontend/src/App.jsx`, `biryanibox-frontend/src/pages/Dashboard.jsx`, `biryanibox-frontend/src/services/api.js` |
| WhatsApp/AOTMS frontend | Signed-in workspace chrome, sidebar, top bar, access provider, command palette, notification feed, dashboard board, charts, panels, spend card | `whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx`, `whatsappaotms/frontend/src/components/workspace/access-provider.tsx`, `whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx`, `whatsappaotms/frontend/src/components/workspace/shell/top-bar.tsx`, `whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx`, `whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx`, `whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx`, `whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx`, `whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx`, `whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx` |
| WhatsApp/AOTMS backend | Profile endpoint, workspace membership, per-role module access, owner-only permissions | `whatsappaotms/Backend/src/auth/auth.service.ts`, `whatsappaotms/Backend/src/workspaces/workspaces.controller.ts` |

```mermaid
graph TB
subgraph "Biryani Box Frontend"
App["App.jsx<br/>Routes + Role Guards"]
DashboardPage["Dashboard.jsx<br/>Command Hub + Orders + Kitchen"]
ApiClient["services/api.js<br/>dashboardAPI"]
end
subgraph "Biryani Box Backend"
Server["server.js<br/>Express + CORS + Jobs"]
DashboardRoute["routes/dashboard.js<br/>command-hub + financials + alerts"]
Reports["services/reports/dashboardReports.js<br/>Prisma aggregations"]
end
subgraph "WhatsApp/AOTMS Frontend"
WorkspaceShell["workspace-shell.tsx<br/>Sidebar + Top Bar + Access Provider"]
AccessProvider["access-provider.tsx<br/>Role + modules context"]
SidebarNav["sidebar-nav.tsx<br/>Grouped navigation"]
TopBar["top-bar.tsx<br/>Search + Notifications + Avatar"]
CommandPalette["command-palette.tsx<br/>⌘K destination switcher"]
NotificationsMenu["notifications-menu.tsx<br/>Setup checklist feed"]
DashboardBoard["dashboard-board.tsx<br/>Draggable widget grid"]
Charts["charts.tsx<br/>Trend + Flow + Seasonality"]
Panels["panels.tsx<br/>Setup + Connection widgets"]
SpendCard["spend-card.tsx<br/>Pricing breakdown"]
NavConfig["workspace-nav.ts<br/>Module Registry"]
end
subgraph "WhatsApp/AOTMS Backend"
AuthService["auth.service.ts<br/>profile + workspaces"]
WorkspacesController["workspaces.controller.ts<br/>access + permissions"]
end
App --> DashboardPage
DashboardPage --> ApiClient
ApiClient --> DashboardRoute
DashboardRoute --> Reports
Server --> DashboardRoute
WorkspaceShell --> AccessProvider
WorkspaceShell --> SidebarNav
WorkspaceShell --> TopBar
TopBar --> CommandPalette
TopBar --> NotificationsMenu
WorkspaceShell --> DashboardBoard
DashboardBoard --> Charts
DashboardBoard --> Panels
DashboardBoard --> SpendCard
WorkspaceShell --> NavConfig
WorkspaceShell --> WorkspacesController
WorkspacesController --> AuthService
```

**Diagram sources**
- [App.jsx:51-104](file://biryanibox-frontend/src/App.jsx#L51-L104)
- [Dashboard.jsx:7134-7238](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7134-L7238)
- [api.js:377-386](file://biryanibox-frontend/src/services/api.js#L377-L386)
- [server.js:57-87](file://biryanibox-backend/server.js#L57-L87)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [workspace-shell.tsx:38-116](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L38-L116)
- [access-provider.tsx:35-71](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L35-L71)
- [sidebar-nav.tsx:62-164](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L62-L164)
- [top-bar.tsx:18-73](file://whatsappaotms/frontend/src/components/workspace/shell/top-bar.tsx#L18-L73)
- [command-palette.tsx:20-44](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L20-L44)
- [notifications-menu.tsx:21-100](file://whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx#L21-L100)
- [dashboard-board.tsx:65-429](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L65-L429)
- [charts.tsx:215-240](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L215-L240)
- [panels.tsx:23-99](file://whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx#L23-L99)
- [spend-card.tsx:14-84](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx#L14-L84)
- [workspace-nav.ts:23-50](file://whatsappaotms/frontend/src/config/workspace-nav.ts#L23-L50)
- [workspaces.controller.ts:47-82](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts#L47-L82)
- [auth.service.ts:14-39](file://whatsappaotms/Backend/src/auth/auth.service.ts#L14-L39)

**Section sources**
- [server.js:1-156](file://biryanibox-backend/server.js#L1-L156)
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [workspace-shell.tsx:1-167](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L1-L167)

## Core Components

### Biryani Box Express Entry Point

The backend entry point configures CORS, raw webhook bodies for payments and Meta webhooks, JSON parsing, route mounting, a database-backed health check, and two background schedulers. It also logs Razorpay mode and warns when encryption or webhook secrets are missing.

Key responsibilities:

- Allow configured client origins and Vercel preview URLs.
- Keep webhook payloads raw so HMAC verification can run against exact bytes.
- Mount every feature route under `/api`.
- Expose `/api/health`, which actually queries Prisma instead of returning success while disconnected.
- Start reservation and catering reminder jobs after the server begins listening.

**Section sources**
- [server.js:14-55](file://biryanibox-backend/server.js#L14-L55)
- [server.js:57-89](file://biryanibox-backend/server.js#L57-L89)
- [server.js:91-156](file://biryanibox-backend/server.js#L91-L156)

### Biryani Box Dashboard Routes

The dashboard route file is the single source of dashboard aggregation logic for owners and managers. It no longer imports Mongoose models; all data comes from Prisma tables.

Main endpoints:

| Endpoint | Purpose | Authorization |
|---|---|---|
| `GET /api/dashboard/command-hub` | Revenue, paid count, average order value, revenue chart, order pipeline, cancelled orders, calendar orders, top dishes | Owner, Manager |
| `GET /api/dashboard/overview` | Today’s counts, total customers, pending orders, today and total revenue | Owner, Manager |
| `GET /api/dashboard/financials` | Revenue, cost of goods, gross profit, profit margin, paid order count | Owner, Manager |
| `GET /api/dashboard/revenue` | Revenue grouped by daily, weekly, monthly, quarterly, or yearly period | Owner, Manager |
| `GET /api/dashboard/top-items` | Top menu items since midnight | Owner, Manager |
| `GET /api/dashboard/staff-performance` | Staff performance metrics | Owner, Manager |
| `GET /api/dashboard/inventory-alerts` | Low menu items and low ingredients | Owner, Manager |

The command hub computes date ranges from `period`, `from`, and `to`, then runs parallel report calls for revenue, chart buckets, pipeline status counts, cancelled orders, and top dishes. Calendar orders are optional and only fetched when `calendar_date` is present.

**Section sources**
- [dashboard.js:1-14](file://biryanibox-backend/routes/dashboard.js#L1-L14)
- [dashboard.js:15-53](file://biryanibox-backend/routes/dashboard.js#L15-L53)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [dashboard.js:165-248](file://biryanibox-backend/routes/dashboard.js#L165-L248)

### Biryani Box Frontend Route Guard and Lazy Loading

The frontend router separates public customer routes from protected staff routes. Staff screens are lazily imported so that a customer does not download the large dashboard bundle before the menu paints. A login guard redirects already authenticated users to the correct destination based on role.

Important behaviors:

- Delivery and rider roles go to `/rider`.
- Owner, manager, waiter, and chef roles go to `/dashboard`.
- Customer roles go to `/profile`.
- `/dashboard/*` keeps the same protected component so nested dashboard pages stay inside the shell.
- All staff routes use `ProtectedRoute` with an allowed role list.

**Section sources**
- [App.jsx:15-29](file://biryanibox-frontend/src/App.jsx#L15-L29)
- [App.jsx:31-49](file://biryanibox-frontend/src/App.jsx#L31-L49)
- [App.jsx:51-112](file://biryanibox-frontend/src/App.jsx#L51-L112)

### Biryani Box Dashboard Page

The dashboard page is the largest UI component. It contains:

- Sidebar navigation grouped by section.
- Header with title, refresh button, notification bell, and user avatar.
- Shift check-in badge.
- Kitchen flow bar showing pending, cooking, and ready counts.
- Order table with role-based status controls.
- Cooking timer, prep-time adjuster, cook time badge, order detail modal, and confirmation dialog.
- Overview section that loads the command hub, builds a revenue chart, shows pipeline and top dishes, and supports day/week/month/year/custom periods plus calendar lookup.

The overview section fetches `/dashboard/command-hub` with the selected period and optional custom range and calendar date. It then derives chart points, maximum revenue, and SVG path data for the area chart.

**Section sources**
- [Dashboard.jsx:72-203](file://biryanibox-frontend/src/pages/Dashboard.jsx#L72-L203)
- [Dashboard.jsx:205-326](file://biryanibox-frontend/src/pages/Dashboard.jsx#L205-L326)
- [Dashboard.jsx:340-398](file://biryanibox-frontend/src/pages/Dashboard.jsx#L340-L398)
- [Dashboard.jsx:400-443](file://biryanibox-frontend/src/pages/Dashboard.jsx#L400-L443)
- [Dashboard.jsx:445-550](file://biryanibox-frontend/src/pages/Dashboard.jsx#L445-L550)
- [Dashboard.jsx:574-790](file://biryanibox-frontend/src/pages/Dashboard.jsx#L574-L790)
- [Dashboard.jsx:7128-7238](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7128-L7238)

### WhatsApp/AOTMS Workspace Shell

The workspace shell is a separate signed-in chrome. It wraps children in an access provider, renders a fixed desktop sidebar, a responsive mobile sheet, a top bar, and a main content area. It hides modules the current user is not allowed to open.

Key behaviors:

- The access provider is mounted inside the shell so the sidebar, command palette, and page gate read the same answer.
- Navigation waits for the access response before rendering pages.
- If the current pathname maps to a registered module but the user has no access, the shell shows a module-unavailable state instead of mounting the page.
- The sidebar brand links back to the website.
- The footer includes a “Back to website” link.

**Section sources**
- [workspace-shell.tsx:26-49](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L26-L49)
- [workspace-shell.tsx:52-116](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L52-L116)
- [workspace-shell.tsx:119-166](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L119-L166)

### WhatsApp/AOTMS Access Provider

The access provider reads the caller’s role, allowed modules, and personal WhatsApp flag once per signed-in shell. It exposes `useAccess` for consumers and `useModule` for quick boolean checks. When the access request fails, the shell stays usable but unfiltered; the API still refuses disabled modules with 403.

Important details:

- `modules` is `null` until the first answer arrives, so components must treat null as “not yet known” rather than “no modules”.
- `failed` becomes true when the API is unreachable or rejects the request for reasons other than 401.
- `reload` increments an internal attempt counter so the effect refetches without remounting the whole shell.
- `useModule(key)` returns `true` while the answer is in flight, because a briefly visible page that disappears is worse than a page that lingers while the real gate runs.
- `ModuleUnavailable` names the module and directs the user to Team & permissions without claiming the page is missing.

**Section sources**
- [access-provider.tsx:18-24](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L18-L24)
- [access-provider.tsx:35-71](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L35-L71)
- [access-provider.tsx:83-102](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L83-L102)
- [access-provider.tsx:111-115](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L111-L115)
- [access-provider.tsx:122-143](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L122-L143)

### WhatsApp/AOTMS Sidebar Navigation

The sidebar renders grouped navigation derived from the navigation registry. Groups collapse, the group containing the current route stays open, and the active item receives `aria-current="page"`. While the access answer is in flight, placeholder rows prevent every item from flashing before filtering.

Key behaviors:

- Items come from `navForModules(modules)`, so a screen the API would refuse is never offered.
- Per-group open state uses local overrides rather than `defaultOpen`, because the sidebar does not remount between routes.
- WhatsApp connection status appears as a `StatusDot` next to items marked with `statusKey: "whatsapp"`.
- An empty module set shows a message explaining that the owner has not enabled any modules for the caller’s role yet.

**Section sources**
- [sidebar-nav.tsx:24-46](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L24-L46)
- [sidebar-nav.tsx:48-61](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L48-L61)
- [sidebar-nav.tsx:62-164](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L62-L164)
- [sidebar-nav.tsx:166-179](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L166-L179)

### WhatsApp/AOTMS Top Bar

The top bar holds the mobile navigation trigger, search field, notifications dropdown, and account avatar. Search opens the command palette, and `⌘K` / `Ctrl-K` is bound on the window so the shortcut works from anywhere in the workspace.

Important implementation notes:

- The keydown handler guards against `event.key` being undefined, which can happen with on-screen keyboards, assistive tools, and synthesized events.
- The search input is visually present but functionally delegates to the command palette.
- The notifications dropdown renders the setup checklist rather than a backend event stream.

**Section sources**
- [top-bar.tsx:11-17](file://whatsappaotms/frontend/src/components/workspace/shell/top-bar.tsx#L11-L17)
- [top-bar.tsx:18-73](file://whatsappaotms/frontend/src/components/workspace/shell/top-bar.tsx#L18-L73)

### WhatsApp/AOTMS Command Palette

The command palette is a `⌘K` / `Ctrl-K` destination switcher backed by the same nav configuration as the sidebar. Anything reachable by mouse is reachable by keyboard search, and only modules this role may open appear.

Behavioral details:

- Query and cursor state live in `PaletteBody`, which Radix unmounts on close, resetting the palette automatically.
- Destinations are `workspaceNavItems` while access is loading and `navItemsForModules(modules)` afterward.
- Filtering searches title, group, and description.
- Arrow keys move the cursor; Enter navigates to the highlighted destination.
- Escape closes the dialog through Radix.

**Section sources**
- [command-palette.tsx:12-19](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L12-L19)
- [command-palette.tsx:20-44](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L20-L44)
- [command-palette.tsx:46-88](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L46-L88)
- [command-palette.tsx:90-165](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L90-L165)

### WhatsApp/AOTMS Notifications Menu

The notifications menu currently renders the account’s own setup checklist rather than a live event feed. Until the backend emits real events, the badge count reflects remaining setup steps so the indicator is truthful rather than decorative.

Key characteristics:

- Badge disappears completely when every step is done.
- Each step links directly to its setup page.
- Completed steps show a check icon and “Done”; incomplete steps show their icon and description.
- A footer link opens the full setup checklist at `/workspace`.

**Section sources**
- [notifications-menu.tsx:14-20](file://whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx#L14-L20)
- [notifications-menu.tsx:21-100](file://whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx#L21-L100)

### WhatsApp/AOTMS Dashboard Board

The dashboard board is a draggable widget grid where every card is a reading of the connected Meta account. Rearranging changes which reading sits where, and the layout is remembered per browser under `aotms.dashboard.layout.v1`.

Widget inventory:

| Widget ID | Size | Content |
|---|---|---|
| `delivery-trend` | `lg` | Messages sent trend line |
| `setup` | `lg` | Setup checklist |
| `flow` | `tall` | Inbound vs outbound by hour |
| `seasonality` | `tall` | Messages by month radar |
| `spend` | `wide` | Spend by pricing category |
| `connection` | `wide` | WhatsApp connection state |
| `sent` | `sm` | Total messages sent |
| `inbound` | `sm` | Total inbound conversations |
| `delivery-rate` | `sm` | Delivery rate percentage |
| `spend-total` | `sm` | Estimated spend |

State handling:

- Analytics and inbox module gates decide whether the board mounts at all.
- Initial load calls `fetchOverview()`; manual refresh passes `true` to force a fresh read.
- Missing readings render as blank cards rather than zeros.
- Unavailable Meta sections are listed in a warning banner.
- Layout reset clears localStorage and remounts the grid.

**Section sources**
- [dashboard-board.tsx:38-49](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L38-L49)
- [dashboard-board.tsx:50-64](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L50-L64)
- [dashboard-board.tsx:65-125](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L65-L125)
- [dashboard-board.tsx:127-285](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L127-L285)
- [dashboard-board.tsx:287-429](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L287-L429)
- [dashboard-board.tsx:431-522](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L431-L522)

### WhatsApp/AOTMS Dashboard Charts

The chart library is hand-rolled SVG with no external chart dependency. Only theme tokens are consumed, so every number colour is a prop. Cards measure themselves with `ResizeObserver` and fill whatever cell the draggable grid hands them.

Chart types:

| Component | Input | Output |
|---|---|---|
| `TrendCard` | Label, value, delta, note, caption, series | Line chart with gradient fill, animated draw, hover crosshair, and tooltip |
| `FlowCard` | Title, total, note, inbound, outbound, optional prior series | Dual wave chart with half-hour buckets folded into hours |
| `SeasonalityCard` | Title, months, current, optional previous | Radar chart using a low-order Fourier fit |
| `ChartCard` | Title, meta, children, footer, className | Shared card chrome with heading and spacing |

Shared utilities include `CountUp` for animated totals, `smooth` for Catmull-Rom cubic bezier paths, `useTip` for positioned tooltips, `useReducedMotion` for `prefers-reduced-motion`, and `CHART_COLORS` for brand, blue, and lime series colors.

**Section sources**
- [charts.tsx:1-13](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L1-L13)
- [charts.tsx:34-44](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L34-L44)
- [charts.tsx:48-79](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L48-L79)
- [charts.tsx:98-134](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L98-L134)
- [charts.tsx:136-211](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L136-L211)
- [charts.tsx:215-240](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L215-L240)
- [charts.tsx:266-482](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L266-L482)
- [charts.tsx:484-665](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L484-L665)
- [charts.tsx:667-800](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L667-L800)

### WhatsApp/AOTMS Dashboard Panels

Two non-chart widgets complete the dashboard grid. Both read live state rather than sample data.

| Widget | Source | Behavior |
|---|---|---|
| `SetupWidget` | `useOnboardingProgress` | Ordered checklist with progress counter, icons, completion badges, and links to each step |
| `ConnectionWidget` | `useWhatsAppStatus` | Business account, phone number, webhook state, verified name, quality rating, and action link |

The connection widget distinguishes four states: live, pending, error, and not connected. Error text surfaces Meta’s rejection reason when available.

**Section sources**
- [panels.tsx:16-21](file://whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx#L16-L21)
- [panels.tsx:23-99](file://whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx#L23-L99)
- [panels.tsx:101-181](file://whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx#L101-L181)

### WhatsApp/AOTMS Spend Card

The spend card renders Meta’s billing breakdown by pricing category. A dash means volume was reported without a cost, not zero cost. Unknown currency codes render digits only instead of guessing a symbol.

Rendering rules:

- `rows === null` means Meta did not answer the pricing read; the rest of the screen stays unaffected.
- Empty rows mean no priced messages have arrived in the window.
- Total is `null` when no row carries a cost, and the header shows “Volume only”.
- Category labels convert snake_case to title case.

**Section sources**
- [spend-card.tsx:6-13](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx#L6-L13)
- [spend-card.tsx:14-84](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx#L14-L84)
- [spend-card.tsx:86-99](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx#L86-L99)

### WhatsApp/AOTMS Workspace Navigation Registry

The navigation configuration remains the single source of truth for the workspace chrome. Each item has a title, href, description, icon, optional module key, and optional status key. Groups mirror the product modules, and pages without a module key are always reachable.

Functions derived from this registry include:

- `navForModules`: filters groups and items by the caller’s allowed modules.
- `navItemsForModules`: flattens filtered navigation for the command palette.
- `moduleForPath`: returns the module key for a pathname, or `null` for unregistered pages.
- `getNavItem`: looks up a nav entry by href.
- `isNavItemActive`: matches `/workspace` exactly and other routes by subtree.

**Section sources**
- [workspace-nav.ts:23-50](file://whatsappaotms/frontend/src/config/workspace-nav.ts#L23-L50)
- [workspace-nav.ts:59-202](file://whatsappaotms/frontend/src/config/workspace-nav.ts#L59-L202)
- [workspace-nav.ts:204-268](file://whatsappaotms/frontend/src/config/workspace-nav.ts#L204-L268)

### WhatsApp/AOTMS Workspace Access Endpoints

The workspace controller exposes endpoints used by the shell and team screen. Every endpoint is guarded by Supabase authentication and the workspace roles guard.

Relevant endpoints:

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/workspaces` | Workspace, members, and pending invites |
| GET | `/api/v1/workspaces/access` | Modules the caller may open |
| GET | `/api/v1/workspaces/permissions` | Every role’s modules for the owner |
| PUT | `/api/v1/workspaces/permissions` | Owner toggles for role permissions |
| POST | `/api/v1/workspaces/invitations` | Create invitation token |
| DELETE | `/api/v1/workspaces/invitations/:id` | Revoke invitation |
| POST | `/api/v1/workspaces/invitations/accept` | Join workspace via token |
| PATCH | `/api/v1/workspaces/members/:userId` | Change member role |
| PATCH | `/api/v1/workspaces/members/:userId/profile` | Update member profile |
| DELETE | `/api/v1/workspaces/members/:userId` | Remove member |
| GET | `/api/v1/workspaces/:id/removal` | Removal preview |
| DELETE | `/api/v1/workspaces/:id` | Delete workspace |

The access endpoint answers with the caller’s role, allowed modules, and whether they have a personal WhatsApp connection. The permissions endpoints are owner-only.

**Section sources**
- [workspaces.controller.ts:29-45](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts#L29-L45)
- [workspaces.controller.ts:47-82](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts#L47-L82)
- [workspaces.controller.ts:84-175](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts#L84-L175)

### WhatsApp/AOTMS Profile Service

The profile service returns everything the signed-in shell needs in one round-trip: the mirrored user profile and the workspaces the user can open. It syncs the user from claims and reads workspace memberships ordered by creation time.

**Section sources**
- [auth.service.ts:1-12](file://whatsappaotms/Backend/src/auth/auth.service.ts#L1-L12)
- [auth.service.ts:14-39](file://whatsappaotms/Backend/src/auth/auth.service.ts#L14-L39)

## Architecture Overview

The system has two distinct shells:

1. **Biryani Box staff dashboard**: a React SPA behind `/dashboard`, backed by an Express API that aggregates Prisma data.
2. **WhatsApp/AOTMS workspace shell**: a Next.js chrome with access-controlled sidebar navigation, backed by a NestJS workspace API and a draggable analytics dashboard.

```mermaid
sequenceDiagram
participant User as "Staff User"
participant Router as "App.jsx Router"
participant Protected as "ProtectedRoute"
participant Dashboard as "Dashboard.jsx"
participant Api as "services/api.js"
participant Express as "server.js"
participant Route as "routes/dashboard.js"
participant Reports as "dashboardReports"
participant DB as "Prisma Database"
User->>Router : Navigate to /dashboard
Router->>Protected : Render with allowedRoles
Protected-->>Dashboard : Mount dashboard
Dashboard->>Api : dashboardAPI.commandHub(period)
Api->>Express : GET /api/dashboard/command-hub
Express->>Route : Dispatch route handler
Route->>Reports : revenueTotals, revenueChart, pipelineByStatus, cancelledOrders, topDishes
Reports->>DB : Run aggregated Prisma queries
DB-->>Reports : Raw metrics
Reports-->>Route : Aggregated results
Route-->>Express : { success, data }
Express-->>Api : JSON response
Api-->>Dashboard : Chart, pipeline, top dishes, calendar orders
Dashboard->>Dashboard : Build revenue chart and UI
```

**Diagram sources**
- [App.jsx:86-102](file://biryanibox-frontend/src/App.jsx#L86-L102)
- [Dashboard.jsx:7145-7238](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7145-L7238)
- [api.js:377-386](file://biryanibox-frontend/src/services/api.js#L377-L386)
- [server.js:57-87](file://biryanibox-backend/server.js#L57-L87)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)

## Detailed Component Analysis

### Biryani Box Command Hub Data Flow

The command hub is the central dashboard endpoint. It accepts `period`, optional `from`/`to`, and optional `calendar_date`. It computes start and end dates, then runs four parallel report calls.

```mermaid
flowchart TD
Start(["GET /api/dashboard/command-hub"]) --> ParseQuery["Parse period, from, to, calendar_date"]
ParseQuery --> DateRange["Compute start and end dates"]
DateRange --> ParallelCalls["Run parallel reports:<br/>revenueTotals<br/>revenueChart<br/>pipelineByStatus<br/>cancelledOrders<br/>topDishes"]
ParallelCalls --> PipelineMap["Build pipeline map and totals"]
PipelineMap --> CalendarCheck{"calendar_date provided?"}
CalendarCheck --> |Yes| FetchCalendar["Fetch calendar orders"]
CalendarCheck --> |No| SkipCalendar["Skip calendar data"]
FetchCalendar --> PaidTotal["Sum paid orders for calendar"]
SkipCalendar --> PaidTotal
PaidTotal --> Response["Return success, data, period, charts, pipeline, dishes"]
```

**Diagram sources**
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)

**Section sources**
- [dashboard.js:15-53](file://biryanibox-backend/routes/dashboard.js#L15-L53)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)

### Biryani Box Dashboard UI State Machine

The dashboard manages several independent states: active tab, loading flags, selected period, custom date range, calendar date, hub data, show-all dishes flag, cancelled order visibility, and active section.

```mermaid
stateDiagram-v2
[*] --> Idle
Idle --> Loading : "loadHub(silent=false)"
Loading --> Loaded : "command-hub returns"
Loaded --> PeriodChanged : "change day/week/month/year/custom"
PeriodChanged --> Loading : "loadHub with new period"
Loaded --> CalendarLoaded : "set calendar_date"
CalendarLoaded --> Loading : "loadHub with calendar_date"
Loaded --> ShowAllDishes : "toggle show all dishes"
Loaded --> ToggleCancelled : "toggle cancelled view"
Loaded --> Refresh : "manual refresh"
Refresh --> Loading : "loadHub(false)"
Loading --> Loaded : "response received"
```

**Diagram sources**
- [Dashboard.jsx:7134-7238](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7134-L7238)

**Section sources**
- [Dashboard.jsx:7134-7238](file://biryanibox-frontend/src/pages/Dashboard.jsx#L7134-L7238)

### WhatsApp Workspace Shell Access Gate

The workspace shell gates pages by matching the current pathname to a registered module and comparing it against the caller’s allowed modules.

```mermaid
flowchart TD
Enter(["WorkspaceShell mounts"]) --> AccessProvider["AccessProvider fetches /v1/workspaces/access"]
AccessProvider --> Settled{"Access settled?"}
Settled --> |No| Skeleton["Show page skeleton"]
Settled --> |Yes| ModuleLookup["moduleForPath(pathname)"]
ModuleLookup --> HasModule{"Has registered module?"}
HasModule --> |No| RenderChildren["Render children freely"]
HasModule --> |Yes| Allowed{"Module in allowed list?"}
Allowed --> |Yes| RenderChildren
Allowed --> |No| ModuleUnavailable["Show ModuleUnavailable"]
```

**Diagram sources**
- [workspace-shell.tsx:52-116](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L52-L116)
- [workspace-nav.ts:238-248](file://whatsappaotms/frontend/src/config/workspace-nav.ts#L238-L248)

**Section sources**
- [workspace-shell.tsx:38-116](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L38-L116)
- [workspace-nav.ts:238-268](file://whatsappaotms/frontend/src/config/workspace-nav.ts#L238-L268)

### WhatsApp Dashboard Board State Machine

The dashboard board moves through ownership check, initial load, refresh, error, unavailable connection, and grid rendering states. Layout resets remount the grid to clear persisted order.

```mermaid
stateDiagram-v2
[*] --> OwnershipCheck
OwnershipCheck --> AnalyticsDisabled : "analytics module false"
OwnershipCheck --> Loading : "analytics module true"
AnalyticsDisabled --> GridReady : "owner switches analytics on"
Loading --> DataLoaded : "fetchOverview resolves"
Loading --> ErrorState : "fetchOverview rejects"
DataLoaded --> Connected : "data.connected true"
DataLoaded --> Unavailable : "data.connected false"
Connected --> GridReady : "render DraggableWidgetGrid"
Unavailable --> ConnectAction : "show ConnectWhatsAppAction"
ErrorState --> Loading : "Try again"
GridReady --> Refreshing : "Refresh clicked"
Refreshing --> DataLoaded : "fetchOverview(true) resolves"
GridReady --> Resetting : "Reset layout clicked"
Resetting --> GridReady : "localStorage cleared + key incremented"
```

**Diagram sources**
- [dashboard-board.tsx:65-125](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L65-L125)
- [dashboard-board.tsx:287-429](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L287-L429)

**Section sources**
- [dashboard-board.tsx:65-125](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L65-L125)
- [dashboard-board.tsx:287-429](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L287-L429)

### Biryani Box Background Jobs

Two background jobs run from the Express server:

- **Catering reminder job**: runs every hour and once at startup. It finds catering orders for tomorrow with `pending` or `confirmed` status, notifies staff via in-app notifications, emails owners/managers/chefs, and marks the reminder as sent.
- **Reservation auto-reserve job**: runs every five minutes and once at startup. It finds confirmed reservations within 30 minutes that have not yet reserved a table, updates the table status, notifies the assigned waiter, and notifies managers/owners.

Both jobs use Prisma directly and guard against duplicate processing with boolean flags.

```mermaid
flowchart TD
Boot(["Server starts"]) --> CateringJob["Start catering reminder scheduler"]
Boot --> ReservationJob["Start reservation scheduler"]
CateringJob --> Hourly["Every 60 minutes"]
ReservationJob --> FiveMin["Every 5 minutes"]
Hourly --> FindTomorrow["Find tomorrow's pending/confirmed catering orders"]
FindTomorrow --> NotifyStaff["Notify staff via in-app notifications"]
NotifyStaff --> EmailManagers["Email owners and managers"]
EmailManagers --> EmailChefs["Email chefs"]
EmailChefs --> MarkSent["Mark reminder_24h_sent = true"]
FiveMin --> FindUpcoming["Find confirmed reservations within 30 minutes"]
FindUpcoming --> ReserveTable["Update table status to reserved"]
ReserveTable --> NotifyWaiter["Notify assigned waiter"]
NotifyWaiter --> NotifyManagers["Notify owners and managers"]
NotifyManagers --> MarkReserved["Mark table_reserved = true"]
```

**Diagram sources**
- [server.js:158-292](file://biryanibox-backend/server.js#L158-L292)
- [server.js:294-388](file://biryanibox-backend/server.js#L294-L388)

**Section sources**
- [server.js:158-292](file://biryanibox-backend/server.js#L158-L292)
- [server.js:294-388](file://biryanibox-backend/server.js#L294-L388)

## Dependency Analysis

The dashboard depends on multiple layers. The frontend depends on routing, context hooks, API helpers, and the dashboard page. The backend depends on Express, Prisma, middleware, and report services. The WhatsApp shell depends on the access provider, navigation registry, workspace controller, command palette, notifications menu, sidebar navigation, top bar, dashboard board, charts, panels, and spend card.

```mermaid
graph LR
AppJS["App.jsx"] --> ProtectedRoute["ProtectedRoute"]
AppJS --> DashboardPage["Dashboard.jsx"]
DashboardPage --> ApiClient["services/api.js"]
ApiClient --> DashboardRoute["routes/dashboard.js"]
DashboardRoute --> Reports["dashboardReports"]
DashboardRoute --> Prisma["Prisma Client"]
DashboardRoute --> AuthMiddleware["protect + authorize"]
WorkspaceShell["workspace-shell.tsx"] --> AccessProvider["access-provider.tsx"]
WorkspaceShell --> SidebarNav["sidebar-nav.tsx"]
WorkspaceShell --> TopBar["top-bar.tsx"]
TopBar --> CommandPalette["command-palette.tsx"]
TopBar --> NotificationsMenu["notifications-menu.tsx"]
WorkspaceShell --> DashboardBoard["dashboard-board.tsx"]
DashboardBoard --> Charts["charts.tsx"]
DashboardBoard --> Panels["panels.tsx"]
DashboardBoard --> SpendCard["spend-card.tsx"]
AccessProvider --> WorkspaceController["workspaces.controller.ts"]
WorkspaceController --> AuthService["auth.service.ts"]
WorkspaceController --> PrismaWS["Prisma Client"]
```

**Diagram sources**
- [App.jsx:1-112](file://biryanibox-frontend/src/App.jsx#L1-L112)
- [Dashboard.jsx:1-32](file://biryanibox-frontend/src/pages/Dashboard.jsx#L1-L32)
- [api.js:377-386](file://biryanibox-frontend/src/services/api.js#L377-L386)
- [dashboard.js:1-6](file://biryanibox-backend/routes/dashboard.js#L1-L6)
- [workspace-shell.tsx:1-49](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L1-L49)
- [access-provider.tsx:1-144](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L1-L144)
- [sidebar-nav.tsx:1-179](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L1-L179)
- [top-bar.tsx:1-73](file://whatsappaotms/frontend/src/components/workspace/shell/top-bar.tsx#L1-L73)
- [command-palette.tsx:1-165](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L1-L165)
- [notifications-menu.tsx:1-100](file://whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx#L1-L100)
- [dashboard-board.tsx:1-522](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L1-L522)
- [charts.tsx:1-1175](file://whatsappaotms/frontend/src/components/workspace/dashboard/charts.tsx#L1-L1175)
- [panels.tsx:1-181](file://whatsappaotms/frontend/src/components/workspace/dashboard/panels.tsx#L1-L181)
- [spend-card.tsx:1-99](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx#L1-L99)
- [workspaces.controller.ts:1-38](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts#L1-L38)
- [auth.service.ts:1-12](file://whatsappaotms/Backend/src/auth/auth.service.ts#L1-L12)

**Section sources**
- [dashboard.js:1-6](file://biryanibox-backend/routes/dashboard.js#L1-L6)
- [workspace-shell.tsx:1-49](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L1-L49)
- [workspaces.controller.ts:1-38](file://whatsappaotms/Backend/src/workspaces/workspaces.controller.ts#L1-L38)

## Performance Considerations

Several deliberate optimizations appear in the codebase:

- **Lazy loading staff screens**: The dashboard, delivery dashboard, profile hub, games, and design system are imported only when their route is opened. This avoids downloading roughly 395 kB of staff code for customer visitors.
- **Parallel report calls**: The command hub uses `Promise.all` to fetch revenue chart, pipeline, cancelled orders, and top dishes together.
- **Silent auto-refresh**: The dashboard defines an auto-refresh hook that can run in the background without showing loading spinners.
- **Notification polling interval**: Notifications reload every 15 seconds, while shift status reloads every 60 seconds.
- **Background jobs with guards**: Catering reminders use `reminder_24h_sent` to prevent duplicate emails. Reservation processing uses `table_reserved` to avoid re-processing.
- **Health check touches the database**: The `/api/health` endpoint performs a real Prisma query so a platform cannot report healthy while the database is disconnected.
- **Raw webhook bodies**: Payment and Meta webhook routes keep raw bodies so signature verification works against exact request bytes.
- **Access provider defers mounting**: Disabled modules are never mounted, so their screens do not fire requests destined to fail.
- **Sidebar skeletons**: The sidebar shows placeholder rows while the access answer is in flight instead of flashing every item.
- **Command palette resets on unmount**: Radix unmounts `PaletteBody` on close, so query and cursor state reset without explicit cleanup.
- **Hand-rolled SVG charts**: No chart library is loaded; only theme tokens are consumed and animations respect `prefers-reduced-motion`.
- **Draggable grid persistence**: Layout order is stored in `localStorage` under a versioned key, avoiding repeated server round-trips.
- **Hourly bucket folding**: Half-hour buckets are reduced to 24 hourly entries before rendering the flow chart.
- **Animated draws gated by size**: Charts wait for `ResizeObserver` dimensions before drawing, preventing wasted work on zero-sized containers.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide

Common issues and where to look:

| Symptom | Likely Cause | Where to Check |
|---|---|---|
| Dashboard shows stale numbers | Auto-refresh disabled or network error | `Dashboard.jsx` overview load function and `useAutoRefresh` hook |
| Command hub returns empty chart | Invalid `period`, `from`, or `to` | `dashboard.js` `getDateRange` helper |
| Permission denied on dashboard endpoints | Missing owner or manager role | `dashboard.js` authorization decorator |
| WhatsApp shell shows “module unavailable” | Current user lacks the module | `workspace-shell.tsx` hidden check and `workspace-nav.ts` module registry |
| WhatsApp shell shows nothing during load | Access provider still resolving | `access-provider.tsx` `modules === null` branch |
| Sidebar shows no items | Owner enabled no modules for the role | `sidebar-nav.tsx` empty groups branch |
| Command palette shows all items initially | Access answer not yet resolved | `command-palette.tsx` `modules === null` destinations |
| Notifications badge stuck | Onboarding progress not updated | `notifications-menu.tsx` `useOnboardingProgress` |
| Dashboard board shows analytics disabled | Owner turned off analytics module | `dashboard-board.tsx` `useModule("analytics")` |
| Chart cards blank | Meta refused that reading | `dashboard-board.tsx` `Missing` fallback |
| Spend card shows “Volume only” | Meta reported volume without cost | `spend-card.tsx` `total === null` branch |
| Health endpoint reports degraded | Prisma connection failure | `server.js` `/api/health` handler |
| Payments webhook fails | Missing `RAZORPAY_WEBHOOK_SECRET` | Startup warning in `server.js` |
| WhatsApp webhook rejected | Missing `WHATSAPP_ENCRYPTION_KEY` | Startup warning in `server.js` |
| Duplicate catering email | `reminder_24h_sent` not updated | Catering reminder job update step |
| Reservation alert fires twice | `table_reserved` not set | Reservation job update step |

**Section sources**
- [server.js:91-156](file://biryanibox-backend/server.js#L91-L156)
- [server.js:158-292](file://biryanibox-backend/server.js#L158-L292)
- [server.js:294-388](file://biryanibox-backend/server.js#L294-L388)
- [dashboard.js:55-163](file://biryanibox-backend/routes/dashboard.js#L55-L163)
- [workspace-shell.tsx:52-116](file://whatsappaotms/frontend/src/components/workspace/shell/workspace-shell.tsx#L52-L116)
- [access-provider.tsx:35-71](file://whatsappaotms/frontend/src/components/workspace/access-provider.tsx#L35-L71)
- [sidebar-nav.tsx:73-83](file://whatsappaotms/frontend/src/components/workspace/shell/sidebar-nav.tsx#L73-L83)
- [command-palette.tsx:52-56](file://whatsappaotms/frontend/src/components/workspace/shell/command-palette.tsx#L52-L56)
- [notifications-menu.tsx:21-43](file://whatsappaotms/frontend/src/components/workspace/shell/notifications-menu.tsx#L21-L43)
- [dashboard-board.tsx:75-82](file://whatsappaotms/frontend/src/components/workspace/dashboard/dashboard-board.tsx#L75-L82)
- [spend-card.tsx:21-33](file://whatsappaotms/frontend/src/components/workspace/dashboard/spend-card.tsx#L21-L33)

## Conclusion

The workspace shell and dashboard layer combines three cooperating systems:

- The **Biryani Box Express backend** provides authenticated dashboard aggregation endpoints and reliable background jobs.
- The **Biryani Box React frontend** renders a role-aware staff dashboard with lazy loading, live kitchen flow, notifications, and a command hub built from Prisma-backed reports.
- The **WhatsApp/AOTMS workspace shell** provides a separate signed-in chrome with access-controlled navigation, module gating, command palette, notification feed, and owner-only permission management.
- The **WhatsApp/AOTMS dashboard board** presents live Meta analytics through a draggable grid of hand-rolled SVG charts, setup and connection panels, and a pricing breakdown card.

Together they ensure that navigation, permissions, dashboard metrics, background automation, and analytics presentation are consistent between the frontend chrome and the backend services.