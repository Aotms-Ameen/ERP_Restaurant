-- Who wrote a note, and whether it has been revised.
--
-- Both columns are additive and nullable: every message that travels has
-- neither an author nor a revision, and notes written before this migration
-- keep working as "written by someone, never edited".

ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "author_id" TEXT,
  ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMP(3);
