// Review automation tests: the completion hook, WhatsApp send (free-form inside
// the 24-hour window, approved template outside), duplicate prevention, failure
// capture and retry, and the delivery-receipt mirror.

'use strict';

const { test, describe, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const harness = require('./helpers/harness');
const {
  prisma,
  botFlowStub,
  orderBookingStub,
  waStub,
  reviewAutomation,
  reset,
  backendRoot,
} = harness;

process.env.REVIEW_LINK_BASE_URL = 'https://erp.example.test';
process.env.BILL_RESTAURANT_NAME = 'AOTMS ERP';

let orderSeq = 0;

const seedOrder = async (overrides = {}) => {
  orderSeq += 1;
  return prisma.order.create({
    data: {
      id: `o_test_${orderSeq}`,
      order_number: `BB-100${orderSeq}`,
      order_type: 'dine-in',
      customer_name: 'Asha Rao',
      customer_phone: '9876543210',
      status: 'paid',
      ...overrides,
    },
  });
};

// A recent inbound message opens the 24-hour customer-service window for the
// contact, which is what allows a free-form thank-you message.
const seedOpenWindow = async ({ phone = '919876543210', name = 'Asha Rao' } = {}) => {
  const contact = await prisma.whatsAppContact.create({ data: { phone, name } });
  const conversation = await prisma.whatsAppConversation.create({
    data: { contact_id: contact.id, status: 'open' },
  });
  await prisma.whatsAppMessage.create({
    data: {
      conversation_id: conversation.id,
      direction: 'in',
      body: 'Please confirm my order',
      created_at: new Date(),
    },
  });
  return { contact, conversation };
};

const requestForOrder = (orderId) => prisma.reviewRequest.findUnique({ where: { order_id: orderId } });

beforeEach(() => {
  reset();
  delete process.env.REVIEW_WA_TEMPLATE;
});

describe('review message copy', () => {
  test('single thank-you message combines the order details and the feedback link', () => {
    const text = reviewAutomation.composeReviewMessage({
      customerName: 'Priya Nair',
      orderNumber: 'BB-77',
      orderType: 'takeaway',
      total: 1,
      reviewUrl: 'https://erp.example.test/feedback/abcd1234',
    });

    assert.match(text, /^🙏 \*Thank you for choosing AOTMS ERP, Priya Nair!\*/);
    assert.match(text, /Your takeaway order #BB-77 of ₹1\.00 has been collected\./);
    assert.match(text, /We hope you enjoyed your meal — please visit us again soon! 🍛/);
    assert.match(text, /Your feedback means a lot to us\./);
    assert.match(text, /⭐ \*Share Your Feedback:\*\nhttps:\/\/erp\.example\.test\/feedback\/abcd1234/);
    assert.match(text, /Thank you for your support!$/);
  });

  test('falls back to the generic greeting when no name is known', () => {
    const text = reviewAutomation.composeReviewMessage({
      orderType: 'delivery',
      reviewUrl: 'https://erp.example.test/feedback/abcd1234',
    });
    assert.match(text, /^🙏 \*Thank you for choosing AOTMS ERP!\*/);
    assert.match(text, /Your delivery order has been delivered\./);
  });
});

describe('order type normalization', () => {
  test('collapses storefront spellings into dine-in, takeaway and delivery', () => {
    assert.equal(reviewAutomation.normalizeOrderType('dine-in'), 'dine-in');
    assert.equal(reviewAutomation.normalizeOrderType('Dine In'), 'dine-in');
    assert.equal(reviewAutomation.normalizeOrderType('pickup'), 'takeaway');
    assert.equal(reviewAutomation.normalizeOrderType('takeaway'), 'takeaway');
    assert.equal(reviewAutomation.normalizeOrderType('take-away'), 'takeaway');
    assert.equal(reviewAutomation.normalizeOrderType('delivery'), 'delivery');
  });
});

describe('completion trigger — all three order types', () => {
  test('Test 1 (Dine-in): completion sends one thank-you WhatsApp with a unique feedback link', async () => {
    await seedOpenWindow();
    const order = await seedOrder({ order_type: 'dine-in', order_number: 'BB-2001', customer_name: 'Asha Rao' });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, true);
    assert.equal(result.via, 'text');
    assert.equal(botFlowStub.calls.length, 1);

    const row = await requestForOrder(order.id);
    assert.ok(row, 'a ReviewRequest row must be created');
    assert.match(row.feedback_token, /^[a-f0-9]{48}$/);
    assert.equal(row.feedback_url, `https://erp.example.test/feedback/${row.feedback_token}`);
    assert.equal(row.whatsapp_number, '919876543210');
    assert.equal(row.customer_name, 'Asha Rao');
    assert.equal(row.order_type, 'dine-in');
    assert.equal(row.sending_status, 'sent');
    assert.equal(row.delivery_status, 'sent');
    assert.equal(row.attempt_count, 1);
    assert.equal(row.meta_message_id, 'wamid.free-form');
    assert.ok(row.sent_at instanceof Date);
    assert.equal(row.error_details, null);

    const call = botFlowStub.calls[0];
    assert.ok(call.text.includes(row.feedback_url), 'message must contain the unique review link');
    assert.match(call.text, /🙏 \*Thank you for visiting AOTMS ERP, Asha Rao!\*/);
    assert.match(call.text, /Your bill for Order #BB-2001 is settled\./);
    assert.equal(call.payload.source, 'review-request');
    assert.equal(call.payload.order_id, order.id);
    assert.equal(call.payload.request_id, row.id);
    assert.equal(call.payload.review_url, row.feedback_url);
    assert.equal(call.payload.feedback_token, row.feedback_token);
  });

  test('Test 2 (Takeaway): pickup spelling is normalized and the message carries the takeaway label', async () => {
    await seedOpenWindow({ phone: '919123456789', name: 'Rahul Mehta' });
    const order = await seedOrder({
      order_type: 'pickup',
      order_number: 'BB-2002',
      customer_name: 'Rahul Mehta',
      customer_phone: '9123456789',
      total: 1,
    });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, true);
    const row = await requestForOrder(order.id);
    assert.equal(row.order_type, 'takeaway');
    assert.equal(row.whatsapp_number, '919123456789');
    assert.equal(botFlowStub.calls.length, 1);
    assert.match(botFlowStub.calls[0].text, /Your takeaway order #BB-2002 of ₹1\.00 has been collected\./);
    assert.ok(botFlowStub.calls[0].text.includes(row.feedback_url));
  });

  test('Test 3 (Delivery): delivered order triggers the message and the webhook mirrors delivery status', async () => {
    await seedOpenWindow({ phone: '919000000001', name: 'Siya Khan' });
    const order = await seedOrder({
      order_type: 'delivery',
      order_number: 'BB-2003',
      customer_name: 'Siya Khan',
      customer_phone: '9000000001',
    });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, true);
    const row = await requestForOrder(order.id);
    assert.equal(row.order_type, 'delivery');
    assert.equal(row.sending_status, 'sent');
    assert.equal(botFlowStub.calls.length, 1);
    assert.match(botFlowStub.calls[0].text, /Your delivery order #BB-2003 has been delivered\./);

    await reviewAutomation.markDeliveryByMetaId(row.meta_message_id, 'delivered');
    let updated = await requestForOrder(order.id);
    assert.equal(updated.delivery_status, 'delivered');
    assert.ok(updated.delivered_at instanceof Date);

    await reviewAutomation.markDeliveryByMetaId(row.meta_message_id, 'failed', 'Recipient blocked');
    updated = await requestForOrder(order.id);
    assert.equal(updated.delivery_status, 'failed');
    assert.equal(updated.error_details, 'Recipient blocked');
  });

  test('each completed order gets its own unguessable feedback token', async () => {
    await seedOpenWindow();
    const first = await seedOrder({ order_number: 'BB-3001' });
    const second = await seedOrder({ order_number: 'BB-3002' });

    await reviewAutomation.triggerReviewRequest(first);
    await reviewAutomation.triggerReviewRequest(second);

    const a = await requestForOrder(first.id);
    const b = await requestForOrder(second.id);
    assert.notEqual(a.feedback_token, b.feedback_token);
    assert.notEqual(a.feedback_url, b.feedback_url);
  });
});

describe('duplicate prevention', () => {
  test('a repeated completion update never sends a second message', async () => {
    await seedOpenWindow();
    const order = await seedOrder({ order_number: 'BB-2101' });

    const first = await reviewAutomation.triggerReviewRequest(order);
    const second = await reviewAutomation.triggerReviewRequest(order);
    const third = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(first.sent, true);
    assert.equal(second.sent, false);
    assert.equal(second.reason, 'already-sent');
    assert.equal(third.reason, 'already-sent');
    assert.equal(botFlowStub.calls.length, 1);

    const rows = await prisma.reviewRequest.findMany({});
    assert.equal(rows.length, 1);
    assert.equal(rows[0].sending_status, 'sent');
    assert.equal(rows[0].attempt_count, 1);
  });

  test('two concurrent completion events still produce a single WhatsApp message', async () => {
    await seedOpenWindow();
    const order = await seedOrder({ order_number: 'BB-2102' });

    const results = await Promise.all([
      reviewAutomation.triggerReviewRequest(order),
      reviewAutomation.triggerReviewRequest(order),
    ]);

    assert.equal(results.filter((r) => r.sent).length, 1);
    assert.equal(botFlowStub.calls.length, 1);
    const rows = await prisma.reviewRequest.findMany({ where: { order_id: order.id } });
    assert.equal(rows.length, 1);
    assert.equal(rows[0].sending_status, 'sent');
  });
});

describe('24-hour window and approved template fallback', () => {
  test('outside the window the review link is sent through an approved template', async () => {
    process.env.REVIEW_WA_TEMPLATE = 'erp_review_request, alt_review_request';
    orderBookingStub.templateResult = { sent: true, via: 'template', meta_id: 'wamid.template-1' };
    const order = await seedOrder({ order_number: 'BB-2201', customer_name: 'Neha Verma', total: 250 });

    // No inbound message: the 24h window is closed.
    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, true);
    assert.equal(result.via, 'template');
    assert.equal(botFlowStub.calls.length, 0, 'free-form copy must not be attempted outside the window');
    assert.equal(orderBookingStub.templateCalls.length, 1);

    const args = orderBookingStub.templateCalls[0];
    const row = await requestForOrder(order.id);
    assert.equal(args.source, 'review-request');
    assert.equal(args.orderId, order.id);
    assert.equal(args.facts.review_link, row.feedback_url);
    assert.equal(args.facts.details, row.feedback_url);
    assert.equal(args.facts.name, 'Neha Verma');
    assert.equal(args.facts.order_number, 'BB-2201');
    assert.equal(args.facts.total, '₹250.00');
    assert.equal(args.templateNames[0], 'erp_review_request');
    assert.ok(args.templateNames.includes('review_request'));

    const saved = await requestForOrder(order.id);
    assert.equal(saved.sending_status, 'sent');
    assert.equal(saved.meta_message_id, 'wamid.template-1');
    assert.equal(saved.delivery_status, 'sent');
  });

  test('without an approved template the send fails clearly and schedules a retry', async () => {
    orderBookingStub.templateResult = null;
    const order = await seedOrder({ order_number: 'BB-2202' });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, false);
    assert.equal(result.reason, 'outside-24h');
    assert.equal(result.retry_scheduled, true);
    const row = await requestForOrder(order.id);
    assert.equal(row.sending_status, 'failed');
    assert.equal(row.attempt_count, 1);
    assert.match(row.error_details, /24-hour messaging window/);
    assert.match(row.error_details, /REVIEW_WA_TEMPLATE/);
    assert.ok(row.next_retry_at instanceof Date);
    assert.ok(row.next_retry_at.getTime() > Date.now());
    assert.equal(botFlowStub.calls.length, 0);
  });

  test('a refused template records Meta error and schedules a retry', async () => {
    orderBookingStub.templateResult = { sent: false, reason: 'refused', error: 'Template not approved' };
    const order = await seedOrder({ order_number: 'BB-2203' });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, false);
    const row = await requestForOrder(order.id);
    assert.equal(row.sending_status, 'failed');
    assert.equal(row.error_details, 'Template not approved');
    assert.ok(row.next_retry_at instanceof Date);
  });
});

describe('WhatsApp failures, retries and invalid numbers', () => {
  test('a free-form failure is logged, retried with backoff and then succeeds', async () => {
    await seedOpenWindow();
    const order = await seedOrder({ order_number: 'BB-2301' });
    botFlowStub.handler = async () => ({ status: 'failed', error: 'Meta is down (131000)' });

    const first = await reviewAutomation.triggerReviewRequest(order);
    assert.equal(first.sent, false);
    assert.equal(first.retry_scheduled, true);
    assert.equal(first.attempt, 1);

    let row = await requestForOrder(order.id);
    assert.equal(row.sending_status, 'failed');
    assert.equal(row.attempt_count, 1);
    assert.equal(row.error_details, 'Meta is down (131000)');
    assert.ok(row.next_retry_at instanceof Date);
    assert.ok(row.next_retry_at.getTime() > Date.now());
    assert.equal(row.meta_message_id, null);
    assert.equal(row.sent_at, null);

    // Not due yet: the sweep leaves it alone.
    const early = await reviewAutomation.retryPendingReviewRequests();
    assert.equal(early.length, 0);

    // Make the row due and let the next attempt succeed.
    await prisma.reviewRequest.update({
      where: { id: row.id },
      data: { next_retry_at: new Date(Date.now() - 1000) },
    });
    botFlowStub.handler = async () => ({ status: 'sent', metaId: 'wamid.retry-ok' });

    const swept = await reviewAutomation.retryPendingReviewRequests();
    assert.equal(swept.length, 1);
    assert.equal(swept[0].sent, true);

    row = await requestForOrder(order.id);
    assert.equal(row.sending_status, 'sent');
    assert.equal(row.attempt_count, 2);
    assert.equal(row.meta_message_id, 'wamid.retry-ok');
    assert.equal(row.error_details, null);
    assert.equal(row.next_retry_at, null);
    assert.ok(row.sent_at instanceof Date);
    assert.equal(botFlowStub.calls.length, 2);
  });

  test('the retry budget stops after three failed attempts', async () => {
    await seedOpenWindow();
    const order = await seedOrder({ order_number: 'BB-2302' });
    botFlowStub.handler = async () => ({ status: 'failed', error: 'still down' });

    await reviewAutomation.triggerReviewRequest(order);
    let row = await requestForOrder(order.id);
    assert.equal(row.attempt_count, 1);

    // Attempt 2
    let res = await reviewAutomation.sendReviewRequest(row.id);
    assert.equal(res.sent, false);
    assert.equal(res.retry_scheduled, true);
    row = await requestForOrder(order.id);
    assert.equal(row.attempt_count, 2);
    assert.ok(row.next_retry_at instanceof Date);

    // Attempt 3 exhausts the default budget.
    res = await reviewAutomation.sendReviewRequest(row.id);
    assert.equal(res.sent, false);
    assert.equal(res.retry_scheduled, false);
    row = await requestForOrder(order.id);
    assert.equal(row.attempt_count, 3);
    assert.equal(row.sending_status, 'failed');
    assert.equal(row.next_retry_at, null);

    // A fourth attempt is refused without touching WhatsApp.
    res = await reviewAutomation.sendReviewRequest(row.id);
    assert.equal(res.sent, false);
    assert.equal(res.reason, 'max-attempts');
    assert.equal(botFlowStub.calls.length, 3);
  });

  test('a disconnected WhatsApp account is treated as a retryable failure', async () => {
    await seedOpenWindow();
    waStub.account = { id: 'wa_test_account', connected: false };
    const order = await seedOrder({ order_number: 'BB-2303' });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, false);
    assert.equal(result.reason, 'cannot-send');
    assert.equal(result.retry_scheduled, true);
    const row = await requestForOrder(order.id);
    assert.equal(row.sending_status, 'failed');
    assert.match(row.error_details, /not connected/);
    assert.equal(botFlowStub.calls.length, 0);
  });

  test('an order without a valid WhatsApp number records the failure and is shown to the dashboard', async () => {
    const order = await seedOrder({ order_number: 'BB-2304', customer_phone: 'not-a-phone' });

    const result = await reviewAutomation.triggerReviewRequest(order);

    assert.equal(result.sent, false);
    assert.equal(result.reason, 'no-phone');
    const row = await requestForOrder(order.id);
    assert.equal(row.sending_status, 'failed');
    assert.equal(row.whatsapp_number, null);
    assert.equal(row.error_details, 'No valid WhatsApp number on this order');
    assert.equal(row.attempt_count, 0);
    assert.equal(row.next_retry_at, null);
    assert.equal(botFlowStub.calls.length, 0);

    // Automated retries skip it — there is nothing to send to.
    const swept = await reviewAutomation.retryPendingReviewRequests();
    assert.equal(swept.length, 0);
  });
});

describe('completion hooks are wired into the existing order workflow', () => {
  const readRoute = (rel) => fs.readFileSync(path.join(backendRoot, rel), 'utf8');

  test('dine-in and takeaway trigger on order status paid, never on creation or payment receipt', () => {
    const source = readRoute('routes/orders.js');
    assert.match(source, /const reviewAutomation = require\('\.\.\/services\/reviewAutomation'\)/);
    assert.match(
      source,
      /if \(status === 'paid' && updated\.order_type !== 'delivery'\) \{[\s\S]*?reviewAutomation\.triggerReviewRequest\(updated\)[\s\S]*?\n    \}/,
    );
    // One call site only, inside the paid branch, and no separate thank-you copy.
    assert.equal((source.match(/reviewAutomation\.triggerReviewRequest\(/g) || []).length, 1);
    assert.ok(!source.includes('sendThankYouToCustomer'), 'orders.js must not send a separate thank-you message');
  });

  test('delivery triggers only when the delivery is marked delivered', () => {
    const source = readRoute('routes/deliveries.js');
    assert.match(source, /const reviewAutomation = require\('\.\.\/services\/reviewAutomation'\)/);
    assert.match(
      source,
      /\} else if \(fullOrder && status === 'delivered'\) \{[\s\S]*?reviewAutomation\.triggerReviewRequest\(fullOrder\)[\s\S]*?\n        \}/,
    );
    assert.equal((source.match(/reviewAutomation\.triggerReviewRequest\(/g) || []).length, 1);
    assert.ok(!source.includes('sendThankYouToCustomer'), 'deliveries.js must not send a separate thank-you message');
  });

  test('the Meta webhook mirrors delivery receipts and the retry job is scheduled', () => {
    const webhook = readRoute('routes/whatsappAutomation.js');
    assert.match(webhook, /reviewAutomation\.markDeliveryByMetaId\(status\.id, next, status\.errors\?\.\[0\]\?\.title \|\| null\)/);

    const server = readRoute('server.js');
    assert.match(server, /app\.use\('\/api\/review-management', require\('\.\/routes\/reviewManagement'\)\)/);
    assert.match(server, /startReviewRetryJob\(\)/);
    assert.match(server, /reviewAutomation\.retryPendingReviewRequests\(\)/);
  });

  test('no other route file triggers review requests', () => {
    const routesDir = path.join(backendRoot, 'routes');
    const files = fs.readdirSync(routesDir).filter((name) => name.endsWith('.js'));
    for (const file of files) {
      if (['orders.js', 'deliveries.js', 'whatsappAutomation.js', 'reviewManagement.js'].includes(file)) continue;
      const source = fs.readFileSync(path.join(routesDir, file), 'utf8');
      assert.ok(!source.includes('triggerReviewRequest'), `${file} should not trigger review requests`);
    }
  });
});
