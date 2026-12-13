# BiryaniBox — Repository Audit Report

**Date:** 2026-12-04
**Branch:** `main` (working tree kept intact; nothing committed or pushed)
**Scope:** `biryanibox-frontend` (Vite + React 18), `biryanibox-backend` (Express 4 + Prisma 6 / PostgreSQL), `AOTMS` (marketing site)
**Method:** static inspection of the files cited below, one production build, live API calls against `localhost:5000`, and browser verification against `localhost:5173`. No issue is reported from guesswork — every finding lists the file and line that proves it. No finding was exploited against a live deployment.

---

## 1. Severity summary

| Severity | Count | IDs |
| --- | --- | --- |
| High | 1 | A-01 |
| Medium | 3 | A-02 … A-04 |
| Low | 6 | A-06, A-07, A-09, A-10, A-12, A-19 |
| Info / feature gaps | 7 | A-13, A-14 … A-18, A-20 |
| Resolved this cycle | 4 | A-05, A-08, A-11, and the QR-token gap inside A-13 |

---

## 2. Findings

### A-01 — High — Customer can set their own discount on `POST /api/orders`

**Files:** `biryanibox-backend/routes/orders.js:542-544`, `orders.js:651-659`; `biryanibox-frontend/src/pages/Cart.jsx:791-792`; `Checkout.jsx:121-122`

`createOrder` reads `coupon_discount` and `gift_card_discount` straight from the request body and only clamps them:

```js
const couponDiscount = isCustomer
  ? +Math.max(0, Math.min(parseFloat(rawCouponDiscount) || 0, subtotal)).toFixed(2)
  : 0;
const giftDiscount = isCustomer
  ? +Math.max(0, Math.min(parseFloat(rawGiftDiscount) || 0, subtotal - couponDiscount)).toFixed(2)
  : 0;
const total = +Math.max(0, subtotal - couponDiscount - giftDiscount + deliveryFee).toFixed(2);
```

Nothing checks that a coupon exists, that it is valid for this customer, or that a gift card with that balance was redeemed. `coupon_code` is accepted but never resolved, and there is no `Coupon` model in `prisma/schema.prisma`. `POST /api/checkout/process` does validate gift cards (`routes/checkout.js:118-121`), but the cart path in `Cart.jsx:806` calls `ordersAPI.create` / `createGuest` directly, so the validation is bypassable.

**Impact:** any self-registered `customer` account can post `coupon_discount: <subtotal>` and pay only the delivery fee. Direct revenue loss.

**Fix:** resolve the coupon and gift card server-side inside `createOrder` (look up the code, verify ownership/expiry/balance, decrement inside the same transaction that inserts the order). Ignore the amount fields from the body and recompute them. If coupons are not modelled yet, reject any non-zero discount with `400`.

---

### A-02 — Medium — No rate limiting or brute-force protection

**Files:** `biryanibox-backend/server.js:12-78` (all routers mounted with no limiter)

No `express-rate-limit` (or equivalent) anywhere in the backend. Affected surfaces: `/api/auth/login`, `/api/auth/verify-otp`, `/api/auth/forgot-password-otp`, and the unauthenticated customer endpoints `/api/orders`, `/api/orders/guest`, `/api/contact`, `/api/feedback`, `/api/reviews`.

**Impact:** 6-digit OTPs are accepted with no attempt budget (`routes/auth.js:273`, `:654`), so they can be brute-forced; guest ordering and contact forms can be spammed.

**Fix:** add a per-IP limiter (e.g. 10 requests / 15 min on auth, 60 / min on guests) and a per-user OTP attempt counter that invalidates the code after 5 failures.

---

### A-03 — Medium — CORS trusts every `*.vercel.app` origin, with credentials enabled

**File:** `biryanibox-backend/server.js:35`

```js
if (/^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(clean)) return callback(null, true);
```

combined with `credentials: true` at line 39. Any Vercel-hosted site can therefore call the API from the browser with credentials.

**Impact:** low exploit value today (auth is a Bearer token stored in `localStorage`, not a cookie), but it widens the trusted boundary for no benefit and will become dangerous the moment cookie auth is introduced.

**Fix:** allow only the explicit production origins plus a `VERCEL_PREVIEW_PATTERN` env var that is unset in production.

---

### A-04 — Medium — OTPs generated with `Math.random()`

**File:** `biryanibox-backend/services/userService.js:64`

```js
otp_code: Math.floor(100000 + Math.random() * 900000).toString(),
```

`Math.random()` is not a CSPRNG and its internal state can be recovered from a few outputs.

**Impact:** predictable password-reset codes when combined with A-02.

**Fix:** `crypto.randomInt(100000, 1000000).toString()`.

---

### A-05 — Medium — Static imports defeat the existing chunk split — **Resolved**

**Files:** `biryanibox-frontend/src/App.jsx`; `vite.config.js:10-42`

`manualChunks` already isolated `vendor-react`, `vendor-ui`, `dashboard`, `home`, `pos` and `auth`, but every page was imported statically in `App.jsx`, so the browser had to download the whole graph — including the staff Dashboard and POS — before the storefront rendered.

**Fix applied:** `Dashboard`, `DeliveryDashboard`, `ProfileHub`, `Games` and `DesignSystem` are now `React.lazy()` imports behind one `<Suspense fallback={<RouteFallback />}>`; the fallback is a spinner panel in `index.css` (`.route-fallback`). Customer entry routes stay static so the first paint is not gated on a second round trip.

**Measured result:** the entry chunk `index` fell from 344.91 kB (81.01 kB gzip) to **230.30 kB (53.77 kB gzip)** — about 27 kB gzip less on every first visit — while `dashboard` (394.91 kB) and `pos` (39.57 kB) are now fetched only when a staff route opens. Verified in the browser: `/games` and `/design-system` render from their own chunks, `/dashboard` still redirects unauthenticated users to `/auth`, and none of those routes logs a console error.

---

### A-06 — Low — No security headers, oversized JSON limit

**File:** `biryanibox-backend/server.js:44`

`helmet` is not installed (zero references). `express.json({ limit: '10mb' })` is far above any legitimate payload — the largest request is a menu image upload, which goes through `multer`, not JSON.

**Fix:** add `helmet()`; drop the JSON limit to `100kb`.

---

### A-07 — Low — `express-validator` is a dependency that is never used

**File:** `biryanibox-backend/package.json:24`; zero imports across `routes/`, `middleware/`, `services/`.

Validation is hand-written per route (e.g. `orders.js:568-574`). The unused package adds install surface and implies a validation layer that does not exist.

**Fix:** remove it, or adopt it consistently.

---

### A-08 — Low — Mongoose-era branches left in the error handler — **Resolved**

**File:** `biryanibox-backend/middleware/errorHandler.js`

`CastError`, error code `11000` and `ValidationError` are Mongoose/`mongodb` error shapes. Prisma throws `PrismaClientKnownRequestError` (`P2002`, `P2025`, …), so none of those branches could fire, and `Object.keys(err.keyValue)` would itself throw on a Mongoose-style duplicate without `keyValue`.

**Fix applied:** the handler now maps Prisma codes and nothing else:

| Prisma code | Status | Message |
| --- | --- | --- |
| `P2002` (unique) | `409` | `<column> already exists` |
| `P2025` (record required) | `404` | Resource not found |
| `P2003` (FK violated) | `400` | A referenced record does not exist |
| anything else | `err.statusCode \|\| 500` | `err.message` |

It also hands the error back to Express when `res.headersSent` is already true. Verified by calling the middleware directly with stub request/response objects: `P2002` → 409 `email already exists`, `P2025` → 404, `P2003` → 400, plain `Error('boom')` → 500.

---

### A-09 — Low — JWT verification duplicated outside the middleware

**Files:** `biryanibox-backend/routes/giftCards.js:163`; `routes/Announcements.js:54`

Both call `jwt.verify(...)` by hand instead of `protect` / `optionalProtect` from `middleware/auth.js`. Both also skip the `prisma.user` lookup that the middleware performs, so a token for a deleted user still passes there.

**Fix:** move these endpoints onto `optionalProtect` and read `req.user`.

---

### A-10 — Low — Stray artifacts tracked in Git

| Path | Note |
| --- | --- |
| `biryanibox-backend/ipconfig` | captured `ipconfig` output, not source |
| `biryanibox-frontend/.env` | contains only `VITE_API_URL` (a public, build-time value — no secret leaked), but `.env` should not be tracked |

**Fix:** `git rm --cached` both; add `.env` (keeping `.env.example`) and `ipconfig` to `.gitignore`.

---

### A-11 — Low — No health endpoint — **Resolved**

**File:** `biryanibox-backend/server.js`

`GET /` returned `{ status: 'ok' }` without touching the database, so a platform health check would report "healthy" while Prisma was disconnected.

**Fix applied:** `GET /api/health` runs `prisma.$queryRaw\`SELECT 1\`` and answers `{ success, status, database, latency_ms, uptime_s }`, or `503 { status: 'degraded', database: 'down' }` when the check throws. Both branches were seen live during a transient Supabase pooler outage: the endpoint returned the 503 while `/api/menu` returned 500, then `200 { database: 'up', latency_ms: 622 }` once the pooler recovered.

---

### A-12 — Low — Two marketing frontends in one repository

**Paths:** `AOTMS/` (own `package.json`, `src/`, frame pipeline) and `biryanibox-frontend/src/components/landing/*` (used by `pages/Home.jsx`).

Two independent implementations of the same brand surface will drift. This is flagged for a decision, not as a bug: confirm which one is canonical, then either retire the other or document the split (campaign site vs. app landing).

---

### A-13 — Info — Missing backend domains required by MasterPrompt

Verified absent from `prisma/schema.prisma` and `routes/`: `Refund`, `Supplier`, `AuditLog`, and any Socket.IO gateway. `Payment` and `Order.payment_status` were added in Phase 12 — see A-15.

**Updated 2026-12-04:** the QR-token gap is closed. `restaurant_tables.qr_token` (unique, `VarChar(64)`) and `qr_token_expires_at` were added by migration `20261204121500_table_qr_tokens`, and `routes/tables.js` now mints, rotates and revokes tokens (owner/manager) while `POST /api/orders/guest` refuses a stale or unknown card with `TABLE_TOKEN_INVALID` / `TABLE_TOKEN_EXPIRED` / `TABLE_TOKEN_MISMATCH`. Every table response strips the token before it leaves the staff-only routes, so `GET /api/tables` and the public validator never leak another table's code.

### A-14 — Info — No automated test suite

Zero `*.spec.*`, `*.test.*` and zero `playwright.config.*` outside `node_modules`; neither `playwright` nor `vitest`/`jest` is installed. All QA to date is manual and browser-driven (see `QA_REPORT.md`).

### A-15 — Info — Payment integrated in Phase 12; residual gaps

`services/razorpayService.js`, `routes/payments.js` and a `Payment` model (migration `20261204075842_razorpay_payments`) now cover provider order creation, signature verification and webhooks. `Order.payment_status` (`unpaid` / `paid` / `cod` / `failed` / `refunded`) records the money state separately from the chosen method, so a card order is no longer assumed paid just because it is not cash.

**Updated 2026-12-05:** test → live is now a configuration change rather than a code change. `razorpayService.mode()` reads the environment from the key prefix (`rzp_test_` / `rzp_live_`), `GET /api/payments/config` reports `{configured, webhook_configured, mode, currency, min_amount_paise}` without exposing a secret, `POST /api/payments/create` returns that `mode` alongside `key_id`, and `server.js` warns at boot when the webhook secret is missing or when `NODE_ENV=production` still holds a test key. Orders below Razorpay's ₹1.00 floor are rejected with a named `400 AMOUNT_TOO_SMALL` instead of the provider's opaque error. The dead `VITE_RAZORPAY_KEY_ID` was removed from the frontend env — the browser only ever receives the key the server used.

Still open:

- `RAZORPAY_WEBHOOK_SECRET` is not in the default env file, so `POST /api/payments/webhook` answers `503` until it is set. Card payments still settle through `POST /api/payments/verify` from the browser, so no money is missed — but a charge captured after the browser dies would not be reconciled until the secret exists.
- Refunds are only *recorded* when Razorpay posts a `refund.*` webhook. Nothing initiates one (A-20).
- `POST /api/payments/create` is write-capable and unauthenticated-allowed (guest orders), with no limiter — it inherits A-02.

### A-16 — Info — Real-time absent

Notifications are persisted rows (`utils/notify.js`) polled by the UI; there is no push channel.

### A-17 — Info — Guest tracker exposes the delivery amount

`GET /api/orders/track/:id` (`routes/orders.js:456-490`) returns `total` and item `unit_price` to anyone holding the (random, unguessable) order id. Acceptable for the table-QR use case, but worth a product decision if order links are ever shared.

### A-18 — Info — Two independent order pollers run on every route

**Files:** `biryanibox-frontend/src/context/OrderContext.jsx:91-96` (10 s, all routes, every signed-in role) and `src/pages/Games.jsx:55-78` (12 s, only when an active order exists). Neither pauses on `document.hidden`.

**Impact:** a background tab keeps hitting the API; on `/games` the two pollers can fire within 2 s of each other for the same order.

**Fix:** skip the tick when `document.hidden`, and have the Games strip reuse the context value instead of re-fetching.

---

### A-19 — Low — `eslint.config.js` cannot run

**Files:** `biryanibox-frontend/eslint.config.js:1-5`; `biryanibox-frontend/package.json:6-25`

The flat config imports `@eslint/js`, `globals`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` and `eslint/config`, but none of those packages are in `devDependencies`, `eslint` itself is not installed, and there is no `lint` script. `npx eslint .` fails with `ERR_MODULE_NOT_FOUND` before it lints a single file, so the config advertises a lint gate that does not exist.

**Fix:** add `eslint`, `@eslint/js`, `globals`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh` to `devDependencies` plus a `"lint": "eslint ."` script — or delete the file if linting is not intended.

### A-20 — Info — No refund or payment-correction surface

**Files:** `biryanibox-backend/routes/payments.js`; `biryanibox-frontend/src/pages/Dashboard.jsx`

A `Payment` row becomes `refunded` only when Razorpay posts a `refund.*` webhook. There is no route that calls `POST /v1/payments/:id/refund`, and no staff control to refund, retry or manually mark an order paid — the dashboard can only display the badge. A disputed or double-charged order therefore needs a manual database edit.

---

## 3. Verified good practice (checked, not assumed)

- **JWT:** signed with `process.env.JWT_SECRET` and `expiresIn: process.env.JWT_EXPIRE`; both variables are present in the backend env file. No fallback secret (`services/userService.js:70-76`).
- **Passwords:** bcrypt, 10 salt rounds, compare failures mapped to "wrong password" rather than 500 (`userService.js:10-30`).
- **OTP:** timing-safe comparison via `safeEqual`, expiry enforced before acceptance (`routes/auth.js:273-278`).
- **Password reset:** tokens stored SHA-256-hashed with a 10-minute expiry (`auth.js:541-542`, `:588-592`).
- **SQL:** every `prisma.$queryRaw` in `services/reports/dashboardReports.js` is a tagged template (bound parameters). The single `$executeRawUnsafe` is in `scripts/archive/migrate-mongo.js`, which is not mounted.
- **Order pricing:** menu items are re-read from the database and prices recomputed server-side; unavailable/stale items are rejected with specific codes (`orders.js:592-630`). Item prices cannot be tampered with — only the discount fields can (A-01).
- **Guest ordering:** restricted to dine-in, and the table must exist in `restaurant_tables`. A scanned card that carries a token is authoritative — the token decides the table number, must be unexpired, and a URL claiming another table is refused with `TABLE_TOKEN_MISMATCH` (`orders.js`, guest branch). Cards printed before tokens existed still work through `?table=N`.
- **Table QR tokens:** 18 random bytes (`base64url`) per code, 12 h default TTL, mint/rotate/revoke limited to owner and manager, and the token never appears in a response that a customer can reach (`withoutQrToken` on every table payload).
- **Cancel window:** `POST /api/orders/:id/cancel` is bounded on the server — `created_at + 120 s`, cancellable statuses only, unpaid only, and the write is guarded with `updateMany` on the status that was just read so two taps cannot both win. A guest may cancel only by holding the order id, which is the same 24-hex secret `GET /track/:id` already relies on; staff may cancel any order; a paid order returns `409 CANCEL_PAID_ORDER` rather than refunding silently. Ingredient stock is restored, the table is released only when no other order is open on it, and a repeat cancel is idempotent.
- **Role gates:** `/dashboard` and `/rider` are wrapped in `ProtectedRoute` with explicit allow-lists; the backend applies `protect` + `authorize` per route.
- **Error handler:** no stack traces returned to clients.
- **Secrets:** no API keys, passwords or tokens are tracked in Git.
- **Form labels:** every input/select/textarea on the customer routes carries an `id` + `name` (auth, inquiry form, menu search), and the two identity fields declare `autoComplete`. Chrome DevTools' "form field should have an id or name" and "element doesn't have an autocomplete attribute" issues no longer fire on `/auth` or `/`.
- **Error translation:** the central handler maps Prisma `P2002` → 409, `P2025` → 404 and `P2003` → 400, and refuses to write a second response once headers are sent (A-08).
- **Health check:** `GET /api/health` runs `SELECT 1` and reports latency and uptime, returning 503 with `database: 'down'` instead of a false "ok" (A-11).

Payment-specific (added in Phase 12):

- **Charge amount:** `POST /api/payments/create` ignores any client-supplied amount and sends `toPaise(order.total)` from the database row; an order outside the caller's ownership is rejected by `authorizeOrder`. The amount is also floored at Razorpay's ₹1.00 minimum (`MIN_AMOUNT_PAISE = 100`), verified live at exactly 100 paise for a ₹1 order.
- **Signatures:** checkout replies are verified with HMAC-SHA256 over `${razorpay_order_id}|${razorpay_payment_id}` and `crypto.timingSafeEqual`; webhooks use a separate secret over the raw body, mounted with `express.raw` **before** `express.json()` so the bytes are unmodified.
- **Idempotency:** an existing `created` payment is reused instead of opening a second provider order; a duplicate `payment.captured` and a late `payment.failed` after `paid` are both no-ops; `create` on a paid order returns `409 ALREADY_PAID`. Every state change runs inside `prisma.$transaction`.
- **Key exposure:** only `RAZORPAY_KEY_ID` (public by design) reaches the browser. `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET` stay server-side and are never returned by any route.
- **Mode visibility:** the payment mode is derived from the key prefix, not a second setting, so it cannot drift; the cart badges a session as `Test mode` and the boot log names the mode, which makes “a live deploy still holding a test key” a visible condition rather than a silent one.
- **Item prices (data, not code):** all 59 menu items were switched to ₹1.00 for a live-mode smoke test. `scripts/menu-prices.js restore` puts the pre-change snapshot (`.price-backup.json`, gitignored) back item by item; `test` refuses to re-snapshot so the original prices cannot be lost. The seeded numbers were USD-scale (₹1.50–₹20.60), so they need real INR pricing before the restaurant goes public regardless of this switch.

Two live defects were found and fixed while integrating payments:

- **Phantom service fee:** `Cart.jsx` added a client-only ₹2 `SERVICE_FEE`, so the cart displayed ₹17.60 while the order was stored and charged at ₹15.60. The fee and its summary row were removed; both cart and checkout now display only the amount the server returns.
- **"Prepaid" label on unpaid card orders:** the dispatch board derived prepaid from `payment_method !== 'cash'`. It now reads `payment_status` (added to the select in `routes/deliveries.js`) and shows `⚠ Payment not completed` when a card order was never confirmed.

---

## 4. Recommended fix order

1. **A-01** — server-side discount validation (revenue risk, small change).
2. **A-02 / A-04** — rate limiting + CSPRNG OTP (one dependency, two lines).
3. **A-03 / A-06** — CORS preview pattern, helmet, JSON limit.
4. **A-07, A-09, A-10, A-12, A-19** — hygiene, in one small cleanup commit.
5. **`RAZORPAY_WEBHOOK_SECRET`** — set it in the backend env so `/api/payments/webhook` stops returning `503` (A-15); it is the only thing between a browser crash and an unreconciled live charge. Paste the `rzp_live_…` key pair at the same time, restart, and confirm the boot log says `mode: live`.
6. **QR tokens for production** — the columns and endpoints shipped, but every token is minted from the dashboard; decide the rotation cadence (the modal offers "New code" and the old print dies at expiry) and whether staff should be able to pin a longer TTL than 12 h.

## 5. Limits of this audit

Not exercised at runtime: Socket.IO (not integrated), database migration integrity on a fresh clone, and load behaviour above ~10 concurrent users. A-01 was confirmed by inspection of the request path, not by placing a discounted order.

Razorpay **was** exercised live against the test API during Phase 12: order creation and reuse, a forged signature, an unsigned webhook (`503`) and a signed `payment.captured` webhook were all run against `localhost:5000`, and the browser opened the real test-mode modal. Not exercised: an actual successful test-mode charge from the browser (the gateway's iframes cannot be driven by the automation harness), the refund path, and a deployment where `RAZORPAY_WEBHOOK_SECRET` is configured.

The table-QR token and cancel-window work **was** exercised live: a migration deployed through `prisma migrate deploy`, 18 API assertions across token mint/validate/rotate and cancel/restock/idempotency, and the customer countdown in the browser at 1440, 1024 and 390 (see `QA_REPORT.md` TC-17 … TC-22). The migration was applied to the existing Supabase database, not to a fresh clone.
