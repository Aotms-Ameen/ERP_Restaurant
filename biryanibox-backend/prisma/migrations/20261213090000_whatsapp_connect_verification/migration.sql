-- AlterTable
-- Additive and nullable, so the running API keeps working through the deploy.
--
-- `graph_version` pins the Graph version per connection: a deployment-wide
-- default bump must never migrate a number that is already answering.
-- `access_token_cipher` / `verify_token_cipher` hold AES-256-GCM ciphertext
-- sealed with WHATSAPP_ENCRYPTION_KEY. The plaintext columns stay for now: the
-- service reads the cipher first and falls back, so rows connected before this
-- migration keep sending until they are reconnected or backfilled.
ALTER TABLE "whatsapp_accounts"
ADD COLUMN     "graph_version" TEXT NOT NULL DEFAULT 'v23.0',
ADD COLUMN     "access_token_cipher" TEXT,
ADD COLUMN     "verify_token_cipher" TEXT,
ADD COLUMN     "webhook_verified_at" TIMESTAMP(3),
ADD COLUMN     "last_event_at" TIMESTAMP(3),
ADD COLUMN     "event_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "last_check_at" TIMESTAMP(3),
ADD COLUMN     "token_expires_at" TIMESTAMP(3),
ADD COLUMN     "failure_reason" TEXT;
