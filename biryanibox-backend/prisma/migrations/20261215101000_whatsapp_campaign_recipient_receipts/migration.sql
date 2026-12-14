-- A campaign recipient keeps the two extra columns a spreadsheet may carry, and
-- the clocks a delivery receipt stamps. All additive: existing rows default to
-- empty strings and null timestamps.

ALTER TABLE "whatsapp_campaign_recipients"
  ADD COLUMN IF NOT EXISTS "email" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "external_id" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "delivered_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "read_at" TIMESTAMP(3);
