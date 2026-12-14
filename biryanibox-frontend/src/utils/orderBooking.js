// What a booking leaves behind.
//
// The customer gives a name, a phone number and an email before the order is
// sent to the kitchen. Those three become a lead the restaurant can message
// later, and the lines they ordered become one note in the chatbot session.
//
// Nothing here is sent to the customer: the note is a database row the
// assistant reads, so it is composed on the client from the same cart the
// order is placed from — the cart is cleared the moment the order exists.

const RUPEES = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ₹1,29,999.00 — grouped, two decimals, never a float tail. */
export function rupees(value) {
  return RUPEES.format(Number(value) || 0);
}

/**
 * The cart as the order payload sees it, priced per line.
 *
 * The unit price is the menu's own price; the line total is what the customer
 * pays for that many, so a stored note never has to multiply anything again.
 */
export function bookedItems(cart) {
  return (Array.isArray(cart) ? cart : []).map((line) => {
    const quantity = Math.max(1, Number(line?.quantity) || 1);
    const unit = Number(line?.price) || 0;

    return {
      name: String(line?.name ?? 'Item').trim(),
      quantity,
      unit_price: Number(unit.toFixed(2)),
      line_total: Number((unit * quantity).toFixed(2)),
    };
  });
}

/** How the order reads in a sentence: dine-in, takeaway, pickup, delivery. */
const ORDER_LABEL = {
  'dine-in': 'Dine-in',
  dinein: 'Dine-in',
  takeaway: 'Takeaway',
  pickup: 'Pickup',
  delivery: 'Home delivery',
};

/**
 * The greeting the chatbot session keeps.
 *
 * Item names and prices are written out in full because this note is the only
 * place the assistant reads what was ordered; the total is the amount the
 * customer is actually paying, after coupons and gift cards.
 */
export function bookingGreeting({ name, items, total, orderType, tableNumber }) {
  const who = String(name || '').trim();
  const parts = [who ? `Thank You For Ordering, ${who}!` : 'Thank You For Ordering!'];
  const lines = (items || []).map(
    (item) => `${item.name} × ${item.quantity} — ${rupees(item.line_total)}`,
  );

  if (lines.length > 0) parts.push('', ...lines);

  parts.push('', `Total: ${rupees(total)}`);

  const where = [ORDER_LABEL[orderType] ?? orderType, tableNumber].filter(Boolean).join(' · ');

  if (where) parts.push(where);

  return parts.join('\n');
}
