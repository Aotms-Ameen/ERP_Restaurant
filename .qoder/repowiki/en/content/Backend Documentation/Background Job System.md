# Background Job System

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [package.json](file://biryanibox-backend/package.json)
- [auth.js](file://biryanibox-backend/routes/auth.js)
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
10. [Appendices](#appendices)

## Introduction
This document explains the Biryani Box background job processing system that automates restaurant operations and customer communications. It focuses on:
- Reservation auto-assignment job that runs every 5 minutes to reserve tables for upcoming reservations within a 30-minute window.
- Catering reminder job that sends 24-hour advance notifications for scheduled catering events.
- Notification system integration with Resend email service and in-app notifications.
- Job scheduling patterns, error handling, logging, and monitoring approaches.
- Guidance for adding new background jobs and integrating external services.

The system uses Node.js with Express, Prisma for database access (Postgres via Supabase), and Resend for email delivery. Notifications are persisted in the database and exposed via an API for the frontend to consume.

## Project Structure
Background jobs are defined in the backend server entrypoint and use shared utilities for notifications and database access. The relevant files are:
- server.js: Express app bootstrap, route registration, and background job initialization.
- utils/notify.js: Notification persistence helpers (single and batch).
- routes/notifications.js: REST endpoints to read, mark as read, and delete notifications.
- config/prisma.js: Shared Prisma client instance.
- package.json: Dependencies including Resend and Nodemailer.
- routes/auth.js and routes/Feedback.js: Email sending utilities and examples of Resend usage.

```mermaid
graph TB
A["Express Server<br/>server.js"] --> B["Reservation Auto-Assign Job"]
A --> C["Catering Reminder Job"]
B --> D["Prisma Client<br/>config/prisma.js"]
C --> D
B --> E["Notification Utils<br/>utils/notify.js"]
C --> E
E --> F["Notifications API<br/>routes/notifications.js"]
C --> G["Resend Email<br/>resend"]
A --> H["Email Utilities<br/>routes/auth.js"]
A --> I["Feedback Email Example<br/>routes/Feedback.js"]
```

**Diagram sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [Feedback.js:167-188](file://biryanibox-backend/routes/Feedback.js#L167-L188)

**Section sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

## Core Components
- Reservation Auto-Assignment Job: Scans confirmed reservations not yet table-reserved and marks tables reserved when the reservation time is within the next 30 minutes. Notifies the assigned waiter and managers/owners via in-app notifications.
- Catering Reminder Job: Every hour, scans catering orders due tomorrow with status pending or confirmed and reminder_24h_sent false. Sends in-app notifications to staff and emails to owners/managers and chefs using Resend. Marks the order so reminders are not sent twice.
- Notification Utility: Provides notify and notifyMany functions to persist notifications in the database. Errors are swallowed and logged to avoid failing upstream operations.
- Notifications API: Endpoints to list unread notifications, mark all as read, mark individual as read, and delete notifications.
- Email Integration: Resend is used directly by background jobs and via shared utilities in auth and feedback routes. SMTP fallback exists in auth utilities but background jobs currently use Resend.

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [Feedback.js:167-188](file://biryanibox-backend/routes/Feedback.js#L167-L188)

## Architecture Overview
The background jobs run inside the Express process after startup. They use Prisma to query Postgres and write notifications via the notification utility. Emails are sent through Resend. In-app notifications are stored in the database and consumed by the frontend via the notifications API.

```mermaid
sequenceDiagram
participant App as "Express App"
participant ResJob as "Reservation Job"
participant CatJob as "Catering Job"
participant DB as "Prisma (Postgres)"
participant Notify as "notify.js"
participant API as "Notifications API"
participant Resend as "Resend Email"
App->>ResJob : startReservationJob()
App->>CatJob : startCateringReminderJob()
loop Every 5 minutes
ResJob->>DB : Query reservations (confirmed, not table_reserved)
alt Within 30 min window
ResJob->>DB : Update table status to reserved
ResJob->>Notify : notify(waiter)
ResJob->>Notify : notifyMany(managers)
end
end
loop Every hour
CatJob->>DB : Query catering orders due tomorrow
CatJob->>Notify : notifyMany(staff)
CatJob->>Resend : sendEmail(owners/managers/chefs)
CatJob->>DB : Mark reminder_24h_sent = true
end
API->>DB : Read notifications for user
API-->>App : JSON response with items and unreadCount
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Detailed Component Analysis

### Reservation Auto-Assignment Job
Purpose: Automatically reserve tables for confirmed reservations whose date/time falls within the next 30 minutes.

Key behaviors:
- Schedules every 5 minutes and runs once at startup.
- Queries confirmed reservations where table_reserved is false.
- Parses reservation date/time and checks if it is within the 30-minute window.
- Updates the corresponding restaurant table status to reserved.
- Notifies the waiter assigned to the table and managers/owners via in-app notifications.
- Marks the reservation as processed to prevent re-processing.

Error handling:
- Wraps logic in try/catch and logs errors without crashing the scheduler.

Scheduling pattern:
- Uses setInterval for periodic execution and setTimeout for initial run.

```mermaid
flowchart TD
Start(["Start checkReservations"]) --> Now["Compute now and windowEnd (+30 min)"]
Now --> Query["Query reservations: confirmed AND table_reserved=false"]
Query --> Loop{"For each reservation"}
Loop --> |Has date/time| Parse["Parse date + time into datetime"]
Parse --> Check{"Within 30-min window?"}
Check --> |Yes| Reserve["Update table status to reserved"]
Reserve --> WaiterNotify["notify(waiter)"]
WaiterNotify --> ManagerNotify["notifyMany(managers/owner)"]
ManagerNotify --> MarkProcessed["Mark reservation table_reserved=true"]
Check --> |No| Next["Next reservation"]
MarkProcessed --> Next
Next --> |More| Loop
Loop --> |Done| End(["End"])
Query --> |None| End
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

### Catering Reminder Job
Purpose: Send 24-hour advance notifications for catering events scheduled for tomorrow.

Key behaviors:
- Schedules every hour and runs once at startup.
- Builds tomorrow’s date range (midnight to midnight).
- Queries catering orders due tomorrow with status pending or confirmed and reminder_24h_sent false.
- For each event:
  - Creates in-app notifications for active staff (owner, manager, chef).
  - Sends HTML emails to owners/managers and chefs via Resend.
  - Marks the order reminder_24h_sent = true to prevent duplicate alerts.

Error handling:
- Wraps logic in try/catch and logs errors without crashing the scheduler.

Scheduling pattern:
- Uses setInterval for hourly execution and setTimeout for initial run.

```mermaid
flowchart TD
Start(["Start checkCateringReminders"]) --> Tomorrow["Build tomorrow range"]
Tomorrow --> Query["Query catering orders: event_date in tomorrow,<br/>status in (pending,confirmed), reminder_24h_sent=false"]
Query --> Loop{"For each event"}
Loop --> StaffNotify["notifyMany(staff: owner,manager,chef)"]
StaffNotify --> EmailOwners["sendEmail(owners/managers)"]
EmailOwners --> EmailChefs["sendEmail(chefs)"]
EmailChefs --> MarkSent["Mark reminder_24h_sent=true"]
MarkSent --> Next["Next event"]
Next --> |More| Loop
Loop --> |Done| End(["End"])
Query --> |None| End
```

**Diagram sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)

### Notification System Integration
In-app notifications:
- Persisted via notify and notifyMany from utils/notify.js.
- Error swallowing ensures notification failures do not break upstream flows.
- Exposed via routes/notifications.js for listing, marking read, and deletion.

Email integration:
- Resend is used directly in the catering reminder job and in other routes (e.g., Feedback).
- Shared email utilities exist in routes/auth.js supporting both Resend and SMTP fallbacks.

```mermaid
classDiagram
class NotifyUtils {
+notify(data)
+notifyMany(rows)
}
class NotificationsAPI {
+GET /api/notifications
+PATCH /api/notifications/read-all
+PATCH /api/notifications/ : id/read
+DELETE /api/notifications/ : id
}
class ResendClient {
+emails.send(payload)
}
class PrismaClient {
+notification.create(...)
+notification.createMany(...)
}
NotifyUtils --> PrismaClient : "persists notifications"
NotificationsAPI --> PrismaClient : "reads/updates notifications"
CateringJob --> ResendClient : "sends emails"
CateringJob --> NotifyUtils : "creates in-app notifications"
```

**Diagram sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)

**Section sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [Feedback.js:167-188](file://biryanibox-backend/routes/Feedback.js#L167-L188)

## Dependency Analysis
- server.js depends on:
  - config/prisma.js for database access.
  - utils/notify.js for notification persistence.
  - resend library for email delivery.
- notify.js depends on:
  - config/prisma.js for creating notifications.
- notifications.js depends on:
  - config/prisma.js for reading/updating notifications.
- package.json includes:
  - @prisma/client and prisma for ORM.
  - resend for email.
  - nodemailer for SMTP fallback (used in auth utilities).

```mermaid
graph LR
server["server.js"] --> prisma["config/prisma.js"]
server --> notify["utils/notify.js"]
server --> resend["resend (email)"]
notify --> prisma
notifications["routes/notifications.js"] --> prisma
auth["routes/auth.js"] --> resend
feedback["routes/Feedback.js"] --> resend
```

**Diagram sources**
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [Feedback.js:167-188](file://biryanibox-backend/routes/Feedback.js#L167-L188)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)

**Section sources**
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)
- [server.js:1-87](file://biryanibox-backend/server.js#L1-L87)
- [server.js:89-319](file://biryanibox-backend/server.js#L89-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [Feedback.js:167-188](file://biryanibox-backend/routes/Feedback.js#L167-L188)

## Performance Considerations
- Scheduling intervals:
  - Reservation job runs every 5 minutes; ensure queries remain efficient by relying on indexes on status and table_reserved columns.
  - Catering reminder job runs every hour; guard flag reminder_24h_sent prevents repeated work.
- Database access:
  - Use Prisma findMany/updateMany to minimize round-trips.
  - Avoid heavy joins; fetch only needed fields and relations.
- Email throughput:
  - Batch emails per recipient group (owners/managers vs chefs) to reduce API calls.
  - Ensure RESEND_API_KEY is configured; otherwise, logs will indicate skipped sends.
- Logging:
  - Jobs log errors and actions; consider structured logging for production observability.
- Concurrency:
  - setInterval does not queue; long-running tasks may overlap. Keep loops short and handle errors gracefully.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- No emails sent:
  - Verify RESEND_API_KEY environment variable is set. If missing, logs show skipped sends.
  - Check RESEND_FROM domain configuration; ensure the sending domain is verified in Resend.
- Duplicate reminders:
  - Catering reminder uses reminder_24h_sent flag; ensure updates succeed. Logs confirm when alerts are sent.
- Notifications not appearing:
  - Confirm notify/notifyMany calls are made; errors are swallowed and logged. Check server logs for [notify] messages.
  - Frontend should call GET /api/notifications to retrieve notifications.
- Reservation not auto-assigned:
  - Ensure reservation has valid date/time and status confirmed.
  - Check table_assigned value and that the corresponding table exists.
  - Logs include [ReservationJob] errors if any occur.

Operational tips:
- Monitor console logs for [CateringReminder], [ReservationJob], and [notify] prefixes.
- Use Prisma Studio to inspect notifications and flags like reminder_24h_sent and table_reserved.
- Validate environment variables: PORT, RESEND_API_KEY, RESEND_FROM, NODE_ENV.

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)

## Conclusion
The Biryani Box background job system provides reliable automation for table reservations and catering reminders. It integrates in-app notifications and email delivery via Resend, with robust error handling and clear logging. The design leverages simple scheduling patterns (setInterval/setTimeout) and Prisma for data access. Extending the system with new jobs follows the same patterns: initialize in server.js, use notify/notifyMany for in-app notifications, and integrate external services via environment-configured clients.

[No sources needed since this section summarizes without analyzing specific files]

## Appendices

### Adding a New Background Job
Steps:
- Define a function in server.js similar to startReservationJob or startCateringReminderJob.
- Use setInterval for periodic execution and setTimeout for an initial run.
- Use Prisma for data access and notify/notifyMany for in-app notifications.
- Integrate external services (e.g., Resend) via environment variables.
- Wrap logic in try/catch and log errors.

Guidance:
- Keep jobs idempotent using guard flags (e.g., reminder_24h_sent, table_reserved).
- Prefer batch operations to reduce database and API calls.
- Log actionable messages for monitoring and debugging.

**Section sources**
- [server.js:89-223](file://biryanibox-backend/server.js#L89-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

### Integrating External Services
- Resend:
  - Set RESEND_API_KEY and optionally RESEND_FROM.
  - Use resend.emails.send with subject and html.
  - Handle errors and log outcomes.
- SMTP fallback:
  - Configure SMTP_HOST, SMTP_USER, SMTP_PASS, and optional SMTP_PORT/SMTP_SECURE.
  - Use nodemailer transport as shown in auth utilities.

**Section sources**
- [auth.js:72-161](file://biryanibox-backend/routes/auth.js#L72-L161)
- [Feedback.js:167-188](file://biryanibox-backend/routes/Feedback.js#L167-L188)
- [package.json:1-35](file://biryanibox-backend/package.json#L1-L35)