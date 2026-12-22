-- Rider mobile app device tokens:
-- One row per FCM registration. The Flutter rider app registers its token after
-- login and removes it on logout so the backend can push new-delivery and
-- counter-handover alerts to the right phones. `token` is unique: a phone that
-- signs into another account moves its token to that user.

CREATE TABLE "device_tokens" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "user_id"     TEXT NOT NULL,
  "token"       TEXT NOT NULL,
  "platform"    TEXT NOT NULL DEFAULT 'android',
  "device_info" VARCHAR(200),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "device_tokens_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "device_tokens_token_key" ON "device_tokens" ("token");
CREATE INDEX "device_tokens_user_id_idx" ON "device_tokens" ("user_id");

ALTER TABLE "device_tokens"
  ADD CONSTRAINT "device_tokens_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
