// Order booking — what an order leaves behind, written down — and what the
// customer is told.
//
// The customer who orders at a table or at the counter has already given a
// name, a number and an email. Those become a lead the restaurant can message
// later, and the lines they ordered become one note in that lead's chat
// session: the greeting that says what was ordered and what it came to.
//
// This lives in a service (not only in the public route) because the order
// itself is created by the backend: `routes/orders.js` calls it right after the
// order row exists, so a QR guest whose browser never calls `/api/leads` still
// lands in Leads and still gets their copy. The public route stays as a thin
// wrapper for callers that already post there.
//
// The note is the team's copy. Its `meta_id` is null so the receipt sweep never
// touches it, and its `payload` carries the priced lines so the Leads screen can
// show the order rather than re-parsing a sentence.
//
// The customer's copy is not sent when the order is placed: the kitchen sees
// the order first and may take unavailable lines off, so the single WhatsApp
// update leaves from sendKitchenConfirmation once the chef accepts. That copy
// is a real message sent underneath the note while their 24-hour window is
// open; once it closes the same update goes out as an approved template when
// one exists, because WhatsApp refuses a free-form message after that. Whether
// it went out is stamped back onto the note, so the Leads screen never has to
// guess which happened.

const crypto = require('crypto');
const prisma = require('../config/prisma');
const inboxBus = require('../utils/inboxBus');
const wa = require('./whatsappService');
const botFlowService = require('./whatsappBotFlow');
const templateSend = require('./whatsappTemplateSend');
const { normaliseWaId } = require('../utils/phone');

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

/**
 * WhatsApp's customer service window: a free-form message is accepted for this
 * long after the customer's own last message, and not a minute longer.
 */
const WINDOW_MS = 24 * 60 * 60 * 1000;

/** A retried booking must not send the same confirmation twice. */
const DUPLICATE_MS = 2 * 60 * 1000;

/**
 * How long a booking note is treated as "the same order" when another caller
 * records it again (the page's own booking call and the order route racing).
 */
const SAME_BOOKING_MS = 10 * 60 * 1000;

/** A refusal the route can turn into a status without guessing at the message. */
class BookingError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.name = 'BookingError';
    this.status = status;
  }
}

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
    // Units that arrived through a later add-on (0 on an untouched first order).
    const addedQuantity = Math.min(
      quantity,
      Math.max(0, Math.trunc(Number(line?.added_quantity) || 0)),
    );

    return {
      name: String(line?.name ?? 'Item').trim().slice(0, 120) || 'Item',
      quantity,
      unit_price: unit,
      line_total: money(line?.line_total) || Number((unit * quantity).toFixed(2)),
      ...(addedQuantity > 0 ? { added_quantity: addedQuantity } : {}),
    };
  });

/** A table reads as "Table 4" whether the caller sent "4" or "Table 4". */
const tableLabelOf = (raw) => {
  const value = String(raw ?? '').trim();
  if (!value) return '';

  const match = value.match(/\d+/);
  if (match) return `Table ${parseInt(match[0], 10)}`;

  return value;
};

/** The storefront base for links that open the menu page from WhatsApp. */
const menuBaseUrl = () => {
  const pickHttps = (value) => String(value || '')
    .split(',')
    .map((part) => part.trim())
    .find((part) => /^https:\/\//i.test(part));

  return (pickHttps(process.env.PUBLIC_MENU_URL) || pickHttps(process.env.CLIENT_URL) || 'https://erp.aotms.com')
    .replace(/\/+$/, '');
};

const isDineInType = (orderType) => /^dine-?in$/i.test(String(orderType || '').trim());
const isTakeawayType = (orderType) => /^(pickup|takeaway|take-away|take_away)$/i.test(String(orderType || '').trim());

const tableDigitsOf = (raw) => {
  const match = String(raw ?? '').match(/\d+/);
  return match ? match[0] : '';
};

/** A table QR whose code is this close to expiry reads as expired on arrival. */
const QR_LINK_MIN_VALID_MS = 10 * 60 * 1000;
const QR_LINK_TTL_HOURS = 12;

/**
 * The table's own scan-to-order code, minted on the spot when the table has
 * none or its old one is expiring — the same thing the dashboard's QR sheet
 * does before printing a card — so the link we send is the table's real QR
 * link and still accepted when the guest taps it.
 */
const tableQrTokenFor = async (digits) => {
  const tableNumber = Number(digits);
  if (!Number.isFinite(tableNumber)) return '';

  try {
    const table = await prisma.restaurantTable.findFirst({
      where: { table_number: tableNumber, is_active: true },
      select: { id: true, qr_token: true, qr_token_expires_at: true },
    });

    if (!table) return '';

    const expiresAt = table.qr_token_expires_at ? new Date(table.qr_token_expires_at).getTime() : 0;

    if (table.qr_token && expiresAt - Date.now() > QR_LINK_MIN_VALID_MS) return table.qr_token;

    const minted = crypto.randomBytes(18).toString('base64url');
    const mintedExpiry = new Date(Date.now() + QR_LINK_TTL_HOURS * 3600 * 1000);

    await prisma.restaurantTable.update({
      where: { id: table.id },
      data: { qr_token: minted, qr_token_expires_at: mintedExpiry },
    });

    return minted;
  } catch (err) {
    console.error('[Leads] Table QR lookup failed:', err.message);
    return '';
  }
};

/**
 * The "Add Items" destination: for dine-in, this table's own QR menu link
 * carrying the order so additions join the same table and bill; for pickup and
 * delivery, the storefront with the order id and mode so the next checkout
 * merges into that same order.
 */
const addItemsMenuUrl = async ({ orderId, orderType, tableNumber }) => {
  if (!orderId) return '';

  const type = String(orderType || '').trim().toLowerCase();

  if (isDineInType(type)) {
    const table = tableDigitsOf(tableNumber);
    if (!table) return '';

    const qr = await tableQrTokenFor(table);
    const base = `${menuBaseUrl()}/?table=${encodeURIComponent(table)}${qr ? `&qr=${encodeURIComponent(qr)}` : ''}`;

    return `${base}&add=${encodeURIComponent(String(orderId))}`;
  }

  const mode = /^(pickup|takeaway|take-away|take_away)$/.test(type)
    ? 'pickup'
    : (type === 'delivery' ? 'delivery' : '');
  if (!mode) return '';

  return `${menuBaseUrl()}/?add=${encodeURIComponent(String(orderId))}&mode=${mode}`;
};

/** WhatsApp's interactive body cap. */
const WHATSAPP_BODY_MAX = 1024;

const clipBody = (text) => {
  const value = String(text || '');
  return value.length <= WHATSAPP_BODY_MAX ? value : `${value.slice(0, WHATSAPP_BODY_MAX - 1)}…`;
};

/**
 * The greeting. Both the team's note and the customer's copy read this, so a
 * note always says who ordered, what they ordered, what it came to and where.
 * Callers that already built the sentence may send it as `note`.
 */
const composeNote = ({ name, items, total, orderType, tableNumber, orderNumber }) => {
  const parts = [name ? `Thank You For Ordering, ${name}!` : 'Thank You For Ordering!'];

  if (orderNumber) parts.push(`Order #${orderNumber}`);

  const lines = items.map((item) => `${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`);

  if (lines.length > 0) parts.push('', ...lines);

  parts.push('', `Total: ${RUPEES.format(total)}`);

  const where = [ORDER_LABEL[orderType] ?? orderType, tableLabelOf(tableNumber)]
    .filter(Boolean)
    .join(' · ');

  if (where) parts.push(where);

  return parts.join('\n');
};

/**
 * The add-on greeting: what was just added on top of the bill the table
 * already has, the whole order as it now stands, and the new total.
 */
const composeAddonNote = ({ name, items, addedItems = [], total, orderType, tableNumber, orderNumber }) => {
  const parts = [name ? `Thank You For Ordering, ${name}!` : 'Thank You For Ordering!'];

  if (orderNumber) parts.push(`Items added to Order #${orderNumber}`);

  const addedLines = addedItems.map((item) => `${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`);
  if (addedLines.length > 0) parts.push('', 'Just added:', ...addedLines);

  const lines = items.map((item) => `${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`);
  if (lines.length > 0) parts.push('', 'Your order now:', ...lines);

  parts.push('', `Total: ${RUPEES.format(total)}`);

  const where = [ORDER_LABEL[orderType] ?? orderType, tableLabelOf(tableNumber)]
    .filter(Boolean)
    .join(' · ');

  if (where) parts.push(where);

  return parts.join('\n');
};

/**
 * The chef's answer, on its way to the customer.
 *
 * Accepted → thank-you, the order lines, the bill and the promised cook time.
 * Anything taken off for unavailability is named first, in its own block, so
 * the customer reads what is missing before the updated order and total.
 */
const composeConfirmNote = ({
  name,
  orderNumber,
  items,
  removedItems = [],
  total,
  orderType,
  tableNumber,
  etaMinutes,
  paymentLines = [],
  canAddMore = false,
  address = '',
}) => {
  const parts = [name ? `Thank You For Ordering, ${name}!` : 'Thank You For Ordering!'];

  if (removedItems.length > 0) {
    parts.push('', 'Sorry, these items are not available right now and have been removed from your order:');
    parts.push(...removedItems.map((item) => `• ${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`));
    parts.push('', orderNumber
      ? `Your updated order #${orderNumber} is confirmed — cooking has started:`
      : 'Your updated order is confirmed — cooking has started:');
  } else {
    parts.push(orderNumber
      ? `Order #${orderNumber} is confirmed — cooking has started.`
      : 'Your order is confirmed — cooking has started.');
  }

  // Items added after the first order get their own block so the customer sees
  // exactly what was added and how many, not just a bigger line quantity.
  const addedItems = items
    .filter((item) => Number(item.added_quantity) > 0)
    .map((item) => ({
      name: item.name,
      quantity: Number(item.added_quantity),
      line_total: Number(((item.line_total / item.quantity) * Number(item.added_quantity)).toFixed(2)),
    }));
  if (addedItems.length > 0) {
    parts.push('', 'Added to your order:');
    parts.push(...addedItems.map((item) => `• ${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`));
  }

  const lines = items.map((item) => {
    const added = Number(item.added_quantity) > 0 ? ` (${item.added_quantity} added later)` : '';
    return `${item.name} × ${item.quantity}${added} — ${RUPEES.format(item.line_total)}`;
  });
  if (lines.length > 0) parts.push('', ...lines);

  parts.push('', `Total: ${RUPEES.format(total)}`);

  if (etaMinutes) parts.push(`Estimated time: about ${etaMinutes} min`);

  const where = [ORDER_LABEL[orderType] ?? orderType, tableLabelOf(tableNumber)]
    .filter(Boolean)
    .join(' · ');

  if (where) parts.push(where);

  if (String(orderType || '').trim().toLowerCase() === 'delivery' && address) {
    parts.push(`Deliver to: ${address}`);
  }

  if (paymentLines.length > 0) parts.push('', ...paymentLines);

  if (canAddMore) {
    parts.push('', isDineInType(orderType)
      ? 'Want to add more items? Tap *Add Items* below to choose from the menu — the extra dishes will be added to this same table and bill.'
      : 'Want to add more items? Tap *Add Items* below to choose from the menu — the extra dishes will be added to this same order.');
  }

  return parts.join('\n');
};

/**
 * The order summary the approved template carries: the same blocks the
 * free-form copy prints (removed lines, added lines, every line, where),
 * without the greeting, the total or the cook time — those have their own
 * template variables.
 */
const composeConfirmDetails = ({ items = [], removedItems = [], orderType, tableNumber, paymentLines = [], address = '' }) => {
  const parts = [];

  if (removedItems.length > 0) {
    parts.push('Sorry, these items are not available right now and have been removed from your order:');
    parts.push(...removedItems.map((item) => `• ${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`));
    parts.push('');
  }

  const addedItems = items
    .filter((item) => Number(item.added_quantity) > 0)
    .map((item) => ({
      name: item.name,
      quantity: Number(item.added_quantity),
      line_total: Number(((item.line_total / item.quantity) * Number(item.added_quantity)).toFixed(2)),
    }));
  if (addedItems.length > 0) {
    parts.push('Added to your order:');
    parts.push(...addedItems.map((item) => `• ${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`));
    parts.push('');
  }

  parts.push(...items.map((item) => {
    const added = Number(item.added_quantity) > 0 ? ` (${item.added_quantity} added later)` : '';
    return `${item.name} × ${item.quantity}${added} — ${RUPEES.format(item.line_total)}`;
  }));

  if (paymentLines.length > 0) parts.push('', ...paymentLines);

  const where = [ORDER_LABEL[orderType] ?? orderType, tableLabelOf(tableNumber)].filter(Boolean).join(' · ');
  if (where) parts.push('', where);

  if (String(orderType || '').trim().toLowerCase() === 'delivery' && address) {
    parts.push(`Deliver to: ${address}`);
  }

  return parts.join('\n');
};

/**
 * The approved template this storefront reaches a closed window with.
 *
 * A template configured by name in ORDER_WA_TEMPLATE is tried first, then the
 * names the order update is published under. Only an APPROVED row can be sent
 * — Meta refuses anything still in review — and a template whose header needs
 * a file or whose URL button needs a link is skipped rather than sent broken.
 */
const ORDER_TEMPLATE_NAMES = ['order_confirmed_update', 'order_confirmation', 'order_update', 'order_confirmed'];

/** Any template name list: configured in the env first, then published defaults. */
const templateNamesFor = (envKey, defaults) => {
  const configured = String(process.env[envKey] || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

  return [...new Set([...configured, ...defaults])];
};

const approvedTemplateNames = () => templateNamesFor('ORDER_WA_TEMPLATE', ORDER_TEMPLATE_NAMES);

// Staff-facing templates let riders/counter receive WhatsApp updates even when
// their own 24-hour window is closed. Configure the Meta-approved names in env.
const riderTemplateNames = () => templateNamesFor('RIDER_WA_TEMPLATE', [
  'rider_order_alert', 'rider_alert', 'delivery_staff_alert', 'staff_alert',
]);
const startedTemplateNames = () => templateNamesFor('DELIVERY_STARTED_WA_TEMPLATE', [
  'delivery_started', 'order_started', 'delivery_on_the_way', 'order_on_the_way',
]);
const thankYouTemplateNames = () => templateNamesFor('ORDER_THANKYOU_WA_TEMPLATE', [
  'delivery_thankyou', 'order_thankyou', 'thank_you', 'order_feedback',
]);
const deliveryOtpTemplateNames = () => templateNamesFor('DELIVERY_OTP_WA_TEMPLATE', [
  'delivery_otp', 'order_delivery_otp', 'delivery_verification',
]);

/** The language preference: en_US, then en, then anything else English. */
const languageRank = (language) => {
  const value = String(language || '').trim().toLowerCase();
  if (value === 'en_us') return 0;
  if (value === 'en') return 1;
  if (value.startsWith('en')) return 2;
  return 3;
};

const templateSendable = (row) => {
  const shape = templateSend.shapeOf(row.components);

  if (['IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'].includes(String(shape.headerFormat || '').toUpperCase())) return false;
  if (shape.urlButtons.some((button) => button.hasVariable)) return false;

  return true;
};

const pickOrderTemplate = (rows, names) => {
  for (const name of names) {
    const candidates = rows
      .filter((row) => row.name === name && templateSendable(row))
      .sort((a, b) => languageRank(a.language) - languageRank(b.language));

    if (candidates.length > 0) return candidates[0];
  }

  return null;
};

/**
 * Reads the review verdict straight from Meta for the order templates we hold.
 *
 * The status webhook is not guaranteed to be subscribed, so a row can sit at
 * PENDING here long after Meta approved it; without this refresh the window
 * would stay closed for a template that is actually ready to send.
 */
const refreshOrderTemplateRows = async (account, names) => {
  try {
    const items = await wa.listTemplates(account);

    for (const item of items) {
      const name = String(item?.name || '').trim();
      if (!names.includes(name)) continue;

      const status = String(item?.status || '').trim();
      if (!status) continue;

      const language = String(item?.language || '').trim() || 'en_US';

      await prisma.whatsAppTemplate.updateMany({
        where: { name, language },
        data: {
          status,
          meta_status: status,
          rejected_reason: String(item?.rejected_reason || '').trim() || null,
          last_synced_at: new Date(),
        },
      });
    }
  } catch (err) {
    console.warn('[Leads] template status refresh failed:', err.message);
  }
};

const findApprovedOrderTemplate = async (account, namesOverride = null) => {
  const names = Array.isArray(namesOverride) && namesOverride.length ? namesOverride : approvedTemplateNames();

  const load = () => prisma.whatsAppTemplate.findMany({
    where: { name: { in: names }, status: 'APPROVED' },
  });

  const approved = pickOrderTemplate(await load(), names);
  if (approved) return approved;

  const pending = await prisma.whatsAppTemplate.count({
    where: { name: { in: names }, status: { in: ['PENDING', 'IN_APPEAL'] } },
  });

  if (pending === 0 || !account) return null;

  await refreshOrderTemplateRows(account, names);

  return pickOrderTemplate(await load(), names);
};

/** Positional tokens in the order the published order template uses them. */
const TEMPLATE_POSITIONAL = ['name', 'order_number', 'details', 'total', 'eta', 'order_type', 'review_link'];

/** Named tokens, so a template written with words still receives the right value. */
const TEMPLATE_NAMED = {
  name: 'name',
  customer_name: 'name',
  first_name: 'name',
  order: 'order_number',
  order_number: 'order_number',
  order_no: 'order_number',
  details: 'details',
  items: 'details',
  order_details: 'details',
  order_items: 'details',
  order_summary: 'details',
  total: 'total',
  amount: 'total',
  bill: 'total',
  eta: 'eta',
  eta_minutes: 'eta',
  time: 'eta',
  minutes: 'eta',
  estimated_time: 'eta',
  order_type: 'order_type',
  type: 'order_type',
  // Review-request templates carry the public feedback link either as a named
  // token or through `details` ({{3}}), depending on how they were written.
  review_link: 'review_link',
  feedback_link: 'review_link',
  feedback_url: 'review_link',
  url: 'review_link',
};

/** One value for one token; never blank, because Meta refuses an empty parameter. */
const templateValue = (token, facts) => {
  const key = /^\d+$/.test(token)
    ? TEMPLATE_POSITIONAL[Number(token) - 1] || 'order_type'
    : TEMPLATE_NAMED[String(token).toLowerCase()];
  const raw = key === 'details'
    ? String(facts?.details || '').slice(0, 900)
    : facts?.[key];

  return String(raw ?? '').trim() || '-';
};

/**
 * The outside-window path: fill an approved template, send it, and write the
 * template row that the thread, the retry guard and the template's own reply
 * count all read. Answers null when no approved template exists, so the caller
 * keeps the `outside-24h` verdict.
 */
const sendByApprovedTemplate = async ({ contact, conversation, noteId, source, guardKey, orderId, facts, templateNames = null }) => {
  const account = await wa.getAccount();
  const template = await findApprovedOrderTemplate(account, templateNames);
  if (!template) return null;

  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  const shape = templateSend.shapeOf(template.components);
  const tokens = Array.isArray(template.variables) && template.variables.length
    ? template.variables
    : shape.tokens;

  const values = {};
  tokens.forEach((token) => { values[token] = templateValue(token, facts); });
  const variables = tokens.map((token) => values[token]);

  let rendered = '';
  try {
    rendered = templateSend.buildMessage({
      shape,
      format: template.parameter_format || 'POSITIONAL',
      values,
    }).body;
  } catch {
    rendered = '';
  }

  let status = 'sent';
  let metaId = null;
  let error = null;

  try {
    metaId = await wa.sendTemplate(account, contact.phone, template, variables, {});
  } catch (err) {
    status = 'failed';
    error = String(err?.message || 'Meta refused the template').slice(0, 300);
  }

  let row = null;
  try {
    row = await prisma.whatsAppMessage.create({
      data: {
        conversation_id: conversation.id,
        direction: 'out',
        body: (rendered || '').slice(0, 4000),
        message_type: 'template',
        kind: 'template',
        status,
        error,
        meta_id: metaId,
        template_name: template.name,
        template_language: template.language,
        payload: {
          source,
          note_id: noteId,
          via: 'template',
          ...(guardKey ? { guard_key: guardKey } : {}),
          ...(orderId ? { order_id: String(orderId) } : {}),
        },
      },
    });
  } catch (err) {
    console.error('[Leads] the template message was not recorded:', err.message);
  }

  if (row) {
    try {
      await prisma.whatsAppConversation.update({
        where: { id: conversation.id },
        data: { last_message_at: row.created_at, status: 'open' },
      });
    } catch (err) {
      console.error('[Leads] the template thread time was not written:', err.message);
    }
  }

  return status === 'sent'
    ? { sent: true, via: 'template', template: template.name, meta_id: metaId }
    : { sent: false, reason: 'refused', error };
};

/**
 * The customer's own copy of a message.
 *
 * Two gates, both facts about WhatsApp rather than choices: the number must
 * still be able to send at all, and the customer must have written within the
 * window. Outside it the send is skipped and said so, because attempting it
 * would only produce a failed row and an error the customer never sees.
 *
 * The kitchen route fires this without waiting for an answer, so a retry is
 * cheap to produce and expensive to get wrong: a message already sent in the
 * last two minutes for this thread with the same `guardKey` (the exact order
 * state being announced) means this is that retry. Keying on the state rather
 * than the source lets a later add-on confirmation still go out.
 *
 * `url` turns the message into an interactive one with an "Add Items" button
 * that reopens the table menu for this same bill.
 */
const confirmToCustomer = async ({
  contact,
  conversation,
  text,
  noteId,
  source = 'order-booking',
  url = '',
  orderId = null,
  guardKey = '',
  skipDuplicateGuard = false,
  templateFacts = null,
}) => {
  if (!skipDuplicateGuard) {
    const recent = await prisma.whatsAppMessage.findFirst({
      where: {
        conversation_id: conversation.id,
        direction: 'out',
        message_type: { in: ['text', 'template'] },
        ...(guardKey
          ? { payload: { path: ['guard_key'], equals: guardKey } }
          : { payload: { path: ['source'], equals: source } }),
        created_at: { gte: new Date(Date.now() - DUPLICATE_MS) },
      },
      select: { id: true },
    });

    if (recent) return { sent: false, reason: 'duplicate' };
  }

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });

  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    // Outside the window only an approved template passes. When none is
    // available the send is skipped and the Leads stamp says why.
    const byTemplate = templateFacts
      ? await sendByApprovedTemplate({ contact, conversation, noteId, source, guardKey, orderId, facts: templateFacts })
      : null;

    return byTemplate ?? { sent: false, reason: 'outside-24h' };
  }

  const account = await wa.getAccount();

  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  // Stamped so the frontend can tell this from a reply, and so the retry
  // guard above can find it. It carries no flow snapshot, which is what keeps
  // tap routing from reading it as a card.
  const payload = {
    source,
    note_id: noteId,
    ...(guardKey ? { guard_key: guardKey } : {}),
    ...(orderId ? { order_id: String(orderId) } : {}),
  };

  let outcome;

  if (url) {
    // An interactive body is capped at 1024 characters.
    const body = clipBody(text);
    outcome = await botFlowService.sendInteractiveMessage({
      account,
      contact,
      conversation,
      body,
      interactive: {
        // Meta's URL button is its own interactive type (`cta_url`), not a
        // `button` message — those only carry reply/quick_reply options.
        type: 'cta_url',
        body: { text: body },
        action: {
          name: 'cta_url',
          parameters: { display_text: 'Add Items', url },
        },
      },
      payload,
    });
  } else {
    // `sendLine` records the row with its own Meta id and turns a refusal into a
    // failed row rather than an exception, so the booking stands either way.
    outcome = await botFlowService.sendLine({
      account,
      contact,
      conversation,
      text,
      payload,
    });
  }

  return outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error ?? null };
};

/** The lead row, with blank columns filled and never overwritten. */
const upsertContact = async ({ phone, name, email }) => {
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

  return contact;
};

/**
 * A booking already written for this same order in the last few minutes.
 *
 * The order route runs after the order exists, while an older page build still
 * posts `/api/leads/order-booking` just before it. Matching on the order id
 * (when both sides sent one) or on the order's fingerprint keeps one order to
 * one note instead of two.
 */
const existingBooking = async ({ conversation, orderId, total, orderType, tableNumber, name }) => {
  const recent = await prisma.whatsAppMessage.findFirst({
    where: {
      conversation_id: conversation.id,
      message_type: 'note',
      payload: { path: ['source'], equals: 'order-booking' },
      created_at: { gte: new Date(Date.now() - SAME_BOOKING_MS) },
    },
    orderBy: { created_at: 'desc' },
    select: { id: true, payload: true },
  });

  if (!recent) return null;

  const payload = recent.payload && typeof recent.payload === 'object' ? recent.payload : {};

  if (orderId && payload.order_id && String(payload.order_id) === String(orderId)) return recent;

  const sameLines = payload.total === total
    && String(payload.order_type ?? '') === String(orderType ?? '')
    && String(payload.table_number ?? '') === String(tableNumber ?? '')
    && String(payload.customer_name ?? '') === String(name ?? '');

  // An older page build does not send the order id; the fingerprints still line up.
  return !payload.order_id && sameLines ? recent : null;
};

/** Who to tell about the kitchen's answer: the order's own contact, else the account. */
const resolveOrderContact = async (order) => {
  let { customer_phone: phone, customer_name: name, customer_email: email } = order || {};

  if ((!phone || !name) && order?.customer_id) {
    const user = await prisma.user.findUnique({
      where: { id: order.customer_id },
      select: { name: true, phone: true, email: true },
    });
    if (user) {
      phone = phone || user.phone;
      name = name || user.name;
      email = email || user.email;
    }
  }

  phone = phone || order?.delivery_customer_phone || '';
  name = name || order?.delivery_customer_name || '';
  email = email || order?.delivery_customer_email || '';

  return {
    phone: String(phone || '').trim(),
    name: String(name || '').trim().slice(0, 120),
    email: String(email || '').trim().slice(0, 160) || null,
  };
};

/**
 * Sent the moment the chef accepts an order (start_cooking): thanks the
 * customer, carries the confirmed lines, the bill, the promised cook time and
 * a note inviting them to add more from the menu. Anything the kitchen took
 * off as unavailable is named first. Dine-in orders get the "Add Items"
 * button pointing at this table's own QR menu link so additions join the same
 * bill.
 *
 * This is the one customer message for an order — nothing goes out when the
 * order is placed, only after the chef has answered.
 *
 * Returns the same delivery verdict shape as the booking copy.
 */
const sendKitchenConfirmation = async ({ order, items = [], removedItems = [], etaMinutes } = {}) => {
  if (!order) return { sent: false, reason: 'no-order' };

  const contactInfo = await resolveOrderContact(order);
  const phone = withCountry(normaliseWaId(contactInfo.phone));

  if (!phone) return { sent: false, reason: 'no-phone' };

  const pricedItems = pricedLines(items);
  const pricedRemoved = pricedLines(removedItems);
  const eta = Number(etaMinutes) > 0 ? Math.round(Number(etaMinutes)) : (order.estimated_cooking_minutes || 20);
  const orderType = String(order.order_type || '').trim();
  const tableNumber = String(order.table_number || '').trim();
  const deliveryAddress = String(order.delivery_address || '').trim();
  // Takeaway and delivery orders carry a clear payment block (prepaid online
  // vs pay at the counter / cash on delivery) in the accepted copy.
  const paymentLines = isTakeawayType(orderType)
    ? composeTakeawayPaymentNote(order)
    : (orderType === 'delivery' ? composeDeliveryPaymentNote(order) : []);

  let url = '';
  try {
    url = await addItemsMenuUrl({ orderId: order.id, orderType, tableNumber });
  } catch (err) {
    console.error('[Leads] Could not build the add-items link:', err.message);
  }

  const body = composeConfirmNote({
    name: contactInfo.name,
    orderNumber: order.order_number,
    items: pricedItems,
    removedItems: pricedRemoved,
    total: money(order.total),
    orderType,
    tableNumber,
    etaMinutes: eta,
    paymentLines,
    canAddMore: Boolean(url),
    address: deliveryAddress,
  });

  // What the approved template's variables say when the 24-hour window is
  // closed and the free-form copy cannot be delivered.
  const templateFacts = {
    name: contactInfo.name || 'there',
    order_number: String(order.order_number || ''),
    order_type: [ORDER_LABEL[orderType] ?? orderType, tableLabelOf(tableNumber)]
      .filter(Boolean)
      .join(' · ') || 'Order',
    details: composeConfirmDetails({ items: pricedItems, removedItems: pricedRemoved, orderType, tableNumber, paymentLines, address: deliveryAddress }),
    total: RUPEES.format(money(order.total)),
    eta: String(eta),
  };

  // The same order state announced twice (a retried request) is a duplicate;
  // an add-on that changed the lines or the total is a new announcement.
  const guardKey = crypto
    .createHash('sha1')
    .update(JSON.stringify({
      order: order.id,
      total: money(order.total),
      eta,
      items: pricedItems.map((item) => `${item.name}:${item.quantity}`),
      removed: pricedRemoved.map((item) => `${item.name}:${item.quantity}`),
    }))
    .digest('hex');

  const contact = await upsertContact({ phone, name: contactInfo.name, email: contactInfo.email });
  if (!contact) return { sent: false, reason: 'error', error: 'The lead could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });

  if (!conversation) {
    conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });
  }

  const payload = {
    source: 'order-confirmed',
    items: pricedItems,
    removed_items: pricedRemoved,
    total: money(order.total),
    eta_minutes: eta,
    order_type: orderType || null,
    table_number: tableNumber || null,
    customer_name: contactInfo.name || null,
    order_id: order.id,
    order_number: order.order_number || null,
  };

  const note = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'note',
      kind: 'note',
      // Deliberately null: nothing was handed to Meta, so no receipt can arrive.
      status: 'sent',
      meta_id: null,
      body,
      payload,
    },
  });

  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { last_message_at: note.created_at, status: 'open' },
  });

  let delivery;
  try {
    delivery = await confirmToCustomer({
      contact,
      conversation,
      text: body,
      noteId: note.id,
      source: 'order-confirmed',
      orderId: order.id,
      url,
      guardKey,
      templateFacts,
    });
  } catch (err) {
    delivery = { sent: false, reason: 'error', error: String(err?.message || 'Could not send') };
  }

  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery } },
    });
  } catch (err) {
    console.error('[Leads] the confirmation stamp was not written:', err.message);
  }

  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return {
    lead_id: contact.id,
    conversation_id: conversation.id,
    note_id: note.id,
    delivery,
  };
};

// ── Bill hand-off ───────────────────────────────────────────────────────────
// Once the waiter has served the table, the guest gets the itemised bill on
// WhatsApp with three reply buttons underneath it — CASH, UPI ID and QR. Tap
// answers come back through the webhook (handleBillTap) and never need the bot
// flow: the button id carries both the payment option and the order.

const RESTAURANT_NAME = process.env.BILL_RESTAURANT_NAME || 'AOTMS ERP';

const billUpi = () => ({
  id: String(process.env.BILL_UPI_ID || process.env.UPI_ID || 'biryanibox@upi').trim(),
  name: String(process.env.BILL_UPI_NAME || RESTAURANT_NAME).trim(),
});

/** A readable payment method name for the customer copy. */
const paymentLabelOf = (method) => {
  const m = String(method || '').toLowerCase();
  if (m === 'cash') return 'Cash';
  if (m === 'card') return 'Card';
  if (m === 'upi') return 'UPI';
  if (m === 'mixed') return 'Mixed';
  if (m === 'gift_card') return 'Gift card';
  return m ? m.replace(/_/g, ' ').toUpperCase() : '';
};

/**
 * Payment block for a takeaway order: clearly states whether the order is
 * PREPAID online or must be paid at the counter.
 */
const composeTakeawayPaymentNote = (order) => {
  const total = money(order?.total);
  const method = String(order?.payment_method || 'cash').toLowerCase();
  const status = String(order?.payment_status || '').toLowerCase();
  const label = paymentLabelOf(method);

  if (status === 'paid' || status === 'refunded') {
    const via = label && label.toLowerCase() !== 'cash' ? ` (${label})` : '';
    return [
      `Payment: ✅ PREPAID ONLINE — ${RUPEES.format(total)}${via}`,
      'This take away order is fully paid. Nothing to pay at the counter when you collect.',
    ];
  }

  if (method === 'card' || method === 'upi') {
    const { id: upiId, name: upiName } = billUpi();
    const number = order?.order_number || order?.id || '';
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${Number(total) || 0}&cu=INR&tn=${encodeURIComponent(`Order ${number}`)}`;
    return [
      `Payment: ${RUPEES.format(total)} — PREPAID ORDER (${label || 'Online'}) — payment NOT received yet`,
      `Pay online — UPI ID: *${upiId}* (${upiName})`,
      `UPI link: ${upiUri}`,
      'This order is placed only after the online payment is confirmed. If the online payment did not go through, pay at the counter when you collect.',
    ];
  }

  return [
    `Payment: ${RUPEES.format(total)} — PAY AT COUNTER (Cash)`,
    'This take away order is NOT prepaid — please pay in cash at the counter when you collect your order.',
  ];
};

/**
 * Payment block for a delivery order: clearly states whether the order is
 * PREPAID online (pay nothing to the rider) or CASH ON DELIVERY.
 */
const composeDeliveryPaymentNote = (order) => {
  const total = money(order?.total);
  const method = String(order?.payment_method || '').toLowerCase();
  const status = String(order?.payment_status || '').toLowerCase();
  const label = paymentLabelOf(method);

  if (status === 'paid' || status === 'refunded') {
    const via = label && label.toLowerCase() !== 'cash' ? ` (${label})` : '';
    return [
      `Payment: ✅ PREPAID ONLINE — ${RUPEES.format(total)}${via}`,
      'This delivery order is fully paid. Please do not pay any cash to the rider.',
    ];
  }
  if (method === 'cash' || status === 'cod') {
    return [
      `Payment: ${RUPEES.format(total)} — CASH ON DELIVERY (pay the rider at your door)`,
      'This order is NOT prepaid — please keep the exact cash ready for our delivery rider.',
    ];
  }
  if (method === 'card' || method === 'upi') {
    return [
      `Payment: ${RUPEES.format(total)} — PREPAID ORDER (${label || 'Online'}) — payment NOT received yet`,
      'This delivery order is placed only after the online payment is confirmed. Do not pay cash to the rider.',
    ];
  }
  return [];
};

/** The bill the guest reads on WhatsApp: itemised lines and the final total. */
const composeBillText = ({ order, items = [] }) => {
  const priced = pricedLines(items);
  const orderNumber = String(order?.order_number || '').trim();
  const orderType = String(order?.order_type || '').trim();
  const where = [ORDER_LABEL[orderType] ?? orderType, tableLabelOf(order?.table_number)]
    .filter(Boolean)
    .join(' · ');

  const parts = [`🧾 *${RESTAURANT_NAME}* — BILL`];
  if (orderNumber) parts.push(`Order #${orderNumber}`);
  if (where) parts.push(where);
  parts.push('────────────────');

  for (const item of priced) {
    parts.push(`${item.name} × ${item.quantity} — ${RUPEES.format(item.line_total)}`);
  }

  const subtotal = Number(order?.subtotal) || priced.reduce((sum, item) => sum + item.line_total, 0);
  const coupon = money(order?.coupon_discount);
  const gift = money(order?.gift_card_discount);
  const tier = money(order?.tier_discount);
  const deliveryFee = money(order?.delivery_fee);
  const total = money(order?.total) || Math.max(0, subtotal - coupon - gift - tier + deliveryFee);

  parts.push('────────────────');
  if (coupon > 0 || gift > 0 || tier > 0 || deliveryFee > 0) {
    parts.push(`Subtotal: ${RUPEES.format(subtotal)}`);
    if (coupon > 0) parts.push(`Coupon discount: -${RUPEES.format(coupon)}`);
    if (gift > 0) parts.push(`Gift card: -${RUPEES.format(gift)}`);
    if (tier > 0) parts.push(`Discount: -${RUPEES.format(tier)}`);
    if (deliveryFee > 0) parts.push(`Delivery fee: ${RUPEES.format(deliveryFee)}`);
  }
  parts.push(`*TOTAL: ${RUPEES.format(total)}*`);
  parts.push('', 'Choose a payment option below 👇');

  return clipBody(parts.join('\n'));
};

/**
 * Sends the guest their bill on WhatsApp as an interactive message with three
 * payment buttons under it: CASH, UPI ID and QR. Returns the same delivery
 * verdict shape as the confirmation copy.
 */
const sendOrderBill = async ({ order, items = null } = {}) => {
  if (!order) return { sent: false, reason: 'no-order' };

  const contactInfo = await resolveOrderContact(order);
  const phone = withCountry(normaliseWaId(contactInfo.phone));
  if (!phone) return { sent: false, reason: 'no-phone' };

  const billItems = Array.isArray(items) && items.length ? items : (order.items || []);
  const body = composeBillText({ order, items: billItems });
  const priced = pricedLines(billItems);
  const total = money(order.total);

  const contact = await upsertContact({ phone, name: contactInfo.name, email: contactInfo.email });
  if (!contact) return { sent: false, reason: 'error', error: 'The lead could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const payload = {
    source: 'order-bill',
    order_id: String(order.id),
    order_number: order.order_number || null,
    table_number: order.table_number || null,
    order_type: order.order_type || null,
    items: priced,
    total,
    customer_name: contactInfo.name || null,
  };

  // A team copy in the thread so the inbox shows the bill even when the
  // free-form window is closed and Meta refuses the send.
  const note = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'note',
      kind: 'note',
      status: 'sent',
      meta_id: null,
      body,
      payload,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { last_message_at: note.created_at, status: 'open' },
  });

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    const delivery = { sent: false, reason: 'outside-24h' };
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery } },
    }).catch(() => {});
    return delivery;
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  const interactive = {
    type: 'button',
    body: { text: body },
    action: {
      buttons: [
        { type: 'reply', reply: { id: `bill_cash_${order.id}`, title: 'CASH' } },
        { type: 'reply', reply: { id: `bill_upi_${order.id}`, title: 'UPI ID' } },
        { type: 'reply', reply: { id: `bill_qr_${order.id}`, title: 'QR' } },
      ],
    },
  };

  let outcome;
  try {
    outcome = await botFlowService.sendInteractiveMessage({
      account,
      contact,
      conversation,
      body,
      interactive,
      payload: { ...payload, note_id: note.id, bill: true },
    });
  } catch (err) {
    outcome = { status: 'failed', error: String(err?.message || 'Could not send') };
  }

  const delivery = outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error ?? null };

  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery } },
    });
  } catch (err) {
    console.error('[Leads] the bill stamp was not written:', err.message);
  }

  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return delivery;
};

/**
 * A tap on one of the three payment buttons sent under the bill. The tap only
 * shows the guest how to pay (cash instruction / UPI ID / QR) — it does NOT
 * settle the bill and does NOT send the thank-you. The waiter confirms the
 * payment with "Bill Paid" in the ERP; that is the only place the bill is
 * stamped paid and the thank-you message is sent to the guest.
 * Returns true so the bot/assistant does not also answer.
 */
const handleBillTap = async ({ account, contact, conversation, row } = {}) => {
  const tapId = String(row?.payload?.tap?.id || '');
  const match = tapId.match(/^bill_(cash|upi|qr)_(.+)$/);
  if (!match) return false;
  if (!contact || !conversation) return false;

  const [, option, orderId] = match;
  const acct = account || await wa.getAccount();
  if (!wa.canSend(acct)) return true; // nothing we can send — swallow the tap

  const sendText = (text, extra = {}) => botFlowService.sendLine({
    account: acct,
    contact,
    conversation,
    text,
    payload: { source: 'order-bill-tap', order_id: orderId, option, ...extra },
  });

  let order = null;
  try {
    order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { items: true },
    });
  } catch { order = null; }

  if (!order) {
    await sendText('Sorry, we could not find that bill. Please ask your waiter for help.');
    return true;
  }

  // Settled already (the waiter's "Bill Paid", or an earlier tap): the
  // payment options are dead — acknowledge, never take a second payment.
  if (order.status === 'paid' || order.payment_status === 'paid') {
    await sendText('✅ This bill is already paid — no further payment is needed.');
    return true;
  }
  if (order.status === 'cancelled') {
    await sendText('This order was cancelled — please ask your waiter for help.');
    return true;
  }
  if (order.status !== 'served') {
    await sendText('This bill is not ready to pay yet — please ask your waiter for help.');
    return true;
  }

  // Answer with the selected payment option only — the bill stays "served"
  // until the waiter marks it paid in the ERP.
  const total = money(order.total)
    || pricedLines(order.items || []).reduce((sum, item) => sum + item.line_total, 0);
  const orderNumber = order.order_number || order.id;
  const { id: upiId, name: upiName } = billUpi();

  if (option === 'cash') {
    await sendText([
      '💵 *CASH payment*',
      `Order #${orderNumber}`,
      `Amount: ${RUPEES.format(total)}`,
      '',
      `Please hand ${RUPEES.format(total)} in cash to your waiter.`,
    ].join('\n'));
  } else if (option === 'upi') {
    await sendText([
      '💳 *UPI payment*',
      `Order #${orderNumber}`,
      `Amount: ${RUPEES.format(total)}`,
      '',
      `UPI ID: *${upiId}*`,
      `Pay to: ${upiName}`,
      '',
      'After paying, please show the payment confirmation to your waiter.',
    ].join('\n'));
  } else {
    // QR: a scannable UPI code for this exact amount and order.
    const upiUri = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(upiName)}&am=${Number(total) || 0}&cu=INR&tn=${encodeURIComponent(`Order ${orderNumber}`)}`;
    const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=500x500&margin=10&data=${encodeURIComponent(upiUri)}`;
    const caption = `📱 *Scan to pay ${RUPEES.format(total)}* for Order #${orderNumber}\nUPI ID: ${upiId}\n\nAfter paying, please show the payment confirmation to your waiter.`;

    let outcome;
    try {
      outcome = await botFlowService.sendLinkedFile({
        account: acct,
        contact,
        conversation,
        type: 'image',
        link: qrUrl,
        caption,
        payload: { source: 'order-bill-tap', order_id: orderId, option, upi: upiUri },
      });
    } catch (err) {
      outcome = { status: 'failed', error: String(err?.message || 'Could not send') };
    }

    if (outcome?.status !== 'sent') {
      // Fall back to a text message when the image cannot be fetched/delivered.
      await sendText([
        `📱 *UPI QR / link* — Order #${orderNumber}`,
        `Amount: ${RUPEES.format(total)}`,
        `UPI ID: *${upiId}*`,
        `UPI link: ${upiUri}`,
        '',
        'After paying, please show the payment confirmation to your waiter.',
      ].join('\n'));
    }
  }

  // No thank-you here: it is sent only when the waiter clicks "Bill Paid" in the ERP.
  return true;
};

/**
 * The thank-you after the bill is settled (status "paid"). Goes out on
 * WhatsApp while the 24-hour window is open; skipped (not failed loudly) when
 * it has closed, because Meta refuses free-form copy after that.
 */
const sendThankYouToCustomer = async ({ order } = {}) => {
  if (!order) return { sent: false, reason: 'no-order' };

  const contactInfo = await resolveOrderContact(order);
  const phone = withCountry(normaliseWaId(contactInfo.phone));
  if (!phone) return { sent: false, reason: 'no-phone' };

  const contact = await upsertContact({ phone, name: contactInfo.name, email: contactInfo.email });
  if (!contact) return { sent: false, reason: 'error', error: 'The lead could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const name = contactInfo.name ? `, ${contactInfo.name}` : '';
  const total = money(order.total);
  const isDelivery = String(order.order_type || '').toLowerCase() === 'delivery';
  const text = isDelivery
    ? [
        `🙏 *Thank you for choosing ${RESTAURANT_NAME}${name}!*`,
        '',
        `Your delivery order${order.order_number ? ` #${order.order_number}` : ''} of ${RUPEES.format(total)} has been delivered.`,
        'We hope you enjoyed your meal! 🍛',
        '',
        '⭐ *Share your review*',
        'Please reply with your rating (1–5) and a short review — your feedback helps us serve you better.',
        'We look forward to serving you again soon!',
      ].join('\n')
    : isTakeawayType(order.order_type)
    ? [
        `🙏 *Thank you for choosing ${RESTAURANT_NAME}${name}!*`,
        '',
        `Your takeaway order${order.order_number ? ` #${order.order_number}` : ''} of ${RUPEES.format(total)} has been collected.`,
        'We hope you enjoyed your meal — please visit us again soon! 🍛',
      ].join('\n')
    : [
        `🙏 *Thank you for visiting ${RESTAURANT_NAME}${name}!*`,
        '',
        `Your bill${order.order_number ? ` for Order #${order.order_number}` : ''} of ${RUPEES.format(total)} is settled.`,
        'We hope you enjoyed your meal — please visit us again soon! 🍛',
      ].join('\n');

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    // Outside the window only an approved template can reach the customer.
    let byTemplate = null;
    try {
      byTemplate = await sendByApprovedTemplate({
        contact,
        conversation,
        source: 'order-thankyou',
        orderId: order.id,
        facts: {
          name: contactInfo.name || 'there',
          order_number: String(order.order_number || ''),
          details: text.replace(/\s*\n+\s*/g, ' · '),
          total: RUPEES.format(total),
          eta: '',
          order_type: isDelivery ? 'Home delivery' : 'Order',
        },
        templateNames: thankYouTemplateNames(),
      });
    } catch (err) {
      console.error('[Leads] The thank-you template was not sent:', err?.message || err);
    }
    return byTemplate ?? { sent: false, reason: 'outside-24h' };
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  const outcome = await botFlowService.sendLine({
    account,
    contact,
    conversation,
    text,
    payload: { source: 'order-thankyou', order_id: String(order.id), order_number: order.order_number || null },
  });

  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error ?? null };
};

/**
 * Sent when the chef marks a takeaway/pickup order ready: the guest is told
 * their food is prepared and waiting at the counter. The order and payment
 * details already went out with the chef's confirmation, so this second
 * message carries no bill lines, total or payment block. Follows the same
 * 24-hour window rule as the thank-you (free-form only while the window is
 * open); the team copy is still written to the thread so the inbox shows what
 * the guest was sent.
 */
const sendTakeawayReadyToCustomer = async ({ order, items = null } = {}) => {
  if (!order) return { sent: false, reason: 'no-order' };

  const contactInfo = await resolveOrderContact(order);
  const phone = withCountry(normaliseWaId(contactInfo.phone));
  if (!phone) return { sent: false, reason: 'no-phone' };

  const contact = await upsertContact({ phone, name: contactInfo.name, email: contactInfo.email });
  if (!contact) return { sent: false, reason: 'error', error: 'The lead could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const orderNumber = order.order_number || order.id;
  const total = money(order.total);

  const paymentLines = composeTakeawayPaymentNote(order);
  const parts = [
    contactInfo.name ? `✅ *${contactInfo.name}, your order is ready!*` : '✅ *Your order is ready!*',
    `Order #${orderNumber}`,
    '',
    'Your order is prepared and waiting at the counter — please come and collect it. 🍛',
    ...(paymentLines.length ? ['', ...paymentLines] : []),
    '',
    `Thank you for ordering from ${RESTAURANT_NAME}!`,
  ];

  const text = parts.join('\n');
  const payload = {
    source: 'takeaway-ready',
    order_id: String(order.id),
    order_number: order.order_number || null,
    total,
    customer_name: contactInfo.name || null,
  };

  const note = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'note',
      kind: 'note',
      status: 'sent',
      meta_id: null,
      body: text,
      payload,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { last_message_at: note.created_at, status: 'open' },
  }).catch(() => {});

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    const delivery = { sent: false, reason: 'outside-24h' };
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery } },
    }).catch(() => {});
    try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }
    return delivery;
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  const outcome = await botFlowService.sendLine({
    account,
    contact,
    conversation,
    text,
    payload: { ...payload, note_id: note.id },
  });

  const delivery = outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error ?? null };
  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery } },
    });
  } catch (err) {
    console.error('[Leads] the takeaway-ready stamp was not written:', err.message);
  }
  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return delivery;
};

/**
 * A WhatsApp update aimed at a staff member (rider, counter) rather than a
 * customer. Written into the same lead thread so the inbox shows what was
 * sent. Inside the 24-hour window the copy goes out free-form; outside it, an
 * approved staff template (RIDER_WA_TEMPLATE / STAFF_WA_TEMPLATE or the
 * published defaults) is tried, and the verdict is stamped on the note.
 */
const sendStaffWhatsApp = async ({
  phone: rawPhone,
  name = '',
  text,
  source = 'staff-alert',
  facts = {},
  templateNames = null,
  payload = {},
} = {}) => {
  if (!text) return { sent: false, reason: 'no-text' };

  const phone = withCountry(normaliseWaId(rawPhone));
  if (!phone) return { sent: false, reason: 'no-phone' };

  const contact = await upsertContact({ phone, name, email: null });
  if (!contact) return { sent: false, reason: 'error', error: 'The contact could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const notePayload = { source, ...payload };
  const note = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'note',
      kind: 'note',
      status: 'sent',
      meta_id: null,
      body: String(text).slice(0, 4000),
      payload: notePayload,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { last_message_at: note.created_at, status: 'open' },
  }).catch(() => {});

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  const windowOpen = lastInbound && Date.now() - lastInbound.created_at.getTime() <= WINDOW_MS;

  let result;
  if (windowOpen) {
    const account = await wa.getAccount();
    if (!wa.canSend(account)) {
      result = { sent: false, reason: 'cannot-send' };
    } else {
      try {
        const outcome = await botFlowService.sendLine({
          account,
          contact,
          conversation,
          text,
          payload: { ...notePayload, note_id: note.id },
        });
        result = outcome.status === 'sent'
          ? { sent: true, meta_id: outcome.metaId }
          : { sent: false, reason: 'refused', error: outcome.error ?? null };
      } catch (err) {
        result = { sent: false, reason: 'error', error: String(err?.message || 'Could not send') };
      }
    }
  } else {
    let byTemplate = null;
    try {
      byTemplate = await sendByApprovedTemplate({
        contact,
        conversation,
        noteId: note.id,
        source,
        facts: {
          name: name || 'there',
          details: String(text).replace(/\s*\n+\s*/g, ' · ').slice(0, 900),
          ...facts,
        },
        templateNames,
      });
    } catch (err) {
      console.error('[Leads] staff template send failed:', err?.message || err);
    }
    result = byTemplate ?? { sent: false, reason: 'outside-24h' };
  }

  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...notePayload, delivery: result } },
    });
  } catch (err) {
    console.error('[Leads] the staff alert stamp was not written:', err.message);
  }
  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return result;
};

/**
 * Opens the Rider Hub in the AOTMS ERP app (or the web Rider Hub when the app
 * is not installed) on the rider's phone. The optional delivery id lets the hub
 * accept or reject that exact order straight from the WhatsApp notification.
 */
const riderHubUrl = (deliveryId = null, action = 'accept') => {
  const base = `${menuBaseUrl()}/rider`;
  if (!deliveryId) return `${base}?tab=available`;
  const param = action === 'reject' ? 'reject' : 'accept';
  return `${base}?tab=available&${param}=${encodeURIComponent(String(deliveryId))}`;
};

/**
 * Tells every active rider on WhatsApp that the kitchen has accepted a delivery
 * order: the details, cook time and Accept / Reject links that open the Biryani
 * Box app straight on that request. Riders without a phone on file are skipped
 * (and logged so the missing number can be fixed), and a template keeps the
 * alert deliverable outside the 24-hour window.
 */
const notifyRidersOnAccept = async ({ order, etaMinutes, deliveryId = null } = {}) => {
  if (!order || String(order.order_type || '').toLowerCase() !== 'delivery') {
    return { notified: 0, results: [] };
  }

  const riders = await prisma.user.findMany({
    where: { role: { in: ['delivery', 'rider'] }, is_active: true },
    select: { id: true, name: true, phone: true },
  });

  const eta = Number(etaMinutes) > 0 ? Math.round(Number(etaMinutes)) : (order.estimated_cooking_minutes || 20);
  const orderNumber = order.order_number || order.id;
  const address = String(order.delivery_address || '').trim();
  const total = money(order.total);
  const method = String(order.payment_method || '').toLowerCase();
  const status = String(order.payment_status || '').toLowerCase();
  const collectCash = method === 'cash' || status === 'cod';
  const itemLines = (Array.isArray(order.items) ? order.items : [])
    .map((item) => `${item.name} ×${item.quantity}`)
    .join(', ');
  const acceptUrl = riderHubUrl(deliveryId, 'accept');
  const rejectUrl = riderHubUrl(deliveryId, 'reject');

  const lines = [
    `🛵 *New delivery order #${orderNumber} — accept or reject*`,
    `Chef accepted this order. Estimated cooking time: about ${eta} mins.`,
    '',
    `✅ *Accept:* ${acceptUrl}`,
    `❌ *Reject:* ${rejectUrl}`,
  ];
  if (itemLines) lines.push('', `Items: ${itemLines}`);
  if (address) lines.push(`Deliver to: ${address}`);
  if (total > 0) {
    lines.push(collectCash
      ? `Payment: Collect ₹${total} cash on delivery.`
      : 'Payment: Prepaid — no cash to collect.');
  }
  lines.push('', 'Tap Accept to reserve the delivery in the AOTMS ERP app, or Reject to skip it. You will get an ERP alert once the order is prepared.');
  const text = lines.join('\n');

  const facts = {
    order_number: String(orderNumber),
    total: RUPEES.format(total),
    eta: String(eta),
    order_type: 'Home delivery',
  };
  const payload = {
    order_id: String(order.id),
    order_number: order.order_number || null,
    rider_alert: true,
    accept_url: acceptUrl,
    reject_url: rejectUrl,
  };

  const results = await Promise.all(riders.map(async (rider) => {
    if (!withCountry(normaliseWaId(rider.phone))) {
      return { rider_id: rider.id, sent: false, reason: 'no-phone' };
    }
    try {
      const outcome = await sendStaffWhatsApp({
        phone: rider.phone,
        name: rider.name || '',
        text,
        source: 'rider-new-delivery',
        facts,
        templateNames: riderTemplateNames(),
        payload,
      });
      return { rider_id: rider.id, ...outcome };
    } catch (err) {
      return { rider_id: rider.id, sent: false, reason: 'error', error: String(err?.message || err) };
    }
  }));

  const missingPhone = results.filter((r) => r.reason === 'no-phone').length;
  if (missingPhone > 0) {
    console.warn(`[Riders] Rider WhatsApp skipped for ${missingPhone} rider(s) with no phone number on file.`);
  }

  return { notified: results.filter((r) => r.sent).length, results };
};

/**
 * Tells the rider on WhatsApp that the packed order has been handed over at the
 * counter (or is ready to collect): assigned rider when known, otherwise every
 * active rider so one can accept and pick it up.
 */
const notifyRidersOnDispatch = async ({ order, delivery = null, rider = null } = {}) => {
  if (!order) return { notified: 0, results: [] };

  const recipients = rider
    ? [{ id: rider.id, name: rider.name, phone: rider.phone }]
    : await prisma.user.findMany({
        where: { role: { in: ['delivery', 'rider'] }, is_active: true },
        select: { id: true, name: true, phone: true },
      });

  const orderNumber = order.order_number || order.id;
  const address = String(order.delivery_address || delivery?.delivery_address || '').trim();
  const total = money(order.total);
  const method = String(order.payment_method || '').toLowerCase();
  const status = String(order.payment_status || '').toLowerCase();
  const collectCash = method === 'cash' || status === 'cod';
  const pickupUrl = riderHubUrl(rider ? null : delivery?.id || null);

  const lines = [
    `📦 *Order #${orderNumber} is ready at the counter*`,
    rider
      ? 'The packed order has been dispatched to you. Collect it from the counter with the 4-digit pickup OTP, then tap *Picked Up* in Rider Hub to start the delivery.'
      : 'The packed order has been dispatched to riders. Accept it in Rider Hub, collect it from the counter with the 4-digit pickup OTP shown there, and mark Picked Up.',
    '',
    `👉 *Open Rider Hub:* ${pickupUrl}`,
  ];
  if (address) lines.push('', `Deliver to: ${address}`);
  if (total > 0) {
    lines.push(collectCash
      ? `Payment: Collect ₹${total} cash on delivery.`
      : 'Payment: Prepaid — no cash to collect.');
  }
  const text = lines.join('\n');

  const facts = {
    order_number: String(orderNumber),
    total: RUPEES.format(total),
    eta: '',
    order_type: 'Home delivery',
  };
  const payload = {
    order_id: String(order.id),
    order_number: order.order_number || null,
    rider_alert: true,
    pickup_url: pickupUrl,
  };

  const results = await Promise.all(recipients.map(async (r) => {
    if (!withCountry(normaliseWaId(r.phone))) {
      return { rider_id: r.id, sent: false, reason: 'no-phone' };
    }
    try {
      const outcome = await sendStaffWhatsApp({
        phone: r.phone,
        name: r.name || '',
        text,
        source: 'rider-pickup-ready',
        facts,
        templateNames: riderTemplateNames(),
        payload,
      });
      return { rider_id: r.id, ...outcome };
    } catch (err) {
      return { rider_id: r.id, sent: false, reason: 'error', error: String(err?.message || err) };
    }
  }));

  const missingPhone = results.filter((r) => r.reason === 'no-phone').length;
  if (missingPhone > 0) {
    console.warn(`[Riders] Handover WhatsApp skipped for ${missingPhone} rider(s) with no phone number on file.`);
  }

  return { notified: results.filter((r) => r.sent).length, results };
};

/**
 * Sent when the rider picks up a delivery order: the customer is told their
 * order has started, who is bringing it and how to follow the rider's live
 * location. Follows the same 24-hour window rule as the other customer updates
 * (free-form only while the window is open, an approved template otherwise);
 * the team copy is still written to the thread so the inbox shows what the
 * guest was sent.
 */
const sendOrderStartedToCustomer = async ({ order, delivery = null, rider = null } = {}) => {
  if (!order) return { sent: false, reason: 'no-order' };

  const contactInfo = await resolveOrderContact(order);
  const phone = withCountry(normaliseWaId(contactInfo.phone));
  if (!phone) return { sent: false, reason: 'no-phone' };

  const contact = await upsertContact({ phone, name: contactInfo.name, email: contactInfo.email });
  if (!contact) return { sent: false, reason: 'error', error: 'The lead could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const orderNumber = order.order_number || order.id;
  const riderName = String(rider?.name || '').trim();
  const riderPhone = String(rider?.phone || '').trim();
  const trackingUrl = order.id ? `${menuBaseUrl()}/track/${encodeURIComponent(String(order.id))}` : '';

  // Rider's live position: stored lat/lng first, else a "lat,lng" string.
  const toCoordinate = (value) => {
    if (value === null || value === undefined || value === '') return NaN;
    const num = Number(value);
    return Number.isFinite(num) ? num : NaN;
  };
  let lat = toCoordinate(delivery?.rider_lat);
  let lng = toCoordinate(delivery?.rider_lng);
  if (!(Number.isFinite(lat) && Number.isFinite(lng)) && typeof delivery?.current_location === 'string') {
    const match = delivery.current_location.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (match) { lat = Number(match[1]); lng = Number(match[2]); }
  }
  const liveLocationUrl = (Number.isFinite(lat) && Number.isFinite(lng))
    ? `https://www.google.com/maps?q=${lat},${lng}`
    : null;

  const parts = [
    contactInfo.name
      ? `🛵 *${contactInfo.name}, your order has started!*`
      : '🛵 *Your order has started!*',
    `Order #${orderNumber} is picked up and on the way to you.`,
  ];
  if (riderName || riderPhone) {
    parts.push('', `Rider: ${[riderName, riderPhone].filter(Boolean).join(' · ')}`);
  }
  if (trackingUrl) {
    parts.push('', `📍 *Track your order live:* ${trackingUrl}`);
    parts.push(liveLocationUrl
      ? `🗺️ Rider on map: ${liveLocationUrl}`
      : 'Your rider will start sharing live location shortly.');
  } else if (liveLocationUrl) {
    parts.push(`📍 Live location: ${liveLocationUrl}`);
  } else {
    parts.push('📍 Live location: your rider will share it shortly.');
  }
  // The delivery OTP travels with the same message so the customer has it by
  // the time the rider arrives. It is never included once already verified.
  const deliveryOtp = String(delivery?.delivery_otp || '').trim();
  if (deliveryOtp && !delivery?.delivery_otp_verified_at) {
    parts.push('', `🔐 *Delivery OTP:* ${deliveryOtp} — share this code with your rider at handover.`);
  }
  const paymentLines = composeDeliveryPaymentNote(order);
  if (paymentLines.length) parts.push('', ...paymentLines);
  parts.push('', `Thank you for ordering from ${RESTAURANT_NAME}!`);

  const text = parts.join('\n');
  const payload = {
    source: 'delivery-started',
    order_id: String(order.id),
    order_number: order.order_number || null,
    customer_name: contactInfo.name || null,
    rider_name: riderName || null,
    live_location: liveLocationUrl,
    tracking_url: trackingUrl || null,
  };

  const note = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'note',
      kind: 'note',
      status: 'sent',
      meta_id: null,
      body: text,
      payload,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { last_message_at: note.created_at, status: 'open' },
  }).catch(() => {});

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    // Outside the window only an approved template can reach the customer.
    let byTemplate = null;
    try {
      byTemplate = await sendByApprovedTemplate({
        contact,
        conversation,
        noteId: note.id,
        source: 'delivery-started',
        orderId: order.id,
        facts: {
          name: contactInfo.name || 'there',
          order_number: String(orderNumber),
          details: text.replace(/\s*\n+\s*/g, ' · '),
          total: RUPEES.format(money(order.total)),
          eta: '',
          order_type: 'Home delivery',
        },
        templateNames: startedTemplateNames(),
      });
    } catch (err) {
      console.error('[Leads] The order-started template was not sent:', err?.message || err);
    }
    const result = byTemplate ?? { sent: false, reason: 'outside-24h' };
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery: result } },
    }).catch(() => {});
    try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }
    return result;
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  const outcome = await botFlowService.sendLine({
    account,
    contact,
    conversation,
    text,
    payload: { ...payload, note_id: note.id },
  });

  const result = outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error ?? null };
  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery: result } },
    });
  } catch (err) {
    console.error('[Leads] the delivery-started stamp was not written:', err.message);
  }
  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return result;
};

/**
 * Sent when the rider reaches the customer or taps "Resend OTP": the code the
 * customer reads out at handover so the delivery can be completed. Follows the
 * same 24-hour window rule as the other customer updates (free-form while the
 * window is open, an approved template otherwise). The plain code is never
 * returned to the rider app.
 */
const sendDeliveryOtpToCustomer = async ({ order, delivery = null } = {}) => {
  if (!order) return { sent: false, reason: 'no-order' };
  const otp = String(delivery?.delivery_otp || '').trim();
  if (!otp) return { sent: false, reason: 'no-otp' };

  const contactInfo = await resolveOrderContact(order);
  const phone = withCountry(normaliseWaId(contactInfo.phone));
  if (!phone) return { sent: false, reason: 'no-phone' };

  const contact = await upsertContact({ phone, name: contactInfo.name, email: contactInfo.email });
  if (!contact) return { sent: false, reason: 'error', error: 'The lead could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const orderNumber = order.order_number || order.id;
  const expiresAt = delivery?.delivery_otp_expires ? new Date(delivery.delivery_otp_expires) : null;
  const hoursLeft = expiresAt && !Number.isNaN(expiresAt.getTime())
    ? Math.max(1, Math.round((expiresAt.getTime() - Date.now()) / 3600000))
    : null;

  const parts = [
    contactInfo.name ? `🔐 *${contactInfo.name}, your delivery OTP*` : '🔐 *Your delivery OTP*',
    `Order #${orderNumber} is arriving. Share this code with your rider at handover: *${otp}*`,
  ];
  if (hoursLeft) parts.push(`This code is valid for the next ${hoursLeft} hour${hoursLeft === 1 ? '' : 's'}.`);
  parts.push('', 'Do not share this code before your order is handed over.');

  const text = parts.join('\n');
  const payload = {
    source: 'delivery-otp',
    order_id: String(order.id),
    order_number: order.order_number || null,
    delivery_id: delivery?.id || null,
    customer_name: contactInfo.name || null,
    otp_expires: delivery?.delivery_otp_expires || null,
  };

  const note = await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'out',
      message_type: 'note',
      kind: 'note',
      status: 'sent',
      meta_id: null,
      body: text,
      payload,
    },
  });
  await prisma.whatsAppConversation.update({
    where: { id: conversation.id },
    data: { last_message_at: note.created_at, status: 'open' },
  }).catch(() => {});

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  if (!lastInbound || Date.now() - lastInbound.created_at.getTime() > WINDOW_MS) {
    // Outside the window only an approved template can reach the customer.
    let byTemplate = null;
    try {
      byTemplate = await sendByApprovedTemplate({
        contact,
        conversation,
        noteId: note.id,
        source: 'delivery-otp',
        orderId: order.id,
        facts: {
          name: contactInfo.name || 'there',
          order_number: String(orderNumber),
          details: `Delivery OTP: ${otp}`,
          total: RUPEES.format(money(order.total)),
          eta: '',
          order_type: 'Home delivery',
        },
        templateNames: deliveryOtpTemplateNames(),
      });
    } catch (err) {
      console.error('[Leads] The delivery-otp template was not sent:', err?.message || err);
    }
    const result = byTemplate ?? { sent: false, reason: 'outside-24h' };
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery: result } },
    }).catch(() => {});
    try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }
    return result;
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) return { sent: false, reason: 'cannot-send' };

  const outcome = await botFlowService.sendLine({
    account,
    contact,
    conversation,
    text,
    payload: { ...payload, note_id: note.id },
  });

  const result = outcome.status === 'sent'
    ? { sent: true, meta_id: outcome.metaId }
    : { sent: false, reason: 'refused', error: outcome.error ?? null };
  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...payload, delivery: result } },
    });
  } catch (err) {
    console.error('[Leads] the delivery-otp stamp was not written:', err.message);
  }
  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return result;
};

/**
 * Records an order on the Leads side: the lead, the chat session and the
 * priced note the team sees. The customer's WhatsApp update is not sent here —
 * it leaves from sendKitchenConfirmation once the chef accepts the order.
 *
 * Answers `{ lead_id, conversation_id, note_id, delivery, duplicate }`.
 * Throws a BookingError for input the caller must fix (no phone / no items).
 */
const recordOrderBooking = async (input = {}) => {
  const phone = withCountry(normaliseWaId(input.phone));

  if (!phone) throw new BookingError('A phone number with its country code is required');

  const items = pricedLines(input.items);

  if (items.length === 0) throw new BookingError('An order without items cannot be recorded');

  const name = String(input.name || '').trim().slice(0, 120);
  const email = String(input.email || '').trim().slice(0, 160) || null;
  const orderType = String(input.order_type || '').trim().slice(0, 30);
  const tableNumber = String(input.table_number || '').trim().slice(0, 20);
  const paymentMethod = String(input.payment_method || '').trim().slice(0, 30);
  const orderId = input.order_id ? String(input.order_id) : null;
  const orderNumber = input.order_number ? String(input.order_number).slice(0, 40) : null;
  // An add-on merges into an order the table already has: it is always a new
  // note, never deduplicated against the first booking.
  const addon = Boolean(input.addon);
  const addedItems = pricedLines(input.added_items);
  // The total the customer is actually paying, after coupons and gift cards.
  // Only when the caller omitted it does the sum of the lines stand in.
  const total = money(input.total)
    || Number(items.reduce((sum, line) => sum + line.line_total, 0).toFixed(2));

  const body = String(input.note || '').trim().slice(0, 4000)
    || (addon
      ? composeAddonNote({ name, items, addedItems, total, orderType, tableNumber, orderNumber })
      : composeNote({ name, items, total, orderType, tableNumber, orderNumber }));

  const contact = await upsertContact({ phone, name, email });

  if (!contact) throw new BookingError('The lead could not be stored — try the order again', 503);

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
    order_id: orderId,
    order_number: orderNumber,
    ...(addon ? { addon: true, added_items: addedItems } : {}),
  };

  const previous = addon ? null : await existingBooking({
    conversation,
    orderId,
    total,
    orderType,
    tableNumber,
    name,
  });

  let note;

  if (previous) {
    note = await prisma.whatsAppMessage.findUnique({ where: { id: previous.id } });
  } else {
    note = await prisma.whatsAppMessage.create({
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
  }

  const storedPayload = note.payload && typeof note.payload === 'object' ? note.payload : payload;

  // The customer's copy is deliberately not sent here: the kitchen answers
  // first and may take unavailable items off, so their single update goes out
  // from sendKitchenConfirmation when the chef accepts. Stamping the reason
  // keeps the Leads screen honest about why nothing has left yet.
  const delivery = { sent: false, reason: 'awaiting-kitchen-confirmation' };

  try {
    await prisma.whatsAppMessage.update({
      where: { id: note.id },
      data: { payload: { ...storedPayload, delivery } },
    });
  } catch (err) {
    // The stamp is how Leads explains what happened; losing it must not undo
    // a booking that is already written.
    console.error('[Leads] the delivery stamp was not written:', err.message);
  }

  // Open inboxes re-read the thread instead of waiting for their next poll.
  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  return {
    lead_id: contact.id,
    conversation_id: conversation.id,
    note_id: note.id,
    delivery,
    duplicate: Boolean(previous),
  };
};

module.exports = {
  BookingError,
  recordOrderBooking,
  sendKitchenConfirmation,
  sendTakeawayReadyToCustomer,
  sendOrderStartedToCustomer,
  sendDeliveryOtpToCustomer,
  sendOrderBill,
  handleBillTap,
  sendThankYouToCustomer,
  sendStaffWhatsApp,
  notifyRidersOnAccept,
  notifyRidersOnDispatch,
  riderHubUrl,
  composeNote,
  composeAddonNote,
  composeConfirmNote,
  composeBillText,
  composeTakeawayPaymentNote,
  composeDeliveryPaymentNote,
  isTakeawayType,
  addItemsMenuUrl,
  pricedLines,
  withCountry,
  resolveOrderContact,
  upsertContact,
  sendByApprovedTemplate,
  WINDOW_MS,
  DUPLICATE_MS,
};
