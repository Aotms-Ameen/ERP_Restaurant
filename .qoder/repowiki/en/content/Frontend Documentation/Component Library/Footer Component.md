# Footer Component

<cite>
**Referenced Files in This Document**
- [Footer.jsx](file://AOTMS/src/components/Footer.jsx)
- [app.css](file://AOTMS/src/styles/app.css)
- [tokens.css](file://AOTMS/src/styles/tokens.css)
- [App.jsx](file://AOTMS/src/App.jsx)
- [siteConfig.js](file://AOTMS/src/config/siteConfig.js)
- [tailwind.config.js](file://biryanibox-frontend/tailwind.config.js)
- [Footer.jsx (Frontend)](file://biryanibox-frontend/src/components/Footer.jsx)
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
This document provides comprehensive documentation for the Footer component used across the application. It explains layout structure, contact information display, social media links, responsive design patterns, Tailwind CSS integration where applicable, and accessibility considerations. It also includes guidance on customizing content, adding new sections, and modifying visual appearance while maintaining consistent branding.

## Project Structure
The repository contains two implementations of a Footer:
- AOTMS project uses a React component styled with custom CSS variables and utility classes.
- biryanibox-frontend uses a React component styled with Tailwind CSS.

```mermaid
graph TB
subgraph "AOTMS"
A_Footer["AOTMS Footer.jsx"]
A_CSS["app.css (footer styles)"]
A_Tokens["tokens.css (design tokens)"]
A_App["App.jsx (renders Footer)"]
end
subgraph "biryanibox-frontend"
B_Footer["Frontend Footer.jsx"]
B_TW["tailwind.config.js (theme)"]
end
A_App --> A_Footer
A_Footer --> A_CSS
A_CSS --> A_Tokens
B_Footer --> B_TW
```

**Diagram sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)

**Section sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)

## Core Components
- AOTMS Footer:
  - Displays brand mark and text, tagline, and navigation links to internal sections.
  - Uses CSS custom properties from tokens.css and layout utilities from app.css.
  - Integrates with App.jsx via an onNavigate callback that scrolls to sections.

- Frontend Footer:
  - Displays logo, tagline, location, phone, website, hours, security badge, and bottom bar.
  - Styled entirely with Tailwind CSS using theme colors defined in tailwind.config.js.

Key responsibilities:
- Provide consistent branding at the page bottom.
- Offer quick navigation to key sections or external resources.
- Maintain responsive behavior across screen sizes.
- Ensure accessible markup and interactions.

**Section sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

## Architecture Overview
The Footer is rendered as part of the main application shell. In AOTMS, it receives a navigation handler from App.jsx and triggers section scrolling. Styling is centralized in CSS files using design tokens for consistency.

```mermaid
sequenceDiagram
participant User as "User"
participant App as "App.jsx"
participant Footer as "AOTMS Footer.jsx"
participant Styles as "app.css / tokens.css"
User->>App : Open page
App->>Footer : Render <Footer onNavigate={...} />
Footer->>Styles : Apply .bb-footer classes
User->>Footer : Click link (e.g., Menu)
Footer->>App : onNavigate('home', 'menu')
App->>App : scrollToSection('menu')
App-->>User : Smooth scroll to section
```

**Diagram sources**
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)

## Detailed Component Analysis

### AOTMS Footer Component
- Layout structure:
  - Root element: footer with class bb-footer.
  - Inner container: bb-container + bb-footer-inner for centered layout and spacing.
  - Brand block: bb-footer-brand containing a decorative mark and brand text.
  - Tagline paragraph: bb-footer-tagline.
  - Links block: bb-footer-links with anchor elements for Menu, Ingredients, Our Craft, Scan QR, Contact.

- Styling:
  - Colors and typography come from CSS variables defined in tokens.css.
  - Footer background, borders, padding, and link hover states are defined in app.css.
  - Responsive adjustments stack content vertically and center-align links on smaller screens.

- Navigation integration:
  - Each link prevents default anchor behavior and calls onNavigate(view, sectionId).
  - App.jsx maps this to scrollToSection(sectionId), enabling smooth scrolling within the same page.

- Accessibility:
  - Decorative brand mark uses aria-hidden="true".
  - Links have descriptive text; ensure href targets exist or use programmatic navigation.

- Customization examples:
  - Add a new section link by inserting another anchor inside bb-footer-links and updating onNavigate handling in App.jsx if needed.
  - Modify tagline text directly in the component.
  - Adjust spacing or colors by editing app.css and tokens.css.

```mermaid
flowchart TD
Start(["Footer renders"]) --> Brand["Render brand mark + text"]
Brand --> Tagline["Render tagline"]
Tagline --> Links["Render navigation links"]
Links --> Click{"Link clicked?"}
Click --> |Yes| Prevent["Prevent default"]
Prevent --> Navigate["Call onNavigate(view, sectionId)"]
Navigate --> Scroll["App.jsx scrolls to section"]
Scroll --> End(["Done"])
Click --> |No| End
```

**Diagram sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)

**Section sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)

### Frontend Footer Component (Tailwind-based)
- Layout structure:
  - Root element: footer with Tailwind classes for background, padding, border, and overflow.
  - Container: grid layout with columns that adapt from 1 to 4 columns based on breakpoints.
  - Sections:
    - Logo + tagline area.
    - Location & contact info with icons.
    - Hours list with icons.
    - Security badge area.
    - Bottom bar with copyright and address/phone summary.

- Styling with Tailwind:
  - Theme colors (primary, secondary, bg-main, text-muted, text-main) are extended in tailwind.config.js.
  - Typography uses heading/body font families configured in the same file.
  - Spacing, borders, and responsive grids rely on Tailwind’s built-in utilities.

- Contact information display:
  - Address, phone number, and website are presented with icons and appropriate link types (tel:, https:).
  - External links include target="_blank" and rel="noopener noreferrer" for security.

- Social media links:
  - No explicit social media links are present in the current implementation. To add them, insert additional anchor elements with icon components and update styling via Tailwind classes.

- Responsive design patterns:
  - Grid switches from single column on small screens to multi-column on larger screens using md: and lg: prefixes.
  - Flexbox and gap utilities manage spacing and alignment across breakpoints.

- Accessibility:
  - Use semantic headings (h4) for section titles.
  - Ensure all interactive elements have accessible names and sufficient contrast.
  - Icons are decorative; pair with meaningful text labels.

- Customization examples:
  - Add a new section by duplicating an existing div block and adjusting content.
  - Change colors by extending theme in tailwind.config.js.
  - Modify spacing by adjusting Tailwind spacing utilities.

```mermaid
classDiagram
class Footer {
+render()
}
class Theme {
+colors.primary
+colors.secondary
+colors.bg-main
+colors.text-muted
+colors.text-main
+fontFamily.heading
+fontFamily.body
}
Footer --> Theme : "uses Tailwind theme"
```

**Diagram sources**
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

**Section sources**
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

## Dependency Analysis
- AOTMS Footer depends on:
  - App.jsx for navigation handling.
  - app.css for layout and visual styling.
  - tokens.css for design tokens (colors, fonts, radii, motion).

- Frontend Footer depends on:
  - Tailwind CSS runtime and configuration for theme and utilities.
  - Icon library (lucide-react) for visual cues.

```mermaid
graph LR
A_Footer["AOTMS Footer.jsx"] --> A_App["App.jsx"]
A_Footer --> A_CSS["app.css"]
A_CSS --> A_Tokens["tokens.css"]
B_Footer["Frontend Footer.jsx"] --> B_TW["tailwind.config.js"]
B_Footer --> B_ICONS["lucide-react icons"]
```

**Diagram sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

**Section sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

## Performance Considerations
- Keep Footer markup minimal to avoid reflows on large pages.
- Prefer CSS variables and Tailwind utilities over heavy inline styles.
- Avoid unnecessary DOM updates in navigation handlers; delegate scrolling logic to App.jsx.
- For external links, ensure rel attributes are set to prevent performance pitfalls.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Links not scrolling:
  - Verify onNavigate is passed from App.jsx and scrollToSection targets valid IDs.
  - Check that href values match section IDs or are handled programmatically.

- Styling inconsistencies:
  - Confirm tokens.css variables are loaded before app.css.
  - Ensure Tailwind config extends colors and fonts correctly.

- Accessibility issues:
  - Ensure all links have visible text and proper roles.
  - Use aria-hidden only for purely decorative elements.

- Responsive layout problems:
  - Inspect breakpoint rules in app.css and Tailwind utilities.
  - Validate grid and flex behaviors across devices.

**Section sources**
- [App.jsx:101-144](file://AOTMS/src/App.jsx#L101-L144)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)

## Conclusion
The Footer component provides a consistent, accessible, and responsive foundation for branding and navigation. The AOTMS implementation integrates tightly with App.jsx for smooth in-page navigation and uses CSS variables for cohesive styling. The Frontend implementation leverages Tailwind CSS for rapid, theme-driven styling. Both approaches support customization and maintain accessibility standards.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Customization Examples
- Add a new section link (AOTMS):
  - Insert an anchor inside bb-footer-links.
  - Update App.jsx scrollToSection mapping if needed.

- Add social media links (Frontend):
  - Add anchor elements with lucide-react icons.
  - Style with Tailwind utilities and ensure external link attributes.

- Modify visual appearance:
  - AOTMS: Edit app.css and tokens.css for colors, spacing, and typography.
  - Frontend: Extend tailwind.config.js theme and adjust Tailwind classes.

- Maintain accessibility:
  - Use semantic HTML and descriptive link text.
  - Ensure sufficient color contrast and keyboard navigability.

**Section sources**
- [Footer.jsx:1-67](file://AOTMS/src/components/Footer.jsx#L1-L67)
- [Footer.jsx (Frontend):1-94](file://biryanibox-frontend/src/components/Footer.jsx#L1-L94)
- [app.css:1536-1573](file://AOTMS/src/styles/app.css#L1536-L1573)
- [tokens.css:1-34](file://AOTMS/src/styles/tokens.css#L1-L34)
- [tailwind.config.js:1-35](file://biryanibox-frontend/tailwind.config.js#L1-L35)