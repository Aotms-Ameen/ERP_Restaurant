# AOTMS Marketing Site

<cite>
**Referenced Files in This Document**
- [package.json](file://AOTMS/package.json)
- [vite.config.js](file://AOTMS/vite.config.js)
- [index.html](file://AOTMS/index.html)
- [main.jsx](file://AOTMS/src/main.jsx)
- [App.jsx](file://AOTMS/src/App.jsx)
- [ScrollytellingStage.jsx](file://AOTMS/src/components/ScrollytellingStage.jsx)
- [Navbar.jsx](file://AOTMS/src/components/Navbar.jsx)
- [MenuSection.jsx](file://AOTMS/src/components/MenuSection.jsx)
- [IngredientsSection.jsx](file://AOTMS/src/components/IngredientsSection.jsx)
- [CraftSection.jsx](file://AOTMS/src/components/CraftSection.jsx)
- [QrAccessSection.jsx](file://AOTMS/src/components/QrAccessSection.jsx)
- [ContactSection.jsx](file://AOTMS/src/components/ContactSection.jsx)
- [Footer.jsx](file://AOTMS/src/components/Footer.jsx)
- [siteConfig.js](file://AOTMS/src/config/siteConfig.js)
- [biryaniData.js](file://AOTMS/src/data/biryaniData.js)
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
AOTMS is a standalone React marketing and ordering site that showcases the brand story, presents an interactive menu, and enables local cart-based ordering without requiring a backend. It uses scroll-driven storytelling to reveal the signature handi, provides QR code generation for instant mobile access, and keeps all cart state in the browser for fast, dependency-free interactions. The site is built with Vite, optimized for performance, and designed to be deployed as a static marketing asset alongside the main application.

## Project Structure
The AOTMS project is organized into clear layers:
- Build configuration and entry points define the Vite setup and HTML shell.
- The root App component composes the page sections and manages global cart state.
- Feature components implement the hero reveal, navigation, menu, ingredients, craft, QR access, contact, and footer.
- Configuration and data modules centralize URL resolution, asset paths, and content.

```mermaid
graph TB
A["index.html"] --> B["main.jsx"]
B --> C["App.jsx"]
C --> D["Navbar.jsx"]
C --> E["ScrollytellingStage.jsx"]
C --> F["IngredientsSection.jsx"]
C --> G["CraftSection.jsx"]
C --> H["MenuSection.jsx"]
C --> I["QrAccessSection.jsx"]
C --> J["ContactSection.jsx"]
C --> K["Footer.jsx"]
H --> L["biryaniData.js"]
E --> L
I --> M["siteConfig.js"]
H --> M
```

**Diagram sources**
- [index.html:1-24](file://AOTMS/index.html#L1-L24)
- [main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

**Section sources**
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [index.html:1-24](file://AOTMS/index.html#L1-L24)
- [main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)

## Core Components
- App orchestrates global state (cart), drawer visibility, smooth scrolling, and section composition. It persists cart to localStorage and exposes handlers for adding, updating, removing, and clearing items.
- ScrollytellingStage renders a canvas-backed frame animation driven by scroll progress, with progressive preloading, reduced-motion support, callouts, editorial beats, and chapter rail navigation.
- Navbar provides responsive navigation, active view awareness, and quick access to the cart or menu.
- MenuSection displays categorized menu items, supports filtering, inline quantity controls, and checkout triggers.
- IngredientsSection presents layered ingredient cards with origin and description.
- CraftSection communicates the brand’s craft pillars and includes a call-to-action.
- QrAccessSection validates public HTTPS URLs, generates PNG/SVG QR codes, and offers downloads.
- ContactSection handles a simple inquiry form with success feedback.
- Footer links to key sections and reinforces branding.

**Section sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)

## Architecture Overview
The marketing site is a single-page React application composed of declarative sections. Global state lives in App and flows down via props. Data and configuration are centralized. Asset paths and deployment URLs are resolved through a shared config module. The build pipeline uses Vite for development and production builds.

```mermaid
graph TB
subgraph "Build & Entry"
P["package.json scripts"]
V["vite.config.js"]
H["index.html"]
M["main.jsx"]
end
subgraph "Application Shell"
A["App.jsx"]
N["Navbar.jsx"]
S["ScrollytellingStage.jsx"]
I["IngredientsSection.jsx"]
C["CraftSection.jsx"]
U["MenuSection.jsx"]
Q["QrAccessSection.jsx"]
T["ContactSection.jsx"]
F["Footer.jsx"]
end
subgraph "Data & Config"
D["biryaniData.js"]
Z["siteConfig.js"]
end
P --> V
H --> M
M --> A
A --> N
A --> S
A --> I
A --> C
A --> U
A --> Q
A --> T
A --> F
U --> D
S --> D
Q --> Z
U --> Z
```

**Diagram sources**
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [index.html:1-24](file://AOTMS/index.html#L1-L24)
- [main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

## Detailed Component Analysis

### App: Global State and Composition
App initializes the cart from localStorage, persists changes, computes totals, and exposes handlers for adding, updating, removing, and clearing items. It coordinates smooth scrolling between sections and opens the checkout drawer based on cart state.

```mermaid
flowchart TD
Start(["App Mount"]) --> InitCart["Initialize cart from localStorage"]
InitCart --> Persist["Persist cart on change"]
Persist --> ComputeTotal["Compute totalItems"]
ComputeTotal --> Render["Render Navbar + Sections + Footer"]
Render --> UserAction{"User Action?"}
UserAction --> |Add Item| AddToCart["handleAddToCart()"]
UserAction --> |Update Qty| UpdateQty["handleUpdateQty()"]
UserAction --> |Remove Item| RemoveItem["handleRemoveItem()"]
UserAction --> |Clear Cart| ClearCart["handleClearCart()"]
UserAction --> |Order Now| OrderNow["handleHeroOrderNow()"]
AddToCart --> Persist
UpdateQty --> Persist
RemoveItem --> Persist
ClearCart --> Persist
OrderNow --> OpenDrawer["Open Checkout Drawer"]
```

**Diagram sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

**Section sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

### ScrollytellingStage: Scroll-Driven Storytelling
This component implements a high-performance, canvas-based frame animation tied to scroll position. It detects device capabilities, progressively loads frames, interpolates current frame, and overlays editorial beats and callouts.

Key behaviors:
- Progressive interleaved loading of frames with milestones and batched requests.
- Smooth interpolation using requestAnimationFrame and clamping.
- Reduced-motion and low-memory detection to disable heavy rendering.
- Callout opacity and beat transitions computed from scroll progress.
- Chapter rail allows jumping to specific beats.

```mermaid
sequenceDiagram
participant User as "User Scroll"
participant Stage as "ScrollytellingStage"
participant Canvas as "Canvas Renderer"
participant Loader as "Frame Preloader"
participant UI as "Beats & Callouts"
User->>Stage : Scroll events
Stage->>Stage : Compute progress and target frame
Stage->>Loader : Request frames (interleaved order)
Loader-->>Stage : Frames cached progressively
Stage->>Canvas : Draw best available frame
Canvas-->>Stage : Frame drawn
Stage->>UI : Update beat opacity and translations
UI-->>User : Visual storytelling updates
```

**Diagram sources**
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)

**Section sources**
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)

### Navbar: Responsive Navigation and Cart Access
Navbar tracks scroll state, toggles mobile menu, and routes navigation to sections. It shows a bag pill when items exist and provides an “Order Now” action that either opens the cart or navigates to the menu.

```mermaid
flowchart TD
NavStart(["Mount Navbar"]) --> TrackScroll["Track scrollY > threshold"]
TrackScroll --> ToggleVisibility["Toggle navbar visibility class"]
ToggleVisibility --> Links["Render nav links"]
Links --> Actions["Render actions: Bag pill, Order Now, Mobile toggle"]
Actions --> ClickHandler{"Link or Action clicked?"}
ClickHandler --> |Link| Navigate["onNavigate('home', sectionId)"]
ClickHandler --> |Bag| OpenCart["onOpenCart()"]
ClickHandler --> |Order Now| Decide{"cartCount > 0?"}
Decide --> |Yes| OpenCart
Decide --> |No| NavigateToMenu["onNavigate('home', 'menu')"]
```

**Diagram sources**
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)

**Section sources**
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)

### MenuSection: Interactive Menu Presentation
MenuSection filters items by category, computes cart quantities and subtotal, and provides add/update/remove controls per item. It also exposes a checkout button and a mobile cart bar.

```mermaid
flowchart TD
MenuStart(["Mount MenuSection"]) --> Filter["Filter MENU_ITEMS by activeCategory"]
Filter --> MapCart["Map cart entries to qty map"]
MapCart --> Subtotal["Compute cartSubtotal"]
Subtotal --> RenderGrid["Render menu grid"]
RenderGrid --> AddClick{"Add to Cart clicked?"}
AddClick --> |Yes| AddItem["onAddToCart(item)"]
AddItem --> Feedback["Show recently added feedback"]
RenderGrid --> QtyControls{"Quantity controls clicked?"}
QtyControls --> |Increase| Inc["onUpdateQty(id, qty+1)"]
QtyControls --> |Decrease| Dec["onUpdateQty(id, qty-1)"]
Dec --> |qty <= 0| Remove["onUpdateQty(id, 0) -> remove"]
RenderGrid --> CheckoutClick{"Checkout clicked?"}
CheckoutClick --> |Yes| OpenCheckout["onOpenCheckout()"]
```

**Diagram sources**
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)

**Section sources**
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)

### IngredientsSection: Layered Ingredient Cards
IngredientsSection renders a structured grid of ingredient layers with order, origin, name, and description. It is purely presentational and consumes data from the shared data module.

**Section sources**
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [biryaniData.js:57-130](file://AOTMS/src/data/biryaniData.js#L57-L130)

### CraftSection: Brand Craft Pillars
CraftSection presents the brand’s craft narrative and metrics, including a quote and a call-to-action button that navigates to the menu.

**Section sources**
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [biryaniData.js:132-148](file://AOTMS/src/data/biryaniData.js#L132-L148)

### QrAccessSection: QR Code Integration
QrAccessSection validates public HTTPS URLs, resolves the final deployed URL, and generates both PNG and SVG QR codes. It supports downloading assets and clears stored custom URLs safely.

```mermaid
flowchart TD
QRStart(["Mount QrAccessSection"]) --> LoadSaved["Load saved custom URL from localStorage"]
LoadSaved --> Validate["Validate URL with isValidPublicHttpsUrl()"]
Validate --> Resolve["resolveDeployedSiteUrl()"]
Resolve --> Generate{"activeUrl valid?"}
Generate --> |Yes| GenPNG["QRCode.toDataURL()"]
Generate --> |Yes| GenSVG["QRCode.toString(type='svg')"]
GenPNG --> SetState["Set pngDataUrl and svgMarkup"]
GenSVG --> SetState
SetState --> Downloads["Download PNG / Print SVG"]
Generate --> |No| Pending["Show pending message"]
```

**Diagram sources**
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

**Section sources**
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

### ContactSection: Inquiry Form
ContactSection manages a simple form with name, email, and occasion selection. On submit, it shows a confirmation state with a reset option.

**Section sources**
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)

### Footer: Navigation Reinforcement
Footer provides consistent navigation links to core sections and reinforces brand identity.

**Section sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)

## Dependency Analysis
The marketing site has minimal external dependencies beyond React and utility libraries. Data and configuration are centralized to reduce coupling.

```mermaid
graph LR
App["App.jsx"] --> Navbar["Navbar.jsx"]
App --> ScrollytellingStage["ScrollytellingStage.jsx"]
App --> IngredientsSection["IngredientsSection.jsx"]
App --> CraftSection["CraftSection.jsx"]
App --> MenuSection["MenuSection.jsx"]
App --> QrAccessSection["QrAccessSection.jsx"]
App --> ContactSection["ContactSection.jsx"]
App --> Footer["Footer.jsx"]
MenuSection --> Data["biryaniData.js"]
ScrollytellingStage --> Data
QrAccessSection --> Config["siteConfig.js"]
MenuSection --> Config
```

**Diagram sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

**Section sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

## Performance Considerations
- Canvas rendering uses requestAnimationFrame and nearest-frame fallbacks to maintain smoothness during rapid scrolling.
- Progressive frame loading prioritizes the first frame and milestones, then streams remaining frames in batches.
- Reduced-motion and low-memory detection disable heavy rendering on constrained devices.
- Images use lazy loading and async decoding; error fallbacks prevent broken visuals.
- LocalStorage persistence avoids network calls and keeps cart operations instantaneous.
- Vite base path configuration ensures correct asset resolution for root or subpath deployments.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- QR code not generating: Ensure a valid public HTTPS URL is provided or deployed. The validator rejects localhost, loopback, private IPs, and non-HTTPS schemes.
- Assets not loading under subpath deployment: Verify BASE_URL handling in the asset resolver and ensure images and frames are served under the configured base.
- Cart not persisting: Check localStorage availability and quota errors; the app ignores storage failures gracefully.
- Hero animation stuttering: On low-power devices, the component disables canvas rendering and falls back to a static image.

**Section sources**
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

## Conclusion
AOTMS delivers a polished, performant marketing experience with scroll-driven storytelling, an interactive menu, and QR-enabled mobile access. Its architecture emphasizes clarity, separation of concerns, and local-first cart management. With Vite-based builds, robust asset resolution, and careful performance optimizations, the site is ready for deployment as a standalone marketing asset.