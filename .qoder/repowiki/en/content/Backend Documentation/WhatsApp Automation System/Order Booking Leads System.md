# Order Booking Leads System

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [leads.js](file://biryanibox-backend/routes/leads.js)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappLeads.js](file://biryanibox-backend/services/whatsappLeads.js)
- [api.js](file://biryanibox-frontend/src/features/leads/api.js)
- [leads-pane.jsx](file://biryanibox-frontend/src/features/leads/leads-pane.jsx)
- [orderBooking.js](file://biryanibox-frontend/src/utils/orderBooking.js)
- [Cart.jsx](file://biryanibox-frontend/src/pages/Cart.jsx)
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
The Order Booking Leads System turns a customer’s order into a reusable lead and a chat session note without sending any WhatsApp message. A guest at the counter or table provides a name, phone number, and email; the backend creates or reuses a contact, opens or reuses an open conversation, and records the priced order as a note. The admin Leads screen lists contacts, shows the last booking, supports import, search, edit, and delete.

This system is intentionally public for booking submission so guests without accounts can still create leads. It does not charge for messages and does not send templates on its own.

## Project Structure
The feature spans two repositories:
- Backend Express routes and services under `biryanibox-backend`.
- Frontend React features under `biryanibox-frontend`.

```mermaid
graph TB
subgraph "Frontend"
Cart["Cart.jsx<br/>submits booking"]
Utils["orderBooking.js<br/>formats items and greeting"]
Api["features/leads/api.js<br/>contact API helpers"]
Pane["features/leads/leads-pane.jsx<br/>Leads UI"]
end
subgraph "Backend"
Server["server.js<br/>route mount"]
LeadsRoute["routes/leads.js<br/>POST /api/leads/order-booking"]
WAAdmin["routes/whatsappAutomation.js<br/>contacts list/import/create/update/delete"]
LeadService["services/whatsappLeads.js<br/>importContacts()"]
end
Cart --> Utils
Cart --> Api
Pane --> Api
Api --> WAAdmin
Api --> LeadsRoute
Server --> LeadsRoute
Server --> WAAdmin
WAAdmin --> LeadService
```

**Diagram sources**
- [server.js:60-88](file://biryanibox-backend/server.js#L60-L88)
- [leads.js:18-24](file://biryanibox-backend/routes/leads.js#L18-L24)
- [whatsappAutomation.js:1900-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1900-L2035)
- [whatsappLeads.js:1-131](file://biryanibox-backend/services/whatsappLeads.js#L1-L131)
- [api.js:1-36](file://biryanibox-frontend/src/features/leads/api.js#L1-L36)
- [leads-pane.jsx:1-581](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L1-L581)
- [orderBooking.js:1-76](file://biryanibox-frontend/src/utils/orderBooking.js#L1-L76)
- [Cart.jsx:822-837](file://biryanibox-frontend/src/pages/Cart.jsx#L822-L837)

**Section sources**
- [server.js:60-88](file://biryanibox-backend/server.js#L60-L88)

## Core Components
- Public booking endpoint: stores a contact, conversation, and order note.
- Admin contacts endpoints: list, import, create, update, delete.
- Import service: deduplicates, normalizes phones, fills blanks, reports results.
- Frontend API layer: unwraps `{ success, data }` envelopes.
- Leads pane: search, import, editor, read-only order summary, refresh.
- Booking helper: formats cart lines and composes the greeting stored in the note.

Key responsibilities:
- Phone normalization and country code handling for storefront bookings.
- Idempotent contact creation with duplicate index handling.
- Reuse of open conversations to keep notes in one thread.
- Read-only display of the last order per lead.
- CSV/XLSX import with validation and report.

**Section sources**
- [leads.js:18-228](file://biryanibox-backend/routes/leads.js#L18-L228)
- [whatsappAutomation.js:1900-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1900-L2035)
- [whatsappLeads.js:1-131](file://biryanibox-backend/services/whatsappLeads.js#L1-L131)
- [api.js:1-36](file://biryanibox-frontend/src/features/leads/api.js#L1-L36)
- [leads-pane.jsx:1-581](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L1-L581)
- [orderBooking.js:1-76](file://biryanibox-frontend/src/utils/orderBooking.js#L1-L76)

## Architecture Overview
The flow begins when the customer completes checkout. The frontend formats the cart and sends a booking payload. The backend ensures a contact exists, reuses or creates an open conversation, and writes a note carrying structured order data. The Leads screen reads contacts, attaches the latest order note, and allows bulk import and manual edits.

```mermaid
sequenceDiagram
participant Guest as "Guest Browser"
participant Cart as "Cart.jsx"
participant Utils as "orderBooking.js"
participant FE_API as "features/leads/api.js"
participant BE_Leads as "routes/leads.js"
participant DB as "Prisma Database"
participant BE_WA as "routes/whatsappAutomation.js"
participant Service as "services/whatsappLeads.js"
Guest->>Cart : Complete order
Cart->>Utils : bookedItems(cart), bookingGreeting(...)
Cart->>FE_API : POST /api/leads/order-booking
FE_API->>BE_Leads : POST /api/leads/order-booking
BE_Leads->>DB : Upsert contact by phone
BE_Leads->>DB : Find or create open conversation
BE_Leads->>DB : Create note with payload
BE_Leads-->>FE_API : {success,data : {lead_id,conversation_id,note_id}}
FE_API-->>Cart : Unwrapped data
Note over BE_Leads,DB : meta_id is null so receipt sweep skips it
Pane->>BE_WA : GET /api/whatsapp-automation/contacts?search=...
BE_WA->>DB : Contacts + newest order-booking note
DB-->>Pane : Rows with order summary
Pane->>BE_WA : POST /api/whatsapp-automation/contacts/import
BE_WA->>Service : importContacts(rows)
Service->>DB : CreateMany + fill blanks
Service-->>Pane : {added,duplicates,invalid}
```

**Diagram sources**
- [Cart.jsx:822-837](file://biryanibox-frontend/src/pages/Cart.jsx#L822-L837)
- [orderBooking.js:29-75](file://biryanibox-frontend/src/utils/orderBooking.js#L29-L75)
- [api.js:1-36](file://biryanibox-frontend/src/features/leads/api.js#L1-L36)
- [leads.js:96-228](file://biryanibox-backend/routes/leads.js#L96-L228)
- [whatsappAutomation.js:1900-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1900-L2035)
- [whatsappLeads.js:33-128](file://biryanibox-backend/services/whatsappLeads.js#L33-L128)

## Detailed Component Analysis

### Public Booking Endpoint
The public route accepts minimal fields, validates them, normalizes the phone, and persists three things:
- Contact: created if missing; existing name/email are never overwritten by a weaker source.
- Conversation: reused if open; otherwise created.
- Message note: direction out, type note, status sent, meta_id null, body includes the greeting, payload carries structured order data.

Validation and safety:
- Phone required; bare ten-digit numbers get the store’s country code only here.
- Items array is sanitized, capped, and priced deterministically.
- Total falls back to sum of line totals when omitted.
- Body defaults to composed greeting when caller omits it.
- Duplicate insert race is handled by catching unique constraint error and retrying lookup.

Response:
- Success returns identifiers for lead, conversation, and note.
- Errors return clear messages through the shared error handler.

```mermaid
flowchart TD
Start(["POST /api/leads/order-booking"]) --> ValidatePhone["Normalize and validate phone"]
ValidatePhone --> PhoneOK{"Phone valid?"}
PhoneOK -- No --> ErrPhone["Return 400: phone required"]
PhoneOK --> BuildItems["Sanitize and price items"]
BuildItems --> ItemsOK{"At least one item?"}
ItemsOK -- No --> ErrItems["Return 400: items required"]
ItemsOK --> NormalizeTotal["Compute total from body or line sum"]
NormalizeTotal --> UpsertContact["Upsert contact by phone"]
UpsertContact --> ContactOK{"Contact created or found?"}
ContactOK -- No --> ErrContact["Return 503: could not store lead"]
ContactOK --> FindConversation["Find open conversation or create"]
FindConversation --> CreateNote["Create note with payload"]
UpdateThread["Update conversation last_message_at and status"]
CreateNote --> UpdateThread
UpdateThread --> Publish["Publish inbox bus event"]
Publish --> Success["Return 201 with lead_id, conversation_id, note_id"]
```

**Diagram sources**
- [leads.js:41-94](file://biryanibox-backend/routes/leads.js#L41-L94)
- [leads.js:96-228](file://biryanibox-backend/routes/leads.js#L96-L228)

**Section sources**
- [leads.js:41-94](file://biryanibox-backend/routes/leads.js#L41-L94)
- [leads.js:96-228](file://biryanibox-backend/routes/leads.js#L96-L228)

### Admin Contacts Endpoints
These endpoints manage the audience that campaigns can target later. They do not send messages.

- GET `/api/whatsapp-automation/contacts`: Lists up to 300 contacts, newest first, with optional search across name and phone. Each row includes the count of conversations and the most recent order-booking note, shaped into a compact order summary.
- POST `/api/whatsapp-automation/contacts/import`: Accepts rows, normalizes phones, deduplicates, creates new contacts, fills blank fields on existing ones, and returns a report with added, duplicates, and invalid counts plus samples.
- POST `/api/whatsapp-automation/contacts`: Creates a single contact with validated fields.
- PUT `/api/whatsapp-automation/contacts/:id`: Updates allowed fields safely.
- DELETE `/api/whatsapp-automation/contacts/:id`: Deletes a contact.

Shape and selection:
- Only the newest order-booking note is attached, avoiding N+1 queries.
- Payload fields are typed defensively before reaching the UI.

**Section sources**
- [whatsappAutomation.js:1900-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1900-L2035)

### Import Service
The import service implements the same cleaning rules used by campaign imports so behavior is consistent across screens.

Behavior:
- Normalizes each phone; rejects empty or unusable values.
- Deduplicates within the batch and against existing contacts.
- Creates many new contacts in one transactional call where possible.
- Fills blank name, email, and external ID on existing contacts without overwriting stronger data.
- Returns counts and small samples for the UI report.

Complexity:
- Single pass over input rows with Map lookups.
- One batched find for existing contacts.
- Batch create and selective updates.

**Section sources**
- [whatsappLeads.js:1-131](file://biryanibox-backend/services/whatsappLeads.js#L1-L131)

### Frontend API Layer
The frontend API module wraps calls to the backend and unwraps the `{ success, data }` envelope so components receive plain arrays or objects. It also exposes a helper to extract user-friendly error messages.

Responsibilities:
- Fetch all leads with server-side search.
- Import a sheet of contacts.
- Create, update, and delete leads.
- Normalize errors for UI feedback.

**Section sources**
- [api.js:1-36](file://biryanibox-frontend/src/features/leads/api.js#L1-L36)

### Leads Pane
The Leads pane is the operator’s view of the audience.

Features:
- Debounced search that triggers a server query.
- Visibility-based refresh so changes made elsewhere appear when the tab becomes active.
- File upload using the shared recipient reader; merges client and server reports.
- Editor for creating or editing a lead; phone validation enforces minimum digits.
- Read-only order summary showing items, totals, order type, table, and the greeting stored in the session.
- Delete confirmation and toast notifications.

Data binding:
- Columns include lead identity, last order, email, tags, chat count, and time added.
- Order button opens the editor pre-filled with the last booking.

**Section sources**
- [leads-pane.jsx:1-581](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L1-L581)

### Booking Helper
The frontend helper formats the cart into priced lines and composes the greeting stored in the note.

Responsibilities:
- Ensure quantities are positive integers.
- Round unit prices and compute line totals consistently.
- Compose a human-readable greeting including name, items, total, order type, and table.

Consistency:
- The same labels for order types are used on both frontend and backend so the Leads screen displays predictable text.

**Section sources**
- [orderBooking.js:1-76](file://biryanibox-frontend/src/utils/orderBooking.js#L1-L76)

### Checkout Integration
The checkout page prepares the booking payload and calls the public endpoint after placing the order. It uses the helper to format items and compose the greeting. Failures to record a lead are logged but do not fail the order itself.

**Section sources**
- [Cart.jsx:822-837](file://biryanibox-frontend/src/pages/Cart.jsx#L822-L837)

## Dependency Analysis
The system has clear boundaries between public booking and admin management.

```mermaid
graph LR
Cart["Cart.jsx"] --> OrderBooking["orderBooking.js"]
Cart --> FE_API["features/leads/api.js"]
FE_API --> LeadsRoute["routes/leads.js"]
FE_API --> WA_Admin["routes/whatsappAutomation.js"]
WA_Admin --> LeadService["services/whatsappLeads.js"]
Server["server.js"] --> LeadsRoute
Server --> WA_Admin
```

**Diagram sources**
- [server.js:60-88](file://biryanibox-backend/server.js#L60-L88)
- [leads.js:18-24](file://biryanibox-backend/routes/leads.js#L18-L24)
- [whatsappAutomation.js:1900-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1900-L2035)
- [whatsappLeads.js:1-131](file://biryanibox-backend/services/whatsappLeads.js#L1-L131)
- [api.js:1-36](file://biryanibox-frontend/src/features/leads/api.js#L1-L36)
- [orderBooking.js:1-76](file://biryanibox-frontend/src/utils/orderBooking.js#L1-L76)
- [Cart.jsx:822-837](file://biryanibox-frontend/src/pages/Cart.jsx#L822-L837)

Coupling and cohesion:
- The public booking route is self-contained and database-focused.
- Admin endpoints delegate heavy lifting to the import service.
- Frontend modules are thin: formatting and API calls.
- Shared utilities avoid duplication between checkout and backend note composition.

Potential risks:
- Circular dependencies are avoided by keeping services separate from routes.
- External integrations (WhatsApp messaging) are not invoked by this feature; only database rows are written.

**Section sources**
- [server.js:60-88](file://biryanibox-backend/server.js#L60-L88)
- [whatsappAutomation.js:1900-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1900-L2035)
- [whatsappLeads.js:1-131](file://biryanibox-backend/services/whatsappLeads.js#L1-L131)

## Performance Considerations
- List endpoint caps results at 300 and selects only the newest order-booking note to avoid expensive joins.
- Import batches inserts and uses transactions for updates, reducing round trips.
- Frontend debounces search to limit network requests while typing.
- Visibility-based refresh avoids polling loops; it wakes once when the tab regains focus.
- Phone normalization and deduplication happen in memory before database writes.
- Currency formatting uses deterministic rounding to prevent floating-point drift.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Missing phone number: The public endpoint requires a normalized phone. Ensure the frontend sends digits with the country code.
- Empty items: At least one priced item is required. Verify the cart formatter produces non-empty lines.
- Duplicate phone on create: The admin create/update endpoints return a conflict when the phone already exists. Use update instead.
- Import failures: Invalid rows are reported with reasons. Check phone format and ensure at least one usable column per row.
- Order not visible in Leads: The list only attaches the newest note whose payload marks it as an order-booking entry. Confirm the note was created with the correct payload.
- Stale list in another tab: The pane refreshes on visibility change; ensure the browser tab becomes visible again.

Operational checks:
- Health endpoint verifies database connectivity.
- Logs capture failed lead recording without failing the order.

**Section sources**
- [leads.js:102-120](file://biryanibox-backend/routes/leads.js#L102-L120)
- [whatsappAutomation.js:1987-2035](file://biryanibox-backend/routes/whatsappAutomation.js#L1987-L2035)
- [whatsappLeads.js:33-128](file://biryanibox-backend/services/whatsappLeads.js#L33-L128)
- [leads-pane.jsx:133-159](file://biryanibox-frontend/src/features/leads/leads-pane.jsx#L133-L159)
- [Cart.jsx:833-837](file://biryanibox-frontend/src/pages/Cart.jsx#L833-L837)

## Conclusion
The Order Booking Leads System cleanly separates customer-facing booking from administrative audience management. It captures durable, structured order history in a chat session note, keeps leads reusable across campaigns, and provides a simple, safe interface for operators to maintain the audience. Its design favors correctness, idempotency, and clarity over aggressive automation, leaving actual messaging to approved templates and separate flows.

[No sources needed since this section summarizes without analyzing specific files]