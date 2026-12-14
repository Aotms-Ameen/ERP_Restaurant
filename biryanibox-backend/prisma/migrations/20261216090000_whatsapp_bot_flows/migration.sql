-- The bot becomes a menu, not a keyword table.
--
-- The AOTMS chatbot is a tree of cards: each card is a heading, pictures,
-- files, a body and up to three buttons, and a keyword rule routes an opening
-- message into one of those cards. The whole tree is authored and saved in one
-- go, so it is kept as a single JSON document rather than a card-per-row
-- schema that would need a join to reassemble.
--
-- Two supporting columns:
--   * whatsapp_messages.payload keeps the card exactly as it was sent. A tap
--     carries only a button id, and the id is meaningless once the flow has
--     been edited — the snapshot is what lets the reply match the menu the
--     customer is looking at.
--   * whatsapp_conversations.bot_paused_until is the hand-off. A card can ask
--     for a person; the bot goes quiet on that thread until the pause lapses
--     or an operator answers.

CREATE TABLE "whatsapp_bot_flows" (
  "id"         TEXT NOT NULL,
  "scope"      TEXT NOT NULL DEFAULT 'account',
  "data"       JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_bot_flows_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_bot_flows_scope_key" ON "whatsapp_bot_flows" ("scope");

ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "payload" JSONB;

ALTER TABLE "whatsapp_conversations"
  ADD COLUMN IF NOT EXISTS "bot_paused_until" TIMESTAMP(3);
