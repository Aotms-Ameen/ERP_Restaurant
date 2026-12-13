# Background Job Processing

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [notifications.js](file://biryanibox-backend/routes/notifications.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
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
This document explains the background job processing used by the Biryani Box backend to automate two recurring tasks:
- Reservation auto-assignment: every five minutes, confirmed reservations within a 30-minute window are processed and their tables are reserved.
- Catering reminder system: every hour, catering events scheduled for tomorrow receive staff notifications and emails.

The implementation uses Node.js timers, Prisma queries against PostgreSQL, email delivery via Resend, and in-app notifications persisted in the database. It also documents error handling, state flags that prevent duplicate work, notification dispatch patterns, monitoring and logging strategies, and guidance for scaling and concurrent execution.

## Project Structure
Background jobs are started when the Express server starts listening. Each job is defined as a function in the server entry file and uses `setInterval` plus an initial startup run. Jobs read from domain-specific tables, update state flags, send emails, and create in-app notifications through a shared utility.

```mermaid
graph TB
A["Express Server<br/>server.js"] --> B["Reservation Auto-Reserve Job<br/>every 5 minutes"]
A --> C["Catering Reminder Job<br/>every 1 hour"]
B --> D["Prisma Reservation Query"]
B --> E["Prisma RestaurantTable Update"]
B --> F["In-App Notifications<br/>utils/notify.js"]
C --> G["Prisma CateringOrder Query"]
C --> H["Email via Resend"]
C --> F
I["Routes"] --> J["Reservations API<br/>routes/reservations.js"]
I --> K["Catering API<br/>routes/catering.js"]
L["Notifications API<br/>routes/notifications.js"] --> M["Notification Inbox<br/>Prisma Notification"]
```

**Diagram sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)
- [notifications.js:1-66](file://biryanibox-backend/routes/notifications.js#L1-L66)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

**Section sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Core Components
- Reservation auto-reserve job: scans confirmed reservations without a table reservation flag, checks if the reservation time falls within the next 30 minutes, marks the corresponding restaurant table as reserved, notifies the assigned waiter, and notifies managers or owners.
- Catering reminder job: scans catering orders with event dates in the next day, sends in-app reminders to active staff roles, emails chefs and managers, and sets a guard flag so reminders are not sent twice.
- Notification utility: provides fire-and-forget functions to persist in-app notifications without failing the caller on transient errors.
- Email helper: optional email sending using Resend; logs when no API key is configured.
- Database models: Reservation, RestaurantTable, CateringOrder, and Notification define the schema and indexes used by the jobs.

Key responsibilities:
- Scheduling: `setInterval` and startup `setTimeout`.
- Data access: Prisma queries scoped by status and date windows.
- State management: boolean flags (`table_reserved`, `reminder_24h_sent`) ensure idempotent processing.
- Dispatch: in-app notifications via `notify`/`notifyMany`; emails via Resend.
- Error handling: try/catch around each job loop; swallow non-fatal errors in notification writes.

**Section sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-656](file://biryanibox-backend/prisma/schema.prisma#L571-L656)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

## Architecture Overview
The background job architecture centers on the Express server process. Two independent timer-driven jobs run concurrently inside the same process. They share the Prisma client and the notification utility but do not share mutable state beyond the database.

```mermaid
sequenceDiagram
participant App as "Express App"
participant ResJob as "Reservation Job"
participant CatJob as "Catering Job"
participant DB as "PostgreSQL (Prisma)"
participant Notify as "notify.js"
participant Email as "Resend Email"
App->>ResJob : startReservationJob()
App->>CatJob : startCateringReminderJob()
Note over ResJob : Every 5 minutes
ResJob->>DB : find reservations where status=confirmed AND table_reserved=false
DB-->>ResJob : upcoming reservations
alt Within 30-minute window
ResJob->>DB : update restaurant table status=reserved
ResJob->>Notify : notify waiter + managers
Notify->>DB : create notifications
ResJob->>DB : set table_reserved=true
end
Note over CatJob : Every 60 minutes
CatJob->>DB : find catering orders for tomorrow with reminder_24h_sent=false
DB-->>CatJob : matching events
CatJob->>Notify : notify owner/manager/chef
Notify->>DB : create notifications
CatJob->>Email : send emails to chefs and managers
CatJob->>DB : set reminder_24h_sent=true
```

**Diagram sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Detailed Component Analysis

### Reservation Auto-Assignment Job
The reservation job runs every five minutes and processes confirmed reservations whose scheduled time is within the next 30 minutes. For each eligible reservation:
- It parses the stored date and time string into a JavaScript Date.
- It checks whether the reservation datetime is between now and now plus 30 minutes.
- If a table is assigned, it updates the restaurant table status to reserved.
- It finds the waiter associated with the table and sends an in-app notification.
- It also notifies active owners and managers.
- Finally, it sets `table_reserved = true` to avoid reprocessing.

```mermaid
flowchart TD
Start(["Start checkReservations"]) --> Now["Compute now and windowEnd = now + 30 min"]
Now --> Query["Query reservations:<br/>status='confirmed' AND table_reserved=false"]
Query --> Loop{"For each reservation"}
Loop --> |Has date/time| Parse["Parse date + time string to DateTime"]
Parse --> InWindow{"Is reservation time within [now, windowEnd]?"}
InWindow --> |No| Next["Next reservation"]
InWindow --> |Yes| HasTable{"Has table_assigned?"}
HasTable --> |No| MarkProcessed["Set table_reserved=true"]
HasTable --> |Yes| UpdateTable["Update restaurant table status='reserved'"]
UpdateTable --> FindWaiter["Find waiter for table"]
FindWaiter --> NotifyWaiter["Send in-app notification to waiter"]
NotifyWaiter --> NotifyManagers["Send in-app notifications to owners/managers"]
NotifyManagers --> MarkProcessed
MarkProcessed --> Next
Next --> |More| Loop
Loop --> |Done| End(["End"])
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

**Section sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [schema.prisma:571-598](file://biryanibox-backend/prisma/schema.prisma#L571-L598)
- [schema.prisma:600-621](file://biryanibox-backend/prisma/schema.prisma#L600-L621)

### Catering Reminder System
The catering reminder job runs every hour and targets catering orders scheduled for tomorrow. For each matching order:
- It builds a date range for the next calendar day.
- It queries catering orders with event_date in that range, status in pending or confirmed, and `reminder_24h_sent = false`.
- It creates in-app notifications for active owners, managers, and chefs.
- It sends emails to chefs and managers using Resend.
- It sets `reminder_24h_sent = true` to prevent duplicate reminders.

```mermaid
flowchart TD
Start(["Start checkCateringReminders"]) --> Tomorrow["Build tomorrow midnight-to-midnight range"]
Tomorrow --> Query["Query catering orders:<br/>event_date in tomorrow range,<br/>status in ['pending','confirmed'],<br/>reminder_24h_sent=false"]
Query --> Loop{"For each event"}
Loop --> NotifyStaff["Create in-app notifications for owner/manager/chef"]
NotifyStaff --> EmailChefs["Send email to chefs"]
EmailChefs --> EmailManagers["Send email to owners/managers"]
EmailManagers --> MarkSent["Set reminder_24h_sent=true"]
MarkSent --> Next["Next event"]
Next --> |More| Loop
Loop --> |Done| End(["End"])
```

**Diagram sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)

**Section sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)
- [schema.prisma:623-656](file://biryanibox-backend/prisma/schema.prisma#L623-L656)

### Notification Dispatch Utility
The notification utility abstracts in-app notification creation. It filters incoming payloads to only include columns present in the Notification model, then performs either single or batch inserts. Errors are swallowed and logged so that notification failures do not fail the calling route or job.

```mermaid
classDiagram
class Notify {
+notify(data) Promise~Notification~
+notifyMany(rows) Promise~{count}~
-pick(row) Object
-swallow(scope, err) void
}
class PrismaClient {
+notification.create(data)
+notification.createMany(data)
}
Notify --> PrismaClient : "uses"
```

**Diagram sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

**Section sources**
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

### Email Delivery Pattern
Both jobs use a small email helper that optionally sends HTML emails via Resend. When the API key is missing, it logs what would have been sent instead of throwing. This keeps jobs resilient during local development or misconfiguration.

```mermaid
flowchart TD
Build["Build subject + html"] --> Key{"RESEND_API_KEY set?"}
Key --> |No| Log["Log intended send"]
Key --> |Yes| Send["Call Resend.emails.send"]
Send --> Ok{"Success?"}
Ok --> |Yes| Done["Return"]
Ok --> |No| Err["Log error message"]
```

**Diagram sources**
- [server.js:100-104](file://biryanibox-backend/server.js#L100-L104)

**Section sources**
- [server.js:100-104](file://biryanibox-backend/server.js#L100-L104)

### Database Queries for Job Triggers
- Reservation trigger query: selects confirmed reservations without the table reservation flag. The job then filters by computed reservation datetime within the 30-minute window.
- Catering trigger query: selects catering orders with event_date in the next day, status in pending or confirmed, and reminder flag false.

These queries rely on indexes declared in the schema for performance:
- Reservation: index on status and date.
- CateringOrder: index on status and event_date.
- Notification: indexes on user_id with is_read and created_at.

**Section sources**
- [server.js:233-245](file://biryanibox-backend/server.js#L233-L245)
- [server.js:106-123](file://biryanibox-backend/server.js#L106-L123)
- [schema.prisma:595-597](file://biryanibox-backend/prisma/schema.prisma#L595-L597)
- [schema.prisma:653-655](file://biryanibox-backend/prisma/schema.prisma#L653-L655)
- [schema.prisma:474-477](file://biryanibox-backend/prisma/schema.prisma#L474-L477)

### State Management for Processed Jobs
State flags ensure idempotency:
- `table_reserved` on Reservation prevents the auto-reserve job from re-processing the same reservation.
- `reminder_24h_sent` on CateringOrder prevents duplicate 24-hour reminders.

These flags are updated after successful processing, even if downstream steps like email sending fail. This design ensures that retries do not cause duplicate notifications.

**Section sources**
- [server.js:302-307](file://biryanibox-backend/server.js#L302-L307)
- [server.js:205-210](file://biryanibox-backend/server.js#L205-L210)
- [schema.prisma:588-590](file://biryanibox-backend/prisma/schema.prisma#L588-L590)
- [schema.prisma:647-649](file://biryanibox-backend/prisma/schema.prisma#L647-L649)

### Monitoring Approaches, Logging Strategies, and Debugging Techniques
- Console logging:
  - Reservation job logs errors under `[ReservationJob]`.
  - Catering reminder job logs errors under `[CateringReminderJob]` and per-event success lines.
  - Email helper logs intended sends when the API key is missing and logs errors otherwise.
  - Notification utility logs failures under `[notify]`.
- Debugging tips:
  - Verify environment variables: `RESEND_API_KEY`, `RESEND_FROM`, `DATABASE_URL`.
  - Confirm indexes exist on status and date fields for fast scans.
  - Inspect `table_reserved` and `reminder_24h_sent` flags to confirm idempotency.
  - Use the manual catering reminder endpoint for testing: `/api/catering/send-reminders`.
- Monitoring recommendations:
  - Add structured logging with timestamps and job names.
  - Track metrics such as number of processed reservations per run and number of reminders sent per run.
  - Alert on repeated email send failures or database connection errors.

**Section sources**
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [server.js:100-104](file://biryanibox-backend/server.js#L100-L104)
- [notify.js:34-37](file://biryanibox-backend/utils/notify.js#L34-L37)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### Retry Mechanisms and Error Handling
- Jobs wrap their entire loop in try/catch and log errors without crashing the process.
- Notification writes swallow errors and return a minimal result object so callers continue normally.
- Email sending catches exceptions and logs them; missing API keys result in a log line rather than failure.
- Idempotency flags act as a natural retry guard: once a row is marked processed, subsequent runs skip it.

Recommended improvements:
- Introduce a bounded retry queue for failed emails with exponential backoff.
- Persist failed job attempts with timestamps and error messages for later inspection.
- Add circuit breaker behavior for external services like Resend.

**Section sources**
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [notify.js:34-37](file://biryanibox-backend/utils/notify.js#L34-L37)
- [server.js:100-104](file://biryanibox-backend/server.js#L100-L104)

### Scaling Background Jobs and Handling Concurrent Execution
Current design:
- Single-process timers run both jobs.
- No distributed lock or worker queue; concurrency is limited to one instance unless multiple server processes are deployed.

Scaling guidance:
- Move jobs to a dedicated worker process or a task queue (e.g., BullMQ, Agenda, or a cron service).
- Use a distributed lock (database advisory lock or Redis-based lock) to ensure only one worker processes a given time window.
- Partition work by date ranges or by tenant/location to reduce contention.
- Batch notification writes and email sends to reduce overhead.
- Monitor queue depth, job latency, and failure rates; scale workers horizontally based on load.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The background jobs depend on:
- Prisma client for data access.
- Notification utility for in-app notifications.
- Resend for email delivery.
- Domain models: Reservation, RestaurantTable, CateringOrder, Notification.

```mermaid
graph LR
Server["server.js"] --> Prisma["Prisma Client"]
Server --> Notify["utils/notify.js"]
Server --> Resend["Resend Email"]
Server --> ResModel["Reservation"]
Server --> TableModel["RestaurantTable"]
Server --> CateringModel["CateringOrder"]
Notify --> NotifModel["Notification"]
```

**Diagram sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-656](file://biryanibox-backend/prisma/schema.prisma#L571-L656)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

**Section sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [schema.prisma:571-656](file://biryanibox-backend/prisma/schema.prisma#L571-L656)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)

## Performance Considerations
- Index usage:
  - Reservation queries benefit from indexes on status and date.
  - Catering queries benefit from indexes on status and event_date.
  - Notification inbox queries benefit from indexes on user_id with is_read and created_at.
- Avoid full table scans by filtering on status and date ranges.
- Keep loops lightweight; parse only necessary fields and avoid unnecessary joins.
- Batch notification writes using `notifyMany` to reduce round trips.
- Consider moving heavy email composition off the hot path into a background queue.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common issues and resolutions:
- No reminders sent:
  - Check `reminder_24h_sent` flag on CateringOrder rows.
  - Ensure event_date falls within the next calendar day and status is pending or confirmed.
  - Verify RESEND_API_KEY and RESEND_FROM environment variables.
- Reservation not auto-reserved:
  - Confirm status is confirmed and `table_reserved` is false.
  - Validate date and time parsing; ensure time strings match expected format.
  - Check that the table exists and has a valid table_number.
- Notifications not appearing:
  - Verify user_id is correct and user is active.
  - Check notification indexes and ensure the inbox query scopes by user_id.
- Email failures:
  - Inspect console logs for `[Email]` entries.
  - Validate Resend API key and sender address.
  - Test with the manual catering reminder endpoint.

Operational checks:
- Confirm server logs show scheduler start messages.
- Review error logs prefixed with `[ReservationJob]`, `[CateringReminderJob]`, and `[notify]`.
- Use the manual endpoint `/api/catering/send-reminders` to validate logic end-to-end.

**Section sources**
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [server.js:100-104](file://biryanibox-backend/server.js#L100-L104)
- [notify.js:34-37](file://biryanibox-backend/utils/notify.js#L34-L37)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

## Conclusion
The background job system automates critical operational tasks using simple, reliable patterns:
- Timer-driven scheduling with startup runs.
- Database-scoped queries with status and date filters.
- Idempotent state flags to prevent duplicate work.
- Fire-and-forget in-app notifications and optional email delivery.
- Defensive error handling and logging for resilience.

To improve reliability and scalability, consider migrating to a distributed job queue, adding retry policies, and instrumenting metrics and alerts. These changes will make the system robust under higher load and multi-instance deployments while preserving the current behavior and contracts.