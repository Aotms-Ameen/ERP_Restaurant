-- Order bill hand-off:
-- orders.bill_sent_at is stamped when the waiter generates the bill after
-- serving the food. The itemised bill goes to the guest on WhatsApp with three
-- payment buttons (CASH / UPI ID / QR); the ticket then moves to Bill Paid,
-- which sends the customer a thank-you message.

ALTER TABLE "orders"
  ADD COLUMN "bill_sent_at" TIMESTAMP(3);
