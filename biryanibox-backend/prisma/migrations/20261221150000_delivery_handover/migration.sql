-- Rider mobile app — Step 8 delivery management / handover.
-- Additive only: existing tables, columns and web Rider Hub flows stay intact.

-- 1) deliveries.return_status — return-to-restaurant workflow after a failed
--    delivery. The delivery status itself stays 'failed'; this tracks the
--    parcel: null (not collected) | return_initiated | returned.
ALTER TABLE "deliveries"
  ADD COLUMN "return_status" VARCHAR(30);
