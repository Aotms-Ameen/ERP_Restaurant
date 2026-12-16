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

