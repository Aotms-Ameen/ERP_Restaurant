-- Order cancellation audit:
-- orders.cancelled_at / cancelled_by / cancel_reason are written whenever an
-- order moves to "cancelled" (customer 2-minute window, staff cancel, chef
-- reject, confirmation timeout) so every dashboard, history and order card can
-- show who cancelled it and why instead of the order just disappearing.

ALTER TABLE "orders"
  ADD COLUMN "cancelled_at" TIMESTAMP(3),
  ADD COLUMN "cancelled_by" TEXT,
  ADD COLUMN "cancel_reason" TEXT;
