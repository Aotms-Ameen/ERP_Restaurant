# AOTMS Documentation

<cite>
**Referenced Files in This Document**
- [package.json](file://AOTMS/package.json)
- [vite.config.js](file://AOTMS/vite.config.js)
- [main.jsx](file://AOTMS/src/main.jsx)
- [App.jsx](file://AOTMS/src/App.jsx)
- [biryaniData.js](file://AOTMS/src/data/biryaniData.js)
- [siteConfig.js](file://AOTMS/src/config/siteConfig.js)
- [ScrollytellingStage.jsx](file://AOTMS/src/components/ScrollytellingStage.jsx)
- [IngredientsSection.jsx](file://AOTMS/src/components/IngredientsSection.jsx)
- [CraftSection.jsx](file://AOTMS/src/components/CraftSection.jsx)
- [MenuSection.jsx](file://AOTMS/src/components/MenuSection.jsx)
- [QrAccessSection.jsx](file://AOTMS/src/components/QrAccessSection.jsx)
- [ContactSection.jsx](file://AOTMS/src/components/ContactSection.jsx)
- [Navbar.jsx](file://AOTMS/src/components/Navbar.jsx)
- [Footer.jsx](file://AOTMS/src/components/Footer.jsx)
- [CheckoutDrawer.jsx](file://AOTMS/src/components/CheckoutDrawer.jsx)
- [build-frames.mjs](file://AOTMS/scripts/build-frames.mjs)
- [fetch-menu-images.mjs](file://AOTMS/scripts/fetch-menu-images.mjs)
- [generate-qr.mjs](file://AOTMS/scripts/generate-qr.mjs)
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
AOTMS is a standalone marketing and ordering single-page application built with React and Vite. It presents an immersive scroll-driven dish reveal, detailed ingredient storytelling, a curated menu with local cart management, QR-based mobile access, and contact integration. The app intentionally avoids backend dependencies for core ordering flows by persisting the cart in the browser and generating downloadable QR assets for deployment.

## Project Structure
The AOTMS project is organized into:
- Build configuration and scripts under `AOTMS/`
- React source code under `AOTMS/src/`
- Static assets under `AOTMS/public/`
- Node scripts for frame generation, image fetching, and QR creation under `AOTMS/scripts/`

```mermaid
graph TB
subgraph "Build & Config"
P["package.json"]
V["vite.config.js"]
end
subgraph "Source"
M["src/main.jsx"]
A["src/App.jsx"]
D["src/data/biryaniData.js"]
C["src/config/siteConfig.js"]
S["src/components/ScrollytellingStage.jsx"]
I["src/components/IngredientsSection.jsx"]
G["src/components/CraftSection.jsx"]
N["src/components/MenuSection.jsx"]
Q["src/components/QrAccessSection.jsx"]
T["src/components/ContactSection.jsx"]
NB["src/components/Navbar.jsx"]
F["src/components/Footer.jsx"]
CD["src/components/CheckoutDrawer.jsx"]
end
subgraph "Scripts"
BF["scripts/build-frames.mjs"]
FI["scripts/fetch-menu-images.mjs"]
GQR["scripts/generate-qr.mjs"]
end
subgraph "Public"
FR["public/frames/*"]
IM["public/images/menu/*"]
QR["public/qr/*"]
end
M --> A
A --> S
A --> I
A --> G
A --> N
A --> Q
A --> T
A --> NB
A --> F
A --> CD
A --> D
A --> C
S --> FR
N --> IM
Q --> C
BF --> FR
FI --> IM
GQR --> QR
```

**Diagram sources**
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [CheckoutDrawer.jsx:1-280](file://AOTMS/src/components/CheckoutDrawer.jsx#L1-L280)
- [build-frames.mjs:1-218](file://AOTMS/scripts/build-frames.mjs#L1-L218)
- [fetch-menu-images.mjs:1-120](file://AOTMS/scripts/fetch-menu-images.mjs#L1-L120)
- [generate-qr.mjs:1-68](file://AOTMS/scripts/generate-qr.mjs#L1-L68)

**Section sources**
- [package.json:1-25](file://AOTMS/package.json#L1-L25)
- [vite.config.js:1-11](file://AOTMS/vite.config.js#L1-L11)
- [main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)

## Core Components
- App orchestrates routing via smooth scrolling, manages local cart state, and composes all sections.
- ScrollytellingStage renders a canvas-backed animated sequence driven by scroll progress, with progressive preloading and reduced-motion support.
- IngredientsSection displays layered ingredient cards sourced from data.
- CraftSection communicates brand craft pillars and includes a call-to-action.
- MenuSection provides category filtering, add-to-cart interactions, and inline checkout entry.
- QrAccessSection validates public HTTPS URLs, generates QR codes, and offers PNG/SVG downloads.
- ContactSection handles a local inquiry form with success state.
- Navbar and Footer provide navigation and section jumps.
- CheckoutDrawer implements bag view, checkout flow, fulfillment options, and confirmation without backend calls.

**Section sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [CheckoutDrawer.jsx:1-280](file://AOTMS/src/components/CheckoutDrawer.jsx#L1-L280)

## Architecture Overview
The application follows a single-page architecture with:
- Entry point rendering the root component
- Centralized state for cart and drawer mode
- Scroll-driven narrative stage
- Modular content sections
- Local storage persistence for cart and URL binding
- Asset resolution utilities for base path and public URLs

```mermaid
graph TB
MP["main.jsx"]
APP["App.jsx"]
NAV["Navbar.jsx"]
FOOT["Footer.jsx"]
STAGE["ScrollytellingStage.jsx"]
ING["IngredientsSection.jsx"]
CRF["CraftSection.jsx"]
MEN["MenuSection.jsx"]
QR["QrAccessSection.jsx"]
CNT["ContactSection.jsx"]
CHK["CheckoutDrawer.jsx"]
DATA["biryaniData.js"]
CFG["siteConfig.js"]
MP --> APP
APP --> NAV
APP --> STAGE
APP --> ING
APP --> CRF
APP --> MEN
APP --> QR
APP --> CNT
APP --> FOOT
APP --> CHK
MEN --> DATA
STAGE --> DATA
STAGE --> CFG
QR --> CFG
```

**Diagram sources**
- [main.jsx:1-12](file://AOTMS/src/main.jsx#L1-L12)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [CheckoutDrawer.jsx:1-280](file://AOTMS/src/components/CheckoutDrawer.jsx#L1-L280)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

## Detailed Component Analysis

### App (Root Orchestrator)
Responsibilities:
- Initializes and persists cart to localStorage
- Provides cart operations: add, update quantity, remove, clear
- Smooth-scrolls to sections and controls drawer visibility/mode
- Wires hero “Order Now” behavior to either open checkout or add signature item

```mermaid
flowchart TD
Start(["App Mount"]) --> InitCart["Load Cart from localStorage"]
InitCart --> Render["Render Sections"]
Render --> UserAction{"User Action"}
UserAction --> |Add Item| AddToCart["Update Cart State"]
UserAction --> |Update Qty| UpdateQty["Update Quantity"]
UserAction --> |Remove Item| RemoveItem["Filter Out Item"]
UserAction --> |Clear Cart| ClearCart["Reset Cart"]
UserAction --> |Open Drawer| OpenDrawer["Set Mode 'bag' or 'checkout'"]
UserAction --> |Hero Order| HeroFlow{"Cart Empty?"}
HeroFlow --> |Yes| AddSignature["Add Signature Item"]
HeroFlow --> |No| OpenCheckout["Open Checkout Mode"]
AddToCart --> Persist["Persist to localStorage"]
UpdateQty --> Persist
RemoveItem --> Persist
ClearCart --> Persist
Persist --> Render
```

**Diagram sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

**Section sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

### ScrollytellingStage (Scroll-Driven Narrative)
Key behaviors:
- Detects device type and low-power preferences
- Preloads frames progressively with interleaved milestones
- Draws best-fit frames on a high-DPI canvas with interpolation
- Tracks scroll progress and computes beat states with fade transitions
- Displays exploded callouts at specific progress ranges
- Offers chapter rail navigation and CTAs

```mermaid
sequenceDiagram
participant U as "User Scroll"
participant S as "ScrollytellingStage"
participant L as "Loader"
participant C as "Canvas"
participant B as "Beats Overlay"
U->>S : Scroll events
S->>S : Compute progress
S->>L : Request frame index
L-->>S : Frame ready (progressive)
S->>C : Draw interpolated frame
S->>B : Update beat opacity/CTAs
S->>S : Update chapter rail active tick
```

**Diagram sources**
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)

**Section sources**
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)

### IngredientsSection (Layered Story)
- Renders ordered ingredient cards with origin, accent, and description
- Data-driven via shared data module

**Section sources**
- [IngredientsSection.jsx:1-36](file://AOTMS/src/components/IngredientsSection.jsx#L1-L36)
- [biryaniData.js:57-130](file://AOTMS/src/data/biryaniData.js#L57-L130)

### CraftSection (Brand Craft Pillars)
- Presents craft pillars with metrics and body copy
- Includes a call-to-action button wired to order flow

**Section sources**
- [CraftSection.jsx:1-44](file://AOTMS/src/components/CraftSection.jsx#L1-L44)
- [biryaniData.js:132-148](file://AOTMS/src/data/biryaniData.js#L132-L148)

### MenuSection (Presentation and Ordering)
Features:
- Category tabs with counts
- Image loading with fallback to hero frame
- Diet badges
- Inline quantity stepper when item is in cart
- Subtotal calculation and quick checkout entry

```mermaid
flowchart TD
Cat["Category Selected"] --> Filter["Filter MENU_ITEMS"]
Filter --> Grid["Render Menu Cards"]
Grid --> Add["Add to Cart"]
Add --> UpdateUI["Show Added Feedback"]
Grid --> Stepper["Quantity Stepper"]
Stepper --> UpdateQty["Update Cart Quantity"]
UpdateQty --> Summary["Recalculate Subtotal"]
Summary --> Checkout["Open Checkout Drawer"]
```

**Diagram sources**
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)

**Section sources**
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [biryaniData.js:150-545](file://AOTMS/src/data/biryaniData.js#L150-L545)

### QrAccessSection (QR Code Generation and Validation)
Capabilities:
- Validates public HTTPS URLs and blocks localhost/private IPs
- Resolves deployed site URL from environment or current host
- Generates high-quality PNG and SVG QR codes
- Downloads assets directly from the browser
- Persists custom URL in localStorage

```mermaid
flowchart TD
Input["Enter Deployed URL"] --> Validate["Validate HTTPS + Public Host"]
Validate --> |Valid| Resolve["Resolve Final URL"]
Validate --> |Invalid| Error["Show Validation Error"]
Resolve --> Generate["Generate PNG + SVG QR"]
Generate --> Download["Download Assets"]
```

**Diagram sources**
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

**Section sources**
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)

### ContactSection (Local Inquiry Form)
- Collects name, email, and occasion
- Shows success state with concierge response message
- No network requests; purely client-side

**Section sources**
- [ContactSection.jsx:1-123](file://AOTMS/src/components/ContactSection.jsx#L1-L123)

### Navbar and Footer (Navigation)
- Sticky header with scroll detection
- Mobile drawer navigation
- Smooth scroll to sections
- Cart badge and order actions

**Section sources**
- [Navbar.jsx:1-134](file://AOTMS/src/components/Navbar.jsx#L1-L134)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)

### CheckoutDrawer (Bag and Checkout Flow)
States:
- Bag view with item list, quantity controls, subtotal, and service fee
- Checkout form with fulfillment options, payment selection, and notes
- Confirmation screen with generated reference and summary

```mermaid
stateDiagram-v2
[*] --> Bag
Bag --> Checkout : "Continue to Checkout"
Checkout --> Confirmed : "Submit Order"
Confirmed --> Bag : "Return to AOTMS"
Bag --> Bag : "Update Quantities"
Checkout --> Checkout : "Edit Fields"
```

**Diagram sources**
- [CheckoutDrawer.jsx:1-280](file://AOTMS/src/components/CheckoutDrawer.jsx#L1-L280)

**Section sources**
- [CheckoutDrawer.jsx:1-280](file://AOTMS/src/components/CheckoutDrawer.jsx#L1-L280)

## Dependency Analysis
- App depends on data and config modules for content and asset resolution.
- ScrollytellingStage depends on data beats and assetUrl utility.
- MenuSection depends on menu data and assetUrl for images.
- QrAccessSection depends on URL validation and resolved URL helpers.
- Scripts depend on sharp and qrcode libraries for offline asset generation.

```mermaid
graph LR
APP["App.jsx"] --> DATA["biryaniData.js"]
APP --> CFG["siteConfig.js"]
STAGE["ScrollytellingStage.jsx"] --> DATA
STAGE --> CFG
MENU["MenuSection.jsx"] --> DATA
MENU --> CFG
QR["QrAccessSection.jsx"] --> CFG
SCRIPTS["Node Scripts"] --> LIBS["sharp / qrcode"]
```

**Diagram sources**
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)
- [build-frames.mjs:1-218](file://AOTMS/scripts/build-frames.mjs#L1-L218)
- [fetch-menu-images.mjs:1-120](file://AOTMS/scripts/fetch-menu-images.mjs#L1-L120)
- [generate-qr.mjs:1-68](file://AOTMS/scripts/generate-qr.mjs#L1-L68)

**Section sources**
- [package.json:1-25](file://AOTMS/package.json#L1-L25)

## Performance Considerations
- Canvas drawing uses requestAnimationFrame and nearest-frame fallback to maintain smoothness.
- Progressive frame preloading prioritizes hero frame and milestones, then coarse pass, then remaining frames.
- Reduced motion and low-memory devices skip heavy animations and use static fallback.
- Images are lazy-loaded and decoded asynchronously; menu images include error fallback to hero frame.
- Base path resolution ensures correct asset paths across deployments.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- QR code not generating: Ensure a valid public HTTPS URL is provided; localhost and private IPs are blocked by design.
- Menu images missing: Run the image fetch script to populate public/images/menu; verify file names match data entries.
- Frames not appearing: Rebuild frames using the build script; ensure output directories exist and manifest is present.
- Cart not persisting: Check browser storage permissions; errors are caught and ignored to avoid blocking UI.

**Section sources**
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)
- [siteConfig.js:1-75](file://AOTMS/src/config/siteConfig.js#L1-L75)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [build-frames.mjs:1-218](file://AOTMS/scripts/build-frames.mjs#L1-L218)
- [fetch-menu-images.mjs:1-120](file://AOTMS/scripts/fetch-menu-images.mjs#L1-L120)
- [App.jsx:1-144](file://AOTMS/src/App.jsx#L1-L144)

## Conclusion
AOTMS delivers a polished, self-contained marketing and ordering experience. Its scroll-driven narrative, rich ingredient storytelling, and robust menu presentation combine with a local-first cart and QR-powered mobile access. The included scripts streamline asset preparation and deployment, while configuration utilities ensure safe and correct URL handling across environments.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Build Scripts Reference
- Frames: Builds desktop and mobile frame sequences from source images, applies background matching, and writes WebP outputs plus manifest.
- Menu Images: Queries Wikimedia Commons, selects suitable food imagery, resizes, modulates color, and saves optimized WebP files.
- QR Codes: Validates public HTTPS URLs, generates high-resolution PNG and scalable SVG QR assets.

**Section sources**
- [build-frames.mjs:1-218](file://AOTMS/scripts/build-frames.mjs#L1-L218)
- [fetch-menu-images.mjs:1-120](file://AOTMS/scripts/fetch-menu-images.mjs#L1-L120)
- [generate-qr.mjs:1-68](file://AOTMS/scripts/generate-qr.mjs#L1-L68)

### Customization Guidance
- Marketing content: Edit copy and structure in data and section components.
- Menu items: Add or modify entries in the data module; ensure image filenames match and run the image fetch script if needed.
- Promotional features: Extend scrollytelling beats, add new categories, or integrate additional QR workflows by following existing patterns.

**Section sources**
- [biryaniData.js:1-546](file://AOTMS/src/data/biryaniData.js#L1-L546)
- [ScrollytellingStage.jsx:1-430](file://AOTMS/src/components/ScrollytellingStage.jsx#L1-L430)
- [MenuSection.jsx:1-195](file://AOTMS/src/components/MenuSection.jsx#L1-L195)
- [QrAccessSection.jsx:1-243](file://AOTMS/src/components/QrAccessSection.jsx#L1-L243)