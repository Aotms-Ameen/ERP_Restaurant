// Review automation — the WhatsApp thank-you + one-time feedback link that goes
// out when an order reaches its final completed state.
//
// Completion points (see the call sites):
//   dine-in / takeaway -> order status "paid" in routes/orders.js
//   delivery           -> delivery status "delivered" in routes/deliveries.js
//
// The whole pipeline hangs off one ReviewRequest row per order. `order_id` is
// unique, and sending_status moves pending -> sending -> sent/failed atomically
// (updateMany as the claim), so a retried status call or a duplicate transition
// can never send a second WhatsApp message for the same order.
//
// Sending reuses the existing WhatsApp integration exactly like the other
// customer messages: free-form while the 24-hour customer-service window is
// open, otherwise an approved template (REVIEW_WA_TEMPLATE or the defaults).
// Failed attempts are recorded with their error and retried with backoff by the
// background sweep started from server.js.

const crypto = require('crypto');
const prisma = require('../config/prisma');
const inboxBus = require('../utils/inboxBus');
const wa = require('./whatsappService');
const botFlowService = require('./whatsappBotFlow');
const orderBooking = require('./orderBooking');
const { normaliseWaId } = require('../utils/phone');

const WINDOW_MS = orderBooking.WINDOW_MS || 24 * 60 * 60 * 1000;
const MAX_ATTEMPTS = 3;
const RETRY_BASE_MS = 5 * 60 * 1000;

/** Production storefront origin for the public feedback page. */
const feedbackBaseUrl = () => {
  const pickHttps = (value) => String(value || '')
    .split(',')
    .map((part) => part.trim())
    .find((part) => /^https:\/\//i.test(part));

  return (pickHttps(process.env.REVIEW_LINK_BASE_URL)
    || pickHttps(process.env.PUBLIC_MENU_URL)
    || pickHttps(process.env.CLIENT_URL)
    || 'https://erp.aotms.com').replace(/\/+$/, '');
};

/** Collapse the storefront's order_type spellings into three canonical types. */
const normalizeOrderType = (raw) => {
  const value = String(raw || '').trim().toLowerCase();
  if (/^dine[\s_-]?in$/.test(value)) return 'dine-in';
  if (/^(pickup|take[\s_-]?away)$/.test(value)) return 'takeaway';
  if (value === 'delivery') return 'delivery';
  return value || 'dine-in';
};

const orderTypeLabel = (raw) => {
  const type = normalizeOrderType(raw);
  if (type === 'dine-in') return 'Dine-in';
  if (type === 'takeaway') return 'Takeaway';
  if (type === 'delivery') return 'Home delivery';
  return type;
};

const reviewTemplateNames = () => {
  const configured = String(process.env.REVIEW_WA_TEMPLATE || '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

  return [...new Set([
    ...configured,
    'review_request',
    'order_review_request',
    'feedback_request',
    'order_feedback',
  ])];
};

const newToken = () => crypto.randomBytes(24).toString('hex');

const RUPEES = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const restaurantName = () => String(process.env.BILL_RESTAURANT_NAME || 'AOTMS ERP').trim() || 'AOTMS ERP';

const formatTotal = (total) => {
  if (total === null || total === undefined || total === '') return '';
  const value = Number(total);
  return Number.isFinite(value) ? RUPEES.format(value) : '';
};

/**
 * The single customer-facing thank-you copy, with the unique feedback link.
 * This replaces the separate order thank-you message so a completed order
 * produces exactly one WhatsApp message.
 */
const composeReviewMessage = ({ customerName = '', orderNumber = '', orderType = '', total = null, reviewUrl = '' } = {}) => {
  const fullName = String(customerName || '').trim();
  const nameSuffix = fullName ? `, ${fullName}` : '';
  const type = normalizeOrderType(orderType);
  const restaurant = restaurantName();
  const orderRef = orderNumber ? ` #${orderNumber}` : '';
  const amount = formatTotal(total);
  const amountPhrase = amount ? ` of ${amount}` : '';

  let intro;
  let bodyLines;
  if (type === 'delivery') {
    intro = `🙏 *Thank you for choosing ${restaurant}${nameSuffix}!*`;
    bodyLines = [
      `Your delivery order${orderRef}${amountPhrase} has been delivered.`,
      'We hope you enjoyed your meal! 🍛',
    ];
  } else if (type === 'takeaway') {
    intro = `🙏 *Thank you for choosing ${restaurant}${nameSuffix}!*`;
    bodyLines = [
      `Your takeaway order${orderRef}${amountPhrase} has been collected.`,
      'We hope you enjoyed your meal — please visit us again soon! 🍛',
    ];
  } else if (type === 'dine-in') {
    intro = `🙏 *Thank you for visiting ${restaurant}${nameSuffix}!*`;
    bodyLines = [
      `Your bill${orderNumber ? ` for Order #${orderNumber}` : ''}${amountPhrase} is settled.`,
      'We hope you enjoyed your meal — please visit us again soon! 🍛',
    ];
  } else {
    intro = `🙏 *Thank you for choosing ${restaurant}${nameSuffix}!*`;
    bodyLines = ['We hope you enjoyed your experience with us.'];
  }

  return [
    intro,
    '',
    ...bodyLines,
    '',
    'Your feedback means a lot to us. Please take a moment to share your experience.',
    '',
    '⭐ *Share Your Feedback:*',
    reviewUrl,
    '',
    'Thank you for your support!',
  ].join('\n');
};

/**
 * Creates the one ReviewRequest row for an order (or returns the existing one).
 * A number that cannot be normalised is recorded as a permanent failure with a
 * readable reason instead of disappearing — the dashboard surfaces it.
 */
const ensureReviewRequest = async (order) => {
  if (!order?.id) return null;

  const existing = await prisma.reviewRequest.findUnique({ where: { order_id: String(order.id) } });
  if (existing) return existing;

  let contactInfo = { phone: '', name: '', email: null };
  try {
    contactInfo = await orderBooking.resolveOrderContact(order);
  } catch (err) {
    console.error('[Reviews] contact lookup failed:', err?.message || err);
  }

  const waId = normaliseWaId(contactInfo.phone);
  const phone = waId ? orderBooking.withCountry(waId) : null;
  const token = newToken();
  const url = `${feedbackBaseUrl()}/feedback/${token}`;

  const data = {
    order_id: String(order.id),
    order_number: order.order_number ? String(order.order_number) : null,
    customer_id: order.customer_id || null,
    customer_name: String(contactInfo.name || order.customer_name || '').trim().slice(0, 120) || null,
    whatsapp_number: phone,
    order_type: normalizeOrderType(order.order_type),
    message_type: 'review_request',
    feedback_token: token,
    feedback_url: url,
    sending_status: phone ? 'pending' : 'failed',
    error_details: phone ? null : 'No valid WhatsApp number on this order',
    next_retry_at: null,
  };

  try {
    return await prisma.reviewRequest.create({ data });
  } catch (err) {
    // Another completion event won the unique(order_id) race — use its row.
    if (err?.code === 'P2002') {
      return prisma.reviewRequest.findUnique({ where: { order_id: String(order.id) } });
    }
    throw err;
  }
};

/** The actual send: free-form inside the 24h window, approved template outside. */
const sendReviewMessage = async (request) => {
  const phone = request.whatsapp_number;
  if (!phone) return { sent: false, reason: 'no-phone', error: 'No valid WhatsApp number on this order' };

  let total = null;
  try {
    const order = await prisma.order.findUnique({ where: { id: request.order_id } });
    total = order?.total ?? null;
  } catch (err) {
    console.error('[Reviews] order total lookup failed:', err?.message || err);
  }

  const name = request.customer_name || '';
  const text = composeReviewMessage({
    customerName: name,
    orderNumber: request.order_number || '',
    orderType: request.order_type || '',
    total,
    reviewUrl: request.feedback_url || '',
  });

  const contact = await orderBooking.upsertContact({ phone, name, email: null });
  if (!contact) return { sent: false, reason: 'error', error: 'The customer contact could not be stored' };

  let conversation = await prisma.whatsAppConversation.findFirst({
    where: { contact_id: contact.id, status: 'open' },
    orderBy: { last_message_at: 'desc' },
  });
  if (!conversation) conversation = await prisma.whatsAppConversation.create({ data: { contact_id: contact.id } });

  const lastInbound = await prisma.whatsAppMessage.findFirst({
    where: { direction: 'in', conversation: { is: { contact_id: contact.id } } },
    orderBy: { created_at: 'desc' },
    select: { created_at: true },
  });
  const windowOpen = Boolean(lastInbound)
    && Date.now() - new Date(lastInbound.created_at).getTime() <= WINDOW_MS;

  if (!windowOpen) {
    // Meta refuses free-form copy after 24h; only an approved template works.
    let byTemplate = null;
    try {
      byTemplate = await orderBooking.sendByApprovedTemplate({
        contact,
        conversation,
        source: 'review-request',
        orderId: request.order_id,
        facts: {
          name: name || 'there',
          order_number: String(request.order_number || ''),
          // Positional {{3}} and all named review-link tokens resolve to the URL.
          details: request.feedback_url || '',
          review_link: request.feedback_url || '',
          total: formatTotal(total) || '',
          eta: '',
          order_type: orderTypeLabel(request.order_type),
        },
        templateNames: reviewTemplateNames(),
      });
    } catch (err) {
      return { sent: false, reason: 'error', error: String(err?.message || 'The review template could not be sent') };
    }

    if (!byTemplate) {
      return {
        sent: false,
        reason: 'outside-24h',
        error: 'The 24-hour messaging window is closed and no approved review template is available (set REVIEW_WA_TEMPLATE)',
      };
    }
    if (byTemplate.sent) return { sent: true, meta_id: byTemplate.meta_id || null, via: 'template' };
    return {
      sent: false,
      reason: byTemplate.reason || 'refused',
      error: String(byTemplate.error || 'Meta refused the review template').slice(0, 300),
    };
  }

  const account = await wa.getAccount();
  if (!wa.canSend(account)) {
    return { sent: false, reason: 'cannot-send', error: 'The WhatsApp account is not connected to send messages' };
  }

  const outcome = await botFlowService.sendLine({
    account,
    contact,
    conversation,
    text,
    payload: {
      source: 'review-request',
      order_id: String(request.order_id),
      request_id: request.id,
      review_url: request.feedback_url || null,
      feedback_token: request.feedback_token,
    },
  });

  try { inboxBus.publish(conversation.id); } catch { /* nobody listening */ }

  if (outcome?.status === 'sent') return { sent: true, meta_id: outcome.metaId || null, via: 'text' };
  return {
    sent: false,
    reason: 'refused',
    error: String(outcome?.error || 'Meta refused the review request').slice(0, 300),
  };
};

/**
 * Sends one already-created request. Idempotent: a sent row is never sent again
 * and the updateMany claim guarantees only one caller can be mid-send.
 */
const sendReviewRequest = async (requestOrId) => {
  const id = typeof requestOrId === 'string' ? requestOrId : requestOrId?.id;
  if (!id) return { sent: false, reason: 'no-request' };

  const request = await prisma.reviewRequest.findUnique({ where: { id } });
  if (!request) return { sent: false, reason: 'not-found' };
  if (request.sending_status === 'sent') return { sent: false, reason: 'already-sent' };

  if (!request.whatsapp_number) {
    if (request.sending_status !== 'failed' || !request.error_details) {
      await prisma.reviewRequest.update({
        where: { id: request.id },
        data: { sending_status: 'failed', error_details: 'No valid WhatsApp number on this order', next_retry_at: null },
      });
    }
    return { sent: false, reason: 'no-phone', error: 'No valid WhatsApp number on this order' };
  }

  if ((request.attempt_count || 0) >= (request.max_attempts || MAX_ATTEMPTS)) {
    return { sent: false, reason: 'max-attempts', error: request.error_details };
  }

  const claimed = await prisma.reviewRequest.updateMany({
    where: { id: request.id, sending_status: { in: ['pending', 'failed'] } },
    data: { sending_status: 'sending', last_attempt_at: new Date() },
  });
  if (claimed.count !== 1) return { sent: false, reason: 'busy' };

  const attemptNo = (request.attempt_count || 0) + 1;
  let result;
  try {
    result = await sendReviewMessage(request);
  } catch (err) {
    result = { sent: false, reason: 'error', error: String(err?.message || err) };
  }

  if (result.sent) {
    await prisma.reviewRequest.update({
      where: { id: request.id },
      data: {
        sending_status: 'sent',
        delivery_status: 'sent',
        attempt_count: attemptNo,
        meta_message_id: result.meta_id || null,
        sent_at: new Date(),
        next_retry_at: null,
        error_details: null,
      },
    });
    return { sent: true, meta_id: result.meta_id || null, via: result.via || 'text' };
  }

  const exhausted = attemptNo >= (request.max_attempts || MAX_ATTEMPTS);
  const delay = RETRY_BASE_MS * Math.pow(2, attemptNo - 1);
  const error = String(result.error || result.reason || 'The review request could not be sent').slice(0, 500);
  await prisma.reviewRequest.update({
    where: { id: request.id },
    data: {
      sending_status: 'failed',
      attempt_count: attemptNo,
      error_details: error,
      next_retry_at: exhausted ? null : new Date(Date.now() + delay),
    },
  });
  return { sent: false, reason: result.reason || 'failed', error, attempt: attemptNo, retry_scheduled: !exhausted };
};

/** Completion hook: one idempotent entry point for all three order types. */
const triggerReviewRequest = async (order) => {
  if (!order?.id) return { sent: false, reason: 'no-order' };

  const request = await ensureReviewRequest(order);
  if (!request) return { sent: false, reason: 'no-request' };
  if (request.sending_status === 'sent') return { sent: false, reason: 'already-sent' };

  return sendReviewRequest(request);
};

/** Background sweep: retries due failed/pending requests with backoff. */
const retryPendingReviewRequests = async ({ limit = 20 } = {}) => {
  const now = new Date();
  const due = await prisma.reviewRequest.findMany({
    where: {
      sending_status: { in: ['pending', 'failed'] },
      whatsapp_number: { not: null },
      OR: [{ next_retry_at: null }, { next_retry_at: { lte: now } }],
    },
    orderBy: { created_at: 'asc' },
    take: limit,
  });

  const results = [];
  for (const request of due) {
    if ((request.attempt_count || 0) >= (request.max_attempts || MAX_ATTEMPTS)) continue;
    try {
      results.push({ id: request.id, ...(await sendReviewRequest(request.id)) });
    } catch (err) {
      console.error(`[Reviews] retry for ${request.id} failed:`, err?.message || err);
    }
  }
  return results;
};

/** Delivery receipts from the Meta webhook, matched on the wamid. */
const markDeliveryByMetaId = async (metaId, status, errorTitle = null) => {
  if (!metaId) return { count: 0 };
  const next = ['sent', 'delivered', 'read', 'failed'].includes(status) ? status : 'sent';
  const data = { delivery_status: next };
  if (next === 'delivered' || next === 'read') data.delivered_at = new Date();
  if (errorTitle) data.error_details = String(errorTitle).slice(0, 300);

  try {
    return await prisma.reviewRequest.updateMany({
      where: { meta_message_id: String(metaId) },
      data,
    });
  } catch (err) {
    console.error('[Reviews] delivery receipt could not be applied:', err?.message || err);
    return { count: 0 };
  }
};

module.exports = {
  MAX_ATTEMPTS,
  WINDOW_MS,
  feedbackBaseUrl,
  normalizeOrderType,
  orderTypeLabel,
  reviewTemplateNames,
  restaurantName,
  formatTotal,
  composeReviewMessage,
  ensureReviewRequest,
  sendReviewRequest,
  triggerReviewRequest,
  retryPendingReviewRequests,
  markDeliveryByMetaId,
};
