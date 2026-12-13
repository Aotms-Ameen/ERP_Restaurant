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
ALTER TABLE "orders" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "payments" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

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

-- AlterTable
ALTER TABLE "whatsapp_accounts" ADD COLUMN     "display_phone_number" TEXT,
ADD COLUMN     "quality_rating" TEXT,
ADD COLUMN     "verified_name" TEXT,
ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_bots" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_campaigns" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_contacts" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_conversations" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_messages" ADD COLUMN     "meta_id" TEXT,
ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_team_members" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "whatsapp_templates" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- CreateIndex
CREATE INDEX "whatsapp_messages_meta_id_idx" ON "whatsapp_messages"("meta_id");
