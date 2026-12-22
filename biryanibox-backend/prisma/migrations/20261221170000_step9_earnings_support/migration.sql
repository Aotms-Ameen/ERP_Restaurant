-- Rider mobile app — Step 9 status lifecycle close-out, earnings + support/SOS.
-- Additive only: existing tables, columns and web Rider Hub flows stay intact.

-- 1) deliveries.bonus — rider bonus beyond delivery_fee (incentive already exists).
ALTER TABLE "deliveries"
  ADD COLUMN "bonus" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 2) support_tickets — rider support / issue tickets with manager replies.
CREATE TABLE "support_tickets" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "rider_id"    TEXT NOT NULL,
  "delivery_id" TEXT,
  "order_id"    TEXT,
  "category"    VARCHAR(30) NOT NULL DEFAULT 'other',
  "subject"     VARCHAR(150) NOT NULL,
  "description" TEXT NOT NULL,
  "priority"    VARCHAR(20) NOT NULL DEFAULT 'normal',
  "status"      VARCHAR(20) NOT NULL DEFAULT 'open',
  "reply"       TEXT,
  "replied_by"  TEXT,
  "replied_at"  TIMESTAMP(3),
  "resolved_at" TIMESTAMP(3),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL,

  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_tickets_rider_id_created_at_idx"
  ON "support_tickets" ("rider_id", "created_at");

CREATE INDEX "support_tickets_status_idx"
  ON "support_tickets" ("status");

ALTER TABLE "support_tickets"
  ADD CONSTRAINT "support_tickets_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3) sos_alerts — emergency SOS escalations from riders, acknowledged/resolved by managers.
CREATE TABLE "sos_alerts" (
  "id"              TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "rider_id"        TEXT NOT NULL,
  "delivery_id"     TEXT,
  "order_id"        TEXT,
  "lat"             DOUBLE PRECISION,
  "lng"             DOUBLE PRECISION,
  "address"         VARCHAR(300),
  "message"         VARCHAR(300),
  "status"          VARCHAR(20) NOT NULL DEFAULT 'open',
  "acknowledged_by" TEXT,
  "acknowledged_at" TIMESTAMP(3),
  "resolved_by"     TEXT,
  "resolved_at"     TIMESTAMP(3),
  "resolution_note" VARCHAR(300),
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL,

  CONSTRAINT "sos_alerts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "sos_alerts_rider_id_created_at_idx"
  ON "sos_alerts" ("rider_id", "created_at");

CREATE INDEX "sos_alerts_status_idx"
  ON "sos_alerts" ("status");

ALTER TABLE "sos_alerts"
  ADD CONSTRAINT "sos_alerts_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
