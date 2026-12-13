// What an order leaves behind, written down.
//
// The customer who orders at a table or at the counter has already given a
// name, a number and an email. Those become a lead the restaurant can message
// later, and the lines they ordered become one note in that lead's chat
// session — the greeting that says what was ordered and what it came to.
//
// Nothing here sends a message. A greeting on WhatsApp would need an approved
// template and would cost money per conversation; the note is a database row
// the staff reads in the inbox and the AI assistant reads as history. Its
// `meta_id` is null so the receipt sweep never touches it, and its `payload`
// carries the priced lines so the Leads screen can show the order rather than
// re-parsing a sentence.
//
// The caller is the customer's own browser, so this route is public. It accepts
// only what a booking needs and answers with ids — no workspace data is read
// back through it.
const express = require('express');

const prisma = require('../config/prisma');
const inboxBus = require('../utils/inboxBus');
const { normaliseWaId } = require('../utils/phone');

const router = express.Router();

const RUPEES = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const ORDER_LABEL = {
  'dine-in': 'Dine-in',
  dinein: 'Dine-in',
  takeaway: 'Takeaway',
  pickup: 'Pickup',
  delivery: 'Home delivery',
};

/** A price, or nothing. Never NaN, never a float tail, never a guess. */
const money = (value) => {
  const number = Number(value);

  return Number.isFinite(number) && number > 0 ? Number(number.toFixed(2)) : 0;
};

/**
 * The store's own country for a bare ten-digit mobile.
 *
 * Every guest who orders at a table types `98765 43210`, but WhatsApp reports
 * the same person as `919876543210`. Storing the ten digits as typed would put
 * this lead on one row and that customer's chat on another, so the country
 * code is added here — and only here, for the storefront, where the country is
 * not a guess. utils/phone.js still refuses to invent one for a campaign.
 */
const withCountry = (digits) => (digits && /^\d{10}$/.test(digits) ? `91${digits}` : digits);

/** The cart as the note records it: one line per item, priced per line. */
const pricedLines = (raw) => (Array.isArray(raw) ? raw : [])
  .slice(0, 60)
  .map((line) => {
    const quantity = Math.max(1, Math.trunc(Number(line?.quantity) || 1));
    const unit = money(line?.unit_price);

    return {
      name: String(line?.name ?? 'Item').trim().slice(0, 120) || 'Item',
      quantity,
      unit_price: unit,
      line_total: money(line?.line_total) || Number((unit * quantity).toFixed(2)),
    };
  });

/**
 * The greeting, composed here only when the caller did not send one.
 *
 * The browser already builds this sentence (utils/orderBooking.js) because the
 * cart is cleared the moment the order exists; this copy is the fallback that
 * keeps an API caller from storing a note that says nothing.
 */
const composeNote = ({ name, items, total, orderType, tableNumber }) => {
  const parts = [name ? `Thank You For Ordering, ${name}!` : 'Thank You For Ordering!'];
  const lines = items.map((item) => `${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`);

  if (lines.length > 0) parts.push('', ...lines);

  parts.push('', `Total: ${RUPEES.format(total)}`);

  const where = [ORDER_LABEL[orderType] ?? orderType, tableNumber].filter(Boolean).join(' · ');

  if (where) parts.push(where);

  return parts.join('\n');
};

// POST /api/leads/order-booking
//
// Answers `{ success, data: { lead_id, conversation_id, note_id } }`. The
// customer's browser does not wait for it, so it must be honest about failure
// rather than half-write: the contact and the conversation are created before
// the note, and a retry after a failed note lands on the same rows.
router.post('/order-booking', async (req, res, next) => {
  try {
    const phone = withCountry(normaliseWaId(req.body?.phone));

    if (!phone) {
      return res.status(400).json({
        success: false,
        message: 'A phone number with its country code is required',
      });
    }

    const items = pricedLines(req.body?.items);

    if (items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'An order without items cannot be recorded',
      });
    }

    const name = String(req.body?.name || '').trim().slice(0, 120);
    const email = String(req.body?.email || '').trim().slice(0, 160) || null;
    const orderType = String(req.body?.order_type || '').trim().slice(0, 30);
    const tableNumber = String(req.body?.table_number || '').trim().slice(0, 20);
    const paymentMethod = String(req.body?.payment_method || '').trim().slice(0, 30);
    // The total the customer is actually paying, after coupons and gift cards.
    // Only when the caller omitted it does the sum of the lines stand in.
    const total = money(req.body?.total)
      || Number(items.reduce((sum, line) => sum + line.line_total, 0).toFixed(2));

    const body = String(req.body?.note || '').trim().slice(0, 4000)
      || composeNote({ name, items, total, orderType, tableNumber });

    // The lead. A name or email already on the contact is never overwritten:
    // it came from the customer's own profile or from an operator, and this
    // booking is the weaker source.
    let contact = await prisma.whatsAppContact.findUnique({ where: { phone } });

    if (!contact) {
      try {
        contact = await prisma.whatsAppContact.create({ data: { phone, name, email } });
      } catch (err) {
        // Two orders placed at once from the same number: the second insert
        // loses the unique index, and the winner's row is the one to use.
        if (err?.code !== 'P2002') throw err;

        contact = await prisma.whatsAppContact.findUnique({ where: { phone } });
      }
    } else {
      const fill = {};

      if (!contact.name && name) fill.name = name;
      if (!contact.email && email) fill.email = email;

      if (Object.keys(fill).length > 0) {
        contact = await prisma.whatsAppContact.update({ where: { id: contact.id }, data: fill });
      }
    }

    if (!contact) {
      return res.status(503).json({
        success: false,
        message: 'The lead could not be stored — try the order again',
      });
    }

    // The session this booking speaks into. Reuse an open thread, the same way
    // the inbound webhook does, so the customer's own messages continue the
    // conversation rather than starting a second one beside it.
    let conversation = await prisma.whatsAppConversation.findFirst({
      where: { contact_id: contact.id, status: 'open' },
      orderBy: { last_message_at: 'desc' },
    });

    if (!conversation) {
      conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });
    }

    const note = await prisma.whatsAppMessage.create({
      data: {
        conversation_id: conversation.id,
        direction: 'out',
        message_type: 'note',
        kind: 'note',
        status: 'sent',
        // Deliberately null: nothing was handed to Meta, so no delivery receipt
        // can ever arrive for it and the receipt sweep must skip it.
        meta_id: null,
        body,
        payload: {
          source: 'order-booking',
          items,
          total,
          order_type: orderType || null,
          table_number: tableNumber || null,
          payment_method: paymentMethod || null,
          customer_name: name || null,
        },
      },
    });

    // A note is not a customer message, so `unread` stays where it was — but
    // the thread did move, and the inbox list sorts on that.
    await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { last_message_at: note.created_at, status: 'open' },
    });

    // Open inboxes re-read the thread instead of waiting for their next poll.
    try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

    return res.status(201).json({
      success: true,
      data: {
        lead_id: contact.id,
        conversation_id: conversation.id,
        note_id: note.id,
      },
      message: 'The order is on the lead',
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
