# Scaling Runbook — Load Balancing, Horizontal & Vertical Scaling

This runbook covers the three scaling items from the launch checklist:

| Item | Status | Where |
| --- | --- | --- |
| Horizontal scaling | Code ready — **operator action required** (apply migration + set env) | `biryanibox-backend/utils/sharedState.js`, `utils/jobLease.js`, `prisma/migrations/20261223180000_shared_state` |
| Load balancing | Code ready — **operator action required** (Render health-check / instance settings) | `biryanibox-backend/server.js` (`/api/health`, `/api/ready`, graceful shutdown, `TRUST_PROXY_HOPS`) |
| Vertical scaling | Tooling ready — **operator action required** (run benchmark, resize plan) | `biryanibox-backend/config/prisma.js`, `biryanibox-backend/scripts/loadtest.js` |

The backend is still a single Express service. Load balancing here means running
**more than one identical instance** of that service behind Render's proxy, with
no sticky sessions, health/readiness probes, and graceful shutdown. Vertical
scaling means sizing the instance/pool from measured load-test numbers instead
of guessing.

---

## 1. What is shared between instances

With `SHARED_STATE_DRIVER=postgres`, these previously in-memory behaviours become
fleet-wide (stored in the two new tables from migration `20261223180000_shared_state`):

| Behaviour | Module | Shared key(s) | Failure mode if the store errors |
| --- | --- | --- | --- |
| API rate limiting (mutating requests) | `middleware/rateLimit.js` | `rl:<name>:<client>:<windowStart>` | **Fail open** (request allowed, error logged once per name) |
| Login lockout (8 failures / 15 min) | `utils/loginAttempts.js` | `login:attempts:<email>`, `login:lock:<email>` | Falls back to a process-local `Map` |
| OTP lockout (5 failures / 15 min) | `utils/otpAttempts.js` | `otp:attempts:<email>`, `otp:lock:<email>` | Falls back to a process-local `Map` |
| AI usage limits (daily, per-user, per-session, per-minute, monthly spend cap) | `utils/aiUsage.js` | `ai:day:<YYYY-MM-DD>`, `ai:user:<day>:<user>`, `ai:session:<day>:<session>`, `ai:minute:<user>:<minute>`, `ai:month:<YYYY-MM>:cost_micros` | **Fail closed** (`reason: storage-unavailable`) to protect provider spend |
| Inbox SSE change notifications | `utils/inboxBus.js` | channel `inbox:change` in `shared_events` | Local delivery still works; errors logged |
| Background job deduplication (WhatsApp receipt sweep, catering reminders, reservation auto-reserve, WA campaign scheduler/stale sweep, campaign drains) | `utils/jobLease.js`, `server.js`, `services/whatsappCampaignRunner.js` | `job:<name>` leases | Tick is skipped (next tick retries) |

Things that stay per-process on purpose:

- The detailed AI usage report (`usageReport()`) shows `report_scope: "instance"`
  and `state_driver`; enforcement counters are shared, breakdowns are local.
- Request-local state (in-flight GET dedupe, multer uploads, response caches) is
  inherently per request and needs no sharing.

With the default `SHARED_STATE_DRIVER=memory` (used by the test suite and local
dev), everything behaves exactly as a single instance. In `NODE_ENV=production`
the server logs a warning at boot telling you the memory driver is active.

The Inbox SSE bus fan-out uses polling of `shared_events` every
`SHARED_EVENTS_POLL_MS` (default 1000 ms) instead of Postgres `LISTEN/NOTIFY`
because the app connects through Supabase's PgBouncer transaction pooler (port
6543), which does not support session-level `LISTEN`. That adds up to ~1 s of
cross-instance notification latency (local instance still delivers immediately).

---

## 2. Enable shared state (one-time operator step)

1. Apply the migration to the database:

   ```powershell
   cd biryanibox-backend
   npx prisma migrate deploy
   ```

   This creates `shared_state` and `shared_events`. Until it is applied,
   `/api/ready` with `SHARED_STATE_DRIVER=postgres` returns **503** because the
   readiness probe checks that `shared_state` is reachable.

2. Add these Render environment variables to the backend service:

   | Variable | Value | Notes |
   | --- | --- | --- |
   | `SHARED_STATE_DRIVER` | `postgres` | Required before scaling beyond one instance |
   | `PRISMA_CONNECTION_LIMIT` | e.g. `8` | Optional; see §5 pool sizing |
   | `PRISMA_POOL_TIMEOUT` | `10` | Optional; seconds to wait for a pooled connection |
   | `TRUST_PROXY_HOPS` | `1` | Matches Render's single proxy hop; must be correct for per-IP rate limiting to use `X-Forwarded-For` |
   | `SHUTDOWN_TIMEOUT_MS` | `10000` | Max drain time before a forced exit on SIGTERM |

   Note: `config/prisma.js` only appends `connection_limit` / `pool_timeout`
   when the `DATABASE_URL` does not already contain them; a value hard-coded in
   the URL wins.

3. Verify on a single instance before scaling out:

   ```powershell
   Invoke-RestMethod https://<backend-host>/api/health
   Invoke-RestMethod https://<backend-host>/api/ready
   ```

   Expected: `/api/health` has `instance`, `memory_rss_mb`, `shared_state: "postgres"`,
   `database: "up"`; `/api/ready` returns `200` with
   `checks.database: true`, `checks.shared_state: true`,
   `shared_state_driver: "postgres"`.

---

## 3. Load balancing (Render)

No app-level sticky sessions are required: API auth uses JWTs, and SSE clients
can connect to any instance because `inboxBus` is shared through Postgres.

Recommended Render settings for the backend web service:

- **Health check path:** `/api/health` (liveness — process + DB). Use `/api/ready`
  as the deploy/readiness gate if you configure one; it additionally checks the
  shared-state table, so a half-migrated deploy is not marked ready.
- **Autoscaling / instance count:** set the minimum to `2` only **after** §2 is
  done and verified. `instance` in `/api/health` lets you confirm traffic is
  spread across processes.
- **Max connection drain / termination grace:** at least `SHUTDOWN_TIMEOUT_MS`
  (10 s default). On `SIGTERM`/`SIGINT` the app:
  1. marks itself draining (`shuttingDown = true`) and answers new requests with
     `503` + `Connection: close` ("Server is restarting, please retry shortly"),
     so the proxy stops routing to it;
  2. closes SSE streams (`inboxBus.closeAll()`);
  3. calls `server.close()` + `server.closeIdleConnections()` and waits for
     in-flight requests;
  4. disconnects Prisma and exits `0`; a forced exit fires after
     `SHUTDOWN_TIMEOUT_MS`.
- **Proxy hops:** keep `TRUST_PROXY_HOPS=1` unless you add another proxy/CDN in
  front; the rate limiter prefers `CF-Connecting-IP` then Express `req.ip`
  (computed with `trust proxy`).
- **Frontend:** `biryanibox-frontend` is a static SPA on Vercel — Vercel already
  handles load balancing/CDN for it; nothing to configure in this repo.

Scaling out procedure:

1. Finish §2 (migration applied, env vars set, single instance healthy on
   `/api/ready`).
2. Raise the Render instance count / autoscaling min to `2+`.
3. Confirm via repeated `GET /api/health` that more than one `instance` value
   appears (render's LB will rotate).
4. Exercise the shared paths once:
   - Trip a rate limit (e.g. > 30 POSTs/min to a limited endpoint) and confirm
     the 429 persists when the next request lands on another instance.
   - Trigger a WhatsApp/inbox change and confirm the SSE event is seen.
   - Check logs: startup lines should show `[SharedState] driver: postgres` and
     job lines should not show duplicate sweeps firing on all instances at the
     same moment (leases are held in `shared_state`).

---

## 4. Vertical scaling

### 4.1 Connection pool sizing

Every instance opens its own Prisma pool. Supabase's pooler has a per-plan
connection budget that all instances share.

Use `instances × PRISMA_CONNECTION_LIMIT ≤ pooler budget`, leaving headroom for
migrations and the dashboard. Starting points:

| Instances | Suggested `PRISMA_CONNECTION_LIMIT` | Suggested `PRISMA_POOL_TIMEOUT` |
| --- | --- | --- |
| 1 | 10 (Prisma default) | 10 s |
| 2 | 8 | 10 s |
| 3–4 | 5–6 | 10 s |
| 5+ | 4 | 10 s, and consider a larger Supabase compute add-on |

`PRISMA_POOL_TIMEOUT` bounds how long a request waits for a free connection;
raise it only if you see pool timeouts under burst load, and prefer raising the
pooler budget or the instance size if latency degrades.

### 4.2 Load test tooling

`biryanibox-backend/scripts/loadtest.js` is a dependency-free Node load
generator (Node 18+ built-in `fetch`):

```powershell
cd biryanibox-backend

# Local / staging against a read endpoint
npm run loadtest -- --url https://<staging-host> --path /api/health --concurrency 20 --duration 30 --warmup 5

# Example authenticated read (add headers as needed)
npm run loadtest -- --url https://<staging-host> --path /api/menu --header "Authorization: Bearer <token>" --concurrency 50 --duration 60 --json
```

Flags: `--url`, `--path`, `--method`, `--header "K: V"` (repeatable),
`--concurrency`, `--duration` (s), `--warmup` (s), `--timeout` (ms), `--json`.

Output reports requests, RPS, network errors, non-2xx rate, status histogram and
latency p50/p95/p99/max.

Important notes when interpreting results:

- Use `GET` endpoints for capacity tests. Mutating (`POST`/`PUT`/`PATCH`/`DELETE`)
  endpoints are intentionally rate limited; a `429` there means the limiter is
  working, not that the server is failing.
- `/api/health` includes a `SELECT 1` to the database, so its latency reflects
  DB round-trip time (from this repo's smoke run through the Supabase pooler it
  was ~650 ms p50 for `/api/health`). Use `/` (static JSON response, no DB) to
  measure pure Node/Express overhead, and pick an actual menu/orders read
  endpoint for a realistic business-path benchmark.
- Only load-test against **staging** or a separate test deployment, and only
  with a data set / token you are allowed to hit. Avoid running write-path
  tests against production data.

### 4.3 Benchmark procedure

1. Run the same loadtest command (same endpoint, concurrency, duration) before
   and after a change (plan resize, pool env change, code change).
2. Record: `rps`, `latency_ms.p95`, `latency_ms.p99`, `error_rate_pct`, and the
   `/api/health` `memory_rss_mb` during the run.
3. Decide on the plan with the numbers:
   - p95 near target and CPU/memory below ~70% → current plan is sufficient.
   - p95 growing with concurrency while CPU/memory is low and DB latency is flat
     → check pool timeouts / `PRISMA_CONNECTION_LIMIT` and DB plan.
   - memory climbing toward the instance limit → move up one plan step (vertical)
     or add an instance (horizontal, after §2–§3).
4. Re-run after resizing to confirm the improvement, and save the JSON output
   (`--json`) alongside the plan change for reference.

Render plan sizing itself is set in the Render dashboard (Instance Type) or
`render.yaml` if you use one; this repo does not contain a `render.yaml`, so the
plan change is a dashboard action. Vercel's frontend plan is likewise a
dashboard setting (static site — plan mainly affects bandwidth/build minutes,
not API capacity).

---

## 5. Rollout order

1. Deploy this code (works unchanged with the memory driver on one instance).
2. Run `npx prisma migrate deploy` in `biryanibox-backend`.
3. Set `SHARED_STATE_DRIVER=postgres` (+ `TRUST_PROXY_HOPS`, optional pool vars,
   `SHUTDOWN_TIMEOUT_MS`) on the backend service and redeploy.
4. Verify `/api/ready` is `200` and `/api/health` shows `shared_state: "postgres"`.
5. Scale the backend to 2+ instances; verify multiple `instance` values and no
   duplicate job runs / split limits.
6. Run the loadtest against staging, pick the instance type / pool size from the
   §4.3 numbers, resize the Render plan, and re-run to confirm.

## 6. Rollback

- To go back to a single instance quickly, set `SHARED_STATE_DRIVER=memory`
  (or remove it) and scale Render back to 1 instance. The two tables can remain;
  they are additive and unused by the memory driver.
- Do not scale back up to multiple instances while the memory driver is active:
  rate limits, lockouts, AI counters and inbox SSE fan-out would again be split
  per process. The boot warning in production is the signal for this.
- The migration is additive (`CREATE TABLE IF NOT EXISTS`) and does not modify
  existing tables, so reverting the deploy without dropping the tables is safe.

## 7. Verification status (what was actually tested)

- Backend test suite: **64 tests pass** (`npm test`), including 13 new tests in
  `tests/scaling.test.js` covering shared counters + TTL, leases (exclusive /
  renew / release / expiry), `withLease` / `runScheduled`, pub/sub, inboxBus SSE
  frames, rate-limit middleware, OTP/login lockouts, and AI limits reading a
  shared counter written externally.
- Local smoke run of the real server (memory driver, `NODE_ENV=production`):
  `GET /` 200, `/api/health` 200 (`database: up`, `instance`, `memory_rss_mb`,
  `shared_state: memory`), `/api/ready` 200 (`checks.database=true`,
  `checks.shared_state=true`), unknown route 404 JSON.
- `scripts/loadtest.js` executed against the in-process server:
  `GET /api/health`, concurrency 5, 3 s, 25 requests, 0 errors, all 200s,
  p50 ≈ 649 ms / p95 ≈ 689 ms (dominated by the remote Supabase round trip).
- Prisma schema validated and client regenerated (`npx prisma validate`,
  `npx prisma generate`).
- **Not verified here:** the Postgres shared-state driver's SQL was not run
  against a live database because migration `20261223180000_shared_state` has
  not been applied to the production Supabase database yet (`npx prisma migrate
  status` shows it pending). Apply it (§2) and verify `/api/ready` before
  scaling out. Render/Vercel plan and instance-count changes are dashboard
  actions outside this repository.
