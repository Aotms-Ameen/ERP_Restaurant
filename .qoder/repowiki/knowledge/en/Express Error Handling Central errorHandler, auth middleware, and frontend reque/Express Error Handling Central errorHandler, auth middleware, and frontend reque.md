---
kind: error_handling
name: 'Express Error Handling: Central errorHandler, auth middleware, and frontend request wrapper'
category: error_handling
scope:
    - '**'
source_files:
    - biryanibox-backend/middleware/errorHandler.js
    - biryanibox-backend/middleware/auth.js
    - biryanibox-backend/server.js
    - biryanibox-frontend/src/services/api.js
    - biryanibox-backend/routes/Budget.js
    - biryanibox-backend/routes/Feedback.js
    - biryanibox-backend/routes/Waste.js
    - biryanibox-backend/routes/Announcements.js
---

## System / Approach

The backend is an Express application that uses a single global error-handling middleware plus per-route `try/catch` blocks. There is no dedicated error-class library — errors are represented by plain JavaScript `Error` objects with string messages, and the response shape is `{ success: boolean, message?: string, code?: string, data? }`. The frontend has a small `request()` wrapper in `biryanibox-frontend/src/services/api.js` that normalizes HTTP responses into either a successful payload or a thrown `Error` carrying `code` and `data` from the server.

## Key files

- `biryanibox-backend/middleware/errorHandler.js` — the single global Express error handler registered last in `server.js` (`app.use(errorHandler)`).
- `biryanibox-backend/middleware/auth.js` — `protect`, `optionalProtect`, `authorize`, `requireCheckIn` middleware returning typed 401/403 JSON responses.
- `biryanibox-backend/server.js` — wires all `/api/*` routes and mounts `errorHandler` after them; also hosts two background jobs (`startCateringReminderJob`, `startReservationJob`) that swallow their own errors via `try/catch` + `console.error`.
- `biryanibox-frontend/src/services/api.js` — `request()` helper that wraps `fetch`, handles 401 (clears token, dispatches `bb:unauthorized`), special-cases 404 on cart endpoints, and throws `Error` with `err.code = data.code` for non-ok responses.

## Architecture and conventions

### Backend error flow

1. Route handlers use local `try/catch` blocks around Prisma calls. When a Prisma operation fails, they inspect `err.code` to map it to a user-facing status:
   - `P2025` → 404 "not found" (a local `isNotFound(err) => err && err.code === 'P2025'` helper is defined in each route module that needs it, e.g. `Announcements.js`, `Budget.js`, `chefs.js`, `contact.js`).
   - Duplicate-key conflicts are caught as `code === 11000` in `errorHandler.js` and mapped to 400 with a field-specific message.
2. Validation errors from Mongoose-style schemas surface as `ValidationError` and are collapsed into a comma-joined list of field messages (400).
3. Any uncaught exception bubbles to the global `errorHandler`, which returns `{ success: false, message }` with `statusCode || 500`.
4. Auth failures return explicit codes: `401 { success:false, message:'Not authorized' | 'User not found' | 'Token invalid' }` and `403 { success:false, message:'Role ... is not authorized' }`. The `requireCheckIn` middleware additionally attaches `code: 'CHECK_IN_REQUIRED'` so callers can distinguish this case.
5. Business-level validation inside routes returns `400 { success:false, message:'...' }` directly (e.g. `Feedback.js` requires rating/email, `Waste.js` requires `item_name`+`quantity_wasted`, `Budget.js` rejects empty rows).
6. Background jobs (`startCateringReminderJob`, `startReservationJob`) do NOT throw to Express — they wrap their entire loop in `try/catch` and log via `console.error('[CateringReminderJob] Error:', err.message)` / `'[ReservationJob] Error:'`, because there is no Express context.

### Frontend error flow

- `request()` catches network failures and throws `new Error('Network error — is the server running?')`.
- On `res.status === 401`, login routes rethrow the server's `message`; other routes clear `bb_token`/`bb_user` from localStorage, dispatch a `bb:unauthorized` event, and throw `new Error('401')`.
- Cart 404 is silently converted to `{ success:false, data:[], message:'Not found' }` rather than throwing.
- For any non-ok response, the wrapper throws `new Error(data.message || 'Request failed')` and copies `data.code` and `data` onto the error object, so callers can branch on `err.code` (e.g. `CHECK_IN_REQUIRED`) without string-matching messages.

### Conventions observed

- Every API response envelope starts with `success: true/false` and a human-readable `message`.
- Machine-readable failure classification is carried via an optional `code` field (e.g. `CHECK_IN_REQUIRED`, Prisma `P2025`, duplicate key `11000`); consumers should prefer `code` over `message` text.
- Not-found semantics are expressed both as HTTP 404 and as `success: false`; callers must check both.
- No custom error class hierarchy exists — errors are plain `Error` instances with augmented properties.
- No `panic`/`recover` equivalent is used; instead, long-running tasks self-isolate errors with `try/catch` + logging.

### Rules enforced by the code

- The global `errorHandler` is mounted after all routes in `server.js`, so every unhandled route error produces `{ success:false, message }` with at least status 500.
- `auth.protect` always responds with a JSON body (never calls `next()` on failure), guaranteeing no route handler runs without a validated `req.user`.
- `auth.optionalProtect` never rejects — missing/invalid tokens degrade to guest access, which is the documented intent for public table-QR flows.
- `requireCheckIn` enforces a `CHECK_IN_REQUIRED` code for staff roles that have not checked in, while exempting `owner` and `customer` roles.
- Frontend `request()` guarantees that any non-ok HTTP response becomes a thrown `Error` carrying `code` and `data`, so callers cannot accidentally treat a failed response as success.