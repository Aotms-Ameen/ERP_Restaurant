// What an order leaves behind, written down — and what the customer is told.
//
// The customer who orders at a table or at the counter has already given a
// name, a number and an email. Those become a lead the restaurant can message
// later, and the lines they ordered become one note in that lead's chat
// session: the greeting that says what was ordered and what it came to.
//
// The note is the team's copy. Its `meta_id` is null so the receipt sweep never
// touches it, and its `payload` carries the priced lines so the Leads screen can
// show the order rather than re-parsing a sentence.
//
// The customer's copy is a real message sent underneath it, and only while their
// 24-hour window is open — WhatsApp refuses a free-form message after that, and
// an approved template is the only way through. Whether it went out is stamped
// back onto the note, so the Leads screen never has to guess which happened.
//
// The caller is the customer's own browser, so this route is public. It accepts
// only what a booking needs and answers with ids — no workspace data is read
// back through it.
const express = require('express');

const prisma = require('../config/prisma');
const inboxBus = require('../utils/inboxBus');
const wa = require('../services/whatsappService');
const botFlowService = require('../services/whatsappBotFlow');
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

/**
 * WhatsApp's customer service window: a free-form message is accepted for this
 * long after the customer's own last message, and not a minute longer.
 */
const WINDOW_MS = 24 * 60 * 60 * 1000;

/** A retried booking must not send the same confirmation twice. */
const DUPLICATE_MS = 2 * 60 * 1000;

/**
 * The customer's own copy of the order.
 *
 * Two gates, both facts about WhatsApp rather than choices: the number must
 * still be able to send at all, and the customer must have written within the
 * window. Outside it the send is skipped and said so, because attempting it
 * would only produce a failed row and an error the customer never sees.
 *
 * The storefront fires this route without waiting for an answer, so a retry is
 * cheap to produce and expensive to get wrong: a confirmation already sent in
 * the last two minutes for this thread means this booking is that retry.
 */
const confirmToCustomer = async ({ contact, conversation, text, noteId }) => {
  const recent = await prisma.whatsAppMessage.findFirst({
    where: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'text',
      payload: { path: ['source'], equals: 'order-booking' },
      created_at: { gte: new Date(Date.now() - DUPLICATE_MS) },
    },
    select: { id: true },
  });

  if (recent) return { sent: false, reason: 'duplicate' };

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });

  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    return { sent: false, reason: 'outside-24h' };
  }

  const account = await wa.getAccount();

  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  // `sendLine` records the row with its own Meta id and turns a refusal into a
  // failed row rather than an exception, so the booking stands either way.
  const outcome = await botFlowService.sendLine({
    account,
    contact,
    conversation,
    text,
    // Stamped so the frontend can tell this from a reply, and so the retry
    // guard above can find it. It carries no flow snapshot, which is what keeps
    // tap routing from reading it as a card.
    payload: { source: 'order-booking', note_id: noteId },
  });

  return outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error };
};

// POST /api/leads/order-booking
//
// Answers `{ success, data: { lead_id, conversation_id, note_id, delivery } }`,
// where `delivery` says whether the customer got their own copy and, when not,
// why. The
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

    // The priced lines, and later the delivery stamp, in one object: the Leads
    // screen reads the order from here rather than parsing the sentence.
    const payload = {
      source: 'order-booking',
      items,
      total,
      order_type: orderType || null,
      table_number: tableNumber || null,
      payment_method: paymentMethod || null,
      customer_name: name || null,
    };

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
        payload,
      },
    });

    // A note is not a customer message, so `unread` stays where it was — but
    // the thread did move, and the inbox list sorts on that.
    await prisma.whatsAppConversation.update({
      where: { id: conversation.id },
      data: { last_message_at: note.created_at, status: 'open' },
    });

    // The customer's copy. Written after the note so the thread reads in the
    // order it happened: the team's record, then the message they received.
    let delivery;

    try {
      delivery = await confirmToCustomer({ contact, conversation, text: body, noteId: note.id });
    } catch (err) {
      // A send that could not even be attempted is still a fact worth showing.
      delivery = { sent: false, reason: 'error', error: String(err?.message || 'Could not send') };
    }

    try {
      await prisma.whatsAppMessage.update({
        where: { id: note.id },
        data: { payload: { ...payload, delivery } },
      });
    } catch (err) {
      // The stamp is how Leads explains what happened; losing it must not undo
      // a booking that is already written.
      console.error('[Leads] the delivery stamp was not written:', err.message);
    }

    // Open inboxes re-read the thread instead of waiting for their next poll.
    try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

    return res.status(201).json({
      success: true,
      data: {
        lead_id: contact.id,
        conversation_id: conversation.id,
        note_id: note.id,
        delivery,
      },
      message: delivery.sent
        ? 'The order is on the lead and the customer has it'
        : 'The order is on the lead',
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
