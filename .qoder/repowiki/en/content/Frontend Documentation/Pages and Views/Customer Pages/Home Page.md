# Home Page

<cite>
**Referenced Files in This Document**
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [ScrollytellingStage.jsx](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx)
- [IngredientsSection.jsx](file://biryanibox-frontend/src/components/landing/IngredientsSection.jsx)
- [CraftSection.jsx](file://biryanibox-frontend/src/components/landing/CraftSection.jsx)
- [MenuSection.jsx](file://biryanibox-frontend/src/components/landing/MenuSection.jsx)
- [QrAccessSection.jsx](file://biryanibox-frontend/src/components/landing/QrAccessSection.jsx)
- [ContactSection.jsx](file://biryanibox-frontend/src/components/landing/ContactSection.jsx)
- [LandingFooter.jsx](file://biryanibox-frontend/src/components/landing/LandingFooter.jsx)
- [landingData.js](file://biryanibox-frontend/src/data/landingData.js)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [Announcements.js](file://biryanibox-backend/routes/Announcements.js)
- [Feedback.js](file://biryanibox-backend/routes/Feedback.js)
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
This document explains the Home page implementation for Biryani Box, focusing on the Hero section with scroll-driven animation, menu browsing and filtering, promotional and informational sections, and integration points for announcements and feedback. It also covers state management patterns, API usage, responsive design considerations, and performance optimizations.

## Project Structure
The Home page is composed of a top-level page component that orchestrates several landing components:
- ScrollytellingStage: Hero section with scroll-linked frame animation and callouts
- IngredientsSection: Ingredient layers showcase
- CraftSection: Heritage and craft pillars
- MenuSection: Full menu browsing with search, diet filters, category tabs, and add-to-cart
- QrAccessSection: QR code generator for public URL
- ContactSection: Private dining and catering inquiry form
- LandingFooter: Navigation to sections and pages

```mermaid
graph TB
Home["Home.jsx"] --> Scrolly["ScrollytellingStage.jsx"]
Home --> Ingredients["IngredientsSection.jsx"]
Home --> Craft["CraftSection.jsx"]
Home --> Menu["MenuSection.jsx"]
Home --> QR["QrAccessSection.jsx"]
Home --> Contact["ContactSection.jsx"]
Home --> Footer["LandingFooter.jsx"]
Menu --> Cart["useCart()"]
Menu --> Orders["useOrders()"]
Home --> Orders
Contact --> Api["services/api.js"]
QR --> SiteCfg["siteConfig (URL helpers)"]
```

**Diagram sources**
- [Home.jsx:141-295](file://biryanibox-frontend/src/pages/Home.jsx#L141-L295)
- [ScrollytellingStage.jsx:64-424](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx#L64-L424)
- [IngredientsSection.jsx:4-35](file://biryanibox-frontend/src/components/landing/IngredientsSection.jsx#L4-L35)
- [CraftSection.jsx:4-43](file://biryanibox-frontend/src/components/landing/CraftSection.jsx#L4-L43)
- [MenuSection.jsx:16-329](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L16-L329)
- [QrAccessSection.jsx:12-243](file://biryanibox-frontend/src/components/landing/QrAccessSection.jsx#L12-L243)
- [ContactSection.jsx:11-173](file://biryanibox-frontend/src/components/landing/ContactSection.jsx#L11-L173)
- [LandingFooter.jsx:4-64](file://biryanibox-frontend/src/components/landing/LandingFooter.jsx#L4-L64)

**Section sources**
- [Home.jsx:141-295](file://biryanibox-frontend/src/pages/Home.jsx#L141-L295)

## Core Components
- Hero Section (ScrollytellingStage): Scroll-driven animated reveal using preloaded frames, beat-based editorial overlays, callouts, and CTAs.
- Ingredients Section (IngredientsSection): Displays layered ingredient cards sourced from static data.
- Craft Section (CraftSection): Highlights heritage metrics and process pillars.
- Menu Section (MenuSection): Search, diet filter, category tabs, availability checks, add-to-cart, and cart quantity controls.
- QR Access Section (QrAccessSection): Validates and binds a public HTTPS URL, generates downloadable PNG/SVG QR codes.
- Contact Section (ContactSection): Submits private dining/catering inquiries via API.
- Footer (LandingFooter): Smooth-scroll navigation and links to other pages.

**Section sources**
- [ScrollytellingStage.jsx:64-424](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx#L64-L424)
- [IngredientsSection.jsx:4-35](file://biryanibox-frontend/src/components/landing/IngredientsSection.jsx#L4-L35)
- [CraftSection.jsx:4-43](file://biryanibox-frontend/src/components/landing/CraftSection.jsx#L4-L43)
- [MenuSection.jsx:16-329](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L16-L329)
- [QrAccessSection.jsx:12-243](file://biryanibox-frontend/src/components/landing/QrAccessSection.jsx#L12-L243)
- [ContactSection.jsx:11-173](file://biryanibox-frontend/src/components/landing/ContactSection.jsx#L11-L173)
- [LandingFooter.jsx:4-64](file://biryanibox-frontend/src/components/landing/LandingFooter.jsx#L4-L64)

## Architecture Overview
The Home page composes multiple sections into a single scrollable experience. The Hero uses a canvas-based frame sequence driven by scroll position. The Menu section integrates with global cart and order contexts. Contact and QR sections handle user input and external integrations (QR generation, API submission).

```mermaid
sequenceDiagram
participant User as "User"
participant Home as "Home.jsx"
participant Stage as "ScrollytellingStage.jsx"
participant Menu as "MenuSection.jsx"
participant Cart as "useCart()"
participant Orders as "useOrders()"
participant API as "services/api.js"
User->>Home : Open Home page
Home->>Orders : Read menu and orders
Home->>Stage : Render hero with callbacks
User->>Stage : Scroll through beats
Stage-->>Home : onOrderNow / onExploreMenu
Home->>Cart : addToCart(signature item)
Home->>API : Navigate to cart or scroll to menu
User->>Menu : Filter/search items
Menu->>Cart : Add/remove items
Menu->>Orders : Read menu data
User->>API : Submit contact form (via ContactSection)
```

**Diagram sources**
- [Home.jsx:141-295](file://biryanibox-frontend/src/pages/Home.jsx#L141-L295)
- [ScrollytellingStage.jsx:64-424](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx#L64-L424)
- [MenuSection.jsx:16-329](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L16-L329)
- [api.js:210-228](file://biryanibox-frontend/src/services/api.js#L210-L228)

## Detailed Component Analysis

### Hero Section (ScrollytellingStage)
- Scroll-linked animation: Computes progress from scroll position, maps to target frame index, and draws best available frame onto a Retina-aware canvas.
- Progressive loading: Preloads frames in interleaved batches; shows first frame immediately; displays a preload pill until near completion.
- Editorial beats: Overlay text blocks fade in/out based on progress ranges; includes CTAs at final beat.
- Callouts: Exploded-diagram annotations appear during the middle range.
- Accessibility and performance: Respects reduced motion and low memory devices; disables heavy animation when needed.

```mermaid
flowchart TD
Start(["Mount ScrollytellingStage"]) --> Detect["Detect device config<br/>mobile vs desktop, reduced motion"]
Detect --> LoadFrames["Preload frames in batches<br/>first frame ready early"]
LoadFrames --> DrawLoop["requestAnimationFrame loop<br/>smooth interpolation to target frame"]
DrawLoop --> ScrollTrack["Track scroll progress<br/>compute target frame index"]
ScrollTrack --> BeatState["Compute beat opacity/translateY"]
BeatState --> Render["Draw frame + overlay callouts + beats"]
Render --> End(["Unmount on cleanup"])
```

**Diagram sources**
- [ScrollytellingStage.jsx:64-424](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx#L64-L424)

**Section sources**
- [ScrollytellingStage.jsx:64-424](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx#L64-L424)
- [landingData.js:1-149](file://biryanibox-frontend/src/data/landingData.js#L1-L149)

### Ingredients Section
- Renders a grid of ingredient cards with order, origin, accent styling, and description.
- Data comes from static content array.

**Section sources**
- [IngredientsSection.jsx:4-35](file://biryanibox-frontend/src/components/landing/IngredientsSection.jsx#L4-L35)
- [landingData.js:57-130](file://biryanibox-frontend/src/data/landingData.js#L57-L130)

### Craft Section
- Presents heritage pillars with numeric metrics and descriptive body copy.
- Includes a CTA button to explore the menu.

**Section sources**
- [CraftSection.jsx:4-43](file://biryanibox-frontend/src/components/landing/CraftSection.jsx#L4-L43)
- [landingData.js:132-148](file://biryanibox-frontend/src/data/landingData.js#L132-L148)

### Menu Section (PopularItems / AllItemsList)
- Filters:
  - Category tabs derived dynamically from menu data.
  - Diet filter toggles between all, veg, and non-veg.
  - Text search across name, description, and category.
- Availability:
  - Considers is_available/available flags and stock levels.
- Add-to-Cart:
  - Adds items to global cart context; shows quantity stepper once added.
  - Provides quick checkout navigation.
- Responsive:
  - Shows mobile cart bar when items are present.

```mermaid
flowchart TD
A["MenuSection mount"] --> B["Read menu from useOrders()"]
B --> C["Build categories and counts"]
C --> D["Apply activeCategory, dietFilter, searchQuery"]
D --> E{"visibleItems computed"}
E --> |Empty| F["Show empty state"]
E --> |Has items| G["Render cards with images, badges, price"]
G --> H{"Add to Cart?"}
H --> |Yes| I["addToCart(item) + show 'Added'"]
H --> |No| J["Stepper if already in cart"]
I --> K["Navigate to cart or stay"]
J --> K
```

**Diagram sources**
- [MenuSection.jsx:16-329](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L16-L329)

**Section sources**
- [MenuSection.jsx:16-329](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L16-L329)

### QR Access Section
- Validates and binds a public HTTPS URL; persists choice locally.
- Generates high-quality PNG and SVG QR codes for the bound URL.
- Provides download actions and clear/reset functionality.

**Section sources**
- [QrAccessSection.jsx:12-243](file://biryanibox-frontend/src/components/landing/QrAccessSection.jsx#L12-L243)

### Contact Section
- Form fields: name, email, occasion, preferred date, notes.
- Submits via contactAPI.send; shows success state and error handling.

**Section sources**
- [ContactSection.jsx:11-173](file://biryanibox-frontend/src/components/landing/ContactSection.jsx#L11-L173)
- [api.js:231-236](file://biryanibox-frontend/src/services/api.js#L231-L236)

### Footer
- Smooth-scroll anchors to sections and navigates to other pages (reservations, gift cards, catering).

**Section sources**
- [LandingFooter.jsx:4-64](file://biryanibox-frontend/src/components/landing/LandingFooter.jsx#L4-L64)

## Dependency Analysis
- Contexts:
  - useCart: provides cart state and add/remove operations used by MenuSection and Home’s “Order Now” flow.
  - useOrders: provides menu and orders data consumed by Home and MenuSection.
- Services:
  - api.js exposes endpoints for announcements, feedback, contact, and more.
- Backend routes:
  - Announcements route supports public listing with role targeting and offer resolution.
  - Feedback route handles creation, read marking, replies, and deletion.

```mermaid
graph LR
Home["Home.jsx"] --> CartCtx["useCart()"]
Home --> OrdersCtx["useOrders()"]
Menu["MenuSection.jsx"] --> CartCtx
Menu --> OrdersCtx
Contact["ContactSection.jsx"] --> Api["services/api.js"]
Api --> Ann["Announcements.js"]
Api --> Fed["Feedback.js"]
```

**Diagram sources**
- [Home.jsx:141-295](file://biryanibox-frontend/src/pages/Home.jsx#L141-L295)
- [MenuSection.jsx:16-329](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L16-L329)
- [ContactSection.jsx:11-173](file://biryanibox-frontend/src/components/landing/ContactSection.jsx#L11-L173)
- [api.js:210-228](file://biryanibox-frontend/src/services/api.js#L210-L228)
- [Announcements.js:93-121](file://biryanibox-backend/routes/Announcements.js#L93-L121)
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)

**Section sources**
- [api.js:210-228](file://biryanibox-frontend/src/services/api.js#L210-L228)
- [Announcements.js:93-121](file://biryanibox-backend/routes/Announcements.js#L93-L121)
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)

## Performance Considerations
- Hero animation:
  - Uses requestAnimationFrame for smooth drawing and avoids unnecessary redraws by tracking last drawn frame.
  - Progressive batched image loading improves perceived performance; first frame shown quickly.
  - Reduced motion and low-memory detection disable heavy animations on constrained devices.
- Canvas sizing:
  - DPR-aware canvas resizing prevents blurry rendering and excessive memory use.
- Menu filtering:
  - useMemo computes visible items, category counts, and cart quantity map to avoid re-computation on every render.
- Image fallbacks:
  - Menu images include local fallbacks and a hero fallback to prevent broken visuals.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Hero not animating:
  - Check device config detection and whether reduced motion or low memory mode is enabled.
  - Ensure frames are loading; verify preload pill disappears and first frame becomes ready.
- Menu items not appearing:
  - Verify menu data is loaded via useOrders(); confirm availability flags and stock values.
  - Confirm category and diet filters are not excluding all items.
- Add-to-Cart issues:
  - Ensure addToCart receives required fields (id/_id, name, price, category, image).
  - Check cart context updates and navigation to cart.
- Contact form errors:
  - Inspect network responses from contactAPI.send; validate required fields and server status.
- QR code not generating:
  - Ensure a valid public HTTPS URL is bound; localhost/private IPs are blocked intentionally.

**Section sources**
- [ScrollytellingStage.jsx:77-162](file://biryanibox-frontend/src/components/landing/ScrollytellingStage.jsx#L77-L162)
- [MenuSection.jsx:78-124](file://biryanibox-frontend/src/components/landing/MenuSection.jsx#L78-L124)
- [ContactSection.jsx:21-41](file://biryanibox-frontend/src/components/landing/ContactSection.jsx#L21-L41)
- [QrAccessSection.jsx:71-102](file://biryanibox-frontend/src/components/landing/QrAccessSection.jsx#L71-L102)

## Conclusion
The Home page delivers an immersive, scroll-driven hero experience, robust menu browsing with advanced filtering, and practical utilities like QR generation and contact forms. State is managed through shared contexts, while API integrations provide backend connectivity for announcements and feedback. Performance-conscious techniques ensure smooth interactions across devices.

[No sources needed since this section summarizes without analyzing specific files]