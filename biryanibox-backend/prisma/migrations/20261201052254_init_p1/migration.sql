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
