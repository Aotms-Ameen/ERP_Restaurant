-- Rider mobile app — Step 3 backend foundation.
-- Additive only: every existing table, column and flow on the web ERP is
-- untouched. Applied with `npx prisma migrate deploy` against Supabase.

-- 1) rider_profiles — one row per rider with the app-registration extras that
--    do not already live on users (licence, vehicle registration, documents,
--    availability, approval status mirror).
CREATE TABLE "rider_profiles" (
  "id"                          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "user_id"                     TEXT NOT NULL,
  "vehicle_registration_number" VARCHAR(30),
  "vehicle_model"               VARCHAR(80),
  "licence_number"              VARCHAR(40),
  "licence_expiry"              TIMESTAMP(3),
  "profile_photo_url"           VARCHAR(500),
  "licence_document_url"        VARCHAR(500),
  "id_document_url"             VARCHAR(500),
  "rc_document_url"             VARCHAR(500),
  "bank_account_holder"         VARCHAR(100),
  "bank_name"                   VARCHAR(100),
  "upi_id"                      VARCHAR(100),
  "is_online"                   BOOLEAN NOT NULL DEFAULT false,
  "last_online_at"              TIMESTAMP(3),
  "status"                      VARCHAR(20) NOT NULL DEFAULT 'pending',
  "review_note"                 VARCHAR(300),
  "total_distance_km"           DOUBLE PRECISION NOT NULL DEFAULT 0,
  "created_at"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "rider_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rider_profiles_user_id_key" ON "rider_profiles" ("user_id");

ALTER TABLE "rider_profiles"
  ADD CONSTRAINT "rider_profiles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2) deliveries — request expiry, prompt sub-state timestamps, pickup /
--    delivery OTPs (plain codes never returned to the rider app), failure
--    fields and the incentive column for later earnings breakdowns.
ALTER TABLE "deliveries"
  ADD COLUMN "expires_at"               TIMESTAMP(3),
  ADD COLUMN "reached_restaurant_at"    TIMESTAMP(3),
  ADD COLUMN "reached_customer_at"      TIMESTAMP(3),
  ADD COLUMN "pickup_otp"               VARCHAR(10),
  ADD COLUMN "pickup_otp_expires"       TIMESTAMP(3),
  ADD COLUMN "pickup_otp_verified_at"   TIMESTAMP(3),
  ADD COLUMN "delivery_otp"             VARCHAR(10),
  ADD COLUMN "delivery_otp_expires"     TIMESTAMP(3),
  ADD COLUMN "delivery_otp_verified_at" TIMESTAMP(3),
  ADD COLUMN "failure_reason"           VARCHAR(200),
  ADD COLUMN "proof_of_delivery_url"    VARCHAR(500),
  ADD COLUMN "incentive"                DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 3) delivery_status_history — one row per status transition / counter dispatch.
CREATE TABLE "delivery_status_history" (
  "id"              TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "delivery_id"     TEXT NOT NULL,
  "previous_status" TEXT,
  "new_status"      TEXT NOT NULL,
  "rider_id"        TEXT,
  "lat"             DOUBLE PRECISION,
  "lng"             DOUBLE PRECISION,
  "remarks"         VARCHAR(300),
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "delivery_status_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "delivery_status_history_delivery_id_created_at_idx"
  ON "delivery_status_history" ("delivery_id", "created_at");

ALTER TABLE "delivery_status_history"
  ADD CONSTRAINT "delivery_status_history_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_status_history"
  ADD CONSTRAINT "delivery_status_history_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4) delivery_issues — problems reported by a rider at pickup or delivery.
CREATE TABLE "delivery_issues" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "delivery_id" TEXT NOT NULL,
  "order_id"    TEXT,
  "rider_id"    TEXT NOT NULL,
  "issue_type"  VARCHAR(50) NOT NULL,
  "description" TEXT,
  "image_url"   VARCHAR(500),
  "status"      VARCHAR(20) NOT NULL DEFAULT 'open',
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "delivery_issues_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "delivery_issues_delivery_id_idx" ON "delivery_issues" ("delivery_id");
CREATE INDEX "delivery_issues_rider_id_created_at_idx" ON "delivery_issues" ("rider_id", "created_at");

ALTER TABLE "delivery_issues"
  ADD CONSTRAINT "delivery_issues_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_issues"
  ADD CONSTRAINT "delivery_issues_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5) cash_reconciliations — rider cash handover at the end of a shift.
CREATE TABLE "cash_reconciliations" (
  "id"                  TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "rider_id"            TEXT NOT NULL,
  "delivery_ids"        TEXT[] DEFAULT ARRAY[]::TEXT[],
  "collected_amount"    DOUBLE PRECISION NOT NULL DEFAULT 0,
  "submitted_amount"    DOUBLE PRECISION NOT NULL DEFAULT 0,
  "difference"          DOUBLE PRECISION NOT NULL DEFAULT 0,
  "verification_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "notes"               VARCHAR(300),
  "reconciled_by"       TEXT,
  "reconciled_at"       TIMESTAMP(3),
  "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cash_reconciliations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cash_reconciliations_rider_id_created_at_idx"
  ON "cash_reconciliations" ("rider_id", "created_at");

ALTER TABLE "cash_reconciliations"
  ADD CONSTRAINT "cash_reconciliations_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
