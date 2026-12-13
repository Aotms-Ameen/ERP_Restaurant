# Support & Notifications API

<cite>
**Referenced Files in This Document**
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [Announcements.js](file://biryanibox-backend/routes/Announcements.js)
- [contact.js](file://biryanibox-backend/routes/contact.js)
- [Feedback.js](file://biryanibox-backend/routes/Feedback.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [auth.js](file://biryanibox-backend/routes/auth.js)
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
This document provides detailed API documentation for the support and notification subsystems of Biryani Box. It covers:
- In-app notification delivery and inbox management
- Announcement broadcasting, scheduling, and targeted messaging
- Contact form handling and staff alerting
- Feedback collection, complaint triage, and reply workflows
- Email notification templates via Resend
- Notification strategies and customer communication best practices

The backend uses Express routes backed by Prisma and PostgreSQL. Notifications are persisted as rows and delivered to users through a simple inbox API. Announcements can be posted immediately or scheduled, with optional email broadcasts to customers. Contact messages and feedback entries create in-app alerts and, where applicable, outbound emails.

## Project Structure
The relevant backend modules are organized by feature:
- `routes/notifications.js` — user notification inbox and read/delete operations
- `routes/Announcements.js` — announcement CRUD, targeting, scheduling, and bulk email
- `routes/contact.js` — public contact form submission and staff notification
- `routes/Feedback.js` — feedback submission, role-aware listing, read/reply flows, and reply email
- `utils/notify.js` — fire-and-forget notification persistence helpers
- `prisma/schema.prisma` — data models for notifications, announcements, contact messages, and feedback
- `routes/auth.js` — shared email transport configuration (Resend and optional SMTP)

```mermaid
graph TB
subgraph "API Routes"
N["notifications.js"]
A["Announcements.js"]
C["contact.js"]
F["Feedback.js"]
end
subgraph "Utilities"
U["utils/notify.js"]
end
subgraph "Data Layer"
S["prisma/schema.prisma"]
end
subgraph "Email"
R["Resend / SMTP"]
end
A --> U
C --> U
F --> R
A --> R
N --> S
A --> S
C --> S
F --> S
U --> S
```

**Diagram sources**
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [Announcements.js:1-282](file://biryanibox-backend/routes/Announcements.js#L1-L282)
- [contact.js:1-96](file://biryanibox-backend/routes/contact.js#L1-L96)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:457-554](file://biryanibox-backend/prisma/schema.prisma#L457-L554)
- [schema.prisma:896-951](file://biryanibox-backend/prisma/schema.prisma#L896-L951)

**Section sources**
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [Announcements.js:1-282](file://biryanibox-backend/routes/Announcements.js#L1-L282)
- [contact.js:1-96](file://biryanibox-backend/routes/contact.js#L1-L96)
- [Feedback.js:1-236](file://biryanibox-backend/routes/Feedback.js#L1-L236)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:457-554](file://biryanibox-backend/prisma/schema.prisma#L457-L554)
- [schema.prisma:896-951](file://biryanibox-backend/prisma/schema.prisma#L896-L951)

## Core Components
- Notification Inbox API
  - GET `/api/notifications` — list recent notifications for the authenticated user with unread count
  - PATCH `/api/notifications/read-all` — mark all unread notifications for the user as read
  - PATCH `/api/notifications/:id/read` — mark a single notification as read
  - DELETE `/api/notifications/:id` — delete a notification owned by the user
- Announcement API
  - GET `/api/announcements` — active announcements filtered by target roles and schedule
  - GET `/api/announcements/all` — owner/manager view of all announcements
  - POST `/api/announcements` — create an announcement; optionally notify staff and email customers
  - PUT `/api/announcements/:id` — update updatable fields
  - DELETE `/api/announcements/:id` — delete an announcement
- Contact Form API
  - POST `/api/contact` — submit a contact message; notifies owners/managers in-app
  - GET `/api/contact` — list contact messages (owner/manager)
  - PATCH `/api/contact/:id/status` — update status
  - DELETE `/api/contact/:id` — delete a contact message (owner)
- Feedback API
  - GET `/api/feedback` — role-aware listing with read flags and replies
  - POST `/api/feedback` — public submission from customers
  - PATCH `/api/feedback/:id/read` — mark read for caller’s role
  - PATCH `/api/feedback/mark-all-read` — mark all unread for caller’s role
  - POST `/api/feedback/:id/reply` — save reply and send email to customer when configured
  - DELETE `/api/feedback/:id` — delete feedback (owner)

Notification persistence is handled by `utils/notify.js`, which writes to the `Notification` model and swallows errors so that primary business operations remain unaffected.

**Section sources**
- [notifications.js:7-63](file://biryanibox-backend/routes/notifications.js#L7-L63)
- [Announcements.js:93-280](file://biryanibox-backend/routes/Announcements.js#L93-L280)
- [contact.js:13-93](file://biryanibox-backend/routes/contact.js#L13-L93)
- [Feedback.js:71-233](file://biryanibox-backend/routes/Feedback.js#L71-L233)
- [notify.js:39-61](file://biryanibox-backend/utils/notify.js#L39-L61)

## Architecture Overview
The system separates concerns between route handlers, notification utilities, and persistent models. Announcements may trigger both in-app notifications and bulk email dispatches. Contact submissions and feedback replies also integrate with in-app notifications and email.

```mermaid
sequenceDiagram
participant Client as "Client"
participant Ann as "Announcements Route"
participant Notify as "notify.js"
participant DB as "Postgres (Prisma)"
participant Email as "Resend Email"
Client->>Ann : POST /api/announcements
Ann->>DB : Create announcement
Ann->>Notify : notifyMany(staff targets)
Notify->>DB : Insert notifications
Ann->>DB : Query customers
Ann->>Email : Send bulk email (optional)
Ann-->>Client : 201 Created
```

**Diagram sources**
- [Announcements.js:136-252](file://biryanibox-backend/routes/Announcements.js#L136-L252)
- [notify.js:53-61](file://biryanibox-backend/utils/notify.js#L53-L61)
- [schema.prisma:896-932](file://biryanibox-backend/prisma/schema.prisma#L896-L932)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

## Detailed Component Analysis

### Notification Inbox API
Endpoints:
- GET `/api/notifications`
  - Auth: required
  - Response includes items and unreadCount
- PATCH `/api/notifications/read-all`
  - Auth: required
  - Marks all unread notifications for the current user as read
- PATCH `/api/notifications/:id/read`
  - Auth: required
  - Marks a specific notification as read if it belongs to the user
- DELETE `/api/notifications/:id`
  - Auth: required
  - Deletes the notification if owned by the user

Behavior:
- Queries filter by `user_id` and sort by newest first.
- Read operations use safe ownership checks before updating.
- Delete operations use `deleteMany` to preserve silent success semantics on missing rows.

```mermaid
flowchart TD
Start(["Request"]) --> CheckAuth["Authenticate user"]
CheckAuth --> Method{"Method"}
Method --> |GET| List["List notifications + unreadCount"]
Method --> |PATCH :id/read| MarkRead["Mark notification read"]
Method --> |PATCH read-all| MarkAll["Mark all unread read"]
Method --> |DELETE :id| Delete["Delete notification"]
List --> End(["Response"])
MarkRead --> End
MarkAll --> End
Delete --> End
```

**Diagram sources**
- [notifications.js:7-63](file://biryanibox-backend/routes/notifications.js#L7-L63)

**Section sources**
- [notifications.js:7-63](file://biryanibox-backend/routes/notifications.js#L7-L63)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

### Announcement Broadcasting and Scheduling
Endpoints:
- GET `/api/announcements`
  - Public endpoint with optional auth; shows active announcements targeting the caller’s role or “customer”
  - Filters out future scheduled announcements
- GET `/api/announcements/all`
  - Auth: owner/manager
  - Returns all announcements including creator info
- POST `/api/announcements`
  - Auth: owner/manager
  - Creates announcement and, if not scheduled:
    - Notifies targeted staff roles via in-app notifications
    - Notifies owners/managers when a customer-facing announcement is posted
    - Sends bulk email to all active customers when targeting “customer”
- PUT `/api/announcements/:id`
  - Auth: owner/manager
  - Updates only allowed fields; maps types safely
- DELETE `/api/announcements/:id`
  - Auth: owner/manager
  - Deletes announcement

Scheduling and targeting:
- `is_scheduled` and `scheduled_date` control visibility; only past-dated scheduled announcements appear publicly.
- `target_roles` supports audience segmentation; “customer” always included for public listing.
- Offers can be scoped to all menu items or selected items; selected items are resolved to names at read time.

Email broadcast:
- Uses Resend when `RESEND_API_KEY` is set; otherwise logs intent without sending.
- HTML template includes branding, priority badge, offer details, and festival section when present.

```mermaid
sequenceDiagram
participant Admin as "Owner/Manager"
participant Ann as "Announcements Route"
participant DB as "Postgres"
participant Notify as "notify.js"
participant Cust as "Customers"
participant Email as "Resend"
Admin->>Ann : POST /api/announcements
Ann->>DB : Create announcement
alt Not scheduled
Ann->>DB : Find staff by target_roles
Ann->>Notify : notifyMany(staff)
Ann->>DB : Find admins when targeting customers
Ann->>Notify : notifyMany(admins)
Ann->>DB : Find active customers
Ann->>Email : Send bulk email (optional)
end
Ann-->>Admin : 201 Created
```

**Diagram sources**
- [Announcements.js:136-252](file://biryanibox-backend/routes/Announcements.js#L136-L252)
- [notify.js:53-61](file://biryanibox-backend/utils/notify.js#L53-L61)
- [schema.prisma:896-932](file://biryanibox-backend/prisma/schema.prisma#L896-L932)

**Section sources**
- [Announcements.js:16-38](file://biryanibox-backend/routes/Announcements.js#L16-L38)
- [Announcements.js:93-134](file://biryanibox-backend/routes/Announcements.js#L93-L134)
- [Announcements.js:136-280](file://biryanibox-backend/routes/Announcements.js#L136-L280)
- [schema.prisma:896-932](file://biryanibox-backend/prisma/schema.prisma#L896-L932)

### Contact Form Handling
Endpoints:
- POST `/api/contact`
  - Public
  - Validates name and email; normalizes date and guest count
  - Persists contact message and notifies owners/managers in-app
- GET `/api/contact`
  - Auth: owner/manager
  - Lists messages with optional status filter
- PATCH `/api/contact/:id/status`
  - Auth: owner/manager
  - Updates status; returns updated record
- DELETE `/api/contact/:id`
  - Auth: owner
  - Deletes message

Staff alerting:
- On submission, owners and managers receive an in-app notification summarizing the contact message.

```mermaid
flowchart TD
Submit(["POST /api/contact"]) --> Validate["Validate name/email"]
Validate --> Persist["Persist contactMessage"]
Persist --> NotifyStaff["Notify owners/managers"]
NotifyStaff --> Respond["Return 201 Created"]
```

**Diagram sources**
- [contact.js:13-54](file://biryanibox-backend/routes/contact.js#L13-L54)
- [schema.prisma:934-951](file://biryanibox-backend/prisma/schema.prisma#L934-L951)

**Section sources**
- [contact.js:13-93](file://biryanibox-backend/routes/contact.js#L13-L93)
- [schema.prisma:934-951](file://biryanibox-backend/prisma/schema.prisma#L934-L951)

### Feedback Collection and Complaint Management
Endpoints:
- GET `/api/feedback`
  - Auth: owner/manager
  - Role-aware read flags and reply metadata; filters by category and read status
- POST `/api/feedback`
  - Public
  - Normalizes category and validates rating and email
- PATCH `/api/feedback/:id/read`
  - Auth: owner/manager
  - Marks read for caller’s role only
- PATCH `/api/feedback/mark-all-read`
  - Auth: owner/manager
  - Marks all unread for caller’s role
- POST `/api/feedback/:id/reply`
  - Auth: owner/manager
  - Saves reply under caller’s role columns and sends email to customer when configured
- DELETE `/api/feedback/:id`
  - Auth: owner
  - Deletes feedback

Role separation:
- Owner and manager have separate read and reply fields per feedback row.
- The response shape adapts to the caller’s role using virtual fields.

Reply email:
- When `RESEND_API_KEY` is set, a branded HTML email is sent to the customer with the reply and original feedback context.

```mermaid
sequenceDiagram
participant Customer as "Customer"
participant FE as "Frontend"
participant FB as "Feedback Route"
participant DB as "Postgres"
participant Email as "Resend"
Customer->>FE : Submit feedback
FE->>FB : POST /api/feedback
FB->>DB : Create feedback
FB-->>FE : 201 Created
FE->>FB : POST /api/feedback/ : id/reply
FB->>DB : Save reply (role-specific)
opt Email configured
FB->>Email : Send reply email
end
FB-->>FE : Updated feedback + email_sent flag
```

**Diagram sources**
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)
- [Feedback.js:158-223](file://biryanibox-backend/routes/Feedback.js#L158-L223)
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)

**Section sources**
- [Feedback.js:30-60](file://biryanibox-backend/routes/Feedback.js#L30-L60)
- [Feedback.js:71-90](file://biryanibox-backend/routes/Feedback.js#L71-L90)
- [Feedback.js:92-123](file://biryanibox-backend/routes/Feedback.js#L92-L123)
- [Feedback.js:125-156](file://biryanibox-backend/routes/Feedback.js#L125-L156)
- [Feedback.js:158-223](file://biryanibox-backend/routes/Feedback.js#L158-L223)
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)

### Email Notification Templates
Templates are embedded HTML strings used by:
- Announcement broadcast to customers
- Feedback reply to customers

Common characteristics:
- Dark theme with brand accent color
- Priority or offer badges for announcements
- Personalized greeting and footer
- Conditional sections for offers and festivals

Configuration:
- Resend client is initialized with `RESEND_API_KEY`.
- Sender address defaults to `RESEND_FROM`; falls back to a default when unset.
- If no provider is configured, some routes log intent instead of sending.

**Section sources**
- [Announcements.js:40-47](file://biryanibox-backend/routes/Announcements.js#L40-L47)
- [Announcements.js:210-246](file://biryanibox-backend/routes/Announcements.js#L210-L246)
- [Feedback.js:168-188](file://biryanibox-backend/routes/Feedback.js#L168-L188)
- [auth.js:76-115](file://biryanibox-backend/routes/auth.js#L76-L115)

### Push Notification Handling
Current implementation focuses on in-app notifications stored in the database and exposed via the notification inbox API. There is no dedicated push notification channel implemented in the referenced files. To add push support:
- Extend `utils/notify.js` to accept a device token and call a push provider.
- Store tokens on the User model and include them in notification payloads.
- Update clients to register tokens and handle push events.

[No sources needed since this section proposes conceptual extension beyond existing code]

## Dependency Analysis
Key dependencies:
- Express routers depend on Prisma for data access.
- Announcements and Feedback routes depend on Resend for email.
- All notification writers depend on `utils/notify.js` for consistent persistence.
- Authentication middleware protects sensitive endpoints.

```mermaid
graph LR
Ann["Announcements.js"] --> Notify["notify.js"]
Ann --> Resend["Resend"]
C["contact.js"] --> Notify
F["Feedback.js"] --> Resend
N["notifications.js"] --> Prisma["Prisma"]
Ann --> Prisma
C --> Prisma
F --> Prisma
Notify --> Prisma
```

**Diagram sources**
- [Announcements.js:1-8](file://biryanibox-backend/routes/Announcements.js#L1-L8)
- [contact.js:1-9](file://biryanibox-backend/routes/contact.js#L1-L9)
- [Feedback.js:1-7](file://biryanibox-backend/routes/Feedback.js#L1-L7)
- [notifications.js:1-6](file://biryanibox-backend/routes/notifications.js#L1-L6)
- [notify.js:1-11](file://biryanibox-backend/utils/notify.js#L1-L11)

**Section sources**
- [Announcements.js:1-8](file://biryanibox-backend/routes/Announcements.js#L1-L8)
- [contact.js:1-9](file://biryanibox-backend/routes/contact.js#L1-L9)
- [Feedback.js:1-7](file://biryanibox-backend/routes/Feedback.js#L1-L7)
- [notifications.js:1-6](file://biryanibox-backend/routes/notifications.js#L1-L6)
- [notify.js:1-11](file://biryanibox-backend/utils/notify.js#L1-L11)

## Performance Considerations
- Bulk email dispatch uses concurrent promises; failures do not block other sends.
- Notification writes are fire-and-forget; errors are logged and swallowed to avoid impacting primary operations.
- Announcement queries fold relations and resolve offer items in batches to minimize round trips.
- Database indexes exist on frequently filtered columns such as `user_id`, `is_read`, `created_at`, and `status`.

Recommendations:
- Consider rate limiting bulk email sends to avoid provider throttling.
- Add pagination to large notification lists and announcement listings.
- Cache resolved offer item names for repeated reads within a request.
- Monitor Resend error rates and implement retry/backoff for transient failures.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- Missing email provider:
  - Symptom: Emails not sent; logs show intent.
  - Resolution: Set `RESEND_API_KEY` or configure SMTP variables.
- Unknown field rejection:
  - Symptom: Prisma throws on unknown keys.
  - Resolution: Only send fields declared in route whitelists or schema.
- Not found responses:
  - Symptom: 404 on update/delete for stale IDs.
  - Resolution: Ensure IDs exist; routes map Prisma P2025 to 404 where appropriate.
- Notification write failures:
  - Symptom: Logs indicate notification creation failed.
  - Resolution: Investigate database connectivity; primary operations still succeed.

Operational tips:
- Use smoke tests to validate CRUD behavior across domains.
- Verify environment variables for email providers before deployment.
- Inspect logs for `[Email]` and `[notify]` scopes to diagnose delivery paths.

**Section sources**
- [Announcements.js:40-47](file://biryanibox-backend/routes/Announcements.js#L40-L47)
- [Feedback.js:168-188](file://biryanibox-backend/routes/Feedback.js#L168-L188)
- [notify.js:29-37](file://biryanibox-backend/utils/notify.js#L29-L37)
- [auth.js:76-115](file://biryanibox-backend/routes/auth.js#L76-L115)

## Conclusion
The Support & Notifications API provides robust in-app notification management, announcement broadcasting with scheduling and targeting, contact form handling with staff alerts, and a comprehensive feedback workflow with role-aware triage and reply emails. Email delivery is integrated via Resend with graceful fallbacks. For production readiness, consider adding push notification support, pagination, caching, and enhanced error monitoring.

[No sources needed since this section summarizes without analyzing specific files]