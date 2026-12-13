---
kind: external_dependency
name: Supabase (PostgreSQL + Auth) — hosted Postgres and optional Auth backend
slug: supabase
category: external_dependency
category_hints:
    - vendor_identity
    - client_constraint
scope:
    - '**'
---

Supabase is the hosted PostgreSQL provider for this project. The backend connects via Prisma using `DATABASE_URL` (pooler, port 6543) and `DIRECT_URL` (direct PG, port 5432), both pointing at a Supabase instance (`*.supabase.co`). The `.env` also carries `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, and `SUPABASE_JWKS_URL`, indicating Supabase Auth/JWT verification is wired in alongside the raw Postgres connection.

- Role: primary data store (Postgres) plus optional Auth/JWKs endpoint for JWT verification.
- Integration points: `config/supabase.js` (empty placeholder), `config/prisma.js`, `.env` variables `SUPABASE_*`, `DATABASE_URL`, `DIRECT_URL`.
- Client constraint: the pooler URL targets AWS `ap-northeast-2`; direct connections go through port 5432 while Prisma uses the pooler on 6543. Verify exact connection strings and JWKS endpoint against official Supabase docs before changing regions or keys.