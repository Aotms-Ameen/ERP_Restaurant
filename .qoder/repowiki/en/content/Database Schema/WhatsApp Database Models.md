# WhatsApp Database Models

<cite>
**Referenced Files in This Document**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [whatsappaotms/Backend/prisma/schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [biryanibox-backend/prisma/migrations/20261205061355_whatsapp_automation_module/migration.sql](file://biryanibox-backend/prisma/migrations/20261205061355_whatsapp_automation_module/migration.sql)
- [biryanibox-backend/prisma/migrations/20261205061657_whatsapp_account_facts_and_wamid/migration.sql](file://biryanibox-backend/prisma/migrations/20261205061657_whatsapp_account_facts_and_wamid/migration.sql)
- [biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql](file://biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql)
- [biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql](file://biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0018_agent_routing/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0018_agent_routing/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql)
- [whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/README.md](file://whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/README.md)
</cite>

## Update Summary
**Changes Made**
- Updated WhatsAppAccount model documentation to reflect nine new columns for connection verification and sealed token support
- Enhanced migration strategy documentation with dual-read support for plaintext and ciphered tokens during transition period
- Added comprehensive encryption system details for Meta App Secret handling with AES-256-GCM envelope encryption
- Updated security enhancements section with connection verification capabilities and webhook proof tracking
- Refined troubleshooting guide with new error codes and connection verification diagnostics

## Table of Contents
1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [Dependency Analysis](#dependency-analysis)
7. [Performance Considerations](#performance-considerations)
8. [Security Enhancements](#security-enhancements)
9. [Migration Strategy](#migration-strategy)
10. [Troubleshooting Guide](#troubleshooting-guide)
11. [Conclusion](#conclusion)

## Introduction
This document explains the WhatsApp database models used by the project, focusing on two related implementations:
- The restaurant backend's Prisma schema and migrations that add a lightweight WhatsApp automation module with enhanced security.
- The standalone whatsappaotms product's Prisma schema for a multi-tenant WhatsApp Business platform with inbox, templates, campaigns, analytics, agents, and CRM features.

The goal is to make the data model clear without requiring deep code knowledge, while still providing precise references to the schema files and migrations where the models are defined.

## Project Structure
The WhatsApp-related data models live under two Prisma schemas:
- Restaurant backend: biryanibox-backend/prisma/schema.prisma
- Standalone product: whatsappaotms/Backend/prisma/schema.prisma

The restaurant backend also includes Express routes and a service layer that interact with these models and Meta's Cloud API. Migrations show how the WhatsApp tables were introduced and extended, including recent security enhancements for credential protection and connection verification improvements.

```mermaid
graph TB
subgraph "Restaurant Backend"
RSchema["Prisma Schema<br/>whatsapp_* models"]
RRoutes["WhatsApp Automation Routes"]
RService["WhatsApp Service"]
RSecretBox["Secret Box Encryption"]
end
subgraph "Standalone Product"
SSchema["Prisma Schema<br/>Workspace, ChannelAccount,<br/>Contact, Conversation, Message,<br/>Template, Campaign, Agent, Analytics"]
SMigrations["Migrations<br/>Agents, Routing, Tenancy,<br/>Soft Delete, Knowledge,<br/>Bot Flows, Role Access,<br/>CRM, Coexistence, Alerts,<br/>Instagram, Reply Mode, Agent Model"]
end
RSchema --> RRoutes
RRoutes --> RService
RService --> RSchema
RService --> RSecretBox
RSecretBox --> RSchema
SSchema -. "Separate product schema" .- RSchema
SMigrations -. "Enhanced functionality" .- SSchema
```

**Diagram sources**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [whatsappaotms/Backend/prisma/schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)

**Section sources**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [whatsappaotms/Backend/prisma/schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)

## Core Components
Two distinct sets of WhatsApp models exist:

- Restaurant backend (single workspace):
  - whatsapp_accounts (with enhanced security fields and connection verification)
  - whatsapp_profiles
  - whatsapp_settings
  - whatsapp_contacts
  - whatsapp_conversations
  - whatsapp_messages
  - whatsapp_templates
  - whatsapp_campaigns
  - whatsapp_bots
  - whatsapp_team_members

- Standalone product (multi-tenant):
  - Workspace, User, Membership, RoleAccess
  - ChannelAccount, WhatsAppAccount, InstagramAccount
  - Contact, Conversation, Message, InternalNote
  - MessageTemplate, Campaign, CampaignRecipient
  - TemplateDailyStat, PricingDailyStat, AnalyticsSyncState, AnalyticsSyncRun
  - Agent, BotFlow, KnowledgeSource, KnowledgeChunk, AgentRun
  - FollowUpTask, LeadAlert, CrmSettings
  - ChannelJob, InstagramEvent, WebhookHandshake, WebhookAttempt

These models support connection management, inbound/outbound messaging, templates, campaigns, analytics, AI agents, and CRM routing with enhanced security for sensitive credentials and improved connection verification capabilities.

**Section sources**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [whatsappaotms/Backend/prisma/schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)

## Architecture Overview
At a high level:
- Meta Cloud API sends webhooks for inbound messages and delivery/read receipts.
- The restaurant backend persists contacts, conversations, and messages, then optionally replies via bot rules or an AI assistant.
- The standalone product extends this with workspaces, channel accounts, templates, campaigns, analytics, agents, and CRM.
- Sensitive credentials like Meta App Secrets are now encrypted using AES-256-GCM envelope encryption before storage.
- Connection verification uses sealed tokens and graph versioning for enhanced security and reliability.

```mermaid
sequenceDiagram
participant Meta as "Meta Cloud API"
participant Route as "WhatsApp Automation Route"
participant DB as "WhatsApp Tables"
participant Service as "WhatsApp Service"
participant SecretBox as "Secret Box"
Meta->>Route : POST /webhook (inbound + receipts)
Route->>DB : Upsert contact/conversation/message
Route->>SecretBox : Decrypt app_secret_cipher
SecretBox-->>Route : app_secret (for signature verification)
Route->>Service : Auto-reply (bot/AI) if enabled
Service-->>Route : Reply text or template
Route->>DB : Persist outbound message
Route->>Service : Send via Meta Graph
Service-->>Route : wamid/status
Route->>DB : Update status from receipt
```

**Diagram sources**
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)

## Detailed Component Analysis

### Restaurant Backend WhatsApp Models
The restaurant backend adds a compact WhatsApp automation module with enhanced security. Key entities include account configuration with encrypted secrets, business profile, settings, contacts, conversations, messages, templates, campaigns, bots, and team members.

**Updated** Added nine new columns for connection verification and sealed token support

```mermaid
erDiagram
WHATSAPP_ACCOUNTS {
string id PK
string phone_number_id
string waba_id
string business_name
string access_token
string verify_token
string meta_app_id
string app_secret_cipher
string graph_version
string access_token_cipher
string verify_token_cipher
string webhook_verified_at
datetime last_event_at
int event_count
datetime last_check_at
datetime token_expires_at
string failure_reason
string status
datetime verified_at
datetime created_at
datetime updated_at
}
WHATSAPP_PROFILES {
string id PK
string display_name
string about
string address
string hours
string website
datetime updated_at
}
WHATSAPP_SETTINGS {
string id PK
boolean ai_enabled
boolean auto_reply
boolean business_hours_only
string ai_tone
string greeting
string knowledge
datetime updated_at
}
WHATSAPP_CONTACTS {
string id PK
string phone UK
string name
string email
string[] tags
string notes
datetime created_at
}
WHATSAPP_CONVERSATIONS {
string id PK
string contact_id FK
string status
int unread
datetime last_message_at
}
WHATSAPP_MESSAGES {
string id PK
string conversation_id FK
string direction
string body
string message_type
string status
string meta_id
string error
datetime created_at
}
WHATSAPP_TEMPLATES {
string id PK
string name
string category
string language
string header
string body
string footer
string[] variables
string status
datetime created_at
datetime updated_at
}
WHATSAPP_CAMPAIGNS {
string id PK
string name
string template_id FK
string audience_tag
datetime scheduled_at
string status
int recipients
int delivered
int failed
datetime created_at
datetime updated_at
}
WHATSAPP_BOTS {
string id PK
string name
string keyword
string trigger_type
string reply
boolean enabled
int hits
datetime created_at
datetime updated_at
}
WHATSAPP_TEAM_MEMBERS {
string id PK
string user_id UK
string role
datetime created_at
}
WHATSAPP_CONVERSATIONS ||--o{ WHATSAPP_MESSAGES : "has many"
WHATSAPP_CONTACTS ||--o{ WHATSAPP_CONVERSATIONS : "has many"
WHATSAPP_TEMPLATES ||--o{ WHATSAPP_CAMPAIGNS : "referenced by"
```

**Diagram sources**
- [biryanibox-backend/prisma/schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [biryanibox-backend/prisma/migrations/20261205061355_whatsapp_automation_module/migration.sql](file://biryanibox-backend/prisma/migrations/20261205061355_whatsapp_automation_module/migration.sql)
- [biryanibox-backend/prisma/migrations/20261205061657_whatsapp_account_facts_and_wamid/migration.sql](file://biryanibox-backend/prisma/migrations/20261205061657_whatsapp_account_facts_and_wamid/migration.sql)
- [biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql](file://biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql)
- [biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql](file://biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql)

Key behaviors:
- Account verification updates status and stores display facts.
- Inbound webhooks upsert contacts, open or reopen conversations, persist messages, and bump counters.
- Auto-reply supports deterministic keyword bots first, then AI assistant fallback.
- Templates and campaigns enable broadcast sends; campaign counts reflect actual outcomes.
- **Enhanced Security**: Meta App Secrets are now encrypted using AES-256-GCM envelope encryption before storage, with the public Meta App ID stored separately for identification purposes.
- **Connection Verification**: Nine new columns provide sealed token support, graph version pinning, webhook verification timestamps, event tracking, and failure diagnostics.

**Section sources**
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [biryanibox-backend/prisma/migrations/20261205061355_whatsapp_automation_module/migration.sql](file://biryanibox-backend/prisma/migrations/20261205061355_whatsapp_automation_module/migration.sql)
- [biryanibox-backend/prisma/migrations/20261205061657_whatsapp_account_facts_and_wamid/migration.sql](file://biryanibox-backend/prisma/migrations/20261205061657_whatsapp_account_facts_and_wamid/migration.sql)
- [biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql](file://biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql)
- [biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql](file://biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql)

### Standalone Product WhatsApp Models
The standalone product defines a richer, multi-tenant schema centered around Workspaces and Channels. It includes inbox, templates, campaigns, analytics, AI agents, and CRM with extensive migration history supporting conversation agents, agent routing, tenancy governance, message soft delete, knowledge fidelity, lease tokens, bot flows, role access, CRM lead routing, coexistence sync, soft disconnect, lead alerts, Instagram channel, reply mode, and agent model enhancements.

```mermaid
classDiagram
class Workspace {
+id
+name
+slug
+plan
+ownerId
+replyMode
+allowedNumbers
}
class User {
+id
+email
+fullName
+avatarUrl
+role
+lastSeenAt
}
class ChannelAccount {
+id
+workspaceId
+userId
+channel
+externalId
+label
+lastEventAt
+eventCount
}
class WhatsAppAccount {
+id
+workspaceId
+userId
+phoneNumberId
+businessAccountId
+status
+accessTokenCipher
+verifyTokenCipher
+appSecretCipher
+webhookVerifiedAt
+lastEventAt
+eventCount
+graphVersion
+tokenExpiresAt
+failureReason
}
class Contact {
+id
+workspaceId
+waId
+profileName
+phoneDisplay
+email
+externalId
+tags
+handle
+lastSeenAt
}
class Conversation {
+id
+workspaceId
+accountId
+contactId
+status
+assignedToUserId
+aiPausedAt
+agentId
+lastInboundAt
+lastMessageAt
+unreadCount
}
class Message {
+id
+workspaceId
+conversationId
+direction
+kind
+status
+wamid
+body
+mediaPath
+templateName
+contextWamid
+payload
+campaignId
+agentId
+deletedAt
+deletedByUserId
}
class MessageTemplate {
+id
+workspaceId
+metaId
+name
+language
+category
+parameterFormat
+status
+qualityScore
+components
+mediaPath
}
class Campaign {
+id
+workspaceId
+whatsappAccountId
+name
+status
+templateId
+audienceSource
+audienceTags
+variables
+buttonUrls
+optInConfirmed
+scheduledAt
+startedAt
+completedAt
+pausedAt
+totalCount
+sentCount
+failedCount
+skippedCount
}
class CampaignRecipient {
+id
+campaignId
+contactId
+waId
+status
+messageId
+errorReason
+attempts
+claimedAt
}
class Agent {
+id
+workspaceId
+channelAccountId
+name
+description
+systemPrompt
+model
+temperature
+maxReplyChars
+escalateKeywords
+isActive
}
class KnowledgeSource {
+id
+agentId
+kind
+title
+mime
+size
+storagePath
+text
+status
+error
+charCount
+chunkCount
+embedTokens
+attempts
+leaseToken
+indexedAt
+sha256
+uploadedByUserId
+replacesSourceId
+meta
+extractTokens
}
class KnowledgeChunk {
+id
+sourceId
+ord
+text
+tokens
+page
+sheet
+rowFrom
+rowTo
+heading
+embedding
}
class AgentRun {
+id
+workspaceId
+agentId
+kind
+conversationId
+inboundMessageId
+outboundMessageId
+status
+reason
+tokensIn
+tokensOut
+embeddingTokens
+latencyMs
+error
+attempts
+claimedAt
}
class TemplateDailyStat {
+id
+workspaceId
+whatsappAccountId
+wabaId
+templateId
+messageTemplateId
+templateName
+category
+date
+sentCount
+deliveredCount
+readCount
+clickedCount
+amountSpent
+costPerDelivered
+costPerUrlClick
+currency
+costStatus
+source
+lastSyncedAt
}
class PricingDailyStat {
+id
+workspaceId
+whatsappAccountId
+wabaId
+date
+phoneNumber
+country
+pricingCategory
+pricingType
+tier
+volume
+cost
+currency
+costStatus
+source
+lastSyncedAt
}
class AnalyticsSyncState {
+workspaceId
+whatsappAccountId
+wabaId
+currency
+costStatus
+lastRunAt
+lastOkAt
+lastError
+syncedThrough
}
class AnalyticsSyncRun {
+id
+workspaceId
+trigger
+status
+startedAt
+finishedAt
+windowDays
+templatesRead
+templateRows
+pricingRows
+prunedRows
+error
}
class FollowUpTask {
+id
+workspaceId
+conversationId
+assignedToUserId
+title
+note
+dueAt
+status
+completedAt
}
class LeadAlert {
+id
+workspaceId
+conversationId
+recipientUserId
+recipientPhone
+kind
+channel
+templateName
+templateLanguage
+wamid
+status
+errorCode
+error
+sentAt
+deliveredAt
+readAt
}
class CrmSettings {
+workspaceId
+leadDesignation
+autoAssign
+autoTask
+taskDueHours
+alertTemplateName
+alertTemplateLanguage
+alertOnPrice
+alertOnDetails
}
class ChannelJob {
+id
+workspaceId
+channelAccountId
+kind
+payload
+dedupeKey
+status
+attempts
+runAt
+lockedAt
+lastError
}
class InstagramEvent {
+id
+channelAccountId
+workspaceId
+field
+payload
+status
+reason
}
class WebhookHandshake {
+channel
+verifiedAt
+lastAttemptAt
+lastAttemptHint
+lastAttemptOk
}
class WebhookAttempt {
+id
+at
+mode
+tokenHint
+matchedAccountId
+ip
}
Workspace "1" o-- "*" ChannelAccount
ChannelAccount "1" o-- "0..1" WhatsAppAccount
Workspace "1" o-- "*" Contact
Workspace "1" o-- "*" Conversation
Workspace "1" o-- "*" Message
Workspace "1" o-- "*" MessageTemplate
Workspace "1" o-- "*" Campaign
Campaign "1" o-- "*" CampaignRecipient
Workspace "1" o-- "*" Agent
Agent "1" o-- "0..1" BotFlow
Agent "1" o-- "*" KnowledgeSource
KnowledgeSource "1" o-- "*" KnowledgeChunk
Agent "1" o-- "*" AgentRun
Workspace "1" o-- "*" TemplateDailyStat
Workspace "1" o-- "*" PricingDailyStat
Workspace "1" o-- "0..1" AnalyticsSyncState
Workspace "1" o-- "*" AnalyticsSyncRun
Workspace "1" o-- "*" FollowUpTask
Workspace "1" o-- "*" LeadAlert
Workspace "1" o-- "0..1" CrmSettings
ChannelAccount "1" o-- "*" ChannelJob
ChannelAccount "1" o-- "*" InstagramEvent
WebhookHandshake "1" o-- "*" WebhookAttempt
```

**Diagram sources**
- [whatsappaotms/Backend/prisma/schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)

Key relationships and design choices:
- Tenancy: every tenant record is scoped by workspaceId.
- Channel identity: ChannelAccount unifies WhatsApp and Instagram identities; WhatsApp-specific details live in WhatsAppAccount.
- Inbox: Contact and Conversation form the thread; Message records both directions and media metadata with soft delete support.
- Templates and Campaigns: templates are cached copies of Meta-approved content; campaigns materialize audiences and track per-recipient status.
- Analytics: daily snapshots mirror Meta's numbers; sync state tracks progress and errors.
- Agents and Knowledge: agents hold prompts and knowledge sources; chunks store embeddings for retrieval with lease token support.
- CRM: follow-up tasks and lead alerts integrate with routing and notifications.
- **Conversation Management**: Each conversation can be owned by a specific agent, with routing capabilities for multiple agents per number.
- **Tenancy Governance**: Phone number uniqueness enforced at the Meta level, with invitation-based workspace membership.

**Section sources**
- [whatsappaotms/Backend/prisma/schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)

## Dependency Analysis
The restaurant backend's WhatsApp routes depend on:
- Prisma client for all table operations.
- WhatsApp service for Meta Graph calls and AI assistant logic.
- Secret box utility for encrypting/decrypting sensitive credentials.
- Environment variables for tokens, API keys, and encryption keys.

```mermaid
graph LR
Routes["WhatsApp Automation Routes"] --> Prisma["Prisma Client"]
Routes --> Service["WhatsApp Service"]
Routes --> SecretBox["Secret Box"]
Service --> Meta["Meta Graph API"]
Service --> Prisma
SecretBox --> Crypto["Node Crypto"]
Prisma --> DB["PostgreSQL"]
```

**Diagram sources**
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)

**Section sources**
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)

## Performance Considerations
- Indexes:
  - Restaurant backend indexes conversations by last_message_at and status; messages by conversation_id and created_at; templates by name+language; campaigns by status.
  - Standalone product uses multiple indexes for inbox queries, analytics windows, job queues, and conversation routing.
- Denormalization:
  - Conversations keep last_message_at and unread_count to avoid expensive aggregates.
  - Campaigns store sent/delivered/failed/skipped counts written only by the runner.
- Retention and pruning:
  - Webhook attempts are pruned after seven days.
  - Analytics snapshots respect Meta's retention limits and re-sync gaps.
- Concurrency:
  - Campaign recipients use claimedAt to allow safe retries.
  - Knowledge sources use lease tokens to prevent duplicate indexing.
- **Encryption overhead**: AES-256-GCM encryption/decryption is performed only when needed (webhook signature verification), minimizing performance impact on regular operations.
- **Connection caching**: Last check timestamps prevent excessive Meta API calls during page loads.

## Security Enhancements

### Meta App Secret Encryption System

**Updated** Added comprehensive encryption system for sensitive credentials with connection verification

The WhatsApp automation module now implements robust encryption for Meta App Secrets using AES-256-GCM envelope encryption. This enhancement addresses critical security concerns around credential storage and transmission, along with enhanced connection verification capabilities.

#### Encryption Format
App secrets are stored in the following format: `v1.<iv>.<tag>.<ciphertext>`
- **Version**: `v1` - identifies the encryption scheme version
- **IV**: Initialization vector (12 bytes, base64url encoded)
- **Tag**: Authentication tag (base64url encoded) 
- **Ciphertext**: Encrypted secret data (base64url encoded)

#### Security Features
- **Authenticated Encryption**: AES-256-GCM provides both confidentiality and integrity
- **Tamper Detection**: Corrupted or modified ciphertexts fail decryption rather than producing garbage
- **Key Rotation Support**: Changing the encryption key invalidates all stored secrets (intended failure mode)
- **Environment-Based Keys**: Encryption key derived from `WHATSAPP_ENCRYPTION_KEY` environment variable
- **Lazy Key Loading**: Encryption key is derived lazily and cached per value to avoid startup failures

#### Implementation Details
- **Storage**: Only encrypted ciphertext is stored in `app_secret_cipher` column
- **Retrieval**: Secrets are decrypted on-demand during webhook signature verification
- **Validation**: Input validation ensures Meta App IDs are numeric (6-32 digits) and secrets are 32 hex characters
- **Error Handling**: Specific error codes distinguish between missing keys, malformed data, and decryption failures

```mermaid
flowchart TD
A[Meta App Secret Input] --> B[Validate Format]
B --> C{Valid?}
C --> |No| D[Return Validation Error]
C --> |Yes| E[Encrypt with AES-256-GCM]
E --> F[Generate IV & Tag]
F --> G[Create v1.iv.tag.ciphertext]
G --> H[Store in Database]
H --> I[Webhook Signature Verification]
I --> J[Decrypt on Demand]
J --> K[Verify Signature]
K --> L[Process Webhook]
```

**Diagram sources**
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)

#### Migration Strategy
The migration `20261205120000_whatsapp_app_secret` adds new columns as nullable, ensuring backward compatibility:
- Existing accounts continue to work without modification
- No existing credentials are touched or migrated automatically
- New accounts can immediately benefit from encrypted storage
- Gradual adoption allows operators to update secrets at their convenience

**Section sources**
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql](file://biryanibox-backend/prisma/migrations/20261205120000_whatsapp_app_secret/migration.sql)

## Migration Strategy

### Additive Schema Changes with Dual-Read Support

**Updated** Enhanced migration strategy for connection verification and security improvements

The latest migration `20261213090000_whatsapp_connect_verification` implements additive schema changes with dual-read support and eventual plaintext drop preparation:

#### New Columns Added
- `graph_version`: Pins the Graph API version per connection (default 'v23.0')
- `access_token_cipher`: AES-256-GCM sealed access token
- `verify_token_cipher`: AES-256-GCM sealed verify token  
- `webhook_verified_at`: Timestamp from Meta's GET handshake
- `last_event_at`: Delivery proof timestamp
- `event_count`: Counter for processed events
- `last_check_at`: Cache marker for live re-checks
- `token_expires_at`: When stored business token lapses
- `failure_reason`: Diagnostic information for failed connections

#### Migration Characteristics
- All new columns are nullable except `graph_version` and `event_count`
- Running API continues working through deployment
- Plaintext columns remain for backward compatibility
- Service reads cipher columns first, falls back to plaintext
- Rows connected before migration keep sending until reconnected or backfilled

#### Standalone Product Migration History
The standalone product has undergone extensive migration evolution:
- **Conversation Agents** (`0017`): One agent owns one conversation with proper ownership semantics
- **Agent Routing** (`0018`): Multiple agents per number with intelligent routing based on descriptions
- **Tenancy Governance** (`0019`): Phone number uniqueness enforcement and workspace invitations
- **Message Soft Delete** (`0020`): Local-only message hiding with audit trail
- **Knowledge Fidelity** (`0022`): Enhanced knowledge source tracking and integrity
- **Knowledge Lease Tokens** (`0023`): Concurrent indexing prevention with lease mechanism
- **Bot Flows** (`0025`): Automated workflow definitions and execution
- **Role Access** (`0026`): Granular module permissions per workspace role
- **CRM Lead Routing** (`0027`): Intelligent lead distribution and assignment
- **Coexistence Sync** (`0028`): Multi-source data synchronization
- **Soft Disconnect** (`0029`): Graceful disconnection with credential erasure
- **Lead Alerts** (`0030-0032`): Comprehensive alerting system with delivery tracking
- **Instagram Channel** (`0033`): Instagram integration alongside WhatsApp
- **Reply Mode** (`0034`): TEST/LIVE mode control for automated responses
- **Agent Model** (`0035`): Enhanced agent configuration and behavior

#### Proposal for Column Cleanup
Proposal `0024` suggests dropping unused model, prompt, and token columns from Agent, KnowledgeSource, KnowledgeChunk, and AgentRun models to reduce database footprint and eliminate dead weight.

**Section sources**
- [biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql](file://biryanibox-backend/prisma/migrations/20261213090000_whatsapp_connect_verification/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0018_agent_routing/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0018_agent_routing/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql)
- [whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql)
- [whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/README.md](file://whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/README.md)

## Troubleshooting Guide
Common issues and where to look:
- Webhook handshake failures:
  - Verify token mismatch or missing mode=subscribe.
  - Check account.verify_token and environment variable.
- Signature validation:
  - Ensure META_APP_SECRET is set and x-hub-signature-256 matches raw bytes.
  - **New**: Check that `app_secret_cipher` contains valid encrypted data and `WHATSAPP_ENCRYPTION_KEY` is properly configured.
- Delivery/read receipts not updating:
  - Confirm meta_id is stored on outbound messages and webhook payloads include statuses.
- AI assistant not responding:
  - Validate OPENAI_API_KEY or OPENROUTER_API_KEY; check provider detection and timeout behavior.
- Campaign send errors:
  - Ensure template exists and parameters match placeholders; check account connectivity.
- **Encryption Issues**:
  - **KEY_MISSING**: `WHATSAPP_ENCRYPTION_KEY` is missing or shorter than 32 characters
  - **MALFORMED**: Stored ciphertext has incorrect format (expected `v1.iv.tag.ciphertext`)
  - **UNDECRYPTABLE**: Encryption key rotation required - saved secrets cannot be opened with current key
  - **ENCRYPTION_KEY_MISSING**: Server lacks proper encryption configuration for storing new secrets
- **Connection Verification Issues**:
  - Check `graph_version` matches expected Meta API version
  - Verify `webhook_verified_at` is set for active connections
  - Review `failure_reason` for diagnostic information
  - Monitor `event_count` and `last_event_at` for activity tracking
- **Standalone Product Issues**:
  - Conversation ownership conflicts resolved by agent_id assignment
  - Workspace invitations validated by token_hash verification
  - Message soft deletes tracked by deleted_at timestamps
  - Knowledge indexing prevented by lease token mechanism

**Section sources**
- [biryanibox-backend/routes/whatsappAutomation.js](file://biryanibox-backend/routes/whatsappAutomation.js)
- [biryanibox-backend/services/whatsappService.js](file://biryanibox-backend/services/whatsappService.js)
- [biryanibox-backend/utils/secretBox.js](file://biryanibox-backend/utils/secretBox.js)

## Conclusion
The project implements two complementary WhatsApp data models with enhanced security and connection verification:
- A simple, single-workspace automation module in the restaurant backend for quick setup and basic automation, now featuring AES-256-GCM encrypted credential storage and comprehensive connection verification capabilities.
- A comprehensive, multi-tenant platform in the standalone product supporting inbox, templates, campaigns, analytics, AI agents, and CRM with extensive migration history covering conversation agents, agent routing, tenancy governance, message soft delete, knowledge fidelity, lease tokens, bot flows, role access, CRM lead routing, coexistence sync, soft disconnect, lead alerts, Instagram channel, reply mode, and agent model enhancements.

Both rely on Prisma schemas and migrations to define tables, constraints, and indexes. The restaurant backend integrates tightly with Meta's Cloud API and optional AI assistants, while the standalone product scales tenancy, security, and observability across channels and modules. The recent addition of encrypted Meta App Secret storage, connection verification columns, and comprehensive migration history significantly enhances the security posture and operational reliability of the WhatsApp automation systems, protecting sensitive credentials and providing robust connection management even in the event of infrastructure changes or credential rotations.