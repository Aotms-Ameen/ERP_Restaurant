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
