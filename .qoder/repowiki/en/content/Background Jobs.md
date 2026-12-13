# Background Jobs

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [notify.js](file://biryanibox-backend/utils/notify.js)
- [reservations.js](file://biryanibox-backend/routes/reservations.js)
- [catering.js](file://biryanibox-backend/routes/catering.js)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [errorHandler.js](file://biryanibox-backend/middleware/errorHandler.js)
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
This document explains the Biryani Box background job system that powers two automated workflows:
- Reservation auto-assignment and 30-minute alerts
- Catering reminder notifications before scheduled events

It also covers the scheduling framework, error handling, logging, monitoring guidance, Resend email integration, and how to add new jobs or schedules safely.

## Project Structure
Background jobs are implemented directly in the Express server startup flow. They use Node.js timers to run periodic tasks against Prisma-managed Postgres tables and integrate with a notification utility and Resend for email delivery.

```mermaid
graph TB
A["Express Server<br/>server.js"] --> B["Reservation Job<br/>startReservationJob()"]
A --> C["Catering Reminder Job<br/>startCateringReminderJob()"]
B --> D["Prisma Client<br/>config/prisma.js"]
C --> D
B --> E["Notification Utility<br/>utils/notify.js"]
C --> E
C --> F["Resend Email API"]
B --> G["Reservations Route<br/>routes/reservations.js"]
C --> H["Catering Route<br/>routes/catering.js"]
```

**Diagram sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

**Section sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Core Components
- Scheduling layer: Node.js `setInterval` and `setTimeout` inside the server bootstrap.
- Reservation auto-reserve job: scans confirmed reservations within a time window, marks table reserved, notifies waiters and managers.
- Catering reminder job: scans catering orders due tomorrow, sends staff in-app notifications and emails via Resend, then marks reminders sent.
- Notification utility: fire-and-forget writes to the notifications table with safe column filtering and swallowed errors.
- Email integration: Resend client used by both routes and background jobs.
- Database access: shared Prisma client instance.

**Section sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Architecture Overview
The background jobs run as part of the main process lifecycle. Each job is a function invoked on startup and rescheduled at fixed intervals. Data flows from Prisma queries into notification and email actions.

```mermaid
sequenceDiagram
participant App as "Express App"
participant ResJob as "Reservation Job"
participant CatJob as "Catering Reminder Job"
participant DB as "Prisma (Postgres)"
participant Notify as "notify.js"
participant Resend as "Resend API"
App->>ResJob : startReservationJob()
App->>CatJob : startCateringReminderJob()
loop Every 5 minutes
ResJob->>DB : find reservations (confirmed, not reserved)
alt Within 30-min window
ResJob->>DB : update table status to reserved
ResJob->>Notify : notify waiter + managers
Notify-->>ResJob : {count}
end
end
loop Every 60 minutes
CatJob->>DB : find catering orders due tomorrow
alt Found events
CatJob->>Notify : notify owners/managers/chefs
CatJob->>Resend : send emails to managers + chefs
CatJob->>DB : mark reminder_24h_sent = true
end
end
```

**Diagram sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

## Detailed Component Analysis

### Reservation Auto-Assignment and Alerts
The reservation job runs every 5 minutes and once after startup. It finds confirmed reservations that have not been processed yet, parses date/time, checks if the reservation falls within the next 30 minutes, and:
- Marks the assigned table as reserved
- Notifies the waiter associated with the table
- Notifies owners and managers
- Marks the reservation as processed so it does not re-run

```mermaid
flowchart TD
Start(["Start checkReservations"]) --> Query["Query confirmed reservations<br/>table_reserved = false"]
Query --> Loop{"For each reservation"}
Loop --> Parse["Parse date + time to datetime"]
Parse --> InWindow{"Within next 30 minutes?"}
InWindow --> |No| Next["Next reservation"]
InWindow --> |Yes| MarkTable["Mark table status = reserved"]
MarkTable --> NotifyWaiter["Notify waiter via notify()"]
NotifyWaiter --> NotifyManagers["Notify owners/managers via notifyMany()"]
NotifyManagers --> MarkDone["Set table_reserved = true"]
MarkDone --> Next
Next --> End(["End"])
```

**Diagram sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

Key behaviors:
- Time parsing supports formats like “7:30 PM”
- Conflict detection logic exists in the reservations route; the background job focuses on alerting and marking
- Notifications are written to the notifications table using the utility

**Section sources**
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [reservations.js:43-81](file://biryanibox-backend/routes/reservations.js#L43-L81)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

### Catering Reminder Notification System
The catering reminder job runs every hour and once after startup. It:
- Finds catering orders due tomorrow with status pending or confirmed and reminder not yet sent
- Builds an HTML email template
- Sends in-app notifications to owners, managers, and chefs
- Sends emails to managers and chefs via Resend
- Marks the order’s reminder flag to prevent duplicate sends

```mermaid
flowchart TD
Start(["Start checkCateringReminders"]) --> BuildRange["Build tomorrow's date range"]
BuildRange --> Query["Find catering orders due tomorrow<br/>status in (pending, confirmed)<br/>reminder_24h_sent != true"]
Query --> HasEvents{"Any events?"}
HasEvents --> |No| End(["Exit"])
HasEvents --> |Yes| StaffNotify["Notify staff via notifyMany()"]
StaffNotify --> ManagersEmail["Send email to managers via Resend"]
ManagersEmail --> ChefsEmail["Send email to chefs via Resend"]
ChefsEmail --> MarkFlag["Set reminder_24h_sent = true"]
MarkFlag --> End
```

**Diagram sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)

Additional manual trigger:
- The catering route exposes an endpoint to send reminders on demand, which performs similar logic and emails customers as well.

**Section sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

### Scheduled Task Management Framework
Scheduling uses Node.js timers:
- `setInterval` for recurring execution
- `setTimeout` for an initial run shortly after startup to catch any missed windows

```mermaid
flowchart TD
Boot["Server boot"] --> InitRes["Initialize reservation job"]
Boot --> InitCat["Initialize catering job"]
InitRes --> SetRes["setInterval(checkReservations, 5 min)"]
InitRes --> RunResNow["setTimeout(checkReservations, 5s)"]
InitCat --> SetCat["setInterval(checkCateringReminders, 60 min)"]
InitCat --> RunCatNow["setTimeout(checkCateringReminders, 10s)"]
```

**Diagram sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:218-223](file://biryanibox-backend/server.js#L218-L223)
- [server.js:314-319](file://biryanibox-backend/server.js#L314-L319)

Notes:
- No external cron library is used; scheduling is built-in to the server process.
- Jobs are resilient to startup timing via the initial delayed run.

### Error Handling Strategies
- Global HTTP error handler normalizes common errors and returns structured JSON responses.
- Background jobs wrap their logic in try/catch blocks and log errors without crashing the process.
- Notification writes swallow errors to avoid failing the primary operation; they return a count-like object.

```mermaid
flowchart TD
Req["HTTP Request"] --> Handler["Route Handler"]
Handler --> TryCatch{"Try/Catch"}
TryCatch --> |Success| Ok["JSON Response"]
TryCatch --> |Error| EH["Global errorHandler"]
EH --> Resp["Structured Error JSON"]
subgraph "Background Jobs"
JStart["Job Function"] --> JTry{"try/catch"}
JTry --> |OK| Done["Log success / continue"]
JTry --> |Err| JErr["console.error('[JobName] Error')"]
end
subgraph "Notifications"
NCall["notify / notifyMany"] --> NTry{"try/catch"}
NTry --> |OK| NOk["Return {count}"]
NTry --> |Err| NSwallow["console.error('[notify] ...')<br/>return {count: 0}"]
end
```

**Diagram sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [notify.js:34-61](file://biryanibox-backend/utils/notify.js#L34-L61)

**Section sources**
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [notify.js:34-61](file://biryanibox-backend/utils/notify.js#L34-L61)

### Logging Mechanisms
- Console logs are used throughout jobs and email helpers to trace execution and failures.
- Prisma client logs warnings and errors based on environment configuration.

Recommendations:
- Centralize logs with a logger module
- Add structured fields such as job name, event id, timestamp, and outcome
- Route logs to a file or service in production

**Section sources**
- [server.js:101-104](file://biryanibox-backend/server.js#L101-L104)
- [server.js:211-215](file://biryanibox-backend/server.js#L211-L215)
- [server.js:310-311](file://biryanibox-backend/server.js#L310-L311)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Monitoring Approaches
- Health check: the root route returns a simple status payload.
- Operational visibility:
  - Check console logs for job entries and errors
  - Inspect notifications table for created records
  - Verify Resend API key presence and delivery logs in Resend dashboard
- Metrics to track:
  - Number of reservations processed per interval
  - Number of catering reminders sent per hour
  - Email send success/failure rates

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [server.js:218-223](file://biryanibox-backend/server.js#L218-L223)
- [server.js:314-319](file://biryanibox-backend/server.js#L314-L319)

### Notification Service Integration with Resend
- Both routes and background jobs use the Resend SDK to send HTML emails.
- Emails include branded templates and contextual details.
- If the API key is missing, email sending is skipped and a log line is emitted instead of failing the request/job.

```mermaid
sequenceDiagram
participant Job as "Catering Reminder Job"
participant Resend as "Resend API"
participant DB as "Prisma"
Job->>DB : Find eligible catering orders
Job->>Resend : Send emails to managers and chefs
Resend-->>Job : Success/Failure
Job->>DB : Mark reminder_24h_sent = true
```

**Diagram sources**
- [server.js:96-104](file://biryanibox-backend/server.js#L96-L104)
- [server.js:187-203](file://biryanibox-backend/server.js#L187-L203)
- [catering.js:11-17](file://biryanibox-backend/routes/catering.js#L11-L17)

**Section sources**
- [server.js:96-104](file://biryanibox-backend/server.js#L96-L104)
- [server.js:187-203](file://biryanibox-backend/server.js#L187-L203)
- [catering.js:11-17](file://biryanibox-backend/routes/catering.js#L11-L17)

### Adding New Background Jobs
To add a new background job:
- Create a job function that:
  - Queries data via Prisma
  - Performs business logic
  - Writes notifications via `notify` or `notifyMany`
  - Sends emails via Resend when needed
  - Wraps all logic in try/catch and logs errors
- Register the job in the server bootstrap:
  - Call the job function immediately after startup via `setTimeout`
  - Schedule recurring runs via `setInterval`
- Keep intervals reasonable and ensure idempotency with flags (e.g., `table_reserved`, `reminder_24h_sent`)

Guidelines:
- Use explicit field lists when writing to Prisma to avoid unknown argument errors
- Avoid blocking operations; keep jobs short and non-blocking
- Prefer batched writes where possible

**Section sources**
- [server.js:80-87](file://biryanibox-backend/server.js#L80-L87)
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)

### Configuring Schedules
- Adjust intervals by changing the milliseconds passed to `setInterval`.
- Tune the initial startup delay via `setTimeout` to allow database connections to be ready.
- Ensure environment variables are set for Resend (`RESEND_API_KEY`, `RESEND_FROM`).

Best practices:
- Centralize schedule constants
- Log schedule start times and intervals
- Provide a way to restart or stop jobs during development

**Section sources**
- [server.js:218-223](file://biryanibox-backend/server.js#L218-L223)
- [server.js:314-319](file://biryanibox-backend/server.js#L314-L319)

### Debugging Job Execution Issues
Common checks:
- Confirm the server started and printed job initialization logs
- Verify Prisma connection and schema integrity
- Validate environment variables for Resend
- Inspect console logs for job-specific error messages
- Check notifications table for expected rows
- For catering reminders, verify `reminder_24h_sent` flag behavior

Useful endpoints and utilities:
- Root health route for basic uptime check
- Catering reminders endpoint for manual triggering during testing

**Section sources**
- [server.js:77-87](file://biryanibox-backend/server.js#L77-L87)
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [catering.js:309-433](file://biryanibox-backend/routes/catering.js#L309-L433)

## Dependency Analysis
Background jobs depend on:
- Prisma client for data access
- Notification utility for side effects
- Resend SDK for email delivery
- Express server lifecycle for scheduling

```mermaid
graph LR
Server["server.js"] --> Prisma["config/prisma.js"]
Server --> Notify["utils/notify.js"]
Server --> Resend["Resend SDK"]
Server --> ResRoutes["routes/reservations.js"]
Server --> CatRoutes["routes/catering.js"]
ResRoutes --> Notify
CatRoutes --> Notify
ResRoutes --> Resend
CatRoutes --> Resend
```

**Diagram sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)
- [notify.js:1-64](file://biryanibox-backend/utils/notify.js#L1-L64)
- [reservations.js:1-380](file://biryanibox-backend/routes/reservations.js#L1-L380)
- [catering.js:1-435](file://biryanibox-backend/routes/catering.js#L1-L435)

**Section sources**
- [server.js:90-223](file://biryanibox-backend/server.js#L90-L223)
- [server.js:225-319](file://biryanibox-backend/server.js#L225-L319)

## Performance Considerations
- Keep job functions lightweight and bounded by clear filters (date ranges, status flags).
- Use batched writes where possible (e.g., `createMany`).
- Avoid heavy HTML generation in tight loops; prebuild templates when feasible.
- Monitor Prisma query performance and indexes on frequently filtered columns (e.g., `event_date`, `status`, `reminder_24h_sent`, `table_reserved`).
- Consider moving long-running jobs to a dedicated worker process if growth demands it.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- Missing Resend API key:
  - Emails will be skipped; logs indicate the intended recipient and subject.
  - Set `RESEND_API_KEY` and optionally `RESEND_FROM`.
- Duplicate reminders:
  - Ensure `reminder_24h_sent` is updated after sending.
- Reservation alerts not firing:
  - Confirm reservations are marked `confirmed` and `table_reserved` is false.
  - Verify date/time parsing and 30-minute window logic.
- Notifications not appearing:
  - Check notifications table; the utility swallows errors but logs them.
- General errors:
  - Review global error handler output for HTTP requests.
  - Review job-level console errors for background tasks.

**Section sources**
- [server.js:101-104](file://biryanibox-backend/server.js#L101-L104)
- [server.js:213-215](file://biryanibox-backend/server.js#L213-L215)
- [server.js:309-311](file://biryanibox-backend/server.js#L309-L311)
- [notify.js:34-61](file://biryanibox-backend/utils/notify.js#L34-L61)
- [errorHandler.js:1-23](file://biryanibox-backend/middleware/errorHandler.js#L1-L23)

## Conclusion
The background job system leverages simple, reliable Node.js timers to automate reservation alerts and catering reminders. It integrates cleanly with Prisma for data access, a robust notification utility for in-app alerts, and Resend for email delivery. With careful scheduling, idempotent flags, and consistent error handling, the system remains predictable and easy to extend. Follow the guidelines above to add new jobs, configure schedules, and troubleshoot issues effectively.