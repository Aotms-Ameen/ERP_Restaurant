# MASTER PROMPT — WhatsApp Automation, completion brief

This is the working brief for taking the WhatsApp Automation module from *inbox-complete* to
*product-complete*. It is written to be handed to an implementing agent as-is.

Read it top to bottom before touching a file. Section 4 states exactly what already works;
everything after that is the work.

> This file is also the source for a future `master.md`. If you are writing that document,
> keep the section numbering and lift §1–§4 verbatim — they are the facts everything else
> depends on.

---

## 0. How to use this

1. Read `README.md`, `BACKEND.md`, `FRONTEND.md` in this folder. They describe the code as it
   is, not as it was planned.
2. Pick a work package from §5. Do not start two at once except Phase 0.
3. Follow §6 for every package (migration, indexes, env, verification). They are not optional.
4. Do not close a package until its acceptance list in §5.x is met and §8 holds.
5. Do not rewrite working behaviour. The connection wizard, the webhook and the inbox are
   finished and verified; the brief below extends them, it does not replace them.

---

## 1. System brief

| | |
|---|---|
| Frontend | Vite + React 19 SPA, `https://erp.aotms.com`, module at `?tab=automation&sub=<section>` |
| Backend | Express 4 + Prisma 6 + Postgres (Supabase), `https://restaurent.aotms.com` |
| Module base path | `/api/whatsapp-automation` |
| Webhook | `https://restaurent.aotms.com/api/whatsapp-automation/webhook` |
| Meta API | Graph `v23.0` (pinned per connection) |
| Auth | ERP JWT; `protect` + `authorize('owner','manager')` on every admin route |
| Storage | Supabase `whatsapp-media` (private, signed URLs) |
| Deploy | Render (API, single instance) + Vercel (frontend) |

### Non-negotiables

1. **One workspace, one number.** Do not introduce tenancy. `WhatsAppAccount`,
   `WhatsAppProfile`, `WhatsAppSettings` stay singletons.
2. **The browser never holds a credential.** Access token leaves 4 characters; the app secret
   leaves nothing; only the verify token is returned in full.
3. **Nothing is persisted until Meta accepts it** on the connect path. Keep verify-then-store.
4. **The webhook is fail-closed.** Signature over the raw bytes, per-account secret, four
   distinct rejection codes. Never add a path around it.
5. **Inbound always answers 200** once authenticated, even if storage failed. Meta replays a
   non-2xx and duplicates rows.
6. **Migrations are additive.** No column drops, no renames in place; add a column, backfill,
   switch reads, then stop writing the old one. Render never runs migrations — they are
   applied with `npm run db:deploy` **before** the code ships, then `npx prisma generate`.
7. **Design system is `gl-*`.** White glassmorphism: `#FFFFFF` surfaces, `#F8FAFC` sunken,
   `#EA580C` accent. No new colour literals in panes; no new UI library.
8. **No new runtime dependency without a stated reason.** Charts are divs; retrieval is a
   Postgres query. If a package is genuinely required, say why in the commit body.
9. **Windows dev.** PowerShell 5.1: `;` not `&&`. Do not assume bash.
10. **Do not commit unless asked.** Do not add docs the user did not ask for.

### Files you own

```
biryanibox-backend/routes/whatsappAutomation.js        (2417)
biryanibox-backend/services/whatsappService.js         (1378)
biryanibox-backend/services/whatsappReceipts.js        (83)
biryanibox-backend/services/whatsapp*.js               (new, one per work package)
biryanibox-backend/utils/*                             (inboxBus, secretBox)
biryanibox-backend/prisma/schema.prisma + migrations/*
biryanibox-frontend/src/components/whatsapp/*
biryanibox-frontend/src/services/api.js                (whatsappAutomationAPI only)
biryanibox-frontend/src/pages/Dashboard.jsx            (sidebar/route joints only)
```

Do not touch other domains' routes, other dashboard tabs, or the customer-facing pages.

---

## 2. What is finished (do not rebuild)

| Surface | State | Evidence |
|---|---|---|
| Connection wizard | 3 stages, 8 checks, verify-then-store, rotate, re-subscribe, self-test of the callback | `WhatsAppPane` 306–801, routes §5.3 |
| Webhook | fail-closed HMAC, routing by phone number id → WABA → single row, idempotent on `meta_id`, 200-always | routes §5.1 |
| Secrets | AES-256-GCM, `v1.iv.tag.ct`, key ≥32 chars, `UNREADABLE` on rotation | `utils/secretBox.js` |
| Inbox | SSE + 6 s poll, cursor paging both ways, optimistic send, media with signed URLs, notes with authorship, reactions, quoting, typing, read receipts, template send, AI draft | `InboxPane` 530–1547, routes §5.10 |
| Receipt repair | 15-min stale sweep + subscription repair, every 10 min | `services/whatsappReceipts.js` |
| Overview, Analytics (raw), Business profile, Team roster, Bots (keyword) | working, verified | this folder |
| Templates | builder + rule check, submit to Meta, media header upload, verdict sync, duplicate, remote delete | BACKEND §5.6 |
| Campaigns | recipient-level engine: `202` send, per-row retry, cancel/unschedule, resume, derived counters, priced estimate | BACKEND §5.7 |

Anything marked **gap** in BACKEND.md §11 is in scope. Anything else is not.

---

## 3. State matrix

| Section | Today | Target | Package |
|---|---|---|---|
| Campaigns | **done** — recipient rows, runner, 202, cancel/retry/unschedule, resume, derived counters, spend estimate, live schedule countdown | per-campaign CSV export | WP1 |
| Templates | **done** — builder + rules, submit, media header upload, status sync, duplicate, remote delete | template analytics | WP2 |
| Chat bots | keyword → text | trigger types, priority, menu/buttons, runs, pause on human reply | WP3 |
| AI assistant | one 8000-char field, one prompt | sources + chunks + retrieval + reply modes + runs + citation | WP4 |
| Analytics | raw aggregation per request | daily rollups, template performance, spend | WP5 |
| Team | labels | enforced permissions + audit log | WP6 |
| Business profile | 5 text fields | full Meta profile, photo, validation, diff view | WP7 |
| Foundations | — | indexes, audit log, permission skeleton | Phase 0 |

---

## 4. Phase 0 — foundations (do this first, alone)

### 4.1 Indexes

```prisma
model WhatsAppConversation {
  @@index([last_message_at])
  @@index([status, last_message_at])
  @@index([assigned_to])
}
model WhatsAppMessage {
  @@index([conversation_id, created_at])
  @@index([direction, created_at])
  @@index([meta_id])
  @@index([message_type, created_at])
}
```

`meta_id` is the idempotency lookup on every inbound delivery — it is the single most
valuable index in the module. Ship it as `20261214xxxxxx_whatsapp_perf_indexes`.

### 4.2 Audit log

```prisma
model WhatsAppAuditLog {
  id         String   @id @default(dbgenerated("substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)"))
  actor_id   String?
  action     String              // 'account.disconnect', 'campaign.send', 'template.submit', …
  target     String?             // entity id
  meta       Json      @default("{}")
  created_at DateTime  @default(now())
  @@index([created_at])
  @@index([action, created_at])
}
```

`utils/whatsappAudit.js` exposes `record(req, action, target, meta)` — fire-and-forget,
never throws, never blocks the response. Call it from every destructive or outbound action:
connect, disconnect, rotate, campaign send/cancel, template submit/delete, team change,
profile push, bot delete.

### 4.3 Permission middleware skeleton

`middleware/whatsappAccess.js` exporting `whatsappPerm(permission)` and `requireConnected`.
WP6 fills the matrix; Phase 0 only wires it so no new route is written without a permission.

### 4.4 Acceptance

- `npm run db:deploy` on a copy applies cleanly; `npx prisma generate` succeeds.
- `EXPLAIN` on the inbox list query shows the composite index in use.
- One audit row is written for a disconnect, and its write failure does not change the
  response.

---

## 5. Work packages

### WP1 — Campaigns ("the Wavrio campaigns" of the brief)

> **Status: closed.** `services/whatsappCampaignRunner.js`,
> `whatsapp_campaign_recipients` (migration `20261214090000`), and the campaign routes in
> BACKEND §5.7. Verified by a stubbed run: 3 rows → 2 `sent` (one after three attempts),
> 1 `failed` with its Meta reason, cascade delete clean.
>
> The close-out is in as well: `cost_per_message` on settings prices `spend` server-side,
> the pane shows it per row and in the detail, a scheduled row ticks down to its send
> (`useNow`/`countdown`), and `POST /campaigns/:id/cancel` now puts a parked campaign back
> to `draft` instead of pretending to stop rows it never wrote — the pane labels it
> Unschedule. Verified end to end: rate ₹2, Send on a future `scheduled_at` → "Scheduled
> for 2026-12-14T04:30:00.000Z" (10:00 IST), countdown 13:45:14 → 13:45:11, Unschedule →
> "Unscheduled — back to draft", 3 recipients priced ₹6. No Graph call was made.

**Goal.** A campaign is a durable job with a row per recipient, visible progress, resumability,
cancellation and honest counters. Today it is one `for` loop inside a request.

#### Data

```prisma
model WhatsAppCampaign {
  // …existing…
  total        Int       @default(0)
  queued       Int       @default(0)
  sent         Int       @default(0)
  delivered    Int       @default(0)
  read         Int       @default(0)
  failed       Int       @default(0)
  started_at   DateTime?
  finished_at  DateTime?
  last_error   String?
  batch_size   Int       @default(20)
  rating_per_s Int       @default(10)   // Meta throughput tier
  recipients   WhatsAppCampaignRecipient[]
}

model WhatsAppCampaignRecipient {
  id          String   @id @default(dbgenerated("substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)"))
  campaign_id String
  contact_id  String
  phone       String
  status      String   @default("queued")  // queued|sending|sent|delivered|read|failed|skipped
  attempts    Int      @default(0)
  error       String?
  meta_id     String?
  sent_at     DateTime?
  delivered_at DateTime?
  read_at     DateTime?
  updated_at  DateTime @updatedAt
  campaign    WhatsAppCampaign @relation(fields: [campaign_id], references: [id], onDelete: Cascade)
  @@unique([campaign_id, contact_id])
  @@index([campaign_id, status])
  @@index([meta_id])
}
```

`WhatsAppCampaign.recipients` keeps its `Int` meaning (audience size); the new `total` mirrors
it. Resolve that duplication in the first migration (backfill `total = recipients`) and read
`total` afterwards.

#### Behaviour

`POST /campaigns/:id/send`

1. `requireConnected`.
2. Template must be `approved` (see WP2). 400 `TEMPLATE_NOT_APPROVED`.
3. Audience = explicit `contact_ids[]` when supplied, else contacts carrying
   `audience_tag`, else all contacts. Empty audience → 400 `EMPTY_AUDIENCE`.
4. In one transaction: delete recipients with `status: 'queued'`, bulk-insert one row per
   contact (`createMany`, `skipDuplicates`), set `status: 'sending'`, `started_at`, counters.
5. Return **202** `{data: {campaign_id, total, queued}}`. The request does not send anything.

`services/whatsappCampaignRunner.js` — a single process-wide loop, started from
`server.js` like the receipt job:

```js
const TICK_MS = 1000;
// each tick: claim at most batch_size rows atomically
await prisma.$transaction(async (tx) => {
  const rows = await tx.$queryRaw`
    SELECT id FROM "WhatsAppCampaignRecipient"
    WHERE status = 'queued' AND campaign_id = ${campaignId}
    ORDER BY id LIMIT ${batchSize} FOR UPDATE SKIP LOCKED`;
  …
});
```

Rules:

- Pace at `rating_per_s` (default 10/s) with a token bucket; on Meta error `131056` (throughput)
  halve the rate and retry the batch.
- Per recipient: `status:'sending'` → `sendTemplate` → `sent` + `meta_id` + `sent_at`; on error
  `attempts += 1`, `error` set. Retry up to **3** attempts with 2^n seconds jitter, then
  `failed`.
- Counters are **derived** after each batch (`GROUP BY status`), never incremented blind.
- When no `queued` or `sending` rows remain: `status:'sent'` (or `'failed'` when every row
  failed), `finished_at`.
- Resumable: on boot, any campaign with `status:'sending'` older than 5 minutes is picked up
  again. A crash loses at most one batch.
- Cancellable: `POST /campaigns/:id/cancel` flips `queued` rows to `skipped`.

`POST /campaigns/:id/preview` → `{total, sample:[{name, phone}×20], skipped_duplicates}` — the
operator sees people, not a number.

Scheduling: `POST /campaigns` may carry `scheduled_at`. A 60 s tick promotes
`scheduled_at <= now && status:'draft'` to `status:'sending'` and enqueues. A `scheduled_at`
in the past is rejected at write time.

Delivery receipts: the webhook resolves `meta_id` against
`WhatsAppCampaignRecipient` **and** `WhatsAppMessage`, and updates
`sent → delivered → read` with timestamps. This is what makes the counters true.

Spend: `total × cost_per_message` from `WhatsAppSettings.cost_per_message` (new `Decimal?`),
shown in the campaign card and in analytics.

#### Frontend

- Campaign card: a stacked bar `delivered / sent / failed / queued` with live numbers while
  `status === 'sending'` (poll every 3 s, stop on `sent`/`failed`).
- Detail view (`CampaignsPane` → row → sheet): recipient table with status, attempts, error,
  `meta_id`; filter by status; **Retry failed** (`POST /campaigns/:id/retry`) and **Cancel**.
- Composer: template picker shows the variable names and requires a value per variable; a
  preview bubble renders the final text for the first recipient.
- Sync a `scheduled` campaign's countdown.

#### Acceptance

- Sending 200 recipients returns in <300 ms and the UI shows progress within 5 s.
- Killing the API mid-send and restarting completes the campaign with no duplicate `meta_id`.
- Counters equal `GROUP BY status` at all times.
- A failed recipient carries Meta's own message, not "failed".
- Cancel leaves `queued → skipped` and no further sends occur.

---

### WP2 — Templates (submission, media headers, status)

> **Status: closed.** Migration `20261214120000_whatsapp_template_submission` (applied),
> `services/whatsappTemplateRules.js`, `services/whatsappTemplateSubmit.js` and the eleven
> template routes in BACKEND §5.6. Verified in the browser against a live number without a
> single Meta write: a two-placeholder draft was refused for missing samples and passed
> once they were filled, an IMAGE header with no file failed on `header_media_path`, and
> an approved row opens as one disabled `fieldset` with only "Duplicate as draft" live.
> No template was submitted for review.

**Goal.** A template can be authored, submitted and tracked inside the ERP. Today it can only
be imported, which is why every real change means leaving for Meta's panel.

#### Data

```prisma
model WhatsAppTemplate {
  // …existing…
  meta_id         String?
  meta_status     String?    // PENDING|APPROVED|REJECTED|PAUSED|DISABLED
  rejected_reason String?
  submitted_at    DateTime?
  synced_at       DateTime?
  buttons         Json       @default("[]")
  header_type     String     @default("NONE")   // NONE|TEXT|IMAGE|VIDEO|DOCUMENT|LOCATION
  header_media_path String?
  header_media_id String?
  body_examples   String[]   @default([])
  category        String     @default("MARKETING")
}
```

Keep `status` (local workflow: `draft` → `submitted` → `approved` / `rejected`) and
`meta_status` (Meta's answer). Never overwrite `status` from `meta_status` without mapping —
a local draft is not "rejected".

#### Validation before submit (`services/whatsappTemplateRules.js`)

Shared shape with `rules.ts` in `whatsappaotms/frontend/src/features/templates`:

| Field | Rule |
|---|---|
| name | lowercase `snake_case`, ≤512, no spaces, not ending in `_` |
| language | BCP-47 (`en`, `en_US`, `hi`) |
| category | `MARKETING` \| `UTILITY` \| `AUTHENTICATION` |
| header (text) | ≤60 chars, at most one variable |
| header (media) | `header_type` set, `header_media_path` present |
| body | 1–1024 chars, variables `{{1}}…{{n}}` contiguous from 1, no leading/trailing variable, no `{{0}}`, no variable in two places with different meaning |
| footer | ≤60 chars, no variables |
| buttons | ≤10 total, ≤3 quick replies; URL buttons need `{{1}}` at the end only |
| examples | one sample per body variable (Meta rejects without them) |

`POST /templates/:id/submit` returns 400 with `{field, message}` per violation, all at once —
the editor highlights each field.

#### Submission

`POST /templates/:id/submit`

```js
await graphRequest(version, `/${wabaId}/message_templates`, {
  method: 'POST', token,
  body: {
    name, language, category,
    components: [headerComponent, {type:'BODY', text, example:{body_text:[examples]}},
                 footerComponent, buttonsComponent].filter(Boolean),
  },
});
```

A media header needs a **header handle**: upload the file with
`POST /{app_id}/uploads?file_length=&file_type=` → `POST /{upload_id}` → the returned `h` is
`header_handle`. Store `header_media_id`.

On success: `status:'submitted'`, `meta_id`, `submitted_at`, `meta_status:'PENDING'`.

`POST /templates/:id/sync-status` calls `GET /{waba}/message_templates?name=` and maps the
result: `APPROVED` → `status:'approved'`; `REJECTED` → `status:'rejected'` +
`rejected_reason`; `PAUSED`/`DISABLED` → `status:'paused'` while keeping the id.

A background tick (10 min) syncs every `submitted` or `pending` template, so approval arrives
without anyone clicking.

Editing: an approved template cannot be edited in place at Meta. `PUT /templates/:id` on an
approved row is refused with 409 `APPROVED_IS_IMMUTABLE`; the UI offers **Duplicate as draft**
(with a new name).

Deletion: `DELETE /templates/:id` deletes locally; `DELETE /templates/:id?remote=true` also
calls `DELETE /{waba}/message_templates?name=`. Deletion at Meta is irreversible, so it asks
once (the audit row lands with Phase 0).

#### Frontend

`TemplatesPane` grows from a list to a builder:

- Left: the form (name, language, category, header type + text/media, body with a variable
  inserter, footer, buttons editor, examples).
- Right: a live WhatsApp-style bubble preview using the sample values; the bubble re-renders
  on every keystroke.
- Footer bar: **Save draft**, **Validate**, **Submit for approval**, and the state pill
  (`draft` → `pending` → `approved` / `rejected` with the reason).
- A rejected card shows Meta's reason verbatim and a **Fix and resubmit** action that clones
  to a draft.
- `Sync from Meta` stays, and is what fills the library on a fresh connection.

#### Acceptance

- A TEXT template with two variables validates, submits, and appears as `pending`.
- A body with `{{2}}` but no `{{1}}` is refused client- and server-side with the same message.
- An IMAGE header round-trips: upload, submit, preview shows the local copy.
- `APPROVED` arrives without a manual sync within 10 minutes of approval.
- Sending an unapproved template from the inbox or a campaign is refused before any Graph call.

---

### WP3 — Chat bots (from keyword to conversation)

**Goal.** A bot can greet, offer a menu, branch on a reply, hand off to a human, and stop
talking the moment a person takes over.

#### Data

```prisma
model WhatsAppBot {
  // …existing… name, keyword, reply, enabled, hits
  trigger_type  String  @default("keyword") // keyword|welcome|fallback|menu
  match_mode    String  @default("contains") // contains|exact|starts_with|regex
  priority      Int     @default(100)        // lower wins
  cooldown_seconds Int  @default(0)          // per contact
  active_hours  Json    @default("{}")       // {"mon":[["09:00","22:00"]], …}
  steps         Json    @default("[]")       // see below
  fallback_bot_id String?
  language      String  @default("en")
  @@index([enabled, priority])
}

model WhatsAppBotRun {
  id              String   @id @default(dbgenerated("substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)"))
  bot_id          String
  conversation_id String
  contact_id      String
  trigger_text    String
  step_index      Int      @default(0)
  replied         Boolean  @default(false)
  error           String?
  created_at      DateTime @default(now())
  @@index([bot_id, created_at])
  @@index([conversation_id, created_at])
}
```

`WhatsAppConversation` gains `bot_paused_until DateTime?`.

#### `steps` shape

```json
[
  { "type": "text",     "body": "Hi {{name}}! What would you like?" },
  { "type": "buttons",  "body": "Pick one",
    "buttons": [ {"id":"menu","title":"Menu"}, {"id":"hours","title":"Hours"} ] },
  { "type": "list",     "body": "Choose a biryani",
    "button":"See dishes",
    "sections":[{"title":"Biryani","rows":[{"id":"chk","title":"Chicken","description":"₹280"}]}] },
  { "type": "wait",     "capture": "reply", "next": { "menu": 4, "hours": 5, "default": 6 } },
  { "type": "handoff",  "assign_to": "round_robin" }
]
```

Limits Meta enforces, and the editor must enforce before send: quick-reply buttons **≤3**,
title **≤20 chars**; list **≤10 rows**, row title **≤24**, description **≤72**, section title
**≤24**; body **≤1024**, header text **≤60**, footer **≤60**. Encode them as constants shared
by the validator and the editor.

#### Matching (`services/whatsappBots.js`)

```
candidates = enabled bots, active hours include now, language matches contact or 'en'
sort by priority asc, then keyword length desc
welcome  → only when the conversation has no outbound message yet
keyword  → match_mode: contains | exact | starts_with | regex (input ≤512 chars, try/catch, no
           user-supplied backtracking; a bad regex is logged and skipped)
fallback → only when no other bot matched AND the inbound is the first of the session
menu     → reply to an interactive id (`buttons_reply`/`list_reply`) with that row's `next`
```

Cooldown: skip a bot when `last run for (bot, contact) < cooldown_seconds`. `hits` increments
and a `WhatsAppBotRun` row is written for every match.

#### Sending an interactive

`services/whatsappService.js` gains `sendButtons` and `sendList`:

```js
{ type: 'interactive',
  interactive: { type: 'button',
    body: { text },
    action: { buttons: [{type:'reply', reply:{id, title}}] } } }
```

Persist the outbound row with `message_type:'bot'`, and store the outgoing button ids in the
message's `body` metadata so a replayed tap maps back to the right `next`.

#### Human takeover

- Any operator send (`/reply`, `/media`, `/templates`) sets
  `bot_paused_until = now + settings.bot_pause_minutes` (default 60).
- `POST /inbox/:id/resume-bot` clears it. The thread header shows "Bot paused · resume".
- While paused, no bot runs and no AI reply is sent for that conversation. This single rule
  prevents the worst failure mode in this class of product: the bot answering over an agent.

#### Frontend

`ChatBotsPane` becomes three columns: bot list (drag to reorder = priority), step editor
(add text / buttons / list / wait / handoff, with limits enforced inline), and a live preview
of the bubble. A **Runs** tab lists the last 50 runs with the trigger text and whether the bot
replied — this is how an operator debugs "it didn't answer".

#### Acceptance

- A welcome bot fires exactly once per new contact.
- A menu tap routes to the configured step; an unknown id routes to `default`.
- An operator reply pauses every bot for that thread and the header says so.
- A regex bot with an invalid pattern does not 500 the webhook; it logs and is skipped.
- Limits are enforced client-side before send and again server-side.

---

### WP4 — AI assistant (from a text box to retrieval)

**Goal.** The assistant answers from the restaurant's own material, cites what it used, knows
when to hand off, and never talks over a human.

#### Data

```prisma
model WhatsAppKnowledgeSource {
  id         String   @id @default(dbgenerated("substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)"))
  title      String
  kind       String   @default("text")   // text|url|file
  content    String   @default("")
  path       String?                     // storage path for file/url snapshot
  bytes      Int      @default(0)
  checksum   String?
  status     String   @default("ready")  // ready|processing|failed
  error      String?
  created_at DateTime @default(now())
  updated_at DateTime @updatedAt
  chunks     WhatsAppKnowledgeChunk[]
}

model WhatsAppKnowledgeChunk {
  id         String   @id @default(dbgenerated("substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)"))
  source_id  String
  ordinal    Int
  text       String
  tokens     Int      @default(0)
  embedding  Unsupported("vector(1536)")?
  source     WhatsAppKnowledgeSource @relation(fields: [source_id], references: [id], onDelete: Cascade)
  @@unique([source_id, ordinal])
  @@index([source_id])
}

model WhatsAppAgentRun {
  id               String   @id @default(dbgenerated("substr(replace(gen_random_uuid()::text, '-', ''), 1, 24)"))
  conversation_id  String?
  question         String
  answer           String
  provider         String
  model            String?
  tokens_in        Int      @default(0)
  tokens_out       Int      @default(0)
  latency_ms       Int      @default(0)
  retrieved_ids    String[] @default([])
  sent             Boolean  @default(false)
  degraded         Boolean  @default(false)
  created_at       DateTime @default(now())
  @@index([created_at])
}
```

`WhatsAppSettings` gains `reply_mode` (`off|suggest|auto|auto_outside_hours`),
`handoff_keywords String[]`, `max_reply_tokens Int @default(300)`, `model String?`.
`WhatsAppConversation` gains `ai_paused_until DateTime?` (separate from `bot_paused_until`).

`knowledge` (the 8000-char field) stays as a source of truth: on save, it becomes (or updates)
one `WhatsAppKnowledgeSource` titled "Business facts". Nothing the operator typed may be lost
in the migration.

#### Chunking and retrieval

1. Split on paragraph, then sentence, to **~700 characters / ~180 tokens**, 15% overlap
   (`knowledge.chunk.ts` in the standalone product is the reference).
2. Embeddings when a key exists: `POST {base}/embeddings` (`text-embedding-3-small`, 1536).
   Store in `embedding`.
3. Retrieval: cosine `<=>` on `embedding` when both the column and a key are available,
   otherwise Postgres full-text (`to_tsvector('simple', text) @@ plainto_tsquery(...)`) ranked
   by `ts_rank`. The fallback is not a stub — it is the default on a deployment without keys,
   and it must return usable chunks.
4. Take **top 5**, cap the assembled context at **1200 tokens**, always include the business
   facts source first.

`CREATE EXTENSION IF NOT EXISTS vector;` is permitted on Supabase; if it is unavailable, ship
without the column's index and use the text path. Record which path ran in `WhatsAppAgentRun`.

#### Prompt

```
You are the WhatsApp assistant for {business_name}. Reply in the customer's language.
Voice: {ai_tone}. Keep it under 90 words unless asked for detail.
Use ONLY the facts below. If the answer is not there, say you will check with the team and
offer to pass the message on — do not invent prices, timings or availability.
Never confirm an order, a refund or a booking; hand those to a person.

FACTS
{chunks, each prefixed with its source title}

RECENT CONVERSATION
{last 10 messages, excluding notes and reactions}

CUSTOMER
{question}
```

#### Reply modes

| Mode | Behaviour |
|---|---|
| `off` | never answers; the panel still offers **Draft with AI** |
| `suggest` | drafts into the composer, never sends — the operator decides |
| `auto` | answers inbound when no bot matched, AI is not paused, and confidence > 0 |
| `auto_outside_hours` | `auto` only outside `active_hours` (the useful default for a restaurant) |

Pause: an operator send sets `ai_paused_until`; `POST /inbox/:id/resume-ai` clears it. Bots
and AI are independent pauses so a menu bot can still run while a human answers.

Handoff: any `handoff_keywords` hit, or an answer that says "check with the team", assigns the
conversation (round-robin over the team) and notifies.

#### Endpoints

| Method | Path | Behaviour |
|---|---|---|
| `GET` | `/knowledge` | sources with chunk counts and status |
| `POST` | `/knowledge` | `{title, kind, content}` or multipart `file` (PDF/DOCX/TXT/MD/CSV, ≤10 MB) |
| `POST` | `/knowledge/:id/reindex` | re-chunk + re-embed |
| `DELETE` | `/knowledge/:id` | cascades chunks |
| `POST` | `/knowledge/search` | `{q, k}` → chunks with scores (debugging surface) |
| `GET` | `/ai/runs` | last 50 runs with tokens, latency, `sent` |
| `POST` | `/ai/test` | existing, now returns `citations[]` |

#### Frontend

`AssistantPane` gains a Sources card (list, add text, upload file, reindex, delete), a
**Search preview** that shows what the assistant would retrieve for a question — the single
most useful debugging tool in this feature — and a Runs table with latency and whether it was
sent or only drafted. The knowledge textarea survives as "Business facts" (one of the
sources).

#### Acceptance

- A question answered from a PDF cites that source in `/ai/test`.
- Removing the key degrades to the text-retrieval path and says `knowledge-base` in the UI.
- `suggest` mode never sends; `auto` sends once per inbound, never twice.
- An operator reply stops auto-replies for that thread until resumed.
- A 10 MB upload is refused with a clear message; a 1 MB PDF is chunked and searchable.

---

### WP5 — Analytics (rollups, template performance, spend)

**Goal.** Charts stay fast at a year of traffic, and the numbers answer the two questions a
restaurant actually asks: which template works, and what did this month cost.

#### Data

```prisma
model WhatsAppDailyStat {
  day                 DateTime @id @db.Date
  inbound             Int      @default(0)
  outbound            Int      @default(0)
  unique_contacts     Int      @default(0)
  conversations_opened Int     @default(0)
  conversations_closed Int     @default(0)
  delivered           Int      @default(0)
  read                Int      @default(0)
  failed              Int      @default(0)
  ai_replies          Int      @default(0)
  bot_replies         Int      @default(0)
  campaign_sends      Int      @default(0)
  cost                Decimal  @default(0) @db.Decimal(12, 2)
  updated_at          DateTime @updatedAt
}

model WhatsAppTemplateStat {
  template_id String   @id
  day         DateTime @db.Date
  sent        Int      @default(0)
  delivered   Int      @default(0)
  read        Int      @default(0)
  replies     Int      @default(0)   // inbound within 24h of a send
  failed      Int      @default(0)
  @@id([template_id, day])
}
```

#### Rollup job

`services/whatsappAnalytics.js` runs every 10 minutes and recomputes **today** plus
**yesterday** from raw rows (idempotent upsert, so a late receipt is not lost):

```sql
INSERT INTO "WhatsAppDailyStat" (day, inbound, outbound, …)
SELECT date_trunc('day', created_at)::date, … FROM "WhatsAppMessage"
WHERE created_at >= current_date - 1 GROUP BY 1
ON CONFLICT (day) DO UPDATE SET …;
```

`replies` counts inbound rows whose conversation had a template send in the previous 24 h —
implemented as one `EXISTS` subquery, not per-row.

Cost: `outbound × settings.cost_per_message` for the day.

#### Read path

`GET /analytics` keeps its exact response shape (BACKEND.md §5.11) so the current
`AnalyticsPane` keeps working, and adds:

- `source: 'rollup' | 'raw'` — honest about which path answered;
- `cost`, `cost_currency`;
- `templates: [{name, sent, delivered, read, replies, reply_rate, failed}]`.

Rule: a window entirely older than today reads rollups; a window containing today reads
rollups for the closed days plus a raw aggregate for today. `POST /analytics/backfill?days=90`
rebuilds history once.

#### Frontend

- Window selector gains 7 / 30 / 90 / **custom** (two dates).
- A cost line under the totals, and a **Templates** table sorted by reply rate.
- Every bar keeps a title attribute with the raw number — hover explains the chart.

#### Acceptance

- 90 days answers in <300 ms with 500k messages (measure; the point is the plan).
- Deleting a day's rollup and re-running the job reproduces the same numbers.
- A late `read` receipt arriving at 00:05 is still counted on the previous day.
- The existing AnalyticsPane renders unchanged against the new response.

---

### WP6 — Team permissions (labels → enforcement)

**Goal.** `admin` / `agent` / `viewer` mean something. This is the highest-value correctness
work in the module: today a viewer can disconnect the number.

#### Matrix

| Permission | admin | agent | viewer |
|---|---|---|---|
| `inbox:read` | ✓ | ✓ | ✓ |
| `inbox:send` | ✓ | ✓ | — |
| `inbox:assign` | ✓ | ✓ | — |
| `inbox:notes` | ✓ | ✓ | — |
| `campaigns:read` | ✓ | ✓ | ✓ |
| `campaigns:write` | ✓ | — | — |
| `campaigns:send` | ✓ | — | — |
| `templates:read` | ✓ | ✓ | ✓ |
| `templates:write` | ✓ | — | — |
| `templates:submit` | ✓ | — | — |
| `bots:write` | ✓ | — | — |
| `assistant:write` | ✓ | — | — |
| `analytics:read` | ✓ | ✓ | ✓ |
| `connection:write` | ✓ | — | — |
| `team:write` | ✓ | — | — |
| `profile:write` | ✓ | — | — |

#### Resolution

```js
// middleware/whatsappAccess.js
const ERP_DEFAULT = { owner: 'admin', manager: 'admin' };

async function roleOf(user) {
  const member = await prisma.whatsAppTeamMember.findUnique({ where: { user_id: user.id } });
  return member?.role || ERP_DEFAULT[user.role] || null;   // null → 403
}
```

`whatsappPerm('inbox:send')` loads the role once per request (a small `Map` cache keyed by
user for 60 s is fine) and answers 403 `{code:'FORBIDDEN', permission}`.

Owner and manager keep full access without a team row — that is what makes the feature safe to
ship: no existing operator loses a capability on day one.

#### Route mapping

Replace the blanket `admin` array with explicit permissions:

```js
router.get('/inbox/:id', ...admin, whatsappPerm('inbox:read'), handler);
router.post('/inbox/:id/reply', ...admin, whatsappPerm('inbox:send'), handler);
router.post('/campaigns/:id/send', ...admin, requireConnected, whatsappPerm('campaigns:send'), handler);
router.post('/account/disconnect', ...admin, whatsappPerm('connection:write'), handler);
```

`GET /team` also returns `my_role` and `my_permissions[]`, so the client does not duplicate the
matrix.

#### Frontend

- The shell reads `my_permissions` once and passes it down; a pane hides what it cannot do
  instead of failing on click.
- The composer disables send with "Ask an admin for inbox access" for a viewer.
- A 403 renders as an `Empty` naming the missing permission, never a raw error.
- `TeamPane` explains the three roles in one line each, because "agent" is now a real limit.

#### Acceptance

- A viewer gets 403 from reply, campaign send, template delete and disconnect, and the UI
  never draws those buttons.
- An agent can reply and assign, cannot send a campaign.
- Removing a team row returns that user to their ERP default on the next request.
- Every 403 is audited with the permission name.

---

### WP7 — Business profile (full Meta fields)

**Goal.** The profile screen can express everything Meta accepts, and can show the difference
between what the ERP thinks and what Meta holds.

#### Data

```prisma
model WhatsAppProfile {
  // …existing… display_name, about, address, hours, website
  vertical          String  @default("RESTAURANT")  // Meta's enum
  description       String  @default("")            // ≤512
  email             String  @default("")
  websites          String[] @default([])           // ≤2
  profile_picture_path String?
  greeting          String  @default("")            // "Hello! How can we help?"
  away_message      String  @default("")
  last_synced_at    DateTime?
  sync_error        String?
  meta_snapshot     Json    @default("{}")          // last GET from Meta
}
```

`display_name` and `vertical` are **read-only after verification** at Meta — the UI labels them
as such instead of letting the operator type into a field that will be refused.

#### Push

`PUT /profile` validates against Meta's limits (`description` 512, `address` 256, `about` 139,
`email` a valid address, `websites` ≤2) and returns `{field, message}[]` for violations. Then:

```js
await graphRequest(version, `/${phoneNumberId}/whatsapp_business_profile`, {
  method: 'POST', token,
  body: { messaging_product:'whatsapp', about, address, description, email, vertical,
          websites, profile_picture_handle? },
});
```

A photo is uploaded first (`POST /{app_id}/uploads` → `POST /{upload_id}`) and its handle
passed as `profile_picture_handle`; the local copy is kept in `whatsapp-media` so the screen
still renders a picture when the push fails.

`GET /profile?source=meta` reads `GET /{phone_number_id}/whatsapp_business_profile?fields=…`
and stores `meta_snapshot`; the pane renders a **diff** ("ERP: … / Meta: …") for every field
that differs. This is what makes "I saved it but customers still see the old address"
diagnosable in one screen.

`hours` stays free text in the ERP and is *not* pushed — Meta has no business-hours field. Say
so in the help text rather than pretending.

#### Acceptance

- Saving with `description` at 513 characters is refused before any Graph call.
- A push with no connection returns 200 with `synced:false` and the reason, and the row keeps
  every typed value (existing behaviour, must not regress).
- A successful push updates `last_synced_at` and `meta_snapshot`, and the diff view is empty.
- A photo upload renders in the pane from the local copy even when the push failed.

---

## 6. Cross-cutting rules

### 6.1 Migration procedure (every package)

1. Write the migration by hand under `prisma/migrations/<timestamp>_<slug>/migration.sql`.
2. `npx prisma migrate dev --create-only` locally **or** write the SQL directly — the schema and
   the SQL must agree.
3. Apply to the shared database: `npm run db:deploy`.
4. `npx prisma generate` — a stale client rejects new fields with a confusing type error.
5. Deploy the API **after** the migration. Never the other way round.
6. Backfill in a separate, idempotent statement (or a `/backfill` endpoint), never inside the
   migration when the table is large.

### 6.2 New SQL must be additive

- Add columns nullable or with a default.
- Add tables, indexes, and `ON CONFLICT` upserts freely.
- Never rename or drop. Deprecate by writing both, reading new, then dropping in a later release.

### 6.3 Error contract

Every new failure gets a stable code, and the client branches on it:

| Code | Status | Meaning |
|---|---|---|
| `FORBIDDEN` | 403 | permission missing (body carries `permission`) |
| `NOT_CONNECTED` | 400 | no usable Meta connection |
| `TEMPLATE_NOT_APPROVED` | 400 | template cannot be sent |
| `EMPTY_AUDIENCE` | 400 | campaign has nobody to send to |
| `APPROVED_IS_IMMUTABLE` | 409 | edit an approved template in place |
| `VALIDATION` | 400 | `errors: [{field, message}]` |
| `META_REJECTED` | 502 | Graph refused; `message` is Meta's own sentence |
| `RATE_LIMITED` | 429 | `retry_after` seconds |

Meta's message is passed through verbatim in `message`; the UI shows it. Do not translate
Meta's errors into friendlier prose that hides which field failed.

### 6.4 Idempotency and duplicates

- Inbound: `meta_id` unique lookup before insert (index in Phase 0).
- Outbound: one row per send attempt; a retried campaign send must reuse the recipient row.
- Rollups: `ON CONFLICT (day) DO UPDATE`.
- Any endpoint that can be double-clicked (send, submit, disconnect) must be safe twice.

### 6.5 Observability

Log one structured line per external call and per destructive action:

```
[WhatsApp] campaign.send campaign=… recipients=… rate=…
[WhatsApp] graph POST /{id}/messages status=400 code=131047 msg="…"
[WhatsApp] webhook accepted wamid=… conversation=…
```

Never log a token, an app secret, or a full phone number (last 4 only). `WhatsAppAgentRun` and
`WhatsAppBotRun` are the durable record for the two features that cost money.

### 6.6 Verification (there is no test runner)

The backend has no test framework configured. Do not add one unannounced. Verify with:

1. `node --check` on every changed backend file.
2. A throwaway script in `%TEMP%` that drives the real API with a real JWT, then delete it.
3. `npm run build` in `biryanibox-frontend` — must exit 0.
4. A browser pass through the affected panes with the API running.
5. For anything touching Meta: a scratch script that prints the exact Graph request and
   response before wiring it into a route.

If a package genuinely needs unit tests (the chunker, the template validator, the permission
matrix), propose adding `vitest` in its own commit with a stated reason.

---

## 7. Sequencing

| Phase | Packages | Why this order |
|---|---|---|
| 0 | Foundations (indexes, audit, permission skeleton) | every later package depends on it, and it is the cheapest |
| 1 | **WP6** permissions | ship the guard before adding power; nothing else needs rework after |
| 2 | **WP2** templates | campaigns and outside-window inbox sends are blocked without submission |
| 3 | **WP1** campaigns | the largest visible gap; now unblocked by WP2 |
| 4 | **WP3** bots | independent of WP1/WP2; needs the pause rule from the start |
| 5 | **WP4** AI retrieval | needs runs + pause conventions settled by WP3 |
| 6 | **WP5** analytics | needs recipient rows (WP1) and runs (WP3/WP4) to be worth rolling up |
| 7 | **WP7** profile | smallest, independent, safe to do last or in parallel |

Each phase ends **deployed and verified**, not merged-and-pending. Do not start a phase with
the previous one's acceptance list unmet.

---

## 8. Definition of done (applies to every package)

- [ ] Migration applied with `db:deploy`; `prisma generate` run; no P2022 anywhere.
- [ ] `node --check` clean on every touched backend file.
- [ ] Frontend `npm run build` exits 0.
- [ ] Every new route has a permission, an error code, and appears in `BACKEND.md`.
- [ ] Every new pane state appears in `FRONTEND.md`.
- [ ] No credential, token, or full phone number reaches the browser or a log line.
- [ ] The existing surfaces still work: connect, webhook, inbox send, template import,
      overview KPIs, analytics response shape.
- [ ] The acceptance list for that package is met, checked against the running app.
- [ ] `README.md` §2 status table updated (Live / Partial / Gap) truthfully.

---

## 9. Anti-patterns — do not do these

| Tempting | Why it is wrong here |
|---|---|
| Add tenancy / `workspace_id` | this is one restaurant; the standalone product's multi-tenancy is what you are *not* porting |
| Send a campaign with `Promise.all` over 500 contacts | Graph rate limits and a request that dies mid-way with no record |
| Increment campaign counters as you go | they drift the moment a retry happens; derive from rows |
| Store a template `status` from Meta's `PENDING` as local `draft` | a submitted template is not a draft; the operator will edit and resubmit a pending one |
| Let the bot answer while an agent is typing | the worst failure mode in the product; use the pause flag |
| Build a chatbot flow engine with arbitrary graphs | steps + `next` is enough; a graph editor is a second product |
| Replace retrieval with "put everything in the prompt" | works at 8k characters, fails at a menu PDF |
| Pre-aggregate on write for the hot path | a late receipt is lost; roll up on a schedule instead |
| Gate the UI only, not the route | a viewer with the URL is a viewer with the credential |
| Add a chart library | divs already work and the bundle is 2051 modules |
| Log the access token "only in dev" | it will reach a log aggregator |
| Assume `localhost` can receive Meta's webhook | it cannot; use the deployed host or a tunnel |

---

## 10. Compact prompt (paste-ready)

> You are completing the WhatsApp Automation module of the Biryani Box ERP. Read
> `docs/whatsapp-automation/README.md`, `BACKEND.md` and `FRONTEND.md` first — they describe
> the code as it is, with exact routes, service functions and panes.
> The connection wizard, the fail-closed webhook, the AES-GCM secret sealing and the live
> inbox are finished and verified: extend them, never rewrite them.
> Implement the work packages in this order: Phase 0 foundations, then permissions, templates
> (submission to Meta), campaigns (recipient-level engine), chat bots (steps + menu + pause on
> human reply), AI assistant (knowledge sources + retrieval + reply modes + runs), analytics
> (daily rollups), business profile (full Meta fields). Each package has an exact data model,
> API contract, UI behaviour and acceptance list in `MASTER_PROMPT.md` §5 — treat those lists
> as the definition of done.
> Constraints that are not negotiable: additive migrations applied with `npm run db:deploy`
> before deploy; `gl-*` white glassmorphism tokens only; no new runtime dependency without a
> stated reason; the browser never receives a credential; the webhook stays fail-closed and
> always answers 200 after authentication; every route carries a permission and a stable error
> code; verify with `node --check`, a throwaway API script, `npm run build` and a browser pass.
> Backend: `biryanibox-backend/routes/whatsappAutomation.js`, `services/whatsappService.js`,
> `prisma/`. Frontend: `biryanibox-frontend/src/components/whatsapp/`,
> `src/services/api.js` (`whatsappAutomationAPI`).
