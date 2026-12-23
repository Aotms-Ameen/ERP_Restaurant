-- Add a per-user token version so existing JWTs can be revoked on logout,
-- password change and authenticator reset.
ALTER TABLE "users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;
