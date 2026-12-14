# WhatsApp Automation — Frontend Reference

`biryanibox-frontend` · Vite · React 19 · react-router-dom 6 · Tailwind + `.gl-*` glass layer

The module is a tab inside the existing staff dashboard. There is no separate app, no
Next.js, no client-side router of its own — the URL is the router.

---

## 1. How it mounts

`src/pages/Dashboard.jsx` owns every staff screen. Six joints wire the module in:

```js
// 1 — icon
import { …, MessageCircle } from 'lucide-react';

// 2 — the module
import WhatsAppAutomation from '../components/whatsapp/WhatsAppAutomation';

// 3 — sidebar entry (allItems)
{ id: 'automation', label: 'WhatsApp Automation', icon: MessageCircle,
  section: 'Automation', roles: ['owner', 'manager'] },

// 4 — sidebar group order
const SECTION_ORDER = ['Overview','Orders','Floor','Kitchen','Menu','Team',
                       'Partners','Business','Automation','Account'];

// 5 — page title
automation: 'WhatsApp Automation',

// 6 — render branch (inside <AnimatePresence>)
{activeTab === 'automation' && isAdmin && (
  <MotionDiv key="automation" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <WhatsAppAutomation
      initialSub={searchParams.get('sub') || 'overview'}
      onSubChange={(sub) => setSearchParams({ tab: 'automation', sub })}
    />
  </MotionDiv>
)}
```

That produces the routes:

| URL | Screen |
|---|---|
| `/dashboard?tab=automation` | Overview |
| `/dashboard?tab=automation&sub=inbox` | Inbox |
| `/dashboard?tab=automation&sub=campaigns` | Campaigns |
| `/dashboard?tab=automation&sub=leads` | Leads |
| `/dashboard?tab=automation&sub=templates` | Templates |
| `/dashboard?tab=automation&sub=chatbots` | Chat bots |
| `/dashboard?tab=automation&sub=assistant` | AI Assistant |
| `/dashboard?tab=automation&sub=analytics` | Analytics |
| `/dashboard?tab=automation&sub=whatsapp` | Connection wizard |
| `/dashboard?tab=automation&sub=team` | Team & Permission |
| `/dashboard?tab=automation&sub=profile` | Business Profile |

`Dashboard.jsx` also persists the last tab per role in `localStorage`
(`bb_dashboard_tab_${role}`) and an effect reacts only to tab changes, so a deep link wins
on cold load while a manual sidebar click still persists.

`allItems[].roles` gates the sidebar entry; the render branch additionally requires
`isAdmin` (owner or manager). A waiter or chef who types the URL gets the dashboard, not the
module.

---

## 2. File map

| File | Lines | Exports |
|---|---|---|
| `whatsapp/WhatsAppAutomation.jsx` | 1060 | `AUTOMATION_SUBS`, default shell, `OverviewPane`, `WhatsAppPane`, `TeamPane`, `ProfilePane` |
| `whatsapp/panes-inbox.jsx` | 1859 | `InboxPane` (530), `AssistantPane` (1548), `AnalyticsPane` (1707) + 10 internal helpers |
| `whatsapp/ui.jsx` | 244 | `Pane`, `Kpi`, `Field`, `INPUT`/`SELECT`/`TEXTAREA`, `Toggle`, `Status`, `Empty`, `Loading`, `Flash`, `useLoader`, `useAction`, `Busy`, `timeAgo`, `when`, `useNow`, `countdown`, `prettyPhone` |
| `features/templates/` | 16 files | `TemplatesPane` — the builder, detail, preview, charts, language and rule helpers |
| `features/campaigns/` | 11 files | `CampaignsPane` — form, recipient editor, spreadsheet import, detail, preview |
| `features/chatbots/` | 8 files, 1515 | `ChatbotsPane` — the flow builder: cards, rules, preview, media library |
| `features/leads/` | 2 files | `LeadsPane` |
| `services/api.js` | `whatsappAutomationAPI` @ 543 | the whole client surface |

`panes-inbox.jsx` also holds the rendering primitives for a thread: `hasAttachment`,
`previewOf`, `mergePage`, `MediaAttachment`, `QuotedRef`, `Bubble`, `initials`, `dayKey`,
`dayLabel`, `ConversationRow`, `fileSize`, `TemplateSheet`.

The split is by *transport*, not by menu item: panes that own a stream, a poll, optimistic
rows or a draft document live in their own folder under `features/`; the inbox keeps its own
file because its transport is the largest; the shell owns the account and the wizard.

---

## 3. The shell

```jsx
export default function WhatsAppAutomation({ initialSub, onSubChange }) {
  const [sub, setSub] = useState(subOf(initialSub));
  useEffect(() => { setSub(subOf(initialSub)); }, [initialSub]);   // back/forward + deep link

  const context = useLoader(
    () => Promise.all([api.overview(), api.templates.list()])
      .then(([overview, templates]) => ({ overview: overview.data, templates: templates.data })),
    [],
  );
```

- `subOf()` clamps an unknown `?sub=` to `overview` — a bad link never renders a blank page.
- One context request per shell mount feeds **everything**: `account` for the connection
  banners, `overview` for the KPIs and checklist, `templates` for the campaign editor.
- `sub === 'campaigns'` triggers `context.reload(true)`, so a template synced on the
  Templates tab is in the campaign picker immediately.
- `connected` is `Boolean(account?.phone_number_id && account?.has_access_token)` and is
  passed down; every pane uses it to disable send affordances rather than fail at the API.
- Error and loading states are the shell's, not the panes': a dead API renders one `Empty`
  ("Could not reach the automation API") instead of ten broken panes.
- In-pane links use `go(sub)` → local state **and** `onSubChange` → URL.

The ten chips the operator sees are the dashboard's sidebar, not a second nav inside the
module. That is why deep links and sidebar clicks move the same state.

---

## 4. `ui.jsx` — the primitives

| Export | Purpose |
|---|---|
| `Pane({eyebrow,title,description,actions,children})` | the card every section starts with |
| `Kpi({label,value,icon,ink,soft})` | one number with an icon |
| `Field({label,help,children})` | label + control + one-line help |
| `INPUT` / `SELECT` / `TEXTAREA` | `gl-input`, `gl-select`, `gl-textarea` class strings |
| `Toggle({checked,onChange,label,help})` | labelled switch |
| `Status({value})` | pill: connected / disconnected / error / approved / draft / sent / failed |
| `Empty`, `Loading` | the two terminal states |
| `Flash({flash,onDismiss})` | one banner, tone `ok` or `bad`, auto-dismiss |
| `useLoader(load, deps)` | `{data, loading, error, reload(silent?)}` — `reload(true)` skips the skeleton |
| `useAction()` | `{busy, flash, setFlash, run(fn, okMessage)}` — every write goes through it |
| `Busy({busy})` | spinner inside a button |
| `timeAgo`, `when`, `useNow`, `countdown`, `prettyPhone` | formatting; `useNow` re-renders a ticking clock so `countdown()` stays honest |

`reload(true)` being silent is what makes a 6-second poll invisible: the list stays mounted
and only the numbers change.

---

## 5. OverviewPane

Reads the shell's `overview`. Six KPIs (`contacts`, `open_conversations`, `unread`,
`templates`, `campaigns`, `active_bots`), the setup checklist, and the five most recent
threads with a one-line preview and relative time.

The checklist is derived, not stored — this is the whole setup contract in order:

| Step | Condition |
|---|---|
| Connect the number | `account.phone_number_id && account.has_access_token` |
| Save the app secret | `app_secret_configured` |
| Prove the webhook | `account.webhook.verified_at` |
| Import templates | `stats.templates > 0` |
| Give the assistant facts | `ai_facts` |
| Turn the assistant on | `ai_enabled` |

Each row links to its pane via `go()`. A step that is done shows a tick; the next undone
step is the only one drawn as a call to action.

---

## 6. InboxPane — the largest surface

1018 lines, and for good reason: it is a live chat client.

### 6.1 State model

| State | Holds |
|---|---|
| `filter` | `''` \| `unread` \| `read` \| `mine` \| `open` \| `closed` |
| `search` | free text, matched against the loaded page (`name`, `phone`, preview) |
| `listSize` (ref, starts 50) | grows when "Load more" is pressed |
| `activeId` | the open conversation |
| `thread` | the envelope: contact, status, `assigned_to`, `window` |
| `messages` / `hasMore` | the loaded page, reading order |
| `pending[]` | optimistic outbound rows |
| `mode` | `reply` (goes to the customer) \| `note` (stays with the team) |
| `quoted` | the message being replied to |
| `editingNote` | a note being corrected |
| `attachment` | the file waiting to go out with the draft |
| `drafts` (ref, Map) | one draft per conversation id |
| `live` | whether the SSE stream is open |
| `unseen` | inbound messages that arrived while the reader was scrolled up |

Two refs exist only so the stream callback never has to re-subscribe:
`activeRef` (the open conversation) and `textRef` (the draft). Re-subscribing on a keystroke
would drop the connection mid-sentence.

`me` comes from `bb_user` in `localStorage` and powers the **Mine** chip only. Ownership
itself is `conversation.assigned_to`; the tab's opinion never overrides it.

### 6.2 Transport — two paths that cannot disagree

```js
const POLL_MS = 6000;
// list:  setInterval(… reload(true) …, 6000)      ← previews + unread counts
// thread: setInterval(… refreshEnvelope(id) …, 6000)  ← open conversation only
```

The SSE stream is an **accelerator on top of the poll**, never a replacement:

```js
const url = whatsappAutomationAPI.inboxStream();   // …?token=<bb_token>
source = new EventSource(url);
source.addEventListener('open',  () => setLive(true));
source.addEventListener('error', () => setLive(false));
source.addEventListener('change', (event) => {
  const payload = JSON.parse(event.data || '{}');
  reload(true);                                   // the list always
  if (activeRef.current && (!payload.conversation_id || payload.conversation_id === activeRef.current)) {
    refreshEnvelope(activeRef.current);           // the thread only when it moved
  }
});
```

The frame is a **notification, not data**. Both paths fetch through the same
`GET /inbox` / `GET /inbox/:id`, so a stream frame and a poll can never render different
content. If the stream is refused (no `EventSource`, 401, proxy stripping), `live` goes false
and the dot disappears — the inbox keeps working at 6 s. `EventSource` reconnects on its own;
there is no hand-rolled retry.

### 6.3 List behaviour

- Opens on **everything**, not `open`: filtering closed threads out first hid a thread an
  operator had reopened on another device.
- "Load more" grows `listSize` and re-reads — one query stays in charge of order, so no
  duplicate rows and nothing to reconcile after the next poll.
- Search and the chips filter the **loaded page** in a `useMemo`, so they answer before a
  round trip. That is a deliberate trade: it is instant, and it does not pretend to search
  the server.
- A row shows avatar initials, name or `prettyPhone`, last preview (`previewOf`: text,
  `[photo]`, `[video]`, …), relative time, unread badge, assignee initial.

### 6.4 Thread behaviour

- `openThread(id)` loads the envelope + newest page (60). Older pages load by `before`
  cursor and are **prepended**, so the scroll position is preserved.
- `timeline = [...messages, ...pending].sort(created_at)` — an optimistic send is drawn
  immediately and reconciled when the real row arrives.
- Auto-follow: if the reader is within 120 px of the bottom, new messages scroll into view.
  If they are reading history, the page does **not** jump; `unseen` counts and a jump pill
  appears. `atBottom` is a ref, so the scroll listener does not re-render every frame.
- Opening a thread calls `POST /inbox/:id/read`, which clears the badge and posts Meta's
  read receipt.
- Quoting: replying to a bubble sets `quoted`; the composer shows a strip with an × ; the
  send passes `quoted_id`. `QuotedRef` renders the quote inline in a bubble.
- Reactions: the emoji is drawn on the target bubble (the message's own `reaction` column);
  an inbound `reaction` row is merged onto its bubble and never becomes a line of its own.
- Media: `MediaAttachment` asks `GET /inbox/messages/:id/media` for a short-lived signed URL
  and renders image / video / audio / document (name, size, download). Nothing hotlinks
  Meta's expiring address.
- Days are separated by `dayKey` / `dayLabel`, so a long thread reads as a conversation
  rather than a wall.

### 6.5 Composer

- Grows with the draft up to **132 px**, then scrolls.
- `mode` switch: **Reply** (customer) or **Note** (team). A note is allowed even when the
  24-hour window is shut — that is the point of a note.
- The window: `thread.window.open === false` disables free-form send and points at
  **Templates**. `countdown()` renders the remaining time while the window is open, driven by
  `useNow()`.
- Typing: the first keystroke calls `POST /inbox/:id/typing` once per 20 s (`announced` ref),
  and the state flips to false when the draft empties.
- Attachment: the picker sets `attachment`; send switches to `multipart/form-data` via
  `inbox.sendMedia(FormData)` with optional caption and quote.
- Template sheet: `TemplateSheet` lists approved templates, renders the body with `{{n}}`
  slots, collects the variables, and sends through `POST /inbox/:id/templates`.
- AI: "Draft with AI" calls `POST /inbox/:id/ai-reply`; the stored row is merged into the
  thread immediately and the toast names the provider — or says *Draft saved, not delivered*
  with the reason when the send was refused (typically a closed window).
- Notes: written in the composer in `note` mode, edited in place (`editingNote` borrows the
  composer so there is one place to write a note and one to change it), deleted with a
  confirm.

### 6.6 Assignment

The header select lists `team.members` and PATCHes `assigned_to`. The server notifies the new
owner; the list updates for everyone else through the stream.

---

## 7. AssistantPane

One screen, three blocks:

1. **Provider** — `configured` + `provider` + `ai_messages_sent` + `knowledge_chars`. Without
   a key the pane says so in a sentence and keeps working: the assistant answers from the
   facts text and labels itself `knowledge-base`.
2. **Switches** — `ai_enabled`, `auto_reply`, `business_hours_only`, `ai_tone`
   (friendlier/shorter/more formal style values), `greeting`.
3. **Knowledge** — the 8000-character facts box, with a live character count. This is the
   whole "training" surface today.

Plus a **Try it** box: `POST /ai/test` answers without sending and returns `{reply, provider,
configured, degraded, detail}`. Degraded answers carry their reason.

---

## 8. AnalyticsPane

Window select 7 / 30 / 90 days (the server clamps to that range). Renders:

- `totals` — inbound, outbound, delivery rate, open conversations, unread, contacts
- `series[]` — a day-by-day bar pair; the tallest day sets the scale, so no chart library
- `status_breakdown[]`, `type_breakdown[]` — the two donuts-as-bars
- `campaigns` — total / sent / recipients / delivered / failed
- `templates_by_status[]` — how much of the library is approved
- `top_bots[]` — bots by hits

No charting dependency: every visual is a div with a width percentage. That keeps the module
inside the existing bundle.

---

## 9. TemplatesPane

The pane is a table plus one builder, and the builder is the point: a template can be
authored here, checked against Meta's rules and submitted for review without leaving the
ERP.

- Table: name with the body underneath (and `rejected_reason` in red when there is one),
  category, language, `status` pill (plus `Meta: <STATUS>` when the two disagree), and the
  actions that apply to that row — `RefreshCw` on a `submitted` row (ask Meta now),
  `Copy` on a rejected row (fix it as a new draft), Edit, Delete.
- **Sync from Meta** → `POST /templates/sync`. The one action that requires a connection;
  disabled with an explanation when `connected` is false.
- **New / Edit** opens the builder: name, category, language, header type
  (`NONE`/`TEXT`/`IMAGE`/`VIDEO`/`DOCUMENT`/`LOCATION`) with header text or an attached
  file, body with `{{1}}`… inserters, one **sample value per placeholder** (Meta rejects
  placeholders without samples and names no field when it does), variable names, footer,
  and up to ten buttons (quick reply, URL, phone) — beside a live bubble that renders the
  samples, so the operator sees what the first customer will.
- **Validate** saves first, then asks `POST /templates/:id/validate` and prints every
  violation at once: the flash counts them and each one sits under the field that caused
  it (`errorFor(field)`).
- **Submit for approval** saves, then `POST /templates/:id/submit`. It answers `202` with
  Meta's id and `PENDING`; nothing goes to a customer. The `submitted` pill then waits on
  the server's 10-minute sync, or on the row's `RefreshCw`.
- **An approved template is one disabled `fieldset`.** Every field and inner button is
  frozen, Save draft and Submit are disabled with the reason in their `title`, and the
  footer offers **Duplicate as draft** (`POST /templates/:id/duplicate`) instead — the
  duplicate opens in the builder. The server refuses the write too
  (`APPROVED_IS_IMMUTABLE`), so the screen never offers a button that is certain to fail.
- `has_header_media` (a boolean from `templateView`) decides between "Attach file" and
  "Replace file"; the preview asks `GET /templates/:id/header-media` for a signed URL
  rather than rendering the stored key.
- **Delete** is local; an approved row asks first whether to delete at Meta too, because
  that cannot be undone.

The old boundary sentence is gone on purpose: a local draft is still a draft, but the
builder now carries it all the way to Meta and back.

---

## 10. CampaignsPane

- List: name with `All contacts · <when>` or `sends in HH:MM:SS` underneath, template name,
  `status` pill (plus the absolute send time for a scheduled row), a **progress bar** —
  `done / total` with `delivered` and `read` on the same line — then **Spend**, `Failed`,
  and the row's actions.
- **Spend** is the server's `recipients × cost_per_message`: `—` when no rate is set, with
  a title saying why. It prices the audience, not the messages Meta actually billed, so it
  is an estimate.
- **Cost per conversation (₹)** sits above the table beside Save rate → `PUT /settings`
  with `{ cost_per_message }`. The button stays disabled until the value differs from the
  saved one, and the list reloads afterwards so every row re-prices in place.
- **New**: name, template picker (from the shell's `templates`), audience tag, optional
  `scheduled_at` through a `datetime-local` (converted by `toLocalInput`, so editing never
  shifts the UTC time).
- **Send** is a two-step action. First `POST /campaigns/:id/preview`: how many contacts the
  tag currently selects, whether the number can send at all, whether the template is in a
  state Meta will accept. Only then does `POST /campaigns/:id/send` run, answering `202` —
  "Queued N", or "Scheduled for …" when the time is still to come.
- **Live**: while any row is `sending`, the list reloads every 3 s (`reload(true)`,
  silent). While any row is `scheduled`, `useNow(1000)` ticks the countdown and the list
  polls once a minute. An idle list does not tick at all.
- **Unschedule / Stop** is one button: a `sending` row shows Stop, a `scheduled` row shows
  Unschedule, and both call `POST /campaigns/:id/cancel`. A parked campaign has no rows to
  skip, so the server puts it back to `draft` ("Unscheduled — back to draft") and Send
  returns; a running one moves its unsent rows to `skipped`.
- **Retry**: appears only when `failed > 0`, and only when nothing is still sending →
  `POST /campaigns/:id/retry`, which resets the failed rows' attempts and drains again.
- **CampaignDetail** (`Users` icon): a panel with the derived counters (Total, Waiting,
  Sent, Delivered, Read, Failed, and **Est. spend** once a rate exists), the same progress
  bar, the run's `last_error`, filter chips (All / Failed / Waiting / Sent / Delivered /
  Read / Skipped) and the recipient rows — contact, status pill, the error text or
  `Sent <when>`, and how long ago it last moved. It polls on the same 3 s rhythm while the
  campaign is sending.
- `campaignNumbers()` reads both shapes — the list's raw columns (`read_count`) and the
  detail read's aliases (`read`, `total`) — so the table bar and the panel bar cannot
  disagree.

---

## 11. ChatbotsPane — the flow builder

`features/chatbots/` — 8 files. The screen edits **one document** (`{rootCardId,
returnCardId, handoffMessage, cards[], rules[]}`) and saves it whole, because a bot is a tree
and a tree saved card-by-card can be observed half-written.

| File | Lines | Role |
|---|---|---|
| `chatbots-pane.jsx` | 356 | state, load, save/discard, welcome settings, layout |
| `model.js` | 246 | the client half of the document: limits, normalisers, `withoutCard`, `reorderCards`, `shapeNote`, `usesList` |
| `api.js` | 36 | `fetchFlow`, `saveFlow`, `fetchLibrary`, `uploadMedia`, `removeMedia` |
| `components/cards-panel.jsx` | 117 | the card list: order, Entry/Returning badges, delete |
| `components/card-editor.jsx` | 291 | one card: heading, pictures, files, body, options |
| `components/rules-panel.jsx` | 167 | keyword rules: triggers, target card, per-rule on/off |
| `components/media-field.jsx` | 158 | picker + upload into the public library |
| `components/card-preview.jsx` | 144 | the WhatsApp bubble, drawn in WhatsApp's own colours |

State: `draft` and `saved` are two copies of the same document, and
`dirty = JSON.stringify(draft) !== JSON.stringify(saved)`. That one comparison drives the
"Unsaved changes" badge and the Discard/Save pair — no per-field dirty flags to fall out of
step.

Loading is `Promise.all([fetchFlow(), fetchLibrary().catch(() => [])])`: a storage outage
costs the owner the image picker, not the builder. `stored: false` renders a draft **derived
from the legacy keyword bots**, with a note saying so, so the first visit shows the bot the
workspace already has rather than a blank canvas.

The layout is a two-column grid — `minmax(0,1.35fr) minmax(300px,1fr)` — with cards and the
editor on the left and the sticky preview, rules and library on the right. On a narrow screen
the columns stack; the preview goes last because it is the least actionable.

Saving is one `PUT /bots/flow`. A refusal is the server's sentence, verbatim, in the flash
banner — `flowProblem` was written to be read by a person, so the client never paraphrases
it.

Deleting a card asks first and drops every reference to it (`withoutCard`): a button whose
only job was to open it disappears, it is removed from every `cards` run, a rule that replied
with it is removed, and it stops being the entry or returning card. The alternative — a
pointer to a card nobody can see — is exactly what the save validator would refuse.

---

## 12. WhatsAppPane — the connection wizard

495 lines, and the only pane that invents nothing. Three stages come from the **server**
(`account.stage`); the browser owns exactly one more, `waiting`.

```
STEPS = [details, webhook, live]
stepIndex(stage) = live ? 2 : webhook ? 1 : 0
```

`StepRail` draws the three steps: done → tick, current → accent, future → neutral.

**Stage `details`** — the credentials form, always open when the stage is here or `error`:

| Field | Help text in the UI |
|---|---|
| Meta access token | `SecretInput`; a stored token shows `•••• ••••` + last 4 and "paste a new one only to replace it" |
| Phone number ID | digits only |
| WhatsApp account ID (WABA) | "subscribing the app to it is what lets deliveries arrive" |
| App ID | advisory |
| App secret | `SecretInput`; "messages are rejected until it is saved" |
| Graph version | prefilled `v23.0`, pinned per connection |

Two buttons, and the difference matters:

- **Save details** → `PUT /account`. Details only. The tokens do not travel through it.
- **Connect and verify** → `POST /account/connect`. Verifies all eight checks, stores only on
  success, then clears the token fields in React state. The browser keeps no credential.

A failed connect lists every check with its state (`ok` / `failed` / `skipped`) and the
server's summary — the field Meta refused is visible, not inferred from one sentence.

**Stage `webhook`** — two `CopyRow`s (callback URL, verify token) with clipboard feedback, a
"Test the endpoint" button (`POST /check/webhook`), "Re-subscribe the app"
(`POST /account/subscribe`), and "Rotate the verify token" (`POST /verify-token/rotate`,
which invalidates the old token and clears the handshake proof). After connect the pane
polls:

```js
// 30 attempts, first after 3 s, then every 4 s
if (stage === 'live') { setWaiting(false); flash("Meta's handshake arrived — this number is live."); reload(); }
if (tries >= 30)      flash('No handshake after two minutes — check that the callback URL saved in Meta matches this one exactly.');
```

`waiting` is a browser state only. Nothing on the client can promote a number to *live*; only
the server's `webhook_verified_at` / `event_count` can.

**Stage `live`** — the connected card: display number, verified name, quality rating, app
secret badge, event count and last event time, with **Re-check** (`POST /check`) and
**Disconnect**.

**Disconnect** is two-step: a `role="alertdialog"` panel spelling out exactly what is erased
(access token, verify token, app secret, phone number ID, WABA id, handshake proof, and the
unsubscribe at Meta) and that **the inbox and its messages are kept**. Only then does
`POST /account/disconnect` run.

**Stage `error`** — the stored `failure_reason` in a red strip with **Check again**. The form
stays open underneath, because the fix is usually a field.

---

## 13. TeamPane

- Members: name, email, ERP role, and the WhatsApp role select (`admin` / `agent` / `viewer`).
  A deleted ERP user shows as "Removed staff".
- Add: candidates from `GET /team/candidates` (active staff not yet added) + a role picker.
- Remove: confirm, then `DELETE`.

The pane labels these as WhatsApp-level roles. Today they gate nothing on the server; the
section is honest about being a roster, and MASTER_PROMPT.md scopes making them real.

---

## 14. ProfilePane

Five fields — display name, about, address, hours, website — with the server's caps surfaced
as `maxLength`. Save returns `synced` and `sync_error`; the pane reports "Saved" when the row
was written and adds "pushed to Meta" or the reason it was not. A dropped Graph call never
loses the typing.

---

## 15. `whatsappAutomationAPI`

In `src/services/api.js`, starting line 526. Every call goes through the shared `request()`
wrapper, which reads `BASE` from `VITE_API_URL`, attaches `Authorization: Bearer bb_token`
from `localStorage`, and emits `bb:unauthorized` on 401.

```
overview()                     connection()                  connect(body)
getAccount()                   updateAccount(body)           verifyAccount()
disconnect()                   rotateVerifyToken()           subscribe()
status()                       check()                       checkWebhook()
getProfile() / updateProfile() getSettings() / updateSettings()
getAi() / testAi(question)
templates.list() / sync() / create() / update(id) / remove(id, remote)
templates.validate(id) / submit(id) / syncStatus(id) / duplicate(id)
templates.uploadHeader(id, file) / headerMedia(id)
campaigns.list() / get(id) / create() / update(id) / remove(id)
campaigns.preview(id) / send(id) / cancel(id) / retry(id) / recipients(id, status)
bots.list() / create() / update(id) / remove(id)
bots.flow() / saveFlow(flow)      bots.media.list() / upload(file) / remove(path)
contacts.list(search) / create() / update(id) / remove(id) / import(contacts)
inbox.list({limit,before,status}) / get(id, before) / reply(id, text, quotedId)
inbox.sendMedia(formData)      inbox.note(id, text)          inbox.updateNote(id, noteId, text)
inbox.removeNote(id, noteId)   inbox.sendTemplate(id, templateId, variables)
inbox.react(id, messageId, emoji)                            inbox.aiReply(id)
inbox.markRead(id)             inbox.media(messageId)        inbox.typing(id)
inbox.update(id, patch)        analytics(days)               team.list() / candidates() / …
inboxStream()                  // returns the EventSource URL with ?token=
```

`inboxStream()` is the only method that does not call `request()` — it builds a URL, because
`EventSource` cannot send an `Authorization` header. That is why the server verifies the
query-string token with the same secret and the same user lookup.

---

## 16. Styling and layout

- Every colour, radius and shadow is a `.gl-*` token from `src/styles/glass-system.css` /
  `tokens.css`. No pane hard-codes a hex value except the error text `#b91c1c`, which is the
  established danger tone in the design system — and `card-preview.jsx`, which draws
  WhatsApp's own bubble (canvas `#e6dfd6`, bubble `#ffffff`, ink `#111b21`) on purpose: the
  point of that panel is to look like the customer's phone, not like the dashboard.
- The palette is the module's white glassmorphism: `#FFFFFF` surfaces, `#F8FAFC` sunken,
  `#EA580C` accent. `--gl-ink-strong` / `--gl-ink-faint` / `--gl-line` do the typographic
  hierarchy.
- Layout is CSS grid with `minmax()` tracks and flex rows with `flexWrap: 'wrap'` everywhere,
  so every pane reflows without a media query. The inbox uses a two-column grid (list 320 px
  / thread 1fr) that collapses to the list only on narrow screens.
- Numbers use tabular figures; time is always relative (`3m`, `2h`) with an absolute title
  attribute.
- Motion is limited to the dashboard's `AnimatePresence` fade. No pane animates its own
  content, so an update never looks like a re-render.

---

## 17. Performance notes

Measured: production build exit 0, **2093 modules**. `WhatsAppAutomation` is bundled
in the `dashboard` chunk (`vite.config.js` `manualChunks`, 667 kB), so it costs nothing on the
customer-facing routes.

In the running app, on the local API with an empty database: every pane rendered with
`document.scrollingElement.scrollWidth - clientWidth === 0` (no horizontal overflow) and a
clean console.

Where it will strain:

1. **`GET /overview` + `GET /templates` on every shell mount.** Switching from Orders to
   Automation re-runs both. Correct, and cheap on an empty workspace; not cheap on 50k
   messages.
2. **No virtualisation.** The list is capped at the loaded page (`listSize`, 50 → more), and
   the thread at 60 per page, which keeps the DOM bounded by choice rather than by technique.
3. **Two 6-second timers per open inbox**, plus one SSE connection: three concurrent
   operations per operator tab. With five operators that is a steady background load even
   when nobody types.
4. **Client-side filter over the loaded page.** Instant, but "search" does not mean
   "search everything" — a contact on page 3 will not be found.
5. **`panes-inbox.jsx` at 1859 lines.** It is one component with 25 pieces of state. The
   next feature here should extract the composer and the thread into their own files before
   adding behaviour.

---

## 18. Verification performed

| Step | Evidence |
|---|---|
| Build | `npm run build` exit 0; dashboard chunk 514.9 kB / 117.6 kB gzip |
| Shell renders | 10 chips, sidebar group "Automation → WhatsApp Automation", heading "Overview" |
| Every pane opens | inbox, campaigns, templates, chatbots, assistant, analytics, whatsapp, team, profile — all with a heading and no overflow |
| Deep link on cold load | `?tab=automation&sub=team` → "Team & permission", chip `aria-selected` |
| Sidebar round-trip | Command Hub (`?tab=overview`) → WhatsApp Automation (`?tab=automation`) → Overview |
| Write path | created `ui_check_template` through the UI → "Template saved"; deleted → "Template deleted" |
| Console | no messages, no errors |
| Assistant without a key | "Knowledge base only", "0 AI replies sent", "0 characters of business facts", explicit no-key notice |
| Campaign schedule round-trip | rate ₹2 saved from the strip; Send on a future `scheduled_at` → "Scheduled for 2026-12-14T04:30:00.000Z" (10:00 IST), row `scheduled`, countdown ticking (13:45:14 → 13:45:11), then Unschedule → "Unscheduled — back to draft" with Send restored; no Graph call made |
| Spend estimate | the same campaign with 3 recipients priced ₹6 in the table and `Est. spend ₹6` in the detail |
| Template validation | Validate on a 2-placeholder body → "1 thing to fix…" plus inline "Give one sample value for each of the 2 placeholders"; after filling samples → "Meta should accept this template"; an IMAGE header with no file → error on `header_media_path` |
| Approved template is read-only | Edit on an approved row → one disabled fieldset (7 of 7 controls match `:disabled`), Save draft and Submit disabled, "Duplicate as draft" offered; a new draft stays fully editable |
| No Meta write | the template checks used Save draft / Validate / duplicate / delete only; the real number and the approved `insternship` template were never submitted to or messaged |
| Bot flow round-trip | `botFlow.save` → `botFlow.read` returned 2 cards, the entry card, 1 button and the hand-off line; deleting the row took `read` back to `stored:false` |
| Bot flow refuses a dead end | a rule with no trigger → "A rule has no trigger, so no customer message can ever fire it."; a rule pointing at a missing card → "A rule replies with a card that is not part of this flow."; the stored flow was unchanged both times |
| Bot media library | uploaded a 70-byte PNG to `cards/`, listed it, deleted it (list back to 0), and the guard refused `elsewhere/x.png` with "That file is not part of the card library" |
| Bot routes are declared before `/bots/:id` | `router.stack` order: GET/PUT `/bots/flow` and the three media routes, then GET/POST `/bots`, then PUT/DELETE `/bots/:id` |
| Frontend build | `npm run build` exit 0, 2093 modules, `dist/assets/dashboard-*.js` 667 kB |

Not exercised in a browser: the SSE stream with a real inbound delivery, media
rendering for an attachment Meta actually hosts, and the bot builder's own screen — that one
is verified by the build, the service round-trip and the route table above, not by clicks.

---

## 19. Known UI debt

| Item | Effect | Where it should go |
|---|---|---|
| No template analytics | the one remaining template gap against the standalone product: per-template send counts | AnalyticsPane |
| No per-campaign CSV export | the recipient list can be read, not handed to finance | campaign detail |
| Team roles are decorative | a "viewer" can send and disconnect | role-aware affordances + a server guard |
| No recipient preview before a campaign send | the confirm names a count, not the people | campaign detail with a recipient list |
| No attachment drag-and-drop | picker only | composer |
| No keyboard shortcuts | a chat tool without `Esc`/`Enter` habits | composer + list |
| One draft map per tab, not persisted | refresh loses drafts | `localStorage` per conversation |
| No unread count on the sidebar entry | the operator must open the module to see a waiting customer | dashboard badge fed by `/overview` |
