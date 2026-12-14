# WhatsApp Automation — Backend Reference

`biryanibox-backend` · Express 4 · Prisma 6 · Postgres (Supabase) · Meta Graph v23.0

Everything in this document describes the code as it exists in the repository. Where a
behaviour depends on an external service that is not currently attached (a real Meta
number), it says so.

---

## 1. Scope

One restaurant workspace, one WhatsApp number. That single-workspace assumption is what
makes the account, the business profile and the assistant settings **singletons** (`id`
literally `'profile'` and `'settings'`) while contacts, conversations, templates,
campaigns, bots and team rows are ordinary CRUD.

The module owns:

- the public Meta webhook (verification `GET`, delivery `POST`)
- connection lifecycle against the Graph API (8 pre-flight checks, 3 stages, liveness cache)
- the inbox (contacts, conversations, messages, notes, reactions, attachments, typing, read state)
- templates (a builder that checks Meta's rules, submission for review, import, status sync)
- campaigns (audience selection, variable derivation, queued send, parking, unscheduling,
  per-recipient progress, a priced estimate)
- chat bots: a card flow with keyword rules, tap routing and a hand-off
- the AI assistant (provider resolution, knowledge prompt, degradation)
- analytics over raw message rows
- team labels
- the business profile (local row + best-effort push to Meta)

It does **not** own authentication. `protect` and `authorize` come from
`middleware/auth.js`, the JWT is the ERP's own, and the roles are the ERP's roles.

---

## 2. Files and mount

| File | Lines | Role |
|---|---|---|
| `routes/whatsappAutomation.js` | 2819 | HTTP surface, validation, Prisma, response shaping |
| `services/whatsappCampaignRunner.js` | 479 | Campaign drain loop: claim, pace, retry, counters |
| `services/whatsappService.js` | 1377 | The only module that performs HTTP calls to Meta |
| `services/botFlow.js` | 697 | The chat-bot document: shape, validation, snapshots, trigger matching, tap routing |
| `services/botRender.js` | 228 | Card → Meta message: buttons, list, or numbered text |
| `services/whatsappBotFlow.js` | 295 | Flow persistence, the public card-media library, and sending |
| `services/whatsappTemplateRules.js` | 233 | What Meta will accept, checked before the call |
| `services/whatsappTemplateSubmit.js` | 221 | Submit a template, mint the header handle, poll the verdict |
| `services/whatsappReceipts.js` | 94 | Repair job: stale receipts, lost subscription |
| `utils/secretBox.js` | 91 | AES-256-GCM seal/open for credentials |
| `utils/inboxBus.js` | 42 | SSE fan-out registry |
| `config/supabase.js` | — | `putWhatsAppObject`, `signWhatsAppObject`, private bucket; `putBotMediaObject` + friends, public bot bucket |

`server.js`:

```js
// before express.json — the signature is computed over the exact bytes Meta signed
app.use('/api/whatsapp-automation/webhook', express.raw({ type: 'application/json', limit: '5mb' }));

// with the other domain routers
app.use('/api/whatsapp-automation', require('./routes/whatsappAutomation'));

// inside listen(): the receipt job runs once after 15 s, then every 10 minutes
startWhatsAppReceiptJob();

// and the template status sync, 45 s after boot then every 10 minutes
require('./services/whatsappTemplateSubmit').start();
```

`PORT` defaults to `5000`.

### Migrations

| Migration | Adds |
|---|---|
| `20261205061355_whatsapp_automation_module` | the ten base tables |
| `20261205061657_whatsapp_account_facts_and_wamid` | `business_name`, `meta_id` |
| `20261205120000_whatsapp_app_secret` | `app_secret_cipher` |
| `20261213090000_whatsapp_connect_verification` | `access_token_cipher`, `verify_token_cipher`, `meta_app_id`, `graph_version`, `display_phone_number`, `verified_name`, `quality_rating`, `token_expires_at` |
| `20261213120000_whatsapp_inbox_media` | `media_id`, `media_mime`, `media_name`, `media_size`, `media_path` |
| `20261213150000_whatsapp_thread_tools` | `quoted_id`, `reaction`, `kind`, `edited_at` |
| `20261213170000_whatsapp_note_authorship` | note `author_id` |
| `20261214090000_whatsapp_campaign_recipients` | `whatsapp_campaign_recipients` (+ two indexes and a cascade FK); campaign `queued`/`sent`/`read_count`/`skipped`, `started_at`, `finished_at`, `last_error`, `batch_size`, `rating_per_s` |
| `20261214120000_whatsapp_template_submission` | template `meta_id`, `meta_status`, `rejected_reason`, `submitted_at`, `synced_at`, `header_type`, `header_media_path`, `header_media_id`, `buttons`, `body_examples` (+ `status` index); settings `cost_per_message` |
| `20261214140000_whatsapp_template_library` | template `parameter_format`, `quality_score`, `components`, `last_synced_at`, `media_mime`, `media_size`, `media_handle`, `media_uploaded_at`; account `insights_enabled_at`; rewrites local `status` words into Meta's |
| `20261214141000_whatsapp_message_template_ref` | message `template_name` (+ index) |
| `20261215100000_whatsapp_campaign_audience` | campaign `audience_source`, `audience_tags`, `variables`, `button_urls`, `opt_in_confirmed`, `paused_at`, `template_name`, `template_language`, `template_category`; contact `external_id` |
| `20261215101000_whatsapp_campaign_recipient_receipts` | recipient `email`, `external_id`, `delivered_at`, `read_at` |
| `20261216090000_whatsapp_bot_flows` | the `whatsapp_bot_flows` table, message `payload`, conversation `bot_paused_until` |
| `20261216090500_whatsapp_bot_flows_id_default` | the DB-side id default the model's `@default(dbgenerated(…))` relies on |

> Render runs `npm install` with `postinstall: prisma generate || exit 0`. It never runs
> `prisma migrate deploy`. A migration that is committed but not applied means every query
> on the affected model answers P2022. Apply with `npm run db:deploy` **before** deploying
> the code that reads the new column, then `npx prisma generate`.

---

## 3. Data model

All ids are 24-char hex, defaulted in Postgres:

```sql
substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)
```

so legacy Mongo `_id` shapes keep working. `utils/serialize.js` adds `_id` on the way out
(`withId`, `withIds`); nothing stores it.

### `WhatsAppAccount` — singleton connection row

| Column | Type | Notes |
|---|---|---|
| `phone_number_id` | `String?` | Meta's number id — the primary routing key for inbound |
| `waba_id` | `String?` | WhatsApp Business Account id — the second routing key |
| `business_name`, `display_phone_number`, `verified_name`, `quality_rating` | `String?` | filled by `getPhoneNumber` |
| `graph_version` | `String @default("v23.0")` | pinned per connection, so a default bump never touches a working number |
| `access_token`, `verify_token` | `String?` | **legacy plaintext**, written `null` on connect |
| `access_token_cipher`, `verify_token_cipher`, `app_secret_cipher` | `String?` | `v1.<iv>.<tag>.<ct>` |
| `meta_app_id` | `String?` | advisory check only |
| `status` | `String @default("disconnected")` | `connected` / `error` / `disconnected` |
| `last_error`, `failure_reason` | `String?` | human sentence shown in the error panel |
| `verified_at`, `webhook_verified_at`, `last_event_at` | `DateTime?` | three separate proofs |
| `event_count` | `Int @default(0)` | incremented per accepted delivery |
| `last_check_at`, `token_expires_at` | `DateTime?` | liveness cache + token expiry hint |

There is exactly one row. `wa.getAccount()` returns `findFirst()`.

### `WhatsAppProfile` / `WhatsAppSettings` — singletons

`WhatsAppProfile(id='profile')`: `display_name`, `about`, `address`, `hours`, `website`.

`WhatsAppSettings(id='settings')`: `ai_enabled`, `auto_reply`, `business_hours_only`,
`ai_tone` (default `friendly`), `greeting`, `knowledge` (free text, capped at 8000 chars),
and `cost_per_message Float @default(0)` — rupees per accepted conversation. Zero means
"not priced", so the screens show no spend rather than a confident ₹0.

Both are created lazily by `ensureProfile()` / `ensureSettings()` — which is why a fresh
install renders an empty form rather than a 404.

### `WhatsAppContact`

`phone @unique` (normalised: digits only, no `+`), `name`, `email?`, `tags String[]`,
`notes`, `created_at`, and `conversations` back-relation (cascade delete).

### `WhatsAppConversation`

`contact_id` (cascade), `status @default("open")`, `unread Int`, `last_message_at`,
`assigned_to String?` (an ERP `User.id`, not a foreign key), `messages[]`.

`bot_paused_until DateTime?` holds the bot's silence. A card button with the `handoff`
action stamps it two minutes ahead; an operator reply nulls it. While it is in the future
`autoReply` returns before matching anything, so the customer reaches the team, not a menu.

### `WhatsAppMessage`

`conversation_id` (cascade), `direction` (`in`/`out`), `body`, `message_type`
(`text`/`ai`/`template`/`note`/…), `kind` (`text`/`image`/`video`/`audio`/`document`/
`sticker`/`note`/`reaction`/`template`), `media_id`, `media_mime`, `media_name`,
`media_size`, `media_path`, `quoted_id`, `reaction`, `status`
(`sent`/`delivered`/`read`/`failed`/`unconfirmed`), `meta_id` (wamid, the idempotency
key), `error`, `author_id`, `edited_at`, `created_at`.

`payload Json?` is the evidence a tap needs. An inbound button/list reply stores
`{ tap: { id, title } }`; an outbound card stores the whole flow snapshot it was rendered
from (`{ card: { id, … }, rules: n, at }`). Routing reads the last 20 outbound payloads, so
a tap is answered by the menu the customer actually saw rather than the one that exists now.

### `WhatsAppTemplate`

`name`, `category` (`MARKETING`/`UTILITY`/`AUTHENTICATION`), `language`, `header`,
`body`, `footer`, `variables String[]`, and a **unique `(name, language)`** — that
composite is what makes `POST /templates/sync` an upsert instead of a duplicate
factory.

The workflow column is `status` (`draft`/`submitted`/`approved`/`rejected`/`paused`);
Meta's own verdict is `meta_status` (`PENDING`/`APPROVED`/`REJECTED`/`PAUSED`/`DISABLED`).
They are never written into each other without `mapMetaStatus`: "not submitted" and
"rejected" are different states, and a local draft has no Meta opinion at all.
Since `20261214140000_whatsapp_template_library` the catalogue mirrors Meta's own list, so
`status` holds Meta's vocabulary and `components` is the authority the flat columns are
derived from.
`meta_id` is the id Meta answered with, `rejected_reason` the sentence it gave,
`submitted_at`/`synced_at` the two timestamps the screen shows.

A header is typed now: `header_type` (`NONE`/`TEXT`/`IMAGE`/`VIDEO`/`DOCUMENT`/
`LOCATION`). `TEXT` keeps its words in `header`; a media header keeps the private
bucket key in `header_media_path` and the handle Meta minted in `header_media_id`
(a new file nulls the handle). `buttons` is `Json` (`[]`), and `body_examples String[]`
holds one sample per body variable — Meta rejects placeholders without samples and
names no field when it does.

### `WhatsAppCampaign`

`name`, `template_id?` (SetNull on delete), `audience_tag`, `scheduled_at`, `status`
(`draft`/`scheduled`/`sending`/`sent`/`failed`/`cancelled`), `recipients` (the audience
size), `delivered`, `failed`, and the counters written after every batch: `queued`, `sent`,
`read_count`, `skipped`. The run's trail is `started_at`, `finished_at`, `last_error`; its
knobs are `batch_size @default(25)` and `rating_per_s @default(10)`. `spend` is not a
column: every read prices `recipients × WhatsAppSettings.cost_per_message`, so changing
the rate never rewrites what a finished run cost.

### `WhatsAppCampaignRecipient`

One row per contact per campaign. `campaign_id` (Cascade on delete), `contact_id`, `phone`
and `name` copied at enqueue time, `status`
(`queued`/`sending`/`sent`/`delivered`/`read`/`failed`/`skipped`), `attempts`, `error`,
`meta_id?`, `sent_at?`. `@@unique([campaign_id, contact_id])` makes enqueueing idempotent;
`@@index([campaign_id, status])` serves the claim query; `@@index([meta_id])` lets a
delivery receipt find the row back.

### `WhatsAppBot`

`name`, `keyword`, `trigger_type @default("keyword")`, `reply`, `enabled @default(true)`,
`hits Int`. These rows are the module's legacy keyword bots. They still answer a workspace
that has never saved a flow, and they seed the builder's first draft.

### `WhatsAppBotFlow`

One row per workspace: `scope String @unique @default("account")`, `data Json`, timestamps.
The whole authored bot lives inside `data` — `{ id, rootCardId, returnCardId, handoffMessage,
cards[], rules[] }`. A single document is what makes "save every card and rule at once" one
upsert instead of a cascade of partial writes that could be observed half-applied.

### `WhatsAppTeamMember`

`user_id @unique` (ERP user), `role` (`admin`/`agent`/`viewer`).

---

## 4. Request conventions

Every admin route is mounted with:

```js
const admin = [protect, authorize('owner', 'manager')];
router.get('/overview', ...admin, async (req, res, next) => { … });
```

- Success: `{ success: true, data: … }`, optionally `message`.
- Failure: `{ success: false, message }` plus `code` where the client branches on it
  (`CHECKS_FAILED`, `META_REJECTED`, `NOT_CONNECTED`, `SIGNATURE_INVALID`, …).
- Prisma `P2025` is translated to 404 and `P2002` to 409 at the call site — not globally,
  because the message differs per resource.
- Anything unexpected goes to `next(err)` → `middleware/errorHandler.js`.

Route count: **64**, counted from the mounted stack (`router.stack.filter(l => l.route)`),
not from a grep: 2 webhook + 1 overview + 11 connection/account + 2 profile + 2 settings
+ 2 AI + 5 templates + 10 campaigns + 4 bots + 4 contacts + 15 inbox + 1 analytics + 5 team.

---

## 5. Route reference

> **Line numbers** were captured before WP1 (the campaign engine). Routes above
> `/campaigns` are exact; routes below sit roughly 185 lines further down. The
> path and method are authoritative — read them there.

### 5.1 Meta webhook (public — no JWT)

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/webhook` | 155 | Meta's subscription check |

`GET /webhook` requires `hub.mode=subscribe` and a token (else 403). The expected token is,
in order: the account row's decrypted verify token → `WHATSAPP_WEBHOOK_VERIFY_TOKEN` →
`WHATSAPP_VERIFY_TOKEN` → `''`. Comparison is `crypto.timingSafeEqual` over equal-length
UTF-8 buffers (`safeEqual`). On match it writes `webhook_verified_at = now()` and echoes
`hub.challenge` as **plain text** (Meta rejects JSON here). That timestamp is the only proof
Meta can actually reach this deployment, so it is what promotes the card from "credentials
accepted" to "ready for events".

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `POST` | `/webhook` | 467 | Delivery, signature-checked, fail-closed |

Pipeline, in order:

1. `JSON.parse` the raw body. Malformed → 400 `Invalid webhook payload`.
2. `identityFromPayload` collects every `change.value.metadata.phone_number_id` and every
   `entry.id` (the WABA) from the batch. `resolveAccount` matches
   `OR(phone_number_id IN …, waba_id IN …)`; when nothing matches and the table holds exactly
   one row, that row is used. Still nothing → **403 `ACCOUNT_UNKNOWN`**. A lookup error → 500
   (nothing has been written, so a retry is safe and wanted).
3. Require `app_secret_cipher` → **403 `APP_SECRET_MISSING`**. `noteMissingSecret()` warns once
   per account rather than once per delivery.
4. `secretBox.open` → **403 `APP_SECRET_UNREADABLE`** (the encryption key changed or is
   missing). The stored value is intact; the fix is to save the secret again.
5. `x-hub-signature-256` must be `sha256=<hex>`; HMAC-SHA256 of the **raw bytes** with that
   secret is compared with `safeEqualHex`, which rejects a malformed header instead of
   throwing on a length mismatch. Anything else → **403 `SIGNATURE_INVALID`**.
6. `wa.noteEvent(account.id)` immediately — a payload shape this deployment does not recognise
   is still proof Meta can reach it, so the event is stamped before parsing.
7. Then write: status receipts (`updateMany` by `meta_id`, status plus Meta's `error.title`,
   announcing the affected conversation), `recordInbound` per message,
   `announce(conversation_id)`, then `autoReply(recorded)`.
8. Return **200** after authentication, even if storage failed — a non-2xx makes Meta replay the
   whole batch, duplicating rows already written. The failure is logged instead (`[WhatsApp]
   Webhook delivery could not be stored`).

Every rejection is 403 rather than 401: these are authorisation refusals on a public endpoint,
not missing credentials from the caller's point of view.

`recordInbound(value, message)`:

```js
const from = wa.normalizePhone(message.from);   // digits only; null → skip
// upsert contact by phone (name from profile.name)
// find latest conversation for that contact, or create one
// reopen: status='open', last_message_at=now, unread += 1
// insert message: direction 'in', kind from message.type,
//   body from text.body | button.text | interactive…, media_* from the media object,
//   meta_id = message.id
// returns { conversation, contact, text } for the auto-reply step
```

Idempotency is `meta_id`. A replayed wamid hits the existing row rather than a second one.

Auto-reply resolution (same request, best-effort, never changes the response code). The
order is the whole design, and it is spelled out in §5.8 because the first branch asks a
question about the workspace: has a flow ever been saved?

### 5.2 Overview

`GET /overview` (569) — one `Promise.all` of twelve reads, then a single response:

| Field | Source |
|---|---|
| `account` | `accountView(getAccount())` |
| `ai_configured` | `wa.aiConfigured()` |
| `ai_facts` | `Boolean(settings.knowledge.trim())` |
| `ai_enabled` | `settings.ai_enabled` |
| `app_secret_configured` | `Boolean(account.app_secret_cipher)` — read from the **raw** row |
| `webhook_url` | `publicWebhookUrl()` |
| `stats` | `contacts`, `open_conversations`, `unread` (sum), `templates`, `campaigns`, `active_bots`, `team_members`, `inbound_today`, `outbound_today` |
| `recent_conversations` | last 5 by `last_message_at`, each with `contact` and its newest message as `last_message` |

`startOfToday()` is local midnight, not UTC midnight — "today" means the restaurant's today.

### 5.3 Account and connection (13 routes)

`accountView(row)` is the shape every read returns. It destructures the three plaintext and
three cipher columns out and never spreads them:

```js
{
  …rest,                      // phone_number_id, waba_id, business_name, graph_version, …
  status,                     // 'disconnected' when stage === 'details', else row.status
  has_access_token, has_verify_token, has_app_secret,
  token_hint,                 // '••••' + last 4 chars
  stage,                      // 'details' | 'webhook' | 'live' | 'error'
  webhook: { callback_url, verify_token, verified_at, last_event_at, event_count }
}
```

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/connection` | 627 | `{account, stage, callback_url}` — the single read the wizard polls |
| `GET` | `/account` | 641 | `accountView` + `webhook_url` at top level |
| `POST` | `/account/connect` | 654 | verify-then-store, see §7 |
| `PUT` | `/account` | 699 | everything **except** credentials; refuses when the encryption key is missing (503 `ENCRYPTION_KEY_MISSING`) |
| `POST` | `/account/verify` | 782 | `status(force:true)`; `state==='error'` → 502 `META_REJECTED` |
| `POST` | `/account/disconnect` | 801 | `resetAccount`, see below |
| `POST` | `/verify-token/rotate` | 821 | new `wa_<32 hex>`; clears `webhook_verified_at` |
| `POST` | `/account/subscribe` | 833 | re-runs `POST /{waba}/subscribed_apps` |
| `GET` | `/status` | 850 | cached liveness (TTL 5 min) |
| `POST` | `/check` | 859 | same, `force:true` |
| `POST` | `/check/webhook` | 876 | calls its own public callback and reports status + whether the challenge came back |

`resetAccount(account)` deletes `/{waba_id}/subscribed_apps` **best-effort** (its failure is
reported in `unsubscribe_note`, never thrown), then nulls every credential, id, counter and
timestamp. Messages and conversations are deliberately kept — history is not a credential.

`POST /check/webhook` exists because Meta answers a bad callback with one opaque sentence.
The server asks itself the same question and distinguishes the three failures: unreachable,
403 (token drift), and a 200 that did not echo the challenge (wrong path).

### 5.4 Business profile

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/profile` | 940 | `ensureProfile()` |
| `PUT` | `/profile` | 944 | caps: name 120, about 500, address/hours/website 300 |

The row is the source of truth. If `wa.canSend(account)` the save also calls
`pushProfile()`; success returns `synced:true`, failure returns `synced:false` with
`sync_error` **and still 200** — a dropped Graph call must not lose what the operator typed.

### 5.5 Assistant settings and AI

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/settings` | 1025 | settings + `ai_configured` + `provider` name |
| `PUT` | `/settings` | 1032 | `ai_enabled`, `auto_reply`, `business_hours_only`, `ai_tone` (40), `greeting` (500), `knowledge` (8000), `cost_per_message` (≥ 0; 400 otherwise) |
| `GET` | `/ai` | 1059 | settings, `configured`, `provider`, `business_name`, `ai_messages_sent` (count of outbound `message_type='ai'`), `knowledge_chars` |
| `POST` | `/ai/test` | 1081 | answers a question **without sending**: `{reply, provider, configured, degraded, detail}` |

### 5.6 Templates

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/templates` | 1103 | newest first, every row through `templateView` |
| `POST` | `/templates/sync` | 1176 | import Meta's library |
| `POST` | `/templates` | 1215 | create; 409 on `(name, language)` duplicate |
| `PUT` | `/templates/:id` | 1236 | partial update; same 409, plus 409 `APPROVED_IS_IMMUTABLE` |
| `POST` | `/templates/:id/validate` | 1262 | every rule violation at once, tagged by field |
| `POST` | `/templates/:id/submit` | 1277 | send to Meta for review, `202` |
| `POST` | `/templates/:id/sync-status` | 1305 | ask Meta about one template now |
| `POST` | `/templates/:id/duplicate` | 1325 | a new draft under a name nobody holds |
| `POST` | `/templates/:id/header-media` | 1361 | store the file a media header carries (multipart) |
| `GET` | `/templates/:id/header-media` | 1387 | a short-lived signed preview URL |
| `DELETE` | `/templates/:id` | 1403 | local by default; `?remote=true` also deletes at Meta |

`templateData(body)` is shared by POST and PUT: `category`/`header_type` upper-cased,
`language` falls back to `en`, `header`/`footer` cap at 300, `variables` coerced to
`String[]`, `buttons` to a JSON array, `body_examples` to `String[]`.

`templateView(row)` is the read shape of every template route: it drops the stored
`header_media_path` (a bucket key) and answers `has_header_media: true|false` in its
place, which is all the builder needs before asking for a signed preview.

`POST /templates/sync` requires `canSend(account)` (400 `NOT_CONNECTED`), calls
`wa.listTemplates(account)`, flattens each item with `templateFromMeta` and upserts on
`name_language`. `templateFromMeta` walks `components[]` for `HEADER`/`BODY`/`FOOTER`
and `BUTTONS`, collects `{{n}}` from body **and** header into a de-duplicated
`variables` array, keeps the header's `format` as `header_type`, renders a media
header as `[IMAGE]` / `[VIDEO]` / `[DOCUMENT]` because it has no text of its own, and
carries Meta's `id`, `status` and `rejected_reason` onto
`meta_id`/`meta_status`/`rejected_reason`. It returns how many were imported in
`message`.

**Rules before the Graph call.** Meta rejects a template as a whole and names one thing
at a time, so `validate(template)` (`services/whatsappTemplateRules.js`) returns *all*
violations at once, each tagged with the field that caused it: `name` (lowercase
`[a-z0-9_]`, no trailing underscore, ≤512), `language` (`en`, `en_US`, `hi`),
`category`, `header_type`, `header` (≤60, at most one placeholder), `header_media_path`
(a media header with no file), `body` (≤1024; numbering must run `{{1}}…{{n}}` with no
gaps and must not start or end with a placeholder), `footer` (≤60, no placeholders),
`buttons` (≤10, ≤3 quick replies, ≤25 characters each, a URL/phone button needs its
target, a URL placeholder may only be `{{1}}` at the very end) and `body_examples` (one
sample per placeholder). `components(template, {headerHandle})` then builds Meta's
component array in Meta's order.

**Submit.** 404 missing, 400 `INVALID_TEMPLATE` with the `errors` array while `validate`
still finds something, 409 `WHATSAPP_NOT_CONNECTED`. `services/whatsappTemplateSubmit.js`
then:

1. For a media header with no `header_media_id`, reads the stored file back through a
   signed URL (`headerFileOf`) and mints a handle with Meta's two-step resumable upload
   (`POST {app_id}/uploads`, then the bytes at offset 0 with an `OAuth` token); only the
   second answer carries the `h` the component quotes. That byte upload is the one Meta
   call made outside `whatsappService`, because `graphRequest` speaks JSON.
2. `POST {waba}/message_templates` with `name`, `language`, `category` and
   `components`.
3. Writes `status:'submitted'`, `meta_status:'PENDING'`, `meta_id`, `submitted_at`, the
   handle, and clears `rejected_reason`.

Nothing is sent to a customer: Meta answers with an id, and the verdict is learned by
polling.

**The verdict arrives on its own.** `syncOne` reads `{waba}/message_templates?name=…`
and matches on name **and** language, so a same-named template in another locale cannot
answer for this one. `mapMetaStatus` maps the answer (`APPROVED`→`approved`,
`REJECTED`→`rejected`, `PAUSED`/`DISABLED`→`paused`, `PENDING`/`IN_APPEAL`/
`PENDING_DELETION`→`submitted`) and `status` is only written when Meta actually named
one — an unknown word leaves the local workflow alone. `syncPending()` walks up to 20
rows in `submitted`/`pending`; `start()` runs it 45 s after boot and then every 10
minutes. One unreachable answer is logged and the rest of the batch continues.
`POST /templates/:id/sync-status` is the same call for a single row, so the screen does
not have to wait for the tick.

**An approved template is immutable.** `PUT` answers 409 `APPROVED_IS_IMMUTABLE` for a
row that is `approved` with a `meta_id`. The way forward is
`POST /templates/:id/duplicate`, which copies every field into a fresh `draft` under
`cloneName(name, taken)` (`…_copy`, `…_copy_2`) and deliberately writes no `meta_id`,
because that row has never been seen by Meta.

**Header media** is stored in the private bucket at
`templates/{id}/{timestamp}-{filename}`, like any inbox attachment, so `GET` answers a
signed URL rather than a public object; a new file nulls `header_media_id`, because the
handle belonged to the old bytes. Deleting is local by default: `?remote=true` also
calls `DELETE {waba}/message_templates?name=…`, which cannot be undone, so the screen
asks first.

### 5.7 Campaigns

Campaigns are the one surface that is **not** a request-scoped fan-out any more. A
send writes one row per contact and answers `202`; the Graph calls happen afterwards
in `services/whatsappCampaignRunner.js`.

| Method | Path | Behaviour |
|---|---|---|
| `GET` | `/campaigns` | newest first, flattens `template.name` into `template_name` |
| `POST` | `/campaigns` | requires `name` |
| `PUT` | `/campaigns/:id` | partial |
| `DELETE` | `/campaigns/:id` | `deleteMany`; the FK cascades the recipient rows |
| `POST` | `/campaigns/:id/preview` | audience count, `connected`, template state, `warning` |
| `POST` | `/campaigns/:id/send` | enqueues, `202`; a future `scheduled_at` parks it instead |
| `POST` | `/campaigns/:id/cancel` | unsent rows → `skipped`, status `cancelled`; `scheduled`/`draft` is parked back to `draft` |
| `POST` | `/campaigns/:id/retry` | `failed` rows → `queued`, attempts reset, `202` |
| `GET` | `/campaigns/:id` | the campaign plus counters derived from its rows |
| `GET` | `/campaigns/:id/recipients` | `?status=` filter, `?take=` ≤ 500, newest change first |

`cancel` carries two meanings, because a campaign that has not started has no rows to
skip: a `scheduled` (or `draft`) row is set back to `draft` and answers "Unscheduled —
back to draft", touching no recipient row and making no Graph call; anything else moves
its unsent rows to `skipped` and ends `cancelled`. That is what the screen's Unschedule
button calls — "Send" again re-parks it.

`POST /campaigns/:id/send`:

1. 404 missing, 400 `TEMPLATE_REQUIRED`, 409 `ALREADY_SENDING`, 409
   `WHATSAPP_NOT_CONNECTED`.
2. A `scheduled_at` in the future stores status `scheduled` and answers `202`; the
   runner's minute tick starts it.
3. Otherwise `runner.begin()` writes the audience rows and returns
   `{campaign_id, status:'sending', total, queued, added, truncated}`.
4. The response does not wait for a single Graph call.

The runner (`services/whatsappCampaignRunner.js`) is the part that does the work:

| Step | Behaviour |
|---|---|
| enqueue | `createMany({ skipDuplicates: true })` over the tag's contacts, capped at `MAX_AUDIENCE` 5000 |
| claim | oldest `queued` rows of the campaign → `updateMany` to `sending` **re-stating** `status:'queued'`, so a second worker takes different rows |
| send | `wa.sendTemplate` and the wamid is written to the row's `meta_id` |
| retry | transport errors, 5xx and rate limits requeue until `attempts` reaches 3; anything else fails immediately |
| pacing | `batch_size` rows, then `batch_size / rating_per_s` seconds (≤30 s); a rate-limit code halves `rating_per_s` |
| counters | `groupBy(['status'])` after every batch, written to the campaign row |
| finish | `sent` when anything was accepted, `failed` when nothing was, `finished_at` set |
| receipts | the webhook's status loop calls `advanceCampaignRecipient`, so `delivered`/`read` move the row and the counters without waiting for a batch |

Template parameters use the same `paramsFor` rule as the inbox: the larger of the
placeholder count and the named variables, `phone`/`mobile` sourced from the row, every
other value from the contact's name.

`started_at`, `finished_at` and `last_error` are the run's trail. `recipients` doubles as
the audience total; `queued`/`sent`/`delivered`/`read_count`/`skipped`/`failed` are the
five states the screen draws.

Both the list and the detail read answer `cost_per_message` and `spend` —
`recipients × cost_per_message`, `null` when the rate is zero. Pricing on the server is
what keeps the table and the panel from quoting two totals for the same audience. Since
nothing is stored, a new rate re-prices every campaign, finished runs included: the
column is an estimate, not an invoice.

Recovery: `start()` (called from `server.js` inside `listen()`) resets orphaned
`sending` rows 20 s after boot and re-drains those campaigns, ticks `scheduled` campaigns
every minute, and sweeps claims older than 15 minutes every 5 minutes. A crash mid-batch
can re-send the rows of that batch — Meta has no idempotency key, so this is stated
rather than hidden.

### 5.8 Chat bots

Two layers. Which one answers depends on one fact — has this workspace ever saved a flow?

| Layer | Storage | Answers when |
|---|---|---|
| the **flow** — cards, rules, settings | one `WhatsAppBotFlow.data` document | a flow has been saved |
| the **keyword rows** | `WhatsAppBot` | no flow has been saved, i.e. every workspace that has not opened the builder yet |

#### The document (`services/botFlow.js`)

```json
{
  "id": "f…", "rootCardId": "c…", "returnCardId": "c…", "handoffMessage": "…",
  "cards": [{ "id": "c…", "name": "Drinks", "title": "…", "info": "…",
              "imageUrls": [], "files": [{ "url": "", "name": "", "kind": "document" }],
              "buttons": [{ "id": "b…", "label": "…", "action": { "kind": "card", "cardId": "c…" } }],
              "bulletChoices": false, "openLabel": "" }],
  "rules": [{ "id": "r…", "triggers": ["menu"], "replyCardId": "c…", "enabled": true }]
}
```

A button's `action.kind` is one of `card` (one sibling), `cards` (up to `MAX_TAP_CARDS` = 5,
all-or-nothing), `link`, `text` (a fixed line) or `handoff` (the owner's line, then silence).

Ceilings are Meta's, plus two this app adds so one card stays one screen: `MAX_CARDS` 60,
`MAX_BUTTONS` 3 (the ceiling for reply buttons — beyond it the renderer switches shape),
`MAX_CARD_IMAGES` 10, `MAX_CARD_FILES` 3, `MAX_BODY_CHARS` 1024, `MAX_TEXT_CHARS` 4096.

`flowProblem(flow)` returns a **sentence**, or null. It is used as both the form message and
the refusal, and every rule in it is a dead end a customer could walk into: an entry card
outside the flow, a button that opens itself, a `cards` run that sends nothing, a rule that
replies with a card nobody wrote, a rule with no trigger. `PUT /bots/flow` refuses with 400
and that sentence; nothing is written.

Rules match **words**, not characters: `wordsOf()` NFKC-normalises, lowercases and collapses
every run of non-letters to one space, then the trigger is matched inside a space-padded
string. So `hi` fires on "HI!!" and never inside "this", and "good morning" is a phrase.
First match in stored order wins, because the owner orders rules the way they want
precedence. A disabled rule, a blank trigger or a deleted card is simply not an answer.

#### Tap routing (`cardTurn`)

A tap carries three kinds of evidence, and they fail independently:

| Evidence | Source | Trusted |
|---|---|---|
| button `id` | `payload.tap.id` (Meta's `button_reply`/`list_reply` id) | first |
| number | a whole message that is `2`, `#2`, `2)`, `2.` | second |
| label | the tap title, or the typed text | last |

`2 people` is an answer, not a pick — `NUMBER_ONLY` is deliberately strict. A tap is answered
by the card that **drew** the button: `sentCard()` walks the thread's last 20 outbound
payloads, because each card was stored with a full flow snapshot (`snapshotOf`). If the
button's card is gone, it falls back to today's flow (`presentCard`), then to positional and
wording evidence against the newest snapshot. A message that is not a pick returns
`{kind:'none'}`, so "do you deliver?" after a menu still reaches the assistant.

#### Routes

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/bots/flow` | 1564 | `{ flow, stored, updated_at }` — when nothing is saved, a draft **derived** from the legacy bots (`deriveFlow`) |
| `PUT` | `/bots/flow` | 1573 | validate, then one upsert on `scope='account'`; 400 with `flowProblem`'s sentence |
| `POST` | `/bots/flow/media` | 1588 | multipart `file` (the field name the client uses), mime whitelist, 16 MB (the shared multer limit; the bucket itself allows 20); answers `{path, url, name, mime, size, kind}` |
| `GET` | `/bots/flow/media` | 1609 | everything under `cards/` in the public bucket |
| `DELETE` | `/bots/flow/media?path=` | 1616 | refuses anything outside `cards/` or containing `..` |
| `GET` | `/bots` | 1630 | legacy rows, newest first |
| `POST` | `/bots` | 1647 | `name` and `reply` required |
| `PUT` | `/bots/:id` | 1657 | partial, 404 on P2025 |
| `DELETE` | `/bots/:id` | 1670 | `deleteMany` |

Declaring order matters: `/bots/flow` is registered **before** `/bots/:id`, or Express would
read `flow` as an id and answer 404 on P2025.

The media bucket is public on purpose — Meta fetches a card's picture by URL when it delivers
the message, so a signed link would expire before the customer's phone asked for it. The
private inbox bucket is a different bucket with different helpers.

#### Answering a customer message

`autoReply()` runs after the inbound row is written, in this order, and stops at the first
branch that has something to send:

1. `!auto_reply && !ai_enabled` → nothing.
2. `conversation.bot_paused_until` in the future → nothing. Two minutes of silence after a
   hand-off, lifted immediately when an operator replies (`sendReply` nulls the column).
3. `!wa.canSend(account)` → nothing; a disconnected number only makes failed rows.
4. **flow saved** and `auto_reply`: `cardTurn` (tap) → `ruleReply` (keyword) → nothing.
5. **no flow** and `auto_reply`: a `new_contact` bot for a first-time contact, else
   `matchBot(body)`; its `hits` increments and the reply is sent as a plain line.
6. `ai_enabled`: `aiReply()` over the last 10 messages, notes and reactions excluded.
7. **flow saved** and `auto_reply`: the greeting — `rootCardId` for a new contact,
   `returnCardId || rootCardId` for a returning one.

The consequence is that saving a flow changes behaviour at exactly one moment: the owner's
save. Until then the keyword rows answer, and the builder shows them as a draft.

#### The renderer (`services/botRender.js`)

One card becomes however many messages Meta allows:

| Shape | When |
|---|---|
| plain text | no buttons |
| bulleted text (`•`) | `bulletChoices` is on, or more than 3 buttons |
| reply buttons | 1–3 buttons, each label clipped to 20 chars |
| list message | 4–10 buttons; row titles clipped to 24, opener to 20 (default "More Options") |
| numbered text + "Reply with a number." | more than 10 |

One picture becomes the interactive header; any additional pictures and all files travel as
separate messages **first**, so the card is the last thing the customer sees. A refused tap
answers "That option is no longer available." rather than going silent.

### 5.9 Contacts

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/contacts` | 1545 | `?search=` over `name` (case-insensitive) or `phone`; max 300; includes `_count.conversations` |
| `POST` | `/contacts/import` | 1566 | one sheet in, one report out: `{ added, total, duplicates, invalid }` |
| `POST` | `/contacts` | 1584 | phone normalised, 409 on duplicate |
| `PUT` | `/contacts/:id` | 1606 | partial, normalises phone, 409 on duplicate |
| `DELETE` | `/contacts/:id` | 1627 | cascades conversations and messages |

`wa.normalizePhone` strips everything but digits and drops a leading country-zero form; it
returns `''` for input it cannot salvage, which every caller treats as "invalid". The import
uses the stricter `utils/phone.js` rule (same one the campaign audience uses): `00`/`0`
prefixes dropped, 6–15 digits, otherwise the row is refused with a reason. A number already in
the workspace is counted under `duplicates` and only has its blank name/email/external id
filled — a name from the customer's own profile is never overwritten by a spreadsheet.

### 5.10 Inbox (15 routes)

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/inbox/stream` | 1434 | SSE |
| `GET` | `/inbox` | 1470 | conversation list, cursor paged |
| `GET` | `/inbox/messages/:id/media` | 1518 | signed URL for one attachment |
| `GET` | `/inbox/:id` | 1603 | thread page + window state |
| `POST` | `/inbox/:id/read` | 1675 | clear badge, send read receipt |
| `POST` | `/inbox/:id/typing` | 1705 | typing indicator + composer presence |
| `PATCH` | `/inbox/:id` | 1729 | `status`, `unread`, `assigned_to` |
| `POST` | `/inbox/:id/reply` | 1849 | free-form text, 24h guarded |
| `POST` | `/inbox/:id/notes` | 1876 | internal note |
| `PATCH` | `/inbox/:id/notes/:noteId` | 1921 | edit note |
| `DELETE` | `/inbox/:id/notes/:noteId` | 1941 | delete note |
| `POST` | `/inbox/:id/react` | 1965 | emoji reaction |
| `POST` | `/inbox/:id/templates` | 2016 | send an approved template |
| `POST` | `/inbox/:id/media` | 2094 | upload and send an attachment |
| `POST` | `/inbox/:id/ai-reply` | 2200 | draft and send an assistant reply |

**`GET /inbox/stream`** — `EventSource` cannot send headers, so the JWT rides in
`?token=`. `resolveStreamUser` verifies it with `JWT_SECRET` and looks the user up (id +
role) exactly as `protect` would; no user → 401. Response headers
`Content-Type: text/event-stream`, `Cache-Control: no-cache`, `Connection: keep-alive`,
`X-Accel-Buffering: no`. Emits `retry: 3000` on open, a `ping` comment every 20 s, an
initial `ready`, and `event: change` frames carrying `{conversation_id, at}`. Registered in
`inboxBus` and removed on `req.on('close')`. Fan-out is a module-level `Set` — **single
instance only**.

**`GET /inbox`** — `?status=open|closed`, `?before=<ISO>`, `?limit=` (default 50, clamp
1…500). Ordered `last_message_at desc`, cursor on that same column (`lt`), `take: limit+1`
so `has_more` costs nothing extra. The embedded last message **excludes** `note` and
`reaction`: an emoji must not stand in for what the customer last said. Returns
`{data, has_more, next_cursor}`.

**`GET /inbox/messages/:id/media`** — if `media_path` exists, `signWhatsAppObject` returns a
short-lived signed URL. Otherwise the bytes are fetched from Meta with `fetchMedia`, copied
into the private `whatsapp-media` bucket via `putWhatsAppObject`, `media_path` is written
back, and the signed URL returned. This exists because Meta's media handle expires; a thread
opened a week later must still render. 404 when the row carries no attachment.

**`GET /inbox/:id`** — `?before=`, `?limit=` (default 60, clamp 20…200). Messages ordered
`created_at desc` for the cap, then **reversed** into reading order. `reaction` rows are
excluded from the page (the emoji is attached to its bubble) but a reaction still updates
`last_message_at` so the list can see the latest touch. Two extra reads in parallel:

- every `quoted_id` referenced by the page, resolved into a `quoted` snippet (quotes may sit
  outside the loaded page);
- the newest `direction:'in'` row, which produces the 24-hour window object.

```js
window: {
  open: expiresAt > now,
  last_inbound_at,
  expires_at,      // last_inbound_at + 24h
}
```

The composer uses this to disable free-form text before the operator types a paragraph Meta
will refuse.

**`POST /inbox/:id/read`** — sets `unread: 0` and posts `markReadOnMeta` for the newest
inbound wamid. A Graph refusal is logged and does **not** fail the badge clear — the badge
is ours, the blue ticks are Meta's.

**`POST /inbox/:id/typing`** — `sendTyping(account, wamid)` inside an authenticated socket
window. Best-effort, never fails the UI.

**`PATCH /inbox/:id`** — any of `status` (`open`/`closed`), `unread`, `assigned_to`
(`User.id` or null). Assigning to someone else fires `notify()` on the handover. Every
change publishes to `inboxBus`, so a second operator's list updates immediately.

**`POST /inbox/:id/reply`** — the guarded send:

```js
const lastInbound = …newest direction:'in';
const open = lastInbound && Date.now() - lastInbound.created_at.getTime() < CUSTOMER_WINDOW_MS;
if (!open) {
  // row is still written, as `status:'failed'`, with the reason:
  // 'Outside the 24-hour window — send an approved template instead.'
}
```

Inside the window: `wa.sendText`, row written `status:'sent'` with `meta_id`, conversation
`last_message_at` bumped, `announce()`. `quoted_id` is accepted and resolved to Meta's own
`message_id`; a row that never reached Meta (a note, or history without a wamid) travels
unquoted rather than failing.

**Notes** — `message_type:'note'`, `kind:'note'`, `direction:'out'`, `author_id` from
`req.user.id`, never sent to Meta, never shown to the customer, excluded from the list
preview, and — deliberately — **does not move `last_message_at`**: the list must keep showing
what the customer last said, not what the team told each other. `PATCH`/`DELETE` are scoped by
`conversation_id` in the `where`, so a note id from another thread cannot be edited.

**`POST /inbox/:id/react`** — body `{message_id, emoji}`. The target must belong to this
conversation (404) and must carry a `meta_id` — a message that never reached Meta cannot be
reacted to (400 `NOTHING_TO_REACT_TO`). Requires `canSend` (400 `NOT_CONNECTED`). Calls
`wa.sendReaction(account, phone, wamid, emoji)` and writes the emoji onto the **target
message's own `reaction` column** — no extra row. An empty emoji clears the column, which is
how Meta removes a reaction. (Inbound reactions *do* arrive as `message_type:'reaction'` rows;
they are excluded from previews and from the thread page.)

**`POST /inbox/:id/templates`** — body `{template_id, variables[]}`. This is the *only* way
to reach a customer outside the 24-hour window. Resolves the template and refuses anything
whose `status !== 'approved'` with **400 `TEMPLATE_NOT_APPROVED`** before any Graph call. The
variable count must equal `template.variables.length` exactly (400 `TEMPLATE_VARIABLES`, with
the expected and received counts in the message) — Meta rejects a mismatch and a half-filled
template reads badly. The local bubble body is rendered with `fillTemplate()`; then
`sendTemplate` runs. A missing connection or a Meta refusal does **not** throw: the row is
written with `status:'failed'` and the reason in `error`, exactly like a text reply, so the
thread shows what happened. The conversation is reopened and the response is 201
`{message, delivered, error}`.

**`POST /inbox/:id/media`** — `multipart/form-data`, field `file`, `multer` memory storage,
**16 MB**, one file; `LIMIT_FILE_SIZE` becomes a 400 "Files are limited to 16 MB". Media is a
free-form message, so it obeys the **same 24-hour window** as text. Flow: `mediaTypeOf(mime)`
→ `uploadMedia` (`POST /{phone_number_id}/media`) → `sendMedia` with the media id, optional
`caption` (≤1024) and `quoted_id` resolved to a `meta_id` → `putWhatsAppObject` copies the same
bytes into the private bucket → row written as `message_type:'media'` with `kind`, `media_mime`,
`media_name`, `media_size`, `media_path`.

Every outcome — not connected, window closed, Graph refusal — is recorded with
`status:'failed'` and the reason, and answered **201** with `{message, delivered:false, error}`.
The customer's copy of the file must not be retried into a duplicate, and the thread must show
what happened. A storage failure after a successful send is swallowed: the message already
reached the customer, so it must not be downgraded. `body` holds the caption, or the filename
when there is no caption, so a column of attachments still reads as what was sent.

**`POST /inbox/:id/ai-reply`** — body `{question?}`. When no question is supplied it takes the
newest inbound message; context is the last 10 messages **excluding notes and reactions** (so
the model is never told that the team's private note was something the customer said),
reversed to chronological order. Calls `wa.aiReply` and sends the answer through the same
`sendReply` path as a manual reply — therefore it obeys the 24-hour window, and a row that
cannot go out is stored `failed` with the reason rather than thrown. Always **201** with the
stored message plus `{delivered, error, provider, configured, degraded}`.

### 5.11 Analytics

`GET /analytics?days=` (2246). `days` clamps to **7…90** (default 30). Returns:

| Key | Meaning |
|---|---|
| `window_days` | the clamped value |
| `totals.inbound` / `outbound` | messages in the window |
| `totals.contacts` | all contacts |
| `totals.open_conversations` / `unread` | current, not windowed |
| `totals.delivered` / `delivery_rate` | delivered out of outbound, percentage |
| `series[]` | one point per day: `{date, inbound, outbound}` |
| `status_breakdown[]` | message `status` counts |
| `type_breakdown[]` | `message_type` counts |
| `campaigns` | `{total, draft, sent, recipients, delivered, failed}` |
| `templates_by_status[]` | template `status` counts |
| `top_bots[]` | bots by `hits` |
| `ai_configured` | boolean |

Every number is aggregated from raw `WhatsAppMessage` / `WhatsAppCampaign` rows **at request
time**. Nothing is pre-aggregated, so a 90-day window on a busy number scans the whole
message table. See §9.

### 5.12 Team & permission

| Method | Path | Line | Behaviour |
|---|---|---|---|
| `GET` | `/team` | 2330 | joins `User` for `name`, `email`, `erp_role`, `is_active`; a deleted user renders as "Removed staff" |
| `GET` | `/team/candidates` | 2358 | active ERP users not yet added, roles `owner/manager/waiter/chef/delivery` |
| `POST` | `/team` | 2374 | `{user_id, role}`; role limited to `admin/agent/viewer`, defaults `agent`; 409 on duplicate |
| `PUT` | `/team/:id` | 2393 | role only |
| `DELETE` | `/team/:id` | 2409 | removes the label |

**These roles are labels.** Nothing reads `WhatsAppTeamMember.role` when authorising a
request. Every route above is gated by `authorize('owner','manager')` from the ERP. A
"viewer" can currently send campaigns, disconnect the number and delete templates. Closing
this is the largest correctness task in the remaining scope.

---

## 6. `services/whatsappService.js` — function index

1377 lines, one `module.exports` at the end. This is the **only** module allowed to call Meta.
Routes never build a Graph URL.

**Core**

| Export | Behaviour |
|---|---|
| `WhatsappError` | `{message, code, status, errors, checks}`; every Graph failure becomes one |
| `normalizePhone(value)` | digits only, strips `+`, spaces, dashes; `''` when unusable |
| `generateVerifyToken()` | `wa_` + 16 random bytes hex |
| `getAccount()` | `prisma.whatsAppAccount.findFirst()` |

**Secrets**

| Export | Behaviour |
|---|---|
| `sealSecret(plain)` | delegate to `secretBox.seal` |
| `openSecretOrNull(cipher)` | `null` instead of throwing — a key rotation must not 500 a read |
| `accessTokenOf(row)` | cipher first, legacy plaintext second |
| `verifyTokenOf(row)` | same order |
| `hasAccessToken(row)` | boolean, no decryption leak |

**Graph**

| Export | Behaviour |
|---|---|
| `graphRequest(version, path, {method, token, body})` | 12 s `AbortSignal.timeout(12000)`, bearer auth, JSON, throws `WhatsappError` with Meta's `error.message` / `code` |
| `graphVersionOf(account)` | account pin → env → `v23.0` |
| `getPhoneNumber(account, id)` | the check that proves the token and the number belong together |
| `getBusinessAccount(account, wabaId)` | proves the WABA |
| `subscribeApp(account)` | `POST /{waba}/subscribed_apps` |

**Verification**

| Export | Behaviour |
|---|---|
| `CHECK_ORDER` | `['accessToken','phoneNumberId','appId','appSecret','graphVersion','businessAccountId','verifyToken','subscription']` |
| `runChecks(input)` | runs all eight, returns `{ok, checks[], summary}`; advisory checks never fail the verdict |
| `validateConnectInput(body)` | shape and range validation before any network call |
| `connectAccount(account, body)` | checks → seal → single `upsert` → return verdict |
| `rotateVerifyToken(account)` | new token, clears `webhook_verified_at` |
| `subscribeAccount(account)` | re-subscribe, no credential change |
| `listSubscriptions(account)` | reads `subscribed_apps` |
| `resetAccount(account)` | best-effort unsubscribe, then erase |

**Liveness**

| Export | Behaviour |
|---|---|
| `status(account, {force})` | cached 5 min (`STATUS_TTL_MS`); `force` re-asks Meta |
| `stageOf(account)` | `details` / `webhook` / `live` / `error` |
| `deriveStatus(account)` | `connected` when receiving, `error` when blamed, else `disconnected` |
| `canSend(account)` | access token present **and** stage ≥ webhook |
| `noteEvent(account)` | `last_event_at = now`, `event_count += 1` |
| `noteFailure(account, err)` | stored sentence + `failure_reason` for the error panel |
| `verifyAccount(account)` | the forced path behind `/account/verify` |

**Sending**

| Export | Behaviour |
|---|---|
| `sendText`, `sendReaction`, `sendTemplate` | `POST /{phone_number_id}/messages` |
| `mediaTypeOf(mime)` | `image` / `video` / `audio` / `document` / `sticker` |
| `uploadMedia(account, buffer, mime, name)` | `POST /{phone_number_id}/media`, returns the media id |
| `sendMedia(account, to, {mediaId, kind, caption, quotedId, filename})` | message with a media object |
| `sendLinkMedia(account, to, {type, link, caption, filename})` | a media message by public URL — no upload, which is how a card's files travel |
| `sendInteractive(account, to, interactive)` | a card's buttons or list |
| `fetchMedia(account, mediaId)` | resolves Meta's URL then downloads the bytes |
| `markReadOnMeta(account, wamid)` | blue ticks |
| `sendTyping(account, wamid)` | typing indicator |
| `listTemplates(account)` | walks `/{waba}/message_templates` |
| `pushProfile(account, profile)` | best-effort profile update at Meta |

**Assistant**

| Export | Behaviour |
|---|---|
| `aiConfigured()` | a key exists |
| `aiVendor()` | `{name, baseUrl, model}` for whichever key is present — OpenAI first |
| `aiReply({question, settings, businessName, history})` | provider call, else knowledge-base answer |
| `fallbackAnswer(question, knowledge)` | deterministic keyword overlap, `provider:'knowledge-base'`, `configured:false` |
| `matchBot(bots, text)` | first enabled keyword hit |

---

## 7. Credential sealing and the encryption key

`utils/secretBox.js`:

```
MIN_KEY_CHARS = 32
key   = sha256(process.env.WHATSAPP_ENCRYPTION_KEY)     // derived lazily, never stored
alg   = aes-256-gcm
out   = 'v1.' + b64url(iv) + '.' + b64url(tag) + '.' + b64url(ciphertext)
```

`isConfigured()` is the single gate. When the key is absent or shorter than 32 characters:

- `server.js` prints `[WhatsApp] WHATSAPP_ENCRYPTION_KEY is not set …` at boot, beside the
  other startup warnings;
- `PUT /account` answers **503** `ENCRYPTION_KEY_MISSING` instead of writing plaintext;
- `POST /account/connect` throws `WhatsappError('ENCRYPTION_KEY_MISSING')`;
- `POST /webhook` rejects every delivery (`APP_SECRET_UNREADABLE`).

The key is infrastructure, **not** the Meta App Secret. It must be identical in local
`.env` and in the deployed environment: a secret sealed under one key cannot be opened by a
server holding another. Rotating it invalidates every stored `*_cipher` until the operator
re-enters the credentials — which `UNREADABLE` makes visible rather than silent.

---

## 8. Connection: eight checks, three stages

`connectAccount` is verify-then-store. Nothing is written unless `runChecks` is clean.

| Check | Proves | Required |
|---|---|---|
| `accessToken` | Graph accepts the bearer token | **yes** |
| `phoneNumberId` | that id exists and belongs to this token | **yes** |
| `appId` | the app id is well-formed | advisory |
| `appSecret` | 32+ hex characters | advisory |
| `graphVersion` | the version answers | **yes** |
| `businessAccountId` | the WABA exists for this token | **yes** |
| `verifyToken` | a token exists to hand Meta | advisory |
| `subscription` | `subscribed_apps` lists this app | advisory |

Advisory checks report their state but never flip `ok`. The verdict is
`{ok, checks[], summary}`; on failure the route returns **400 `CHECKS_FAILED` with all eight
checks**, so the screen can point at the field Meta refused instead of a bare sentence.

`blame(error)` maps Meta's codes to the field that caused them — `190/102/463/467/401` →
access token, `100/803` → phone number id or WABA, `400` + version text → graph version.
That mapping is what fills `failure_reason` in the error panel.

### Stages

```
details ──connect ok──► webhook ──handshake (GET /webhook)──► live
   │                       │                                    │
   └──────── error ◄───────┴────────────── Meta rejects ────────┘
```

| Stage | Condition | What the screen shows |
|---|---|---|
| `details` | no verified credentials | the credentials form, step 1 |
| `webhook` | credentials verified, no handshake yet | callback URL + verify token to paste, step 2 |
| `live` | `webhook_verified_at` set, or events received | the live card, step 3 |
| `error` | `failure_reason` present after a forced re-check | the reason and "Check again" |

`isReceiving` is `webhook_verified_at != null || event_count > 0`. A number that receives
events is live even if the handshake timestamp was somehow lost.

`status` caches for `WHATSAPP_STATUS_TTL_MS` (default 300000 ms) so the sidebar chip does not
spend a Graph round-trip per render; `POST /check` and `/account/verify` pass `force:true`.

---

## 9. Performance

Measured, in this repository and this environment:

| Metric | Value |
|---|---|
| Frontend production build | exit 0, **2051 modules, 22.3 s** (browserslist warning only) |
| `GET /api/health` | `latency_ms` **754–781**, `database: up` |
| `/overview` cold | one `Promise.all` of 12 queries; the conversation query is the expensive one |
| Inbox list first page | 1 query + 1 included join; 50 rows |
| Thread page | 3 queries (conversation+page, quotes, last inbound) |
| Analytics, 30 days | full scan of `WhatsAppMessage` in the window |

Not measured: route latency under load, Graph round-trip time, SSE connection count
ceilings. Nothing here is a claim about production throughput.

### Where it will break first

1. **`GET /analytics` at 90 days.** Four aggregates plus a grouped series over an unindexed
   `created_at` on `WhatsAppMessage`. A busy number is millions of rows. Fix: a daily rollup
   table (the standalone product has `TemplateDailyStat`, `PricingDailyStat`,
   `AnalyticsSyncState` — the pattern already exists in `whatsappaotms/Backend/src/analytics`).
2. **`GET /inbox` with a `status` filter.** `where: {status}` + `orderBy last_message_at`
   wants a composite index on `(status, last_message_at desc)`.
3. **One Graph call at a time is still true — but no longer inside a request.** The runner
   sends batches sequentially at `rating_per_s`, so a 500-contact campaign is still ~2.5
   minutes of wall clock; what changed is that the HTTP response is `202` in under 300 ms,
   every row is recorded, and a restart resumes instead of losing the tail. Raising
   `rating_per_s` (or adding a bounded pool) is the next lever, not a rewrite.
4. **SSE is single-instance.** `inboxBus` is a process-local `Set`; a second Render instance
   silently halves live updates.
5. **Media is a double copy.** Upload path holds the buffer in memory (16 MB), sends to Meta,
   then uploads the same buffer to Supabase in the same request.
6. **`/overview` on every sub-tab switch** re-runs 12 queries because the shell reloads the
   aggregate rather than reading cached numbers.

### Indexes that should exist

```prisma
@@index([last_message_at])
@@index([status, last_message_at])
@@index([conversation_id, created_at])
@@index([direction, created_at])
@@index([meta_id])            // webhook idempotency lookup
```

`meta_id` matters most: every inbound delivery does an existence check on it.

---

## 10. Failure modes

| Symptom | Cause | Where it surfaces | Recovery |
|---|---|---|---|
| `APP_SECRET_MISSING` in logs, nothing in the inbox | credentials saved but the app secret was never entered | webhook 403 | enter the app secret on the WhatsApp tab |
| `SIGNATURE_INVALID` on every delivery | wrong app secret, or a proxy rewrote the body | webhook 403 | compare against Meta → App → Settings → Basic |
| GET `/webhook` answers 403 | verify token drift, or the row has none and no env fallback | Meta's panel | `POST /verify-token/rotate`, paste the new token |
| Step 2 never completes | callback URL unreachable, or path is wrong | wizard spins 2 min then says so | `POST /check/webhook` names the three cases |
| Free-form reply refused | >24 h since the customer's last message | 400 with the reason | send an approved template |
| `Unconfirmed` outbound rows | Meta never reported delivery | receipt job after 15 min | inspect; usually a bad number |
| `P2022` on every query | a migration was committed but not applied | 500 on all routes | `npm run db:deploy`, then `npx prisma generate` |
| Campaign `failed` == `recipients` | template not approved, or parameter count mismatch | campaign row | `POST /templates/sync`, fix `variables` |
| Attachment 404 | message carries no media, or the bucket upload failed | thread | re-send |
| `ENCRYPTION_KEY_MISSING` | key unset, <32 chars, or different from the sealing key | 503 on write | set the same key in every environment |

---

## 11. Parity with the standalone product (`whatsappaotms/`)

The standalone product is a NestJS + Next.js SaaS with workspaces, billing, Instagram and
CRM. The ERP module is the restaurant-scoped subset of it, minus tenancy, plus the ERP's own
auth.

| Standalone (NestJS) | ERP equivalent | Parity |
|---|---|---|
| `whatsapp.controller.ts` `v1/whatsapp` — connect, status, subscribe, embedded signup, coexistence, QR codes | `routes/whatsappAutomation.js` §5.3 | **partial** — no embedded signup, no coexistence, no QR view |
| `whatsapp-webhook.controller.ts` `v1/whatsapp/webhook` | `POST /webhook` | **at parity** — HMAC over raw bytes, per-account secret |
| `inbox.controller.ts` `v1/inbox` — page, thread, send, media, notes, templates, status, card panel, mode switcher | §5.10 | **at parity** for page/thread/send/media/notes; `card-panel` and `mode-switcher` are not ported |
| `templates.controller.ts` `v1/templates` — draft, submit for approval, media header upload, status polling, analytics | §5.6 | **at parity** for draft/submit/media/status; template analytics is not ported |
| `campaigns.controller.ts` `v1/campaigns` — engine, runner, per-recipient rows, spend | §5.7 | **at parity** except per-campaign CSV export |
| `bots.controller.ts` `v1/agents/:id/bot` — flows, cards, taps, rules, shifts, snapshots | §5.8 | **at parity** for the flow document: cards, buttons, rules, tap routing, snapshots, hand-off. Not ported: shifts (business-hours mode switching) |
| `agents.controller.ts` `v1/agents` — agents, runs, reply modes, pause lifecycle | §5.5 | **partially** — one assistant, no runs, no pause lifecycle |
| `agents/knowledge.*` — sources, chunks, embeddings, sweep, OCR, language detect | none | **gap** — one 8000-char text field |
| `analytics.controller.ts` `v1/analytics` — spend, sync state, daily rollups | §5.11 | **gap** — raw aggregation, no rollups |
| `business.controller.ts` `v1/business` | §5.4 | **at parity** |
| `workspaces.controller.ts` `v1/workspaces` + roles guard | §5.12 | **gap** — labels only, no guard |
| `crm/*` — pipeline, tasks, lead alerts, round robin | none | out of scope (ERP has its own orders) |
| `instagram/*` | none | out of scope |

The exact behaviour each gap needs is specified in
[MASTER_PROMPT.md](./MASTER_PROMPT.md).
