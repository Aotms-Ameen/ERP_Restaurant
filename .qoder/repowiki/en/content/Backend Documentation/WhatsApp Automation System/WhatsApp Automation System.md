# WhatsApp Automation System

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [botFlow.js](file://biryanibox-backend/services/botFlow.js)
- [whatsappBotFlow.js](file://biryanibox-backend/services/whatsappBotFlow.js)
- [secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [WhatsAppAutomation.jsx](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
</cite>

## Update Summary
**Changes Made**
- Removed the standalone `greeting` field from the bot flow model and moved greeting delivery into the inbound reply path so a new contact receives it once, before any card or assistant response.
- Skipped outbound note messages when building the conversation context for card routing, preventing operator notes from influencing menu decisions.
- Excluded internal notes and reactions from AI history so team chatter is not echoed back to customers.
- Added an order-shaped lead view that attaches the latest order-booking note payload directly to each contact row without a per-row API call.
- Filtered contacts by the newest conversation carrying a note whose payload marks `source: 'order-booking'`, separating real orders from manual operator notes.
- Simplified the stored flow shape by dropping the legacy `greeting` column while keeping root and return cards as the single source of truth for entry behavior.
- Cleaned up the welcome-card turn handler so only `card`, `cards`, `say`, and `handoff` actions are performed; the previous `welcome` branch no longer exists.
- Removed greeting prefixing from the knowledge fallback so the dedicated first-message greeting is never duplicated inside AI answers.

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Troubleshooting Guide](#troubleshooting-guide)
9. [Conclusion](#conclusion)

## Introduction
This document explains the WhatsApp Automation System embedded in the Biryani Box restaurant platform. It covers how the Express backend connects to Meta's Cloud API, records inbound and outbound messages, supports keyword bots and an AI assistant, manages templates, campaigns, contacts, team permissions, and exposes a React admin interface for day-to-day operations. The system is designed around a single restaurant workspace: account-level settings are singletons, while contacts, conversations, templates, campaigns, bots, and team members are ordinary CRUD resources.

The current implementation uses a secure, ordered connection workflow: credentials are validated against Meta before any row is written, secrets are stored as AES-256-GCM ciphertext, webhook signatures are verified with per-account keys, and the UI distinguishes details, webhook, and live stages rather than treating a saved token as proof of delivery. A 24-hour reply rule gates free-text responses, and a cached liveness check keeps the sidebar chip responsive without hammering Graph.

The system now includes a complete campaign management layer with audience segmentation, personalization variables, URL buttons, opt-in confirmation, pause/resume control, recipient-level tracking, CSV export, and integrated Meta template analytics for cost estimation. Template handling has been consolidated into dedicated service modules with Supabase-backed media storage, and the frontend provides a full campaign builder with accessibility improvements.

A recent refinement moved the customer greeting out of the authored bot flow and into the inbound reply pipeline. The greeting is still edited through the same settings screen, but it is now sent as its own initial message for brand-new contacts instead of being carried by every card or assistant answer. Operator notes are also filtered more carefully so they do not influence card routing or AI context, and the Leads table now attaches the latest order-booking note directly to each contact row.

## Project Structure
The automation feature spans four main layers:

- Express server entry point registers routes and raw webhook parsers.
- Route handlers implement REST endpoints and orchestrate Prisma queries.
- A service layer calls Meta's Graph API, runs the eight-field verification pipeline, and handles liveness, rotation, and subscription management.
- A React component renders the admin module and calls shared API helpers.
- Security utilities provide envelope encryption for sensitive credentials.

```mermaid
graph TB
subgraph "Frontend"
WAUI["WhatsAppAutomation.jsx"]
APIClient["api.js<br/>whatsappAutomationAPI"]
CampaignPane["campaigns-pane.jsx"]
TemplatesPane["templates-pane.jsx"]
end
subgraph "Express Backend"
Server["server.js"]
Routes["routes/whatsappAutomation.js"]
Service["services/whatsappService.js"]
SecretBox["utils/secretBox.js"]
CampaignRunner["services/whatsappCampaignRunner.js"]
CampaignService["services/whatsappCampaigns.js"]
LeadService["services/whatsappLeads.js"]
TemplateLibrary["services/whatsappTemplateLibrary.js"]
TemplateMedia["services/whatsappTemplateMedia.js"]
TemplateSend["services/whatsappTemplateSend.js"]
TemplateAnalytics["services/whatsappTemplateAnalytics.js"]
BotFlow["services/botFlow.js"]
BotFlowService["services/whatsappBotFlow.js"]
end
subgraph "Data & External APIs"
DB["Postgres via Prisma"]
Meta["Meta Cloud API"]
Supabase["Supabase Storage"]
AI["OpenAI / OpenRouter"]
end
WAUI --> APIClient
CampaignPane --> APIClient
TemplatesPane --> APIClient
APIClient --> Server
Server --> Routes
Routes --> Service
Routes --> SecretBox
Routes --> CampaignRunner
Routes --> CampaignService
Routes --> LeadService
Routes --> TemplateLibrary
Routes --> TemplateMedia
Routes --> TemplateSend
Routes --> TemplateAnalytics
Routes --> BotFlow
Routes --> BotFlowService
Service --> Meta
Service --> DB
Service --> AI
TemplateLibrary --> Supabase
TemplateMedia --> Supabase
Routes --> DB
```

**Diagram sources**
- [server.js:44-86](file://biryanibox-backend/server.js#L44-L86)
- [whatsappAutomation.js:11-33](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L33)
- [whatsappService.js:10-20](file://biryanibox-backend/services/whatsappService.js#L10-L20)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)
- [WhatsAppAutomation.jsx:1-17](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L17)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

**Section sources**
- [server.js:44-86](file://biryanibox-backend/server.js#L44-L86)
- [whatsappAutomation.js:1-33](file://biryanibox-backend/routes/whatsappAutomation.js#L1-L33)
- [whatsappService.js:1-20](file://biryanibox-backend/services/whatsappService.js#L1-L20)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)
- [WhatsAppAutomation.jsx:1-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L30)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

## Core Components
- **Express route module**: Provides protected admin endpoints and a public Meta webhook. It normalizes requests, validates inputs, persists data through Prisma, delegates Meta and AI calls to the service layer, and now implements the complete connect, status, rotation, subscribe, webhook-probe, template, campaign, bot, contact, lead, and AI workflows.
- **WhatsApp service**: Encapsulates Meta Graph calls, phone normalization, the eight-field verification pipeline, sealed secret migration, liveness caching, token rotation, subscription management, text/template sending, business profile updates, and AI reply logic with a knowledge fallback.
- **Template library services**: Consolidated template management including `whatsappTemplateLibrary` for catalog operations, `whatsappTemplatePayload` for message building, `whatsappTemplateSend` for sending, `whatsappTemplateAnalytics` for performance metrics, and `whatsappTemplateMedia` for Supabase-backed file handling.
- **Campaign management services**: `whatsappCampaigns` owns audience rules, recipient tracking, and send lifecycle; `whatsappCampaignRunner` handles batch processing and resume capability; `whatsappLeads` manages contact imports and spreadsheet processing.
- **Bot flow services**: `botFlow.js` defines the pure card, rule, tap, and validation model used by the builder and reply router. `whatsappBotFlow.js` persists the flow, uploads card media, performs turns, and sends lines or interactive cards.
- **Secret box utility**: Provides AES-256-GCM envelope encryption for storing sensitive credentials like Meta App Secrets, access tokens, and verify tokens, with automatic key derivation from environment variables.
- **React admin UI**: Renders overview, connection, inbox, templates, campaigns, bots, assistant, analytics, team, and profile panes. The connection pane now shows the ordered verification verdict, polls for Meta's handshake, rotates verify tokens, tests the webhook, and displays live delivery metrics. The campaign pane provides full audience selection, variable editing, recipient management, and progress tracking.
- **Shared API client**: Centralizes base URL, authorization headers, error handling, and typed helper methods for every automation endpoint, including the new connection, status, check, webhook probe, rotation, subscription, template, campaign, and analytics helpers.
- **Prisma schema**: Defines the Postgres models used by the automation module, including the expanded `WhatsAppAccount` model with sealed token columns, graph version, webhook proof, event counters, liveness cache, token expiry, and failure reason, plus new `WhatsAppCampaign` and `WhatsAppCampaignRecipient` models.

**Section sources**
- [whatsappAutomation.js:20-33](file://biryanibox-backend/routes/whatsappAutomation.js#L20-L33)
- [whatsappService.js:18-34](file://biryanibox-backend/services/whatsappService.js#L18-L34)
- [botFlow.js:1-13](file://biryanibox-backend/services/botFlow.js#L1-L13)
- [whatsappBotFlow.js:1-17](file://biryanibox-backend/services/whatsappBotFlow.js#L1-L17)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)
- [WhatsAppAutomation.jsx:19-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L19-L30)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

## Architecture Overview
The system follows a layered request flow:

1. The browser loads the WhatsApp Automation pane.
2. The React component calls `whatsappAutomationAPI` methods.
3. The shared client attaches the bearer token and sends JSON to `/api/whatsapp-automation`.
4. Express middleware validates ownership; route handlers call Prisma and the WhatsApp service.
5. For connection, the service runs eight ordered checks against Meta before writing anything.
6. Liveness is cached and refreshed only when the TTL expires or the operator forces a re-check.
7. Inbound messages arrive at the public webhook, are deduplicated, verified using per-account secrets, recorded, and may trigger auto-replies within the 24-hour window.
8. A new contact receives the greeting once before any card, keyword rule, or assistant response.
9. Card routing ignores outbound notes, and AI history excludes notes and reactions.
10. Campaigns are created with audience sources, personalization variables, and URL buttons, then run asynchronously with pause/resume capability and recipient-level tracking.
11. Templates are managed through consolidated services with Supabase media storage and Meta integration for approval status and analytics.
12. The Leads list attaches the latest order-booking note payload directly to each contact row.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant WAUI as "WhatsAppAutomation.jsx"
participant Client as "api.js"
participant Server as "server.js"
participant Router as "whatsappAutomation.js"
participant SecretBox as "secretBox.js"
participant Service as "whatsappService.js"
participant BotFlow as "botFlow.js"
participant BotFlowService as "whatsappBotFlow.js"
participant TemplateLib as "whatsappTemplateLibrary.js"
participant CampaignSvc as "whatsappCampaigns.js"
participant Meta as "Meta Cloud API"
participant Supabase as "Supabase Storage"
participant AI as "OpenAI/OpenRouter"
participant DB as "Postgres (Prisma)"
Browser->>WAUI : Open Automation tab
WAUI->>Client : GET /whatsapp-automation/connection
Client->>Server : HTTP GET with Authorization
Server->>Router : Connection handler
Router->>DB : Load account
Router->>Service : stageOf(account)
Service-->>Router : details | webhook | live
Router-->>Client : { account, stage }
Note over Browser,Meta : Connect flow
WAUI->>Client : POST /whatsapp-automation/account/connect
Client->>Server : Credentials payload
Server->>Router : Connect handler
Router->>Service : connectAccount(values)
Service->>Meta : Verify access token, number, app, WABA, version
Meta-->>Service : Phone and business facts
Service->>DB : Seal and store cipher columns
Service-->>Router : Verdict with checks
Router-->>Client : Checks, summary, fresh account
Note over Browser,Meta : Webhook delivery and greeting
Meta->>Server : POST /whatsapp-automation/webhook (raw body)
Server->>Router : Webhook handler
Router->>DB : Resolve account by phone/waba id
Router->>SecretBox : Decrypt app_secret_cipher
SecretBox-->>Router : app_secret
Router->>Router : Verify HMAC signature
Router->>DB : Upsert contact/conversation/message
Router->>Service : matchBot() or aiReply()
Service->>AI : Optional chat completions
AI-->>Service : Reply text or fallback
Service->>Meta : sendText() or sendTemplate()
Meta-->>Service : wamid
Service-->>Router : Result
Router->>DB : Persist out-message and status
Router->>BotFlowService : autoReply(contact, conversation, isNewContact)
BotFlowService->>BotFlow : read() and cardTurn()
BotFlow-->>BotFlowService : Turn or null
BotFlowService->>Meta : Send greeting, card, or handoff
Meta-->>BotFlowService : Delivery result
BotFlowService-->>Router : Sent or failed
Router-->>Meta : 200
```

**Diagram sources**
- [server.js:44-53](file://biryanibox-backend/server.js#L44-L53)
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:373-495](file://biryanibox-backend/routes/whatsappAutomation.js#L373-L495)
- [whatsappService.js:490-554](file://biryanibox-backend/services/whatsappService.js#L490-L554)
- [whatsappService.js:673-683](file://biryanibox-backend/services/whatsappService.js#L673-L683)
- [whatsappService.js:747-798](file://biryanibox-backend/services/whatsappService.js#L747-L798)
- [secretBox.js:68-89](file://biryanibox-backend/utils/secretBox.js#L68-L89)
- [whatsappBotFlow.js:251-279](file://biryanibox-backend/services/whatsappBotFlow.js#L251-L279)

## Detailed Component Analysis

### Express Entry Point and Webhook Handling
The server mounts the automation router under `/api/whatsapp-automation`, keeps webhook bodies raw so HMAC verification works on exact bytes, and provides a health check that touches the database.

Key behaviors:
- Raw body parsing for payments and the WhatsApp webhook.
- CORS configuration allowing configured origins and Vercel preview URLs.
- Background jobs for catering reminders and reservation alerts run independently from the automation module but share the same server process.

```mermaid
flowchart TD
Start(["Server startup"]) --> Parse["Register raw body parsers<br/>for webhook and payments"]
Parse --> Mount["Mount /api/whatsapp-automation router"]
Mount --> Health["Expose /api/health with live DB check"]
Health --> Jobs["Start background jobs:<br/>catering reminder, reservation alert"]
Jobs --> Ready(["Listening on PORT"])
```

**Diagram sources**
- [server.js:44-53](file://biryanibox-backend/server.js#L44-L53)
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [server.js:90-112](file://biryanibox-backend/server.js#L90-L112)
- [server.js:139-273](file://biryanibox-backend/server.js#L139-L273)
- [server.js:275-369](file://biryanibox-backend/server.js#L275-L369)

**Section sources**
- [server.js:44-53](file://biryanibox-backend/server.js#L44-L53)
- [server.js:86-112](file://biryanibox-backend/server.js#L86-L112)

### Route Module: Admin Endpoints, Public Webhook, and New Connection Workflow
The route module now implements:
- A public GET handshake and POST webhook for Meta.
- A dedicated `GET /connection` endpoint returning the account view, derived stage, and callback URL.
- A `POST /account/connect` endpoint that validates all fields against Meta before persisting anything.
- A restricted `PUT /account` endpoint that refuses access and verify tokens and accepts only details plus the optional app secret and graph version.
- Legacy `POST /account/verify` and `PUT /account` remain available for one release but no longer write connection state.
- New endpoints for cached status, forced check, webhook probe, verify-token rotation, and subscription resubscribe.
- Deterministic keyword-bot matching before AI replies.
- Robust error mapping for Prisma not-found, duplicate errors, and `WhatsappError` verdicts.
- Complete template management endpoints with media upload, submission, analytics, and deletion.
- Full campaign lifecycle endpoints including creation, audience management, start/pause/resume/cancel, testing, and CSV export.
- Contact import and management with spreadsheet processing.
- Bot CRUD operations with keyword matching.
- AI assistant settings and test endpoints.
- An enriched contact list that attaches the latest order-booking note payload to each lead.

Webhook processing:
- Verifies optional HMAC signature using per-account `app_secret_cipher` decrypted via `secretBox.open()`.
- Stamps delivery proof immediately, then deduplicates by `meta_id`.
- Records inbound messages, upserts contacts and conversations, bumps unread counters, and triggers auto-reply.
- Updates delivery/read/failure statuses from Meta receipts.
- Applies template status updates from Meta's insights feed.

Auto-reply logic:
- Sends the greeting once for a brand-new contact before any other reply.
- If keyword bots are enabled, matches first.
- Otherwise, if AI is enabled, builds context from recent conversation history and asks the model.
- Persists outgoing messages and conversation timestamps regardless of delivery outcome.

```mermaid
flowchart TD
Hook(["POST /webhook"]) --> Parse["Parse payload and resolve account"]
Parse --> Stamp["noteEvent(): bump last_event_at,<br/>event_count"]
Stamp --> Dedup{"message.id seen?"}
Dedup --> |Yes| Done(["Return 200, skip duplicate"])
Dedup --> |No| CheckSecret{"Has app_secret_cipher?"}
CheckSecret --> |No| Reject["Reject: APP_SECRET_MISSING"]
CheckSecret --> |Yes| Decrypt["Decrypt with secretBox.open()"]
Decrypt --> Verify["Verify HMAC signature"]
Verify --> Valid{"Signature valid?"}
Valid --> |No| RejectSig["Reject: SIGNATURE_INVALID"]
Valid --> |Yes| Process["Process entries and changes"]
Process --> Receipts["Update sent/received/failed statuses"]
Process --> Record["recordInbound(): upsert contact,<br/>conversation, message"]
Record --> Auto{"auto_reply or ai_enabled?"}
Auto --> |No| Done
Auto --> |Yes| Greeting{"New contact<br/>with greeting?"}
Greeting --> |Yes| SendGreeting["Send greeting line"]
Greeting --> |No| Flow{"Stored flow<br/>and auto_reply?"}
SendGreeting --> Flow
Flow --> |Yes| CardTurn["Read outbound excluding notes,<br/>run cardTurn()"]
CardTurn --> Matched{"Turn matched?"}
Matched --> |Yes| Perform["perform(turn)"]
Matched --> |No| Keyword{"Legacy keyword bot?"}
Keyword --> |Yes| SendBot["Send bot reply"]
Keyword --> |No| AI{"AI enabled?"}
AI --> |Yes| AskAI["aiReply(question, history, settings)"]
AI --> |No| Fallback["Send entry or return card"]
Perform --> PersistOut["Persist out-message"]
SendBot --> PersistOut
AskAI --> PersistOut
Fallback --> PersistOut
PersistOut --> Done
```

**Diagram sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:94-139](file://biryanibox-backend/routes/whatsappAutomation.js#L94-L139)
- [whatsappAutomation.js:141-202](file://biryanibox-backend/routes/whatsappAutomation.js#L141-L202)
- [whatsappAutomation.js:204-261](file://biryanibox-backend/routes/whatsappAutomation.js#L204-L261)
- [whatsappAutomation.js:373-495](file://biryanibox-backend/routes/whatsappAutomation.js#L373-L495)
- [whatsappAutomation.js:1910-1960](file://biryanibox-backend/routes/whatsappAutomation.js#L1910-L1960)
- [secretBox.js:68-89](file://biryanibox-backend/utils/secretBox.js#L68-L89)

**Section sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:94-139](file://biryanibox-backend/routes/whatsappAutomation.js#L94-L139)
- [whatsappAutomation.js:141-202](file://biryanibox-backend/routes/whatsappAutomation.js#L141-L202)
- [whatsappAutomation.js:204-261](file://biryanibox-backend/routes/whatsappAutomation.js#L204-L261)
- [whatsappAutomation.js:373-495](file://biryanibox-backend/routes/whatsappAutomation.js#L373-L495)
- [whatsappAutomation.js:1910-1960](file://biryanibox-backend/routes/whatsappAutomation.js#L1910-L1960)

### Enhanced Webhook URL Management
The system continues to derive the authoritative webhook URL from the `WHATSAPP_WEBHOOK_PUBLIC_URL` environment variable. The `publicWebhookUrl()` function sanitizes trailing slashes and returns `null` when no deployment-specific value exists, preventing stale localhost URLs from being shown. Both `/overview` and `/account` responses include this value, and the connection pane prefers it over any client-side inference.

```mermaid
flowchart TD
EnvCheck["Check WHATSAPP_WEBHOOK_PUBLIC_URL"] --> HasValue{"Has configured value?"}
HasValue --> |Yes| Sanitize["Sanitize URL (remove trailing slashes)"]
HasValue --> |No| ReturnNull["Return null"]
Sanitize --> ReturnUrl["Return sanitized URL"]
ReturnUrl --> Endpoint["Include in /overview, /account, and /connection responses"]
ReturnNull --> Endpoint
```

**Diagram sources**
- [whatsappAutomation.js:65-68](file://biryanibox-backend/routes/whatsappAutomation.js#L65-L68)
- [whatsappAutomation.js:306-332](file://biryanibox-backend/routes/whatsappAutomation.js#L306-L332)
- [whatsappAutomation.js:338-342](file://biryanibox-backend/routes/whatsappAutomation.js#L338-L342)

**Section sources**
- [whatsappAutomation.js:65-68](file://biryanibox-backend/routes/whatsappAutomation.js#L65-L68)
- [whatsappAutomation.js:306-332](file://biryanibox-backend/routes/whatsappAutomation.js#L306-L332)
- [whatsappAutomation.js:338-342](file://biryanibox-backend/routes/whatsappAutomation.js#L338-L342)

### Enhanced Verification Token Support
The webhook handshake still resolves the expected token through the same precedence chain: database `verify_token_cipher` or `verify_token`, followed by `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, then `WHATSAPP_VERIFY_TOKEN`, falling back to an empty string. The GET handshake now stamps `webhook_verified_at` instead of the older `verified_at`, making the handshake itself the proof that Meta can reach this deployment.

```mermaid
flowchart TD
TokenCheck["Get verify token"] --> CipherCheck{"verify_token_cipher present?"}
CipherCheck --> |Yes| UseCipher["Decrypt and use sealed token"]
CipherCheck --> |No| DbCheck{"Legacy verify_token present?"}
DbCheck --> |Yes| UseDb["Use plaintext token"]
DbCheck --> |No| EnvCheck{"WHATSAPP_WEBHOOK_VERIFY_TOKEN set?"}
EnvCheck --> |Yes| UseEnv1["Use WHATSAPP_WEBHOOK_VERIFY_TOKEN"]
EnvCheck --> |No| LegacyCheck{"WHATSAPP_VERIFY_TOKEN set?"}
LegacyCheck --> |Yes| UseEnv2["Use WHATSAPP_VERIFY_TOKEN"]
LegacyCheck --> |No| UseEmpty["Use empty string"]
UseCipher --> Compare["Compare with Meta token"]
UseDb --> Compare
UseEnv1 --> Compare
UseEnv2 --> Compare
UseEmpty --> Compare
```

**Diagram sources**
- [whatsappAutomation.js:80-106](file://biryanibox-backend/routes/whatsappAutomation.js#L80-L106)
- [whatsappService.js:83-88](file://biryanibox-backend/services/whatsappService.js#L83-L88)

**Section sources**
- [whatsappAutomation.js:80-106](file://biryanibox-backend/routes/whatsappAutomation.js#L80-L106)
- [whatsappService.js:83-88](file://biryanibox-backend/services/whatsappService.js#L83-L88)

### Per-Account Sealed Tokens and Graph Version Handling
The `WhatsAppAccount` model now stores the access token and verify token as AES-256-GCM ciphertext in `access_token_cipher` and `verify_token_cipher`, while keeping the legacy plaintext columns only until the drop migration runs. Every read path prefers the sealed copy and falls back to plaintext for backward compatibility. The `graph_version` column is per connection, so changing the deployment default never migrates a working row.

Key behaviors:
- `sealSecret()` throws `ENCRYPTION_KEY_MISSING` when `WHATSAPP_ENCRYPTION_KEY` is absent or too short.
- `openSecretOrNull()` returns `null` for missing or unreadable ciphertext.
- `accessTokenOf()` throws `SECRET_UNREADABLE` when the sealed access token cannot be decrypted.
- `verifyTokenOf()` returns the decrypted cipher or the legacy plaintext.
- `migrateLegacySecrets()` seals existing plaintext values on first read without failing the caller.
- `connectAccount()` writes only cipher columns and clears the plaintext columns.
- `disconnect()` clears both cipher and plaintext token columns.

```mermaid
flowchart TD
Save["Connect or Save Details"] --> Encrypt["Encrypt with sealSecret()"]
Encrypt --> StoreCipher["Store access_token_cipher,<br/>verify_token_cipher, app_secret_cipher"]
StoreCipher --> ClearPlain["Clear legacy access_token,<br/>verify_token"]
ClearPlain --> Read["First read"]
Read --> Migrate{"Plaintext present,<br/>cipher absent?"}
Migrate --> |Yes| Backfill["Seal and write cipher column"]
Migrate --> |No| UseCipher["Prefer cipher column"]
Backfill --> UseCipher
UseCipher --> Decrypt["Decrypt with openSecretOrNull()"]
Decrypt --> Success{"Decryption successful?"}
Success --> |Yes| UseToken["Use opened token"]
Success --> |No| Error["Throw SECRET_UNREADABLE"]
```

**Diagram sources**
- [whatsappService.js:47-66](file://biryanibox-backend/services/whatsappService.js#L47-L66)
- [whatsappService.js:68-88](file://biryanibox-backend/services/whatsappService.js#L68-L88)
- [whatsappService.js:101-131](file://biryanibox-backend/services/whatsappService.js#L101-L131)
- [whatsappService.js:517-546](file://biryanibox-backend/services/whatsappService.js#L517-L546)

**Section sources**
- [whatsappService.js:47-66](file://biryanibox-backend/services/whatsappService.js#L47-L66)
- [whatsappService.js:68-88](file://biryanibox-backend/services/whatsappService.js#L68-L88)
- [whatsappService.js:101-131](file://biryanibox-backend/services/whatsappService.js#L101-L131)
- [whatsappService.js:517-546](file://biryanibox-backend/services/whatsappService.js#L517-L546)

### Complete Connection Verification Pipeline
`POST /account/connect` is the single authoritative connection step. It validates input, runs eight ordered checks against Meta, and writes nothing unless every blocking check passes. Advisory checks such as the app secret format and webhook subscription do not block saving, because their real proof comes later.

The check order is:
1. Access token.
2. Phone number ID.
3. App ID.
4. App secret.
5. Graph version.
6. Business Account ID.
7. Verify token.
8. Webhook subscription.

When Meta rejects a call, `blame()` maps the error into a field category: transport, access token, graph version, node, or unknown. The first blocking failure becomes the user-facing summary, and the full ordered list is returned so the UI can render each line.

```mermaid
flowchart TD
Input["POST /account/connect"] --> Validate["validateConnectInput()"]
Validate --> Errors{"Validation errors?"}
Errors --> |Yes| Invalid["INVALID_INPUT with field errors"]
Errors --> |No| RunChecks["runChecks(values)"]
RunChecks --> AccessToken["Access token + Graph version"]
AccessToken --> PhoneId["Phone number ID"]
PhoneId --> AppId["App ID"]
AppId --> AppSecret["App secret"]
AppSecret --> BusinessId["Business Account ID"]
BusinessId --> VerifyToken["Verify token"]
VerifyToken --> Subscription["Webhook subscription"]
Subscription --> AllOk{"All blocking checks ok?"}
AllOk --> |No| Verdict["CHECKS_FAILED with ordered checks"]
AllOk --> |Yes| Seal["Seal tokens and app secret"]
Seal --> Write["Write cipher columns,<br/>clear plaintext, set connected"]
Write --> Success["Summary, checks, fresh account"]
```

**Diagram sources**
- [whatsappService.js:247-267](file://biryanibox-backend/services/whatsappService.js#L247-L267)
- [whatsappService.js:284-308](file://biryanibox-backend/services/whatsappService.js#L284-L308)
- [whatsappService.js:329-434](file://biryanibox-backend/services/whatsappService.js#L329-L434)
- [whatsappService.js:442-474](file://biryanibox-backend/services/whatsappService.js#L442-L474)
- [whatsappService.js:490-554](file://biryanibox-backend/services/whatsappService.js#L490-L554)

**Section sources**
- [whatsappService.js:247-267](file://biryanibox-backend/services/whatsappService.js#L247-L267)
- [whatsappService.js:284-308](file://biryanibox-backend/services/whatsappService.js#L284-L308)
- [whatsappService.js:329-434](file://biryanibox-backend/services/whatsappService.js#L329-L434)
- [whatsappService.js:442-474](file://biryanibox-backend/services/whatsappService.js#L442-L474)
- [whatsappService.js:490-554](file://biryanibox-backend/services/whatsappService.js#L490-L554)

### Connection Status, Rotation, and Subscription Management
Several new endpoints support ongoing connection maintenance:

- `GET /connection` returns the account view, derived stage, and callback URL.
- `GET /status` returns a cached verdict unless the TTL has expired.
- `POST /check` forces a Graph re-check and returns the fresh account.
- `POST /check/webhook` issues Meta's own handshake against the public callback URL and reports whether the challenge was echoed.
- `POST /verify-token/rotate` generates a new verify token, clears the old one, and clears the handshake proof.
- `POST /account/subscribe` re-runs `subscribed_apps` without touching credentials.
- `POST /account/disconnect` clears both cipher and plaintext tokens, resets counters, and clears the handshake proof.

The `stageOf()` function derives `details`, `webhook`, `live`, or `error` from what the row actually proves. A number with a usable token but no handshake is `webhook`; a handshake or at least one delivered event makes it `live`.

```mermaid
flowchart TD
Stage["stageOf(row)"] --> HasToken{"phone_number_id<br/>and usable token?"}
HasToken --> |No| Details["details"]
HasToken --> |Yes| IsError{"status === 'error'?"}
IsError --> |Yes| ErrorState["error"]
IsError --> |No| Receiving{"webhook_verified_at<br/>or event_count > 0?"}
Receiving --> |Yes| Live["live"]
Receiving --> |No| Webhook["webhook"]
```

**Diagram sources**
- [whatsappService.js:587-612](file://biryanibox-backend/services/whatsappService.js#L587-L612)

**Section sources**
- [whatsappAutomation.js:482-577](file://biryanibox-backend/routes/whatsappAutomation.js#L482-L577)
- [whatsappAutomation.js:610-686](file://biryanibox-backend/routes/whatsappAutomation.js#L610-686)
- [whatsappService.js:587-612](file://biryanibox-backend/services/whatsappService.js#L587-L612)
- [whatsappService.js:685-708](file://biryanibox-backend/services/whatsappService.js#L685-L708)

### Secret Box Utility: Envelope Encryption
The secretBox utility provides AES-256-GCM envelope encryption for storing sensitive credentials that must survive a database leak.

Key characteristics:
- Uses AES-256-GCM authenticated encryption with random IVs.
- Derives encryption key from `WHATSAPP_ENCRYPTION_KEY` environment variable using SHA-256 hashing.
- Stores ciphertext in format `v1.<iv>.<tag>.<ciphertext>` with base64url encoding.
- Provides versioning support for future key rotation scenarios.
- Throws specific error codes (`KEY_MISSING`, `MALFORMED`, `UNDECRYPTABLE`) for different failure modes.
- Caches derived keys per process to avoid repeated computation.

```mermaid
classDiagram
class SecretBoxError {
+string name
+string code
+constructor(code, message)
}
class SecretBox {
+seal(plain) string
+open(payload) string
+isConfigured() boolean
+encryptionKey() Buffer?
+requireKey() Buffer
}
class EncryptionKey {
+Buffer key
+string source
}
SecretBox --> SecretBoxError : "throws"
SecretBox --> EncryptionKey : "uses"
```

**Diagram sources**
- [secretBox.js:16-22](file://biryanibox-backend/utils/secretBox.js#L16-L22)
- [secretBox.js:30-38](file://biryanibox-backend/utils/secretBox.js#L30-L38)
- [secretBox.js:54-89](file://biryanibox-backend/utils/secretBox.js#L54-L89)

**Section sources**
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)

### WhatsApp Service: Meta Calls, Liveness, and Sending
The service layer centralizes:
- Phone normalization.
- Singleton account retrieval with legacy secret migration.
- Graph API wrapper with timeout, error extraction, and typed failures.
- Eight-field connection verification with ordered blame mapping.
- Sealed token access, verify-token generation, rotation, and subscription management.
- Cached liveness checking with configurable TTL.
- Text and template sending with per-call version resolution.
- Business profile push.
- AI vendor detection, prompt assembly, fallback answer generation, and degraded-mode behavior.
- Template catalog operations, media upload, analytics retrieval, and insights management.

Important characteristics:
- All Graph calls use a configurable base URL and per-account graph version.
- Timeouts prevent long hangs when Meta is slow.
- Errors carry machine-readable codes such as `META_UNREACHABLE`, `META_REJECTED`, `WHATSAPP_NOT_CONNECTED`, `SECRET_UNREADABLE`, and `ENCRYPTION_KEY_MISSING`.
- AI replies fall back to stored knowledge lines when no provider is configured or the model fails.
- `canSend()` is the non-throwing gate used by auto-reply, campaign, and profile paths.
- Template operations integrate with Supabase for media storage and Meta for approval status.
- The knowledge fallback no longer prefixes the greeting, because the dedicated first-message greeting is already sent separately.

```mermaid
classDiagram
class WhatsappError {
+string name
+string code
+constructor(message, code)
}
class WhatsAppService {
+normalizePhone(raw) string
+getAccount() Account
+sealSecret(plain) string
+openSecretOrNull(cipher) string?
+accessTokenOf(account) string
+verifyTokenOf(account) string?
+generateVerifyToken() string
+migrateLegacySecrets(row) Account
+connectAccount(account, body) Verdict
+status(account, options) Verdict
+rotateVerifyToken(account) RotateResult
+subscribeAccount(account) boolean
+noteEvent(accountId) void
+sendText(account, to, text) string?
+sendTemplate(account, to, template, variables) string?
+pushProfile(account, profile) boolean
+aiConfigured() boolean
+aiVendor() Vendor?
+aiReply(params) Reply
+fallbackAnswer(question, settings, businessName) string
+matchBot(text) Bot?
+canSend(account) boolean
+stageOf(row) string
+listMessageTemplates(account, options) Array
+uploadTemplateMedia(params) string
+getTemplateAnalytics(params) Analytics
+enableTemplateInsights(params) boolean
}
class Account {
+string id
+string phone_number_id
+string waba_id
+string business_name
+string access_token_cipher
+string verify_token_cipher
+string meta_app_id
+string app_secret_cipher
+string display_phone_number
+string verified_name
+string quality_rating
+string status
+string graph_version
+DateTime webhook_verified_at
+DateTime last_event_at
+int event_count
+DateTime last_check_at
+DateTime token_expires_at
+string failure_reason
+string last_error
}
class Vendor {
+string name
+string base
+string model
+string key
}
class Reply {
+boolean ok
+boolean configured
+string provider
+string text
+string detail
}
class Analytics {
+Array points
+string currency
}
WhatsAppService --> Account : "reads/writes"
WhatsAppService --> Vendor : "selects"
WhatsAppService --> Reply : "returns"
WhatsAppService --> Analytics : "returns"
WhatsappError <.. WhatsAppService : "throws"
```

**Diagram sources**
- [whatsappService.js:18-34](file://biryanibox-backend/services/whatsappService.js#L18-L34)
- [whatsappService.js:47-66](file://biryanibox-backend/services/whatsappService.js#L47-L66)
- [whatsappService.js:68-88](file://biryanibox-backend/services/whatsappService.js#L68-L88)
- [whatsappService.js:101-138](file://biryanibox-backend/services/whatsappService.js#L101-L138)
- [whatsappService.js:142-200](file://biryanibox-backend/services/whatsappService.js#L142-L200)
- [whatsappService.js:247-434](file://biryanibox-backend/services/whatsappService.js#L247-L434)
- [whatsappService.js:490-554](file://biryanibox-backend/services/whatsappService.js#L490-L554)
- [whatsappService.js:558-585](file://biryanibox-backend/services/whatsappService.js#L558-L585)
- [whatsappService.js:587-612](file://biryanibox-backend/services/whatsappService.js#L587-L612)
- [whatsappService.js:619-683](file://biryanibox-backend/services/whatsappService.js#L619-L683)
- [whatsappService.js:685-708](file://biryanibox-backend/services/whatsappService.js#L685-L708)
- [whatsappService.js:747-798](file://biryanibox-backend/services/whatsappService.js#L747-L798)
- [whatsappService.js:1743-1749](file://biryanibox-backend/services/whatsappService.js#L1743-L1749)
- [whatsappService.js:1755-1834](file://biryanibox-backend/services/whatsappService.js#L1755-L1834)
- [whatsappService.js:1836-1849](file://biryanibox-backend/services/whatsappService.js#L1836-L1849)
- [whatsappService.js:1851-1917](file://biryanibox-backend/services/whatsappService.js#L1851-L1917)

**Section sources**
- [whatsappService.js:18-34](file://biryanibox-backend/services/whatsappService.js#L18-L34)
- [whatsappService.js:47-66](file://biryanibox-backend/services/whatsappService.js#L47-L66)
- [whatsappService.js:68-88](file://biryanibox-backend/services/whatsappService.js#L68-L88)
- [whatsappService.js:101-138](file://biryanibox-backend/services/whatsappService.js#L101-L138)
- [whatsappService.js:142-200](file://biryanibox-backend/services/whatsappService.js#L142-L200)
- [whatsappService.js:247-434](file://biryanibox-backend/services/whatsappService.js#L247-L434)
- [whatsappService.js:490-554](file://biryanibox-backend/services/whatsappService.js#L490-L554)
- [whatsappService.js:558-585](file://biryanibox-backend/services/whatsappService.js#L558-L585)
- [whatsappService.js:587-612](file://biryanibox-backend/services/whatsappService.js#L587-L612)
- [whatsappService.js:619-683](file://biryanibox-backend/services/whatsappService.js#L619-L683)
- [whatsappService.js:685-708](file://biryanibox-backend/services/whatsappService.js#L685-L708)
- [whatsappService.js:747-798](file://biryanibox-backend/services/whatsappService.js#L747-L798)
- [whatsappService.js:1743-1749](file://biryanibox-backend/services/whatsappService.js#L1743-L1749)
- [whatsappService.js:1755-1834](file://biryanibox-backend/services/whatsappService.js#L1755-L1834)
- [whatsappService.js:1836-1849](file://biryanibox-backend/services/whatsappService.js#L1836-L1849)
- [whatsappService.js:1851-1917](file://biryanibox-backend/services/whatsappService.js#L1851-L1917)

### Bot Flow Model and Cleanup
The bot flow model now omits the standalone `greeting` field. Its responsibilities were split between two places:

- The settings `greeting` is sent once, immediately after a new contact is recorded and before any card, keyword rule, or assistant response.
- The stored flow retains only `rootCardId` and `returnCardId`, which decide which card a stranger or returning customer sees when no explicit turn matched.

`botFlow.emptyFlow()` and `botFlow.flowIn()` no longer read or validate a `greeting` property. Validation still enforces card limits, duplicate IDs, button targets, hand-off length, and rule integrity, but the former greeting-length check is gone.

`whatsappBotFlow.perform()` no longer contains a `welcome` case. Only `say`, `handoff`, `card`, and `cards` are executed. A card turn is therefore always represented as `{ kind: 'card', flow, card }`, even when it represents the entry or returning-customer card.

```mermaid
flowchart TD
Draft["deriveFlow(bots)"] --> Empty["emptyFlow()<br/>no greeting field"]
Empty --> Cards["Build cards and rules<br/>from legacy bots"]
Cards --> Stored["Saved flow holds:<br/>id, rootCardId, returnCardId,<br/>handoffMessage, cards, rules"]
Stored --> Read["read() returns stored or derived flow"]
Read --> Reply["autoReply()"]
Reply --> Greeting["Send settings.greeting once<br/>when isNewContact"]
Greeting --> Routing["cardTurn(), ruleReply(),<br/>keyword bot, AI, or entry card"]
Routing --> Perform["perform({ kind: 'card'|'say'|'handoff'|'cards' })"]
```

**Diagram sources**
- [botFlow.js:63-64](file://biryanibox-backend/services/botFlow.js#L63-L64)
- [botFlow.js:123-139](file://biryanibox-backend/services/botFlow.js#L123-L139)
- [botFlow.js:285-327](file://biryanibox-backend/services/botFlow.js#L285-L327)
- [whatsappAutomation.js:388-394](file://biryanibox-backend/routes/whatsappAutomation.js#L388-L394)
- [whatsappAutomation.js:477-492](file://biryanibox-backend/routes/whatsappAutomation.js#L477-L492)
- [whatsappBotFlow.js:251-279](file://biryanibox-backend/services/whatsappBotFlow.js#L251-L279)

**Section sources**
- [botFlow.js:63-64](file://biryanibox-backend/services/botFlow.js#L63-L64)
- [botFlow.js:123-139](file://biryanibox-backend/services/botFlow.js#L123-L139)
- [botFlow.js:285-327](file://biryanibox-backend/services/botFlow.js#L285-L327)
- [whatsappAutomation.js:388-394](file://biryanibox-backend/routes/whatsappAutomation.js#L388-L394)
- [whatsappAutomation.js:477-492](file://biryanibox-backend/routes/whatsappAutomation.js#L477-L492)
- [whatsappBotFlow.js:251-279](file://biryanibox-backend/services/whatsappBotFlow.js#L251-L279)

### Improved Note Message Filtering
Two separate filters now keep operator notes out of automated decision paths:

1. **Card routing context**: When a stored flow is active, `autoReply()` reads the most recent 20 outbound messages but excludes rows where `message_type` is `note`. Notes never reached the customer's phone, so they cannot represent a visible menu choice.
2. **AI history**: When AI is enabled, the assistant reads the most recent 10 messages but excludes both `note` and `reaction` types. Internal team notes and reactions are therefore not fed to the model and cannot be echoed back.

These changes make the distinction between customer-visible messages and internal notes explicit in both deterministic and AI reply paths.

```mermaid
flowchart TD
Inbound["Customer message"] --> OutboundQuery{"Stored flow active?"}
OutboundQuery --> |Yes| CardContext["Load 20 outbound messages<br/>excluding message_type = 'note'"]
OutboundQuery --> |No| KeywordPath["Legacy keyword bot lookup"]
CardContext --> CardTurn["botFlow.cardTurn(outbound)"]
CardTurn --> Matched{"Turn matched?"}
Matched --> |Yes| Perform["perform(turn)"]
Matched --> |No| RuleMatch["ruleReply(flow, body)"]
RuleMatch --> RuleHit{"Rule matched?"}
RuleHit --> |Yes| Perform
RuleHit --> |No| AIPath{"AI enabled?"}
KeywordPath --> KeywordHit{"Bot matched?"}
KeywordHit --> |Yes| SendBot["Send bot reply"]
KeywordHit --> |No| AIPath
AIPath --> |Yes| AIHistory["Load 10 messages<br/>excluding 'note' and 'reaction'"]
AIHistory --> AskAI["aiReply(question, history)"]
AskAI --> SendAI["Send AI reply"]
AIPath --> |No| Fallback["Send entry or return card"]
Perform --> Done(["Conversation updated"])
SendBot --> Done
SendAI --> Done
Fallback --> Done
```

**Diagram sources**
- [whatsappAutomation.js:398-419](file://biryanibox-backend/routes/whatsappAutomation.js#L398-L419)
- [whatsappAutomation.js:446-475](file://biryanibox-backend/routes/whatsappAutomation.js#L446-L475)

**Section sources**
- [whatsappAutomation.js:398-419](file://biryanibox-backend/routes/whatsappAutomation.js#L398-L419)
- [whatsappAutomation.js:446-475](file://biryanibox-backend/routes/whatsappAutomation.js#L446-L475)

### Enhanced Lead View and Order-Booking Notes
The `/contacts` endpoint now returns each contact with an attached `order` object when the contact's newest conversation carries a note marked as an order booking.

The `shapeLead()` helper:
- Reads the newest conversation.
- Reads its newest note.
- Validates that `payload` is a plain object rather than an array.
- Returns `items`, `total`, `order_type`, `table_number`, the note body, and `placed_at`.
- Returns `null` for `order` when no qualifying note exists.

The Prisma query:
- Includes `_count.conversations`.
- Selects the newest conversation.
- Filters messages by `message_type === 'note'`.
- Requires `payload.source === 'order-booking'`.
- Orders by `created_at` descending and takes the latest note.
- Maps every row through `shapeLead()` before responding.

This removes the need for a second request per lead and lets the Leads table show the total next to the phone number.

```mermaid
flowchart TD
Request["GET /contacts"] --> Query["Find contacts with optional search"]
Query --> Include["_count.conversations + newest conversation"]
Include --> Filter["Filter messages:<br/>message_type = 'note'<br/>payload.source = 'order-booking'"]
Filter --> Take["Take newest note"]
Take --> Shape["shapeLead(contact)"]
Shape --> Response["{ success: true, data: withIds(rows) }"]
```

**Diagram sources**
- [whatsappAutomation.js:1910-1927](file://biryanibox-backend/routes/whatsappAutomation.js#L1910-L1927)
- [whatsappAutomation.js:1929-1960](file://biryanibox-backend/routes/whatsappAutomation.js#L1929-L1960)

**Section sources**
- [whatsappAutomation.js:1910-1927](file://biryanibox-backend/routes/whatsappAutomation.js#L1910-L1927)
- [whatsappAutomation.js:1929-1960](file://biryanibox-backend/routes/whatsappAutomation.js#L1929-L1960)

### Frontend Admin Module
The React component organizes ten sub-sections behind one dashboard tab:
- Overview, Inbox, Campaigns, Templates, Chat Bots, AI Assistant, Analytics, WhatsApp, Team & Permission, Business Profile.
- It loads overview and templates once, computes connection state, and routes to the correct pane.
- The connection pane now receives the authoritative webhook URL from the server and displays the full connection stage.
- The credentials form collects phone number ID, WABA ID, App ID, Graph version, access token, and app secret, then calls `POST /account/connect`.
- The webhook section shows the callback URL, verify token, handshake status, last delivery time, delivery count, and token expiry.
- The live section offers disconnect, webhook setup, subscription resubscribe, edit details, and force check.
- The team pane lists members, candidates, roles, and removal actions.
- The profile pane saves local values and reports whether Meta accepted the push.
- The campaign pane provides audience selection, variable editing, recipient management, and progress tracking.
- The templates pane consolidates template creation, media upload, submission, and analytics viewing.

```mermaid
flowchart TD
Shell["WhatsAppAutomation.jsx shell"] --> Tabs["Render tabs based on sub"]
Tabs --> Overview["OverviewPane"]
Tabs --> Inbox["InboxPane"]
Tabs --> Templates["TemplatesPane"]
Tabs --> Campaigns["CampaignsPane"]
Tabs --> Bots["ChatBotsPane"]
Tabs --> Assistant["AssistantPane"]
Tabs --> Analytics["AnalyticsPane"]
Tabs --> Connection["WhatsAppPane"]
Tabs --> Team["TeamPane"]
Tabs --> Profile["ProfilePane"]
Shell --> Context["useLoader(overview + templates)"]
Context --> Connected{"phone_number_id<br/>and has_access_token?"}
Connected --> |Yes| InboxFlow["Inbox flows available"]
Connected --> |No| SetupFlow["Connection setup required"]
```

**Diagram sources**
- [WhatsAppAutomation.jsx:19-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L19-L30)
- [WhatsAppAutomation.jsx:36-180](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L36-L180)
- [WhatsAppAutomation.jsx:306-742](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L306-L742)
- [WhatsAppAutomation.jsx:744-861](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L744-L861)
- [WhatsAppAutomation.jsx:863-931](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L863-L931)
- [WhatsAppAutomation.jsx:933-1045](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L933-L1045)

**Section sources**
- [WhatsAppAutomation.jsx:19-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L19-L30)
- [WhatsAppAutomation.jsx:36-180](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L36-L180)
- [WhatsAppAutomation.jsx:306-742](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L306-L742)
- [WhatsAppAutomation.jsx:744-861](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L744-L861)
- [WhatsAppAutomation.jsx:863-931](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L863-L931)
- [WhatsAppAutomation.jsx:933-1045](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L933-L1045)

### Shared API Client
The frontend API client:
- Builds the base URL from environment or defaults.
- Attaches the bearer token from localStorage.
- Normalizes network and server errors, carrying `code` and `data` for callers.
- Exposes a grouped `whatsappAutomationAPI` object covering all automation endpoints, including the new connection, status, check, webhook probe, rotation, subscription, template, campaign, and analytics helpers.

```mermaid
flowchart TD
Caller["Component method"] --> WA["whatsappAutomationAPI.*"]
WA --> Request["request(path, options)"]
Request --> Headers["Attach Authorization header"]
Headers --> Fetch["fetch(BASE + path)"]
Fetch --> Response{"res.ok?"}
Response --> |No| Error["Throw Error with code/data"]
Response --> |Yes| JSON["Parse JSON"]
JSON --> Caller
```

**Diagram sources**
- [api.js:1-18](file://biryanibox-frontend/src/services/api.js#L1-L18)
- [api.js:27-71](file://biryanibox-frontend/src/services/api.js#L27-L71)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

**Section sources**
- [api.js:1-18](file://biryanibox-frontend/src/services/api.js#L1-L18)
- [api.js:27-71](file://biryanibox-frontend/src/services/api.js#L27-L71)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

### Data Model Relationships
The automation module relies on these Prisma models, with the `WhatsAppAccount` model expanded for sealed tokens, graph version, webhook proof, delivery counters, liveness cache, token expiry, and failure reason, plus new campaign and recipient models:

```mermaid
erDiagram
WHATSAPP_ACCOUNT {
string id PK
string phone_number_id
string waba_id
string business_name
string access_token_cipher
string verify_token_cipher
string meta_app_id
string app_secret_cipher
string display_phone_number
string verified_name
string quality_rating
string graph_version
string status
datetime webhook_verified_at
datetime last_event_at
int event_count
datetime last_check_at
datetime token_expires_at
string failure_reason
string last_error
}
WHATSAPP_PROFILE {
string id PK
string display_name
string about
string address
string hours
string website
}
WHATSAPP_SETTINGS {
string id PK
boolean ai_enabled
boolean auto_reply
boolean business_hours_only
string ai_tone
string greeting
string knowledge
}
WHATSAPP_CONTACT {
string id PK
string phone UK
string name
string email
json tags
string notes
}
WHATSAPP_CONVERSATION {
string id PK
string contact_id FK
int unread
string status
datetime last_message_at
}
WHATSAPP_MESSAGE {
string id PK
string conversation_id FK
string direction
string body
string message_type
string status
string meta_id
string error
}
WHATSAPP_TEMPLATE {
string id PK
string name
string category
string language
string header
string body
string footer
json variables
string status
}
WHATSAPP_CAMPAIGN {
string id PK
string name
string template_id FK
string audience_tag
datetime scheduled_at
string status
int recipients
int delivered
int failed
string audience_source
json variables
json button_urls
boolean opt_in_confirmed
datetime paused_at
}
WHATSAPP_CAMPAIGN_RECIPIENT {
string id PK
string campaign_id FK
string contact_id FK
string phone
string name
string email
string external_id
string status
int attempts
string error
string meta_id
datetime sent_at
datetime delivered_at
datetime read_at
}
WHATSAPP_BOT {
string id PK
string name
string keyword
string trigger_type
string reply
boolean enabled
int hits
}
WHATSAPP_TEAM_MEMBER {
string id PK
string user_id FK
string role
}
USER {
string id PK
string name
string email
string role
boolean is_active
}
WHATSAPP_ACCOUNT ||--o| WHATSAPP_PROFILE : "singleton"
WHATSAPP_ACCOUNT ||--o| WHATSAPP_SETTINGS : "singleton"
WHATSAPP_CONTACT ||--o{ WHATSAPP_CONVERSATION : "has"
WHATSAPP_CONVERSATION ||--o{ WHATSAPP_MESSAGE : "contains"
WHATSAPP_TEMPLATE ||--o{ WHATSAPP_CAMPAIGN : "used_by"
WHATSAPP_CAMPAIGN ||--o{ WHATSAPP_CAMPAIGN_RECIPIENT : "has"
WHATSAPP_CAMPAIGN_RECIPIENT }o--|| WHATSAPP_CONTACT : "links"
WHATSAPP_TEAM_MEMBER }o--|| USER : "links"
```

**Diagram sources**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

**Section sources**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

## Dependency Analysis
High-level dependencies:

- `server.js` mounts `routes/whatsappAutomation.js`.
- `routes/whatsappAutomation.js` depends on:
  - `config/prisma` for data access.
  - `middleware/auth` for protection and authorization.
  - `utils/serialize` for ID normalization.
  - `utils/secretBox` for envelope encryption.
  - `services/whatsappService.js` for Meta, verification, liveness, rotation, and AI calls.
  - `services/whatsappCampaignRunner.js` for campaign execution.
  - `services/whatsappCampaigns.js` for campaign rules and lifecycle.
  - `services/whatsappLeads.js` for contact imports.
  - `services/whatsappTemplateLibrary.js` for template catalog operations.
  - `services/whatsappTemplateMedia.js` for Supabase media handling.
  - `services/whatsappTemplateSend.js` for template message building.
  - `services/whatsappTemplateAnalytics.js` for performance metrics.
  - `services/botFlow.js` for pure card, rule, tap, and validation logic.
  - `services/whatsappBotFlow.js` for flow persistence, media handling, and turn execution.
  - `utils/inboxBus` for real-time conversation updates.
  - `utils/notify` for notifications.
  - `config/supabase` for storage operations.
- `services/whatsappService.js` depends on:
  - Environment variables for Meta base URL/version, status TTL, and encryption key.
  - Prisma for account, settings, bots, and knowledge persistence.
  - Node `fetch` for Graph API and AI provider calls.
- `services/botFlow.js` depends on:
  - In-memory counters and constants for card, button, rule, and flow limits.
  - Pure functions for ID generation, JSON normalization, validation, word matching, tap routing, and effect resolution.
- `services/whatsappBotFlow.js` depends on:
  - `prisma` for flow persistence and conversation updates.
  - `whatsappService` for sending text, link media, and interactive cards.
  - `botFlow` for flow shape, validation, and turn resolution.
  - `botRender` for card rendering.
  - `supabase` for card media storage.
- `utils/secretBox.js` depends on:
  - `WHATSAPP_ENCRYPTION_KEY` environment variable for encryption key derivation.
  - Node `crypto` module for AES-256-GCM encryption.
- Frontend `WhatsAppAutomation.jsx` depends on:
  - `services/api.js` for typed automation endpoints.
  - Local UI components for panes, fields, status badges, and the connection wizard.

```mermaid
graph LR
Server["server.js"] --> Routes["whatsappAutomation.js"]
Routes --> Prisma["prisma config"]
Routes --> Auth["auth middleware"]
Routes --> Serialize["serialize utils"]
Routes --> SecretBox["secretBox.js"]
Routes --> Service["whatsappService.js"]
Routes --> CampaignRunner["whatsappCampaignRunner.js"]
Routes --> CampaignService["whatsappCampaigns.js"]
Routes --> LeadService["whatsappLeads.js"]
Routes --> TemplateLibrary["whatsappTemplateLibrary.js"]
Routes --> TemplateMedia["whatsappTemplateMedia.js"]
Routes --> TemplateSend["whatsappTemplateSend.js"]
Routes --> TemplateAnalytics["whatsappTemplateAnalytics.js"]
Routes --> BotFlow["botFlow.js"]
Routes --> BotFlowService["whatsappBotFlow.js"]
Service --> Meta["Meta Graph API"]
Service --> AI["OpenAI/OpenRouter"]
TemplateLibrary --> Supabase["Supabase Storage"]
TemplateMedia --> Supabase
BotFlowService --> BotFlow
BotFlowService --> Meta
BotFlowService --> Supabase
SecretBox --> Crypto["Node crypto"]
WAUI["WhatsAppAutomation.jsx"] --> APIClient["api.js"]
APIClient --> Server
```

**Diagram sources**
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [whatsappAutomation.js:11-33](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L33)
- [whatsappService.js:10-20](file://biryanibox-backend/services/whatsappService.js#L10-L20)
- [botFlow.js:1-13](file://biryanibox-backend/services/botFlow.js#L1-L13)
- [whatsappBotFlow.js:8-17](file://biryanibox-backend/services/whatsappBotFlow.js#L8-L17)
- [secretBox.js:8-8](file://biryanibox-backend/utils/secretBox.js#L8-L8)
- [WhatsAppAutomation.jsx:1-17](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L17)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

**Section sources**
- [server.js:86-86](file://biryanibox-backend/server.js#L86-86)
- [whatsappAutomation.js:11-33](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L33)
- [whatsappService.js:10-20](file://biryanibox-backend/services/whatsappService.js#L10-L20)
- [botFlow.js:1-13](file://biryanibox-backend/services/botFlow.js#L1-L13)
- [whatsappBotFlow.js:8-17](file://biryanibox-backend/services/whatsappBotFlow.js#L8-L17)
- [secretBox.js:8-8](file://biryanibox-backend/utils/secretBox.js#L8-L8)
- [WhatsAppAutomation.jsx:1-17](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L17)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

## Performance Considerations
- Webhook responses always return quickly. Delivery receipts and auto-reply failures do not block Meta retries.
- Graph requests have a fixed timeout to avoid hanging the event loop.
- AI calls include a timeout and degrade gracefully to knowledge-based answers.
- Campaign sends iterate contacts with partial success reporting rather than failing the whole batch.
- Overview and analytics aggregate counts and series in parallel where possible.
- Frontend loads overview and templates once per module session to reduce repeated calls.
- Webhook URL generation is cached per request and avoids unnecessary environment variable lookups.
- SecretBox derives encryption keys lazily and caches them per process to avoid repeated cryptographic operations.
- Per-account secret decryption only occurs during webhook processing or explicit token access, minimizing memory exposure time.
- Liveness checks are cached for the configured TTL and only hit Graph when the operator forces a refresh.
- The 24-hour reply window is evaluated locally against the most recent inbound timestamp before attempting a Graph call.
- Message deduplication prevents duplicate contacts, conversations, unread counters, and replies on Meta replays.
- Template catalog operations use pagination and field optimization to minimize API calls.
- Supabase media uploads use resumable sessions for large files and signed URLs for secure access.
- Campaign recipient tracking enables resume capability and granular progress reporting.
- Template analytics batching limits Meta API calls to 10 template IDs per request.
- Card routing skips outbound notes, reducing irrelevant payload size in the conversation snapshot.
- AI history excludes notes and reactions, limiting context size and avoiding accidental echo of internal chatter.
- The greeting is sent once per new contact, avoiding duplication across card menus and assistant answers.
- The Leads list attaches the latest order-booking note through a single nested Prisma query instead of per-contact requests.
- Bot flow validation remains pure and in-memory, so save and reply paths stay fast without extra I/O.

## Troubleshooting Guide
Common issues and remedies:

- **Signature mismatch on webhook**: Ensure the Meta App Secret is saved in the connection screen and the callback URL is registered in Meta. The handler verifies the HMAC over the raw body after decrypting the per-account cipher.
- **Handshake rejected**: Confirm the verify token matches what Meta echoes during subscription. The GET handshake compares it safely using the sealed-or-legacy token resolution chain.
- **Not connected**: The service requires both `phone_number_id` and a usable access token. Use the connection pane and press Connect and verify.
- **Empty message or template required**: Sending text requires non-empty content; sending a template requires a valid template name and language.
- **AI degraded**: When the provider times out or returns an error, the assistant falls back to stored knowledge or a polite default. Check provider keys and model availability.
- **Duplicate phone number**: Contacts enforce uniqueness on normalized phone numbers; update instead of creating duplicates.
- **Campaign audience empty**: The campaign must target contacts either untagged or tagged with the specified tag.
- **Wrong webhook URL in Meta dashboard**: Set `WHATSAPP_WEBHOOK_PUBLIC_URL` environment variable to the correct public URL. The server now provides this value directly in `/overview`, `/account`, and `/connection` responses.
- **Verification token not working**: Check the token resolution order: sealed `verify_token_cipher` → legacy `verify_token` → `WHATSAPP_WEBHOOK_VERIFY_TOKEN` → `WHATSAPP_VERIFY_TOKEN`. Generate a new token from the webhook panel if needed.
- **App secret cannot be decrypted**: Ensure `WHATSAPP_ENCRYPTION_KEY` is set with at least 32 characters. Rotating this key will invalidate all stored app secrets and require reconnecting the number.
- **Missing Meta App Secret**: Save the 16–128 character Meta App Secret in the WhatsApp connection screen. Every inbound delivery requires this secret for signature verification.
- **Encryption key missing**: The `WHATSAPP_ENCRYPTION_KEY` environment variable must be set with at least 32 characters for the secret box to function. Without it, app secrets cannot be stored or retrieved.
- **Connect returns CHECKS_FAILED**: Inspect the ordered checks returned by the endpoint. The first blocking failure names the field Meta refused — usually the access token, graph version, phone number ID, or WABA ID.
- **Status shows webhook but no messages arrive**: Paste the callback URL and verify token into Meta, subscribe to the `messages` field, and press I have saved it. Use Test endpoint to confirm the server echoes the challenge.
- **Free-text reply blocked outside the window**: The reply engine refuses text more than 24 hours after the customer's last inbound message. Use an approved template instead.
- **Delivery counter stuck at zero**: The counter increments on every authenticated webhook delivery. A zero value means no delivery has been stamped yet, not necessarily that signing failed.
- **Token expiry shown as never or unknown**: Meta only reports expiry when the token was issued with metadata. The UI does not guess; use Check again to refresh the cached verdict.
- **Template upload fails**: Ensure the image is under 5 MB and supported formats. Check Supabase configuration and bucket permissions.
- **Campaign cannot start**: Verify the template is approved, opt-in is confirmed for marketing templates, and audience contains valid contacts.
- **Pause/resume not working**: Check campaign status transitions and ensure the runner process is active.
- **CSV export unavailable**: Ensure the campaign has recipients and the export service is functioning.
- **Template analytics unavailable**: Enable Meta insights for the WABA and wait for data collection to begin.
- **Greeting appears twice**: The greeting is now sent only once for a new contact. Do not repeat it inside card info, hand-off text, or AI knowledge lines.
- **Card menu reacts to internal notes**: Outbound notes are excluded from card routing context. If a menu still behaves unexpectedly, check whether the message is truly a customer-visible text or interactive card.
- **AI echoes team notes**: AI history excludes `note` and `reaction` messages. If internal chatter still leaks, verify that operator notes are stored with `message_type === 'note'`.
- **Order total missing in Leads**: The lead view only attaches `order` when the newest note has `payload.source === 'order-booking'`. Manual notes or missing payload fields produce `null`.
- **Bot flow validation no longer mentions greeting**: The greeting is now part of `whatsAppSettings`, not the stored flow. Validate cards, rules, buttons, and hand-off text instead.
- **Welcome turn missing from bot flow**: The `welcome` action was removed. Entry and returning-customer behavior is now expressed as a `card` turn pointing at `rootCardId` or `returnCardId`.

**Section sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:80-106](file://biryanibox-backend/routes/whatsappAutomation.js#L80-L106)
- [whatsappAutomation.js:373-495](file://biryanibox-backend/routes/whatsappAutomation.js#L373-L495)
- [whatsappAutomation.js:1910-1960](file://biryanibox-backend/routes/whatsappAutomation.js#L1910-L1960)
- [whatsappAutomation.js:482-577](file://biryanibox-backend/routes/whatsappAutomation.js#L482-L577)
- [whatsappAutomation.js:610-686](file://biryanibox-backend/routes/whatsappAutomation.js#L610-L686)
- [whatsappService.js:47-66](file://biryanibox-backend/services/whatsappService.js#L47-L66)
- [whatsappService.js:68-88](file://biryanibox-backend/services/whatsappService.js#L68-L88)
- [whatsappService.js:247-434](file://biryanibox-backend/services/whatsappService.js#L247-L434)
- [whatsappService.js:490-554](file://biryanibox-backend/services/whatsappService.js#L490-L554)
- [whatsappService.js:587-612](file://biryanibox-backend/services/whatsappService.js#L587-L612)
- [whatsappService.js:619-683](file://biryanibox-backend/services/whatsappService.js#L619-L683)
- [whatsappService.js:747-798](file://biryanibox-backend/services/whatsappService.js#L747-L798)
- [whatsappService.js:1743-1749](file://biryanibox-backend/services/whatsappService.js#L1743-L1749)
- [whatsappService.js:1755-1834](file://biryanibox-backend/services/whatsappService.js#L1755-L1834)
- [secretBox.js:31-51](file://biryanibox-backend/utils/secretBox.js#L31-L51)
- [botFlow.js:63-64](file://biryanibox-backend/services/botFlow.js#L63-L64)
- [botFlow.js:123-139](file://biryanibox-backend/services/botFlow.js#L123-L139)
- [botFlow.js:285-327](file://biryanibox-backend/services/botFlow.js#L285-L327)
- [whatsappBotFlow.js:251-279](file://biryanibox-backend/services/whatsappBotFlow.js#L251-L279)

## Conclusion
The WhatsApp Automation System integrates Meta Cloud API messaging, deterministic keyword bots, and an optional AI assistant into a single restaurant workspace. The Express backend secures admin endpoints, handles public webhooks reliably with per-account secret validation and delivery deduplication, and persists all activity in Postgres. The React admin UI guides operators through a secure eight-field connection workflow, webhook setup, live delivery monitoring, templates, campaigns, and analytics. With sealed access and verify tokens, per-account graph version handling, ordered verification checks, cached liveness, token rotation, subscription management, and 24-hour reply gating, the system balances responsiveness with resilience while providing enterprise-grade security for WhatsApp Business communications.

The enhanced campaign management system provides comprehensive audience targeting with list or segment sources, personalization variables, URL button support, opt-in compliance, pause/resume functionality, recipient-level tracking, CSV export, and integrated Meta template analytics for cost estimation. Template handling has been consolidated into dedicated service modules with Supabase-backed media storage, and the frontend provides a full campaign builder with accessibility improvements. The refactored API routes offer comprehensive validation, error mapping, and typed responses across all automation endpoints.

A recent refinement improved the bot flow and inbound reply pipeline by removing the redundant `greeting` field from the stored flow, sending the greeting once as its own message for new contacts, filtering notes out of card routing and AI history, cleaning up the welcome turn handler, and attaching the latest order-booking note directly to each lead row. These changes make the greeting, menu, assistant, and internal notes easier to reason about while preserving the existing customer experience.