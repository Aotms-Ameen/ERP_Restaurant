# BiryaniBox — Final QA Report

**Date:** 2026-12-05
**Build under test:** `biryanibox-frontend` @ `index-Beozqw4x.js` (236.12 kB / 55.17 kB gzip) — `vite build` ✓ in 5.37 s (after the payment-mode badge and the ₹1 price switch)
**Backend under test:** Express on `:5000`, Prisma 6 / PostgreSQL, `node --watch`
**Browser:** Chrome (DevTools protocol), viewports 1440×1000, 1024×800, 390×844
**Rule applied:** nothing below is claimed without an executed check; each row names the evidence that was observed.

---

## 1. Build and runtime

| Check | Result | Evidence |
| --- | --- | --- |
| Frontend production build | **Pass** | `✓ built in 39.28s`; entry chunk `index` 230.30 kB (53.77 gzip) — 27 kB gzip smaller after A-05; deferred: dashboard 394.91 kB, ProfileHub 50.70 kB, pos 39.57 kB, DeliveryDashboard 36.25 kB, Games 16.77 kB, DesignSystem 14.07 kB; static: home 61.06 kB, vendor-react 152.42 kB, vendor-ui 149.86 kB |
| Backend listening | **Pass** | `GET /` → `{"message":"Biryani Box API Running","status":"ok"}`; `GET /api/payments/order/doesnotexist` → `404` (proof the payments router is mounted) |
| Backend modules load | **Pass** | `routes/payments.js`, `services/razorpayService.js` and `routes/deliveries.js` each import from Node without error |
| Health endpoint | **Pass** | `GET /api/health` → `200 {"success":true,"status":"ok","database":"up","latency_ms":622}` after recovery; during the outage it returned `503 {status:'degraded', database:'down'}` while `/api/menu` gave `500` |
| Prisma error mapping | **Pass** | middleware called with stub req/res: `P2002` → `409 "email already exists"`, `P2025` → `404`, `P2003` → `400`, `Error('boom')` → `500` |
| Dev server listening | **Pass** | `netstat` → `[::1]:5173 LISTENING` (pid 14056) |
| Prisma connectivity | **Pass** | `GET /api/orders/track/6dec2b7db8aa43a2a5adb23b` returned a live row from Postgres |

> **Environment note (same day):** the Supabase pooler (`aws-0-ap-northeast-2.pooler.supabase.com:6543`) briefly stopped accepting sessions — TCP 6543 was open, DNS resolved, but every Prisma call failed with "Can't reach database server" and `/api/menu` returned `500`. It recovered on its own within a few minutes (`user.count()` → 16, `/api/health` → `200`, `/api/menu` → 29 kB, home page re-rendered all 59 menu cards). No code was changed to work around it; the new health endpoint reported the truth throughout.

---

## 2. Functional tests executed this cycle

### TC-01 — Games module route and navigation (Phase 13)
`/games` renders the page shell, the three-tab `role="tablist"` and the footer.
**Pass.** Snapshot: `tab "TIC-TAC-TOE"`, `tab "MEMORY MATCH"`, `tab "BIRYANI QUIZ"`, `heading "A quick game between courses."`. `Games` link present in the navbar allow-list.

### TC-02 — Tic-tac-toe vs. house AI
Played to completion twice. House answered the centre opening with a corner in 420 ms; a scripted 5-move round ended `["O","X","X","X","X",".","O","O","O"]` with status `"The house takes this one. Rematch?"`.
**Pass.** `bb_game_scores` → `ttt:{"w":0,"l":1,"d":0}`.

### TC-03 — Memory match: mismatch, match, completion, best score
Scripted player over a shuffled deck.

- Mismatched probes → `stayedUp: []` (both cards flipped back after 760 ms).
- Matched probes → `stayedUp: [a,b]` (cards stayed face-up).
- Completion → status `"All pairs matched in 10 moves. New personal best!"`, pills `Pairs 6 / 6`, `Moves 10`, `10s`.
- Persistence → `memory:{"plays":1,"bestMoves":10,"bestSecs":10}`.

**Pass.**

### TC-04 — Biryani quiz: right and wrong feedback, best score
Five questions, Q2 answered wrong on purpose.

- Correct → `"Correct — that is the house answer."`
- Wrong → `"Not quite. It is Sealing the pot and cooking on low heat."`
- Final view → `4 / 5`, `"Solid. The dum respects you."`, `PERSONAL BEST 4 / 5`.
- Persistence → `quiz:{"plays":1,"best":4}`.

**Pass.**

### TC-05 — Order tracking continues while the customer plays
Seeded `bb_active_order` with live order `BOX-1796114938297` and reloaded `/games`. The strip rendered and polled `/api/orders/track` (12 s interval):

```
ORDER IN PROGRESS  #BOX-1796114938297  TRACK
PAST ESTIMATE      ETA 02:53 PM   4234 MIN 33 SEC   100%
```

Strip width 326 px inside a 390 px viewport, `scrollWidth === clientWidth`, no clipping; `bb_active_order` correctly retained because the order status is still `pending`. The `4234 min` figure is elapsed time since placement, which is the designed overdue display (`OrderCountdown.jsx:125`, `shownSec = done || overdue ? elapsedSec : remainingSec`) — not a defect.

**Pass.**

### TC-06 — Delivery ETA includes the ride
Ground truth `BOX-1796114938297`: `estimated_cooking_minutes: 20`, `distance_km: 5`, `created_at 2026-12-01T08:48:58Z`.
Rule `cook + max(5, ceil(km × 3))` → 20 + 15 = 35 min → **ETA 02:53 PM** (previously 02:38 PM, cook-only).
**Pass**, verified in the post-order banner, the inline cart tracker and the full-page tracker at all three viewports.

### TC-07 — Guest tracker payload
`GET /api/orders/track/6dec2b7db8aa43a2a5adb23b` now returns `estimated_cooking_minutes`, `cooking_started_at`, `cooking_completed_at`, `paid_at`, `served_at`, `distance_km` alongside the original fields — so guests (not just signed-in members) get the honest ETA.
**Pass** (live JSON response captured).

### TC-08 — Cart step rail on a phone
Six step labels no longer collide at 390 px; the rail shows icons plus the active step name; the overdue caption reads `PAST ESTIMATE` instead of an ellipsis.
**Pass.**

### TC-09 — Local state hygiene after testing
`bb_active_order`, `bb_game_scores` and `biryani_box_cart` were cleared; on the next mount the app re-seeds empty defaults (`[]`, zeroed records) and no active-order strip renders. `biryani_box_table` left untouched (QR session). Temp screenshots deleted. `git status` shows only intended source files plus the two new reports and pre-existing `.qoder/repowiki` churn — no stray test scripts.
**Pass.**

---

## 2b. Phase 12 — Razorpay payments

### TC-10 — Payments API against the live Razorpay test API

Guest dine-in order `BOX-1796371492899` (`81d5f16a1c104f138c71ffaa`) for table 1, total ₹15.60, created with `payment_status: unpaid`.

- `POST /api/payments/create` → provider order `order_U7tguQwoYkcAMQ`, `amount: 1560` paise, `key_id` returned. A second call returned the **same** provider order — no duplicate order, no second `Payment` row.
- `POST /api/payments/verify` with a forged signature → `400 SIGNATURE_MISMATCH`; the `Payment` row became `failed` and the order stayed `unpaid`.
- `POST /api/payments/webhook` with no `RAZORPAY_WEBHOOK_SECRET` configured → `503`.
- HMAC vectors checked directly in Node: correct checkout pair `true` / one-byte tamper `false`; correct webhook body `true` / tampered body `false`.
- With a temporary local webhook secret: a signed `payment.captured` body → `200 {success:true,received:true}`; `GET /api/payments/order/:id` → `paid`, method `upi`, provider payment id `pay_QATEST0000000001`.
- Duplicate `payment.captured` → `200`, no second write. A late `payment.failed` after `paid` → `200`, status stayed `paid` (no downgrade). `create` on the paid order → `409 ALREADY_PAID`.

**Pass.** The temporary secret was then removed from `.env` (24 lines, one `PORT`, no webhook secret), the server restarted, the webhook returned to `503`, and the QA orders plus `Payment` rows were deleted (payments table back to 0).

### TC-11 — Cart payment UX: gateway open, dismissal, failed verification, cash

Table session `biryani_box_table=1` with a seeded bucket in `biryani_box_table_carts`, CARD selected, contact filled.

- The **real Razorpay test-mode modal** opened over the success banner showing ₹15.60 with the customer's email prefilled (captured by screenshot). The banner behind it read `PAYMENT PENDING · ₹15.60` with a disabled `OPENING PAYMENT…`.
- Dismissal → the order was kept, and the panel offered `PAY NOW` with "Payment was not completed. You can pay now, or settle at the counter."
- A `handler()` response carrying a forged signature → server `400`, and the panel read "Payment could not be verified. Nothing was charged to this order." with `PAY NOW` re-enabled. That deliberate `400` was the only console entry.
- CASH → no `window.Razorpay` is constructed at all, no payment panel appears, and the stored order has `payment_status: cod` with no `Payment` row.

**Pass.** The modal's own Close / "Yes, exit" controls live in cross-origin iframes and do not accept synthetic clicks through this harness, so the dismissal and failure branches were driven with a stubbed `window.Razorpay` while the real modal opening was confirmed by screenshot. `Checkout.jsx` uses the same `runPayment` contract and the same server-amount rule; it is covered by the build and the API assertions above, not by a separate browser run.

### TC-12 — Payment panel at 1024 and 390

Same seeded card order, panel measured after submission:

| Viewport | H-overflow | Panel width | `PAY NOW` | Amount shown |
| --- | --- | --- | --- | --- |
| 1024×800 | none | 382 px | 36 px tall | `PAYMENT PENDING · ₹15.60` |
| 390×844 | none (`390 = 390`) | 277 px | full width | `PAYMENT PENDING · ₹15.60` |

The amount always comes from the server: it stays empty until `POST /api/payments/create` returns, then the paise value is divided by 100. Before that fix the cart displayed ₹17.60 — a client-only ₹2 `SERVICE_FEE` — while the order was stored and charged at ₹15.60; the fee and its summary row were removed from `Cart.jsx`.
**Pass.**

---

## 2c. Interaction and delivery polish

### TC-13 — Press-twist feedback on every button

`src/utils/pressFeedback.js` installs one delegated `pointerdown` listener; `index.css` supplies `@keyframes bbPressTwist`, which animates the individual `rotate` / `scale` properties so an existing hover lift (`transform: translateY`) is not overwritten.

- Home, 1440: dispatching `pointerdown` on `Order Now` added `.bb-press`; pausing the animation at 110 ms read `rotate: -2.119deg`, `scale: 0.959`.
- The class removes itself on `animationend` (checked 700 ms later: `stillHasClass: false`), so no inline state accumulates.
- A real click still works: on `/games` the same press followed by `click()` switched the tab (`aria-selected` moved from tab 1 to tab 2) — the animation does not swallow the event.
- Mobile (`pointerType: touch`, 390): the twist fires on `Sign In`; disabled buttons and right-clicks are skipped, and `prefers-reduced-motion: reduce` disables the animation (CSS `animation: none !important`).

**Pass.** Visual proof captured: the navbar `Order Now` pill, paused mid-twist, was visibly tilted.

### TC-14 — Lazy routes render from their own chunks

- `/games` → tabs `TIC-TAC-TOE / MEMORY MATCH / BIRYANI QUIZ`, heading rendered, no fallback left on screen.
- `/design-system` → 22 buttons, `.gl-btn` primitives present, `overflow 0`.
- `/dashboard` while signed out → redirected to `/auth`, as before.
- Console on each: no errors. The `<Suspense>` fallback (`.route-fallback`) only shows while a chunk is in flight.

**Pass.**

### TC-15 — Form fields are labelled and named

Chrome DevTools flagged `No label associated with a form field (2)` and `A form field element should have an id or name (6)` before this pass.

- `CustomerAuth.jsx`: `auth-email` / `auth-password` now have `id`, `name` and `htmlFor` labels; the eye toggle and reset-panel close button have `aria-label`s; the four reset fields have `id`, `name` and `aria-label`.
- `ContactSection.jsx`: name, email, occasion, date and notes gained `id` + `name`, and the two identity fields declare `autoComplete`.
- `MenuSection.jsx`: the search box gained `id` + `name` (it already had `aria-label`).

After reload: `/auth` and `/` report **0** issues (only the `[vite]` connect lines and the React DevTools notice), and a DOM sweep finds `unlabeled: 0`.

**Pass.**

### TC-16 — Prisma error mapping and `/api/health`

- `middleware/errorHandler.js` was called directly with stub objects: `{code:'P2002', meta:{target:['email']}}` → `409 {success:false, message:'email already exists'}`; `{code:'P2025'}` → `404`; `{code:'P2003'}` → `400`; `new Error('boom')` → `500`. The Mongoose-era branches (`CastError`, `11000`, `ValidationError`) are gone.
- `GET /api/health` was added ahead of `errorHandler` and runs `SELECT 1`. Both branches were observed live: `503 {status:'degraded', database:'down'}` during the pooler outage, then `200 {status:'ok', database:'up', latency_ms:1760}` (cold connection) and `622` on the next call after it recovered.

**Pass.**

---

## 2d. Phase 14 — 2-minute cancel window and table QR tokens

### TC-17 — Schema migration for QR tokens

`RestaurantTable` gained `qr_token String? @unique @db.VarChar(64)` and `qr_token_expires_at DateTime?`. `prisma migrate dev` cannot create a shadow database on this Supabase project (it hung for five minutes with no output), so the migration folder `prisma/migrations/20261204121500_table_qr_tokens/migration.sql` was written by hand (`ALTER TABLE` + unique index) and applied with `prisma migrate deploy` over the direct connection:

```
9 migrations found in prisma/migrations
All migrations have been successfully applied.
```

A Prisma `select` afterwards returned `qr_token: null, qr_token_expires_at: null` for every table, so the columns exist and are nullable. `prisma generate` had to wait for the running `node --watch` process to be stopped — it holds `query_engine-windows.dll.node` and the rename fails with `EPERM` otherwise.
**Pass.**

### TC-18 — Mint, validate, rotate, revoke (18 assertions)

A temporary script drove the live API end to end; it removed its own orders and reset the table afterwards (`leftover=0`).

```
PASS  owner login — HTTP 200
PASS  public /tables hides qr_token — HTTP 200, leaked=false
PASS  GET /tables/qr-tokens needs auth — HTTP 401
PASS  staff token list — HTTP 200, rows=10
PASS  mint table token — HTTP 200, ttl=1h
PASS  public /tables/qr/:token validates — HTTP 200, table=9
PASS  unknown token rejected — HTTP 404
PASS  guest order with bad token refused — HTTP 403 TABLE_TOKEN_INVALID
PASS  guest order with token — HTTP 201
PASS  create response carries cancel window — can_cancel=true left=117s
PASS  track payload carries countdown — left=116s
PASS  cancel inside window — HTTP 200
PASS  cancel returns restore_items for change-order — items=1
PASS  second cancel is idempotent — HTTP 200
PASS  second guest order placed — HTTP 201
PASS  cancel after 2 minutes refused — HTTP 409 CANCEL_WINDOW_CLOSED
PASS  paid order requires staff — HTTP 409 CANCEL_PAID_ORDER
PASS  table still held by the open test orders — status=occupied
```

The same script was run again after the route refactor below: 18/18 again.

Rotation was then checked through the real QR modal (TC-21): after pressing **NEW CODE**, the previous token `8Tjl8AFd…` answered `404 TABLE_TOKEN_INVALID` while the fresh one answered `200` for `table=6` with `expires_in: 43169 s`.
**Pass.**

### TC-19 — Customer side: countdown, Change order, Cancel order

Guest on table 6, one Apollo Fish, cash, placed through the real contact modal.

- The success banner shows an amber card reading `CHANGE OR CANCEL — TIME LEFT 01:51`, a progress bar and both actions. It ticks once a second and the bar turns red under 20 s.
- **Change order** → `POST /orders/:id/cancel` `200`, the order became `cancelled`, `bb_active_order` cleared, the cart bucket refilled with `Apollo Fish ×1` from `restore_items`, and the emerald notice read *“Order cancelled — your items are back in the cart. Adjust them and place the order again.”* with the table chip and PLACE ORDER still ready.
- **Cancel order** needs two taps: the first flips the label to `TAP TO CONFIRM` (and reverts after 4 s). The second cancels and the page switches to the tracker’s cancelled state — `ORDER CANCELLED`, “This order was cancelled. Please place a new one or talk to our staff.”, `+ NEW ORDER` / `BACK TO MENU` — with `bb_active_order` cleared and `overflowX 0`.
- Console: no messages at any point (the `[vite]` lines and the React DevTools notice only).
- Re-checked once more on the final build through the **legacy path** — `biryani_box_table=6` with no token, i.e. a card printed before tokens existed. Order `BOX-1796388271350` was created, the banner read `CHANGE OR CANCEL — TIME LEFT 01:42` (full phrase at 1440), the digits tracked the server clock (elapsed 23 s → `01:34`), and a two-tap cancel flipped the page to the tracker's `ORDER CANCELLED` state with `overflowX 0`. That order, its items and its 32 staff notifications were then deleted and table 6 returned to `available`.

**Pass.**

### TC-20 — Latency of the two customer actions

The database answers in ~700–780 ms per round-trip from this machine, so the first implementation — which restored stock and fanned out notifications one query at a time — took **8 s** to answer a cancel and 8.6 s to place an order. Both routes now look up recipes/staff in one query each and run the remaining writes in parallel (`Promise.allSettled`), and `createOrder` echoes its items through `createManyAndReturn` instead of a second read.

| Call | Before | After |
| --- | --- | --- |
| `POST /orders/guest` (2 items) | 8663 ms | 5772 ms |
| `POST /orders/:id/cancel` | ~8000 ms | 2117 ms |

The order create is still dominated by five unavoidable sequential reads (menu, token table, insert, insert items, recipes). Cancel bookkeeping (stock restore, table release, customer counter, staff notifications) is exempted from the response path and logged if it fails — a cancel never waits on notification fan-out.
**Pass.**

### TC-21 — QR modal on the dashboard

Signed in as owner, **Table Status → QR icon** on Table 6. The modal shows the live code state (`Code valid till Dec 04, 07:45 PM`), the warning *“Any previously printed copy stops working once its code expires.”* and the scan URL `http://localhost:5173/?table=6&qr=8Tjl8AFd…`, with `NEW CODE`, `Download PNG`, `Print Card`, `Copy Menu Link`. `NEW CODE` minted a fresh 12 h code and swapped the URL; the old code stopped validating immediately (TC-18). No horizontal overflow at 1440.
**Pass.**

### TC-22 — The countdown card at 1024 and 390

The card is shared by the success banner and the full tracker, so it has to read on the cream customer theme and the dark tracker alike.

- At 1024 the card, the ETA card and both CTAs fit inside 1024 px with `scrollWidth === clientWidth`. The helper line was rendering as `text-white/45` — an opacity step the light-theme remap does not cover — so it was near-invisible on cream; it is now `/50`, which the theme maps to `rgba(42,31,20,0.66)` (~5:1 on `#FFFDF8`), confirmed with `getComputedStyle`.
- At 390 the full phrase collided with the digits and truncated to `TIME L…`. Below `sm` the label is now `CANCEL WINDOW`, with the full sentence from `sm` up. Verified live: `CANCEL WINDOW 01:22`, `overflowX 0`, both buttons full-width and readable.

**Pass.**

---

## 2e. Phase 15 — Razorpay test → production readiness

### TC-23 — Mode is derived from the key, and the ₹1 floor is enforced

`GET /api/payments/config` was added (secret-free) and returned, with the current test key in place:

```json
{ "configured": true, "webhook_configured": false, "mode": "test", "currency": "INR", "min_amount_paise": 100 }
```

- `POST /api/payments/create` now returns `mode` next to `key_id`, so the browser cannot hold a key that disagrees with the one that created the order.
- A guest order at the new ₹1 price (`total: 1`) reached Razorpay as **exactly 100 paise**: `amount: 100, currency: INR, mode: test, key_prefix: rzp_test_`, provider order `order_U8Er…`. That is the cheapest amount live mode can charge, so the ₹1 smoke test is genuinely chargeable.
- Amounts under the floor are refused before the provider is called (`400 AMOUNT_TOO_SMALL`, “Razorpay's minimum charge is ₹1.00 and this order is ₹0.50.”). The branch is a `amount < MIN_AMOUNT_PAISE` guard; only the ₹1 boundary was exercised live, the sub-₹1 rejection was not created in the database.
- `server.js` logs `[Payments] Razorpay mode: test — test keys charge no money` at boot, warns when `RAZORPAY_WEBHOOK_SECRET` is absent, and warns again if `NODE_ENV=production` still holds an `rzp_test_` key.

The probe order, its `payment` row and 8 staff notifications were deleted afterwards (`payments rows: 0`, table 6 back to `available`).
**Pass.**

### TC-24 — “Test mode” badge on the payment panel

A card order at ₹1.00 was placed through the real modal path; the checkout script was stubbed to dismiss the cross-origin iframe (the same technique used in TC-11), so the banner shows the dismissed state a customer actually sees.

| Viewport | Panel header | Badge | H-overflow |
| --- | --- | --- | --- |
| 1440×1000 | `PAYMENT PENDING · ₹1.00` | `TEST MODE`, 78 × 20 px, `rgb(161,98,7)` | 0 |
| 390×844 | `PAYMENT PENDING · ₹1.00` | `TEST MODE`, 78 × 20 px, one line | 0 |

At 390 the first build wrapped the pill onto two lines (“TEST / MODE”); `whitespace-nowrap shrink-0` fixed it and the re-measure shows a single 20 px row. The badge only renders when the server reported `mode: "test"`, so a live session shows no badge at all.
**Pass.**

### TC-25 — ₹1 price switch is reversible

The menu was still seeded with USD-scale numbers (59 items, 29 distinct prices, ₹1.50 Coke → ₹20.60 Boneless Mutton Biryani). `scripts/menu-prices.js test` wrote a snapshot of all 59 rows to `.price-backup.json` and then set every item to ₹1.00:

```
snapshot written: 59 items → .price-backup.json
set 59 items to ₹1.00
items: 59 | distinct: 1; min 1, max 1
```

The home page then rendered 59 cards, every price `₹1`, `overflowX 0`; the cart showed `₹1.00 each` with a `₹1.00` total. A second `test` run refuses to re-snapshot, so the original prices cannot be overwritten by accident; `restore` writes them back item by item. The snapshot is gitignored.
**Pass.**

---

## 3. Responsive verification

| Viewport | H-overflow | Navbar | Games tabs | Board | Console |
| --- | --- | --- | --- | --- | --- |
| 1440×1000 | none (`scrollWidth 1425 = clientWidth 1425`) | 6 links + logo, 201 px logo→links gap | 3 × 371 px | 9 × 123 px | 0 errors |
| 1024×800 | none (`1009 = 1009`) | HOME, MENU, RESERVATIONS, GIFT CARDS, CATERING, GAMES all visible, no wrap | 3 × 307 px | 9 × 123 px | 0 errors |
| 390×844 | none (`390 = 390`) | hamburger, logo intact | 3 × 103 × 70 px, labels wrap to 2 lines, no clipping | 9 × 92 px | 0 errors |

Console at 390 after exercising all three games: 19 messages, **all** `[vite]` HMR debug lines plus the React DevTools info banner; no errors, no warnings, no failed requests.

Memory grid at 390: 3 columns × 92 px, 12 cards, `scrollWidth 390 = clientWidth 390`.

Payment panel re-checked at 1024 and 390 after a card order (TC-12): no horizontal overflow at either width, and the amount shown matched the 1560 paise the API was asked to charge.

The 2-minute cancel card was measured inside the success banner at all three widths — `scrollWidth === clientWidth` at 1440, 1024 and 390 — and the header label falls back to `CANCEL WINDOW` below `sm` so the mm:ss never gets squeezed (TC-22).

After the press-feedback and lazy-route changes the home page was re-checked at all three widths: `overflow 0` at 1440, 1024 and 390, and the twist animation fires on a real button at each (`getAnimations()` → `bbPressTwist`, `pointerType: touch` on mobile).

---

## 4. MasterPrompt phase status

| Phase | Status | Note |
| --- | --- | --- |
| 0 Baseline & approval gate | Partial | Builds verified; hero baseline screenshots not captured as artefacts |
| 1 Repository audit | **Done** | `AUDIT_REPORT.md` |
| 2 Backend audit | **Done** | covered by `AUDIT_REPORT.md` |
| 3 Database audit | Partial | 31 models reviewed (incl. `Payment`); no fresh-clone migration run |
| 4 Security audit | Partial | findings A-01…A-20; no penetration testing |
| 5 Unused code cleanup | Not started | findings A-07, A-08, A-10 pending approval |
| 6 Design system | **Done** | scoped light theme on all 8 customer pages + `/games` |
| 7 Admin panel | Partial | `pages/Dashboard.jsx` covers several roles in one file |
| 8 Chef / kitchen panel | **Done** | kitchen routes + dashboard tabs |
| 9 Manager panel | Partial | inside `Dashboard.jsx`; no manager-only surface |
| 10 Waiter panel | **Done** | POS + table QR + reservations |
| 11 Customer panel | Partial | cart/checkout/history/profile/games done; rewards/leaderboard partial |
| 12 Payment (Razorpay) | **Done** | create/verify/webhook live-tested on the test API (TC-10); cart + checkout wired (TC-11); refunds recorded from webhooks only |
| 13 Customer games | **Done** | `/games`, three games, device records, live order strip |
| 13b 2-minute cancel window | **Done** | server-owned window, `Change order` restores the cart, two-tap cancel, live mm:ss card (TC-19) |
| 13c Table QR tokens | **Done** | `qr_token` + expiry migration, mint/rotate/revoke, guest-order enforcement, tokenized print links (TC-17, TC-18, TC-21) |
| 13d Payments test → live | **Ready (owner action left)** | key-derived mode, `GET /payments/config`, ₹1 floor guard, boot warnings, `Test mode` badge, reversible ₹1 prices (TC-23…TC-25). Live keys and `RAZORPAY_WEBHOOK_SECRET` still have to be pasted into `.env` by the account owner |
| 14 Real-time (Socket.IO) | Not started | polling used instead |
| 15 Playwright automation | **Blocked** | dependency not installed |
| 16 End-to-end testing | Partial | manual browser runs only |
| 17 Performance | Partial | A-05 lazy-loading shipped (entry 236.1 kB / 55.2 kB gzip); order create 8.7 s → 5.8 s and cancel 8.0 s → 2.1 s by parallelising bookkeeping (TC-20); no Lighthouse run |
| 18 Production build & deploy | Partial | build green; deployment docs not written |

---

## 5. MasterPrompt deliverable matrix (22 items)

Done: 2 (backend improvements), 3 (Postgres verified), 6, 8, 10 Razorpay, 12 (customer games), 13 (QR tokens), 15 (light design system), 16 (responsive layouts), 19 (DB verification, partial).
Partial: 1, 4, 5, 7, 9, 11, 14, 20, 21, 22 (this report).
Missing / blocked: 11 real-time, 17 Playwright, 18 API tests.

---

## 6. Not executed (explicitly)

- Playwright / Vitest / any automated suite — not installed. `npx eslint` also fails (`ERR_MODULE_NOT_FOUND`); see A-19.
- A successful test-mode card charge driven from the browser — the modal opened and every failure branch was exercised, but its cross-origin iframes cannot be clicked through this harness, so the captured/paid state was produced with a signed webhook instead (TC-10).
- Refund initiation, and the `refund.*` webhook — no route or UI exists yet (A-20).
- Socket.IO notifications — not integrated.
- Lighthouse / Core Web Vitals audit — not run this cycle.
- Load or concurrency testing.
- Fresh-clone `prisma migrate deploy`.

No result in this report should be read as covering those areas.

---

## 7. Blockers that need a decision, not code

1. **Razorpay** — live on test keys. Still needed: `RAZORPAY_WEBHOOK_SECRET` in the backend env (until then `/api/payments/webhook` returns 503), production keys at deploy time, and a decision on whether refunds get their own model and admin control (A-20).
2. **QR token rotation** — the columns and endpoints are live; what still needs a decision is the cadence (every token is minted from the dashboard and defaults to 12 h) and whether a longer TTL can be pinned for a table that is never reprinted.
3. **Playwright** — approval to add the dependency and browser binaries (~300 MB).
4. **A-01 discount fix** — needs a product decision on whether coupons are modelled as their own table or restricted to loyalty rewards.
