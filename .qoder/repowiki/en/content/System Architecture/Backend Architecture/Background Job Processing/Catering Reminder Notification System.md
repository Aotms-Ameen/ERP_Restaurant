# Catering Reminder Notification System

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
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
This document explains the automated catering reminder notification system that sends 24-hour advance alerts for scheduled catering events. It covers the background job, query logic for upcoming events, email template rendering, and dispatch via the Resend API. It also documents integration with the notification utility functions for both in-app notifications and emails, scheduling behavior, error handling, retry considerations, template customization options, recipient management, tracking of sent reminders, and guidance for testing and debugging delivery issues.

## Project Structure
The catering reminder feature spans several backend files:
- Background scheduler entry point
- Catering route endpoints including a manual reminder trigger
- Notification utility for in-app messages
- Notification inbox routes for reading and marking notifications
- Database schema defining catering orders and notifications

```mermaid
graph TB
subgraph "Backend"
A["server.js<br/>Background scheduler"]
B["routes/catering.js<br/>Catering endpoints + manual reminders"]
C["utils/notify.js<br/>In-app notification writes"]
D["routes/notifications.js<br/>Notification inbox"]
E["prisma/schema.prisma<br/>Models: CateringOrder, Notification"]
end
A --> B
A --> C
B --> C
B --> E
C --> E
D --> E
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

## Core Components
- Background scheduler: runs hourly to find catering events scheduled for tomorrow and dispatches staff and customer notifications.
- Manual reminder endpoint: allows owners/managers to trigger the same reminder flow on demand.
- In-app notification utility: persists notifications for users without blocking the caller.
- Notification inbox: reads and marks notifications as read.
- Email dispatch: uses Resend when configured; otherwise logs locally for development.

Key responsibilities:
- Identify upcoming catering events within a one-day window.
- Send in-app notifications to active staff (owner, manager, chef).
- Send HTML emails to chefs, managers, and customers.
- Mark events so reminders are not repeated.

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Architecture Overview
The system combines a time-based scheduler, database queries, in-app notifications, and email delivery.

```mermaid
sequenceDiagram
participant Scheduler as "server.js<br/>startCateringReminderJob()"
participant DB as "Prisma<br/>Postgres"
participant Notify as "utils/notify.js"
participant Resend as "Resend API"
participant Inbox as "routes/notifications.js"
Scheduler->>DB : Query catering_orders where event_date is tomorrow,<br/>status in (pending, confirmed), reminder_24h_sent = false
DB-->>Scheduler : Matching events
loop For each event
Scheduler->>DB : Fetch active staff (owner, manager, chef)
Scheduler->>Notify : notifyMany({ user_id, type, title, message })
Notify->>DB : Create many notifications
DB-->>Notify : { count }
Scheduler->>Resend : sendEmail(to=chef.email, subject, html)
Resend-->>Scheduler : success or error logged
Scheduler->>Resend : sendEmail(to=manager.email, subject, html)
Resend-->>Scheduler : success or error logged
Scheduler->>Resend : sendEmail(to=customer.email, subject, html)
Resend-->>Scheduler : success or error logged
Scheduler->>DB : Update event.reminder_24h_sent = true
end
Note over Inbox,DB : Users read notifications via GET /api/notifications
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Detailed Component Analysis

### Background Job: 24-Hour Catering Reminder
- Scheduling: The server starts the job at boot and runs it every hour. It also runs once after startup to catch any events due shortly after deployment.
- Query logic: Finds catering orders whose `event_date` falls within the next calendar day, with status `pending` or `confirmed`, and where `reminder_24h_sent` is false.
- Recipients:
  - In-app notifications to all active staff (owner, manager, chef).
  - Emails to active chefs and active managers.
  - Email to the customer if an email address exists.
- Template rendering: HTML templates are built inline per recipient group, including event details such as type, date, guest count, venue, contact info, and menu items.
- Idempotency: After processing each event, the job sets `reminder_24h_sent = true` so the same event is not reminded twice.

```mermaid
flowchart TD
Start(["Start checkCateringReminders()"]) --> BuildWindow["Build tomorrow's date range"]
BuildWindow --> QueryEvents["Query catering_orders:<br/>event_date in tomorrow window,<br/>status in (pending, confirmed),<br/>reminder_24h_sent = false"]
QueryEvents --> HasEvents{"Any events?"}
HasEvents --> |No| End(["Exit"])
HasEvents --> |Yes| LoopEvents["For each event"]
LoopEvents --> FetchStaff["Fetch active staff (owner, manager, chef)"]
FetchStaff --> CreateNotifs["notifyMany(in-app notifications)"]
CreateNotifs --> EmailChefs["sendEmail to chefs"]
EmailChefs --> EmailManagers["sendEmail to managers"]
EmailManagers --> EmailCustomer["sendEmail to customer if email present"]
EmailCustomer --> MarkSent["Update event.reminder_24h_sent = true"]
MarkSent --> NextEvent{"More events?"}
NextEvent --> |Yes| LoopEvents
NextEvent --> |No| End
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

### Manual Reminder Endpoint
- Purpose: Allows authenticated owners/managers to trigger the same reminder flow on demand.
- Behavior: Mirrors the background job’s query and dispatch logic, including in-app notifications and emails to chefs, managers, and customers. It also updates the guard flag to prevent duplicate reminders.

```mermaid
sequenceDiagram
participant Admin as "Owner/Manager"
participant Route as "routes/catering.js<br/>GET /send-reminders"
participant DB as "Prisma"
participant Notify as "utils/notify.js"
participant Resend as "Resend API"
Admin->>Route : GET /api/catering/send-reminders
Route->>DB : Find events for tomorrow with guard=false
DB-->>Route : Events
Route->>Notify : notifyMany(staff)
Route->>Resend : sendEmail(chefs, managers, customer)
Route->>DB : Update reminder_24h_sent=true
Route-->>Admin : Summary of sent reminders
```

**Diagram sources**
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

**Section sources**
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### In-App Notification Utility
- Responsibility: Persist notifications for users without failing the calling operation.
- Design:
  - Filters input fields to only include columns that exist on the notifications table.
  - Wraps writes in try/catch and returns a stable shape even on failure, logging errors instead of propagating them.
  - Supports single and bulk inserts.

```mermaid
classDiagram
class Notify {
+notify(data) Promise~object~
+notifyMany(rows) Promise~object~
-pick(row) object
-swallow(scope, err) object
}
class PrismaClient {
+notification.create(data)
+notification.createMany(data)
}
Notify --> PrismaClient : "writes notifications"
```

**Diagram sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

### Notification Inbox
- Provides endpoints to:
  - List recent notifications for the current user.
  - Count unread notifications.
  - Mark all notifications as read.
  - Mark a specific notification as read.
  - Delete a notification.

```mermaid
sequenceDiagram
participant User as "Authenticated User"
participant API as "routes/notifications.js"
participant DB as "Prisma"
User->>API : GET /api/notifications
API->>DB : findMany(user_id, order by created_at desc, take 50)
DB-->>API : Notifications
API->>DB : count(user_id, is_read=false)
DB-->>API : Unread count
API-->>User : { data, unreadCount }
User->>API : PATCH /api/notifications/ : id/read
API->>DB : update is_read=true
DB-->>API : Updated notification
API-->>User : { success, data }
```

**Diagram sources**
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

**Section sources**
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

### Email Dispatch and Templates
- Provider: Uses Resend when `RESEND_API_KEY` is set; otherwise logs the intended send for local development.
- From address: Defaults to a configured environment variable or a fallback sender.
- Templates:
  - Staff alert: includes event type, formatted date, guests, venue, status, client contact, and optional menu items.
  - Manager email: includes event summary and contact details.
  - Chef email: includes prep-focused details and menu items.
  - Customer email: friendly reminder with event details and status.
- Error handling: Errors from Resend are logged; the job continues processing other events.

```mermaid
flowchart TD
A["Build HTML template per recipient group"] --> B["Call sendEmail(to, subject, html)"]
B --> C{"RESEND_API_KEY set?"}
C --> |No| D["Log intended send (development mode)"]
C --> |Yes| E["resend.emails.send(...)"]
E --> F{"Success?"}
F --> |Yes| G["Proceed"]
F --> |No| H["Log error and continue"]
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### Data Model Integration
- CateringOrder:
  - Contains event details, contact information, pricing, status, and the `reminder_24h_sent` guard flag.
  - Indexed on `status` and `event_date` to support efficient queries.
- Notification:
  - Stores per-user notifications with type, title, message, and read state.
  - Indexed on `(user_id, is_read)` and `(user_id, created_at)` for fast inbox queries.

```mermaid
erDiagram
USER {
string id PK
string name
string email
string role
boolean is_active
}
NOTIFICATION {
string id PK
string user_id FK
string type
string title
string message
boolean is_read
datetime created_at
}
CATERING_ORDER {
string id PK
string customer_name
string email
string phone
string event_type
datetime event_date
int guest_count
string venue
string[] menu_items
float total_price
string status
boolean reminder_24h_sent
datetime created_at
}
USER ||--o{ NOTIFICATION : receives
CATERING_ORDER ||--o{ NOTIFICATION : triggers (via staff)
```

**Diagram sources**
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

**Section sources**
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

## Dependency Analysis
- Server boot registers the catering reminder job alongside other background jobs.
- The job depends on:
  - Prisma client for Postgres queries.
  - Notification utility for in-app messages.
  - Resend client for email delivery.
- The manual endpoint reuses the same query and dispatch logic, ensuring consistency between scheduled and triggered reminders.
- The inbox route depends on the notifications model and indexes for performance.

```mermaid
graph LR
Server["server.js"] --> Job["startCateringReminderJob()"]
Job --> Prisma["Prisma Client"]
Job --> Notify["utils/notify.js"]
Job --> Resend["Resend API"]
CateringRoute["routes/catering.js"] --> Notify
CateringRoute --> Resend
Inbox["routes/notifications.js"] --> Prisma
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Performance Considerations
- Query efficiency:
  - Use indexed columns (`status`, `event_date`) to filter upcoming events quickly.
  - Limit results to the next calendar day to keep scans small.
- Batch writes:
  - Use `createMany` for in-app notifications to reduce round-trips.
- Email throughput:
  - Send emails sequentially per recipient group; errors do not abort the entire batch.
- Guard flag:
  - `reminder_24h_sent` prevents duplicate reminders and reduces redundant work.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and how to diagnose them:
- No reminders sent:
  - Verify `RESEND_API_KEY` is set in production; otherwise, emails are only logged.
  - Confirm events have `status` in `pending` or `confirmed` and `reminder_24h_sent = false`.
  - Ensure `event_date` falls within the next calendar day.
- Duplicate reminders:
  - Check that `reminder_24h_sent` is updated after processing.
- In-app notifications missing:
  - Inspect logs from the notification utility; failures are swallowed but logged.
  - Verify the inbox endpoint returns notifications for the user.
- Delivery failures:
  - Review Resend error logs; ensure the sending domain is verified.
  - If using SMTP fallback elsewhere, confirm credentials and host configuration.

Operational checks:
- Manually trigger reminders via the protected endpoint to validate end-to-end flow.
- Monitor server logs for `[CateringReminder]` and `[notify]` entries.
- Validate inbox counts and read states through the notifications endpoint.

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Conclusion
The catering reminder system reliably identifies upcoming events, notifies staff through in-app messages, and sends tailored HTML emails via Resend. It uses a guard flag to avoid duplicates, filters inputs for robustness, and provides a manual endpoint for on-demand reminders. With proper environment configuration and monitoring, the system ensures timely preparation and communication for catering events.

[No sources needed since this section summarizes without analyzing specific files]