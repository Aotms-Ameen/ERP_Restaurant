# WhatsApp Automation — Port & Integration README

**Source reference:** `whatsappaotms/` (NestJS + Next.js, the complete working product)
**Target:** `biryanibox-backend/` + `biryanibox-frontend/`, inside the existing **Automation → WhatsApp Automation** tab that owners and managers already see
**Deliverable of this document:** a decision-complete plan. No code is written here.

---

## 1. Goal

Make the BiryaniBox WhatsApp Automation module actually *work* end to end:

1. An owner or manager opens **Dashboard → Automation → WhatsApp Automation → WhatsApp**.
2. They paste the **six Meta connection values** (the same values the reference product asks for).
3. The API **verifies every value against Meta before storing anything**, and returns a per-field verdict.
4. The screen shows the **callback URL + generated verify token** to paste into Meta, then waits until Meta's handshake proves delivery.
5. From then on, inbound WhatsApp messages land in the **Inbox**, the **Chat bot / AI Assistant** replies automatically, **templates and campaigns** send, and **delivery/read receipts** update the message rows.

The single most important outcome: **an inbound message from a real phone reaches the inbox and gets an automatic reply.** Everything else in this document serves that.

---

## 2. Reference implementation — what is in `whatsappaotms/`

| Concern | File | What it defines |
|---|---|---|
| Connection form fields + verdict shapes | `Backend/src/whatsapp/dto/connect-whatsapp.dto.ts` | The 6 credential fields and their validation rules |
| Connect orchestration, 8 checks | `Backend/src/whatsapp/whatsapp.service.ts` (`connect`, `status`, `recheck`) | Verify-then-store, per-check `ok`/`failed`/`skipped`, default-account promotion, status TTL cache |
| Graph client | `Backend/src/whatsapp/meta-graph.ts` (`getPhoneNumber`, `getBusinessAccount`, `subscribeApp`) | The exact Graph reads and the `subscribed_apps` call |
| Routes | `Backend/src/whatsapp/whatsapp.controller.ts` | `connect`, `connection`, `connection/sync`, `verify-token/rotate`, `status`, `check`, `profile`, `qr-codes`, `disconnect` |
| Webhook | `Backend/src/whatsapp/whatsapp-webhook.controller.ts` + `whatsapp-webhook.service.ts` | GET handshake + HMAC POST over the raw body, attempt trace |
| Data model | `Backend/prisma/schema.prisma` → `WhatsAppAccount`, `WebhookAttempt` | Every stored field, sealing of the three secrets |
| Env contract | `Backend/.env.example` | `WHATSAPP_ENCRYPTION_KEY`, `WHATSAPP_WEBHOOK_PUBLIC_URL`, `WHATSAPP_STATUS_TTL_MS`, `META_*` |
| UI | `frontend/src/features/whatsapp/components/*` | Staged wizard: Details → Webhook → Waiting → Live → Error |

---

## 3. Current state in BiryaniBox

Already built and working (do **not** rebuild these):

| Layer | Path | State |
|---|---|---|
| Backend module | `biryanibox-backend/routes/whatsappAutomation.js` (1261 lines) | Overview, account, profile, settings, AI test, templates, campaigns + send, bots, contacts, inbox, replies, AI reply, analytics, team |
| Graph + AI service | `biryanibox-backend/services/whatsappService.js` | `graphRequest`, `verifyAccount`, `sendText`, `sendTemplate`, `pushProfile`, `aiReply`, `matchBot` |
| Secret sealing | `biryanibox-backend/utils/secretBox.js` | AES-256-GCM `seal` / `open` for the app secret |
| Webhook | same route file, lines ~74–371 | GET handshake, POST HMAC check, inbound storage, receipts, auto-reply |
| Raw body mount | `biryanibox-backend/server.js` line 52 | `/api/whatsapp-automation/webhook` before `express.json` |
| Data model | `biryanibox-backend/prisma/schema.prisma` lines 1109–1302 | `WhatsAppAccount`, `Profile`, `Settings`, `Contact`, `Conversation`, `Message`, `Template`, `Campaign`, `Bot`, `TeamMember` |
| UI | `biryanibox-frontend/src/components/whatsapp/` (`WhatsAppAutomation.jsx`, `panes-inbox.jsx`, `panes-engagement.jsx`, `ui.jsx`) | 10 sub-tabs, connection pane, inbox, campaigns, templates, bots, AI, analytics, team |
| Client API | `biryanibox-frontend/src/services/api.js` → `whatsappAutomationAPI` | Every endpoint above |
| Nav entry | `biryanibox-frontend/src/pages/Dashboard.jsx` line 102 | `automation` tab, roles `owner`, `manager` |

So the module is **a partial port that cannot currently complete a connection reliably**: credentials are saved *before* they are verified, the app is never subscribed to the WABA, and the UI cannot tell "saved" from "actually receiving".

---

## 4. The six connection fields (authoritative field map)

These are the fields to take from the reference product. Order matters — it is the order the operator reads them off the Meta console.

| # | Reference field | Where it comes from in Meta | BiryaniBox column | Today |
|---|---|---|---|---|
| 1 | `accessToken` | Business settings → Users → **System users** → Generate token (`whatsapp_business_messaging` + `whatsapp_business_management`) | `access_token` | Exists — **stored in plaintext** |
| 2 | `phoneNumberId` | WhatsApp Manager → **Phone numbers** → numeric ID under the display number (not the phone number) | `phone_number_id` | Exists (nullable, not unique) |
| 3 | `appId` *(optional)* | App settings → Basic → **App ID** | `meta_app_id` | Exists |
| 4 | `appSecret` | App settings → Basic → **App secret** → Show | `app_secret_cipher` | Exists — sealed, good |
| 5 | `graphVersion` | Version printed at the top of Meta's Cloud API docs, e.g. `v23.0` | — | **MISSING** (only env `META_GRAPH_VERSION`) |
| 6 | `businessAccountId` | Business settings → Accounts → **WhatsApp accounts** → WABA ID | `waba_id` | Exists |
| 7 | `verifyToken` *(not user input)* | Generated by the platform; pasted **into** Meta's Webhooks panel | `verify_token` | Exists but **operator-invented, plaintext, no rotation** |

Validation rules to carry over (server-side is authoritative; the browser mirrors them for instant feedback):

| Field | Rule |
|---|---|
| Access token | trimmed, length 20–2048, must not be empty |
| Phone number ID | digits only, 5–25 |
| App ID | optional; when present digits only, 6–25 |
| App secret | 16–128 chars of `A-Z a-z 0-9 _ -` (widen BiryaniBox's current strict 32-hex rule, which rejects valid secrets) |
| Graph version | `v` + 1–2 digits + `.` + 1 digit |
| WABA ID | digits only, 5–25 |

---

## 5. Gap analysis (what must change and why)

### A. Credential storage

| Gap | Impact | Fix |
|---|---|---|
| Access token stored in plaintext | A database read leaks a working business token | Seal it with `secretBox` into a new `access_token_cipher`; keep a `token_hint` (last 4) for the UI |
| Verify token stored in plaintext and invented by staff | A typo silently breaks the handshake; the value is a shared secret sitting readable | Generate it server-side (`wa_` + 32 hex), seal it, expose the plaintext **only** in the webhook panel; add rotation |
| App secret requires exactly 32 hex | Rejects legitimately formatted secrets before Meta is asked | Align to the 16–128 character rule |
| No `graph_version` column | A version bump changes behaviour for every account at once; the reference keeps it per connection | Add `graph_version` with default `v23.0` |

### B. Verification flow

| Gap | Impact | Fix |
|---|---|---|
| `PUT /account` persists whatever was typed, then a separate `POST /account/verify` checks it | Unverified/broken credentials sit in the DB; every webhook then fails with no explanation | Add `POST /account/connect`: verify against Graph first, write only on success, return `{ ok, summary, checks[] }` |
| `verifyAccount` is a single Graph read | A failure says "Meta rejected the call" without naming the field | Reproduce the 8-check breakdown (see §7) |
| **The app is never subscribed to the WABA** | The callback URL verifies, yet **zero messages arrive** — the classic silent failure | Call `POST /{version}/{wabaId}/subscribed_apps` during connect and expose a re-subscribe action |
| Binary success/failure | Operator cannot tell a wrong token from a wrong phone id | Per-check `state` = `ok` / `failed` / `skipped` with a one-sentence `detail` |

### C. Webhook proof

| Gap | Impact | Fix |
|---|---|---|
| Handshake stamps only `verified_at` | No way to distinguish "Meta accepted the URL" from "Meta is delivering events" | Add `webhook_verified_at`, `last_event_at`, `event_count`; derive a `stage` for the UI |
| Handshake compares against stored token / env vars | Cannot tell "Meta holds an old token" from "Meta never called" | Add `WebhookAttempt` trace (mode, last-4 token hint, matched account, IP), pruned after 7 days — optional but strongly recommended |
| Nothing re-checks the token | A revoked/expired token looks healthy forever | Add `GET /status` (TTL-cached, `WHATSAPP_STATUS_TTL_MS`) and `POST /check` (forced), plus `token_expires_at` |

### D. Automation send path

| Gap | Impact | Fix |
|---|---|---|
| Auto-reply sends free-form text unconditionally | Meta accepts free-form text only within 24 h of the customer's last message; outside that every send fails | Apply the 24-hour rule in the reply engine; outside the window send an approved template or record a "needs template" note |
| Template rows are local drafts only | Sending a template that was never approved in WhatsApp Manager fails at Meta | Keep the local library, but state in the UI that the template must exist and be approved in Meta with a matching name + language |
| Inbound rows keyed on `meta_id` non-unique | A duplicate delivery doubles the conversation | Upsert/dedupe inbound by `meta_id` |
| `getAccount()` picks `findFirst()` | Fine for one restaurant; becomes ambiguous with a second number | Keep singleton, but make `phone_number_id` unique so a second row cannot wear the same identity |

---

## 6. Target design

### 6.1 Data model changes — `WhatsAppAccount`

Additive only; nothing is dropped in the first migration.

| New column | Type | Purpose |
|---|---|---|
| `graph_version` | text, default `v23.0` | Per-connection Graph version |
| `access_token_cipher` | text, nullable | Sealed access token |
| `verify_token_cipher` | text, nullable | Sealed, platform-generated verify token |
| `webhook_verified_at` | timestamp, nullable | Stamped by Meta's GET handshake |
| `last_event_at` | timestamp, nullable | Last authentic POST delivery |
| `event_count` | int, default 0 | Delivery proof for the UI |
| `last_check_at` | timestamp, nullable | TTL marker for the status re-check |
| `token_expires_at` | timestamp, nullable | When Meta said the business token lapses |
| `failure_reason` | text, nullable | Human sentence shown on the error stage |

Keep and continue using: `phone_number_id` (make unique), `waba_id`, `meta_app_id`, `app_secret_cipher`, `business_name`, `display_phone_number`, `verified_name`, `quality_rating`, `status`, `last_error`, `verified_at`.

Status vocabulary — **keep `disconnected` / `pending` / `connected` / `error`** (the UI's `Status` tone map in `ui.jsx` already understands these). Do **not** adopt the reference's `VERIFIED/FAILED/DISCONNECTED` enum; expose the richer vocabulary as a *derived* `stage` in API responses instead.

Derived `stage` (computed, never stored):

| Stage | Condition | Screen shows |
|---|---|---|
| `details` | no account row with credentials | Credentials form |
| `webhook` | credentials verified, `webhook_verified_at` null | Callback URL + verify token + steps |
| `waiting` | operator pressed "I have saved it", still no handshake | Poller, "Meta has not called yet" |
| `live` | `webhook_verified_at` set (or `event_count > 0`) | Live facts: number, quality, last event, token expiry |
| `error` | `status = error` / `failure_reason` set | Error panel + "Check again" |

Optional (`WebhookAttempt` model): `at`, `mode`, `token_hint` (last 4 only), `matched_account_id`, `ip`, index on `at`, 7-day prune. Implement only if handshake debugging is needed in the field.

### 6.2 Service layer — `biryanibox-backend/services/whatsappService.js`

| Addition | Behaviour |
|---|---|
| `graphRequest` accepts a per-account version | Falls back to `META_GRAPH_VERSION` then `v23.0` |
| `getPhoneNumber(version, id, token)` | `GET {version}/{phoneNumberId}` fields `id, display_phone_number, verified_name, quality_rating, platform_type` |
| `getBusinessAccount(version, id, token)` | `GET {version}/{wabaId}` fields `name, verification_status, currency` |
| `subscribeApp(version, wabaId, token)` | `POST {version}/{wabaId}/subscribed_apps` — **the automation enabler** |
| `runChecks(input)` | Runs the 8 checks in the reference order, classifying each Graph refusal onto the field that caused it (see §7) |
| `blame(error, version, node)` | Maps Meta codes: 190/102/463 → token, 100 quoting the node → that node, unknown version → graph version, network/timeout → transport |
| `generateVerifyToken()` | `wa_` + 32 hex random characters |
| `seal` / `open` for access + verify tokens | Reuses `utils/secretBox.js`; a failure to open means the encryption key rotated → "reconnect" |
| `status(account, { force })` | Returns `{ state, reason, number }` with the TTL cache |
| `recheck(account)` | Re-reads the number from Graph; a transport failure must **not** mark credentials dead |
| `tokenExpiryFrom(payload)` | Reads the expiry Meta reports at connect time; null means never-expiring or unknown |

### 6.3 API surface — `biryanibox-backend/routes/whatsappAutomation.js`

Base path stays `/api/whatsapp-automation`. All admin routes keep `[protect, authorize('owner','manager')]`.

| Method | Path | Purpose | Replaces |
|---|---|---|---|
| `POST` | `/account/connect` | Verify-then-store; returns `{ ok, summary, checks[], account }` | `PUT /account` + `POST /account/verify` (keep both, deprecated, for one release) |
| `GET` | `/connection` | `{ account, stage, callback_url }` — the single read the wizard needs | partially `GET /account` |
| `POST` | `/verify-token/rotate` | New `wa_…` token, handshake reset; old token stops matching | new |
| `POST` | `/account/subscribe` | Re-runs `subscribed_apps` without touching credentials | new |
| `GET` | `/status` | Cached liveness: `none` / `pending` / `live` / `error` + reason | new |
| `POST` | `/check` | Forced Graph re-check | new |
| `POST` | `/account/disconnect` | Erase tokens, keep history (existing behaviour) | unchanged |
| `GET` | `/webhook` | Handshake: compare against sealed tokens, stamp `webhook_verified_at` | rewritten |
| `POST` | `/webhook` | HMAC over raw bytes, inbound + receipts + auto-reply, bump `last_event_at` / `event_count` | extended |
| `GET` | `/webhook/attempts` | Last 20 handshake attempts (hint only, never the token) | new, optional |

Response shape rules:

- `account` never carries a token. It carries `has_access_token`, `has_verify_token`, `has_app_secret`, `token_hint` (last 4 of the access token), and the webhook facts block: `callback_url`, `verify_token` (plaintext **only** here, because the operator must paste it), `verified_at`, `last_event_at`, `event_count`, `last_attempt_at`, `last_unmatched_at`, `last_unmatched_hint`.
- `POST /account/connect` answers **200 with `ok: false`** when Meta refuses a credential — the verdict *is* the payload, and the UI needs the per-check detail. Only transport failures throw.
- Throttle `connect`, `check`, `profile`, `status` — each reaches Meta (reference uses 10/min).

### 6.4 Frontend changes — `biryanibox-frontend/`

| File | Change |
|---|---|
| `src/services/api.js` | Add to `whatsappAutomationAPI`: `connectAccount(body)`, `getConnection()`, `rotateVerifyToken()`, `getStatus()`, `checkAccount()`, `subscribeAccount()` |
| `src/components/whatsapp/WhatsAppAutomation.jsx` (`WhatsAppPane`, lines ~227–400) | Add the **Graph API version** input; replace "Save credentials" + "Verify with Meta" with one **Confirm and verify** action; render the returned `checks[]` as a labelled list (green/amber/grey per `state`, sentence as `detail`); after success move to the webhook stage instead of leaving the form on screen | 
| same file (webhook card) | Show callback URL **and** the generated verify token with copy buttons, the 5-step Meta instructions, a Waiting poller (3 s for the first 2 minutes, then 15 s) and a "Rotate token" confirm |
| same file (live card) | Show `display_phone_number`, `verified_name`, quality rating, `webhook_verified_at`, last event, event count, `token_expires_at`, plus "Check again" and "Disconnect" |
| `src/components/whatsapp/ui.jsx` | Extend the `Status` tone map with the derived stages if a stage chip is added (`live` → success, `webhook` → warning, …). Keep `Status` for DB values |
| `src/pages/Dashboard.jsx` | No change needed — the tab and role gate already exist (line 102, roles `owner`, `manager`) |

Recommended (optional) refactor: extract `WhatsAppPane` and its new stages into `src/components/whatsapp/panes-connection.jsx`, mirroring `panes-inbox.jsx` / `panes-engagement.jsx`. `WhatsAppAutomation.jsx` is already 705 lines.

### 6.5 Roles

Requirement: the module must work for **both owner and manager**, which is what exists today (`authorize('owner','manager')`).

The reference product is stricter — connect / connection read / rotate / disconnect are **owner-only**, because the payload carries the full verify token. Recommended split, matching the business requirement while narrowing the blast radius:

| Action | Owner | Manager |
|---|---|---|
| View overview, inbox, contacts, analytics, team | ✅ | ✅ |
| Send replies, run campaigns, edit bots/AI facts | ✅ | ✅ |
| Connect / verify / disconnect / subscribe / rotate token | ✅ | ✅ *(kept, per requirement)* |
| See the plaintext verify token | ✅ | ✅ *(it must be pasted into Meta)* |
| See the access token or app secret | ❌ never | ❌ never |

If a stricter posture is wanted later, flip `POST /account/connect`, `DELETE`-style disconnect, and token rotation to owner-only — one middleware line per route, no schema change.

---

## 7. Connection flow — the eight checks

`POST /account/connect` runs these in order and stores nothing until it passes.

| Order | Check key | What is proven | Result when it fails |
|---|---|---|---|
| 1 | `accessToken` | `GET /{version}/{phoneNumberId}` accepts the bearer token | `failed`, everything else `skipped`; save refused |
| 2 | `graphVersion` | The version string is served by Graph | `failed`; token marked `skipped` so the operator fixes the version first |
| 3 | `phoneNumberId` | The id resolves to a number; detail = display number · verified name · quality | `failed` **only** when Meta returned code 100 naming that id — token and version stay `ok` |
| 4 | `appId` | *Advisory.* Format accepted; uploads are addressed by this app | Never refuses the connection |
| 5 | `appSecret` | *Advisory.* Format accepted; the first signed delivery is the real proof | Never refuses |
| 6 | `businessAccountId` | `GET /{version}/{wabaId}` resolves; detail = name · verification status | `failed` → save refused |
| 7 | `verifyToken` | *Advisory.* Generated for this account | Never refuses |
| 8 | `subscription` | `POST /{version}/{wabaId}/subscribed_apps` succeeded | *Advisory.* Fails loudly with the fix ("re-run subscribe") because without it **no message ever arrives** |

Rules carried from the reference:

- Advisory failures are displayed but do not refuse the save — the credentials are already proven, and a save that keeps failing after Meta said yes is worse than a warning.
- A refusal returns the **first** failed check's `detail` as `summary`.
- Nothing is written to `whatsapp_accounts` unless `ok` is true.
- An edit that only rotates the token keeps the stored `app_id` and the existing verify token (a new verify token would silently 403 a working webhook).

---

## 8. Automation pipeline (what "automation" means here)

End-to-end, after a successful connection:

1. **Meta POSTs** to `/api/whatsapp-automation/webhook` (mounted with `express.raw`).
2. **Resolve the account** by `value.metadata.phone_number_id`, falling back to the `entry.id` (WABA). No match → 403; ambiguous with two rows → 403.
3. **Verify `X-Hub-Signature-256`** with the sealed app secret over the exact bytes. No secret stored → 403 `APP_SECRET_MISSING` (the UI must say "save the App Secret"). Unreadable cipher → 403 `APP_SECRET_UNREADABLE` (encryption key rotated).
4. **Receipts**: `statuses[]` updates `whatsapp_messages.status` (`sent` / `delivered` / `read` / `failed`) by `meta_id`, storing Meta's error title.
5. **Inbound**: upsert contact (keep Meta's profile name), open/reopen conversation, append message, `unread + 1`, `last_message_at`. Dedupe by `meta_id`.
6. **Auto-reply**, in this order:
   - `new_contact` bot (first message only) → `keyword` bot → `any` bot,
   - else AI Assistant if `ai_enabled`, using `knowledge`, `ai_tone`, `greeting`, `business_hours_only`, and the last 10 turns,
   - nothing if both `auto_reply` and `ai_enabled` are off.
7. **Send**: `POST /{version}/{phoneNumberId}/messages`. Inside the 24-hour customer-service window, free-form `text` is legal. Outside it, **only an approved template** is legal — the reply engine must reject/defer free-form text there and record a note on the conversation.
8. **Record the outbound row** with Meta's `wamid` and the send status; increment bot `hits`.

Also in scope for "complete automation": manual reply from the Inbox, AI-suggested reply, campaign send to a tagged audience, and the analytics roll-up — all of which already exist and only need the connection to be sound.

---

## 9. Environment configuration

`biryanibox-backend/.env`

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `WHATSAPP_ENCRYPTION_KEY` | **Yes** | — | ≥32 chars; derives the AES-256-GCM key that seals app secret, access token, verify token. Rotating it invalidates every sealed value → "reconnect" |
| `WHATSAPP_WEBHOOK_PUBLIC_URL` | **Yes** in production | — | Exactly `https://<api-host>/api/whatsapp-automation/webhook`; the UI shows this instead of letting the browser guess |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | No | — | Legacy fallback only; the per-account sealed token wins |
| `META_GRAPH_VERSION` | No | `v20.0` | Fallback for rows without `graph_version` |
| `WHATSAPP_STATUS_TTL_MS` | No | `300000` | How long a liveness verdict is trusted |
| `OPENAI_API_KEY` / `OPENROUTER_API_KEY` | No | — | Model-backed replies; without one the assistant falls back to keyword-matched knowledge lines |
| `META_APP_ID`, `META_APP_SECRET`, `META_ES_CONFIG_ID` | No | — | Only for Embedded Signup (out of scope, §15) |

Two corrections worth making in the same pass:

- `META_GRAPH_VERSION` currently defaults to `v20.0` while the reference defaults to `v27.0`; set one value deliberately and record it in the README/env example.
- `server.js` already warns when `WHATSAPP_ENCRYPTION_KEY` is missing — keep that warning; it is the difference between "webhook works" and "every delivery 403s".

---

## 10. Meta console checklist (operator steps)

1. Create / open the Meta app; add the **WhatsApp** product.
2. Business settings → **System users** → generate a **permanent** token with `whatsapp_business_messaging` and `whatsapp_business_management`.
3. WhatsApp Manager → **Phone numbers** → copy the numeric **Phone number ID** (not the phone number).
4. Business settings → **Accounts → WhatsApp accounts** → copy the **WABA ID**.
5. App settings → **Basic** → copy **App ID** and **App secret** (Show).
6. Paste all six values into the module → **Confirm and verify**. The checks list must be green (an amber `subscription` means the subscribe step failed and must be re-run).
7. App → WhatsApp → **Configuration** → Webhook → Edit → paste the **Callback URL** and the **verify token** shown by the module → **Verify and save**.
8. Under **Webhook fields**, subscribe to **`messages`**.
9. Return to the module: the stage flips from *Waiting* to *Live* on its own.
10. Send a WhatsApp message to the business number → it appears in the **Inbox** → the bot/AI answers.

---

## 11. Migration & backward compatibility

Migration name suggestion: `whatsapp_connect_verification` (follows the existing `20261205…_whatsapp_*` series).

Phase it so the deploy is never broken:

1. **Add columns only** (all nullable / defaulted). Deploy. Old code keeps working.
2. **Backfill**: for each existing row, seal `access_token` into `access_token_cipher`, seal `verify_token` into `verify_token_cipher`, set `graph_version` from `META_GRAPH_VERSION`.
3. **Dual-read window**: the service reads `*_cipher` first, falls back to the plaintext column if the cipher is empty.
4. **Switch the writer**: `POST /account/connect` writes only cipher columns.
5. **Drop `access_token` and `verify_token`** in a later migration, after one clean release. Also add the unique constraint on `phone_number_id` at this point (existing single row is unaffected; a pre-existing NULL is fine in Postgres).

Existing status values map cleanly: `connected` → stage `live` if `webhook_verified_at`/`event_count` exist, else `webhook`; `pending` → `webhook`; `error` → `error`; `disconnected` → `details`.

Because tokens are re-entered, plan one operator action after this deploy: open the module, re-paste the access token (or press verify) so the sealed copy exists.

---

## 12. Implementation checklist

Legend: `[x]` landed in this port, `[~]` deliberately not done (reason given), `[ ]` still open.

### Phase 0 — decisions (no code)
- [x] Graph version: standardise on `v23.0`. Held per row (`graph_version`); `META_GRAPH_VERSION` only seeds a new connection.
- [x] Owner **and** manager may both connect (per requirement).
- [x] The inbound 24-hour rule is a hard block in the reply engine: the row is written `failed` with the reason and the template hint.

### Phase 1 — schema + secrets
- [x] Nine `WhatsAppAccount` columns (§6.1) in one additive migration: `20261213090000_whatsapp_connect_verification`.
- [x] Access and verify tokens sealed with `WHATSAPP_ENCRYPTION_KEY`; `token_hint` derived in the view, never a stored column.
- [~] `phone_number_id` uniqueness — deferred to the drop-plaintext migration; the row is still a singleton read.
- [~] `WebhookAttempt` + prune — not ported; `event_count` + `last_event_at` answer what the screen asks.

### Phase 2 — service layer (`services/whatsappService.js`)
- [x] Per-account `graph_version` threaded through `graphRequest` and every Graph helper.
- [x] `getPhoneNumber`, `getBusinessAccount`, `subscribeApp`.
- [x] `runChecks` + `blame` + `ADVISORY` — the eight checks of §7, in order, writing nothing.
- [x] `generateVerifyToken`, `sealSecret`/`openSecretOrNull`, `status` with TTL, `recheck`, `stageOf`, `deriveStatus`, `canSend`, `noteEvent`.
- [x] `connectAccount` is the only writer of credentials, and only after all checks pass.
- [x] App-secret rule widened to `^[A-Za-z0-9_-]{16,128}$`.
- [x] Lazy backfill: `getAccount()` seals legacy plaintext on first read, so no separate script is needed.

### Phase 3 — routes (`routes/whatsappAutomation.js`)
- [x] `POST /account/connect` — verify-then-store, `{ ok, summary, checks, account }`, 400 with `checks`/`errors` on failure.
- [x] `GET /connection`, `POST /verify-token/rotate`, `POST /account/subscribe`, `GET /status`, `POST /check`.
- [x] GET webhook compares `wa.verifyTokenOf(row)` (sealed) with the two env fallbacks and stamps `webhook_verified_at`.
- [x] POST webhook stamps `last_event_at` + `event_count` before parsing, and `recordInbound` drops a replayed `wamid`.
- [x] `PUT /account` no longer accepts `access_token`/`verify_token` (`code: USE_CONNECT`); `POST /account/verify` delegates to `status(force)`.
- [~] Route throttling — `express-rate-limit` is not a dependency here; the connect route is a manual role-gated action, so no new dependency was added.
- [x] Role gate: `protect` + `authorize('owner', 'manager')` on every admin route; the webhook stays public and signature-checked.

### Phase 4 — frontend
- [x] `services/api.js`: `connection`, `connect`, `rotateVerifyToken`, `subscribe`, `status`, `check`.
- [x] `WhatsAppAutomation.jsx`: graph-version field, one Confirm-and-verify action, verdict check list, webhook stage with copyable URL + token and rotate, waiting poller, live facts card, error banner with Check again.
- [x] Module stays inside the existing `automation` tab and the `owner`/`manager` role gate.
- [~] Extracted to `panes-connection.jsx` — kept in `WhatsAppAutomation.jsx`, which already holds the other small panes.

### Phase 5 — automation hardening
- [x] 24-hour rule in the reply engine (free-form inside the window, explicit template hint outside).
- [x] Inbound dedupe by `meta_id`.
- [x] Auto-reply gated on `wa.canSend(account)` — the same gate campaign send and profile push now use.
- [ ] Templates pane: an inline "must be approved in Meta" note. Cosmetic only; the campaign path already writes Meta's first error back to the row.

### Deploy step (once)

1. Stop the running API (it holds `query_engine-windows.dll.node`, which makes `prisma generate` fail with `EPERM`).
2. `cd biryanibox-backend && npm run db:generate`.
3. `npm run db:migrate` (dev) or `npm run db:deploy` (production) — the migration is additive, so the old process keeps serving through it.

---

## 13. Test plan / acceptance criteria

Backend (each is a pass/fail assertion):

1. Posting a wrong access token to `/account/connect` → `ok:false`, `accessToken` failed, **no change** to `whatsapp_accounts`.
2. Wrong phone number ID with a good token → `ok:false`, `phoneNumberId` failed, `accessToken` and `graphVersion` **ok**.
3. Wrong graph version → `graphVersion` failed, token `skipped`.
4. Valid values → row written with `graph_version`, sealed tokens, `status` verified, `subscription` ok, nothing returned in plaintext except the verify token.
5. `GET /webhook` with the right token → 200 + challenge echoed, `webhook_verified_at` stamped; wrong token → 403 and an attempt row with the last-4 hint.
6. `POST /webhook` with a valid signature → contact + conversation + message written, `event_count` incremented, auto-reply row created with a `wamid`; invalid signature → 403 and **nothing written**.
7. Rotate token → old token 403, new token 200, `webhook_verified_at` cleared.
8. `POST /check` after removing access in Meta → `state: error` with a readable reason; transport failure leaves the verdict untouched.
9. Disconnect → tokens erased, conversations/history intact, stage back to `details`.
10. Dedupe: replaying the same inbound payload leaves one message row.

Frontend (manual, in the dashboard as owner and as manager):

- Owner and manager can both reach the tab and complete a connection.
- The check list names the failing field, not "Meta rejected the call".
- The webhook stage shows a copyable URL and token; the waiting stage moves to live on its own when Meta's handshake lands.
- Live card shows number, verified name, quality, last event, event count, token expiry.
- An end-to-end message from a real phone appears in the Inbox and receives the bot/AI reply.

---

## 14. Risks and guardrails

| Risk | Guardrail |
|---|---|
| Credentials saved before verification poison the webhook | Only `POST /account/connect` writes; it writes on success only |
| Callback URL verifies but no messages arrive | The `subscription` check is mandatory-visible; `POST /account/subscribe` re-runs it |
| `WHATSAPP_ENCRYPTION_KEY` rotated or missing | Fail closed (403 + a sentence telling the operator to reconnect / set the key); never fall back to plaintext |
| Meta version drift | `graph_version` per row; changing the env default never migrates existing rows |
| Free-form send outside 24 h rejected by Meta | Reply engine enforces the window; template path is the escape hatch |
| Template never approved in Meta | UI states the requirement; campaign send already writes Meta's first error back to the campaign |
| Duplicate deliveries | Inbound dedupe by `meta_id` |
| Migration takes the API down | Additive columns → backfill → dual-read → drop plaintext, in four separate deploys |
| Two numbers pointing at one restaurant | `phone_number_id` unique; `getAccount` stays singleton |

---

## 15. Out of scope for this port

Deliberately not brought across; the reference has them, the restaurant does not need them now:

- **Instagram channel** (`instagram.*` in the reference).
- **Embedded Signup / Facebook JS SDK one-click setup** (`META_APP_ID`, `META_APP_SECRET`, `META_ES_CONFIG_ID`).
- **Coexistence 24-hour sync** (`smb_app_state_sync`, `history`, `CoexistenceStarter`).
- **QR codes / short links** (`message_qrdls`).
- **Multi-workspace tenancy** (`Workspace`, `WorkspaceMember`, `WorkspaceRoleAccess`, invitations) — BiryaniBox is one restaurant.
- **Meta-side template submission and per-template insights** — templates stay a local library plus Meta's own approval.
- **CRM/agents/vector search pipeline** — the AI Assistant keeps the current knowledge-fact + last-10-turns approach.

Future phases can pull any of these in behind the same connection row, because the stored fields are already shaped for them (`is_default`, `label`, `appId`).

---

## 16. Appendix

### 16.1 Reference endpoints → BiryaniBox endpoints

| Reference | BiryaniBox |
|---|---|
| `POST /v1/whatsapp/connect` | `POST /api/whatsapp-automation/account/connect` |
| `GET /v1/whatsapp/connection` | `GET /api/whatsapp-automation/connection` |
| `POST /v1/whatsapp/verify-token/rotate` | `POST /api/whatsapp-automation/verify-token/rotate` |
| `GET /v1/whatsapp/status` | `GET /api/whatsapp-automation/status` |
| `POST /v1/whatsapp/check` | `POST /api/whatsapp-automation/check` |
| `DELETE /v1/whatsapp/connection` | `POST /api/whatsapp-automation/account/disconnect` |
| `GET/POST /v1/whatsapp/webhook` | `GET/POST /api/whatsapp-automation/webhook` |
| `POST /v1/whatsapp/connection/sync` | *not ported* (coexistence) |
| `GET /v1/whatsapp/profile` | `GET /api/whatsapp-automation/profile` (already merged with the stored profile) |
| `*/qr-codes` | *not ported* |
| `POST /v1/whatsapp/embedded-signup`, `GET /signup-config` | *not ported* |

### 16.2 Glossary

| Term | Meaning |
|---|---|
| **WABA** | WhatsApp Business Account — the container Meta bills and subscribes |
| **Phone number ID** | The numeric Graph node for one business number (not the phone number) |
| **Verify token** | The string Meta echoes back on the GET handshake; ours, generated, not issued by Meta |
| **`subscribed_apps`** | The call that makes Meta actually deliver this app's events; without it the webhook is silent |
| **`wamid`** | Meta's message id; the join key between a send and its delivery/read receipts |
| **24-hour window** | Free-form replies are legal only within a day of the customer's last message |
| **`stage`** | Derived UI state: `details` → `webhook` → `waiting` → `live`, or `error` |
| **Sealed** | AES-256-GCM ciphertext produced by `utils/secretBox.js` from `WHATSAPP_ENCRYPTION_KEY` |

### 16.3 Document status

**Implemented.** Every phase in §12 is either landed or explicitly deferred with a reason, in these files:

| File | Change |
|---|---|
| `biryanibox-backend/prisma/schema.prisma` | Nine `WhatsAppAccount` columns |
| `biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql` | Additive `ALTER TABLE` |
| `biryanibox-backend/services/whatsappService.js` | Rewritten: sealing, eight checks, `connectAccount`, `status`/`stageOf`, per-account graph version |
| `biryanibox-backend/routes/whatsappAutomation.js` | `connect`/`connection`/`rotate`/`subscribe`/`status`/`check`, webhook proof + dedupe, 24-hour rule |
| `biryanibox-frontend/src/services/api.js` | Six client methods |
| `biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx` | Connection wizard: credentials → webhook → live |

The one manual step left is the deploy sequence at the end of §12 (`db:generate`, then `db:migrate`). Acceptance is judged by §13.
