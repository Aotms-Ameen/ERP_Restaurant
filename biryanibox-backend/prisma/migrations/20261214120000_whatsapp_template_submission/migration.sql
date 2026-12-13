-- WP1 close-out: a campaign can be priced before it is sent.
-- WP2: a template can be authored here, submitted to Meta and tracked.
--
-- Additive only: every column is nullable or has a default, so the running
-- process keeps working until the code that reads them is deployed.

ALTER TABLE "whatsapp_settings"
  ADD COLUMN IF NOT EXISTS "cost_per_message" DOUBLE PRECISION NOT NULL DEFAULT 0;

ALTER TABLE "whatsapp_templates"
  ADD COLUMN IF NOT EXISTS "meta_id" TEXT,
  ADD COLUMN IF NOT EXISTS "meta_status" TEXT,
  ADD COLUMN IF NOT EXISTS "rejected_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "submitted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "synced_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "header_type" TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "header_media_path" TEXT,
  ADD COLUMN IF NOT EXISTS "header_media_id" TEXT,
  ADD COLUMN IF NOT EXISTS "buttons" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "body_examples" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- The sync tick asks for exactly this: templates Meta has not answered for yet.
CREATE INDEX IF NOT EXISTS "whatsapp_templates_status_idx"
  ON "whatsapp_templates" ("status");
