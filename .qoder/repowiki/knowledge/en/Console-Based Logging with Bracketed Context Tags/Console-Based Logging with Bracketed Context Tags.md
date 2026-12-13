---
kind: logging_system
name: Console-Based Logging with Bracketed Context Tags
category: logging_system
scope:
    - '**'
source_files:
    - biryanibox-backend/server.js
    - biryanibox-backend/middleware/errorHandler.js
    - biryanibox-backend/routes/auth.js
    - biryanibox-backend/routes/catering.js
    - biryanibox-backend/routes/reservations.js
    - biryanibox-backend/routes/giftCards.js
    - biryanibox-backend/routes/orders.js
    - biryanibox-backend/routes/Announcements.js
    - biryanibox-backend/routes/Feedback.js
    - biryanibox-backend/routes/tables.js
    - biryanibox-backend/routes/checkout.js
    - biryanibox-frontend/src/context/CartContext.jsx
    - biryanibox-frontend/src/context/OrderContext.jsx
    - biryanibox-frontend/src/pages/Dashboard.jsx
    - biryanibox-frontend/src/pages/Cart.jsx
---

## What system/approach is used

The BiryaniBox monorepo has **no dedicated logging framework**. There are no `winston`, `pino`, `bunyan`, `log4js`, `morgan`, or similar packages declared in any `package.json` (backend, frontend, or AOTMS). All output goes through the built-in Node.js `console` API (`console.log`, `console.error`, `console.warn`) and, on the client side, the browser `console` API.

There is also no centralized logger module — each route, service, and context file calls `console.*` directly at the call site.

## Key files and packages

- `biryanibox-backend/server.js` — bootstraps Express; logs server start, CORS block warnings, and background job lifecycle via `console.log`/`console.warn`/`console.error`.
- `biryanibox-backend/middleware/errorHandler.js` — the single error-handling middleware; it **does not log** to console/stdout. It only transforms errors into JSON responses.
- `biryanibox-backend/routes/auth.js`, `routes/catering.js`, `routes/reservations.js`, `routes/giftCards.js`, `routes/orders.js`, `routes/Announcements.js`, `routes/Feedback.js`, `routes/tables.js`, `routes/checkout.js` — all emit `console.*` calls for email delivery, pricing engine failures, seeding, and OTP/token flows.
- `biryanibox-frontend/src/context/CartContext.jsx`, `OrderContext.jsx`, `src/pages/Dashboard.jsx`, `src/pages/Cart.jsx` — emit `console.warn`/`console.error` for DB load failures, order mutations, and riders-hub errors.
- No `logger.js`, `logging/`, or `log/` directory exists anywhere in the repo.

## Architecture and conventions

### Bracketed context tags
Every log line begins with a `[Component]`-style tag that identifies the subsystem: `[Email]`, `[CateringReminder]`, `[CateringReminderJob]`, `[ReservationJob]`, `[Checkout]`, `[GiftCard]`, `[Tables]`, `[Orders]`, `[RidersHub]`, `[CartContext]`, `[confirmOrder]`. This is the de-facto correlation mechanism — there is no request ID, trace ID, or structured metadata object attached to logs.

### Level usage pattern
- `console.log` — informational / dry-run messages (e.g., "Server running on port …", "Sent to …", "Would send to … when Resend not configured", seed data notes).
- `console.warn` — non-fatal conditions such as missing provider config, skipped OTPs/tokens, local fallbacks, and failed DB loads in the frontend.
- `console.error` — actual failures: email delivery exceptions, pricing engine errors, reservation/job errors, and frontend mutation errors.

### Error handling vs. logging
Errors thrown inside route handlers are caught locally and logged via `console.error`; they are **not** propagated to `errorHandler.js`, which only formats the response body. Background jobs (`startReservationJob`, `startCateringReminderJob`) wrap their loops in try/catch and log the caught error message before continuing.

### Structured fields
No structured log objects are emitted. Log lines are plain template strings. The closest thing to structure is the bracketed prefix plus key/value fragments embedded in the string (e.g., `[Email] "${subject}" sent to ${to} via resend (${data?.id || 'no id'})`).

### Sinks
All sinks are the process stdout/stderr of the running Node process. There is no file rotation, no remote sink, no log aggregation agent, and no environment-based level switching.

## Conventions and constraints

- **Observed convention**: every log line starts with a `[Subsystem]` tag so that grepping by tag isolates a domain (email, catering reminder, reservation job, checkout, gift card, tables, orders, riders hub, cart context).
- **Observed convention**: `console.warn` is used for degraded/fallback paths (missing `RESEND_API_KEY`, skipping OTP/token delivery, falling back to local data), while `console.error` is reserved for genuine exceptions.
- **Observed convention**: sensitive values (OTP codes, reset tokens) are printed verbatim in `console.warn`/`console.log` lines under the `[Email]` tag — this is an observed behavior, not a documented rule.
- **Constraint**: because there is no logger abstraction, adding a new sink (file, remote collector, structured format) requires touching every `console.*` call site across ~15 route files and several frontend contexts; there is no central place to reconfigure output.
- **Constraint**: `middleware/errorHandler.js` does not emit any log output, so unhandled exceptions that bypass per-route try/catch blocks produce no server-side log entry — only the default Express stack trace.
- **Constraint**: log levels are not configurable; `console.log`/`warn`/`error` are always emitted regardless of environment.