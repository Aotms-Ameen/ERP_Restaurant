-- AlterTable
-- Additive and nullable: existing accounts keep working and no credential is
-- touched. `app_secret_cipher` holds a sealed Meta App Secret (AES-256-GCM,
-- WHATSAPP_ENCRYPTION_KEY); `meta_app_id` is the public app id beside it.
ALTER TABLE "whatsapp_accounts" ADD COLUMN     "meta_app_id" TEXT,
ADD COLUMN     "app_secret_cipher" TEXT;
