-- Thread ownership, quoted replies and reactions.
--
-- All three are additive and nullable, so existing rows keep working: an
-- unassigned thread, a message that quotes nothing, and a message nobody has
-- reacted to are exactly what a NULL means here.

ALTER TABLE "whatsapp_conversations"
  ADD COLUMN IF NOT EXISTS "assigned_to" TEXT;

ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "quoted_id" TEXT,
  ADD COLUMN IF NOT EXISTS "reaction" TEXT;

CREATE INDEX IF NOT EXISTS "whatsapp_conversations_assigned_to_idx"
  ON "whatsapp_conversations"("assigned_to");
