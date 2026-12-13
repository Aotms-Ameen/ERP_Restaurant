-- AlterTable
ALTER TABLE "addresses" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "announcements" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "budget_entries" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "cart_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "catering_orders" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "chef_order_assignments" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "chef_profiles" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "chef_shifts" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "contact_messages" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "deliveries" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "delivery_pricings" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "feedbacks" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "gift_card_transactions" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "gift_cards" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "ingredients" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "kitchen_stations" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "leaves" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "loyalty_tiers" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "loyalty_transactions" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "menu_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "menu_recipes" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "notifications" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "order_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "orders" ADD COLUMN     "payment_status" TEXT NOT NULL DEFAULT 'unpaid',
ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "reservations" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "restaurant_tables" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "reviews" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "shift_logs" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "waste_logs" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "order_id" TEXT NOT NULL,
    "user_id" TEXT,
    "provider" TEXT NOT NULL DEFAULT 'razorpay',
    "provider_order_id" TEXT NOT NULL,
    "provider_payment_id" TEXT,
    "signature" TEXT,
    "amount" INTEGER NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'INR',
    "status" TEXT NOT NULL DEFAULT 'created',
    "method" TEXT,
    "verified_at" TIMESTAMP(3),
    "error_code" TEXT,
    "error_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "payments_order_id_key" ON "payments"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_order_id_key" ON "payments"("provider_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_provider_payment_id_key" ON "payments"("provider_payment_id");

-- CreateIndex
CREATE INDEX "payments_status_idx" ON "payments"("status");

-- CreateIndex
CREATE INDEX "payments_user_id_idx" ON "payments"("user_id");

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
