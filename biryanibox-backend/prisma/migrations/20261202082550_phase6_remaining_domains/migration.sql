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
