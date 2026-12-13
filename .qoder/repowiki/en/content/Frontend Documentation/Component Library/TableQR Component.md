# TableQR Component

<cite>
**Referenced Files in This Document**
- [TableQR.jsx](file://biryanibox-frontend/src/components/TableQR.jsx)
- [Dashboard.jsx](file://biryanibox-frontend/src/pages/Dashboard.jsx)
- [tables.js](file://biryanibox-backend/routes/tables.js)
- [orders.js](file://biryanibox-backend/routes/orders.js)
- [Home.jsx](file://biryanibox-frontend/src/pages/Home.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [migration.sql](file://biryanibox-backend/prisma/migrations/20261204121500_table_qr_tokens/migration.sql)
</cite>

## Update Summary
**Changes Made**
- Updated to reflect the complete table token system implementation for secure dine-in ordering
- Enhanced security architecture with cryptographic token generation, validation, and expiration handling
- Added comprehensive documentation for token lifecycle management and server-side enforcement
- Updated API endpoints documentation to include token minting, validation, and revocation
- Expanded troubleshooting guide with token-specific issues and resolutions
- Enhanced customization options for token TTL configuration and security policies

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Security System](#security-system)
7. [Token Management Interface](#token-management-interface)
8. [Dependency Analysis](#dependency-analysis)
9. [Performance Considerations](#performance-considerations)
10. [Troubleshooting Guide](#troubleshooting-guide)
11. [Conclusion](#conclusion)
12. [Appendices](#appendices)

## Introduction
The TableQR component generates secure QR codes that link customers to a table-specific menu and ordering flow with cryptographic token validation. It is used by the restaurant dashboard to create, preview, download, print, and copy QR links for each table. When scanned, the QR directs the customer's browser to the storefront with a table identifier and a time-limited cryptographic token, enabling enhanced security through server-side validation, automatic expiration handling, and protection against QR code reuse or photographing.

This document explains:
- How secure QR codes are generated with cryptographic tokens and what URLs they encode.
- How table number assignment works with token-based security.
- How order mode context is determined from the QR with token validation.
- How the frontend integrates with backend table and order services.
- How to customize appearance, add branding, track table status, and extend the component for different layouts or configurations.
- How the cryptographic token system provides enhanced security with expiration handling.

## Project Structure
The TableQR feature spans the frontend component, the dashboard UI, and backend routes for tables and orders, now enhanced with a complete token-based security system.

```mermaid
graph TB
subgraph "Frontend"
D["Dashboard.jsx"]
TQ["TableQR.jsx"]
H["Home.jsx"]
end
subgraph "Backend"
TR["routes/tables.js"]
OR["routes/orders.js"]
DB["Database<br/>qr_token + expires_at"]
end
D --> TQ
D --> TR
TQ --> |"Mint/Validate Tokens"| TR
H --> |"Validate QR Token"| TR
TR --> DB
OR --> |"Verify Token on Order"| TR
```

**Diagram sources**
- [TableQR.jsx:1-352](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L352)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:1-463](file://biryanibox-backend/routes/tables.js#L1-L463)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [Home.jsx:68-184](file://biryanibox-frontend/src/pages/Home.jsx#L68-L184)

**Section sources**
- [TableQR.jsx:1-352](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L352)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:1-463](file://biryanibox-backend/routes/tables.js#L1-L463)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

## Core Components
- **TableQRModal**: Renders a modal with a high-resolution QR code, the encoded URL with cryptographic token, and actions to download PNG, print, and copy the link. Includes real-time token validity status display.
- **TableQRThumb**: A compact thumbnail preview of the QR code shown on each table card in the dashboard with token-aware rendering.
- **tableMenuUrl**: Builds the storefront URL with the table identifier and optional cryptographic token as query parameters.
- **tableDisplayName**: Derives a human-friendly label for display and filenames.

Key responsibilities:
- Generate QR data URLs using qrcode library options for size, margin, error correction, and colors.
- Manage cryptographic token lifecycle including minting, validation, and expiration handling.
- Provide safe clipboard copy and printable output with token information.
- Surface errors during generation and provide fallbacks to legacy table-only links.

**Section sources**
- [TableQR.jsx:15-25](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L25)
- [TableQR.jsx:29-53](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L53)
- [TableQR.jsx:55-352](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L352)

## Architecture Overview
The enhanced QR flow connects the dashboard UI to the storefront URL with cryptographic token validation and the backend ordering pipeline.

```mermaid
sequenceDiagram
participant Staff as "Staff Dashboard"
participant Modal as "TableQRModal"
participant Storefront as "Storefront URL"
participant Orders as "Orders API"
participant Tables as "Tables API"
participant DB as "Database"
Staff->>Modal : Open QR for a table
Modal->>Tables : GET /api/tables/qr-tokens
Tables->>DB : Fetch table tokens
DB-->>Tables : Return qr_token + expires_at
Tables-->>Modal : Token metadata
Modal->>Tables : POST /api/tables/ : id/qr-token (if expired)
Tables->>DB : Mint new token with expiry
DB-->>Tables : New qr_token + expires_at
Tables-->>Modal : Fresh token
Modal->>Modal : Build URL with &qr=<token>
Modal->>Modal : Generate QR data URL (qrcode)
Staff->>Storefront : Scan QR → opens ?table=...&qr=<token>
Storefront->>Tables : GET /api/tables/qr/<token>
Tables->>DB : Validate token exists & not expired
DB-->>Tables : Token validation result
Tables-->>Storefront : Validated table info
Storefront->>Orders : POST /api/orders/guest { items, table_number, table_token }
Orders->>Tables : Verify token authority
Tables->>DB : Check token validity
DB-->>Tables : Token verification
Orders->>Tables : Resolve waiter and validate table
Orders->>Tables : Update table status to occupied (dine-in)
Orders-->>Storefront : Order created + tracking id
Storefront-->>Customer : Show order tracker with verified status
```

**Diagram sources**
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)
- [TableQR.jsx:68-78](file://biryanibox-frontend/src/components/TableQR.jsx#L68-L78)
- [tables.js:89-162](file://biryanibox-backend/routes/tables.js#L89-L162)
- [orders.js:703-728](file://biryanibox-backend/routes/orders.js#L703-L728)
- [Home.jsx:81-106](file://biryanibox-frontend/src/pages/Home.jsx#L81-L106)

## Detailed Component Analysis

### TableQRModal
Renders the full-screen modal with:
- High-resolution QR image with cryptographic token.
- Encoded URL preview showing both table number and token.
- Download PNG action.
- Print action that builds a minimal printable page.
- Copy link action with feedback.
- Real-time token validity status with expiration countdown.
- Error handling when QR generation fails.
- Manual token rotation capability.

Customization points:
- QR dimensions, margins, error correction level, and colors are passed to the QR generator.
- Print layout includes title, subtitle, image, URL text, and token validity information.
- File naming uses the table display name.
- Token TTL can be customized via API parameters.

```mermaid
flowchart TD
Start(["Open TableQRModal"]) --> LoadTokens["Load existing tokens<br/>from cache/API"]
LoadTokens --> CheckToken{"Existing token<br/>valid?"}
CheckToken --> |Yes| BuildURL["Build URL with tableMenuUrl(table, token)"]
CheckToken --> |No| MintToken["POST /api/tables/:id/qr-token<br/>to mint fresh token"]
MintToken --> BuildURL
BuildURL --> GenQR["Generate QR data URL<br/>width=900, margin=2, ECC=M, colors"]
GenQR --> Success{"QR generated?"}
Success --> |Yes| ShowQR["Show QR image<br/>with token status"]
Success --> |No| ShowError["Show error message"]
ShowQR --> Actions["Actions: Download PNG | Print | Copy Link<br/>+ Rotate Token"]
ShowError --> Actions
Actions --> End(["Close or repeat"])
```

**Diagram sources**
- [TableQR.jsx:55-352](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L352)

**Section sources**
- [TableQR.jsx:55-352](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L352)

### TableQRThumb
A lightweight thumbnail used inside table cards:
- Generates a small QR data URL for quick preview with token awareness.
- Shows a placeholder icon while loading.
- Hover overlay indicates download availability.
- Displays token validity status in the thumbnail.

Usage:
- Rendered per table row in the dashboard.
- Clicking opens the full TableQRModal.
- Automatically refreshes token status on table change.

**Section sources**
- [TableQR.jsx:29-53](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L53)
- [Dashboard.jsx:2397](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2397)

### URL Generation and Display Name
- **tableMenuUrl** constructs the storefront URL with a table query parameter derived from table_number or label, plus an optional cryptographic token parameter.
- **tableDisplayName** normalizes labels into friendly names like "Table N" or keeps custom labels.

Environment configuration:
- The storefront origin can be overridden via VITE_PUBLIC_URL so local dashboards generate production-ready QR links.

**Section sources**
- [TableQR.jsx:9-18](file://biryanibox-frontend/src/components/TableQR.jsx#L9-L18)
- [TableQR.jsx:20-25](file://biryanibox-frontend/src/components/TableQR.jsx#L20-L25)

### Integration with Dashboard
The dashboard:
- Opens TableQRModal for a selected table after creation or update.
- Provides forms to add/edit tables, assign waiters, and set capacity/type.
- Displays table statuses and allows manual updates.
- Manages token lifecycle automatically when opening QR modals.

Integration points:
- Calls tables API to create/update tables.
- Sets qrTable state to open the QR modal.
- Handles token minting and rotation automatically.

**Section sources**
- [Dashboard.jsx:2000-2047](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2000-L2047)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [Dashboard.jsx:2397](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2397)

### Backend Table Management
The tables route supports:
- Listing active tables and available tables.
- Creating tables with auto-assigned table_number.
- Updating labels, capacity, type, and waiter assignments.
- Assigning waiters by zone or bulk.
- Deactivating tables.
- **Cryptographic token management** including minting, validation, and revocation.

Status updates:
- PATCH /api/tables/:id/status changes table status with role-based permissions.

Waiter assignment:
- Waiters can only update their assigned tables.
- Managers/owners can assign/unassign waiters across zones.

**Section sources**
- [tables.js:50-85](file://biryanibox-backend/routes/tables.js#L50-L85)
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [tables.js:179-256](file://biryanibox-backend/routes/tables.js#L179-L256)
- [tables.js:258-348](file://biryanibox-backend/routes/tables.js#L258-L348)

### Order Creation and Table Session Flow
When a customer scans the QR:
- The storefront validates the cryptographic token first via GET /api/tables/qr/:token.
- The storefront sends an order request with table_number, items, and table_token.
- The backend validates guest-only dine-in rules and resolves the numeric table number.
- **Cryptographic token verification** ensures the token exists, is active, and hasn't expired.
- If no waiter is provided, the backend assigns one based on the table's waiter_id.
- For dine-in orders, the table status is updated to occupied immediately.
- Notifications are sent to chefs, managers/owners, and relevant waiters/riders.

Order modes:
- Dine-in: immediate kitchen notification; table becomes occupied.
- Pickup/Takeaway: routed to the delivery/pickup waiter.
- Delivery: routed to the delivery waiter and riders.

Public tracking:
- Guests can track orders without authentication using the order id returned at creation.

**Section sources**
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)
- [orders.js:436-465](file://biryanibox-backend/routes/orders.js#L436-L465)
- [orders.js:703-728](file://biryanibox-backend/routes/orders.js#L703-L728)

## Security System

### Cryptographic Token Generation
The security system uses cryptographically secure random tokens generated with Node.js crypto module:

- **Token Generation**: `crypto.randomBytes(18).toString('base64url')` creates 18-byte random tokens encoded as base64url strings.
- **Unique Constraints**: Database-level unique index prevents duplicate tokens.
- **Expiration Handling**: Each token has an associated expiration timestamp stored in `qr_token_expires_at`.
- **Default TTL**: 12 hours by default, configurable up to 30 days maximum.

### Token Validation Flow
The system implements multi-layered validation:

1. **Frontend Validation**: Home.jsx validates tokens on page load before allowing orders.
2. **Server-Side Validation**: Orders API verifies token existence and expiration before processing.
3. **Database Verification**: Direct database queries ensure token integrity.

### Expiration Management
- **Automatic Expiry**: Tokens expire based on `qr_token_expires_at` timestamp.
- **Graceful Degradation**: Legacy QR codes without tokens continue working via `?table=N` parameter.
- **User Feedback**: Clear error messages guide users when tokens expire.

### Security Benefits
- **Prevents QR Code Reuse**: Expired tokens cannot be used for orders.
- **Protects Against Photographing**: Old printed QR codes become invalid automatically.
- **Maintains Backward Compatibility**: Existing QR codes continue to work until manually rotated.
- **Role-Based Access**: Only owners/managers can mint or revoke tokens.

**Section sources**
- [tables.js:16-39](file://biryanibox-backend/routes/tables.js#L16-L39)
- [tables.js:89-162](file://biryanibox-backend/routes/tables.js#L89-L162)
- [orders.js:703-728](file://biryanibox-backend/routes/orders.js#L703-L728)
- [Home.jsx:81-106](file://biryanibox-frontend/src/pages/Home.jsx#L81-L106)
- [schema.prisma:624-628](file://biryanibox-backend/prisma/schema.prisma#L624-L628)

## Token Management Interface

### User-Friendly Status Display
The TableQRModal provides an intuitive interface for managing QR code security:

- **Visual Status Indicators**: Shield icons with color coding (green for valid, gray for inactive).
- **Expiration Countdown**: Human-readable timestamps showing when tokens expire.
- **Manual Rotation**: One-click "New code" button to generate fresh tokens.
- **Clear Messaging**: Informative text explaining token validity and expiration behavior.

### Token Lifecycle Management
- **Automatic Minting**: Fresh tokens are generated when opening QR modals for tables without valid tokens.
- **Caching Strategy**: Token data is cached to minimize API calls across multiple table views.
- **Error Handling**: Graceful fallbacks when token operations fail.
- **Real-time Updates**: Status updates reflect current token validity without page refresh.

### API Endpoints for Token Management
- **GET /api/tables/qr-tokens**: Retrieve all table tokens for staff dashboard.
- **POST /api/tables/:id/qr-token**: Mint or rotate a table token (owner/manager only).
- **DELETE /api/tables/:id/qr-token**: Revoke a table token (owner/manager only).
- **GET /api/tables/qr/:token**: Public endpoint for validating scanned QR tokens.

**Section sources**
- [TableQR.jsx:102-352](file://biryanibox-frontend/src/components/TableQR.jsx#L102-L352)
- [tables.js:89-176](file://biryanibox-backend/routes/tables.js#L89-L176)
- [api.js:219-224](file://biryanibox-frontend/src/services/api.js#L219-L224)

## Dependency Analysis
The TableQR component depends on:
- Environment variables for storefront origin.
- QR generation library for data URLs.
- Dashboard state to open the modal and pass the table object.
- Backend tables and orders APIs for persistence and workflow.
- **Cryptographic token system** for enhanced security.

```mermaid
classDiagram
class TableQRModal {
+props : table, onClose
-url : string
-name : string
-dataUrl : string
-error : string
-copied : boolean
-tokenRow : object
-liveToken : string
+handleCopy()
+handlePrint()
+handleDownload()
+rotate()
}
class TableQRThumb {
+props : table, onOpen
-src : string
-url : string
-token : string
}
class Dashboard {
+qrTable : table
+setQrTable(table)
+openAddTable()
+handleSaveEdit()
}
class TablesAPI {
+get()
+create(data)
+update(id, data)
+patchStatus(id, status)
+qrTokens()
+validateQrToken(token)
+mintQrToken(id, body)
+revokeQrToken(id)
}
class OrdersAPI {
+postGuest(data)
+track(orderId)
}
class CryptoSystem {
+mintQrToken()
+qrExpiryFor(hours)
+isQrExpired(table)
}
TableQRModal --> TablesAPI : "uses table data + tokens"
TableQRThumb --> TablesAPI : "uses table data + tokens"
Dashboard --> TableQRModal : "renders"
Dashboard --> TablesAPI : "creates/updates tables"
OrdersAPI --> TablesAPI : "resolves waiter & status"
TablesAPI --> CryptoSystem : "generates/validates tokens"
```

**Diagram sources**
- [TableQR.jsx:29-53](file://biryanibox-frontend/src/components/TableQR.jsx#L29-L53)
- [TableQR.jsx:55-352](file://biryanibox-frontend/src/components/TableQR.jsx#L55-L352)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:16-176](file://biryanibox-backend/routes/tables.js#L16-L176)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

**Section sources**
- [TableQR.jsx:1-352](file://biryanibox-frontend/src/components/TableQR.jsx#L1-L352)
- [Dashboard.jsx:2166-2169](file://biryanibox-frontend/src/pages/Dashboard.jsx#L2166-L2169)
- [tables.js:16-176](file://biryanibox-backend/routes/tables.js#L16-L176)
- [orders.js:503-797](file://biryanibox-backend/routes/orders.js#L503-L797)

## Performance Considerations
- QR generation is synchronous in effect but uses promises; avoid generating large QR images too frequently.
- Thumbnail uses a smaller width and margin to reduce rendering cost.
- Modal uses a larger width and error correction level suitable for printing.
- Clipboard operations should handle failures gracefully and show user feedback.
- Printing creates a new window and minimal DOM; keep styles simple for fast render.
- **Token caching** reduces API calls for token validation across multiple table views.
- **Batch token loading** fetches all table tokens in a single API call.
- **Lazy token minting** only generates new tokens when needed (expired or missing).

## Troubleshooting Guide
Common issues and resolutions:
- QR not generating: Check network and environment; ensure VITE_PUBLIC_URL is set correctly for production QRs.
- Copy failed: Use the displayed URL and copy manually if clipboard access is denied.
- Unknown table on order: Ensure the table exists and is active; rescan the correct QR.
- Table status not updating: Verify dine-in order path and backend status update logic.
- **Token expired**: Click "New code" in the QR modal to generate a fresh token.
- **Invalid token**: The QR code may be from an old table or revoked; ask staff for a new QR code.
- **Token validation failed**: Network connectivity issue or server problem; check API endpoints.
- **Legacy QR still working**: Expected behavior - tables without minted tokens continue working via `?table=N`.
- **Token mismatch error**: The QR code belongs to a different table; rescan the correct QR code.
- **Permission denied**: Only owners/managers can mint or revoke tokens; verify user roles.

**Section sources**
- [TableQR.jsx:68-78](file://biryanibox-frontend/src/components/TableQR.jsx#L68-L78)
- [TableQR.jsx:82-90](file://biryanibox-frontend/src/components/TableQR.jsx#L82-L90)
- [orders.js:631-661](file://biryanibox-backend/routes/orders.js#L631-L661)
- [orders.js:759-762](file://biryanibox-backend/routes/orders.js#L759-L762)
- [orders.js:715-728](file://biryanibox-backend/routes/orders.js#L715-L728)

## Conclusion
The TableQR component provides a robust, customizable way to generate secure table QR codes that integrate seamlessly with the ordering system. With the enhanced cryptographic token system, it now offers enterprise-grade security features including automatic expiration, server-side validation, and protection against QR code reuse. The component handles URL construction, QR rendering, token management, and user actions while relying on backend services for table management and order processing. With clear extension points, it can be adapted for different branding, layouts, and restaurant configurations while maintaining strong security guarantees.

## Appendices

### Customizing QR Appearance
- Adjust QR dimensions, margins, error correction level, and colors in the modal and thumbnail generators.
- Modify print layout content and styling to include logos or instructions.
- Customize file naming by changing the table display name logic.
- **Enhanced**: Add token validity indicators and expiration warnings to printed materials.

**Section sources**
- [TableQR.jsx:33-40](file://biryanibox-frontend/src/components/TableQR.jsx#L33-L40)
- [TableQR.jsx:68-78](file://biryanibox-frontend/src/components/TableQR.jsx#L68-L78)
- [TableQR.jsx:92-132](file://biryanibox-frontend/src/components/TableQR.jsx#L92-L132)

### Adding Table-Specific Branding
- Extend tableDisplayName to include brand tags or prefixes.
- Inject branding into the print layout by adding elements before the QR image.
- Use table.type or custom fields to vary branding per zone or table category.
- **Enhanced**: Include security badges or trust indicators near QR codes to build customer confidence.

**Section sources**
- [TableQR.jsx:20-25](file://biryanibox-frontend/src/components/TableQR.jsx#L20-L25)
- [TableQR.jsx:92-132](file://biryanibox-frontend/src/components/TableQR.jsx#L92-L132)

### Implementing Table Status Tracking
- Use PATCH /api/tables/:id/status to update table status from the dashboard.
- Rely on order creation to automatically mark dine-in tables as occupied.
- Filter available tables via GET /api/tables/available for UI states.
- **Enhanced**: Monitor token expiration alongside table status for comprehensive table health monitoring.

**Section sources**
- [tables.js:63-74](file://biryanibox-backend/routes/tables.js#L63-L74)
- [tables.js:155-177](file://biryanibox-backend/routes/tables.js#L155-L177)
- [orders.js:759-762](file://biryanibox-backend/routes/orders.js#L759-L762)

### Extending for Different Table Layouts or Configurations
- Support additional table types beyond regular and vip by extending validation and UI options.
- Add custom fields to table objects and propagate them through tableMenuUrl and display logic.
- Integrate zone-based waiter assignment using existing bulk endpoints.
- **Enhanced**: Configure different token TTLs per table type or zone for varying security requirements.

**Section sources**
- [tables.js:110-153](file://biryanibox-backend/routes/tables.js#L110-L153)
- [tables.js:199-256](file://biryanibox-backend/routes/tables.js#L199-L256)
- [TableQR.jsx:15-18](file://biryanibox-frontend/src/components/TableQR.jsx#L15-L18)

### Security Configuration Options
- **Token TTL**: Default 12 hours, configurable up to 30 days via `ttl_hours` parameter.
- **Expiration Policy**: Automatic expiry enforced server-side with graceful degradation.
- **Access Control**: Owner/manager roles required for token management operations.
- **Validation Layers**: Frontend, server-side, and database-level validation for comprehensive security.

**Section sources**
- [tables.js:21-27](file://biryanibox-backend/routes/tables.js#L21-L27)
- [tables.js:144-162](file://biryanibox-backend/routes/tables.js#L144-L162)
- [schema.prisma:624-628](file://biryanibox-backend/prisma/schema.prisma#L624-L628)