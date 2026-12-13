-- Table QR tokens: a printed card carries a signed random token with an expiry
-- instead of only a table number, so an old photograph of a card stops ordering.
-- Legacy ?table=N links keep working for tables without a minted token.

ALTER TABLE "restaurant_tables"
  ADD COLUMN "qr_token" VARCHAR(64),
  ADD COLUMN "qr_token_expires_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "restaurant_tables_qr_token_key" ON "restaurant_tables"("qr_token");
