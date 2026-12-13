# Database Integration & Prisma ORM

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://whatsappaotms/Backend/prisma/schema.prisma)
- [0017_conversation_agent/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql)
- [0018_agent_routing/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0018_agent_routing/migration.sql)
- [0019_tenancy_governance/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql)
- [0020_message_soft_delete/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql)
- [0022_knowledge_fidelity/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0022_knowledge_fidelity/migration.sql)
- [0025_bot_flows/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0025_bot_flows/migration.sql)
- [0026_role_access/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0026_role_access/migration.sql)
- [0027_crm_lead_routing/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql)
- [0028_coexistence_sync/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0028_coexistence_sync/migration.sql)
- [0029_soft_disconnect/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0029_soft_disconnect/migration.sql)
- [0030_lead_alerts/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0030_lead_alerts/migration.sql)
- [0033_instagram_channel/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0033_instagram_channel/migration.sql)
- [0034_reply_mode/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0034_reply_mode/migration.sql)
- [0035_agent_model/migration.sql](file://whatsappaotms/Backend/prisma/migrations/0035_agent_model/migration.sql)
- [0024_drop_model_and_token_columns/migration.sql](file://whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/migration.sql)
- [0024_drop_model_and_token_columns/rollback.sql](file://whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/rollback.sql)
</cite>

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
10. [Appendices](#appendices)

## Introduction
This document explains how the WhatsApp automation platform integrates with PostgreSQL using Prisma ORM. It covers client initialization, connection pooling, schema synchronization, migration strategy, data integrity constraints, query patterns, transaction handling, performance optimization, error handling, debugging SQL, seeding, testing strategies, and production deployment considerations. The guidance is grounded in the current Prisma schema and hand-written migrations that implement conversation ownership, agent routing, tenancy governance, soft deletes, knowledge fidelity, bot flows, role-based module access, CRM lead routing, coexistence sync, soft disconnect, lead alerts, Instagram channel support, reply mode, and the agent model.

## Project Structure
The database layer lives under the backend service:
- Prisma schema defines models, relations, indexes, and table mappings for control-plane and tenant data.
- A shared Prisma client module initializes a single process-wide client instance.
- Routes and services use Prisma for queries and transactions.
- Background jobs run periodic tasks against Postgres via Prisma.
- Migrations are hand-written SQL applied through `prisma migrate deploy`.

```mermaid
graph TB
subgraph "Backend Service"
Server["NestJS server<br/>src/main.ts"]
Routes["API routes and services"]
PrismaConfig["Prisma client singleton<br/>src/prisma/prisma.service.ts"]
Seed["Seed utility"]
end
subgraph "Database Layer"
Schema["Prisma schema<br/>prisma/schema.prisma"]
Migrations["Migration history<br/>prisma/migrations/*"]
Postgres["PostgreSQL"]
end
Server --> Routes
Routes --> PrismaConfig
PrismaConfig --> Schema
Schema --> Migrations
Migrations --> Postgres
Seed --> PrismaConfig
Routes --> Postgres
```

**Diagram sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

**Section sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

## Core Components
- Prisma client configuration:
  - Exports a single `PrismaClient` instance per Node process.
  - Uses environment variables for connection URLs.
  - Runtime traffic goes through the transaction pooler; migrations use the direct URL.
- Prisma schema:
  - Defines all domain models, relations, indexes, unique constraints, and table names.
  - Tenancy is enforced by scoping rows to `workspaceId`.
  - Channel identity is abstracted behind `ChannelAccount`, so conversations, agents, and messages point at one stable id regardless of channel.
- Migration history:
  - Organized by phase folders under `prisma/migrations`.
  - New migrations add conversation ownership, multi-agent routing, invitations, soft deletes, knowledge fidelity, bot flows, role access, CRM routing, coexistence sync, soft disconnect, lead alerts, Instagram channel, reply mode, and agent model defaults.
- Transaction usage:
  - Services compose multiple writes inside transactions where atomicity matters, such as inbox intake, campaign delivery, and CRM follow-up creation.
- Seeding:
  - Seed scripts populate demo users, workspaces, accounts, contacts, templates, campaigns, and agents safely behind explicit guards.

**Section sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)
- [schema.prisma:20-33](file://whatsappaotms/Backend/prisma/schema.prisma#L20-L33)
- [schema.prisma:80-139](file://whatsappaotms/Backend/prisma/schema.prisma#L80-L139)
- [schema.prisma:230-358](file://whatsappaotms/Backend/prisma/schema.prisma#L230-L358)
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)

## Architecture Overview
The backend uses NestJS to serve REST endpoints. All persistent state is stored in PostgreSQL. Prisma acts as the type-safe query builder and connection manager. Migrations evolve the schema over time. Background jobs periodically scan tables and send notifications or emails.

```mermaid
sequenceDiagram
participant Client as "HTTP Client"
participant Nest as "Nest App"
participant Route as "Inbox / CRM Route"
participant Prisma as "Prisma Client"
participant DB as "PostgreSQL"
Client->>Nest : POST /inbox/intake
Nest->>Route : Handle request
Route->>Prisma : $transaction(async tx => {...})
Prisma->>DB : Begin transaction
Route->>Prisma : tx.contact.upsert(...)
Prisma->>DB : INSERT OR UPDATE contacts
Route->>Prisma : tx.conversation.upsert(...)
Prisma->>DB : INSERT OR UPDATE conversations
Route->>Prisma : tx.message.create(...)
Prisma->>DB : INSERT messages
Route->>Prisma : tx.followUpTask.upsert(...)
Prisma->>DB : INSERT OR UPDATE follow_up_tasks
Prisma-->>Route : Inbox row created
Prisma->>DB : Commit transaction
Route-->>Nest : Response { conversation, message }
Nest-->>Client : 201 Created
```

**Diagram sources**
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)
- [0027_crm_lead_routing/migration.sql:31-71](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L31-L71)

## Detailed Component Analysis

### Prisma Client Initialization and Connection Pooling
- A single `PrismaClient` instance is created and cached on the global object in development to avoid leaking pools during hot reloads.
- Logging is configured to include warnings and errors.
- The datasource reads `SUPABASE_POSTGRES_URL` for runtime traffic and `DIRECT_URL` for migrations.

```mermaid
flowchart TD
Start(["Process start"]) --> LoadEnv["Load .env"]
LoadEnv --> InitClient["Create PrismaClient once"]
InitClient --> CacheDev{"NODE_ENV != 'production'?"}
CacheDev --> |Yes| StoreGlobal["Store prisma on globalThis"]
CacheDev --> |No| UseInstance["Use instance directly"]
StoreGlobal --> Ready(["Ready for requests"])
UseInstance --> Ready
```

**Diagram sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

**Section sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

### Schema Synchronization and Migration Strategy
- The schema declares all models, relations, and indexes.
- Migration folders represent phased migrations that evolved the schema from basic WhatsApp accounts to a multi-channel, multi-agent, multi-workspace system.
- Hand-written migrations are applied with `prisma migrate deploy`, never `migrate dev` or `db push`.
- Additive-only migrations preserve existing rows and defaults until readers depend on them.

Key schema characteristics:
- Primary keys are UUIDs generated at the database level.
- Tenancy is enforced by `workspaceId` on tenant rows.
- Channel identity is abstracted behind `ChannelAccount`; WhatsApp and Instagram share this parent.
- Foreign key cascades mirror historical behavior where appropriate.
- Indexes are added for frequent filters, sort columns, and dedupe rules.

```mermaid
erDiagram
USER ||--o{ WORKSPACE_MEMBER : "member_of"
USER ||--o{ WORKSPACE_INVITATION : "sent_by"
WORKSPACE ||--o{ WORKSPACE_ROLE_ACCESS : "role_module_toggle"
WORKSPACE ||--o{ WHATSAPP_ACCOUNT : "owns_number"
WORKSPACE ||--o{ CHANNEL_ACCOUNT : "owns_channel"
WORKSPACE ||--o{ CONTACT : "contacts"
WORKSPACE ||--o{ CONVERSATION : "threads"
WORKSPACE ||--o{ MESSAGE : "messages"
WORKSPACE ||--o{ MESSAGE_TEMPLATE : "templates"
WORKSPACE ||--o{ CAMPAIGN : "campaigns"
WORKSPACE ||--o{ AGENT : "agents"
WORKSPACE ||--o{ BOT_FLOW : "bot_flows"
WORKSPACE ||--o{ FOLLOW_UP_TASK : "tasks"
WORKSPACE ||--o{ CRM_SETTINGS : "crm_settings"
WORKSPACE ||--o{ LEAD_ALERT : "alerts"
CHANNEL_ACCOUNT ||--|| WHATSAPP_ACCOUNT : "identity"
CHANNEL_ACCOUNT ||--o{ INSTAGRAM_ACCOUNT : "identity"
CONVERSATION ||--o{ MESSAGE : "contains"
CONVERSATION ||--o{ INTERNAL_NOTE : "notes"
CONVERSATION ||--o{ FOLLOW_UP_TASK : "follow_up"
CONVERSATION ||--o{ LEAD_ALERT : "alerted"
AGENT ||--o{ CONVERSATION : "owns_thread"
AGENT ||--o{ BOT_FLOW : "has_flow"
MESSAGE ||--o{ CAMPAIGN_RECIPIENT : "delivered_to"
```

**Diagram sources**
- [schema.prisma:43-139](file://whatsappaotms/Backend/prisma/schema.prisma#L43-L139)
- [schema.prisma:147-228](file://whatsappaotms/Backend/prisma/schema.prisma#L147-L228)
- [schema.prisma:261-358](file://whatsappaotms/Backend/prisma/schema.prisma#L261-L358)
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)

**Section sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)
- [schema.prisma:43-139](file://whatsappaotms/Backend/prisma/schema.prisma#L43-L139)
- [schema.prisma:261-358](file://whatsappaotms/Backend/prisma/schema.prisma#L261-L358)
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)

### Data Integrity Constraints and Relationships
- Unique constraints:
  - User email uniqueness.
  - Workspace slug uniqueness.
  - Phone number identity uniqueness across workspaces.
  - Channel account identity uniqueness per channel.
  - Conversation identity uniqueness per account and contact.
  - Bot flow uniqueness per agent.
  - Follow-up task uniqueness for open tasks per conversation.
  - Knowledge source uniqueness per agent and checksum.
- Cascading deletes:
  - Workspace members, invitations, roles, accounts, contacts, conversations, messages, templates, campaigns, agents, bot flows, tasks, and alerts cascade with their workspace.
  - Agent deletion sets null on conversation ownership rather than deleting threads.
  - Message soft delete keeps rows for dedupe and analytics while hiding bubbles.
- Set-null semantics:
  - Assigned user, AI pause actor, and alert recipient set null when referenced users are deleted.

These rules intentionally preserve thread history, audit trails, and retry semantics while enforcing tenancy and channel identity.

**Section sources**
- [schema.prisma:43-139](file://whatsappaotms/Backend/prisma/schema.prisma#L43-L139)
- [schema.prisma:147-228](file://whatsappaotms/Backend/prisma/schema.prisma#L147-L228)
- [schema.prisma:261-358](file://whatsappaotms/Backend/prisma/schema.prisma#L261-L358)
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)
- [0017_conversation_agent/migration.sql:12-21](file://whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql#L12-L21)
- [0019_tenancy_governance/migration.sql:15-62](file://whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql#L15-L62)
- [0020_message_soft_delete/migration.sql:7-10](file://whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql#L7-L10)
- [0022_knowledge_fidelity/migration.sql:1-24](file://whatsappaotms/Backend/prisma/migrations/0022_knowledge_fidelity/migration.sql#L1-L24)
- [0025_bot_flows/migration.sql:20-52](file://whatsappaotms/Backend/prisma/migrations/0025_bot_flows/migration.sql#L20-L52)
- [0027_crm_lead_routing/migration.sql:31-89](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L31-L89)
- [0033_instagram_channel/migration.sql:17-146](file://whatsappaotms/Backend/prisma/migrations/0033_instagram_channel/migration.sql#L17-L146)

### Query Building Patterns
Common patterns observed in services:
- Filtering by status, dates, and roles using Prisma’s where clauses.
- Selecting only needed fields to reduce payload size.
- Using arrays and JSONB fields where legacy structures were embedded.
- Leveraging indexes defined in the schema for efficient lookups.
- Upserting contacts, conversations, and follow-up tasks to avoid duplicates.

Examples:
- Inbox intake upserts contacts and conversations before inserting messages.
- CRM routing assigns interest, score, reason, and an open follow-up task.
- Campaign runner updates recipient status and message delivery atomically.

**Section sources**
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)
- [0027_crm_lead_routing/migration.sql:20-71](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L20-L71)

### Transaction Handling
Transactions ensure atomicity across multiple writes:
- Inbox intake transaction:
  - Upserts contact.
  - Upserts conversation.
  - Inserts message.
  - Creates or finds open follow-up task.
- Campaign delivery transaction:
  - Claims recipient.
  - Sends message.
  - Updates recipient and message status.

```mermaid
flowchart TD
Start(["Inbox Intake Entry"]) --> UpsertContact["Upsert contact"]
UpsertContact --> UpsertConversation["Upsert conversation"]
UpsertConversation --> InsertMessage["Insert message"]
InsertMessage --> UpsertTask{"Open task exists?"}
UpsertTask --> |No| CreateTask["Create follow-up task"]
UpsertTask --> |Yes| KeepTask["Keep existing open task"]
CreateTask --> Commit["Commit transaction"]
KeepTask --> Commit
Commit --> Respond["Return conversation and message"]
Respond --> End(["Exit"])
```

**Diagram sources**
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)
- [0027_crm_lead_routing/migration.sql:31-71](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L31-L71)

**Section sources**
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)
- [0027_crm_lead_routing/migration.sql:31-71](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L31-L71)

### Performance Optimization Techniques
- Indexes:
  - Frequently filtered columns such as workspace id, last message timestamp, interest, assigned user, agent id, and campaign id are indexed.
  - Partial unique indexes enforce one open follow-up task per conversation.
- Selective projections:
  - Background jobs select minimal fields to reduce memory and network overhead.
- Efficient bulk operations:
  - `createMany` and `updateMany` minimize round-trips.
- Deterministic IDs:
  - UUID primary keys avoid casting issues and keep foreign keys stable during channel migration.
- Avoid unnecessary joins:
  - Embedded arrays in JSONB are used where no filtering is required, avoiding extra join tables.

**Section sources**
- [schema.prisma:137-139](file://whatsappaotms/Backend/prisma/schema.prisma#L137-L139)
- [schema.prisma:195-199](file://whatsappaotms/Backend/prisma/schema.prisma#L195-L199)
- [schema.prisma:464-467](file://whatsappaotms/Backend/prisma/schema.prisma#L464-L467)
- [schema.prisma:519-526](file://whatsappaotms/Backend/prisma/schema.prisma#L519-L526)
- [schema.prisma:587-593](file://whatsappaotms/Backend/prisma/schema.prisma#L587-L593)
- [0022_knowledge_fidelity/migration.sql:17-24](file://whatsappaotms/Backend/prisma/migrations/0022_knowledge_fidelity/migration.sql#L17-L24)
- [0027_crm_lead_routing/migration.sql:17-56](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L17-L56)

### Error Handling for Database Operations
- Global error handler normalizes common errors:
  - Cast errors map to 404.
  - Duplicate key errors map to 400 with field details.
  - Validation errors aggregate messages.
- Route-level checks:
  - Inbox and CRM handlers return 409 for race conditions when a resource is already claimed or an open task already exists.

```mermaid
flowchart TD
Request(["Incoming Request"]) --> TryBlock["Try route logic"]
TryBlock --> Success{"Success?"}
Success --> |Yes| Ok["Send success response"]
Success --> |No| CatchErr["Catch error"]
CatchErr --> Handler["Global error handler"]
Handler --> MapCode{"Error code/name"}
MapCode --> |CastError| NotFound["404 Resource not found"]
MapCode --> |Duplicate key| BadRequest["400 Field already exists"]
MapCode --> |ValidationError| BadRequestMsg["400 Validation message"]
MapCode --> |Other| Internal["500 Server error"]
NotFound --> End(["Response"])
BadRequest --> End
BadRequestMsg --> End
Internal --> End
```

**Diagram sources**
- [0027_crm_lead_routing/migration.sql:52-56](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L52-L56)

**Section sources**
- [0027_crm_lead_routing/migration.sql:52-56](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L52-L56)

### Debugging SQL Queries
- Prisma logs can be enabled to inspect generated SQL.
- The current configuration logs warnings and errors; enabling additional log levels helps diagnose slow or failing queries.
- When troubleshooting, correlate Prisma logs with database-side query plans and indexes.

[No sources needed since this section provides general guidance]

### Database Seeding
- The seed script requires an explicit environment flag to prevent accidental destructive runs.
- It connects to Postgres, clears dependent tables in correct order, and inserts demo users, workspaces, accounts, contacts, templates, campaigns, and agents.
- It assigns team roles and prints login credentials for convenience.

```mermaid
flowchart TD
Start(["Run seed"]) --> Guard{"SEED_ALLOW_DESTRUCTIVE == '1'?"}
Guard --> |No| Abort["Exit with warning"]
Guard --> |Yes| Connect["Connect to Postgres"]
Connect --> Clear["Delete child rows first"]
Clear --> InsertUsers["Insert users"]
InsertUsers --> InsertWorkspaces["Insert workspaces"]
InsertWorkspaces --> InsertAccounts["Insert channel accounts and WhatsApp accounts"]
InsertAccounts --> InsertContacts["Insert contacts"]
InsertContacts --> InsertTemplates["Insert templates"]
InsertTemplates --> InsertCampaigns["Insert campaigns"]
InsertCampaigns --> InsertAgents["Insert agents"]
InsertAgents --> AssignRoles["Assign workspace roles"]
AssignRoles --> Done(["Seed complete"])
```

**Diagram sources**
- [schema.prisma:43-139](file://whatsappaotms/Backend/prisma/schema.prisma#L43-L139)
- [schema.prisma:261-358](file://whatsappaotms/Backend/prisma/schema.prisma#L261-L358)
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)

**Section sources**
- [schema.prisma:43-139](file://whatsappaotms/Backend/prisma/schema.prisma#L43-L139)
- [schema.prisma:261-358](file://whatsappaotms/Backend/prisma/schema.prisma#L261-L358)
- [schema.prisma:440-593](file://whatsappaotms/Backend/prisma/schema.prisma#L440-L593)

### Testing Strategies
- Unit tests should mock Prisma calls for route handlers.
- Integration tests should spin up a test Postgres instance and apply migrations before running tests.
- Use the seed script in isolated test databases to populate deterministic data.
- Validate transactional behavior by asserting rollbacks on partial failures.

[No sources needed since this section provides general guidance]

### Production Deployment Considerations
- Ensure `SUPABASE_POSTGRES_URL` and `DIRECT_URL` are securely provided via environment variables.
- Keep Prisma client instantiation centralized to reuse connections.
- Enable appropriate logging levels in production.
- Run migrations as part of the deployment pipeline before starting the server.
- Monitor background jobs for failures and implement retries where necessary.
- Apply migrations with `prisma migrate deploy`, never `migrate dev` or `db push`.

[No sources needed since this section provides general guidance]

## Dependency Analysis
The backend depends on:
- NestJS for HTTP routing.
- Prisma for database access and type safety.
- Environment variables for configuration.
- Background jobs depend on Prisma and external notification/email services.

```mermaid
graph TB
Nest["NestJS server"]
Routes["Routes"]
Prisma["Prisma client"]
Schema["Schema"]
Jobs["Background jobs"]
Email["Email service"]
Nest --> Routes
Routes --> Prisma
Prisma --> Schema
Jobs --> Prisma
Jobs --> Email
```

**Diagram sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

**Section sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

## Performance Considerations
- Prefer indexed columns in where clauses and sorting.
- Use selective projections to limit returned fields.
- Batch writes with `createMany` and `updateMany`.
- Keep transactions small and focused on related writes.
- Avoid unnecessary joins; use JSONB for embedded data that is not frequently filtered.
- Rely on partial unique indexes for dedupe rules such as one open follow-up task per conversation.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
- If requests fail with “Resource not found,” check cast errors and missing records.
- If duplicate key errors occur, verify unique constraints and input validation.
- For inbox races, expect 409 when a resource is already claimed or an open task already exists.
- For slow queries, enable Prisma logs and review indexes.
- For background job issues, check logs and ensure Prisma is connected before scheduling.
- For channel connectivity issues, verify `channel_accounts` parent rows exist and `whatsapp_accounts` children reference them.

**Section sources**
- [0027_crm_lead_routing/migration.sql:52-56](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L52-L56)
- [0033_instagram_channel/migration.sql:112-146](file://whatsappaotms/Backend/prisma/migrations/0033_instagram_channel/migration.sql#L112-L146)

## Conclusion
The backend uses Prisma to provide a robust, type-safe interface to PostgreSQL. The schema enforces data integrity while preserving compatibility with legacy behavior. Transactions protect critical business operations, and indexes support efficient queries. Seeding and background jobs demonstrate practical usage patterns. Following the guidance here will help maintain correctness, performance, and reliability as the system evolves.

## Appendices

### Prisma Client Configuration Reference
- Single instance per process.
- Logs warnings and errors.
- Reads connection URLs from environment variables.
- Runtime traffic uses the transaction pooler; migrations use the direct URL.

**Section sources**
- [schema.prisma:7-18](file://whatsappaotms/Backend/prisma/schema.prisma#L7-L18)

### Migration History Reference
- Phased migration folders reflect incremental schema changes.
- Each folder contains hand-written SQL generated for that phase.
- New migrations cover conversation ownership, agent routing, tenancy governance, soft deletes, knowledge fidelity, bot flows, role access, CRM routing, coexistence sync, soft disconnect, lead alerts, Instagram channel, reply mode, and agent model defaults.

**Section sources**
- [0017_conversation_agent/migration.sql:1-21](file://whatsappaotms/Backend/prisma/migrations/0017_conversation_agent/migration.sql#L1-L21)
- [0018_agent_routing/migration.sql:1-13](file://whatsappaotms/Backend/prisma/migrations/0018_agent_routing/migration.sql#L1-L13)
- [0019_tenancy_governance/migration.sql:1-62](file://whatsappaotms/Backend/prisma/migrations/0019_tenancy_governance/migration.sql#L1-L62)
- [0020_message_soft_delete/migration.sql:1-10](file://whatsappaotms/Backend/prisma/migrations/0020_message_soft_delete/migration.sql#L1-L10)
- [0022_knowledge_fidelity/migration.sql:1-24](file://whatsappaotms/Backend/prisma/migrations/0022_knowledge_fidelity/migration.sql#L1-L24)
- [0025_bot_flows/migration.sql:1-52](file://whatsappaotms/Backend/prisma/migrations/0025_bot_flows/migration.sql#L1-L52)
- [0026_role_access/migration.sql:1-27](file://whatsappaotms/Backend/prisma/migrations/0026_role_access/migration.sql#L1-L27)
- [0027_crm_lead_routing/migration.sql:1-89](file://whatsappaotms/Backend/prisma/migrations/0027_crm_lead_routing/migration.sql#L1-L89)
- [0028_coexistence_sync/migration.sql:1-24](file://whatsappaotms/Backend/prisma/migrations/0028_coexistence_sync/migration.sql#L1-L24)
- [0029_soft_disconnect/migration.sql:1-23](file://whatsappaotms/Backend/prisma/migrations/0029_soft_disconnect/migration.sql#L1-L23)
- [0030_lead_alerts/migration.sql:1-58](file://whatsappaotms/Backend/prisma/migrations/0030_lead_alerts/migration.sql#L1-L58)
- [0033_instagram_channel/migration.sql:1-146](file://whatsappaotms/Backend/prisma/migrations/0033_instagram_channel/migration.sql#L1-L146)
- [0034_reply_mode/migration.sql:1-19](file://whatsappaotms/Backend/prisma/migrations/0034_reply_mode/migration.sql#L1-L19)
- [0035_agent_model/migration.sql:1-19](file://whatsappaotms/Backend/prisma/migrations/0035_agent_model/migration.sql#L1-L19)

### Proposal Reference: Dropping Model and Token Columns
- The proposal removes unused model, temperature, system prompt, embedding, and token accounting columns.
- It includes a rollback file that restores columns with safe defaults.
- It does not drop the vector extension, because that is a server-wide decision.

**Section sources**
- [0024_drop_model_and_token_columns/migration.sql:1-44](file://whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/migration.sql#L1-L44)
- [0024_drop_model_and_token_columns/rollback.sql:1-36](file://whatsappaotms/Backend/prisma/proposals/0024_drop_model_and_token_columns/rollback.sql#L1-L36)