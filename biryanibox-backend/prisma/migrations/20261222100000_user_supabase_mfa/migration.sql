-- Two-step login (authenticator app TOTP via Supabase Auth).
-- supabase_uid links an app user to its auth.users record; mfa_enabled mirrors
-- whether a verified TOTP factor exists so login can take the fast path.
-- Additive only.

ALTER TABLE "users"
  ADD COLUMN "supabase_uid" TEXT,
  ADD COLUMN "mfa_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "users_supabase_uid_key" ON "users"("supabase_uid");
