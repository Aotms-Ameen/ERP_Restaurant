# Priority 1 Production Readiness QA Report — Biryani Box ERP

**Date:** 2026-12-23
**Scope:** `biryanibox-frontend` (React + Vite), `biryanibox-backend` (Node.js + Express + Prisma), Supabase Postgres, Razorpay, WhatsApp Cloud API, email.
**Test environment note:** no local/staging database was available. The backend `.env` points to the shared production Supabase database and contains live Razorpay keys, so **no queries, payments, messages, emails, or migrations were executed against live systems**. All automated tests added in this task are pure unit tests or HTTP tests with a stubbed Prisma client (no network, no database). Live/external flows are marked `BLOCKED` with manual steps in section 10.

**Classification legend**

- `DONE` — implemented and verified by an executed test or build.
- `PARTIAL` — implemented/reviewed but not fully verified end-to-end.
- `PENDING` — identified, not fixed.
- `BLOCKED` — requires credentials, external configuration, or real devices.

---

## 1. Features Inspected

| Area | What was inspected | Status |
|---|---|---|
| Authentication & session | `routes/auth.js` (register, OTP signup, register-request approval flow, login, lockout, MFA gate, Google sign-in, refresh, logout, forgot/reset password, OTP reset), `middleware/auth.js` (`protect`, `optionalProtect`, `authorize`, `requireCheckIn`), `services/userService.js` JWT claims (`purpose`, `tv`), `utils/otpAttempts.js`, `utils/loginAttempts.js` | `DONE` (code review) / `PARTIAL` (runtime) |
| Roles & access control | Role model (`owner`, `manager`, `waiter`, `chef`, `delivery`, `customer`), `is_approved` flow, route-level `authorize(...)` usage on orders, payments, gift cards, loyalty, feedback, announcements, reservations | `DONE` |
| Orders | `routes/orders.js` (`POST /`, `POST /guest`, add-on merge `mergeItemsIntoOrder`, status `PATCH /:id`, item removal, waiter/chef views, rating, delete), `services/orderDiscounts.js`, `services/orderPlacement.js`, `services/orderBooking.js`, table/QR validation | `DONE` (pricing unit-tested) / `PARTIAL` (DB flow) |
| Payments | `routes/payments.js` (`/create`, `/verify`, webhook handler), `services/razorpayService.js`, raw-body webhook mount in `server.js`, `promotePaidDeliveryOrder` | `DONE` (signature unit-tested) / `BLOCKED` (live checkout/webhook) |
| Gift cards & loyalty | `routes/giftCards.js` (issuance, validate, redeem, transactions), `routes/loyalty.js` (earn, redeem, referral, history), schema constraints | `DONE` (code review) / `BLOCKED` (live DB flow) |
| WhatsApp automation | `routes/whatsappAutomation.js` (GET verify, POST webhook with per-account encrypted app secret, HMAC `X-Hub-Signature-256`, `meta_id` dedup, receipt/template status events), `services/whatsapp*.js`, `utils/secretBox.js` | `DONE` (code review) / `BLOCKED` (live Meta calls) |
| Email | `routes/reservations.js`, `routes/Feedback.js`, `routes/Announcements.js`, `routes/auth.js` (OTP/reset/owner notifications), `services/supabaseOtp.js`, Resend/Brevo/SMTP fallbacks | `DONE` (escaping fixed) / `BLOCKED` (delivery) |
| Frontend API & build | `biryanibox-frontend/src/services/api.js` (base URL, 401 handling, token persistence, timeout, error codes), routing/context structure, production build | `PARTIAL` (build `DONE`, browser E2E `BLOCKED`) |
| Database schema | `prisma/schema.prisma` relevant models (User, Order, OrderItem, Payment, GiftCard, Coupon, LoyaltyTransaction, Reservation, Feedback, Announcement, WhatsAppAccount/Message), existing migrations count only | `PARTIAL` (no migration run, per instruction) |

---

## 2. Bugs Identified

### Critical (security / money)

1. **Approval gate bypass via existing token** — `middleware/auth.js` checked `is_active` but not `is_approved === false`. A pending account holding a valid token could call protected APIs.
2. **Self-service staff role signup** — legacy `/api/auth/register` and `/api/auth/send-otp` allowed anyone to request roles `waiter`, `chef`, `delivery` (mapped from `staff`, `captain`, `rider`), granting ERP module access without owner involvement.
3. **Account enumeration** — `/api/auth/forgot-password` (404 "No user with that email"), `/api/auth/forgot-password-otp` (404 "No account found with that email") and `/api/auth/reset-password-otp` (404 for unknown user) revealed whether an email is registered.
4. **Password reset token logged in production** — when the email provider was skipped, `console.warn` printed the raw reset token regardless of `NODE_ENV`.
5. **Order quantity not validated** — the subtotal loop did not reject `0`, negative, fractional, `NaN`, or oversized quantities, allowing corrupt totals / ₹0 "paid" orders.
6. **Customer order IDOR** — `GET /api/orders/:id` had no ownership check for `customer` role; `GET /api/orders/my-waiter-orders/:waiterId` and `my-chef-orders/:chefId` were readable by any authenticated user.
7. **Order status race + loyalty double-award** — `PATCH /api/orders/:id` read the order, then updated it in a separate statement and awarded loyalty points in a separate block; two concurrent `paid` transitions could both succeed and both award points.
8. **Staff "mark paid" didn't synchronize `payment_status`** — an order moved to `status: paid` kept its old `payment_status`, so payment-state checks elsewhere could misread it as unpaid.
9. **Rating endpoint loyalty abuse / IDOR** — `PATCH /api/orders/:id/rating` allowed any authenticated user to rate any order and awarded 5 loyalty points on every call; rating/feedback were unbounded.
10. **Payment `/verify` and webhook gaps** — refunded/cancelled orders were still accepted by `/create` or `/verify`; provider lookup failure was not fail-closed; webhook `payment.captured`/`order.paid` did not validate amount/order status and did not stamp `order.paid_at`; partial refunds (`refund.processed` with amount < payment amount) were treated as full refunds.
11. **Order number collision risk** — `BOX-${Date.now()}` could collide for two orders created in the same millisecond.
12. **Reservation privacy leak** — `GET /api/reservations/public/search` returned full rows (email, phone, notes) using substring matching on name/phone/email for any caller.
13. **Reservation IDOR** — `GET /api/reservations/:id` had no customer ownership check; `PUT`/`PATCH /api/reservations/:id` were only `protect`-guarded, so any customer could edit/confirm/cancel any reservation.
14. **Anonymous feedback account linking** — unauthenticated `POST /api/feedback` accepted `customer_id` from the body and linked the row to an arbitrary user.
15. **HTML injection in transactional emails** — reservation templates (name, time, guests, table, cancellation reason, quotation message), feedback reply template (customer name, reply, original message), and announcement bulk email (title, message, festival name, offer discount, customer name) interpolated user data without escaping.

### Medium / lower

16. `serializeCoupon` / rating stars: `'★'.repeat(feedback.rating)` could be abused if a malformed rating value existed in the DB.
17. Bulk announcement subject line accepted raw CR/LF from `title`.
18. Existing login/OTP attempt lockouts are stored in process memory (reset on restart, not shared across instances).

---

## 3. Bugs Fixed

All fixes below are **actual code changes** in the existing architecture; no new dependencies, no schema migrations, no data deleted.

| # | Fix | Files |
|---|---|---|
| 1 | Reject `is_approved === false` in `resolveUser` (legacy `undefined` still treated as approved) | `biryanibox-backend/middleware/auth.js` |
| 2 | Self-signup is now customer-only. `/register` and `/send-otp` return `403` for staff roles unless `ALLOW_PRIVILEGED_SIGNUP=true`; `/verify-otp` clamps a pending staff role to `customer` when the flag is off. Owner/manager behavior unchanged. | `routes/auth.js` |
| 3 | Generic `200` responses for unknown emails in `/forgot-password` and `/forgot-password-otp`; `/reset-password-otp` returns the same OTP-denied response as a wrong OTP (and counts the failure) | `routes/auth.js` |
| 4 | Reset-token console log only when `NODE_ENV !== 'production'` | `routes/auth.js` |
| 5 | New `utils/orderLines.js` (`normalizeOrderItems`): validates non-empty array, ≤100 lines, menu item exists, integer quantity 1–99, finite non-negative DB price; computes subtotal server-side from DB price and returns normalized `orderItems`. Wired into `createOrder` for both `POST /` and `POST /guest` (add-on merge receives the same normalized lines). | `utils/orderLines.js`, `routes/orders.js` |
| 6 | Ownership/role checks: `GET /orders/:id` customer must own the order; `my-waiter-orders/:waiterId` only self or owner/manager; `my-chef-orders/:chefId` only self or owner/manager | `routes/orders.js` |
| 7 | Status update, item removals, and loyalty award now run in one interactive `prisma.$transaction`; the order write uses `updateMany({ where: { id, status: order.status } })` and returns `409 ORDER_STATUS_CONFLICT` if another request changed the status first; loyalty points are created only inside the winning transaction | `routes/orders.js` |
| 8 | When staff sets `status: 'paid'`, `payment_status` is set to `'paid'` unless already `paid`/`refunded` | `routes/orders.js` |
| 9 | Rating endpoint: only order owner or owner/manager; cancelled order blocked; rating clamped to integer 1–5; feedback trimmed and capped at 1000 chars; awards 5 points only on the first rating, guarded by `updateMany({ where: { id, rating: null } })` and a `firstRatingClaimed` flag | `routes/orders.js` |
| 10 | Order number now appends `crypto.randomInt(0, 100)` two-digit suffix | `routes/orders.js` |
| 11 | Payments `/create`: rejects refunded orders (`409 ALREADY_REFUNDED`). `/verify`: rejects cancelled (`409 ORDER_CANCELLED`) and refunded orders; if Razorpay cannot be reached the request fails closed (`502 PROVIDER_UNAVAILABLE`); provider payment amount/order/status checks always run; uses provider `method`; already-paid branch retries `promotePaidDeliveryOrder` and returns `method`/`paid_at` | `routes/payments.js` |
| 12 | Webhook `payment.captured` / `order.paid`: verifies `entity.amount === payment.amount`, skips cancelled orders, sets `payment_status: 'paid'` and `paid_at`, and promotes delivery order only when the event is valid; duplicate events remain idempotent. Webhook `refund.processed`: partial refund logs and leaves order paid; full refund marks payment + order refunded only if not already refunded | `routes/payments.js` |
| 13 | Reservation public search: requires non-empty `phone` or `email`, exact case-insensitive match, and returns only `{ _id, customer_name, date, time, guests, status, table_assigned }` | `routes/reservations.js` |
| 14 | Reservation `GET /:id` customer ownership check by email; `PUT`/`PATCH /:id` restricted to `owner`/`manager`/`waiter`; all email template fields escaped with `escapeHtml`, newlines converted to `<br/>`, cancel reason capped at 500 chars | `routes/reservations.js` |
| 15 | Feedback: anonymous submissions no longer link `customer_id`; reply trimmed/capped at 2000 chars, template fields escaped, star repeat clamped 1–5 | `routes/Feedback.js` |
| 16 | Announcements bulk email: escaped title/message/badge/offer discount/festival/customer name, subject stripped of CR/LF, message newlines rendered as `<br/>` | `routes/Announcements.js` |
| 17 | Added backend test script and five test files (see section 5) | `package.json`, `tests/*` |

### Already robust (reviewed, unchanged)

- **Gift cards** (`routes/giftCards.js`): issuance restricted to owner/manager with amount cap; redemption uses atomic guarded `updateMany`; public validate returns only code/balance/denomination/status.
- **Loyalty** (`routes/loyalty.js`): earn/redeem/referral restricted to owner/manager; atomic balance guard on redeem; duplicate referral guard; reads limited to self or staff.
- **Order discounts** (`services/orderDiscounts.js`): coupon/gift-card values computed from DB, never client amounts; consumption guarded inside order transaction; release on cancel.
- **WhatsApp webhook** (`routes/whatsappAutomation.js`): per-account encrypted app secret, HMAC validation on raw body via constant-time comparison, `meta_id` dedup, returns 200 on storage failure to prevent webhook replay storms, no token logging found.
- **Payments service** (`services/razorpayService.js`): HMAC checkout signature + separate webhook secret, constant-time compare, test/live mode derived from key prefix, unconfigured keys fail closed.

---

## 4. Files Changed

**Modified**

- `biryanibox-backend/middleware/auth.js`
- `biryanibox-backend/routes/auth.js`
- `biryanibox-backend/routes/orders.js`
- `biryanibox-backend/routes/payments.js`
- `biryanibox-backend/routes/reservations.js`
- `biryanibox-backend/routes/Feedback.js`
- `biryanibox-backend/routes/Announcements.js`
- `biryanibox-backend/package.json` (added `"test"` script only)

**Added**

- `biryanibox-backend/utils/orderLines.js`
- `biryanibox-backend/tests/orderLines.test.js`
- `biryanibox-backend/tests/orderDiscounts.test.js`
- `biryanibox-backend/tests/razorpayService.test.js`
- `biryanibox-backend/tests/authMiddleware.test.js`
- `biryanibox-backend/tests/routesSecurity.test.js`
- `docs/PRIORITY_1_QA_REPORT.md` (this report)

**Not changed:** frontend source, Prisma schema/migrations, database rows, dependencies, `.env` files.

---

## 5. Tests Executed

All commands were executed from the repository on 2026-12-23.

| Command | Result |
|---|---|
| `node --check` on `middleware/auth.js`, `utils/orderLines.js`, `routes/orders.js`, `routes/payments.js`, `routes/auth.js`, `routes/reservations.js`, `routes/Feedback.js`, `routes/Announcements.js` and all 5 test files | Passed (no syntax errors) |
| `cd biryanibox-backend && npm test` (`node --test "tests/*.test.js"`) | **36 tests, 36 passed, 0 failed** (~2.3 s) |
| `cd biryanibox-frontend && npm run build` | Passed — Vite 5.4.21, 2279 modules transformed, `dist/` produced |

### Automated test coverage added

- `tests/orderLines.test.js` (7 tests) — rejects empty/non-array items, >100 lines, unknown menu items, zero/negative/fractional/NaN/over-limit quantities, invalid DB prices; computes subtotal from DB price ignoring client price; rounds to paise.
- `tests/orderDiscounts.test.js` (7 tests) — coupon flat/percentage/max/min-order/zero-subtotal logic; gift-card application limits and invalid amounts; coupon expiry serialization.
- `tests/razorpayService.test.js` (5 tests) — test-mode detection, checkout HMAC verification (valid/tampered/missing/wrong payment id), webhook raw-body HMAC (string and Buffer, tampered, forged secret), fail-closed when unconfigured. Dummy env values only; **no network calls**.
- `tests/authMiddleware.test.js` (11 tests) — missing token, valid token + `_id` alias + password stripped, MFA-purpose tokens rejected, token version revocation, deactivated user, pending-approval user, legacy undefined approval, missing user, wrong-secret/malformed token, `optionalProtect` guest/invalid behavior, `authorize` role gating.
- `tests/routesSecurity.test.js` (6 tests) — Express + stubbed Prisma HTTP tests: public reservation search requires phone/email, exact match + private fields stripped, customer cannot read another customer's reservation, customer can read own, customer cannot PUT reservation, anonymous feedback cannot set `customer_id`.

---

## 6. Tests Passed

- All backend syntax checks: **DONE**
- Backend automated suite: **36/36 DONE**
- Frontend production build: **DONE**
- Code-level verification of auth middleware gates, order pricing helpers, discount helpers, Razorpay signature logic, reservation/feedback route authorization: **DONE**

---

## 7. Tests Failed

- No tests failed in the final run. (One initial test failure was a bug in the test itself — replacing the last hex char with `'0'` could yield the same signature; corrected to flip to a different character, after which all 36 passed.)

---

## 8. Items That Could Not Be Tested and Why

| Item | Reason | Classification |
|---|---|---|
| Login/register/OTP/forgot-password against real users | Requires running backend + Supabase DB and real email OTP delivery; shared `.env` points to production database and live email provider | `BLOCKED` |
| Account lockout runtime behavior (8 login failures / 5 OTP failures, 15-minute window) | Requires live server and disposable test accounts; logic reviewed only | `BLOCKED` |
| Full order lifecycle against DB (dine-in, takeaway, delivery, status transitions, reports, kitchen/delivery views) | Requires writable non-production database; destructive/mutating writes to production DB prohibited | `BLOCKED` |
| Razorpay order creation, test checkout success/failure/cancel, webhook delivery, refunds | Backend `.env` holds **live** Razorpay keys; task forbids real payments. Signature logic is unit-tested with dummy secrets, provider calls are not | `BLOCKED` |
| WhatsApp incoming/outgoing messages, confirmations, thank-you, status receipts | Requires Meta WhatsApp Cloud API credentials, public HTTPS webhook, real phone numbers | `BLOCKED` |
| Email delivery (Resend/SMTP), OTP/reset/confirmation emails, escaping in rendered inboxes | Requires configured provider credentials; escaping verified by code review only | `BLOCKED` |
| Gift card / loyalty end-to-end redemption and concurrency | Requires database writes; pure calculation helpers tested, DB guards reviewed only | `BLOCKED` |
| Frontend page-by-page click-through (buttons, filters, pagination, loading/empty/error states, refresh, back/forward, console errors) | Requires running frontend against a test backend; no browser E2E framework installed; avoid touching production data | `BLOCKED` |
| `biryanibox-backend/scripts/smoke.js` | Requires running server and writes to the configured database | `BLOCKED` |
| Server error / DB outage / slow network behavior | Would require fault injection against live server/DB | `BLOCKED` |

No payment, WhatsApp, or email test is claimed as passed.

---

## 9. Remaining Production Risks

1. **Live payment end-to-end unverified** — Razorpay test-mode checkout, webhook replay, and refund flows must be exercised before launch (see section 10). If the production key is live, ensure webhook secret matches the dashboard and `RAZORPAY_WEBHOOK_SECRET` is set; webhook endpoint must receive the raw body (already mounted before `express.json`, verify after deploy).
2. **Live WhatsApp/email end-to-end unverified** — webhook handshake, template delivery, retry behavior, and email deliverability/SPF/DKIM remain unverified.
3. **In-memory rate limits** — login/OTP lockouts reset on restart and are per-process; with multiple backend instances or server restarts, brute-force protection is weaker. Consider a shared store if scaling horizontally.
4. **Production reset-token log removed, but other console logging** — verify log retention/handling on the host; logs should not be publicly accessible.
5. **Shared production database used by local `.env`** — any local server start talks to production data. Use a separate Supabase project or branch for staging/testing.
6. **Frontend runtime behavior not browser-tested in this pass** — API client code reviewed and production build passes, but page interactions, error states, and network failure UX need manual QA.
7. **Wider route audit** — this pass focused on priority flows; secondary ERP modules (shifts, leaves, tables, deliveries, budget, waste, reconciliation, etc.) were inspected at a structural level, not individually runtime-tested for authorization edge cases.
8. **Approval flow assumption** — non-customer accounts pending approval are now blocked at middleware; ensure the owner approval UI (`Staff Management → Account Requests`) is used for all new staff accounts, since self-signup no longer grants staff roles.
9. **Duplicate order prevention** — table-level duplicate guarding exists for QR/customer dine-in and add-on merge handles same-table additions; there is no idempotency key on generic `POST /api/orders` for POS/staff or delivery retries. Rapid double-submits from a flaky client could still create two takeaway/delivery orders. Consider an idempotency key in a follow-up.
10. **Frontend build artifacts** — `npm run build` regenerated `biryanibox-frontend/dist`; deploy only through your normal pipeline.

---

## 10. Exact Manual Testing Steps (External Credentials / Real Devices)

### A. Razorpay (test mode only)

1. Create a separate `.env` (or staging copy) with **test** keys: `RAZORPAY_KEY_ID=rzp_test_...`, `RAZORPAY_KEY_SECRET=...`, `RAZORPAY_WEBHOOK_SECRET=...`. Do not use live keys.
2. Start backend against a non-production database: `cd biryanibox-backend`, `npm start`.
3. Expose the backend publicly (e.g. `ngrok http 5000`) and add a Razorpay **test-mode** webhook pointing to `https://<public-host>/api/payments/webhook` with events `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`. Copy the webhook secret into `RAZORPAY_WEBHOOK_SECRET` and restart.
4. Sign in as a customer, add items, choose Delivery/Takeaway with Card/UPI online payment, place the order. Confirm `POST /api/payments/create` returns a Razorpay order id and the order status is `awaiting_payment`.
5. Pay with Razorpay test card `4111 1111 1111 1111` (any future expiry/CVV/OTP per test docs). Confirm `/api/payments/verify` returns `status: paid` and order moves to `pending`.
6. Repeat and cancel the checkout: confirm order stays `awaiting_payment` and no `Payment` row is marked paid.
7. Replay the same webhook payload twice (Razorpay dashboard → resend or `curl` with a valid signature): confirm order is paid once and no duplicate loyalty/promotion occurs.
8. Trigger a failed payment with test card `4000 0000 0000 0002`: confirm `payment.failed` does not mark the order paid.
9. In Razorpay test dashboard refund a captured payment: test partial refund (order must stay paid) and full refund (order/payment become `refunded`; `/payments/create` and `/payments/verify` reject with `ALREADY_REFUNDED`).
10. Temporarily set an invalid key secret in staging: confirm `/verify` returns `502 PROVIDER_UNAVAILABLE` / verification fails without marking the order paid.

### B. WhatsApp Cloud API

1. In the ERP WhatsApp Automation settings, connect a **test** WhatsApp Business account and enter the Meta App ID, App Secret, Phone Number ID, and access token; confirm they are stored encrypted and never appear in frontend network responses or server logs.
2. Configure the Meta webhook callback URL to `https://<public-host>/api/whatsapp/webhook` (or the route used by `routes/whatsappAutomation.js`) and the configured verify token; confirm `GET` handshake succeeds only with the correct token.
3. Send an inbound text message from a test phone: confirm it is stored once and the bot/flow replies.
4. Send the exact same webhook delivery twice with a valid `X-Hub-Signature-256`: confirm the second is ignored by `meta_id` dedup.
5. Send a webhook with an invalid signature: confirm `401/403` and no message stored.
6. Place a test order and walk it through chef accept → ready → paid/completed: confirm order confirmation and thank-you messages are delivered to the test number.
7. Temporarily revoke the access token: confirm failures are logged without exposing the token and the app does not crash; restore the token.

### C. Email (Resend/SMTP)

1. Configure `RESEND_API_KEY` and `RESEND_FROM` (or SMTP variables) in staging with a verified sender domain, and set `CLIENT_URL`.
2. Register a new account via the storefront (`register-request/send-otp`): confirm OTP email arrives, verify OTP, set password, then confirm the account is pending owner approval and cannot call protected APIs.
3. As owner, approve the account in Staff Management → Account Requests; confirm customer can now sign in.
4. Request password reset via the UI: confirm email arrives, unknown email returns a generic success message, and the reset link works once and invalidates old tokens.
5. Submit feedback as a customer, reply as owner/manager with text containing `<script>` and newlines: confirm the email renders the literal characters (escaped) and line breaks appear as `<br/>`.
6. Post an announcement to customers with `<b>`/newlines in title/message: confirm escaped HTML in the received email.
7. Submit a reservation and confirm/cancel it with special characters in name/quotation/reason: confirm escaped output in all emails.

### D. Authentication, orders, gift cards, loyalty (local/staging DB)

1. Use a disposable Supabase project or local Postgres with `npx prisma migrate deploy` (not against production), then seed menu/staff.
2. Owner login: check session persists after page refresh; click Logout; confirm old JWT returns `401 Token invalid` on `GET /api/auth/me`.
3. Enter wrong password 8 times: confirm lockout message; verify successful login resets counter.
4. Deactivate a test user as owner: confirm their existing token returns `401` immediately.
5. Create pending user (`is_approved=false`): confirm login is rejected and any previously issued token gets `401`.
6. Dine-in: create QR/table session, place order, verify server subtotal equals sum of DB menu prices × integer quantities. Try submitting quantity `0`, `-1`, `1.5`, `100` via API: confirm `400 INVALID_QUANTITY`.
7. Chef accepts → marks ready; waiter serves → marks paid; confirm `payment_status` becomes `paid`, loyalty points awarded once, and a second concurrent paid request returns `409 ORDER_STATUS_CONFLICT`.
8. Takeaway and Delivery: place orders, test cash vs online prepaid behavior; confirm delivery order stays `awaiting_payment` until payment verified (online) and is promoted once.
9. Remove an item partially/fully from an active order: confirm totals recompute and removing the last item returns `400 ORDER_EMPTY`.
10. Cancel within the allowed window: confirm coupon/gift-card/reward spend are released and order shows cancelled.
11. Rate the same order twice: confirm only the first call awards 5 points; confirm another customer gets `403`.
12. As owner/manager issue a gift card, redeem it on an order, check balance/transaction, attempt double redemption concurrently (should fail with insufficient/conflict), attempt expired card (rejected).
13. Loyalty: verify only owner/manager can earn/adjust points via API; customer cannot modify their own balance.

### E. Frontend manual QA

1. Run frontend against the staging backend: `cd biryanibox-frontend && npm run dev` (set `VITE_API_URL` to staging).
2. Walk every sidebar module: customers (menu/cart/checkout/track order/profile/reservations/rewards), staff/owner dashboard (orders, kitchen, tables, deliveries, menu, staff, gift cards, loyalty, feedback, announcements, reports), and rider flows if applicable.
3. On each page verify: buttons trigger the correct API call, forms show validation errors on empty/invalid input, loading/empty/error states render, pagination/filter/search work, browser refresh keeps session, back/forward navigation works, and DevTools console/network show no unexpected 4xx/5xx or JS errors.
4. Stop the staging backend and click key actions: confirm friendly error messages appear (no stack traces or secrets), then restore backend.
5. Check network responses never include Razorpay secrets, WhatsApp tokens, `password_hash`, `reset_token`, or `otp_code`.

---

*Report generated as part of the Priority 1 QA pass; all code changes are limited to the files listed in section 4.*
