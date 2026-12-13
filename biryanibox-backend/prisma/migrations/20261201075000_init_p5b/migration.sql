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
