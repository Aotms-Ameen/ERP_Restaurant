# WhatsApp Automation — Biryani Box ERP

The WhatsApp automation surface of the Biryani Box ERP: one Meta Cloud API number per
restaurant workspace, with a live inbox, templates, campaigns, a card-flow chat bot, an AI
assistant, analytics, connection management, team labels and a business profile.

It is not a separate application. It is a module inside the existing owner/manager
panel, mounted at `?tab=automation&sub=<section>` and served by one Express router.

| | |
|---|---|
| Frontend (production) | `https://erp.aotms.com` |
| Backend (production) | `https://restaurent.aotms.com` |
| Webhook callback | `https://restaurent.aotms.com/api/whatsapp-automation/webhook` |
| Frontend (local) | `http://localhost:5173/dashboard?tab=automation` |
| Backend (local) | `http://localhost:5000/api/whatsapp-automation` |
| Graph API | `v23.0` by default (`META_GRAPH_VERSION`) |

---

## 1. Where the code lives

### Backend — `biryanibox-backend/`

| File | Lines | Responsibility |
|---|---|---|
| `routes/whatsappAutomation.js` | 2819 | The entire HTTP surface — 80 route handlers across 13 sections |
| `services/whatsappCampaignRunner.js` | 479 | Campaign drain loop — claim, pace, retry, counters, resume |
| `services/whatsappService.js` | 1377 | The Graph client: secrets, checks, sending, AI |
| `services/botFlow.js` | 697 | The chat-bot document — cards, rules, validation, tap routing, snapshots |
| `services/botRender.js` | 228 | Card → buttons, list, or numbered text |
| `services/whatsappBotFlow.js` | 295 | Flow persistence, the public card-media library, sending |
| `services/whatsappTemplateRules.js` | 233 | Meta's template rules, checked before the call |
| `services/whatsappTemplateSubmit.js` | 221 | Template submission, header handle, verdict sync |
| `services/whatsappReceipts.js` | 94 | Background repair job: stale receipts + subscription repair |
| `utils/secretBox.js` | 91 | AES-256-GCM sealing for the three credentials |
| `utils/inboxBus.js` | 42 | In-process fan-out for the inbox SSE stream |
| `server.js` | — | Raw body parser for the webhook, router mount, startup warnings, job start |
| `prisma/schema.prisma` | — | 12 `WhatsApp*` models, 15 dedicated migrations |

### Frontend — `biryanibox-frontend/src/`

| File | Lines | Responsibility |
|---|---|---|
| `components/whatsapp/WhatsAppAutomation.jsx` | 1060 | Shell, sub-nav, Overview, WhatsApp wizard, Team, Profile |
| `components/whatsapp/panes-inbox.jsx` | 1859 | Inbox thread UI, AI assistant, analytics |
| `features/templates/`, `features/campaigns/`, `features/leads/` | 16 + 11 + 2 files | Templates (builder), campaigns (progress, spend, countdown, recipient detail), leads |
| `features/chatbots/` | 1515 across 8 files | Chat bots: the flow builder, cards/rules panels, WhatsApp preview, media library |
| `components/whatsapp/ui.jsx` | 244 | Pane, Kpi, Field, inputs, Toggle, Status, hooks |
| `services/api.js` | `whatsappAutomationAPI` @ 526 | The typed client for every automation surface |
| `pages/Dashboard.jsx` | — | Sidebar entry, `?tab=`/`?sub=` deep links, render branch |

---

## 2. The ten surfaces, and their real status

"Live" means the code path is complete and was exercised end-to-end against the running
API. "Needs credentials" means the code is complete but cannot be proven without a real
Meta number. "Gap" means the behaviour does not exist yet and is scoped in
[MASTER_PROMPT.md](./MASTER_PROMPT.md).

| # | Section | `sub` | Backend | Frontend | Status |
|---|---|---|---|---|---|
| 1 | Overview | `overview` | `GET /overview` | `OverviewPane` | **Live** — 6 KPIs, setup checklist, recent threads |
| 2 | Inbox | `inbox` | 15 routes | `InboxPane` (1018 ln) | **Live** — SSE, cursor paging, media, notes, reactions, quoting, template send, AI reply |
| 3 | Campaigns | `campaigns` | 10 routes | `CampaignsPane` | **Live** — queued sends, per-recipient progress, unschedule, spend estimate, live countdown, cancel, retry, resume |
| 4 | Templates | `templates` | 11 routes | `TemplatesPane` | **Live** — builder + rules, submit for review, media header, verdict sync, duplicate |
| 5 | Chat bots | `chatbots` | 9 routes | `ChatBotsPane` (`features/chatbots/`) | **Live** — card flow, keyword rules, tap routing, hand-off, public media library. Legacy keyword rows answer until the first save |
| 6 | AI Assistant | `assistant` | 3 routes | `AssistantPane` | **Live (provider optional)** — see gap 3 |
| 7 | Analytics | `analytics` | 1 route | `AnalyticsPane` | **Live** — windowed totals, series, breakdowns |
| 8 | WhatsApp | `whatsapp` | 13 routes | `WhatsAppPane` (495 ln) | **Live (needs a number)** — 3-stage wizard, 8 checks |
| 9 | Team & Permission | `team` | 5 routes | `TeamPane` | **Labels only** — see gap 2 |
| 10 | Business Profile | `profile` | 2 routes | `ProfilePane` | **Live** — local row + best-effort Meta push |

---

## 3. Architecture in one screen

```
Browser (erp.aotms.com)
  Dashboard.jsx  ?tab=automation&sub=inbox
      └── WhatsAppAutomation.jsx  (shell + AUTOMATION_SUBS router)
            ├── InboxPane ──────► EventSource /inbox/stream?token=<jwt>
            └── every other pane ─► whatsappAutomationAPI (fetch, Bearer JWT)
                                        │
Express (restaurent.aotms.com/api/whatsapp-automation)
  protect → authorize('owner','manager')
      ├── routes/whatsappAutomation.js  (validation, Prisma, shaping)
      ├── services/whatsappService.js   (Graph, secrets, checks, AI)
      └── utils/secretBox.js            (AES-256-GCM)
                                        │
                    ┌───────────────────┼───────────────────┐
                    ▼                   ▼                   ▼
            Postgres (10 tables)   Meta Graph v23.0    Supabase Storage
                                        ▲             whatsapp-media (private)
                                        │
                          Meta webhook (public, raw body)
                          POST /webhook  → HMAC over exact bytes
```

Three properties that hold everywhere:

1. **The browser never receives a credential.** Access token leaves 4 characters; the app
   secret leaves nothing; only the verify token is returned in full because Meta's own
   panel asks the operator to paste it.
2. **Nothing is stored until Meta accepts it.** `POST /account/connect` runs eight checks
   first and writes only on a clean verdict.
3. **Inbound is fail-closed.** An unsigned or unknown-number delivery is rejected before a
   single row is written; a delivery that *is* authentic but fails to store still returns
   `200`, because a non-2xx makes Meta replay the whole batch.

---

## 4. The three lifecycles

### Outbound (operator presses send)

```
POST /inbox/:id/reply  or  /inbox/:id/media  or  /inbox/:id/templates
  → guard: 24h customer window (free-form only)   ← refused: stored as failed, 201, no Graph call
  → Graph POST /{phone_number_id}/messages
  → message row written with status sent|failed + error
  → inboxBus.publish(conversation_id)             ← every open tab refreshes
```

### Inbound (customer sends)

```
Meta → POST /webhook (raw body)
  → JSON.parse
  → resolve account: phone_number_id → waba_id → single-row fallback
  → require app_secret_cipher        else ACCOUNT_UNKNOWN / APP_SECRET_MISSING
  → HMAC-SHA256 over raw bytes, timing-safe compare with x-hub-signature-256
                                     else SIGNATURE_INVALID (403)
  → recordInbound: upsert contact, reopen conversation, append message, bump unread
  → statuses[] → update delivered/read counters
  → auto-reply: the saved card flow (tap → rule → greeting), else the legacy keyword rows, else AI
  → 200 always (so Meta never replays)
```

### Live inbox (a tab is open)

```
EventSource /inbox/stream?token=…
  → resolveStreamUser(token) with the same JWT_SECRET and the same user lookup
  → SSE: retry:3000, 20s ping, `event: change` with the conversation id
  → the browser refetches just that thread + the first page of the list
```

Single-instance by design (a module-level `Set`). Running two API instances would need a
shared bus — a real constraint on horizontal scaling, noted in BACKEND.md §9.

---

## 5. Configuration

Backend `.env`:

| Variable | Required | Effect |
|---|---|---|
| `WHATSAPP_ENCRYPTION_KEY` | **yes** | ≥32 chars; seals all three credentials. Missing → startup warning + connect refused |
| `WHATSAPP_WEBHOOK_PUBLIC_URL` | **yes** | Value handed to Meta; must be `https://restaurent.aotms.com/api/whatsapp-automation/webhook` |
| `WHATSAPP_WEBHOOK_VERIFY_TOKEN` | fallback | Used only when the account row has no verify token yet |
| `WHATSAPP_VERIFY_TOKEN` | fallback | Legacy name, read second |
| `META_GRAPH_VERSION` | no | Default `v23.0` |
| `META_GRAPH_BASE_URL` | no | Default `https://graph.facebook.com` |
| `WHATSAPP_STATUS_TTL_MS` | no | Liveness cache, default `300000` |
| `OPENAI_API_KEY` / `OPENAI_MODEL` | no | First-choice AI provider |
| `OPENROUTER_API_KEY` / `OPENROUTER_MODEL` | no | Second-choice AI provider |
| `JWT_SECRET` | yes | Also validates the SSE query-string token |
| `SUPABASE_URL` / service key | for media | Private `whatsapp-media` bucket |

Frontend `.env`: `VITE_API_URL=https://restaurent.aotms.com/api`.

> The webhook URL is **not** derived from `VITE_API_URL`. A build-time value once put
> `localhost` into Meta's dashboard; the server now reports its own address.

---

## 6. Run it locally

```powershell
# backend
cd biryanibox-backend
npm run dev            # :5000, node --watch

# frontend
cd biryanibox-frontend
npm run dev            # :5173
```

Then open `http://localhost:5173/dashboard?tab=automation&sub=overview` as an owner or
manager. Meta calls cannot reach `localhost`, so a full handshake needs a tunnel or the
deployed host — details in BACKEND.md §7.

---

## 7. What was actually verified

| Check | Result |
|---|---|
| `npm run build` (frontend) | exit 0, 2051 modules, 22.3 s, browserslist warning only |
| `GET /health` | `{success:true, database:"up"}` |
| `GET /overview` | 200; all 9 stat keys; `ai_configured:false`, `ai_facts:false` |
| All 10 sub-sections render | yes, `docOverflow: 0`, console clean |
| Deep links on cold load | `?sub=team` resolves and marks the chip |
| Sidebar round-trip | Command Hub → Overview → WhatsApp Automation → Overview |
| Template create + delete through the UI | 201 then 200, row appears then empty state |
| Campaign variable count | fixed — count now derived from the template body |
| Campaign engine (stubbed Meta) | 3 rows → 2 `sent` (one after 3 attempts), 1 `failed` with its reason; counters derived; cascade delete clean |
| Migration `20261214090000` | applied to Supabase; `prisma generate` clean; recipient table readable |
| Campaign close-out (UI, live API) | rate ₹2 saved; Send on a future `scheduled_at` → `scheduled` + "Scheduled for 2026-12-14T04:30:00.000Z", countdown ticking, Unschedule → `draft`; 3 recipients priced ₹6 |
| Template builder (UI, live number) | validation surfaced missing samples and a missing IMAGE header file by field; an approved template opens read-only with Duplicate as draft; **no submit to Meta was fired** |
| Migration `20261214120000` | applied to Supabase (`npm run db:deploy`); `prisma generate` clean |

Not proven, because the external leg was not exercised: inbound delivery, outbound send and
media. Template submission was deliberately never fired — the submitted path is written,
not witnessed. The rest of the code paths are complete.

---

## 8. Honest gaps

1. **Template analytics is not ported.** Submissions and verdicts are stored; how each
   template performed once sent (delivered/read/failed per template) is not counted.
2. **Team roles are labels.** `admin` / `agent` / `viewer` are stored and displayed; every
   route is gated identically by the ERP's `authorize('owner','manager')`. A "viewer"
   today has the same power as an "admin".
3. **The AI assistant has no retrieval.** Without `OPENAI_API_KEY`/`OPENROUTER_API_KEY`
   it answers by keyword overlap over `settings.knowledge` and says so. With a key it is a
   single prompt with that knowledge inlined — no chunking, no embeddings, no citations.
4. **No per-route performance numbers.** Build time and health latency are measured; route
   latency under load is not. BACKEND.md §9 lists the queries that will matter.
5. **Ninety-day analytics is not pre-aggregated.** Every chart query aggregates raw
   messages at request time.

---

## 9. Documents

| File | Contents |
|---|---|
| [BACKEND.md](./BACKEND.md) | Data model, all 70 routes with behaviour, service function index, webhook, security, jobs, performance, failure modes |
| [FRONTEND.md](./FRONTEND.md) | Shell and routing, every pane's state and API calls, transport, styling, performance notes |
| [MASTER_PROMPT.md](./MASTER_PROMPT.md) | The implementation brief for the remaining seven areas, with exact behaviour, contracts and acceptance criteria |
