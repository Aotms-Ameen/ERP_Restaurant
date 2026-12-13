-- The assistant becomes something that reads material, not one 8,000-character
-- note.
--
-- The standalone product stores an agent, the files it was trained on and the
-- chunks those files were split into. The restaurant has one assistant, so the
-- agent row is a singleton (`id = 'assistant'`) and the sources and chunks hang
-- off it directly.
--
--   * whatsapp_assistant  — the owner's prompt, reply ceiling, escalation
--     words and the TEST/LIVE gate. One row.
--   * whatsapp_assistant_sources — a typed note or an uploaded file. `body` is
--     the extracted text the chunker reads; the original sits in the private
--     bucket so it can be opened again.
--   * whatsapp_assistant_chunks — the split text, with the page, sheet or row
--     range a citation quotes.
--   * whatsapp_assistant_runs — every question asked, answered or skipped, so
--     the activity table can explain a silence.
--
-- `replaces_source_id` is a plain column rather than a foreign key: retiring a
-- predecessor must never delete its successor in a cascade.

CREATE TABLE "whatsapp_assistant" (
  "id"                TEXT NOT NULL DEFAULT 'assistant',
  "name"              TEXT NOT NULL DEFAULT 'Biryani Box assistant',
  "description"       TEXT NOT NULL DEFAULT '',
  "system_prompt"     TEXT NOT NULL DEFAULT '',
  "max_reply_chars"   INTEGER NOT NULL DEFAULT 900,
  "escalate_keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "is_active"         BOOLEAN NOT NULL DEFAULT false,
  "reply_mode"        TEXT NOT NULL DEFAULT 'LIVE',
  "allowed_numbers"   TEXT[] DEFAULT ARRAY[]::TEXT[],
  "updated_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "whatsapp_assistant_sources" (
  "id"                 TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "kind"               TEXT NOT NULL DEFAULT 'TEXT',
  "title"              TEXT NOT NULL,
  "mime"               TEXT,
  "size"               INTEGER NOT NULL DEFAULT 0,
  "body"               TEXT NOT NULL DEFAULT '',
  "storage_path"       TEXT,
  "status"             TEXT NOT NULL DEFAULT 'READY',
  "error"              TEXT,
  "char_count"         INTEGER NOT NULL DEFAULT 0,
  "chunk_count"        INTEGER NOT NULL DEFAULT 0,
  "indexed_at"         TIMESTAMP(3),
  "meta"               JSONB,
  "replaces_source_id" TEXT,
  "created_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_sources_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_assistant_sources_status_idx" ON "whatsapp_assistant_sources" ("status");

CREATE TABLE "whatsapp_assistant_chunks" (
  "id"         TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "source_id"  TEXT NOT NULL,
  "text"       TEXT NOT NULL,
  "page"       INTEGER,
  "sheet"      TEXT,
  "row_from"   INTEGER,
  "row_to"     INTEGER,
  "heading"    TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_chunks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_assistant_chunks_source_id_idx" ON "whatsapp_assistant_chunks" ("source_id");

ALTER TABLE "whatsapp_assistant_chunks"
  ADD CONSTRAINT "whatsapp_assistant_chunks_source_id_fkey"
  FOREIGN KEY ("source_id") REFERENCES "whatsapp_assistant_sources" ("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "whatsapp_assistant_runs" (
  "id"              TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "kind"            TEXT NOT NULL DEFAULT 'PLAYGROUND',
  "status"          TEXT NOT NULL DEFAULT 'SENT',
  "reason"          TEXT,
  "conversation_id" TEXT,
  "question"        TEXT NOT NULL DEFAULT '',
  "answer"          TEXT NOT NULL DEFAULT '',
  "citations"       JSONB,
  "via"             TEXT,
  "latency_ms"      INTEGER NOT NULL DEFAULT 0,
  "error"           TEXT,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_runs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_assistant_runs_created_at_idx" ON "whatsapp_assistant_runs" ("created_at");
