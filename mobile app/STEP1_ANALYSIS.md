# Step 1 — Analysis, Decisions and Gap Mapping

Rider Mobile App (Flutter) for BiryaniBox ERP.
This document is the Step 1 deliverable: what exists, what the master prompt asks for, how the two map, and what must be built.

---

## 1. Architecture decision (important)

The master prompt (`masterprompt.md`) names Firebase + Firestore + Firebase Auth + Cloud Functions as the backend.
The live ERP is **Express + Prisma + Supabase PostgreSQL**. It already runs the complete delivery lifecycle shared by
chef, counter, manager, customer tracking and WhatsApp.

Decision (per master prompt section 16 "single authoritative backend order lifecycle"):

- **Database and business logic: existing Express + PostgreSQL.** No Firestore, no duplicate order lifecycle.
- **Firebase: FCM push notifications only** (plus optional Crashlytics/Analytics). Project `erp-restaurant-ba932`.
- **Flutter app = a new client of the existing REST API** (`https://restaurent.aotms.com/api`), authenticated with the
  same JWT the web app uses.

Firestore collections from prompt section 14 map to existing Postgres tables + a few new small tables (section 5 below).

---

## 2. Environment status (verified 21 Dec 2026)

| Item | Status |
|---|---|
| Live API `GET /api/health` | OK — database up, commit `7b9b0e9`, branch `main` |
| `google-services (1).json` | Present in `mobile app/` — project `erp-restaurant-ba932`, package `Erp.Restaurant1_` |
| Firebase service-account JSON | **Missing** — needed for backend FCM sending |
| `flutter` CLI | **Not installed / not on PATH** |
| `dart` CLI | Not installed / not on PATH |
| `adb` (Android platform-tools) | Not installed / not on PATH |
| Flutter project folder | Does not exist yet |

Blocker before Step 2: install Flutter SDK + Android Studio (or Android SDK + platform-tools) and add `flutter` to PATH.

---

## 3. Existing backend surface relevant to the rider app

Base URL: `https://restaurent.aotms.com/api`

### Auth (`routes/auth.js`, `middleware/auth.js`)
- `POST /auth/login` — email + password → `{ token, user }` (JWT, `JWT_EXPIRE`, default small)
- `POST /auth/register` — direct signup (no OTP)
- `POST /auth/send-otp` + `POST /auth/verify-otp` — **email** OTP registration (not phone/SMS)
- `GET /auth/me`, `POST /auth/refresh`, `POST /auth/logout`
- `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/forgot-password-otp`, `POST /auth/reset-password-otp`
- Guards: `protect` (JWT), `authorize(...roles)`, `requireCheckIn` (manager/waiter/chef/delivery must be checked in for
  certain staff routes). Delivery routes only use `protect` + `authorize('delivery')` — no shift check-in needed.
- Canonical rider role is `delivery`; `rider` is an alias on signup. Queries in deliveries.js accept both for notification
  fan-out, but `authorize('delivery')` requires the stored role to be `delivery`.
- No phone/SMS OTP exists today.

### Deliveries (`routes/deliveries.js`)
| Method / path | Purpose |
|---|---|
| `GET /deliveries/available` | Rider available list (pending + kitchen accepted or dispatched, minus skipped) |
| `GET /deliveries/my-active` | Rider's single active delivery (`assigned`, `picked_up`, `in_transit`, `delivered`) |
| `GET /deliveries/completed` | Rider's `delivered` + `paid` history |
| `GET /deliveries/my-skipped` | Rider's skipped/rejected deliveries |
| `GET /deliveries/stats` | `total_deliveries`, `today_deliveries`, `total_earnings`, `today_earnings`, `total_skipped` |
| `GET /deliveries/geocode?q=` | Nominatim proxy |
| `GET /deliveries/live-locations` | Manager map (owner/manager/waiter) |
| `PATCH /deliveries/:id/location` | Rider GPS update (`lat`, `lng`, `address`) → `rider_lat`, `rider_lng`, `last_location_at` |
| `GET /deliveries/:id` | Single delivery |
| `POST /deliveries/:id/accept` | Atomic claim (updateMany on `status: 'pending'`) — prevents double accept |
| `POST /deliveries/:id/skip` | Add rider id to `rejected_by`; notifies owner/manager |
| `PATCH /deliveries/:id/dispatch` | Counter/manager handover (`waiter_dispatched = true`, order → `dispatched`) |
| `PATCH /deliveries/:id/status` | `picked_up` (counter-dispatched gate), `in_transit`, `delivered`, `paid`, `failed` |
| `GET /deliveries`, `POST /deliveries` | List / create |

### Notifications (`routes/notifications.js`)
- `GET /notifications` — latest 50 + `unreadCount`
- `PATCH /notifications/read-all`, `PATCH /notifications/:id/read`
- `DELETE /notifications/:id`, `DELETE /notifications`

### Users (`routes/users.js`)
- `GET /users/me`, `PATCH /users/me` (allows `name`, `phone`, `avatar_url`)
- `PATCH /users/me/password`
- Owner/manager: `POST /users`, `PUT /users/:id`, `PATCH /users/:id/status`, `PATCH /users/:id/password`, `DELETE /users/:id`

### Other relevant
- `POST /auth/refresh` to renew JWT
- `/api/announcements` — manager announcements (feed for rider notifications)
- `/api/orders/track/:id` — public customer tracking (already fed by rider location)

### Existing DB models (Prisma `schema.prisma`)
- `User` — already has rider-relevant fields: `phone`, `avatar_url`, `vehicle_type`, `driver_rating`, `delivery_count`,
  `dob`, `address`, `bank_account`, `ifsc_code`, `id_proof_type/number`, `is_active`, `is_approved`, `is_checked_in`
- `Delivery` — `status`, `driver_id`, `rejected_by[]`, `rider_lat`, `rider_lng`, `last_location_at`, `waiter_dispatched`,
  `dispatched_at/by`, timestamps (`accepted_at`, `assigned_at`, `picked_up_at`, `in_transit_at`, `delivered_at`, `paid_at`),
  `delivery_fee`, `distance_km`, `estimated_mins`, delivery address/customer fields
- `Order` — order status lifecycle, payment fields, customer fields, items
- `Notification` — `user_id`, `type`, `title`, `message`, `is_read`
- `RestaurantTable` — dine-in tables (counter handover = waiter with no tables)
- `ShiftLog` — user shifts (check-in/out), reusable for rider shifts
- `Announcement` — manager announcements
- `Payment` — Razorpay records

---

## 4. Screen / feature → endpoint mapping

| Prompt module | Flutter screen | Existing backend | Gap |
|---|---|---|---|
| 3.1 Splash | Splash | `GET /auth/me`, `/auth/refresh` | — |
| 3.2 Login (mobile OTP) | Login | `POST /auth/login` (email/pass) | Phone OTP endpoints — decide (section 7) |
| 3.3 Rider Registration | Multi-step form | `POST /auth/register` or `send-otp`/`verify-otp` | Vehicle/licence/bank/doc fields + endpoints, document upload |
| 3.4 Dashboard | Dashboard | `GET /deliveries/stats`, `/my-active`, `/available`, `/notifications` | Online/offline toggle endpoint, distance-travelled metric, performance stats |
| 3.5 Bottom nav | Home / Orders / Earnings / Profile | — | — |
| 4 Delivery requests | Requests list + card | `GET /deliveries/available`, `accept`, `skip` | Request expiration timer (`expiresAt`), pickup distance from restaurant, restaurant info |
| 5 Map | Map view | `GET /deliveries/geocode`, `flutter_map` | OSRM routing service (client-side), restaurant lat/lng + customer lat/lng fields |
| 6 Live GPS | Background tracker | `PATCH /deliveries/:id/location` | accuracy/heading/speed fields (optional), background service on device |
| 7 Pickup management | Pickup screen | `dispatch` state on delivery, `PATCH /status picked_up` | Reached-restaurant timestamp, pickup OTP (generate/verify), issue reports |
| 8 Delivery management | Delivery screen | `PATCH /status in_transit/delivered/paid` | Reached-customer timestamp, customer OTP (generate/verify), proof photo |
| 9 Status lifecycle | — | Current statuses (section 6) | Status history table, new sub-states mapping |
| 10 Earnings | Earnings tab | `GET /deliveries/stats` (basic) | Weekly/monthly, breakdown cash vs online, incentives, bonuses, settlements, payment history |
| 11 Notifications | Bell + list | `GET/PATCH/DELETE /notifications` | FCM device tokens + push sending, sound/vibration prefs, deep links |
| 12 Support / SOS | Support tab | `feedback` / `contact` routes (customer-oriented) | Rider support tickets, issues, FAQ, SOS endpoint, manager contact info |
| 13 Advanced | — | — | Shifts (`ShiftLog` reuse), cash reconciliation, performance, multi-order (later) |
| 16 ERP integration | — | Already wired (WhatsApp + in-app) | Push alongside existing notifications at accept/dispatch/status joints |

---

## 5. Prompt Firestore collections → Postgres mapping

| Prompt collection | Postgres target |
|---|---|
| `riders` | `User` (role `delivery`) + new `rider_profiles` table for vehicle/licence/docs/bank/availability/status |
| `delivery_orders` | `Order` + `Delivery` (existing) |
| `delivery_requests` | `Delivery` with `status = 'pending'` + `expires_at` field (new) |
| `rider_locations` | Existing columns on `Delivery` (`rider_lat`, `rider_lng`, `last_location_at`) + optional `rider_locations` history table |
| `delivery_tracking` | New `delivery_status_history` table (`delivery_id`, `previous_status`, `new_status`, `rider_id`, `lat`, `lng`, `remarks`, `created_at`) |
| `rider_earnings` | Derive from `Delivery.delivery_fee` (+ new `incentive` column or `rider_earnings` table when incentives arrive) |
| `delivery_issues` | New `delivery_issues` table (`order_id`, `delivery_id`, `rider_id`, `issue_type`, `description`, `image_url`, `status`, `created_at`) |
| `notifications` | Existing `Notification` table + new `device_tokens` table |
| `rider_shifts` | Existing `ShiftLog` table (already has `check_in`, `check_out`, `duration_minutes`, `status`) |
| `cash_reconciliation` | New `cash_reconciliations` table (`rider_id`, `collected_amount`, `submitted_amount`, `difference`, `verification_status`, `created_at`) |
| Delivery OTPs | New columns on `Delivery`: `pickup_otp`, `pickup_otp_expires`, `delivery_otp`, `delivery_otp_expires` (never sent to the app; sent to the counter/customer) |
| Status history | `delivery_status_history` (above) |

New tables are additive-only migrations, applied with `npx prisma migrate deploy` + `npx prisma generate`.
No existing column is renamed or removed — the web dashboards stay unaffected.

---

## 6. Delivery status lifecycle mapping

Prompt lifecycle (section 9):

```
pending → assigned → accepted → reached_restaurant → picked_up → reached_customer → delivered
exceptions: rejected, cancelled, failed, return_initiated, returned
```

Current system (must not break chef/counter/manager/customer views):

```
Delivery: pending → assigned → picked_up → in_transit → delivered → paid (failed on error)
Order:    pending → start_cooking → completed_cooking → dispatched → delivered → paid
```

Recommended mapping (keeps every existing status value intact):

| Prompt state | Stored as | Extra signal |
|---|---|---|
| `pending` | `pending` | — |
| `assigned` | `assigned` | — |
| `accepted` | `assigned` | `accepted_at` timestamp (already exists) |
| `reached_restaurant` | `assigned` | new `reached_restaurant_at` timestamp |
| `picked_up` | `picked_up` | requires `waiter_dispatched` (existing gate) — or pickup OTP |
| `in_transit` (prompt has no separate state; "rider starts navigation") | `in_transit` | existing |
| `reached_customer` | `in_transit` | new `reached_customer_at` timestamp |
| `delivered` | `delivered` | requires customer OTP (new) |
| `paid` | `paid` | existing |
| `rejected` | `rejected_by[]` contains rider | existing |
| `failed` / `return_initiated` / `returned` | `failed` + new `failure_reason` / `return_status` fields | new |

Every transition writes a row to `delivery_status_history`. Status validation stays server-side.

---

## 7. Decisions (locked with recommended defaults — say so if you want any changed)

1. **Login method.** Email + password via existing `POST /auth/login`, supported by `/auth/refresh`.
2. **Package name.** `Erp.Restaurant1_` (matches the downloaded `google-services.json`, no Firebase change needed).
3. **Status model.** Additive mapping from section 6 (no breaking change to web ERP).
4. **Pickup OTP vs counter handover.** Counter sees the pickup OTP on its screen and the rider enters it at pickup; delivery OTP
goes to the customer via WhatsApp and the rider enters it at handover.
5. **Map tiles and routing.** OSM community tiles + OSRM demo server for development; both wrapped behind swappable services
so a keyed provider (MapTiler / self-hosted OSRM) can be dropped in for production.
6. **Firebase service account.** Still to be generated by you (Firebase Console → Project Settings → Service Accounts) and
placed at `mobile app/firebase-service-account.json` (gitignored) before FCM sending is built.

---

## 8. New backend work (summarised, by step)

| Step | Backend addition |
|---|---|
| 2 | none (Flutter only) |
| 3 | `device_tokens` table + `POST/DELETE /users/me/device-token`; FCM helper (`firebase-admin`) wired into rider accept/dispatch/pickup notifications; `expires_at` on delivery requests |
| 4 | Rider registration endpoints + `rider_profiles` table + document upload (existing server storage or Supabase storage bucket); login decision |
| 5 | `GET /deliveries/dashboard-summary` or extend `/stats` (today/week/month, distance, performance); availability toggle; announcements as notifications |
| 6 | `expires_at` enforcement on `available` + auto-expire; pickup distance + restaurant pickup coordinates |
| 7 | Pickup OTP generate/verify, `reached_restaurant_at`, `delivery_issues` table + endpoints |
| 8 | `reached_customer_at`, delivery OTP generate/verify (WhatsApp to customer), proof-of-delivery upload; (rider location fields already exist) |
| 9 | Status history table + writes in every transition; failed/return fields; earnings breakdown endpoints; support tickets + SOS endpoint |
| 10 | Shifts (reuse `ShiftLog`), cash reconciliation table + endpoints, performance metrics, later multi-order/smart assignment |

---

## 9. Open items / risks

- Flutter toolchain is not installed on this PC — Step 2 cannot start until it is.
- Firebase service-account JSON not present yet — FCM push cannot be built until it is.
- No ride-accept timeout/expiry exists today; adding it must not auto-drop a delivery a rider already accepted.
- Public OSM tiles + public OSRM demo server are not suitable for high volume (prompt section 5.5).
- Background GPS on Android requires a foreground service; battery optimisations on Xiaomi/Oppo/Vivo can kill it —
  needs real-device testing (planned Step 8/10).
- WhatsApp 24-hour window rules apply to any OTP sent over WhatsApp (Meta templates needed for first contact).
- Existing web Rider Hub stays live while the app is built; both call the same API so they remain in sync.

---

## 10. Step 1 implementation progress

- **`device_tokens` table created and applied** to the shared Supabase DB via migration
  `20261221090000_rider_device_tokens` (columns: `id`, `user_id`, `token` unique, `platform`, `device_info`, `created_at`,
  `updated_at`; FK to `users` with cascade delete). Prisma client regenerated.
- **Rider device-token endpoints added** in `biryanibox-backend/routes/users.js`:
  - `POST /api/users/me/device-token` — register/refresh a phone token (upsert by token; moves the token to the current user
    if the phone signs into another account). Body: `{ token, platform?, device_info? }`.
  - `DELETE /api/users/me/device-token` — remove this phone's token (body/query `token`), or all of the user's tokens when
    `token` is omitted (logout on all devices).
- **Smoke-tested** against the live DB: register 200, re-register upsert 200 (platform updated), delete 200 and row removed,
  missing token 400, no auth 401; test rows cleaned up.
- **Next code work:** FCM push sender (`firebase-admin`) wired into rider accept/dispatch/pickup alerts — needs the Firebase
  service-account JSON; then Flutter scaffold (needs Flutter SDK installed on this PC).

---

*End of Step 1 deliverable.*

---

## 11. Step 3 implementation progress (backend foundation)

**Migration `20261221120000_rider_app_foundation` created and applied** to the shared Supabase DB
(`npx prisma migrate deploy` + `npx prisma generate`):

- New tables: `rider_profiles` (one row per rider: vehicle registration/model, licence number/expiry, document URLs,
  bank holder/name/UPI, `is_online`, `status` pending|approved|rejected, `total_distance_km`), `delivery_status_history`
  (append-only transitions with optional `rider_id`, `lat`, `lng`, `remarks`), `delivery_issues`, `cash_reconciliations`.
- New `deliveries` columns: `expires_at`, `reached_restaurant_at`, `reached_customer_at`, `pickup_otp` + expiry/verified,
  `delivery_otp` + expiry/verified, `failure_reason`, `proof_of_delivery_url`, `incentive`.

**Endpoints** (`biryanibox-backend/routes/riders.js`, mounted at `/api/riders`; delivery routes in `routes/deliveries.js`):

- `POST /api/riders/register` — public rider signup (full name, email, 10-digit mobile, password, vehicle type,
  registration number, licence number; optional DOB/address/pincode/bank/IFSC/UPI/document URLs). Creates `User` role
  `delivery`, `is_approved: false`, plus a `rider_profiles` row `status: pending`. 201, no token — login stays blocked with
  "awaiting owner approval" until the owner approves. Notifies owner/manager in-app. Duplicate email/phone → 409.
- `GET /api/riders/me` — rider account + `rider_profile` + effective `status` (rider role only).
- `GET /api/deliveries/dashboard-summary` — profile/availability, active delivery, available request count (expiry-aware),
  unread notifications, today/week/month `{deliveries, earnings (delivery_fee + incentive), distance_km}`, totals + skipped.
- `GET /api/deliveries/:id/history` — status history (owner/manager/waiter/chef any; rider only own deliveries).
- History rows are written on every transition: accept (`pending → assigned`, sets `accepted_at`), counter dispatch
  (remarks `dispatched at counter by …`), and status PATCH (`picked_up`, `in_transit`, `delivered`, `paid`, `failed` with
  optional `remarks` / `failure_reason` / `proof_of_delivery_url`). Delivery completion increments
  `rider_profiles.total_distance_km` when the row already exists.

**FCM push** (`services/push.js`, `firebase-admin` 14 modular API): reads the service account from
`FIREBASE_SERVICE_ACCOUNT` (JSON), `FIREBASE_SERVICE_ACCOUNT_PATH`, or `mobile app/firebase-service-account.json`.
`utils/notify.js` mirrors every notification row to FCM for recipients with `device_tokens` rows (chunked multicast,
high priority, dead-token pruning) and passes an optional FCM-only `data` deep-link (`event`, `order_id`, `delivery_id`).
Rider alerts already carry deep-link data: new delivery order, chef accepted (delivery request), cooked/counter-ready,
counter dispatch, plus accept/skip/dispatch in-app notices. **Without a service account every push is a logged no-op**
(`{ skipped: true, reason: 'not-configured' }`); the server prints `[Push] FCM mode: not configured` at startup.

**Verified:** `node --check` on all edited files, `prisma validate`, migration applied, and a 45-check live smoke test
(registration validation + happy path + duplicates + approval gate, `/riders/me`, dashboard buckets, accept → picked_up →
in_transit → delivered → paid → failed history, proof-of-delivery, distance increment, notify push no-op) passed; test
rows and notifications cleaned up.

**Still open for Step 3 output:**
- `mobile app/firebase-service-account.json` (Firebase Console → Project settings → Service accounts → Generate new private
  key for `erp-restaurant-ba932`) must be placed there or set as a Render env var before real phone push works.
- Deployment to Render requires a git push (not done — standing instruction is not to push code).
- Step 2 APK build (`flutter build apk --debug`) failed at `:app:mergeDebugNativeLibs` because the C: drive was full;
  free space / `flutter clean`, then rebuild.

---

## 12. Step 4 implementation progress (splash, login and registration)

### Backend (document uploads for rider registration)

- `config/supabase.js`: added `RIDER_DOCUMENT_BUCKET` (env `SUPABASE_RIDER_BUCKET`, default `rider-documents`) and
  `ensureRiderDocumentBucket()` — lazily creates a public Storage bucket (5 MB cap, JPG/PNG/WebP/PDF only).
- `routes/riders.js`: added public `POST /api/riders/upload-document` (multer memory storage, single field `file`, 5 MB
  limit, MIME filter). Optional `kind` (`profile`, `licence`, `id`, `rc`, `document`) is whitelisted and sanitised
  (anything else falls back to `document`); object path `"<kind>/<timestamp>-<12 hex>-<slug>.<ext>"`. Returns 201
  `{ success, data: { url, path, kind, size, mime } }`. Errors: 400 for missing/oversized/unsupported file, 503 when
  Storage is not configured, 502 on upload failure.
- **Verified live:** `node --check`, then a 20-check smoke test against the real `rider-documents` bucket (validation
  errors, PNG profile upload with slugged path, public URL HTTP 200 with matching bytes, PDF licence upload, path-traversal
  `kind` sanitised, test objects removed) — **20 passed, 0 failed**; bucket confirmed empty afterwards. Temp scripts deleted.

### Flutter app (`biryanibox-rider`)

- **Token storage / HTTP:** `core/services/token_store.dart` (`TokenStore` over `flutter_secure_storage`, key
  `biryanibox_rider_auth_token`, in-memory cache) and `core/services/api_client.dart` (Dio with 15 s connect / 20 s receive
  timeouts + `Authorization: Bearer <token>` interceptor). Added `image_picker ^1.2.4`; added `INTERNET` permission to
  `AndroidManifest.xml`.
- **Auth feature:** `features/auth/domain/rider_user.dart` (`RiderUser` + `RiderProfile` models),
  `data/auth_repository.dart` (`login` rejects non-rider roles before saving the token; `fetchMe`, `register`,
  `uploadDocument` multipart, `forgotPassword`, `logout`; Dio errors mapped to codes `network`, `unauthorized`,
  `pending_approval` (403 “awaiting owner approval”), `forbidden`, `conflict`, `validation`, `server`),
  `application/auth_controller.dart` (Riverpod `Notifier`: `restoreSession`, `login`, `logout`, `AuthStatus`
  unknown | authenticated | unauthenticated).
- **Splash:** `features/splash/presentation/splash_screen.dart` restores the session (minimum 1.2 s branded splash),
  routes to home if the token is still valid or login otherwise; invalid/expired token is cleared; errors show a retry card.
- **Login:** `features/auth/presentation/login_screen.dart` — email + password with show/hide, forgot-password dialog
  (`POST /auth/forgot-password`), warning banner for pending-approval accounts, in-app **Terms & Conditions** and
  **Privacy Policy** bottom sheets (`legal_sheets.dart`; no hosted legal page exists on the web frontend), and a link to
  registration.
- **Registration:** `register_screen.dart` — 3-step form (Personal → Vehicle & documents → Bank) with per-step form
  validation, vehicle-type dropdown, DOB / licence-expiry date pickers, optional profile photo, licence, ID proof and RC
  uploads via `image_picker` (`widgets/registration_uploads.dart`), conflict errors return to step 1. Submits to
  `POST /api/riders/register` and lands on `pending_approval_screen.dart` (awaiting owner approval, back to sign in).
- **Routing & shell:** `app/router.dart` adds `/login`, `/register`, `/register/pending` and a redirect guard driven by
  `AuthStatus` via `AuthRouterRefresh`; `app/app.dart` listens to auth state changes and refreshes the router. Profile tab
  (`features/profile/presentation/profile_screen.dart`) now shows real rider details and a confirmed Sign out that clears
  the token and returns to login. `AppTextField` gained `prefixText`, `textCapitalization`, `onTap`; theme gained
  `prefixStyle` (e.g. `+91 ` phone prefix).
- **Verified:** `flutter analyze` — no issues; `flutter test` — **8/8 passed** (tokens, splash routing, pending-approval
  banner, login + profile, 3-step registration with payload assertions, legal sheets, bottom-nav).

**Still open / notes:**
- Document picker uses `image_picker` (camera/gallery images); the backend also accepts PDFs if a file picker is added later.
- `mobile app/firebase-service-account.json` still missing (push stays a no-op).
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

---

## 13. Step 5 implementation progress (dashboard shell + notifications)

### Backend

- `routes/riders.js`: added `PATCH /api/riders/availability` (`protect`, `authorize('delivery')`) — body `{ is_online: boolean }`,
  validates the boolean (400 otherwise), upserts `rider_profiles` (seeded riders predate the table) and sets
  `last_online_at` when going online while preserving it when going offline. Returns
  `{ success, message, data: { user_id, is_online, last_online_at } }`.
- Announcements already reach riders as notifications via `routes/Announcements.js` (`staffRoles` excludes only
  `customer`), so no change was needed there; the existing `GET /api/deliveries/dashboard-summary` and notification
  endpoints provide everything else.
- **Verified live:** `node --check routes/riders.js` + a 22-check smoke test (auth/role/validation gates, upsert create,
  approved status, `/me` exposure, offline preserves `last_online_at`, second online refreshes it, existing row updated in
  place, cascade cleanup) — **22 passed, 0 failed**; temp script deleted.

### Flutter app (`biryanibox-rider`)

- **Dependencies / Android:** added `firebase_core 5.3.0`, `firebase_messaging 17.2.0`, `shared_preferences 2.5.6`;
  google-services plugin `4.6.0` wired in `android/settings.gradle.kts` + `android/app/build.gradle.kts`;
  `POST_NOTIFICATIONS` permission added to `AndroidManifest.xml`.
- **Core helpers:** `core/services/api_error_mapper.dart` (shared `mapDioError`, `asJsonMap`, `envelopeData`; auth
  repository refactored to use it) and `core/utils/formatters.dart` (`formatCurrency`, `formatDistance`, `timeAgo`,
  `greetingForHour`, `formatDateTime`).
- **Dashboard feature:** `features/dashboard/domain/dashboard_summary.dart` (summary, rider, earning buckets, totals,
  active delivery, payment label), `data/dashboard_repository.dart` (`GET /deliveries/dashboard-summary`,
  `PATCH /riders/availability`), `application/dashboard_controller.dart` (`load`, silent `refresh`, `setOnline` with
  rethrow/rollback; seeds the unread count into the notifications controller), and a live
  `presentation/dashboard_screen.dart` — greeting + rider name + initials avatar, bell with numeric unread badge, real
  online/offline switch, today's earnings / completed deliveries / pending requests / distance tiles, active-delivery card
  (or empty card with View requests), performance metrics (completed, computed acceptance, rating), pull-to-refresh,
  loading/error/retry states.
- **Notifications feature:** `domain/rider_notification.dart` (`RiderNotification`, `NotificationFeed`),
  `domain/notification_routing.dart` (delivery/dispatch/counter_ready → Orders, announcement → Notifications),
  `data/notifications_repository.dart` (fetch, mark read, mark all read, delete, register/unregister device token),
  `application/notifications_controller.dart` (load/refresh, `setUnreadCount`, optimistic mark-read/mark-all/delete with
  rollback), `application/notification_preferences.dart` (sound/vibration toggles in `SharedPreferences`), and
  `presentation/notifications_screen.dart` (history list, unread styling, mark-all-read, swipe-to-delete, tap deep link to
  Orders, alert-preferences bottom sheet, pull-to-refresh, empty/loading/error states).
- **Push (FCM):** `features/notifications/data/push_service.dart` (`PushMessage`, `PushService` abstraction,
  `FirebasePushService`, background handler, `pushServiceProvider`) and `application/push_coordinator.dart` — starts on
  sign-in (loads prefs, listens to foreground/opened/token streams, registers the FCM token, handles cold-start initial
  message), refreshes dashboard + notifications on every push, plays sound/vibration per preference and shows an in-app
  SnackBar with a **View** deep-link action, follows tapped pushes through `routeForNotification`, and stops on sign-out.
  `auth_controller.logout()` unregisters the device token before clearing the JWT. `main.dart` guards Firebase init + registers
  the background handler; `app/app.dart` owns the scaffold messenger key and starts/stops the coordinator on auth flips.
  `app/router.dart` adds `/notifications`.
- **Verified:** `flutter analyze` — no issues; `flutter test` — **16/16 passed** (previous 8 plus live dashboard rendering,
  online toggle persist/rollback, device token register/unregister, notification history + mark-all-read badge clear,
  notification tap → Orders, alert-preferences persistence, foreground push SnackBar + refresh + View deep link, opened push
  deep link).

**Still open / notes:**
- `flutter_local_notifications` was intentionally not added (avoids desugaring/Gradle changes on the nearly-full C: drive):
  foreground pushes surface as in-app SnackBar + `SystemSound`/`HapticFeedback` per preference, while background/terminated
  pushes are drawn by the OS from the FCM `notification` block.
- `firebase_messaging` 17.x deprecates `getToken()`/`onTokenRefresh` in favour of `register()`/`onRegistered` (FID). The
  backend stores FCM registration tokens, so the token API is kept (with scoped ignores) until the push relay migrates.
- `mobile app/firebase-service-account.json` still missing — the backend cannot send pushes until it is provided; the app
  still registers its FCM token and handles pushes when they arrive.
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

---

## 14. Step 6 implementation progress (delivery request management)

### Backend

- `prisma/schema.prisma` + migration: `deliveries.expired_at` timestamp and new `delivery_skips` table
  (`delivery_id`, `rider_id`, `reason` varchar(200), `skipped_at`, `@@unique([delivery_id, rider_id])`, cascade FKs).
- `utils/restaurant.js`: restaurant pickup config from env (`RESTAURANT_NAME`, `RESTAURANT_ADDRESS`, `RESTAURANT_PHONE`,
  `RESTAURANT_LAT`, `RESTAURANT_LNG`; defaults Biryani Box / Trenset Mall, Benz Circle, Vijayawada / 16.5077, 80.6356),
  haversine helper, request TTL from `DELIVERY_REQUEST_TTL_SECONDS` (default 180).
- `routes/deliveries.js`: request expiry enforced on the open-request filter (`expires_at` passed / `expired_at` set → no
  longer available); `expireStaleRequests`/`markExpired` stamp `expired_at` and write one `delivery_status_history` row
  (`request expired — not accepted within the request window`). `GET /available` returns `{ success, count, data, restaurant,
  server_time, request_ttl_seconds }` with every row decorated with `restaurant {name, address, phone, lat, lng}`,
  `pickup_distance_km` (haversine from query `lat`/`lng` or the rider's last GPS ping, else `null`), `delivery_distance_km`,
  `eta_mins` (fallback `max(1, ceil(km * 3 + 8))`), `payment {method, status, is_cod, is_prepaid, amount}` and
  `seconds_to_expiry`. `GET /my-active` returns `{ success, data: decorated | null }`; `GET /my-skipped` adds `skip_reason` +
  `skipped_at`; `GET /dashboard-summary` auto-expires and uses the same filters. `POST /:id/accept` re-checks the request
  atomically → `409 { code: 'already_accepted' }` or `400 { code: 'request_expired' }`, success returns the decorated row.
  `POST /:id/skip` upserts the reason into `delivery_skips` and notifies managers (`... Reason: <reason>.`).
  `PATCH /:id/dispatch` (no driver) refreshes the request window; `POST /` sets `expires_at`.
- `routes/orders.js`: order creation and chef accept (`start_cooking`) set/refresh `expires_at` and clear `expired_at` so a
  freshly chef-accepted order gets a full request window.
- **Verified live:** migration deployed to Supabase; a 44-check smoke test (decoration fields, auto-expire idempotency, accept
  guards 400/409, double-accept race 200 + 409, skip reason persisted + manager notification + `/my-skipped`, dispatch reopening
  a request, `POST` TTL, dashboard count matching `/available`) — **44 passed, 0 failed**; temp script deleted.

### Flutter app (`biryanibox-rider`)

- **Orders feature data:** `features/orders/domain/rider_delivery.dart` (`RiderDelivery`, `AvailableFeed`,
  `RestaurantInfo`, `DeliveryPayment` with COD/Prepaid label + heuristics), `data/orders_repository.dart`
  (`GET /deliveries/available`, `/my-active`, `/completed`, `/my-skipped`, `POST /:id/accept`, `POST /:id/skip`).
- **Controller:** `application/orders_controller.dart` — parallel fetch of the four lists with partial-failure tolerance
  (`load` shows loading/error, `refresh` silent), `tick()` driven by server `seconds_to_expiry` (drops expired cards),
  `accept` with busy guard + 409/400 removal and silent refresh, `skip` moving the request to Skipped with its reason and
  refreshing dashboard.
- **Orders screen:** `presentation/orders_screen.dart` — header with refresh, pill tab bar with counts
  (Available / Active / History / Skipped), pull-to-refresh, empty/loading/error states, 1 s countdown ticker + 15 s poll.
  Widgets: `widgets/request_card.dart` (order id, countdown badge, restaurant pickup, customer drop, pickup / delivery /
  ETA tiles, COD/Prepaid + amount, Accept / Reject), `widgets/delivery_cards.dart` (`ActiveDeliveryCard`,
  `HistoryDeliveryCard`, `SkippedDeliveryCard` with reason), `widgets/reject_reason_sheet.dart` (preset chips + optional
  200-char note). `core/utils/formatters.dart` gained `formatCountdown`.
- **Deep links / push:** `domain/notification_routing.dart` now builds `/orders?tab=available` and
  `/orders?tab=available&accept=<deliveryId>` (matches the web Rider Hub), maps `delivery_request` → auto-accept route and
  `new_delivery` / `dispatch` / `counter_ready` / type `delivery` → Orders, plus `isOrdersRoute`. `push_coordinator.dart`
  refreshes the orders controller on foreground and opened pushes and passes `deliveryId`; `notifications_screen.dart` uses
  `isOrdersRoute`. The Orders screen parses `tab` + `accept` from the route and auto-accepts that delivery once it appears
  in Available (one-shot per id).
- **Verified:** `flutter analyze` — no issues; `flutter test` — **23/23 passed** (previous 16 plus request card fields +
  countdown, accept → Active tab, reject sheet → reason stored on Skipped tab, countdown expiry removal, opened
  `delivery_request` push auto-accept once, seeded Active/History/Skipped rendering, already-accepted conflict message +
  card removal).

**Still open / notes:**
- Undecorated `/completed` history rows (`GET /deliveries/completed`) carry no `restaurant`/`payment` block; the history card
  only uses order number, address, delivered time, status and fee.
- `mobile app/firebase-service-account.json` still missing — push delivery remains a no-op until provided; deep links are
  wired and tested through the fake push service.
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

---

## 15. Step 7 implementation progress (pickup management)

### Backend (`biryanibox-backend/routes/deliveries.js`)

- **No schema change:** the existing `deliveries` pickup columns (`waiter_dispatched`, `dispatched_at`,
  `reached_restaurant_at`, `pickup_otp`, `pickup_otp_expires`, `pickup_otp_verified_at`, `picked_up_at`) and the
  `delivery_issues` table (`issue_type` in `missing_items|damaged_package|wrong_order|restaurant_delay|other`, `status`
  default `open` in `open|in_review|resolved|rejected`, optional `description`/`image_url`) were reused as-is.
- **Helpers:** `stripSecrets` / `staffSafe` remove `pickup_otp` and `delivery_otp` from every rider-role response (staff roles
  `owner`/`manager`/`waiter` may still read `pickup_otp` on `GET /` and `GET /:id`); the rider app never receives the plain
  code. `pickupReady` = `waiter_dispatched` OR order status `completed_cooking`/`dispatched`;
  `ensurePickupOtp(delivery, {force})` lazily/forcibly generates a 4-digit code (`crypto.randomInt(1000, 9999)`) with TTL
  from `PICKUP_OTP_TTL_MINUTES` (default **720 min**); `pickupOtpPayload` shapes the counter-facing payload.
- **New routes** (static routes registered before `/:id`):
  - `POST /:id/reached-restaurant` (delivery, own trip; idempotent; notifies owner/manager + counter waiters).
  - `GET /:id/pickup-otp` (waiter/manager/owner — counter screen displays the code, generates lazily when ready),
    `POST /:id/pickup-otp/regenerate` (staff, force new code).
  - `POST /:id/pickup-otp/verify` (delivery, own trip) → `400 invalid_pickup_otp` / `400 pickup_otp_expired`; a match stamps
    `pickup_otp_verified_at` and back-fills `waiter_dispatched`/`dispatched_at` when missing.
  - `GET /:id/issues` (rider own / staff) and `POST /:id/issues` (delivery, own trip, `201`, notifies owner/manager + counter).
  - `GET /issues` (staff queue with filters) and `PATCH /issues/:issueId` (owner/manager triage: status / note).
  - `PATCH /:id/status` with `status: 'picked_up'` is OTP-aware: accepts an inline `pickup_otp`, an already-verified OTP, or
    the legacy `waiter_dispatched` handover; otherwise `403` until the OTP is verified. Every pickup step still writes a
    `delivery_status_history` remark.
- **Verified live:** `node --check routes/deliveries.js` clean; a 54-check smoke test against the Supabase DB (mounted
  deliveries router only, avoiding server background jobs) — reached-restaurant idempotency + 403 for other riders, OTP gate
  before ready, 4-digit generation, staff-only access, regenerate, verify wrong/right/empty/other-rider/expired/already-
  verified, `PATCH picked_up` after verify / inline OTP / legacy `waiter_dispatched` / blocked pre-ready, issues CRUD + triage
  + queue + notifications, secret stripping on `GET /`, `GET /:id` and `dashboard-summary`, history remarks, and full cleanup
  of temp orders/deliveries/users/notifications — **54 passed, 0 failed**; temp script deleted.

### Flutter app (`biryanibox-rider`)

- **Dependencies:** `url_launcher 6.3.2` added (resolved offline, pulls platform packages) for external navigation / dial.
- **Data & state:** `features/orders/domain/rider_delivery.dart` gained `waiterDispatched`, `reachedRestaurantAt`,
  `pickupOtpVerifiedAt`, `pickedUpAt` + getters `isAssigned`, `hasReachedRestaurant`, `isPickupVerified`;
  `orders_repository.dart` gained `reachedRestaurant`, `verifyPickupOtp`, `confirmPickup`, `reportIssue` +
  `_deliveryFromEnvelope`; `orders_controller.dart` gained `applyActive(updated)` (guards id mismatch, refreshes dashboard);
  new `core/services/rider_launcher.dart` (`RiderLauncher` abstraction + `UrlRiderLauncher` using Google Maps directions and
  `tel:` links, `riderLauncherProvider`); new `features/pickup/domain/delivery_issue_type.dart` (4 issue types + report).
- **Pickup UI:** `features/pickup/presentation/pickup_screen.dart` — header with order number + status badge, 3-step progress
  card (reached restaurant / pickup OTP verified / package checked & picked up), restaurant card (name, address, order ID,
  contact, distance, pickup instructions, Navigate + Call restaurant), Mark reached restaurant (replaces itself with the
  arrival timestamp), 4-digit pickup OTP entry + Verify (inline error, success card), item list + "Package quantity checked"
  checkbox (enabled only after OTP verify or counter handover), Confirm pickup (enabled after OTP + package check; navigates
  to `/orders?tab=active`), completed-pickup card for already picked-up trips, and a Report an issue button for
  assigned/picked_up/in_transit trips. The plain OTP is never stored or shown by the app.
- **Issue sheet:** `features/pickup/presentation/widgets/issue_report_sheet.dart` — bottom sheet with the 4 issue-type tiles
  (Missing items, Damaged package, Incorrect order, Restaurant delay), optional 300-char note, Cancel / Report issue.
- **Routing & entry points:** `app/router.dart` adds `AppRoutes.pickup = '/pickup'` (`?id=<deliveryId>`); `ActiveDeliveryCard`
  gained optional `onOpenPickup` and an `Open pickup` / `View pickup` button (used by the Orders Active tab); the dashboard
  active-delivery card's "View delivery" now pushes the pickup screen. `core/widgets/app_text_field.dart` gained optional
  `maxLength` + `inputFormatters`.
- **Verified:** `flutter analyze` — no issues; `flutter test` — **27/27 passed** (previous 23 plus: pickup screen restaurant
  details + record arrival, OTP wrong → right → package check → confirm pickup landing on the Active tab, issue report sheet
  submit, dashboard "View delivery" → pickup screen).

**Still open / notes:**
- The web counter UI (`biryanibox-frontend`) does not display the pickup OTP yet; the backend counter endpoints
  (`GET /:id/pickup-otp`, regenerate) are live and the rider flow stays backward compatible with the existing
  `waiter_dispatched` handover until the web screen is added.
- `image_url` is accepted by `POST /:id/issues`, but the rider app has no photo attachment UI yet.
- `mobile app/firebase-service-account.json` still missing — push delivery remains a no-op until provided.
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

## 16. Step 8 implementation progress (delivery management)

### Backend (`biryanibox-backend/routes/deliveries.js`, `services/orderBooking.js`, Prisma)

- **Schema:** `Delivery.returnStatus String? @db.VarChar(30)` added (migration `20261221150000_delivery_handover`); the
  existing delivery columns (`reached_customer_at`, `delivery_otp`, `delivery_otp_expires`, `delivery_otp_verified_at`,
  `failure_reason`, `proof_of_delivery_url`) and `User.delivery_count` were reused.
- **Helpers:** `ensureDeliveryOtp(delivery, {force})` generates a 4-digit code (TTL `DELIVERY_OTP_TTL_MINUTES`, default 720)
  and `resendWaitSeconds(id)` throttles resends (`DELIVERY_OTP_RESEND_SECONDS`, default 20, in-memory `otpResendAt` per
  delivery); `whatsappDeliveryOtp(row)` loads the full order + items and calls `orderBooking.sendDeliveryOtpToCustomer`;
  `uploadProof` (multer memory, 5 MB, JPG/PNG/WebP) stores into the `rider-documents` Supabase bucket;
  `isValidHttpUrl` validates proof URLs; `OUT_FOR_DELIVERY = ['picked_up','in_transit']`.
- **New routes** (static routes before `/:id`):
  - `POST /:id/reached-customer` (delivery, own trip; idempotent; `picked_up` → `in_transit`; mints the delivery OTP when
    needed and sends it on WhatsApp; `400` before pickup or after failure).
  - `POST /:id/delivery-otp/verify` (delivery, own trip) → stamps `delivery_otp_verified_at`; wrong/expired/empty codes
    return `400` (`invalid_delivery_otp`, `delivery_otp_expired`, `delivery_otp_missing`); repeat verify is idempotent.
  - `POST /:id/delivery-otp/resend` (delivery) → throttled (`429` with `retry_after`), re-sends the OTP on WhatsApp.
  - `GET /:id/delivery-otp` + `POST /:id/delivery-otp/regenerate` (staff only, for the web/ERP view).
  - `POST /:id/proof-of-delivery` (delivery, own trip, multipart field `file`, `201` `{delivery_id, url,
    proof_of_delivery_url, path, size, mime}`; `503` when storage is unconfigured; persists `proof_of_delivery_url`).
  - `POST /:id/returned` (delivery/waiter/manager/owner) → requires `failed` + `return_initiated`; sets
    `return_status: 'returned'` (idempotent).
  - `PATCH /:id/status` rewritten: `RIDER_FLOW` (`assigned→picked_up→in_transit→delivered→paid`, `failed` from
    `assigned|picked_up|in_transit`) and `STAFF_FLOW` (also allows `pending` starts / staff overrides); invalid transitions
    → `400 invalid_transition`; same-status calls are idempotent. `delivered` requires a verified delivery OTP
    (`delivery_otp_verified_at` or inline `delivery_otp`) — otherwise riders get `403 delivery_otp_required` / `400
    delivery_otp_missing|expired|invalid_delivery_otp`; staff may still complete without OTP. `delivered` accepts an optional
    http(s) `proof_of_delivery_url` (≤500 chars), stamps `delivered_at` + `reached_customer_at`, increments
    `User.delivery_count` and rider `total_distance_km`, syncs the order (`dispatched`/`delivered`/`paid`). `failed` requires
    a `failure_reason` for riders and sets `return_status: 'return_initiated'` when the parcel was already picked up. Every
    transition writes `delivery_status_history`; failed deliveries notify owner/manager/counter; picked_up / in_transit /
    delivered send the WhatsApp messages via `orderBooking` (`sendOrderStartedToCustomer` now includes the delivery OTP
    line, `sendDeliveryOtpToCustomer`, `sendThankYouToCustomer`). `GET /:id` order select enriched with
    `payment_method`, `payment_status`, `delivery_notes`, `knock_bell`, `order_type`, `items`.
- **Verified live:** `node --check routes/deliveries.js` + `services/orderBooking.js` clean; a 68-check smoke test against
  the Supabase DB + storage (users/orders/deliveries created, JWT signed with `JWT_SECRET`, deliveries router mounted on
  port 0) — `GET /:id` enrichment + secret stripping, pickup minting the delivery OTP, transition validation, 403 for other
  riders, OTP required/missing/expired/invalid, reached-customer idempotency + guards, verify + repeat, proof upload
  (type/ownership/URL persistence/bogus URL rejected), delivered (delivery_count + order sync + history), paid, failed
  (reason required, `return_initiated` after pickup) + returned, staff override + regenerate, proof route without multipart
  `400` — **68 passed, 0 failed**; uploaded proof object and temp rows cleaned up; temp script deleted.

### Flutter app (`biryanibox-rider`)

- **Data & state:** `features/orders/domain/rider_delivery.dart` gained `reachedCustomerAt`, `deliveryOtpVerifiedAt`,
  `proofOfDeliveryUrl`, `failureReason`, `returnStatus` + getters `isPickedUp`, `isOutForDelivery`, `hasReachedCustomer`,
  `isDeliveryVerified`, `isDelivered`, `isPaid`, `isFailed`, `isReturned`, `needsReturn`; `orders_repository.dart` gained
  `reachedCustomer`, `verifyDeliveryOtp`, `resendDeliveryOtp`, `confirmDelivery`, `markPaid`, `failDelivery`, `markReturned`,
  `uploadProofOfDelivery` + `_proofMediaTypeFor`; `orders_controller.dart` gained `clearActive()` (clears the cached trip
  once paid/failed, refreshes orders + dashboard).
- **Delivery UI:** new `core/services/proof_photo_picker.dart` (`ProofPhotoPicker` abstraction + camera picker,
  `proofPhotoPickerProvider`); `features/delivery/domain/delivery_failure_reason.dart` (5 reasons + report);
  `features/delivery/presentation/widgets/delivery_failure_sheet.dart` (reason tiles + optional note + Cancel / Report failed
  delivery); `features/delivery/presentation/delivery_screen.dart` — header + status badge, 4-step progress card, customer
  card (name, phone, order ID, address, instructions, items, payment, distance/ETA, Navigate + Call customer), then by
  state: out-for-delivery → Mark reached customer → 4-digit delivery OTP verify + Resend OTP → optional proof photo upload →
  Confirm delivery (disabled until OTP verified) → Delivery failed; delivered → payment section (Mark as paid & complete /
  Complete delivery); failed → reason + Mark returned to restaurant → Back to orders; assigned → Open pickup steps;
  paid → trip complete + Back to orders. Plain OTP never stored or shown; failed/returned rows are kept locally because
  `/my-active` drops them.
- **Routing & entry points:** `AppRoutes.delivery = '/delivery'` (`?id=<deliveryId>`) in `app/router.dart`; pickup confirm
  now lands on the delivery screen and the completed-pickup card links there; `ActiveDeliveryCard` gained `onOpenDelivery`
  with an `Open delivery` / `View delivery` button on non-assigned trips (Orders Active tab); the dashboard active-delivery
  "View delivery" opens pickup when `assigned`, otherwise the delivery screen.
- **Verified:** `flutter analyze` — no issues; `flutter test` — **31/31 passed** (previous 27 plus: dashboard active delivery
  → delivery screen after pickup, delivery screen customer details + Navigate/Call + record arrival + OTP/confirm gate,
  OTP wrong → resend → verify → proof upload → confirm → mark paid → Orders Active tab, failure sheet reason + note →
  failed delivery → Mark returned to restaurant).

### Web Rider Hub (`biryanibox-frontend`)

- `src/services/api.js` `deliveryAPI.updateStatus(id, status, location = '', extra = {})` spreads extra body fields.
- `src/pages/DeliveryDashboard.jsx` `handleDeliver` prompts for the customer's delivery OTP and sends
  `{ delivery_otp }` (aborts when cancelled) so web riders satisfy the new backend gate.
- **Verified:** `npm run build` (vite) clean.

**Still open / notes:**
- The web Rider Hub does not expose reached-customer, proof-photo upload, failed-delivery or return actions yet; it stays
  backward compatible via the OTP prompt (staff roles still bypass the OTP gate server-side).
- Delivery OTP WhatsApp delivery depends on Meta templates / the 24-hour window (`DELIVERY_OTP_WA_TEMPLATE`, defaults
  `delivery_otp`, `order_delivery_otp`, `delivery_verification`); when no template is approved outside the window the OTP
  is still readable by staff through `GET /:id/delivery-otp`.
- `mobile app/firebase-service-account.json` still missing — push delivery remains a no-op until provided.
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

## 17. Step 9 implementation progress (earnings, support tickets & SOS)

### Backend (`biryanibox-backend`, Prisma, `routes/deliveries.js`, `routes/support.js`)

- **Schema (additive migration `20261221170000_step9_earnings_support`):** `Delivery.bonus Decimal? @db.Decimal(10, 2)`
  (incentive already existed); new `SupportTicket` model (`support_tickets`: rider, optional delivery/order links, category
  `delivery_issue|restaurant_issue|payment|account|app|other`, subject, description, priority `low|normal|high|urgent`,
  status `open|in_review|resolved|closed`, reply/replied_by/replied_at/resolved_at) and new `SosAlert` model (`sos_alerts`:
  rider, optional delivery/order links, lat/lng/address/message, status `open|acknowledged|resolved|false_alarm`,
  acknowledged_by/at, resolved_by/at, resolution_note). Applied with `prisma migrate deploy` + `prisma generate`.
- **Earnings routes** (static, before `/:id`):
  - `GET /api/deliveries/earnings` (delivery) — rider's own breakdown for `today|week|month|all` (deliveries, delivery
    charges, incentives, bonuses, total earnings, cash collected, online payments, distance), 7-day daily series, cash
    settlement position (collected / submitted / pending, last settlement, handover history) and per-delivery payment
    history with settlement status.
  - `GET /api/deliveries/earnings/report` (owner/manager) — per-rider earnings report for a period.
  - `PATCH /api/deliveries/:id/earnings` (owner/manager) — adjusts `incentive` / `bonus` (validated 0–10000), writes an
    audit entry and notifies the rider.
- **Support routes** (`routes/support.js`, mounted at `/api/support` in `server.js`):
  - `GET /overview` (delivery) — manager contact, restaurant phone, FAQ list, recent tickets, active SOS and open-ticket
    count in one payload for the app home.
  - `GET /tickets` (rider: own tickets; owner/manager/waiter: triage queue) and `POST /tickets` (delivery; category,
    subject, description, optional `delivery_id`; auto-links the rider's active trip when omitted).
  - `PATCH /tickets/:ticketId` (owner/manager) — status transitions + manager reply, notifies the rider.
  - `POST /sos` (delivery) — raises an emergency alert (optional lat/lng/address/message/delivery_id; auto-links the
    active delivery), notifies owner/manager/counter via in-app notifications + WhatsApp (unless `SOS_WHATSAPP_ALERTS=false`)
    and is idempotent while an alert is already open (`already_active`).
  - `GET /sos` (owner/manager/waiter) and `PATCH /sos/:sosId` (owner/manager; `acknowledged|resolved|false_alarm`).
- **Verified live:** `node --check` on the backend entry + changed routes clean; Prisma migration deployed and client
  generated; an 80-check smoke test against the Supabase DB (rider earnings breakdown for today/week/month/all, incentive
  and bonus adjustment + rider notification, manager earnings report, support overview, ticket create/list/update with
  reply, SOS create/idempotent re-send/staff list/acknowledge/resolve, role guards) — **80 passed, 0 failed**; temp rows
  cleaned up and the temp smoke script deleted.

### Flutter app (`biryanibox-rider`)

- **Earnings feature** (`features/earnings/`): `domain/rider_earnings.dart` (`EarningsSummary`, `EarningsPeriod`,
  `EarningsDay`, `EarningsSettlement`, `SettlementEntry`, `PaymentHistoryItem`), `data/earnings_repository.dart`
  (`GET /deliveries/earnings`), `application/earnings_controller.dart` (`Notifier` with load/refresh), and
  `presentation/earnings_screen.dart` replacing the placeholder: today's earnings hero card, week / month / all-time totals,
  7-day bar chart, period selector (Today / Week / Month / All) driving a breakdown card (charges, incentives, bonuses,
  total, cash collected, online payments, deliveries), cash settlement card (pending handover + handover history) and
  payment history cards with order number, method, order total, rider earning and settlement badge; pull-to-refresh plus
  loading / error-with-retry states.
- **Support & SOS feature** (`features/support/`): `domain/support_models.dart` (`SupportCategory`, `SupportFaqItem`,
  `ManagerContact`, `SupportTicket`, `SosAlert`, `SosResult`, `SupportOverview`, `defaultSupportFaq` fallback),
  `data/support_repository.dart` (overview, create ticket, trigger SOS), `application/support_controller.dart` (load,
  silent refresh, `submitTicket` prepending to history, `sendSos` updating the active alert), and
  `presentation/support_screen.dart`: Emergency SOS card with an `AlertDialog` confirmation step and optional note before
  sending (cancel does nothing; active alert box shows status + acknowledgement), Contact manager card (name, role, call
  button via `RiderLauncher`, link to customer contact on the Orders tab), Report an issue tiles (delivery / restaurant /
  other) opening a bottom-sheet form (category chips, subject + description validation, error handling), Support history
  cards with status badge and manager reply, and a FAQ `ExpansionTile` list.
- **Routing & entry points:** `app/router.dart` adds `AppRoutes.support = '/support'` → `SupportScreen`; the Profile
  screen gains a `Help & support` tile (grouped with Design system preview) that pushes it.
- **Tests:** `test/widget_test.dart` gained fakes (`_FakeEarningsRepository`, `_FakeSupportRepository`) and 5 widget
  tests — earnings dashboard (period totals, default breakdown, period switch to week, settlement, payment history cards),
  earnings error + retry, support manager call + FAQ expand + ticket submission appearing in history, SOS confirmation
  flow (cancel sends nothing, confirm sends the note and shows the active alert), support load error + retry.
- **Verified:** `flutter analyze` — no issues; `flutter test` — **36/36 passed** (previous 31 plus the 5 Step 9 tests).

**Still open / notes:**
- The Step 9 earnings report, incentive/bonus adjustment and staff support/SOS triage endpoints are API-only for now; the
  web ERP has no screens for them yet.
- The rider app's SOS button sends the optional note and lets the backend attach the active delivery; one-tap GPS location
  capture is not wired on the rider app side yet.
- `mobile app/firebase-service-account.json` still missing — push delivery remains a no-op until provided.
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

## 18. Step 10 implementation progress (shifts, cash reconciliation & performance)

### Backend (`biryanibox-backend`, Prisma, `routes/shifts.js`, `routes/reconciliation.js`, `routes/deliveries.js`)

- **Schema (additive migration `20261221180000_step10_shift_break`):** `ShiftLog.break_started_at DateTime?` and
  `ShiftLog.break_minutes Int @default(0)`. Applied with `prisma migrate deploy` + `prisma generate`.
- **Shift routes** (`routes/shifts.js`):
  - `GET /api/shifts/summary` (delivery) — active shift with live break state, today/week/month/all buckets (shifts,
    working minutes excluding breaks, break minutes, total minutes), recent shift history and server time.
  - `POST /api/shifts/break/start` and `POST /api/shifts/break/end` — idempotent break control; ending a break folds the
    elapsed minutes into `break_minutes` and clears `break_started_at`.
  - `PATCH /api/shifts/:id/checkout` and `POST /api/shifts/checkout` now fold any ongoing break into `break_minutes` and
    clear `break_started_at`.
- **Cash reconciliation routes** (`routes/reconciliation.js`, mounted at `/api/reconciliation` in `server.js`):
  - `GET /summary` (delivery) — cash collected, submitted, pending and unsettled amounts, unsettled COD deliveries,
    pending handover count, last handover time and full handover history.
  - `POST /` (delivery) — validates `submitted_amount` (0–1000000), sweeps all unsettled COD deliveries into one
    `CashReconciliation` row (`collected_amount`, `submitted_amount`, `difference`, `pending`), notifies owner/manager and
    returns 201.
  - `GET /` (owner/manager) — handover queue with optional `status` / `rider_id` filters and rider details.
  - `PATCH /:id/verify` (owner/manager) — `verified|mismatch` with optional notes, stamps `reconciled_by/at` and notifies
    the rider.
- **Performance routes** (`routes/deliveries.js`):
  - `GET /api/deliveries/performance` (delivery) — completed/failed deliveries and average delivery time per
    today/week/month/all, accepted deliveries, rejected requests (`DeliverySkip`), acceptance rate, customer rating and
    30-day attendance (shifts, days worked, working/break minutes, attendance rate).
  - `GET /api/deliveries/performance/report` (owner/manager) — per-rider rows sorted by completed deliveries.
- **Verified live:** `node --check` clean; migration deployed + Prisma client generated; a 36-check smoke test against the
  Supabase DB (shift summary, start/break/end + checkout break folding, reconciliation summary/create/list/verify +
  notifications, rider performance, staff report, role guards) — **36 passed, 0 failed**; temp rows cleaned up and the
  temp smoke script deleted.

### Flutter app (`biryanibox-rider`)

- **Shifts feature** (`features/shifts/`): `domain/rider_shift.dart` (`RiderShift`, `ShiftTotals`, `ShiftSummary`),
  `data/shifts_repository.dart` (`GET /shifts/summary`, check-in/out, break start/end), `application/shifts_controller.dart`
  (load, silent refresh, mutating actions with refetch + action error) and `presentation/shifts_screen.dart` ('My shift'):
  active shift card (start/end shift, take/resume break, live working/break/total minutes), Today/Week/Month/All totals
  selector and shift history cards; pull-to-refresh plus loading/error-with-retry states.
- **Performance feature** (`features/performance/`): `domain/rider_performance.dart` (`PerformanceBucket`,
  `PerformanceAttendance`, `RiderPerformance`), `data/performance_repository.dart` (`GET /deliveries/performance`),
  `application/performance_controller.dart` and `presentation/performance_screen.dart`: customer-rating hero card, overview
  (completed, failed, acceptance rate, average delivery time, accepted/rejected requests), period breakdown selector and
  30-day attendance card; pull-to-refresh plus loading/error-with-retry states.
- **Cash handover in Earnings** (`features/earnings/`): `ReconciliationSummary` in `domain/rider_earnings.dart`;
  `data/earnings_repository.dart` gains `fetchReconciliation` (`GET /reconciliation/summary`) and `submitHandover`
  (`POST /reconciliation`); `application/earnings_controller.dart` tracks `reconciliation`, `isSubmittingHandover` and
  `handoverError`, refreshes earnings + reconciliation after submit, and never lets a reconciliation failure block the
  earnings dashboard; `presentation/earnings_screen.dart` settlement card gains a `Hand over cash` button (when unsettled
  or pending cash exists) opening a `_CashHandoverSheet` with prefilled amount, optional notes (300 chars), local
  validation, API error display and success snackbar.
- **Routing & entry points:** `app/router.dart` adds `AppRoutes.shifts = '/shifts'` and `AppRoutes.performance =
  '/performance'`; the Profile screen adds a Work card with `My shifts` and `Performance` tiles (profile body is now a
  `SingleChildScrollView` + `Column` so every tile stays built); the dashboard Performance card is tappable and pushes
  `/performance`.
- **Tests:** `test/widget_test.dart` adds `_FakeShiftsRepository`, `_FakePerformanceRepository`, reconciliation/handover
  overrides on `_FakeEarningsRepository` and 4 widget tests — shifts start/break/resume/end flow with API error surfacing,
  period totals and history; performance metrics, period switch and attendance; performance load error + retry; cash
  handover sheet prefill, local validation, submitted amount/notes, sheet close and snackbar. The profile test also checks
  the new work tiles.
- **Verified:** `flutter analyze` — no issues; `flutter test` — **40/40 passed** (previous 36 plus the 4 Step 10 tests).

**Still open / notes:**
- Module 13.1 multi-order batching and 13.2 smart assignment remain deferred per the step plan.
- Staff performance report, cash handover queue and verification are API-only for now; the web ERP has no screens for them
  yet.
- Shifts and Performance are reached from Profile (Performance also from the dashboard card); they are not separate
  bottom-nav tabs.
- `mobile app/firebase-service-account.json` still missing — push delivery remains a no-op until provided.
- Step 2 APK rebuild still pending (C: drive space); code not pushed (standing instruction).

