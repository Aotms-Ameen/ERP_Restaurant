-- Rider mobile app — Step 6 delivery request management.
-- Additive only: existing tables, columns and web Rider Hub flows stay intact.

-- 1) deliveries.expired_at — stamped once when a pending request passes its
--    expires_at, so auto-expiry is recorded and logged a single time.
ALTER TABLE "deliveries"
  ADD COLUMN "expired_at" TIMESTAMP(3);

CREATE INDEX "deliveries_status_expires_at_idx"
  ON "deliveries" ("status", "expires_at");

-- 2) delivery_skips — one row per rider per delivery holding the skip/reject
--    reason. `deliveries.rejected_by` remains the fast "do not offer again" flag.
CREATE TABLE "delivery_skips" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "delivery_id" TEXT NOT NULL,
  "rider_id"    TEXT NOT NULL,
  "reason"      VARCHAR(200),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "delivery_skips_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_skips_delivery_id_rider_id_key"
  ON "delivery_skips" ("delivery_id", "rider_id");

CREATE INDEX "delivery_skips_rider_id_created_at_idx"
  ON "delivery_skips" ("rider_id", "created_at");

ALTER TABLE "delivery_skips"
  ADD CONSTRAINT "delivery_skips_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_skips"
  ADD CONSTRAINT "delivery_skips_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
