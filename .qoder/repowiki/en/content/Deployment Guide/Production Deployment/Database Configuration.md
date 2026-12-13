# Database Configuration

<cite>
**Referenced Files in This Document**
- [schema.prisma](file://biryanibox-backend/prisma/schema.prisma)
- [prisma.js](file://biryanibox-backend/config/prisma.js)
- [package.json](file://biryanibox-backend/package.json)
- [seed.js](file://biryanibox-backend/utils/seed.js)
- [migration_lock.toml](file://biryanibox-backend/prisma/migrations/migration_lock.toml)
- [20261201052254_init_p1/migration.sql](file://biryanibox-backend/prisma/migrations/20261201052254_init_p1/migration.sql)
- [20261201053340_init_p4/migration.sql](file://biryanibox-backend/prisma/migrations/20261201053340_init_p4/migration.sql)
- [20261201055008_hex_ids_objectid_compatible/migration.sql](file://biryanibox-backend/prisma/migrations/20261201055008_hex_ids_objectid_compatible/migration.sql)
- [20261201061538_init_p5a/migration.sql](file://biryanibox-backend/prisma/migrations/20261201061538_init_p5a/migration.sql)
- [20261201075000_init_p5b/migration.sql](file://biryanibox-backend/prisma/migrations/20261201075000_init_p5b/migration.sql)
- [20261202082550_phase6_remaining_domains/migration.sql](file://biryanibox-backend/prisma/migrations/20261202082550_phase6_remaining_domains/migration.sql)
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

## Introduction
This document provides production-focused database configuration guidance for the Supabase PostgreSQL deployment used by the backend. It covers connection string setup, Prisma client lifecycle and connection pooling behavior, migration management, data seeding, indexing strategy, query optimization techniques, user access control considerations, monitoring recommendations, and troubleshooting steps for common connection and performance issues.

## Project Structure
The database layer is defined with Prisma and deployed to a PostgreSQL database managed by Supabase. The key files are:
- Prisma schema defining models, relations, indexes, and table mappings.
- A single-process Prisma client module that caches the client instance and configures logging.
- Migration history under prisma/migrations.
- Seed script for populating demo data.
- Package scripts for generating the client, running migrations, and starting the server.

```mermaid
graph TB
subgraph "Backend"
PJS["prisma.js<br/>PrismaClient singleton"]
SCH["schema.prisma<br/>Models, relations, indexes"]
MIG["migrations/*<br/>SQL migration history"]
SEED["seed.js<br/>Demo data population"]
PKG["package.json<br/>Scripts: db:migrate, db:deploy, seed"]
end
subgraph "Supabase"
PG["PostgreSQL"]
end
PJS --> SCH
SCH --> MIG
PKG --> PJS
PKG --> MIG
PKG --> SEED
PJS --> PG
SEED --> PG
```

**Diagram sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)
- [20261201052254_init_p1/migration.sql:1-78](file://biryanibox-backend/prisma/migrations/20261201052254_init_p1/migration.sql#L1-L78)

**Section sources**
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)

## Core Components
- Prisma datasource and client:
  - The datasource reads DATABASE_URL and DIRECT_URL from environment variables.
  - The client is created once per process and cached on globalThis to avoid pool leaks during development restarts.
  - Logging is limited to warn and error levels in both environments.
- Schema and migrations:
  - All models map to Postgres tables via @@map.
  - Indexes are declared inline in the schema and materialized through migrations.
  - Migrations are versioned SQL files committed under prisma/migrations.
- Seeding:
  - The seed script connects to the live database, clears selected tables, and inserts demo users, stations, menu items, ingredients, tiers, and tables.
  - It requires an explicit destructive guard before running.

**Section sources**
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [seed.js:19-35](file://biryanibox-backend/utils/seed.js#L19-L35)

## Architecture Overview
The backend uses Prisma Client as the sole database client. Connection strings come from environment variables. Migrations are applied declaratively via Prisma CLI commands. Data seeding is a separate script gated behind an environment flag.

```mermaid
sequenceDiagram
participant App as "Express Server"
participant Client as "PrismaClient (singleton)"
participant DB as "Supabase PostgreSQL"
App->>Client : Initialize (env vars)
Client->>DB : Connect using DATABASE_URL
Note over Client,DB : Pooling handled by Prisma/pg driver
App->>Client : Query / Mutation
Client->>DB : Execute SQL
DB-->>Client : Result
Client-->>App : Typed result
```

**Diagram sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)

## Detailed Component Analysis

### Connection String and Environment Setup
- Datasource fields:
  - provider: postgresql
  - url: env("DATABASE_URL")
  - directUrl: env("DIRECT_URL")
- Recommended environment variables:
  - DATABASE_URL: connection string for application runtime.
  - DIRECT_URL: connection string for Prisma operations such as migrations and Studio.
  - NODE_ENV: controls logging verbosity.
  - SEED_ALLOW_DESTRUCTIVE: required to run the destructive seed script.

Operational notes:
- Use a dedicated role and schema if possible; restrict privileges to only what the app needs.
- Prefer SSL-enabled connection strings when connecting from remote hosts.
- Keep secrets out of source control; use your platform’s secret store or environment manager.

**Section sources**
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)
- [seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)

### Prisma Client Lifecycle and Connection Pooling
- A single PrismaClient instance is created per process and cached on globalThis.
- In non-production, the instance is stored globally to survive hot reloads without leaking pools.
- Logging is configured to show only warnings and errors.

Implications:
- Do not create multiple PrismaClient instances per request; reuse the exported singleton.
- Ensure graceful shutdown to release connections.
- For horizontally scaled deployments, each process maintains its own pool sized by the underlying driver defaults. Tune at the database level if needed.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

### Prisma Schema Deployment and Migration Management
- Schema defines models, relations, indexes, and table names.
- Migrations are generated and committed as SQL under prisma/migrations.
- Production deployment uses the deploy command; development uses dev mode.

Recommended workflow:
- Generate migrations locally and review the SQL before committing.
- Apply migrations in CI/CD using the deploy command against the production database.
- Keep migration_lock.toml in version control to pin the provider.

```mermaid
flowchart TD
Start(["Start"]) --> Gen["Generate migration<br/>prisma migrate dev"]
Gen --> Review["Review migration SQL"]
Review --> Commit["Commit migration file"]
Commit --> Deploy["Deploy to production<br/>prisma migrate deploy"]
Deploy --> Verify["Verify schema and indexes"]
Verify --> End(["Done"])
```

**Diagram sources**
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)
- [migration_lock.toml:1-3](file://biryanibox-backend/prisma/migrations/migration_lock.toml#L1-L3)

**Section sources**
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [package.json:6-14](file://biryanibox-backend/package.json#L6-L14)
- [migration_lock.toml:1-3](file://biryanibox-backend/prisma/migrations/migration_lock.toml#L1-L3)

### Data Seeding Strategy for Production
- The seed script:
  - Requires SEED_ALLOW_DESTRUCTIVE=1 to run.
  - Connects to the live database.
  - Clears child tables first, then parent tables, respecting foreign keys.
  - Inserts demo users, kitchen stations, chef profiles, menu items, ingredients, loyalty tiers, and restaurant tables.
  - Prints login credentials for convenience.

Production guidance:
- Never run the default seed against production unless you intend to wipe and re-insert demo data.
- Create a separate, non-destructive seed for reference data (e.g., delivery pricing, loyalty tiers).
- Run seeds in a controlled maintenance window with backups taken beforehand.

**Section sources**
- [seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)
- [seed.js:19-35](file://biryanibox-backend/utils/seed.js#L19-L35)
- [seed.js:39-65](file://biryanibox-backend/utils/seed.js#L39-L65)
- [seed.js:67-98](file://biryanibox-backend/utils/seed.js#L67-L98)
- [seed.js:100-534](file://biryanibox-backend/utils/seed.js#L100-L534)
- [seed.js:536-581](file://biryanibox-backend/utils/seed.js#L536-L581)
- [seed.js:583-615](file://biryanibox-backend/utils/seed.js#L583-L615)
- [seed.js:616-647](file://biryanibox-backend/utils/seed.js#L616-L647)

### Security Best Practices
- Connection security:
  - Use SSL/TLS for DATABASE_URL and DIRECT_URL.
  - Restrict network access to trusted IPs or VPC peering where applicable.
- Access control:
  - Use a dedicated database role with minimal privileges.
  - Avoid granting superuser or DDL rights to the app role.
- Secrets management:
  - Store DATABASE_URL and DIRECT_URL in environment variables or secret managers.
  - Never commit .env files.
- Application-level protection:
  - Validate inputs and enforce roles at the API layer.
  - Use parameterized queries (Prisma does this automatically).

[No sources needed since this section provides general guidance]

### Backup Strategies
- Use Supabase-native backup options (point-in-time recovery, scheduled backups) where available.
- For critical workloads:
  - Schedule regular logical dumps (pg_dump) to object storage.
  - Test restore procedures periodically.
- Before any destructive operation (including seed), take a snapshot or backup.

[No sources needed since this section provides general guidance]

### Performance Optimization and Indexing Strategy
The schema already includes targeted indexes aligned with common queries. Highlights include:
- Composite and single-column indexes on frequently filtered columns such as status, customer_id, created_at, user_id, and category.
- Unique constraints on business keys like order_number, email, and code.
- Foreign keys with appropriate ON DELETE rules to preserve historical data where needed.

Key patterns observed:
- Orders: indexes on customer_id, status, created_at.
- Notifications: composite index on (user_id, is_read) and (user_id, created_at).
- Reviews: indexes on menu_item_id and is_featured.
- Feedbacks: indexes on created_at and category.
- Reservations: indexes on status and date.
- Restaurant tables: indexes on waiter_id and status.
- Chef assignments: composite index on (order_id, chef_id) and (chef_id, status).
- Shift logs: index on (user_id, status).
- Leaves: indexes on user_id and status.
- Announcements: index on is_active.
- Budget entries: indexes on date and entry_type.
- Waste logs: indexes on item_type and created_at.

Query optimization tips:
- Filter on indexed columns and avoid functions on indexed columns in WHERE clauses.
- Use pagination and limit clauses for large result sets.
- Prefer selective filters early to reduce row scans.
- Monitor slow queries and add composite indexes for frequent multi-column filters.

**Section sources**
- [schema.prisma:140-169](file://biryanibox-backend/prisma/schema.prisma#L140-L169)
- [schema.prisma:185-270](file://biryanibox-backend/prisma/schema.prisma#L185-L270)
- [schema.prisma:272-330](file://biryanibox-backend/prisma/schema.prisma#L272-L330)
- [schema.prisma:457-478](file://biryanibox-backend/prisma/schema.prisma#L457-L478)
- [schema.prisma:480-504](file://biryanibox-backend/prisma/schema.prisma#L480-L504)
- [schema.prisma:506-554](file://biryanibox-backend/prisma/schema.prisma#L506-L554)
- [schema.prisma:571-621](file://biryanibox-backend/prisma/schema.prisma#L571-L621)
- [schema.prisma:658-755](file://biryanibox-backend/prisma/schema.prisma#L658-L755)
- [schema.prisma:757-863](file://biryanibox-backend/prisma/schema.prisma#L757-L863)
- [schema.prisma:865-978](file://biryanibox-backend/prisma/schema.prisma#L865-L978)
- [schema.prisma:980-1048](file://biryanibox-backend/prisma/schema.prisma#L980-L1048)

### User Access Control and Roles
- The User model stores a role field used throughout the application.
- Relations define ownership and interactions across orders, deliveries, feedbacks, notifications, and more.
- Enforce role-based authorization at the API layer and validate permissions before mutations.

[No sources needed since this section provides general guidance]

### Database Monitoring
- Enable query logging at warning/error level in production.
- Track connection counts and pool utilization.
- Use database-level metrics (CPU, I/O, lock waits) and slow query logs.
- Set up alerts for connection failures and high latency.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)

## Dependency Analysis
Prisma depends on the PostgreSQL provider and the environment-provided connection strings. Migrations are locked to PostgreSQL.

```mermaid
graph LR
PRISMA["@prisma/client"]
PG_PROVIDER["PostgreSQL Provider"]
ENV["Environment Variables<br/>DATABASE_URL, DIRECT_URL"]
MIGLOCK["migration_lock.toml"]
PRISMA --> PG_PROVIDER
PRISMA --> ENV
MIGLOCK --> PG_PROVIDER
```

**Diagram sources**
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [migration_lock.toml:1-3](file://biryanibox-backend/prisma/migrations/migration_lock.toml#L1-L3)

**Section sources**
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [migration_lock.toml:1-3](file://biryanibox-backend/prisma/migrations/migration_lock.toml#L1-L3)

## Performance Considerations
- Connection pooling:
  - Reuse the singleton PrismaClient instance.
  - Tune pool size at the database level if necessary; avoid creating multiple clients per process.
- Indexing:
  - Add composite indexes for frequent multi-column filters.
  - Remove unused indexes to reduce write overhead.
- Queries:
  - Use selective filters, pagination, and projections to minimize payload size.
  - Avoid N+1 queries by leveraging Prisma relations efficiently.
- Migrations:
  - Keep migrations small and focused; test them on a staging copy first.
  - Use deploy in production to apply committed migrations deterministically.

[No sources needed since this section provides general guidance]

## Troubleshooting Guide
Common connection issues:
- Missing or invalid DATABASE_URL/DIRECT_URL:
  - Verify environment variables are set and contain valid connection strings.
  - Confirm SSL settings match the database requirements.
- Authentication failures:
  - Check username, password, host, port, and database name.
  - Ensure the role has access to the target schema.
- Pool exhaustion:
  - Ensure a single PrismaClient instance per process.
  - Monitor active connections and increase pool size or database max_connections if needed.
- Migration errors:
  - Ensure migration_lock.toml matches the provider.
  - Compare local schema with the production database state; roll back failed migrations safely.

Seeding pitfalls:
- The seed script wipes selected tables before inserting demo data.
- Always set SEED_ALLOW_DESTRUCTIVE=1 explicitly.
- Back up the database before running destructive seeds.

**Section sources**
- [prisma.js:1-13](file://biryanibox-backend/config/prisma.js#L1-L13)
- [schema.prisma:21-29](file://biryanibox-backend/prisma/schema.prisma#L21-L29)
- [migration_lock.toml:1-3](file://biryanibox-backend/prisma/migrations/migration_lock.toml#L1-L3)
- [seed.js:1-17](file://biryanibox-backend/utils/seed.js#L1-L17)

## Conclusion
This guide outlined how the backend connects to Supabase PostgreSQL via Prisma, how migrations and seeding operate, and how to optimize performance and secure the deployment. Follow the recommended workflows for connection setup, migration management, and seeding to maintain a reliable and performant production database.