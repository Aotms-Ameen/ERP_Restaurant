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
