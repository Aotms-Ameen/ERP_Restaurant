-- The template catalogue becomes a mirror of Meta's own list.
--
-- Until now `status` held a local workflow (draft/submitted/approved/rejected/
-- paused) and the component array was flattened away. Meta is the authority on
-- which templates exist and in which state, so the same columns now hold
-- Meta's own words and the component array it returned. The flat columns
-- (header/body/footer/variables/buttons/body_examples/header_type) stay, because
-- campaigns and the inbox composer read them — they are derived from
-- `components` on every write instead of being edited directly.

ALTER TABLE "whatsapp_templates"
  ADD COLUMN "parameter_format"  TEXT NOT NULL DEFAULT 'POSITIONAL',
  ADD COLUMN "quality_score"     TEXT,
  ADD COLUMN "components"        JSONB,
  ADD COLUMN "last_synced_at"    TIMESTAMP(3),
  ADD COLUMN "media_mime"        TEXT,
  ADD COLUMN "media_size"        INTEGER,
  ADD COLUMN "media_handle"      TEXT,
  ADD COLUMN "media_uploaded_at" TIMESTAMP(3);

-- The old workflow words become Meta's, so every comparison in the module can
-- speak one vocabulary. Unknown values are simply uppercased rather than
-- dropped: a row is better kept with a status nobody recognises than lost.
UPDATE "whatsapp_templates"
SET "status" = CASE lower("status")
  WHEN 'draft'     THEN 'DRAFT'
  WHEN 'submitted' THEN 'PENDING'
  WHEN 'approved'  THEN 'APPROVED'
  WHEN 'rejected'  THEN 'REJECTED'
  WHEN 'paused'    THEN 'PAUSED'
  ELSE upper("status")
END;

-- A row that has never been read back from Meta has no sync marker; the first
-- catalogue load asks for the list and stamps it.
UPDATE "whatsapp_templates"
SET "last_synced_at" = "synced_at"
WHERE "last_synced_at" IS NULL AND "synced_at" IS NOT NULL;

-- `meta_status` was the upper-case copy of the same answer; keep it aligned so
-- older screens that read it do not disagree with the new ones.
UPDATE "whatsapp_templates"
SET "meta_status" = "status"
WHERE "meta_status" IS NOT NULL AND upper("meta_status") <> "status";

ALTER TABLE "whatsapp_accounts"
  ADD COLUMN "insights_enabled_at" TIMESTAMP(3);
