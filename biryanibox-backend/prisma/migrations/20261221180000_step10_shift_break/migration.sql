-- Rider mobile app — Step 10 shift breaks (working hours + break time).
-- Additive only: existing shift_logs rows default to 0 break minutes.

ALTER TABLE "shift_logs"
  ADD COLUMN "break_started_at" TIMESTAMP(3),
  ADD COLUMN "break_minutes" INTEGER NOT NULL DEFAULT 0;
