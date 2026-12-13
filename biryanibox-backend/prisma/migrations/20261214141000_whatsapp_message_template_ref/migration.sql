-- A sent template is remembered by the name it was sent as.
--
-- The detail screen reports "unique replies": conversations that answered
-- after this template went out. Meta publishes no such metric, so it is
-- counted from this database — and that count needs to know which template a
-- message carried. The row already holds the rendered body; the name and
-- language are what identify it months later, after a body is edited.

ALTER TABLE "whatsapp_messages"
  ADD COLUMN "template_name"     TEXT,
  ADD COLUMN "template_language" TEXT;

CREATE INDEX "whatsapp_messages_template_name_idx"
  ON "whatsapp_messages" ("template_name");
