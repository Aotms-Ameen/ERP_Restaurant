-- Rebrand the WhatsApp assistant's default name from "Biryani Box assistant"
-- to "AOTMS ERP assistant", including the singleton row if it still carries the
-- untouched default.

ALTER TABLE "whatsapp_assistant" ALTER COLUMN "name" SET DEFAULT 'AOTMS ERP assistant';

UPDATE "whatsapp_assistant"
SET "name" = 'AOTMS ERP assistant'
WHERE "id" = 'assistant' AND "name" = 'Biryani Box assistant';
