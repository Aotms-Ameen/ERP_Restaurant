---
kind: frontend_style
name: 'Dual Frontend Styling Systems: AOTMS CSS Variables + BiryaniBox Tailwind'
category: frontend_style
scope:
    - '**'
source_files:
    - AOTMS/src/styles/tokens.css
    - AOTMS/src/styles/app.css
    - AOTMS/package.json
    - biryanibox-frontend/tailwind.config.js
    - biryanibox-frontend/postcss.config.js
    - biryanibox-frontend/src/index.css
    - biryanibox-frontend/src/App.css
    - biryanibox-frontend/package.json
---

## Overview

The monorepo contains two independent React frontends, each with its own styling system. There is no shared design-token layer between them.

### AOTMS Marketing Site (AOTMS/)

- **Approach**: Pure CSS with a centralized `:root` token file and a single large component stylesheet.
- **Key files**:
  - `src/styles/tokens.css` — declares all design tokens as CSS custom properties on `:root`: background palette (`--bg-primary`, `--bg-secondary`, `--bg-elevated`, `--bg-glass`), ink colors (`--ink-heading`, `--ink-body`, `--ink-muted`, `--ink-hairline`), accent palette (`--gold-saffron`, `--gold-highlight`, `--gold-soft`, `--mint-fresh`, `--spice-chili`), typography (`--font-sans` = DM Sans, `--font-serif` = Playfair Display), motion (`--ease-editorial`, `--ease-gentle`), and radii (`--radius-sm/md/lg/pill`).
  - `src/styles/app.css` — ~1794 lines of hand-written CSS using the `bb-` BEM-style prefix for every class (e.g. `.bb-nav`, `.bb-btn-primary`, `.bb-menu-card`, `.bb-callout`, `.bb-beat`). Contains base resets, layout, navigation, scrollytelling stage, ingredients/craft/menu sections, QR section, and checkout drawer styles.
- **Typography**: Google Fonts loaded via `<link>` in `index.html`; headings use Playfair Display, body uses DM Sans.
- **Responsive strategy**: Hand-written `@media` queries inside `app.css` (e.g. mobile nav toggle at small widths, `.bb-mobile-drawer`, `.bb-mobile-cart-bar` hidden by default). No breakpoint constants are defined — breakpoints are written inline per component.
- **Animation**: Custom `@keyframes` (`bbFloatCue`) and transitions driven by the `--ease-editorial` / `--ease-gentle` cubic-bezier tokens; backdrop-filter glass effects used on the navbar.
- **Build tooling**: Vite only (`vite.config.js`); no PostCSS or Tailwind dependency in `package.json`.

### BiryaniBox Ordering Frontend (biryanibox-frontend/)

- **Approach**: Tailwind CSS v3 utility-first, extended with a small set of custom tokens and component classes.
- **Key files**:
  - `tailwind.config.js` — extends Tailwind's theme with brand colors (`primary` #f59e0b, `secondary` #1a1a1a, `bg-main`, `bg-offset`, `text-muted`, `text-main`), fonts (`heading` = Playfair Display, `body` = Inter, `serif`), a custom `boxShadow.3xl`, `backgroundImage.gradient-radial`.
  - `postcss.config.js` — runs `tailwindcss` then `autoprefixer`.
  - `src/index.css` — imports Google Fonts (Inter + Playfair Display), emits `@tailwind base/components/utilities`, defines a second `:root` token block (colors, spacing, radius, transition variables), base resets, and a collection of hand-written component classes (`.btn-primary`, `.glass`, `.card-lift`, `.shimmer`, `.gradient-text`, `.glass-card`, `.spice-divider`, `.step-pulse`, date-input overrides).
  - `src/App.css` — minimal; most styles live in `index.css` or inline.
- **Typography**: Inter for body, Playfair Display for headings (loaded via `@import url(...)` in `index.css`).
- **Responsive strategy**: Primarily Tailwind responsive prefixes (`sm:`, `md:`, `lg:`) plus a few `@media (max-width: 768px)` blocks in `index.css` for things Tailwind doesn't cover (scrollbar hiding, floating animation suppression).
- **Animation**: Framer Motion (`framer-motion` dependency) for component-level animations; CSS `@keyframes` for global effects (`fadeIn`, `float`, `shimmer`, `borderGlow`, `stepPulse`).
- **Build tooling**: Vite + PostCSS + Tailwind + Autoprefixer.

## Conventions Observed

- Both projects use CSS custom properties (`var(--*)`) to centralize colors, fonts, spacing, and easing rather than hardcoding values in components.
- AOTMS uses a strict `bb-` namespace prefix on every class name; BiryaniBox mixes Tailwind utilities with hand-written classes that have no namespace convention.
- Both sites pair a serif display font (Playfair Display) with a sans body font (DM Sans in AOTMS, Inter in BiryaniBox).
- Gold/amber is the primary accent color across both frontends (`#D9A441` / `#E8C56F` in AOTMS vs `#f59e0b` in BiryaniBox).
- Glassmorphism is used in both: AOTMS applies `backdrop-filter: blur(22px) saturate(150%)` to the navbar; BiryaniBox defines `.glass` and `.glass-card` variants.
- The two frontends do not share any CSS file, config, or token definition — each maintains its own `tokens.css` / `index.css` token block independently.
- Responsive breakpoints are not standardized across the repo; AOTMS writes inline `@media` queries while BiryaniBox relies on Tailwind's defaults plus ad-hoc media rules.