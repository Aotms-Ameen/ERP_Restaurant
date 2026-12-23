-- Shared state for horizontal scaling (SHARED_STATE_DRIVER=postgres).
--
-- shared_state holds short-lived counters (rate-limit windows, login/OTP
-- lockouts, AI usage limits, monthly AI spend) and named leases (background-job
-- leadership, campaign drains). Rows expire by `expires_at` and are ignored
-- once past it; there is no cleanup job that must run.
--
-- shared_events is the cross-instance hint log for the inbox SSE bus. Each
-- instance polls its channel cursor; anything older than an hour is deleted by
-- the poller itself.
--
-- Neither table is created by the memory driver, so applying this migration is
-- safe for single-instance deployments too.
CREATE TABLE IF NOT EXISTS "shared_state" (
  "key" TEXT NOT NULL,
  "value" JSONB NOT NULL,
  "expires_at" TIMESTAMPTZ(6) NOT NULL,
  CONSTRAINT "shared_state_pkey" PRIMARY KEY ("key")
);

CREATE INDEX IF NOT EXISTS "shared_state_expires_at_idx"
  ON "shared_state" ("expires_at");

CREATE TABLE IF NOT EXISTS "shared_events" (
  "id" BIGSERIAL NOT NULL,
  "channel" TEXT NOT NULL,
  "payload" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shared_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "shared_events_channel_id_idx"
  ON "shared_events" ("channel", "id");

CREATE INDEX IF NOT EXISTS "shared_events_created_at_idx"
  ON "shared_events" ("created_at");
