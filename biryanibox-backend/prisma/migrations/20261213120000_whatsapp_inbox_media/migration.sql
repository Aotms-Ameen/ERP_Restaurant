-- Inbound attachments used to be flattened into the message body as the text
-- "[image]", and Meta's media handle was dropped — so the file itself was lost
-- for good. These columns keep the handle, what the file is, and the copy this
-- workspace makes of it in its own private bucket.
ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS "media_id" TEXT,
  ADD COLUMN IF NOT EXISTS "media_mime" TEXT,
  ADD COLUMN IF NOT EXISTS "media_name" TEXT,
  ADD COLUMN IF NOT EXISTS "media_size" INTEGER,
  ADD COLUMN IF NOT EXISTS "media_path" TEXT;
