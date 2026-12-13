# WhatsApp Automation System

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [WhatsAppAutomation.jsx](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx)
- [api.js](file://biryanibox-frontend/src/services/api.js)
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
</cite>

## Update Summary
**Changes Made**
- Added documentation for per-account Meta App Secret storage with AES-256-GCM envelope encryption
- Enhanced webhook signature verification section to document account-specific validation
- Updated webhook URL handling documentation to include WHATSAPP_WEBHOOK_PUBLIC_URL environment variable support
- Improved verification token documentation to reflect enhanced fallback chain supporting both WHATSAPP_WEBHOOK_VERIFY_TOKEN and legacy tokens
- Added troubleshooting guidance for encryption key configuration and app secret management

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

The system now includes enhanced security features including per-account Meta App Secret storage with AES-256-GCM envelope encryption, improved webhook signature verification with account-specific validation, and robust webhook URL handling with deployment-specific configuration support.

## Project Structure
The automation feature spans four main layers:

- Express server entry point registers routes and raw webhook parsers.
- Route handlers implement REST endpoints and orchestrate Prisma queries.
- A service layer calls Meta's Graph API and optional AI providers.
- A React component renders the admin module and calls shared API helpers.
- Security utilities provide envelope encryption for sensitive credentials.

```mermaid
graph TB
subgraph "Frontend"
WAUI["WhatsAppAutomation.jsx"]
APIClient["api.js<br/>whatsappAutomationAPI"]
end
subgraph "Express Backend"
Server["server.js"]
Routes["routes/whatsappAutomation.js"]
Service["services/whatsappService.js"]
SecretBox["utils/secretBox.js"]
end
subgraph "Data & External APIs"
DB["Postgres via Prisma"]
Meta["Meta Cloud API"]
AI["OpenAI / OpenRouter"]
end
WAUI --> APIClient
APIClient --> Server
Server --> Routes
Routes --> Service
Routes --> SecretBox
Service --> Meta
Service --> DB
Routes --> DB
Service --> AI
```

**Diagram sources**
- [server.js:44-86](file://biryanibox-backend/server.js#L44-L86)
- [whatsappAutomation.js:11-20](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L20)
- [whatsappService.js:10-13](file://biryanibox-backend/services/whatsappService.js#L10-L13)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)
- [WhatsAppAutomation.jsx:1-17](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L17)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

**Section sources**
- [server.js:44-86](file://biryanibox-backend/server.js#L44-L86)
- [whatsappAutomation.js:1-20](file://biryanibox-backend/routes/whatsappAutomation.js#L1-L20)
- [whatsappService.js:1-13](file://biryanibox-backend/services/whatsappService.js#L1-L13)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)
- [WhatsAppAutomation.jsx:1-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L30)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

## Core Components
- **Express route module**: Provides protected admin endpoints and a public Meta webhook. It normalizes requests, validates inputs, persists data through Prisma, and delegates Meta/AI calls to the service layer. Now includes per-account secret management and enhanced webhook validation.
- **WhatsApp service**: Encapsulates Meta Graph calls, phone normalization, connection checks, text/template sending, business profile updates, and AI reply logic with a knowledge fallback.
- **Secret box utility**: Provides AES-256-GCM envelope encryption for storing sensitive credentials like Meta App Secrets, with automatic key derivation from environment variables.
- **React admin UI**: Renders overview, connection, inbox, templates, campaigns, bots, assistant, analytics, team, and profile panes. It uses shared loading, actions, and flash utilities.
- **Shared API client**: Centralizes base URL, authorization headers, error handling, and typed helper methods for every automation endpoint.
- **Prisma schema**: Defines the Postgres models used by the automation module, including account, profile, settings, contact, conversation, message, template, campaign, bot, and team member.

**Section sources**
- [whatsappAutomation.js:20-23](file://biryanibox-backend/routes/whatsappAutomation.js#L20-L23)
- [whatsappService.js:18-34](file://biryanibox-backend/services/whatsappService.js#L18-L34)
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
5. The service talks to Meta's Graph API and optionally an AI provider.
6. Inbound messages arrive at the public webhook, are verified using per-account secrets, recorded, and may trigger auto-replies.

```mermaid
sequenceDiagram
participant Browser as "Browser"
participant WAUI as "WhatsAppAutomation.jsx"
participant Client as "api.js"
participant Server as "server.js"
participant Router as "whatsappAutomation.js"
participant SecretBox as "secretBox.js"
participant Service as "whatsappService.js"
participant Meta as "Meta Cloud API"
participant AI as "OpenAI/OpenRouter"
participant DB as "Postgres (Prisma)"
Browser->>WAUI : Open Automation tab
WAUI->>Client : GET /whatsapp-automation/overview
Client->>Server : HTTP GET with Authorization
Server->>Router : Route handler
Router->>DB : Count stats, load account/settings
DB-->>Router : Data
Router-->>Client : { success, data }
Client-->>WAUI : Parsed response
Note over Browser,Meta : Inbound customer message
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
Router-->>Meta : 200
```

**Diagram sources**
- [server.js:44-53](file://biryanibox-backend/server.js#L44-L53)
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:204-261](file://biryanibox-backend/routes/whatsappAutomation.js#L204-L261)
- [whatsappService.js:43-82](file://biryanibox-backend/services/whatsappService.js#L43-L82)
- [whatsappService.js:116-166](file://biryanibox-backend/services/whatsappService.js#L116-L166)
- [whatsappService.js:252-331](file://biryanibox-backend/services/whatsappService.js#L252-L331)
- [secretBox.js:68-89](file://biryanibox-backend/utils/secretBox.js#L68-L89)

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

### Route Module: Admin Endpoints and Public Webhook
The route module implements:
- A public GET handshake and POST webhook for Meta.
- Protected admin endpoints for overview, account, profile, settings, templates, campaigns, bots, contacts, inbox, analytics, and team.
- Deterministic keyword-bot matching before AI replies.
- Robust error mapping for Prisma not-found and duplicate errors.

**Updated** Enhanced webhook URL handling now includes a dedicated `publicWebhookUrl()` function that reads from the `WHATSAPP_WEBHOOK_PUBLIC_URL` environment variable, providing reliable deployment-specific webhook URLs instead of relying on build-time values.

**Updated** Per-account Meta App Secret storage with AES-256-GCM envelope encryption ensures that webhook signatures are validated against account-specific secrets rather than a global configuration.

Webhook processing:
- Verifies optional HMAC signature using per-account `app_secret_cipher` decrypted via `secretBox.open()`.
- Records inbound messages, upserts contacts and conversations, bumps unread counters, and triggers auto-reply.
- Updates delivery/read/failure statuses from Meta receipts.

Auto-reply logic:
- If keyword bots are enabled, matches first.
- Otherwise, if AI is enabled, builds context from recent conversation history and asks the model.
- Persists outgoing messages and conversation timestamps regardless of delivery outcome.

```mermaid
flowchart TD
Hook(["POST /webhook"]) --> Parse["Parse payload and resolve account"]
Parse --> CheckSecret{"Has app_secret_cipher?"}
CheckSecret --> |No| Reject["Reject: APP_SECRET_MISSING"]
CheckSecret --> |Yes| Decrypt["Decrypt with secretBox.open()"]
Decrypt --> Verify["Verify HMAC signature"]
Verify --> Valid{"Signature valid?"}
Valid --> |No| RejectSig["Reject: SIGNATURE_INVALID"]
Valid --> |Yes| Process["Process entries and changes"]
Process --> Receipts["Update sent/received/failed statuses"]
Process --> Record["recordInbound(): upsert contact,<br/>conversation, message"]
Record --> Auto{"auto_reply or ai_enabled?"}
Auto --> |No| Done(["Return 200"])
Auto --> |Yes| Bot{"Keyword bot matched?"}
Bot --> |Yes| SendBot["Send bot reply"]
Bot --> |No| AI{"AI enabled?"}
AI --> |Yes| AskAI["aiReply(question, history, settings)"]
AI --> |No| Done
SendBot --> PersistOut["Persist out-message"]
AskAI --> PersistOut
PersistOut --> Done
```

**Diagram sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:94-139](file://biryanibox-backend/routes/whatsappAutomation.js#L94-L139)
- [whatsappAutomation.js:141-202](file://biryanibox-backend/routes/whatsappAutomation.js#L141-L202)
- [whatsappAutomation.js:204-261](file://biryanibox-backend/routes/whatsappAutomation.js#L204-L261)
- [secretBox.js:68-89](file://biryanibox-backend/utils/secretBox.js#L68-L89)

**Section sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:94-139](file://biryanibox-backend/routes/whatsappAutomation.js#L94-L139)
- [whatsappAutomation.js:141-202](file://biryanibox-backend/routes/whatsappAutomation.js#L141-L202)
- [whatsappAutomation.js:204-261](file://biryanibox-backend/routes/whatsappAutomation.js#L204-L261)

### Enhanced Webhook URL Management
**New** The system now includes enhanced webhook URL handling through the `publicWebhookUrl()` function, which provides deployment-specific webhook URLs for better reliability across different environments.

Key improvements:
- Environment variable support via `WHATSAPP_WEBHOOK_PUBLIC_URL` for explicit webhook URL configuration.
- Automatic URL sanitization to remove trailing slashes.
- Fallback to null when no public URL is configured, preventing stale localhost URLs.
- Integration with both `/overview` and `/account` endpoints to provide consistent webhook URL information.

```mermaid
flowchart TD
EnvCheck["Check WHATSAPP_WEBHOOK_PUBLIC_URL"] --> HasValue{"Has configured value?"}
HasValue --> |Yes| Sanitize["Sanitize URL (remove trailing slashes)"]
HasValue --> |No| ReturnNull["Return null"]
Sanitize --> ReturnUrl["Return sanitized URL"]
ReturnUrl --> Endpoint["Include in /overview and /account responses"]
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
**Updated** The webhook handshake now supports multiple environment variable names for verification tokens, improving compatibility with different deployment configurations.

Enhanced token resolution:
- Database `verify_token` takes precedence if present in the account row.
- Falls back to `WHATSAPP_WEBHOOK_VERIFY_TOKEN` environment variable.
- Further falls back to `WHATSAPP_VERIFY_TOKEN` for legacy compatibility.
- Empty string default prevents accidental authentication bypass.

```mermaid
flowchart TD
TokenCheck["Get verify token"] --> DbCheck{"Account has verify_token?"}
DbCheck --> |Yes| UseDb["Use database token"]
DbCheck --> |No| EnvCheck{"WHATSAPP_WEBHOOK_VERIFY_TOKEN set?"}
EnvCheck --> |Yes| UseEnv1["Use WHATSAPP_WEBHOOK_VERIFY_TOKEN"]
EnvCheck --> |No| LegacyCheck{"WHATSAPP_VERIFY_TOKEN set?"}
LegacyCheck --> |Yes| UseEnv2["Use WHATSAPP_VERIFY_TOKEN"]
LegacyCheck --> |No| UseEmpty["Use empty string"]
UseDb --> Compare["Compare with Meta token"]
UseEnv1 --> Compare
UseEnv2 --> Compare
UseEmpty --> Compare
```

**Diagram sources**
- [whatsappAutomation.js:80-106](file://biryanibox-backend/routes/whatsappAutomation.js#L80-L106)

**Section sources**
- [whatsappAutomation.js:80-106](file://biryanibox-backend/routes/whatsappAutomation.js#L80-L106)

### Per-Account Meta App Secret Storage with AES-256-GCM Encryption
**New** The system now stores Meta App Secrets per account using AES-256-GCM envelope encryption, providing strong protection for webhook signature verification.

Key security features:
- Each WhatsApp account stores its own `app_secret_cipher` field containing the encrypted Meta App Secret.
- Encryption uses AES-256-GCM with authenticated encryption, ensuring tamper detection.
- The encryption key is derived from the `WHATSAPP_ENCRYPTION_KEY` environment variable.
- Decryption happens only during webhook signature verification, keeping secrets out of memory longer.
- Format validation ensures only properly sealed values can be decrypted.

Security workflow:
- When saving account credentials, the Meta App Secret is encrypted using `secretBox.seal()`.
- During webhook processing, the cipher is decrypted using `secretBox.open()` before signature verification.
- Failed decryption returns specific error codes (`APP_SECRET_UNREADABLE`) for troubleshooting.
- The frontend only shows whether a secret is configured, never the actual value.

```mermaid
flowchart TD
Save["Save Account Credentials"] --> Encrypt["Encrypt app_secret with secretBox.seal()"]
Encrypt --> Store["Store app_secret_cipher in database"]
Store --> Webhook["Incoming Webhook"]
Webhook --> Decrypt["Decrypt app_secret_cipher with secretBox.open()"]
Decrypt --> Success{"Decryption successful?"}
Success --> |Yes| Verify["Verify HMAC signature"]
Success --> |No| Error["Return APP_SECRET_UNREADABLE error"]
Verify --> Valid{"Signature valid?"}
Valid --> |Yes| Process["Process webhook payload"]
Valid --> |No| Reject["Return SIGNATURE_INVALID error"]
```

**Diagram sources**
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [whatsappAutomation.js:316-324](file://biryanibox-backend/routes/whatsappAutomation.js#L316-L324)
- [secretBox.js:54-89](file://biryanibox-backend/utils/secretBox.js#L54-L89)

**Section sources**
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [whatsappAutomation.js:316-324](file://biryanibox-backend/routes/whatsappAutomation.js#L316-L324)
- [secretBox.js:54-89](file://biryanibox-backend/utils/secretBox.js#L54-L89)

### Secret Box Utility: Envelope Encryption
**New** The secretBox utility provides AES-256-GCM envelope encryption for storing sensitive credentials that must survive a database leak.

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

### WhatsApp Service: Meta Calls and AI Assistant
The service layer centralizes:
- Phone normalization.
- Singleton account retrieval.
- Graph API wrapper with timeout, error extraction, and typed failures.
- Connection verification, failure logging, text/template sending, and profile push.
- AI vendor detection, prompt assembly, fallback answer generation, and degraded-mode behavior.

Important characteristics:
- All Graph calls use a configurable base URL and version.
- Timeouts prevent long hangs when Meta is slow.
- Errors carry machine-readable codes such as `META_UNREACHABLE`, `META_REJECTED`, and `WHATSAPP_NOT_CONNECTED`.
- AI replies fall back to stored knowledge lines when no provider is configured or the model fails.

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
+verifyAccount(account) Facts
+noteFailure(accountId, message) void
+sendText(account, to, text) string?
+sendTemplate(account, to, template, variables) string?
+pushProfile(account, profile) boolean
+aiConfigured() boolean
+aiVendor() Vendor?
+aiReply(params) Reply
+fallbackAnswer(question, settings, businessName) string
+matchBot(text) Bot?
}
class Account {
+string id
+string phone_number_id
+string access_token
+string verify_token
+string meta_app_id
+string app_secret_cipher
+string business_name
+string display_phone_number
+string quality_rating
+string status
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
WhatsAppService --> Account : "reads/writes"
WhatsAppService --> Vendor : "selects"
WhatsAppService --> Reply : "returns"
WhatsappError <.. WhatsAppService : "throws"
```

**Diagram sources**
- [whatsappService.js:18-34](file://biryanibox-backend/services/whatsappService.js#L18-L34)
- [whatsappService.js:43-82](file://biryanibox-backend/services/whatsappService.js#L43-L82)
- [whatsappService.js:91-114](file://biryanibox-backend/services/whatsappService.js#L91-L114)
- [whatsappService.js:116-184](file://biryanibox-backend/services/whatsappService.js#L116-L184)
- [whatsappService.js:192-214](file://biryanibox-backend/services/whatsappService.js#L192-L214)
- [whatsappService.js:226-246](file://biryanibox-backend/services/whatsappService.js#L226-L246)
- [whatsappService.js:252-331](file://biryanibox-backend/services/whatsappService.js#L252-L331)
- [whatsappService.js:333-346](file://biryanibox-backend/services/whatsappService.js#L333-L346)

**Section sources**
- [whatsappService.js:18-34](file://biryanibox-backend/services/whatsappService.js#L18-L34)
- [whatsappService.js:43-82](file://biryanibox-backend/services/whatsappService.js#L43-L82)
- [whatsappService.js:91-114](file://biryanibox-backend/services/whatsappService.js#L91-L114)
- [whatsappService.js:116-184](file://biryanibox-backend/services/whatsappService.js#L116-L184)
- [whatsappService.js:192-214](file://biryanibox-backend/services/whatsappService.js#L192-L214)
- [whatsappService.js:226-246](file://biryanibox-backend/services/whatsappService.js#L226-L246)
- [whatsappService.js:252-331](file://biryanibox-backend/services/whatsappService.js#L252-L331)
- [whatsappService.js:333-346](file://biryanibox-backend/services/whatsappService.js#L333-L346)

### Frontend Admin Module
The React component organizes ten sub-sections behind one dashboard tab:
- Overview, Inbox, Campaigns, Templates, Chat Bots, AI Assistant, Analytics, WhatsApp, Team & Permission, Business Profile.
- It loads overview and templates once, computes connection state, and routes to the correct pane.
- The connection pane shows the webhook URL, copy-to-clipboard support, and step-by-step instructions.
- The team pane lists members, candidates, roles, and removal actions.
- The profile pane saves local values and reports whether Meta accepted the push.

**Updated** The frontend now receives the authoritative webhook URL from the server via the `webhookUrl` prop, ensuring consistency between what's displayed and what Meta should receive. The connection pane also displays whether the Meta App Secret is configured and provides secure input fields for credential management.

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
Context --> Connected{"phone_number_id<br/>and access_token?"}
Connected --> |Yes| InboxFlow["Inbox flows available"]
Connected --> |No| SetupFlow["Connection setup required"]
```

**Diagram sources**
- [WhatsAppAutomation.jsx:19-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L19-L30)
- [WhatsAppAutomation.jsx:36-180](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L36-L180)
- [WhatsAppAutomation.jsx:189-326](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L189-L326)
- [WhatsAppAutomation.jsx:336-445](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L336-L445)
- [WhatsAppAutomation.jsx:449-515](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L449-L515)
- [WhatsAppAutomation.jsx:519-629](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L519-L629)

**Section sources**
- [WhatsAppAutomation.jsx:19-30](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L19-L30)
- [WhatsAppAutomation.jsx:189-326](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L189-L326)
- [WhatsAppAutomation.jsx:336-445](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L336-L445)
- [WhatsAppAutomation.jsx:449-515](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L449-L515)
- [WhatsAppAutomation.jsx:519-629](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L519-L629)

### Shared API Client
The frontend API client:
- Builds the base URL from environment or defaults.
- Attaches the bearer token from localStorage.
- Normalizes network and server errors, carrying `code` and `data` for callers.
- Exposes a grouped `whatsappAutomationAPI` object covering all automation endpoints.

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
The automation module relies on these Prisma models:

```mermaid
erDiagram
WHATSAPP_ACCOUNT {
string id PK
string phone_number_id
string waba_id
string business_name
string access_token
string verify_token
string meta_app_id
string app_secret_cipher
string display_phone_number
string verified_name
string quality_rating
string status
datetime verified_at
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
  - `services/whatsappService.js` for Meta and AI calls.
- `services/whatsappService.js` depends on:
  - Environment variables for Meta base URL/version and AI keys.
  - Prisma for account, settings, bots, and knowledge persistence.
  - Node `fetch` for Graph API and AI provider calls.
- `utils/secretBox.js` depends on:
  - `WHATSAPP_ENCRYPTION_KEY` environment variable for encryption key derivation.
  - Node `crypto` module for AES-256-GCM encryption.
- Frontend `WhatsAppAutomation.jsx` depends on:
  - `services/api.js` for typed automation endpoints.
  - Local UI components for panes, fields, and status badges.

```mermaid
graph LR
Server["server.js"] --> Routes["whatsappAutomation.js"]
Routes --> Prisma["prisma config"]
Routes --> Auth["auth middleware"]
Routes --> Serialize["serialize utils"]
Routes --> SecretBox["secretBox.js"]
Routes --> Service["whatsappService.js"]
Service --> Meta["Meta Graph API"]
Service --> AI["OpenAI/OpenRouter"]
SecretBox --> Crypto["Node crypto"]
WAUI["WhatsAppAutomation.jsx"] --> APIClient["api.js"]
APIClient --> Server
```

**Diagram sources**
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [whatsappAutomation.js:11-20](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L20)
- [whatsappService.js:10-13](file://biryanibox-backend/services/whatsappService.js#L10-L13)
- [secretBox.js:8-8](file://biryanibox-backend/utils/secretBox.js#L8-L8)
- [WhatsAppAutomation.jsx:1-17](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx#L1-L17)
- [api.js:489-571](file://biryanibox-frontend/src/services/api.js#L489-L571)

**Section sources**
- [server.js:86-86](file://biryanibox-backend/server.js#L86-86)
- [whatsappAutomation.js:11-20](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L20)
- [whatsappService.js:10-13](file://biryanibox-backend/services/whatsappService.js#L10-L13)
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
- Per-account secret decryption only occurs during webhook processing, minimizing memory exposure time.

## Troubleshooting Guide
Common issues and remedies:

- **Signature mismatch on webhook**: Ensure `META_APP_SECRET` is set and the callback URL is registered in Meta. The handler verifies the HMAC over the raw body.
- **Handshake rejected**: Confirm the verify token matches what Meta echoes during subscription. The GET handshake compares it safely using the enhanced token resolution chain.
- **Not connected**: The service requires both `phone_number_id` and `access_token`. Use the connection pane to save credentials and verify with Meta.
- **Empty message or template required**: Sending text requires non-empty content; sending a template requires a valid template name and language.
- **AI degraded**: When the provider times out or returns an error, the assistant falls back to stored knowledge or a polite default. Check provider keys and model availability.
- **Duplicate phone number**: Contacts enforce uniqueness on normalized phone numbers; update instead of creating duplicates.
- **Campaign audience empty**: The campaign must target contacts either untagged or tagged with the specified tag.
- **Wrong webhook URL in Meta dashboard**: Set `WHATSAPP_WEBHOOK_PUBLIC_URL` environment variable to the correct public URL. The server now provides this value directly in `/overview` and `/account` responses instead of inferring it from build-time values.
- **Verification token not working**: Check the token resolution order: database `verify_token` → `WHATSAPP_WEBHOOK_VERIFY_TOKEN` → `WHATSAPP_VERIFY_TOKEN`. Ensure the token is saved in the account settings or environment variables.
- **App secret cannot be decrypted**: Ensure `WHATSAPP_ENCRYPTION_KEY` is set with at least 32 characters. Rotating this key will invalidate all stored app secrets and require re-saving them.
- **Missing Meta App Secret**: Save the 32-character hex Meta App Secret in the WhatsApp connection screen. Every inbound delivery requires this secret for signature verification.
- **Encryption key missing**: The `WHATSAPP_ENCRYPTION_KEY` environment variable must be set with at least 32 characters for the secret box to function. Without it, app secrets cannot be stored or retrieved.

**Section sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:80-106](file://biryanibox-backend/routes/whatsappAutomation.js#L80-L106)
- [whatsappAutomation.js:204-261](file://biryanibox-backend/routes/whatsappAutomation.js#L204-L261)
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [whatsappAutomation.js:316-324](file://biryanibox-backend/routes/whatsappAutomation.js#L316-L324)
- [whatsappService.js:84-114](file://biryanibox-backend/services/whatsappService.js#L84-L114)
- [whatsappService.js:116-166](file://biryanibox-backend/services/whatsappService.js#L116-L166)
- [whatsappService.js:252-331](file://biryanibox-backend/services/whatsappService.js#L252-L331)
- [secretBox.js:31-51](file://biryanibox-backend/utils/secretBox.js#L31-L51)

## Conclusion
The WhatsApp Automation System integrates Meta Cloud API messaging, deterministic keyword bots, and an optional AI assistant into a single restaurant workspace. The Express backend secures admin endpoints, handles public webhooks reliably with per-account secret validation, and persists all activity in Postgres. The React admin UI guides operators through connection, messaging, templates, campaigns, and analytics. With enhanced security features including AES-256-GCM envelope encryption for Meta App Secrets, improved webhook URL management with deployment-specific configuration, and robust verification token fallback chains, the system balances responsiveness with resilience while providing enterprise-grade security for WhatsApp Business communications.