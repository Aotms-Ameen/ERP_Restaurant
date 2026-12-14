-- Per-recipient campaign rows, and the counters that summarise them.
--
-- Additive only: every new campaign column has a default, so existing campaigns
-- keep reading as "draft, nothing queued", and the new table starts empty. The
-- old `recipients`/`delivered`/`failed` scalars stay in place because the list
-- screen and older deployments read them.

ALTER TABLE "whatsapp_campaigns"
  ADD COLUMN IF NOT EXISTS "queued"       INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "sent"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "read_count"   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "skipped"      INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "started_at"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "finished_at"  TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_error"   TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "batch_size"   INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS "rating_per_s" INTEGER NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS "whatsapp_campaign_recipients" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "campaign_id" TEXT NOT NULL,
    "contact_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT NOT NULL DEFAULT '',
    "meta_id" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_campaign_recipients_pkey" PRIMARY KEY ("id")
);

-- Re-enqueueing the same campaign must not duplicate a contact, so the runner
-- can insert with skipDuplicates and stay idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_campaign_recipients_campaign_id_contact_id_key"
  ON "whatsapp_campaign_recipients"("campaign_id", "contact_id");

-- The claim query: the oldest queued rows of one campaign.
CREATE INDEX IF NOT EXISTS "whatsapp_campaign_recipients_campaign_id_status_idx"
  ON "whatsapp_campaign_recipients"("campaign_id", "status");

-- Delivery receipts arrive with only a wamid.
CREATE INDEX IF NOT EXISTS "whatsapp_campaign_recipients_meta_id_idx"
  ON "whatsapp_campaign_recipients"("meta_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_campaign_recipients_campaign_id_fkey'
  ) THEN
    ALTER TABLE "whatsapp_campaign_recipients"
      ADD CONSTRAINT "whatsapp_campaign_recipients_campaign_id_fkey"
      FOREIGN KEY ("campaign_id") REFERENCES "whatsapp_campaigns"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
