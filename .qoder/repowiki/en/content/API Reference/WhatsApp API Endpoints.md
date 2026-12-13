# WhatsApp API Endpoints

<cite>
**Referenced Files in This Document**
- [server.js](file://biryanibox-backend/server.js)
- [whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [WhatsAppAutomation.jsx](file://biryanibox-frontend/src/components/whatsapp/WhatsAppAutomation.jsx)
</cite>

## Update Summary
**Changes Made**
- Updated webhook security section to reflect per-account secret validation instead of global META_APP_SECRET
- Added documentation for phone_number_id and waba_id extraction from payload
- Enhanced signature verification documentation with crypto.timingSafeEqual implementation
- Updated error response codes documentation including ACCOUNT_UNKNOWN, APP_SECRET_MISSING, APP_SECRET_UNREADABLE, and SIGNATURE_INVALID
- Improved troubleshooting guide with new security-related error codes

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
This document describes the WhatsApp automation endpoints exposed by the Biryani Box backend. The module provides:
- A public Meta webhook for inbound messages and delivery receipts with enhanced per-account secret validation and secure signature verification.
- Admin endpoints for account connection, business profile, assistant settings, templates, campaigns, bots, contacts, inbox, analytics, and team permissions.
- Outbound messaging through the Meta Graph API.
- An optional AI assistant that can reply automatically or on demand using OpenAI or OpenRouter, with a deterministic keyword-bot layer and a knowledge-base fallback.

The module is mounted under `/api/whatsapp-automation` and uses Prisma against Postgres. Authentication is enforced for admin routes; the webhook route is intentionally public but validates signatures against per-account secrets when configured.

## Project Structure
The WhatsApp automation feature lives in three main files:
- `server.js` mounts the router and keeps the webhook body raw so signature verification works over exact bytes.
- `routes/whatsappAutomation.js` defines all Express routes and request handling with enhanced security features.
- `services/whatsappService.js` encapsulates Meta Graph calls, phone normalization, account management, template sending, profile sync, and AI reply logic.
- `utils/secretBox.js` handles encrypted storage and retrieval of Meta App Secrets.

```mermaid
graph TB
Client["Admin UI / Meta Webhook"] --> Server["Express server.js"]
Server --> Router["whatsappAutomation.js"]
Router --> Service["whatsappService.js"]
Router --> SecretBox["secretBox.js"]
Service --> Meta["Meta Graph API"]
Router --> DB["Postgres via Prisma"]
Service --> DB
SecretBox --> DB
```

**Diagram sources**
- [server.js:44-53](file://biryanibox-backend/server.js#L44-L53)
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [whatsappAutomation.js:11-18](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L18)
- [whatsappService.js:10-13](file://biryanibox-backend/services/whatsappService.js#L10-L13)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)

**Section sources**
- [server.js:44-53](file://biryanibox-backend/server.js#L44-L53)
- [server.js:86-86](file://biryanibox-backend/server.js#L86-L86)
- [whatsappAutomation.js:1-23](file://biryanibox-backend/routes/whatsappAutomation.js#L1-L23)
- [whatsappService.js:1-13](file://biryanibox-backend/services/whatsappService.js#L1-L13)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)

## Core Components
- **Enhanced Public webhook handler**: verifies Meta's HMAC signature against per-account secrets using constant-time comparison, records inbound messages, updates conversations, and triggers auto-reply logic with improved error handling.
- Admin REST endpoints: overview, account, profile, settings, AI test, templates, campaigns, bots, contacts, inbox, analytics, and team.
- Meta Graph client: authenticated requests to verify accounts, send text and templates, and update the business profile.
- AI assistant: supports OpenAI and OpenRouter providers, conversation history, tone, business hours, and knowledge base fallback.
- **Secure secret management**: AES-256-GCM encryption for storing Meta App Secrets with versioned format support.

Key behaviors:
- Phone numbers are normalized to digits only before being sent to Meta.
- Errors from Meta are wrapped with typed codes for UI classification.
- Template sends validate variable counts against placeholders.
- Campaigns limit audience size and report per-contact success/failure.
- Auto-reply runs keyword bots first, then AI if enabled.
- **Per-account secret validation**: each webhook delivery is validated against the specific account's stored secret rather than a global configuration.

**Section sources**
- [whatsappAutomation.js:57-261](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L261)
- [whatsappAutomation.js:280-371](file://biryanibox-backend/routes/whatsappAutomation.js#L280-L371)
- [whatsappService.js:18-82](file://biryanibox-backend/services/whatsappService.js#L18-L82)
- [whatsappService.js:116-184](file://biryanibox-backend/services/whatsappService.js#L116-L184)
- [whatsappService.js:186-331](file://biryanibox-backend/services/whatsappService.js#L186-L331)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)

## Architecture Overview
The system separates concerns between routing, service logic, and external integrations with enhanced security:
- Express middleware ensures the webhook receives an unparsed buffer for signature checks.
- Route handlers validate input, persist data, and delegate outbound calls to the service layer.
- The service layer performs HTTP calls to Meta and optionally to AI providers, returning structured results.
- **Enhanced security layer**: per-account secret validation with constant-time comparison prevents timing attacks.

```mermaid
sequenceDiagram
participant Meta as "Meta Cloud API"
participant Server as "Express server.js"
participant Router as "whatsappAutomation.js"
participant SecretBox as "secretBox.js"
participant Service as "whatsappService.js"
participant DB as "Postgres (Prisma)"
Note over Server : "Raw body for webhook"
Meta->>Server : "POST /api/whatsapp-automation/webhook"
Server->>Router : "Route with raw body"
Router->>Router : "Extract phone_number_id/waba_id from payload"
Router->>DB : "Resolve account by identifiers"
Router->>SecretBox : "Decrypt app_secret_cipher"
SecretBox-->>Router : "app_secret"
Router->>Router : "Verify HMAC with crypto.timingSafeEqual"
Router->>DB : "Upsert contact/conversation/message"
Router->>Service : "autoReply() if enabled"
Service->>Meta : "sendText() or sendTemplate()"
Meta-->>Service : "wamid or error"
Service-->>Router : "status + meta_id"
Router->>DB : "Persist out message + status"
Router-->>Meta : "200 {success}"
```

**Diagram sources**
- [server.js:49-51](file://biryanibox-backend/server.js#L49-L51)
- [whatsappAutomation.js:280-371](file://biryanibox-backend/routes/whatsappAutomation.js#L280-L371)
- [whatsappService.js:116-166](file://biryanibox-backend/services/whatsappService.js#L116-L166)
- [secretBox.js:68-89](file://biryanibox-backend/utils/secretBox.js#L68-L89)

## Detailed Component Analysis

### Enhanced Webhook Security and Signature Validation

**Updated** The webhook endpoint now implements per-account secret validation with enhanced security measures including constant-time comparison and improved error handling.

The webhook security has been significantly enhanced with per-account secret validation:

- **Per-Account Secret Validation**: Each webhook delivery is now validated against the specific account's stored Meta App Secret rather than a global configuration. The system extracts `phone_number_id` and `waba_id` from the payload to identify the correct account.
- **Constant-Time Comparison**: Uses `crypto.timingSafeEqual()` for signature verification to prevent timing attacks, ensuring consistent comparison time regardless of where the mismatch occurs.
- **Enhanced Error Codes**: Returns specific error codes for different failure scenarios: `ACCOUNT_UNKNOWN`, `APP_SECRET_MISSING`, `APP_SECRET_UNREADABLE`, and `SIGNATURE_INVALID`.
- **Identity Extraction**: New `identityFromPayload()` function extracts both `phone_number_id` from change metadata and `waba_id` from entry IDs to handle various Meta payload formats.

```mermaid
flowchart TD
Start(["Webhook POST"]) --> Extract["Extract phone_number_id & waba_id from payload"]
Extract --> Resolve["Resolve account by identifiers"]
Resolve --> AccountFound{"Account found?"}
AccountFound --> |No| Unknown["Return 403 ACCOUNT_UNKNOWN"]
AccountFound --> |Yes| CheckSecret{"Has app_secret_cipher?"}
CheckSecret --> |No| Missing["Return 403 APP_SECRET_MISSING"]
CheckSecret --> |Yes| Decrypt["Decrypt app_secret_cipher"]
Decrypt --> DecryptOK{"Decryption successful?"}
DecryptOK --> |No| Unreadable["Return 403 APP_SECRET_UNREADABLE"]
DecryptOK --> |Yes| Verify["Verify HMAC with crypto.timingSafeEqual"]
Verify --> Valid{"Signature valid?"}
Valid --> |No| Invalid["Return 403 SIGNATURE_INVALID"]
Valid --> |Yes| Process["Process payload"]
```

**Diagram sources**
- [whatsappAutomation.js:230-241](file://biryanibox-backend/routes/whatsappAutomation.js#L230-L241)
- [whatsappAutomation.js:249-259](file://biryanibox-backend/routes/whatsappAutomation.js#L249-L259)
- [whatsappAutomation.js:263-268](file://biryanibox-backend/routes/whatsappAutomation.js#L263-L268)
- [whatsappAutomation.js:307-331](file://biryanibox-backend/routes/whatsappAutomation.js#L307-L331)

**Section sources**
- [whatsappAutomation.js:230-241](file://biryanibox-backend/routes/whatsappAutomation.js#L230-L241)
- [whatsappAutomation.js:249-259](file://biryanibox-backend/routes/whatsappAutomation.js#L249-L259)
- [whatsappAutomation.js:263-268](file://biryanibox-backend/routes/whatsappAutomation.js#L263-L268)
- [whatsappAutomation.js:280-371](file://biryanibox-backend/routes/whatsappAutomation.js#L280-L371)

### Webhook Configuration and Public URL Handling

**Updated** Enhanced webhook configuration now supports proper public URL handling and improved token validation with per-account secret management.

The webhook endpoint has been significantly improved with better configuration management and enhanced security:

- **Public URL Resolution**: The `publicWebhookUrl()` function prioritizes the `WHATSAPP_WEBHOOK_PUBLIC_URL` environment variable, falling back to constructing URLs from `VITE_API_URL` for development environments.
- **Token Validation Enhancement**: Supports both `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_WEBHOOK_VERIFY_TOKEN` environment variables for backward compatibility.
- **Server-Calculated URLs**: API responses now include `webhook_url` field containing the server-calculated webhook URL, eliminating frontend URL construction issues.
- **Per-Account Secret Management**: Meta App Secrets are now stored per account with AES-256-GCM encryption and versioned format support.

```mermaid
flowchart TD
Start(["Webhook Configuration"]) --> CheckEnv{"WHATSAPP_WEBHOOK_PUBLIC_URL set?"}
CheckEnv --> |Yes| UseConfig["Use configured public URL"]
CheckEnv --> |No| Fallback["Fallback to VITE_API_URL construction"]
Fallback --> Trim["Trim trailing slashes"]
UseConfig --> Trim
Trim --> Return["Return clean webhook URL"]
Return --> Encrypt["Encrypt app_secret with secretBox.seal()"]
Encrypt --> Store["Store app_secret_cipher in database"]
```

**Diagram sources**
- [whatsappAutomation.js:65-68](file://biryanibox-backend/routes/whatsappAutomation.js#L65-L68)
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [secretBox.js:54-66](file://biryanibox-backend/utils/secretBox.js#L54-L66)

**Section sources**
- [whatsappAutomation.js:65-68](file://biryanibox-backend/routes/whatsappAutomation.js#L65-L68)
- [whatsappAutomation.js:87-90](file://biryanibox-backend/routes/whatsappAutomation.js#L87-L90)
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [secretBox.js:54-66](file://biryanibox-backend/utils/secretBox.js#L54-L66)

### Webhook Endpoints
- GET `/api/whatsapp-automation/webhook`: Meta subscription challenge handshake. Validates mode and verify token, marks the account verified, and returns the challenge.
- POST `/api/whatsapp-automation/webhook`: Processes deliveries and inbound messages with enhanced security. Verifies HMAC signature against per-account secrets using constant-time comparison, upserts contacts and conversations, records messages, updates unread counters, and triggers auto-reply. Always responds 200 for understood payloads to avoid unnecessary retries.

```mermaid
flowchart TD
Start(["Webhook POST"]) --> Parse["Parse JSON payload"]
Parse --> Identity["Extract phone_number_id & waba_id"]
Identity --> Resolve["Resolve account by identifiers"]
Resolve --> Validate["Validate account existence"]
Validate --> SecretCheck{"App secret exists?"}
SecretCheck --> |No| Missing["Return APP_SECRET_MISSING"]
SecretCheck --> |Yes| Decrypt["Decrypt app secret"]
Decrypt --> Verify["Verify HMAC signature"]
Verify --> Success{"Signature valid?"}
Success --> |No| Invalid["Return SIGNATURE_INVALID"]
Success --> |Yes| Process["Process messages & receipts"]
Process --> AutoReply{"Auto-reply enabled?"}
AutoReply --> |No| Done(["Return 200"])
AutoReply --> |Yes| BotCheck["Match keyword bot"]
BotCheck --> SendReply["Send reply"]
SendReply --> Done
```

**Diagram sources**
- [whatsappAutomation.js:280-371](file://biryanibox-backend/routes/whatsappAutomation.js#L280-L371)
- [whatsappAutomation.js:230-241](file://biryanibox-backend/routes/whatsappAutomation.js#L230-L241)
- [whatsappAutomation.js:249-259](file://biryanibox-backend/routes/whatsappAutomation.js#L249-L259)

**Section sources**
- [whatsappAutomation.js:57-87](file://biryanibox-backend/routes/whatsappAutomation.js#L57-L87)
- [whatsappAutomation.js:280-371](file://biryanibox-backend/routes/whatsappAutomation.js#L280-L371)

### Account and Connection
- GET `/api/whatsapp-automation/account`: Returns sanitized account view without exposing tokens, **now includes `webhook_url` field** with the server-calculated webhook URL.
- PUT `/api/whatsapp-automation/account`: Updates phone number ID, WABA ID, business name, access token, verify token, and **per-account Meta App Secret**. Sets status based on presence of credentials. **App secrets are encrypted using AES-256-GCM with versioned format support.**
- POST `/api/whatsapp-automation/account/verify`: Calls Meta to verify credentials and updates display phone number, verified name, quality rating, and platform type. Records failures on the account row.
- POST `/api/whatsapp-automation/account/disconnect`: Clears tokens and resets status while preserving the encrypted app secret.

```mermaid
sequenceDiagram
participant Admin as "Admin UI"
participant Router as "whatsappAutomation.js"
participant SecretBox as "secretBox.js"
participant Service as "whatsappService.js"
participant Meta as "Meta Graph API"
participant DB as "Postgres (Prisma)"
Admin->>Router : "PUT /account (with app_secret)"
Router->>SecretBox : "seal(app_secret)"
SecretBox-->>Router : "app_secret_cipher"
Router->>DB : "Update account fields + cipher"
Admin->>Router : "POST /account/verify"
Router->>Service : "verifyAccount(account)"
Service->>Meta : "GET phone_number_id?fields=..."
Meta-->>Service : "display_phone_number, verified_name, quality_rating"
Service-->>Router : "facts"
Router->>DB : "Set status=connected, timestamps, facts"
Router-->>Admin : "Sanitized account view + webhook_url"
```

**Diagram sources**
- [whatsappAutomation.js:318-388](file://biryanibox-backend/routes/whatsappAutomation.js#L318-L388)
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [secretBox.js:54-66](file://biryanibox-backend/utils/secretBox.js#L54-L66)
- [whatsappService.js:91-114](file://biryanibox-backend/services/whatsappService.js#L91-L114)

**Section sources**
- [whatsappAutomation.js:318-388](file://biryanibox-backend/routes/whatsappAutomation.js#L318-L388)
- [whatsappAutomation.js:463-477](file://biryanibox-backend/routes/whatsappAutomation.js#L463-L477)
- [whatsappService.js:91-114](file://biryanibox-backend/services/whatsappService.js#L91-L114)
- [secretBox.js:54-66](file://biryanibox-backend/utils/secretBox.js#L54-L66)

### Business Profile
- GET `/api/whatsapp-automation/profile`: Reads the singleton profile row.
- PUT `/api/whatsapp-automation/profile`: Saves display name, about, address, hours, website, and attempts to push to Meta. If Meta is unavailable, local save still succeeds and sync errors are surfaced.

**Section sources**
- [whatsappAutomation.js:392-425](file://biryanibox-backend/routes/whatsappAutomation.js#L392-L425)
- [whatsappService.js:168-184](file://biryanibox-backend/services/whatsappService.js#L168-L184)

### Assistant Settings and AI Test
- GET `/api/whatsapp-automation/settings`: Returns settings plus AI configuration status and vendor name.
- PUT `/api/whatsapp-automation/settings`: Persists AI toggles, business hours, tone, greeting, and knowledge base.
- GET `/api/whatsapp-automation/ai`: Reads settings, account, and AI message count for the AI screen.
- POST `/api/whatsapp-automation/ai/test`: Simulates an AI reply without sending it.

**Section sources**
- [whatsappAutomation.js:429-494](file://biryanibox-backend/routes/whatsappAutomation.js#L429-L494)
- [whatsappService.js:186-331](file://biryanibox-backend/services/whatsappService.js#L186-L331)

### Templates
- GET `/api/whatsapp-automation/templates`: Lists templates.
- POST `/api/whatsapp-automation/templates`: Creates a template with validation and duplicate detection.
- PUT `/api/whatsapp-automation/templates/:id`: Updates a template with validation and duplicate detection.
- DELETE `/api/whatsapp-automation/templates/:id`: Deletes a template.

**Section sources**
- [whatsappAutomation.js:496-554](file://biryanibox-backend/routes/whatsappAutomation.js#L496-L554)

### Campaigns
- GET `/api/whatsapp-automation/campaigns`: Lists campaigns with template names.
- POST `/api/whatsapp-automation/campaigns`: Creates a campaign with name, template, audience tag, schedule, and status.
- PUT `/api/whatsapp-automation/campaigns/:id`: Updates a campaign.
- DELETE `/api/whatsapp-automation/campaigns/:id`: Deletes a campaign.
- POST `/api/whatsapp-automation/campaigns/:id/send`: Sends the campaign's template to its audience now. Validates connection, builds parameters from template variables and contact fields, limits audience to 500, and reports delivered/failed counts.

```mermaid
flowchart TD
Start(["POST /campaigns/:id/send"]) --> Load["Load campaign + template"]
Load --> Connected{"WhatsApp connected?"}
Connected --> |No| Error["Return 409 NOT_CONNECTED"]
Connected --> |Yes| Audience["Find contacts matching audience_tag"]
Audience --> Empty{"Audience empty?"}
Empty --> |Yes| NoContacts["Return 400 no matches"]
Empty --> |No| BuildParams["Build variables from template placeholders"]
BuildParams --> Iterate["Loop contacts up to 500"]
Iterate --> Send["sendTemplate(account, phone, template, params)"]
Send --> Count["Track delivered/failed"]
Count --> Update["Update campaign totals and status"]
Update --> Result(["Return summary with error if any"])
```

**Diagram sources**
- [whatsappAutomation.js:617-688](file://biryanibox-backend/routes/whatsappAutomation.js#L617-688)
- [whatsappService.js:137-166](file://biryanibox-backend/services/whatsappService.js#L137-L166)

**Section sources**
- [whatsappAutomation.js:556-688](file://biryanibox-backend/routes/whatsappAutomation.js#L556-L688)
- [whatsappService.js:137-166](file://biryanibox-backend/services/whatsappService.js#L137-L166)

### Chat Bots
- GET `/api/whatsapp-automation/bots`: Lists bots.
- POST `/api/whatsapp-automation/bots`: Creates a bot with name, keyword, trigger type, reply, and enabled flag.
- PUT `/api/whatsapp-automation/bots/:id`: Updates a bot.
- DELETE `/api/whatsapp-automation/bots/:id`: Deletes a bot.

Keyword bots run deterministically before AI. Trigger types include keyword, any, and new_contact.

**Section sources**
- [whatsappAutomation.js:690-737](file://biryanibox-backend/routes/whatsappAutomation.js#L690-L737)
- [whatsappService.js:333-346](file://biryanibox-backend/services/whatsappService.js#L333-L346)

### Contacts
- GET `/api/whatsapp-automation/contacts`: Lists contacts with optional search and conversation counts.
- POST `/api/whatsapp-automation/contacts`: Creates a contact with normalized phone and tags.
- PUT `/api/whatsapp-automation/contacts/:id`: Updates a contact with validation and duplicate detection.
- DELETE `/api/whatsapp-automation/contacts/:id`: Deletes a contact.

**Section sources**
- [whatsappAutomation.js:739-804](file://biryanibox-backend/routes/whatsappAutomation.js#L739-L804)

### Inbox
- GET `/api/whatsapp-automation/inbox`: Lists conversations filtered by status with last message preview.
- GET `/api/whatsapp-automation/inbox/:id`: Loads a conversation with contact and recent messages.
- POST `/api/whatsapp-automation/inbox/:id/read`: Clears unread badge.
- PATCH `/api/whatsapp-automation/inbox/:id`: Updates conversation status and unread count.
- POST `/api/whatsapp-automation/inbox/:id/reply`: Sends a manual reply and persists the outbound message.
- POST `/api/whatsapp-automation/inbox/:id/ai-reply`: Generates an AI reply and sends it, reporting provider and degradation status.

```mermaid
sequenceDiagram
participant Admin as "Admin UI"
participant Router as "whatsappAutomation.js"
participant Service as "whatsappService.js"
participant Meta as "Meta Graph API"
participant DB as "Postgres (Prisma)"
Admin->>Router : "POST /inbox/ : id/reply"
Router->>DB : "Load conversation + contact"
Router->>Service : "sendText(account, phone, text)"
Service->>Meta : "POST messages"
Meta-->>Service : "wamid"
Service-->>Router : "meta_id"
Router->>DB : "Persist out message + update conversation"
Router-->>Admin : "Message + delivered + error"
```

**Diagram sources**
- [whatsappAutomation.js:856-901](file://biryanibox-backend/routes/whatsappAutomation.js#L856-L901)
- [whatsappService.js:116-135](file://biryanibox-backend/services/whatsappService.js#L116-L135)

**Section sources**
- [whatsappAutomation.js:806-943](file://biryanibox-backend/routes/whatsappAutomation.js#L806-L943)

### Analytics
- GET `/api/whatsapp-automation/analytics`: Aggregates messages, campaigns, bots, conversations, templates, and contacts over a configurable window. Returns series, breakdowns, delivery rate, top bots, and AI configuration status.

**Section sources**
- [whatsappAutomation.js:945-1026](file://biryanibox-backend/routes/whatsappAutomation.js#L945-L1026)

### Team and Permissions
- GET `/api/whatsapp-automation/team`: Lists team members with ERP role and active status.
- GET `/api/whatsapp-automation/team/candidates`: Lists active staff not yet added.
- POST `/api/whatsapp-automation/team`: Adds a member with role validation and duplicate detection.
- PUT `/api/whatsapp-automation/team/:id`: Updates a member's role.
- DELETE `/api/whatsapp-automation/team/:id`: Removes a member.

**Section sources**
- [whatsappAutomation.js:1028-1114](file://biryanibox-backend/routes/whatsappAutomation.js#L1028-L1114)

## Dependency Analysis
The module depends on:
- Express router and middleware for request parsing and authentication.
- Prisma for database operations across contacts, conversations, messages, templates, campaigns, bots, profiles, settings, and team members.
- Meta Graph API for account verification, messaging, and profile updates.
- Optional AI providers (OpenAI or OpenRouter) for assistant replies.
- **Enhanced crypto utilities**: AES-256-GCM encryption for secure secret storage and constant-time comparison for signature verification.

```mermaid
graph LR
Router["whatsappAutomation.js"] --> Prisma["Prisma (Postgres)"]
Router --> Service["whatsappService.js"]
Router --> SecretBox["secretBox.js"]
Service --> Meta["Meta Graph API"]
Service --> AI["OpenAI / OpenRouter"]
Router --> Auth["middleware/auth.js"]
SecretBox --> Crypto["crypto.timingSafeEqual"]
```

**Diagram sources**
- [whatsappAutomation.js:11-18](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L18)
- [whatsappService.js:10-13](file://biryanibox-backend/services/whatsappService.js#L10-L13)
- [whatsappService.js:192-212](file://biryanibox-backend/services/whatsappService.js#L192-L212)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)

**Section sources**
- [whatsappAutomation.js:11-18](file://biryanibox-backend/routes/whatsappAutomation.js#L11-L18)
- [whatsappService.js:10-13](file://biryanibox-backend/services/whatsappService.js#L10-L13)
- [whatsappService.js:192-212](file://biryanibox-backend/services/whatsappService.js#L192-L212)
- [secretBox.js:1-92](file://biryanibox-backend/utils/secretBox.js#L1-L92)

## Performance Considerations
- Webhook processing is designed to be fast and idempotent where possible. It always returns 200 for understood payloads to prevent Meta retries.
- Meta Graph calls use a timeout to avoid hanging requests.
- Campaign sends cap audience at 500 contacts and track per-contact outcomes.
- Inbox listing and analytics queries limit rows and use aggregation to reduce load.
- AI calls have timeouts and degrade gracefully to knowledge-based answers.
- **Enhanced security performance**: Constant-time comparison prevents timing attacks without significant performance impact.
- **Efficient secret decryption**: Per-account secret lookup and decryption optimized to occur once per webhook delivery.

## Troubleshooting Guide
Common issues and their indicators:
- **Enhanced signature validation errors**: 
  - `ACCOUNT_UNKNOWN`: No matching account found for the provided phone_number_id or waba_id
  - `APP_SECRET_MISSING`: Account exists but has no stored Meta App Secret
  - `APP_SECRET_UNREADABLE`: Stored app secret cannot be decrypted (encryption key rotation issue)
  - `SIGNATURE_INVALID`: HMAC signature doesn't match expected value
- **Webhook URL configuration**: Set `WHATSAPP_WEBHOOK_PUBLIC_URL` environment variable for production deployments. The server will prioritize this over constructed URLs. For development, ensure `VITE_API_URL` points to the correct backend.
- **Token validation issues**: The system now supports both `WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_WEBHOOK_VERIFY_TOKEN` environment variables. Use either one for backward compatibility.
- Not connected: Account requires both `phone_number_id` and `access_token`. Sending campaigns or messages will fail until verified.
- Template variable mismatch: Variables must match placeholder count; otherwise Meta rejects the send.
- AI provider unreachable: Requests time out or return non-OK responses; the assistant falls back to knowledge base and reports degradation.
- Duplicate constraints: Creating contacts, templates, or team members with existing keys returns 409.
- **Encryption key issues**: If `WHATSAPP_ENCRYPTION_KEY` is missing or rotated, stored app secrets become unreadable and require re-saving.

Operational tips:
- Use the AI test endpoint to validate provider configuration without sending messages.
- Check analytics for delivery rates and status breakdowns.
- Inspect account status and last error after verification attempts.
- **Verify webhook URL**: The overview and account endpoints now return `webhook_url` field. Use this value directly in Meta's app dashboard instead of constructing URLs manually.
- **Monitor security logs**: Watch for repeated signature validation failures which may indicate configuration issues or potential security threats.
- **Test per-account secrets**: Ensure each account has a properly encrypted app secret stored before expecting webhook deliveries to succeed.

**Section sources**
- [whatsappAutomation.js:280-371](file://biryanibox-backend/routes/whatsappAutomation.js#L280-L371)
- [whatsappAutomation.js:617-688](file://biryanibox-backend/routes/whatsappAutomation.js#L617-688)
- [whatsappService.js:18-82](file://biryanibox-backend/services/whatsappService.js#L18-L82)
- [whatsappService.js:252-331](file://biryanibox-backend/services/whatsappService.js#L252-L331)
- [secretBox.js:68-89](file://biryanibox-backend/utils/secretBox.js#L68-L89)

## Conclusion
The WhatsApp automation module provides a focused, secure, and resilient integration for inbound messaging, outbound messaging, templates, campaigns, bots, and an optional AI assistant. Admin endpoints cover full lifecycle management while the public webhook handles Meta events reliably with enhanced security. The design emphasizes clear error signaling, graceful degradation, and operational visibility through analytics and account status. Recent enhancements significantly improve webhook security with per-account secret validation, constant-time signature comparison, improved error handling with specific codes, and robust identity extraction from Meta payloads. These changes provide stronger security isolation between accounts while maintaining backward compatibility and operational simplicity.