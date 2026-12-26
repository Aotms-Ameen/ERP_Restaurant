-- AOTMS ERP: full schema migration for the self-hosted Supabase Postgres
-- Generated from prisma/migrations (39 migrations). Run this once in the new Supabase SQL Editor.
SET search_path TO public;

CREATE TABLE IF NOT EXISTS "_prisma_migrations" (
    "id" VARCHAR(36) PRIMARY KEY NOT NULL,
    "checksum" VARCHAR(64) NOT NULL,
    "finished_at" TIMESTAMPTZ,
    "migration_name" VARCHAR(255) NOT NULL,
    "logs" TEXT,
    "rolled_back_at" TIMESTAMPTZ,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
    "applied_steps_count" INTEGER NOT NULL DEFAULT 0
);

-- Migration: 20261201052254_init_p1 (sha256 7511b2af369f78679ce68ac51b38c62ebc4f2517df9a751ace25357546133c4e)
-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "first_name" TEXT,
    "last_name" TEXT,
    "email" TEXT,
    "phone" VARCHAR(20),
    "password_hash" TEXT,
    "role" TEXT NOT NULL DEFAULT 'customer',
    "avatar_url" TEXT,
    "otp_code" TEXT,
    "otp_expires" TIMESTAMP(3),
    "is_verified" BOOLEAN NOT NULL DEFAULT false,
    "dob" TIMESTAMP(3),
    "gender" TEXT,
    "address" VARCHAR(300),
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "pincode" VARCHAR(10),
    "emergency_contact_name" VARCHAR(100),
    "emergency_contact_phone" VARCHAR(20),
    "joining_date" TIMESTAMP(3),
    "id_proof_type" TEXT,
    "id_proof_number" VARCHAR(50),
    "bank_account" VARCHAR(50),
    "ifsc_code" VARCHAR(20),
    "salary" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_approved" BOOLEAN NOT NULL DEFAULT true,
    "is_checked_in" BOOLEAN NOT NULL DEFAULT false,
    "last_checkin_at" TIMESTAMP(3),
    "last_checkout_at" TIMESTAMP(3),
    "disabled_reason" VARCHAR(200),
    "disabled_at" TIMESTAMP(3),
    "loyalty_points" INTEGER NOT NULL DEFAULT 0,
    "order_count" INTEGER NOT NULL DEFAULT 0,
    "total_spent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reward_coupons" JSONB,
    "vehicle_type" TEXT,
    "driver_rating" DOUBLE PRECISION,
    "delivery_count" INTEGER NOT NULL DEFAULT 0,
    "reset_token" TEXT,
    "reset_expire" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_items" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "price" DOUBLE PRECISION NOT NULL,
    "category" TEXT NOT NULL,
    "image_url" TEXT,
    "prep_time" INTEGER,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "spice_level" INTEGER NOT NULL DEFAULT 1,
    "is_veg" BOOLEAN NOT NULL DEFAULT false,
    "is_halal" BOOLEAN NOT NULL DEFAULT true,
    "stock" INTEGER NOT NULL DEFAULT 100,
    "min_stock" INTEGER NOT NULL DEFAULT 10,
    "is_available" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "menu_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "menu_items_category_name_idx" ON "menu_items"("category", "name");

-- Migration: 20261201053340_init_p4 (sha256 e3fa404855246b709ed5c7973110d4a1c6fa9d15b371ebffce62d96359b421b8)
-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "order_number" TEXT,
    "customer_id" TEXT,
    "waiter_id" TEXT,
    "chef_id" TEXT,
    "served_by" TEXT,
    "station_id" TEXT,
    "table_number" VARCHAR(10),
    "subtotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "coupon_discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "gift_card_discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "tier_discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "delivery_fee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "coupon_code" TEXT,
    "gift_card_code" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "confirmation_expires_at" TIMESTAMP(3),
    "order_type" TEXT NOT NULL DEFAULT 'dine-in',
    "payment_method" TEXT,
    "spiceness" TEXT NOT NULL DEFAULT 'medium',
    "rating" INTEGER,
    "feedback" TEXT,
    "delivery_address" TEXT,
    "delivery_notes" TEXT,
    "knock_bell" BOOLEAN NOT NULL DEFAULT true,
    "pickup_extra_items" TEXT,
    "distance_km" DOUBLE PRECISION,
    "delivery_customer_name" TEXT,
    "delivery_customer_email" TEXT,
    "delivery_customer_phone" TEXT,
    "customer_name" TEXT,
    "customer_phone" TEXT,
    "customer_email" TEXT,
    "cooking_started_at" TIMESTAMP(3),
    "cooking_completed_at" TIMESTAMP(3),
    "estimated_cooking_minutes" INTEGER NOT NULL DEFAULT 20,
    "cooking_duration_minutes" INTEGER,
    "served_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_items" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "menu_item_id" TEXT,
    "name" TEXT,
    "quantity" INTEGER NOT NULL,
    "unit_price" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "order_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cart_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "menu_item_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "added_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cart_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "addresses" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "label" VARCHAR(50),
    "street" TEXT,
    "city" TEXT,
    "state" TEXT,
    "pincode" TEXT,
    "address_line" TEXT,
    "type" TEXT NOT NULL DEFAULT 'home',
    "is_default" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "addresses_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_order_number_key" ON "orders"("order_number");

-- CreateIndex
CREATE INDEX "orders_customer_id_idx" ON "orders"("customer_id");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at");

-- CreateIndex
CREATE INDEX "order_items_order_id_idx" ON "order_items"("order_id");

-- CreateIndex
CREATE INDEX "order_items_menu_item_id_idx" ON "order_items"("menu_item_id");

-- CreateIndex
CREATE UNIQUE INDEX "cart_items_user_id_menu_item_id_key" ON "cart_items"("user_id", "menu_item_id");

-- CreateIndex
CREATE INDEX "addresses_user_id_idx" ON "addresses"("user_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_waiter_id_fkey" FOREIGN KEY ("waiter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_chef_id_fkey" FOREIGN KEY ("chef_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_served_by_fkey" FOREIGN KEY ("served_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_items" ADD CONSTRAINT "order_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cart_items" ADD CONSTRAINT "cart_items_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migration: 20261201055008_hex_ids_objectid_compatible (sha256 bcf3ef74f1d84737620d9cfdccabb5eb0adda8b95b83edeb58c3eaa5825d743b)
-- AlterTable
ALTER TABLE "addresses" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "cart_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "menu_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "order_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- Migration: 20261201061538_init_p5a (sha256 a3722f569b6f6d1820a3f4a6bd0d782a0c8de44182339db3bc1e4b70f3c4c0c9)
-- AlterTable
ALTER TABLE "addresses" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "cart_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "menu_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "order_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- CreateTable
CREATE TABLE "ingredients" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" VARCHAR(100) NOT NULL,
    "unit" TEXT NOT NULL,
    "stock" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "min_stock" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "unit_cost" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "category" TEXT NOT NULL DEFAULT 'other',
    "date_added" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiry_date" TIMESTAMP(3),
    "supplier" VARCHAR(100),
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ingredients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "menu_recipes" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "menu_item_id" TEXT NOT NULL,
    "ingredient_id" TEXT NOT NULL,
    "qty_per_serving" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "menu_recipes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deliveries" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "order_id" TEXT NOT NULL,
    "driver_id" TEXT,
    "customer_id" TEXT,
    "customer_name" TEXT,
    "customer_email" TEXT,
    "phone" TEXT,
    "delivery_address" TEXT NOT NULL,
    "delivery_notes" TEXT,
    "knock_bell" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "rejected_by" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "distance_km" DOUBLE PRECISION,
    "estimated_mins" INTEGER,
    "current_location" TEXT,
    "rider_lat" DOUBLE PRECISION,
    "rider_lng" DOUBLE PRECISION,
    "last_location_at" TIMESTAMP(3),
    "delivery_fee" DOUBLE PRECISION NOT NULL DEFAULT 40,
    "waiter_dispatched" BOOLEAN NOT NULL DEFAULT false,
    "dispatched_at" TIMESTAMP(3),
    "dispatched_by" TEXT,
    "order_placed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accepted_at" TIMESTAMP(3),
    "assigned_at" TIMESTAMP(3),
    "picked_up_at" TIMESTAMP(3),
    "in_transit_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "paid_at" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "menu_recipes_menu_item_id_ingredient_id_key" ON "menu_recipes"("menu_item_id", "ingredient_id");

-- CreateIndex
CREATE UNIQUE INDEX "deliveries_order_id_key" ON "deliveries"("order_id");

-- CreateIndex
CREATE INDEX "deliveries_status_idx" ON "deliveries"("status");

-- CreateIndex
CREATE INDEX "deliveries_driver_id_idx" ON "deliveries"("driver_id");

-- AddForeignKey
ALTER TABLE "menu_recipes" ADD CONSTRAINT "menu_recipes_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "menu_recipes" ADD CONSTRAINT "menu_recipes_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_driver_id_fkey" FOREIGN KEY ("driver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_dispatched_by_fkey" FOREIGN KEY ("dispatched_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration: 20261201075000_init_p5b (sha256 4dc18cb4eebd9f004c17153fad8c4220df18ecee0bb0552d1fce012460f7d10f)
-- AlterTable
ALTER TABLE "addresses" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "cart_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "deliveries" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "ingredients" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "menu_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "menu_recipes" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "order_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "orders" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "type" VARCHAR(50) NOT NULL DEFAULT 'info',
    "title" VARCHAR(150) NOT NULL,
    "message" TEXT NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT,
    "menu_item_id" TEXT,
    "order_id" TEXT,
    "rating" INTEGER NOT NULL,
    "review_text" TEXT,
    "reviewer_name" VARCHAR(100),
    "reviewer_role" VARCHAR(80),
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feedbacks" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "customer_id" TEXT,
    "customer_name" VARCHAR(100) DEFAULT 'Anonymous',
    "customer_email" TEXT NOT NULL,
    "mobile_number" VARCHAR(20),
    "order_id" TEXT,
    "rating" INTEGER NOT NULL,
    "message" TEXT,
    "suggestion" TEXT,
    "category" VARCHAR(20) NOT NULL DEFAULT 'general',
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "read_by" TEXT,
    "read_at" TIMESTAMP(3),
    "owner_reply" TEXT,
    "owner_replied_by" TEXT,
    "owner_replied_at" TIMESTAMP(3),
    "reply_sent_email" BOOLEAN NOT NULL DEFAULT false,
    "manager_is_read" BOOLEAN NOT NULL DEFAULT false,
    "manager_read_by" TEXT,
    "manager_read_at" TIMESTAMP(3),
    "manager_reply" TEXT,
    "manager_replied_by" TEXT,
    "manager_replied_at" TIMESTAMP(3),
    "manager_reply_sent_email" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feedbacks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "notifications_user_id_is_read_idx" ON "notifications"("user_id", "is_read");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "reviews_menu_item_id_idx" ON "reviews"("menu_item_id");

-- CreateIndex
CREATE INDEX "reviews_is_featured_idx" ON "reviews"("is_featured");

-- CreateIndex
CREATE INDEX "feedbacks_created_at_idx" ON "feedbacks"("created_at");

-- CreateIndex
CREATE INDEX "feedbacks_category_idx" ON "feedbacks"("category");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_read_by_fkey" FOREIGN KEY ("read_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_owner_replied_by_fkey" FOREIGN KEY ("owner_replied_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_manager_replied_by_fkey" FOREIGN KEY ("manager_replied_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_manager_read_by_fkey" FOREIGN KEY ("manager_read_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration: 20261202082550_phase6_remaining_domains (sha256 ad936ed41c9eb075cac955d7795bdd612cd56b6610754ba664b7a1093d648545)
-- AlterTable
ALTER TABLE "addresses" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "cart_items" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "deliveries" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "feedbacks" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "ingredients" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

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
ALTER TABLE "reviews" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- AlterTable
ALTER TABLE "users" ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- CreateTable
CREATE TABLE "reservations" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "customer_name" VARCHAR(100) NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "time" TEXT NOT NULL,
    "guests" INTEGER NOT NULL,
    "notes" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "table_assigned" TEXT,
    "table_reserved" BOOLEAN NOT NULL DEFAULT false,
    "quotation_message" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "restaurant_tables" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "table_number" INTEGER NOT NULL,
    "label" VARCHAR(30) NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 4,
    "type" TEXT NOT NULL DEFAULT 'regular',
    "status" TEXT NOT NULL DEFAULT 'available',
    "waiter_id" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "restaurant_tables_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "catering_orders" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "customer_name" TEXT NOT NULL,
    "email" TEXT,
    "phone" TEXT,
    "event_type" TEXT,
    "event_date" TIMESTAMP(3) NOT NULL,
    "delivery_time" TEXT,
    "guest_count" INTEGER NOT NULL,
    "venue" TEXT,
    "menu_items" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "menu_selection" TEXT,
    "package_id" TEXT,
    "quote_value" DOUBLE PRECISION,
    "budget" DOUBLE PRECISION,
    "total_price" DOUBLE PRECISION,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "notes" TEXT,
    "reminder_24h_sent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "catering_orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_tiers" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" TEXT NOT NULL,
    "min_points" INTEGER NOT NULL,
    "max_points" INTEGER,
    "discount_percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "perks" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "loyalty_tiers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loyalty_transactions" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "order_id" TEXT,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL,
    "description" VARCHAR(200),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "loyalty_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gift_cards" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "code" TEXT NOT NULL,
    "denomination" DOUBLE PRECISION NOT NULL,
    "balance" DOUBLE PRECISION NOT NULL,
    "sender_name" TEXT,
    "sender_email" TEXT,
    "sent_by_user_id" TEXT,
    "receiver_name" TEXT,
    "receiver_email" TEXT,
    "purchased_by" TEXT,
    "recipient_name" TEXT,
    "recipient_contact" TEXT,
    "delivery_method" TEXT NOT NULL DEFAULT 'email',
    "status" TEXT NOT NULL DEFAULT 'active',
    "expiry_date" TIMESTAMP(3),
    "email_sent" BOOLEAN NOT NULL DEFAULT false,
    "redeemed_by_order_id" TEXT,
    "redeemed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "gift_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gift_card_transactions" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "gift_card_id" TEXT NOT NULL,
    "order_id" TEXT,
    "amount_used" DOUBLE PRECISION NOT NULL,
    "used_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gift_card_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chef_profiles" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "specialization" TEXT,
    "station_id" TEXT,
    "experience_years" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'active',
    "orders_completed" INTEGER NOT NULL DEFAULT 0,
    "avg_prep_time_mins" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chef_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chef_order_assignments" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "order_id" TEXT NOT NULL,
    "chef_id" TEXT NOT NULL,
    "station_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "chef_order_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chef_shifts" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "chef_id" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "start_time" TEXT NOT NULL,
    "end_time" TEXT NOT NULL,
    "station_id" TEXT,
    "notes" TEXT,

    CONSTRAINT "chef_shifts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "kitchen_stations" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" VARCHAR(80) NOT NULL,
    "handles_categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "capacity" INTEGER NOT NULL DEFAULT 5,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "kitchen_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shift_logs" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "role" TEXT,
    "check_in" TIMESTAMP(3),
    "check_out" TIMESTAMP(3),
    "date" TEXT,
    "duration_minutes" INTEGER,
    "notes" VARCHAR(300),
    "status" TEXT NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shift_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leaves" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL,
    "leave_type" TEXT NOT NULL DEFAULT 'casual',
    "from_date" TIMESTAMP(3) NOT NULL,
    "to_date" TIMESTAMP(3) NOT NULL,
    "days" INTEGER NOT NULL,
    "reason" VARCHAR(500) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "approved_by" TEXT,
    "approved_at" TIMESTAMP(3),
    "remarks" VARCHAR(300),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "announcements" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "title" VARCHAR(200) NOT NULL,
    "message" VARCHAR(2000) NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "target_roles" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" TEXT,
    "scheduled_date" TIMESTAMP(3),
    "is_scheduled" BOOLEAN NOT NULL DEFAULT false,
    "is_festival" BOOLEAN NOT NULL DEFAULT false,
    "festival_name" TEXT NOT NULL DEFAULT '',
    "has_offer" BOOLEAN NOT NULL DEFAULT false,
    "offer_discount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "offer_scope" TEXT NOT NULL DEFAULT 'all',
    "offer_items" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contact_messages" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" VARCHAR(100) NOT NULL,
    "email" TEXT NOT NULL,
    "date_requested" TIMESTAMP(3),
    "guest_count" INTEGER,
    "message" TEXT,
    "status" TEXT NOT NULL DEFAULT 'new',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "contact_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "budget_entries" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "title" VARCHAR(200) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'other',
    "entry_type" TEXT NOT NULL,
    "period" TEXT NOT NULL DEFAULT 'one-time',
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by" TEXT,
    "notes" VARCHAR(500),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "budget_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "waste_logs" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "ingredient_id" TEXT,
    "menu_item_id" TEXT,
    "item_type" TEXT NOT NULL DEFAULT 'ingredient',
    "item_name" TEXT NOT NULL,
    "quantity_wasted" DOUBLE PRECISION NOT NULL,
    "unit" VARCHAR(20),
    "unit_cost_at_time" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "total_loss" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reason" TEXT NOT NULL DEFAULT 'spoilage',
    "notes" VARCHAR(500),
    "logged_by" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "waste_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delivery_pricings" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" TEXT NOT NULL DEFAULT 'default',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "base_price" DOUBLE PRECISION NOT NULL DEFAULT 30,
    "base_km" DOUBLE PRECISION NOT NULL DEFAULT 3,
    "per_km_rate" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "max_delivery_km" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "peak_hour_charge" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "peak_hours" JSONB NOT NULL DEFAULT '[{"start":12,"end":14},{"start":19,"end":21}]',
    "late_night_charge" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "late_night_start" INTEGER NOT NULL DEFAULT 22,
    "late_night_end" INTEGER NOT NULL DEFAULT 6,
    "small_order_fee" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "small_order_threshold" DOUBLE PRECISION NOT NULL DEFAULT 199,
    "free_delivery_threshold" DOUBLE PRECISION NOT NULL DEFAULT 599,
    "surge_multiplier" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "surge_active" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "delivery_pricings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "reservations_status_idx" ON "reservations"("status");

-- CreateIndex
CREATE INDEX "reservations_date_idx" ON "reservations"("date");

-- CreateIndex
CREATE UNIQUE INDEX "restaurant_tables_table_number_key" ON "restaurant_tables"("table_number");

-- CreateIndex
CREATE UNIQUE INDEX "restaurant_tables_label_key" ON "restaurant_tables"("label");

-- CreateIndex
CREATE INDEX "restaurant_tables_waiter_id_idx" ON "restaurant_tables"("waiter_id");

-- CreateIndex
CREATE INDEX "restaurant_tables_status_idx" ON "restaurant_tables"("status");

-- CreateIndex
CREATE INDEX "catering_orders_status_idx" ON "catering_orders"("status");

-- CreateIndex
CREATE INDEX "catering_orders_event_date_idx" ON "catering_orders"("event_date");

-- CreateIndex
CREATE UNIQUE INDEX "loyalty_tiers_name_key" ON "loyalty_tiers"("name");

-- CreateIndex
CREATE INDEX "loyalty_transactions_user_id_created_at_idx" ON "loyalty_transactions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "loyalty_transactions_order_id_idx" ON "loyalty_transactions"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "gift_cards_code_key" ON "gift_cards"("code");

-- CreateIndex
CREATE INDEX "gift_cards_status_idx" ON "gift_cards"("status");

-- CreateIndex
CREATE INDEX "gift_cards_sent_by_user_id_idx" ON "gift_cards"("sent_by_user_id");

-- CreateIndex
CREATE INDEX "gift_card_transactions_gift_card_id_idx" ON "gift_card_transactions"("gift_card_id");

-- CreateIndex
CREATE UNIQUE INDEX "chef_profiles_user_id_key" ON "chef_profiles"("user_id");

-- CreateIndex
CREATE INDEX "chef_order_assignments_order_id_chef_id_idx" ON "chef_order_assignments"("order_id", "chef_id");

-- CreateIndex
CREATE INDEX "chef_order_assignments_chef_id_status_idx" ON "chef_order_assignments"("chef_id", "status");

-- CreateIndex
CREATE INDEX "chef_shifts_chef_id_date_idx" ON "chef_shifts"("chef_id", "date");

-- CreateIndex
CREATE UNIQUE INDEX "kitchen_stations_name_key" ON "kitchen_stations"("name");

-- CreateIndex
CREATE INDEX "shift_logs_user_id_status_idx" ON "shift_logs"("user_id", "status");

-- CreateIndex
CREATE INDEX "leaves_user_id_idx" ON "leaves"("user_id");

-- CreateIndex
CREATE INDEX "leaves_status_idx" ON "leaves"("status");

-- CreateIndex
CREATE INDEX "announcements_is_active_idx" ON "announcements"("is_active");

-- CreateIndex
CREATE INDEX "contact_messages_status_idx" ON "contact_messages"("status");

-- CreateIndex
CREATE INDEX "budget_entries_date_idx" ON "budget_entries"("date");

-- CreateIndex
CREATE INDEX "budget_entries_entry_type_idx" ON "budget_entries"("entry_type");

-- CreateIndex
CREATE INDEX "waste_logs_item_type_idx" ON "waste_logs"("item_type");

-- CreateIndex
CREATE INDEX "waste_logs_created_at_idx" ON "waste_logs"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "delivery_pricings_name_key" ON "delivery_pricings"("name");

-- AddForeignKey
ALTER TABLE "restaurant_tables" ADD CONSTRAINT "restaurant_tables_waiter_id_fkey" FOREIGN KEY ("waiter_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_transactions" ADD CONSTRAINT "loyalty_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loyalty_transactions" ADD CONSTRAINT "loyalty_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_sent_by_user_id_fkey" FOREIGN KEY ("sent_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_redeemed_by_order_id_fkey" FOREIGN KEY ("redeemed_by_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_gift_card_id_fkey" FOREIGN KEY ("gift_card_id") REFERENCES "gift_cards"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_profiles" ADD CONSTRAINT "chef_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_profiles" ADD CONSTRAINT "chef_profiles_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_order_assignments" ADD CONSTRAINT "chef_order_assignments_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_order_assignments" ADD CONSTRAINT "chef_order_assignments_chef_id_fkey" FOREIGN KEY ("chef_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_order_assignments" ADD CONSTRAINT "chef_order_assignments_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_shifts" ADD CONSTRAINT "chef_shifts_chef_id_fkey" FOREIGN KEY ("chef_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chef_shifts" ADD CONSTRAINT "chef_shifts_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "kitchen_stations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shift_logs" ADD CONSTRAINT "shift_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaves" ADD CONSTRAINT "leaves_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leaves" ADD CONSTRAINT "leaves_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "announcements" ADD CONSTRAINT "announcements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "budget_entries" ADD CONSTRAINT "budget_entries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_logs" ADD CONSTRAINT "waste_logs_ingredient_id_fkey" FOREIGN KEY ("ingredient_id") REFERENCES "ingredients"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_logs" ADD CONSTRAINT "waste_logs_menu_item_id_fkey" FOREIGN KEY ("menu_item_id") REFERENCES "menu_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "waste_logs" ADD CONSTRAINT "waste_logs_logged_by_fkey" FOREIGN KEY ("logged_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration: 20261204031223_order_special_instructions (sha256 fb70dfd377daa5a09e5774f548411864df7b6d15d6e44e5b4d1155b17211c416)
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
ALTER TABLE "orders" ADD COLUMN     "special_instructions" TEXT,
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

-- Migration: 20261204075842_razorpay_payments (sha256 645b76cadfa1b911497281389cfcda7e629c9c0397518d3645f4100e5ee6bbd0)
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

-- Migration: 20261204121500_table_qr_tokens (sha256 84a4617eec078d5a0445fe437312130a1b2cefc331f4962340010d161bcf70ef)
-- Table QR tokens: a printed card carries a signed random token with an expiry
-- instead of only a table number, so an old photograph of a card stops ordering.
-- Legacy ?table=N links keep working for tables without a minted token.

ALTER TABLE "restaurant_tables"
  ADD COLUMN "qr_token" VARCHAR(64),
  ADD COLUMN "qr_token_expires_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "restaurant_tables_qr_token_key" ON "restaurant_tables"("qr_token");

-- Migration: 20261205061355_whatsapp_automation_module (sha256 db6d0b8be12f105b21146936a154904eb78bab98727c9b653b8c0f9e20b80d47)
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

-- CreateTable
CREATE TABLE "whatsapp_accounts" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "phone_number_id" TEXT,
    "waba_id" TEXT,
    "business_name" TEXT DEFAULT '',
    "access_token" TEXT,
    "verify_token" TEXT,
    "status" TEXT NOT NULL DEFAULT 'disconnected',
    "last_error" TEXT,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_profiles" (
    "id" TEXT NOT NULL DEFAULT 'profile',
    "display_name" TEXT NOT NULL DEFAULT '',
    "about" TEXT NOT NULL DEFAULT '',
    "address" TEXT NOT NULL DEFAULT '',
    "hours" TEXT NOT NULL DEFAULT '',
    "website" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_settings" (
    "id" TEXT NOT NULL DEFAULT 'settings',
    "ai_enabled" BOOLEAN NOT NULL DEFAULT false,
    "auto_reply" BOOLEAN NOT NULL DEFAULT false,
    "business_hours_only" BOOLEAN NOT NULL DEFAULT false,
    "ai_tone" TEXT NOT NULL DEFAULT 'friendly',
    "greeting" TEXT NOT NULL DEFAULT '',
    "knowledge" TEXT NOT NULL DEFAULT '',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_contacts" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "email" TEXT,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notes" TEXT NOT NULL DEFAULT '',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_conversations" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "contact_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "unread" INTEGER NOT NULL DEFAULT 0,
    "last_message_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_messages" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "conversation_id" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "message_type" TEXT NOT NULL DEFAULT 'text',
    "status" TEXT NOT NULL DEFAULT 'sent',
    "error" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_templates" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'MARKETING',
    "language" TEXT NOT NULL DEFAULT 'en',
    "header" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "footer" TEXT NOT NULL DEFAULT '',
    "variables" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" TEXT NOT NULL DEFAULT 'draft',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_campaigns" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" TEXT NOT NULL,
    "template_id" TEXT,
    "audience_tag" TEXT NOT NULL DEFAULT '',
    "scheduled_at" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'draft',
    "recipients" INTEGER NOT NULL DEFAULT 0,
    "delivered" INTEGER NOT NULL DEFAULT 0,
    "failed" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_bots" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "name" TEXT NOT NULL,
    "keyword" TEXT NOT NULL DEFAULT '',
    "trigger_type" TEXT NOT NULL DEFAULT 'keyword',
    "reply" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "hits" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_bots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "whatsapp_team_members" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'agent',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "whatsapp_team_members_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_contacts_phone_key" ON "whatsapp_contacts"("phone");

-- CreateIndex
CREATE INDEX "whatsapp_conversations_last_message_at_idx" ON "whatsapp_conversations"("last_message_at");

-- CreateIndex
CREATE INDEX "whatsapp_conversations_status_idx" ON "whatsapp_conversations"("status");

-- CreateIndex
CREATE INDEX "whatsapp_messages_conversation_id_created_at_idx" ON "whatsapp_messages"("conversation_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_templates_name_language_key" ON "whatsapp_templates"("name", "language");

-- CreateIndex
CREATE INDEX "whatsapp_campaigns_status_idx" ON "whatsapp_campaigns"("status");

-- CreateIndex
CREATE UNIQUE INDEX "whatsapp_team_members_user_id_key" ON "whatsapp_team_members"("user_id");

-- AddForeignKey
ALTER TABLE "whatsapp_conversations" ADD CONSTRAINT "whatsapp_conversations_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "whatsapp_contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_conversation_id_fkey" FOREIGN KEY ("conversation_id") REFERENCES "whatsapp_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "whatsapp_campaigns" ADD CONSTRAINT "whatsapp_campaigns_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "whatsapp_templates"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration: 20261205061657_whatsapp_account_facts_and_wamid (sha256 20000f0472b9d577c5854823a3a434af7e12b4e35a6221beb0d42046bd85d2d7)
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

-- Migration: 20261205120000_whatsapp_app_secret (sha256 f1f8164326308f420bbae2523bb73a11a1c8957be926478b3b1bd53d1b4af034)
-- AlterTable
-- Additive and nullable: existing accounts keep working and no credential is
-- touched. `app_secret_cipher` holds a sealed Meta App Secret (AES-256-GCM,
-- WHATSAPP_ENCRYPTION_KEY); `meta_app_id` is the public app id beside it.
ALTER TABLE "whatsapp_accounts" ADD COLUMN     "meta_app_id" TEXT,
ADD COLUMN     "app_secret_cipher" TEXT;

-- Migration: 20261213090000_whatsapp_connect_verification (sha256 5a5f3fc58144f88e6c8aace3cc97a9de178bea077ed3fe6da77fd6c0c004fa2a)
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

-- Migration: 20261213120000_whatsapp_inbox_media (sha256 8b008ea1bcfee6f4abf0105ceb9aa4f44b2ac20cab041253f347c32febebf29b)
-- Inbound attachments used to be flattened into the message body as the text
-- "[image]", and Meta's media handle was dropped — so the file itself was lost
-- for good. These columns keep the handle, what the file is, and the copy this
-- workspace makes of it in its own private bucket.
ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'text',
  ADD COLUMN IF NOT EXISTS "media_id" TEXT,
  ADD COLUMN IF NOT EXISTS "media_mime" TEXT,
  ADD COLUMN IF NOT EXISTS "media_name" TEXT,
  ADD COLUMN IF NOT EXISTS "media_size" INTEGER,
  ADD COLUMN IF NOT EXISTS "media_path" TEXT;

-- Migration: 20261213150000_whatsapp_thread_tools (sha256 576ad6802ed4594e06791ac422f09ebb837985492be00e67961cb1652ba9e970)
-- Thread ownership, quoted replies and reactions.
--
-- All three are additive and nullable, so existing rows keep working: an
-- unassigned thread, a message that quotes nothing, and a message nobody has
-- reacted to are exactly what a NULL means here.

ALTER TABLE "whatsapp_conversations"
  ADD COLUMN IF NOT EXISTS "assigned_to" TEXT;

ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "quoted_id" TEXT,
  ADD COLUMN IF NOT EXISTS "reaction" TEXT;

CREATE INDEX IF NOT EXISTS "whatsapp_conversations_assigned_to_idx"
  ON "whatsapp_conversations"("assigned_to");

-- Migration: 20261213170000_whatsapp_note_authorship (sha256 b66ffd65af8d7ee3383605b1283c5f5f31751d4a8303810390757180d4eaeb90)
-- Who wrote a note, and whether it has been revised.
--
-- Both columns are additive and nullable: every message that travels has
-- neither an author nor a revision, and notes written before this migration
-- keep working as "written by someone, never edited".

ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "author_id" TEXT,
  ADD COLUMN IF NOT EXISTS "edited_at" TIMESTAMP(3);

-- Migration: 20261214090000_whatsapp_campaign_recipients (sha256 d186300362781dfa7e0eca53731820632ea5504caebf0692119348f8328d10e2)
-- Per-recipient campaign rows, and the counters that summarise them.
--
-- Additive only: every new campaign column has a default, so existing campaigns
-- keep reading as "draft, nothing queued", and the new table starts empty. The
-- old `recipients`/`delivered`/`failed` scalars stay in place because the list
-- screen and older deployments read them.

ALTER TABLE "whatsapp_campaigns"
  ADD COLUMN IF NOT EXISTS "queued"       INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "sent"         INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "read_count"   INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "skipped"      INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "started_at"   TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "finished_at"  TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "last_error"   TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "batch_size"   INTEGER NOT NULL DEFAULT 25,
  ADD COLUMN IF NOT EXISTS "rating_per_s" INTEGER NOT NULL DEFAULT 10;

CREATE TABLE IF NOT EXISTS "whatsapp_campaign_recipients" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "campaign_id" TEXT NOT NULL,
    "contact_id" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "name" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'queued',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT NOT NULL DEFAULT '',
    "meta_id" TEXT,
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "whatsapp_campaign_recipients_pkey" PRIMARY KEY ("id")
);

-- Re-enqueueing the same campaign must not duplicate a contact, so the runner
-- can insert with skipDuplicates and stay idempotent.
CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_campaign_recipients_campaign_id_contact_id_key"
  ON "whatsapp_campaign_recipients"("campaign_id", "contact_id");

-- The claim query: the oldest queued rows of one campaign.
CREATE INDEX IF NOT EXISTS "whatsapp_campaign_recipients_campaign_id_status_idx"
  ON "whatsapp_campaign_recipients"("campaign_id", "status");

-- Delivery receipts arrive with only a wamid.
CREATE INDEX IF NOT EXISTS "whatsapp_campaign_recipients_meta_id_idx"
  ON "whatsapp_campaign_recipients"("meta_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'whatsapp_campaign_recipients_campaign_id_fkey'
  ) THEN
    ALTER TABLE "whatsapp_campaign_recipients"
      ADD CONSTRAINT "whatsapp_campaign_recipients_campaign_id_fkey"
      FOREIGN KEY ("campaign_id") REFERENCES "whatsapp_campaigns"("id")
      ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- Migration: 20261214120000_whatsapp_template_submission (sha256 8fcd7f838524609243cb6a78e51c159f16e12c4ee2a86a594d2b38c0979a0b79)
-- WP1 close-out: a campaign can be priced before it is sent.
-- WP2: a template can be authored here, submitted to Meta and tracked.
--
-- Additive only: every column is nullable or has a default, so the running
-- process keeps working until the code that reads them is deployed.

ALTER TABLE "whatsapp_settings"
  ADD COLUMN IF NOT EXISTS "cost_per_message" DOUBLE PRECISION NOT NULL DEFAULT 0;

ALTER TABLE "whatsapp_templates"
  ADD COLUMN IF NOT EXISTS "meta_id" TEXT,
  ADD COLUMN IF NOT EXISTS "meta_status" TEXT,
  ADD COLUMN IF NOT EXISTS "rejected_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "submitted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "synced_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "header_type" TEXT NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS "header_media_path" TEXT,
  ADD COLUMN IF NOT EXISTS "header_media_id" TEXT,
  ADD COLUMN IF NOT EXISTS "buttons" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "body_examples" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

-- The sync tick asks for exactly this: templates Meta has not answered for yet.
CREATE INDEX IF NOT EXISTS "whatsapp_templates_status_idx"
  ON "whatsapp_templates" ("status");

-- Migration: 20261214140000_whatsapp_template_library (sha256 69ede656066963534eaef46aa4afae8c444b7fc47ff0159987ce89ffdb6ae012)
-- The template catalogue becomes a mirror of Meta's own list.
--
-- Until now `status` held a local workflow (draft/submitted/approved/rejected/
-- paused) and the component array was flattened away. Meta is the authority on
-- which templates exist and in which state, so the same columns now hold
-- Meta's own words and the component array it returned. The flat columns
-- (header/body/footer/variables/buttons/body_examples/header_type) stay, because
-- campaigns and the inbox composer read them — they are derived from
-- `components` on every write instead of being edited directly.

ALTER TABLE "whatsapp_templates"
  ADD COLUMN "parameter_format"  TEXT NOT NULL DEFAULT 'POSITIONAL',
  ADD COLUMN "quality_score"     TEXT,
  ADD COLUMN "components"        JSONB,
  ADD COLUMN "last_synced_at"    TIMESTAMP(3),
  ADD COLUMN "media_mime"        TEXT,
  ADD COLUMN "media_size"        INTEGER,
  ADD COLUMN "media_handle"      TEXT,
  ADD COLUMN "media_uploaded_at" TIMESTAMP(3);

-- The old workflow words become Meta's, so every comparison in the module can
-- speak one vocabulary. Unknown values are simply uppercased rather than
-- dropped: a row is better kept with a status nobody recognises than lost.
UPDATE "whatsapp_templates"
SET "status" = CASE lower("status")
  WHEN 'draft'     THEN 'DRAFT'
  WHEN 'submitted' THEN 'PENDING'
  WHEN 'approved'  THEN 'APPROVED'
  WHEN 'rejected'  THEN 'REJECTED'
  WHEN 'paused'    THEN 'PAUSED'
  ELSE upper("status")
END;

-- A row that has never been read back from Meta has no sync marker; the first
-- catalogue load asks for the list and stamps it.
UPDATE "whatsapp_templates"
SET "last_synced_at" = "synced_at"
WHERE "last_synced_at" IS NULL AND "synced_at" IS NOT NULL;

-- `meta_status` was the upper-case copy of the same answer; keep it aligned so
-- older screens that read it do not disagree with the new ones.
UPDATE "whatsapp_templates"
SET "meta_status" = "status"
WHERE "meta_status" IS NOT NULL AND upper("meta_status") <> "status";

ALTER TABLE "whatsapp_accounts"
  ADD COLUMN "insights_enabled_at" TIMESTAMP(3);

-- Migration: 20261214141000_whatsapp_message_template_ref (sha256 42ddacdb89677e7a5f5de47d77fa4e8f800b180ee0e1eb464d1b3a733a88f101)
-- A sent template is remembered by the name it was sent as.
--
-- The detail screen reports "unique replies": conversations that answered
-- after this template went out. Meta publishes no such metric, so it is
-- counted from this database — and that count needs to know which template a
-- message carried. The row already holds the rendered body; the name and
-- language are what identify it months later, after a body is edited.

ALTER TABLE "whatsapp_messages"
  ADD COLUMN "template_name"     TEXT,
  ADD COLUMN "template_language" TEXT;

CREATE INDEX "whatsapp_messages_template_name_idx"
  ON "whatsapp_messages" ("template_name");

-- Migration: 20261215100000_whatsapp_campaign_audience (sha256 f02d0c2a8ef08a7c1f64585b9d751d93bda3d86edd3c0b16921d2e68a8d7de97)
-- A campaign can reach two audiences, and it has to say which one.
--
-- Until now every campaign sent to the contacts carrying one tag, filled the
-- template with the recipient's name, and could not be paused. The screen this
-- feature answers to adds the other half: a list of numbers imported from a
-- spreadsheet, a value chosen per placeholder, a link per URL button, an
-- explicit opt-in for marketing templates, and a pause that keeps the queue.
--
-- All of it is additive: an existing campaign keeps its tag behaviour, its
-- rows, and its counters.

ALTER TABLE "whatsapp_campaigns"
  ADD COLUMN "audience_source"  TEXT     NOT NULL DEFAULT 'SEGMENT',
  ADD COLUMN "audience_tags"    TEXT[]   NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "variables"        JSONB    NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "button_urls"      JSONB    NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "opt_in_confirmed" BOOLEAN  NOT NULL DEFAULT false,
  ADD COLUMN "paused_at"        TIMESTAMP(3),
  ADD COLUMN "template_name"     TEXT NOT NULL DEFAULT '',
  ADD COLUMN "template_language" TEXT NOT NULL DEFAULT '',
  ADD COLUMN "template_category" TEXT NOT NULL DEFAULT '';

-- A number imported with a list keeps the reference its sheet carried, so the
-- detail table can show "CUST-1042" next to the number.
ALTER TABLE "whatsapp_contacts"
  ADD COLUMN "external_id" TEXT;

-- Migration: 20261215101000_whatsapp_campaign_recipient_receipts (sha256 49fea6b0fea1c03f5dec1336ec30af61bbe3e2071178abefb90a8830982a10da)
-- A campaign recipient keeps the two extra columns a spreadsheet may carry, and
-- the clocks a delivery receipt stamps. All additive: existing rows default to
-- empty strings and null timestamps.

ALTER TABLE "whatsapp_campaign_recipients"
  ADD COLUMN IF NOT EXISTS "email" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "external_id" TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "delivered_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "read_at" TIMESTAMP(3);

-- Migration: 20261216090000_whatsapp_bot_flows (sha256 1ef1c91d543a78b8bb32e148fef984d4714e2d904eaf7a38b7f5fa990349df7c)
-- The bot becomes a menu, not a keyword table.
--
-- The AOTMS chatbot is a tree of cards: each card is a heading, pictures,
-- files, a body and up to three buttons, and a keyword rule routes an opening
-- message into one of those cards. The whole tree is authored and saved in one
-- go, so it is kept as a single JSON document rather than a card-per-row
-- schema that would need a join to reassemble.
--
-- Two supporting columns:
--   * whatsapp_messages.payload keeps the card exactly as it was sent. A tap
--     carries only a button id, and the id is meaningless once the flow has
--     been edited — the snapshot is what lets the reply match the menu the
--     customer is looking at.
--   * whatsapp_conversations.bot_paused_until is the hand-off. A card can ask
--     for a person; the bot goes quiet on that thread until the pause lapses
--     or an operator answers.

CREATE TABLE "whatsapp_bot_flows" (
  "id"         TEXT NOT NULL,
  "scope"      TEXT NOT NULL DEFAULT 'account',
  "data"       JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_bot_flows_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "whatsapp_bot_flows_scope_key" ON "whatsapp_bot_flows" ("scope");

ALTER TABLE "whatsapp_messages"
  ADD COLUMN IF NOT EXISTS "payload" JSONB;

ALTER TABLE "whatsapp_conversations"
  ADD COLUMN IF NOT EXISTS "bot_paused_until" TIMESTAMP(3);

-- Migration: 20261216090500_whatsapp_bot_flows_id_default (sha256 44b4d82133ecae62971749ac4e79e4d46930a3b1a5bbccf6d641bd0e77b3ea63)
-- Every id in this schema is generated by the database, not by the caller.
--
-- The table above was created without that default, so Prisma's insert — which
-- deliberately omits the column — arrived with a null primary key. This puts the
-- same expression on it that every other table carries.

ALTER TABLE "whatsapp_bot_flows"
  ALTER COLUMN "id" SET DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24);

-- Migration: 20261216100000_whatsapp_assistant (sha256 4e737345480e7a68b1cdff9c12d97aeadf4fe36b8b2ceab4152a40acac747e7b)
-- The assistant becomes something that reads material, not one 8,000-character
-- note.
--
-- The standalone product stores an agent, the files it was trained on and the
-- chunks those files were split into. The restaurant has one assistant, so the
-- agent row is a singleton (`id = 'assistant'`) and the sources and chunks hang
-- off it directly.
--
--   * whatsapp_assistant  — the owner's prompt, reply ceiling, escalation
--     words and the TEST/LIVE gate. One row.
--   * whatsapp_assistant_sources — a typed note or an uploaded file. `body` is
--     the extracted text the chunker reads; the original sits in the private
--     bucket so it can be opened again.
--   * whatsapp_assistant_chunks — the split text, with the page, sheet or row
--     range a citation quotes.
--   * whatsapp_assistant_runs — every question asked, answered or skipped, so
--     the activity table can explain a silence.
--
-- `replaces_source_id` is a plain column rather than a foreign key: retiring a
-- predecessor must never delete its successor in a cascade.

CREATE TABLE "whatsapp_assistant" (
  "id"                TEXT NOT NULL DEFAULT 'assistant',
  "name"              TEXT NOT NULL DEFAULT 'Biryani Box assistant',
  "description"       TEXT NOT NULL DEFAULT '',
  "system_prompt"     TEXT NOT NULL DEFAULT '',
  "max_reply_chars"   INTEGER NOT NULL DEFAULT 900,
  "escalate_keywords" TEXT[] DEFAULT ARRAY[]::TEXT[],
  "is_active"         BOOLEAN NOT NULL DEFAULT false,
  "reply_mode"        TEXT NOT NULL DEFAULT 'LIVE',
  "allowed_numbers"   TEXT[] DEFAULT ARRAY[]::TEXT[],
  "updated_at"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "whatsapp_assistant_sources" (
  "id"                 TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "kind"               TEXT NOT NULL DEFAULT 'TEXT',
  "title"              TEXT NOT NULL,
  "mime"               TEXT,
  "size"               INTEGER NOT NULL DEFAULT 0,
  "body"               TEXT NOT NULL DEFAULT '',
  "storage_path"       TEXT,
  "status"             TEXT NOT NULL DEFAULT 'READY',
  "error"              TEXT,
  "char_count"         INTEGER NOT NULL DEFAULT 0,
  "chunk_count"        INTEGER NOT NULL DEFAULT 0,
  "indexed_at"         TIMESTAMP(3),
  "meta"               JSONB,
  "replaces_source_id" TEXT,
  "created_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"         TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_sources_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_assistant_sources_status_idx" ON "whatsapp_assistant_sources" ("status");

CREATE TABLE "whatsapp_assistant_chunks" (
  "id"         TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "source_id"  TEXT NOT NULL,
  "text"       TEXT NOT NULL,
  "page"       INTEGER,
  "sheet"      TEXT,
  "row_from"   INTEGER,
  "row_to"     INTEGER,
  "heading"    TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_chunks_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_assistant_chunks_source_id_idx" ON "whatsapp_assistant_chunks" ("source_id");

ALTER TABLE "whatsapp_assistant_chunks"
  ADD CONSTRAINT "whatsapp_assistant_chunks_source_id_fkey"
  FOREIGN KEY ("source_id") REFERENCES "whatsapp_assistant_sources" ("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "whatsapp_assistant_runs" (
  "id"              TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "kind"            TEXT NOT NULL DEFAULT 'PLAYGROUND',
  "status"          TEXT NOT NULL DEFAULT 'SENT',
  "reason"          TEXT,
  "conversation_id" TEXT,
  "question"        TEXT NOT NULL DEFAULT '',
  "answer"          TEXT NOT NULL DEFAULT '',
  "citations"       JSONB,
  "via"             TEXT,
  "latency_ms"      INTEGER NOT NULL DEFAULT 0,
  "error"           TEXT,
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "whatsapp_assistant_runs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "whatsapp_assistant_runs_created_at_idx" ON "whatsapp_assistant_runs" ("created_at");

-- Migration: 20261216120000_order_addon_tracking (sha256 88d3a38fa2f5e25f4bef0be2c04e8ada7beb277e2292f80923efd2ac6ef1e039)
-- Order add-on / removal tracking:
-- orders.removed_items keeps the lines (and quantities) the kitchen took off
-- as unavailable even after the order_items rows are deleted or reduced, and
-- order_items.added_quantity marks how many units on a line came from a later
-- add-on ("Add Items" from WhatsApp) so every order view can tell what was
-- added after the first order.

ALTER TABLE "orders"
  ADD COLUMN "removed_items" JSONB;

ALTER TABLE "order_items"
  ADD COLUMN "added_quantity" INTEGER NOT NULL DEFAULT 0;

-- Migration: 20261216160000_order_cancel_info (sha256 902f43dec25af5a6c6fa5f7d2979809663f4f49e9eee5e04d75ddeb1bcb2f577)
-- Order cancellation audit:
-- orders.cancelled_at / cancelled_by / cancel_reason are written whenever an
-- order moves to "cancelled" (customer 2-minute window, staff cancel, chef
-- reject, confirmation timeout) so every dashboard, history and order card can
-- show who cancelled it and why instead of the order just disappearing.

ALTER TABLE "orders"
  ADD COLUMN "cancelled_at" TIMESTAMP(3),
  ADD COLUMN "cancelled_by" TEXT,
  ADD COLUMN "cancel_reason" TEXT;

-- Migration: 20261218120000_order_bill_handoff (sha256 27a8dc648afe0b8941355ae67eab262de1a07951c87913d3b9a12f56bfc1f898)
-- Order bill hand-off:
-- orders.bill_sent_at is stamped when the waiter generates the bill after
-- serving the food. The itemised bill goes to the guest on WhatsApp with three
-- payment buttons (CASH / UPI ID / QR); the ticket then moves to Bill Paid,
-- which sends the customer a thank-you message.

ALTER TABLE "orders"
  ADD COLUMN "bill_sent_at" TIMESTAMP(3);

-- Migration: 20261221090000_rider_device_tokens (sha256 647049cfe230ed1c5f935d24bfa91bf3a0bf30ec9708450064e43c036db41239)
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

-- Migration: 20261221120000_rider_app_foundation (sha256 39210a3156013563bcbad27f2d39be0c4cff65da8177274b87e6492a0fda7a55)
-- Rider mobile app — Step 3 backend foundation.
-- Additive only: every existing table, column and flow on the web ERP is
-- untouched. Applied with `npx prisma migrate deploy` against Supabase.

-- 1) rider_profiles — one row per rider with the app-registration extras that
--    do not already live on users (licence, vehicle registration, documents,
--    availability, approval status mirror).
CREATE TABLE "rider_profiles" (
  "id"                          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "user_id"                     TEXT NOT NULL,
  "vehicle_registration_number" VARCHAR(30),
  "vehicle_model"               VARCHAR(80),
  "licence_number"              VARCHAR(40),
  "licence_expiry"              TIMESTAMP(3),
  "profile_photo_url"           VARCHAR(500),
  "licence_document_url"        VARCHAR(500),
  "id_document_url"             VARCHAR(500),
  "rc_document_url"             VARCHAR(500),
  "bank_account_holder"         VARCHAR(100),
  "bank_name"                   VARCHAR(100),
  "upi_id"                      VARCHAR(100),
  "is_online"                   BOOLEAN NOT NULL DEFAULT false,
  "last_online_at"              TIMESTAMP(3),
  "status"                      VARCHAR(20) NOT NULL DEFAULT 'pending',
  "review_note"                 VARCHAR(300),
  "total_distance_km"           DOUBLE PRECISION NOT NULL DEFAULT 0,
  "created_at"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"                  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "rider_profiles_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "rider_profiles_user_id_key" ON "rider_profiles" ("user_id");

ALTER TABLE "rider_profiles"
  ADD CONSTRAINT "rider_profiles_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 2) deliveries — request expiry, prompt sub-state timestamps, pickup /
--    delivery OTPs (plain codes never returned to the rider app), failure
--    fields and the incentive column for later earnings breakdowns.
ALTER TABLE "deliveries"
  ADD COLUMN "expires_at"               TIMESTAMP(3),
  ADD COLUMN "reached_restaurant_at"    TIMESTAMP(3),
  ADD COLUMN "reached_customer_at"      TIMESTAMP(3),
  ADD COLUMN "pickup_otp"               VARCHAR(10),
  ADD COLUMN "pickup_otp_expires"       TIMESTAMP(3),
  ADD COLUMN "pickup_otp_verified_at"   TIMESTAMP(3),
  ADD COLUMN "delivery_otp"             VARCHAR(10),
  ADD COLUMN "delivery_otp_expires"     TIMESTAMP(3),
  ADD COLUMN "delivery_otp_verified_at" TIMESTAMP(3),
  ADD COLUMN "failure_reason"           VARCHAR(200),
  ADD COLUMN "proof_of_delivery_url"    VARCHAR(500),
  ADD COLUMN "incentive"                DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 3) delivery_status_history — one row per status transition / counter dispatch.
CREATE TABLE "delivery_status_history" (
  "id"              TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "delivery_id"     TEXT NOT NULL,
  "previous_status" TEXT,
  "new_status"      TEXT NOT NULL,
  "rider_id"        TEXT,
  "lat"             DOUBLE PRECISION,
  "lng"             DOUBLE PRECISION,
  "remarks"         VARCHAR(300),
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "delivery_status_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "delivery_status_history_delivery_id_created_at_idx"
  ON "delivery_status_history" ("delivery_id", "created_at");

ALTER TABLE "delivery_status_history"
  ADD CONSTRAINT "delivery_status_history_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_status_history"
  ADD CONSTRAINT "delivery_status_history_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 4) delivery_issues — problems reported by a rider at pickup or delivery.
CREATE TABLE "delivery_issues" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "delivery_id" TEXT NOT NULL,
  "order_id"    TEXT,
  "rider_id"    TEXT NOT NULL,
  "issue_type"  VARCHAR(50) NOT NULL,
  "description" TEXT,
  "image_url"   VARCHAR(500),
  "status"      VARCHAR(20) NOT NULL DEFAULT 'open',
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "delivery_issues_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "delivery_issues_delivery_id_idx" ON "delivery_issues" ("delivery_id");
CREATE INDEX "delivery_issues_rider_id_created_at_idx" ON "delivery_issues" ("rider_id", "created_at");

ALTER TABLE "delivery_issues"
  ADD CONSTRAINT "delivery_issues_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_issues"
  ADD CONSTRAINT "delivery_issues_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5) cash_reconciliations — rider cash handover at the end of a shift.
CREATE TABLE "cash_reconciliations" (
  "id"                  TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "rider_id"            TEXT NOT NULL,
  "delivery_ids"        TEXT[] DEFAULT ARRAY[]::TEXT[],
  "collected_amount"    DOUBLE PRECISION NOT NULL DEFAULT 0,
  "submitted_amount"    DOUBLE PRECISION NOT NULL DEFAULT 0,
  "difference"          DOUBLE PRECISION NOT NULL DEFAULT 0,
  "verification_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
  "notes"               VARCHAR(300),
  "reconciled_by"       TEXT,
  "reconciled_at"       TIMESTAMP(3),
  "created_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"          TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "cash_reconciliations_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cash_reconciliations_rider_id_created_at_idx"
  ON "cash_reconciliations" ("rider_id", "created_at");

ALTER TABLE "cash_reconciliations"
  ADD CONSTRAINT "cash_reconciliations_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migration: 20261221140000_delivery_request_management (sha256 33381813b55398a41d9c75e809dc62d284a256eb8331523b925ddc3bf5d50df6)
-- Rider mobile app — Step 6 delivery request management.
-- Additive only: existing tables, columns and web Rider Hub flows stay intact.

-- 1) deliveries.expired_at — stamped once when a pending request passes its
--    expires_at, so auto-expiry is recorded and logged a single time.
ALTER TABLE "deliveries"
  ADD COLUMN "expired_at" TIMESTAMP(3);

CREATE INDEX "deliveries_status_expires_at_idx"
  ON "deliveries" ("status", "expires_at");

-- 2) delivery_skips — one row per rider per delivery holding the skip/reject
--    reason. `deliveries.rejected_by` remains the fast "do not offer again" flag.
CREATE TABLE "delivery_skips" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "delivery_id" TEXT NOT NULL,
  "rider_id"    TEXT NOT NULL,
  "reason"      VARCHAR(200),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "delivery_skips_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "delivery_skips_delivery_id_rider_id_key"
  ON "delivery_skips" ("delivery_id", "rider_id");

CREATE INDEX "delivery_skips_rider_id_created_at_idx"
  ON "delivery_skips" ("rider_id", "created_at");

ALTER TABLE "delivery_skips"
  ADD CONSTRAINT "delivery_skips_delivery_id_fkey"
  FOREIGN KEY ("delivery_id") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "delivery_skips"
  ADD CONSTRAINT "delivery_skips_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migration: 20261221150000_delivery_handover (sha256 d3ec327aef1e0c6c8bd362ef75202314c7d15e822a1d3a32dd1b8d0cd4407c05)
-- Rider mobile app — Step 8 delivery management / handover.
-- Additive only: existing tables, columns and web Rider Hub flows stay intact.

-- 1) deliveries.return_status — return-to-restaurant workflow after a failed
--    delivery. The delivery status itself stays 'failed'; this tracks the
--    parcel: null (not collected) | return_initiated | returned.
ALTER TABLE "deliveries"
  ADD COLUMN "return_status" VARCHAR(30);

-- Migration: 20261221170000_step9_earnings_support (sha256 20aa0aa8ac9a6e473516c1a26849a5fad8898d4e287e0f590a792f51b33e59d3)
-- Rider mobile app — Step 9 status lifecycle close-out, earnings + support/SOS.
-- Additive only: existing tables, columns and web Rider Hub flows stay intact.

-- 1) deliveries.bonus — rider bonus beyond delivery_fee (incentive already exists).
ALTER TABLE "deliveries"
  ADD COLUMN "bonus" DOUBLE PRECISION NOT NULL DEFAULT 0;

-- 2) support_tickets — rider support / issue tickets with manager replies.
CREATE TABLE "support_tickets" (
  "id"          TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "rider_id"    TEXT NOT NULL,
  "delivery_id" TEXT,
  "order_id"    TEXT,
  "category"    VARCHAR(30) NOT NULL DEFAULT 'other',
  "subject"     VARCHAR(150) NOT NULL,
  "description" TEXT NOT NULL,
  "priority"    VARCHAR(20) NOT NULL DEFAULT 'normal',
  "status"      VARCHAR(20) NOT NULL DEFAULT 'open',
  "reply"       TEXT,
  "replied_by"  TEXT,
  "replied_at"  TIMESTAMP(3),
  "resolved_at" TIMESTAMP(3),
  "created_at"  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"  TIMESTAMP(3) NOT NULL,

  CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_tickets_rider_id_created_at_idx"
  ON "support_tickets" ("rider_id", "created_at");

CREATE INDEX "support_tickets_status_idx"
  ON "support_tickets" ("status");

ALTER TABLE "support_tickets"
  ADD CONSTRAINT "support_tickets_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 3) sos_alerts — emergency SOS escalations from riders, acknowledged/resolved by managers.
CREATE TABLE "sos_alerts" (
  "id"              TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  "rider_id"        TEXT NOT NULL,
  "delivery_id"     TEXT,
  "order_id"        TEXT,
  "lat"             DOUBLE PRECISION,
  "lng"             DOUBLE PRECISION,
  "address"         VARCHAR(300),
  "message"         VARCHAR(300),
  "status"          VARCHAR(20) NOT NULL DEFAULT 'open',
  "acknowledged_by" TEXT,
  "acknowledged_at" TIMESTAMP(3),
  "resolved_by"     TEXT,
  "resolved_at"     TIMESTAMP(3),
  "resolution_note" VARCHAR(300),
  "created_at"      TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at"      TIMESTAMP(3) NOT NULL,

  CONSTRAINT "sos_alerts_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "sos_alerts_rider_id_created_at_idx"
  ON "sos_alerts" ("rider_id", "created_at");

CREATE INDEX "sos_alerts_status_idx"
  ON "sos_alerts" ("status");

ALTER TABLE "sos_alerts"
  ADD CONSTRAINT "sos_alerts_rider_id_fkey"
  FOREIGN KEY ("rider_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Migration: 20261221180000_step10_shift_break (sha256 c976fdf29bb27947ceacb4f985eeb44178ffb185b4760daa93177a3dad105359)
-- Rider mobile app — Step 10 shift breaks (working hours + break time).
-- Additive only: existing shift_logs rows default to 0 break minutes.

ALTER TABLE "shift_logs"
  ADD COLUMN "break_started_at" TIMESTAMP(3),
  ADD COLUMN "break_minutes" INTEGER NOT NULL DEFAULT 0;

-- Migration: 20261222100000_user_supabase_mfa (sha256 285fea1187ba3bb2930f0c2898f46591a53c226788145ae876238188c7f4f445)
-- Two-step login (authenticator app TOTP via Supabase Auth).
-- supabase_uid links an app user to its auth.users record; mfa_enabled mirrors
-- whether a verified TOTP factor exists so login can take the fast path.
-- Additive only.

ALTER TABLE "users"
  ADD COLUMN "supabase_uid" TEXT,
  ADD COLUMN "mfa_enabled" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "users_supabase_uid_key" ON "users"("supabase_uid");

-- Migration: 20261223120000_coupons_server_validation (sha256 8e90cac04da7b715753504c1dbd205b373c22149192bd3cae513fbafff84ce92)
-- Server-validated reward coupons + reward spend ledger (closes A-01).
-- Coupons are now issued by the server at each ₹1000 spend milestone and claimed
-- atomically when an order is placed; the ledger lets a cancellation reverse
-- exactly the spend that order added. Additive only.

-- CreateTable
CREATE TABLE "coupons" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "code" TEXT NOT NULL,
    "user_id" TEXT,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "percent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "min_order" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "max_discount" DOUBLE PRECISION,
    "source" TEXT NOT NULL DEFAULT 'reward',
    "cycle" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'active',
    "earned_order_id" TEXT,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "used_at" TIMESTAMP(3),
    "used_order_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reward_ledger" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "user_id" TEXT NOT NULL,
    "order_id" TEXT,
    "amount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "reversed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "reward_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "coupons_code_key" ON "coupons"("code");

-- CreateIndex
CREATE INDEX "coupons_user_id_status_idx" ON "coupons"("user_id", "status");

-- CreateIndex
CREATE INDEX "coupons_used_order_id_idx" ON "coupons"("used_order_id");

-- CreateIndex
CREATE INDEX "coupons_earned_order_id_idx" ON "coupons"("earned_order_id");

-- CreateIndex
CREATE UNIQUE INDEX "reward_ledger_order_id_key" ON "reward_ledger"("order_id");

-- CreateIndex
CREATE INDEX "reward_ledger_user_id_created_at_idx" ON "reward_ledger"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_used_order_id_fkey" FOREIGN KEY ("used_order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reward_ledger" ADD CONSTRAINT "reward_ledger_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Migration: 20261223150000_user_token_version (sha256 fb87c8a6cb35228ef6b4b73b1707c39eed35c26622731f0b5b309c9087dcf74c)
-- Add a per-user token version so existing JWTs can be revoked on logout,
-- password change and authenticator reset.
ALTER TABLE "users" ADD COLUMN "token_version" INTEGER NOT NULL DEFAULT 0;

-- Migration: 20261223190000_rebrand_assistant_default (sha256 68c1d1a157d472fcbfc79baace5cc2c1d2ae5b2522ca3ec20cec17ddb76b9c35)
-- Rebrand the WhatsApp assistant's default name from "Biryani Box assistant"
-- to "AOTMS ERP assistant", including the singleton row if it still carries the
-- untouched default.

ALTER TABLE "whatsapp_assistant" ALTER COLUMN "name" SET DEFAULT 'AOTMS ERP assistant';

UPDATE "whatsapp_assistant"
SET "name" = 'AOTMS ERP assistant'
WHERE "id" = 'assistant' AND "name" = 'Biryani Box assistant';

-- Migration: 20261224120000_review_management (sha256 34f2d97e9503ba6fff21b0341d9d50843986f117afdac1d16477d6a575d55947)
-- CreateTable
CREATE TABLE "review_requests" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "order_id" TEXT NOT NULL,
    "order_number" TEXT,
    "customer_id" TEXT,
    "customer_name" VARCHAR(120),
    "whatsapp_number" VARCHAR(20),
    "order_type" VARCHAR(20),
    "message_type" VARCHAR(30) NOT NULL DEFAULT 'review_request',
    "feedback_token" VARCHAR(64) NOT NULL,
    "feedback_url" TEXT,
    "meta_message_id" TEXT,
    "whatsapp_message_id" TEXT,
    "sending_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "delivery_status" VARCHAR(20) NOT NULL DEFAULT 'pending',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "last_attempt_at" TIMESTAMP(3),
    "next_retry_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "delivered_at" TIMESTAMP(3),
    "error_details" TEXT,
    "feedback_received_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "review_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "customer_reviews" (
    "id" TEXT NOT NULL DEFAULT substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "customer_id" TEXT,
    "order_id" TEXT,
    "request_id" TEXT,
    "customer_name" VARCHAR(120),
    "whatsapp_number" VARCHAR(20),
    "order_type" VARCHAR(20),
    "rating" INTEGER NOT NULL,
    "feedback_text" TEXT,
    "feedback_token" VARCHAR(64),
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentiment" VARCHAR(20) NOT NULL DEFAULT 'positive',
    "feedback_status" VARCHAR(20) NOT NULL DEFAULT 'new',
    "resolution_status" VARCHAR(20) NOT NULL DEFAULT 'none',
    "resolution_notes" TEXT,
    "resolved_at" TIMESTAMP(3),
    "follow_up_required" BOOLEAN NOT NULL DEFAULT false,
    "public_display" BOOLEAN NOT NULL DEFAULT false,
    "approved_at" TIMESTAMP(3),
    "approved_by" TEXT,
    "assigned_staff_id" TEXT,
    "internal_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "customer_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "review_requests_order_id_key" ON "review_requests"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_requests_feedback_token_key" ON "review_requests"("feedback_token");

-- CreateIndex
CREATE INDEX "review_requests_sending_status_next_retry_at_idx" ON "review_requests"("sending_status", "next_retry_at");

-- CreateIndex
CREATE INDEX "review_requests_meta_message_id_idx" ON "review_requests"("meta_message_id");

-- CreateIndex
CREATE INDEX "review_requests_created_at_idx" ON "review_requests"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "customer_reviews_order_id_key" ON "customer_reviews"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_reviews_request_id_key" ON "customer_reviews"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "customer_reviews_feedback_token_key" ON "customer_reviews"("feedback_token");

-- CreateIndex
CREATE INDEX "customer_reviews_submitted_at_idx" ON "customer_reviews"("submitted_at");

-- CreateIndex
CREATE INDEX "customer_reviews_rating_idx" ON "customer_reviews"("rating");

-- CreateIndex
CREATE INDEX "customer_reviews_order_type_idx" ON "customer_reviews"("order_type");

-- CreateIndex
CREATE INDEX "customer_reviews_feedback_status_idx" ON "customer_reviews"("feedback_status");

-- CreateIndex
CREATE INDEX "customer_reviews_public_display_idx" ON "customer_reviews"("public_display");

-- CreateIndex
CREATE INDEX "customer_reviews_sentiment_idx" ON "customer_reviews"("sentiment");

-- CreateIndex
CREATE INDEX "customer_reviews_assigned_staff_id_idx" ON "customer_reviews"("assigned_staff_id");

-- AddForeignKey
ALTER TABLE "review_requests" ADD CONSTRAINT "review_requests_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_requests" ADD CONSTRAINT "review_requests_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "review_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_customer_id_fkey" FOREIGN KEY ("customer_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_assigned_staff_id_fkey" FOREIGN KEY ("assigned_staff_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "customer_reviews" ADD CONSTRAINT "customer_reviews_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Allow PostgREST service_role to import/read rows through the Supabase REST API.
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;

NOTIFY pgrst, 'reload schema';
