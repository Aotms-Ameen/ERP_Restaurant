-- A campaign can reach two audiences, and it has to say which one.
--
-- Until now every campaign sent to the contacts carrying one tag, filled the
-- template with the recipient's name, and could not be paused. The screen this
-- feature answers to adds the other half: a list of numbers imported from a
-- spreadsheet, a value chosen per placeholder, a link per URL button, an
-- explicit opt-in for marketing templates, and a pause that keeps the queue.
--
-- All of it is additive: an existing campaign keeps its tag behaviour, its
-- rows, and its counters.

ALTER TABLE "whatsapp_campaigns"
  ADD COLUMN "audience_source"  TEXT     NOT NULL DEFAULT 'SEGMENT',
  ADD COLUMN "audience_tags"    TEXT[]   NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "variables"        JSONB    NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "button_urls"      JSONB    NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "opt_in_confirmed" BOOLEAN  NOT NULL DEFAULT false,
  ADD COLUMN "paused_at"        TIMESTAMP(3),
  ADD COLUMN "template_name"     TEXT NOT NULL DEFAULT '',
  ADD COLUMN "template_language" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "template_category" TEXT NOT NULL DEFAULT '';

-- A number imported with a list keeps the reference its sheet carried, so the
-- detail table can show "CUST-1042" next to the number.
ALTER TABLE "whatsapp_contacts"
  ADD COLUMN "external_id" TEXT;
