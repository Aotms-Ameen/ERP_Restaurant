// Review management route tests: public feedback page endpoints, owner
// dashboard analytics/filters/actions, WhatsApp automation tracking, CSV export
// and access control. Mounted on a real Express server and called over HTTP.

'use strict';

const { test, describe, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const express = require('express');

const harness = require('./helpers/harness');
const {
  prisma,
  botFlowStub,
  orderBookingStub,
  reviewManagementRouter,
  reset,
  signToken,
  seedUser,
} = harness;

let server;
let baseUrl;
let clientIpSeq = 0;
let clientIp = '10.1.0.1';
let owner;
let manager;
let waiter;
let ownerToken;
let managerToken;
let waiterToken;
let orderSeq = 0;

const startServer = () => new Promise((resolve) => {
  const app = express();
  app.use(express.json());
  app.use('/api/review-management', reviewManagementRouter);
  // Mirror the production error handler so unexpected throws are visible.
  app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
    res.status(500).json({ success: false, message: err.message });
  });
  server = app.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}/api/review-management`;
    resolve();
  });
});

const api = async (pathname, { method = 'GET', token, body, ip = clientIp, raw = false } = {}) => {
  const res = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      'cf-connecting-ip': ip,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (raw) {
    return { status: res.status, headers: res.headers, text: await res.text() };
  }
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json, headers: res.headers };
};

const seedOrder = async ({ orderType = 'dine-in', orderNumber = 'BB-5001', customerName = 'Asha Rao', phone = '919876543210' } = {}) => {
  orderSeq += 1;
  return prisma.order.create({
    data: {
      id: `o_route_${orderSeq}`,
      order_number: orderNumber,
      order_type: orderType,
      customer_name: customerName,
      customer_phone: phone,
      status: 'paid',
    },
  });
};

const seedRequest = async ({
  orderType = 'dine-in',
  orderNumber = 'BB-5001',
  customerName = 'Asha Rao',
  phone = '919876543210',
  token,
  sendingStatus = 'sent',
  ...rest
} = {}) => {
  const order = await seedOrder({ orderType, orderNumber, customerName, phone });
  const request = await prisma.reviewRequest.create({
    data: {
      order_id: order.id,
      order_number: orderNumber,
      customer_name: customerName,
      whatsapp_number: phone,
      order_type: orderType === 'pickup' ? 'takeaway' : orderType,
      message_type: 'review_request',
      feedback_token: token || crypto.randomBytes(24).toString('hex'),
      feedback_url: 'https://erp.example.test/feedback/seed',
      sending_status: sendingStatus,
      delivery_status: sendingStatus === 'sent' ? 'sent' : null,
      sent_at: sendingStatus === 'sent' ? new Date() : null,
      meta_message_id: sendingStatus === 'sent' ? `wamid.${orderNumber}` : null,
      ...rest,
    },
  });
  return { order, request };
};

const seedReview = async (overrides = {}) => prisma.customerReview.create({
  data: {
    customer_name: 'Asha Rao',
    order_type: 'dine-in',
    rating: 5,
    feedback_text: 'Great food and service',
    sentiment: 'positive',
    feedback_status: 'new',
    ...overrides,
  },
});

before(startServer);

after(() => new Promise((resolve) => server.close(resolve)));

beforeEach(async () => {
  reset();
  clientIpSeq += 1;
  clientIp = `10.1.${Math.floor(clientIpSeq / 250)}.${(clientIpSeq % 250) + 1}`;
  orderSeq = 0;

  owner = await seedUser({ id: 'u_owner', name: 'Owner One', role: 'owner' });
  manager = await seedUser({ id: 'u_manager', name: 'Manager One', role: 'manager' });
  waiter = await seedUser({ id: 'u_waiter', name: 'Waiter One', role: 'waiter' });
  ownerToken = signToken(owner);
  managerToken = signToken(manager);
  waiterToken = signToken(waiter);
});

// ── Landing page testimonials ────────────────────────────────────────────────

describe('public summary (landing reviews section)', () => {
  test('returns only approved testimonials with average rating and total count', async () => {
    await seedReview({ customer_name: 'Priya Nair', rating: 5, feedback_text: 'Best biryani in town', order_type: 'delivery', public_display: true, submitted_at: new Date(2026, 11, 20, 12, 0, 0), internal_notes: 'internal only', whatsapp_number: '919999999999' });
    await seedReview({ customer_name: 'Rahul Mehta', rating: 4, feedback_text: 'Lovely ambience', order_type: 'dine-in', public_display: true, submitted_at: new Date(2026, 11, 21, 12, 0, 0) });
    await seedReview({ customer_name: 'Hidden Guest', rating: 1, feedback_text: 'Not approved for the site', order_type: 'takeaway', public_display: false });

    const res = await api('/public/summary');

    assert.equal(res.status, 200);
    const data = res.body.data;
    assert.equal(data.total_reviews, 2);
    assert.equal(data.average_rating, 4.5);
    assert.equal(data.reviews.length, 2);
    assert.deepEqual(data.reviews.map((r) => r.customer_name).sort(), ['Priya Nair', 'Rahul Mehta']);
    const first = data.reviews.find((r) => r.customer_name === 'Priya Nair');
    assert.equal(first.rating, 5);
    assert.equal(first.feedback_text, 'Best biryani in town');
    assert.equal(first.order_type, 'delivery');
    assert.ok(first.submitted_at);
    // Internal fields never reach the landing page.
    assert.equal(first.internal_notes, undefined);
    assert.equal(first.whatsapp_number, undefined);
  });

  test('returns an empty summary when nothing has been approved', async () => {
    await seedReview({ public_display: false });
    const res = await api('/public/summary');
    assert.equal(res.status, 200);
    assert.equal(res.body.data.total_reviews, 0);
    assert.equal(res.body.data.average_rating, 0);
    assert.deepEqual(res.body.data.reviews, []);
  });
});

// ── Feedback page token lookup ───────────────────────────────────────────────

describe('public feedback token lookup', () => {
  test('resolves a valid token to the customer, order and order type', async () => {
    const { request } = await seedRequest({ orderType: 'takeaway', orderNumber: 'BB-5101', customerName: 'Rahul Mehta' });

    const res = await api(`/public/request/${request.feedback_token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.submitted, false);
    assert.equal(res.body.data.customer_name, 'Rahul Mehta');
    assert.equal(res.body.data.order_number, 'BB-5101');
    assert.equal(res.body.data.order_type, 'takeaway');
  });

  test('rejects malformed and unknown tokens', async () => {
    const malformed = await api('/public/request/not-a-token');
    assert.equal(malformed.status, 400);
    assert.equal(malformed.body.code, 'INVALID_TOKEN');

    const unknown = await api(`/public/request/${'a'.repeat(48)}`);
    assert.equal(unknown.status, 404);
    assert.equal(unknown.body.code, 'INVALID_TOKEN');
  });
});

// ── End-to-end order type workflows through the feedback endpoints ───────────

describe('feedback submission workflows (dine-in, takeaway, delivery)', () => {
  const workflows = [
    { label: 'Test 1 (Dine-in)', orderType: 'dine-in', orderNumber: 'BB-5201', customerName: 'Asha Rao', expectedType: 'dine-in' },
    { label: 'Test 2 (Takeaway)', orderType: 'pickup', orderNumber: 'BB-5202', customerName: 'Rahul Mehta', expectedType: 'takeaway' },
    { label: 'Test 3 (Delivery)', orderType: 'delivery', orderNumber: 'BB-5203', customerName: 'Siya Khan', expectedType: 'delivery' },
  ];

  for (const workflow of workflows) {
    test(`${workflow.label}: link opens, feedback is saved, request is marked received and the owner is notified`, async () => {
      const { order, request } = await seedRequest({
        orderType: workflow.orderType,
        orderNumber: workflow.orderNumber,
        customerName: workflow.customerName,
      });

      const formRes = await api(`/public/request/${request.feedback_token}`);
      assert.equal(formRes.status, 200);
      assert.equal(formRes.body.data.order_type, workflow.expectedType);
      assert.equal(formRes.body.data.order_number, workflow.orderNumber);

      const submit = await api('/public/submit', {
        method: 'POST',
        body: {
          token: request.feedback_token,
          rating: 5,
          feedback_text: 'The food was delicious, thank you!',
        },
      });

      assert.equal(submit.status, 201);
      assert.equal(submit.body.message, 'Thank you for your feedback!');
      assert.ok(submit.body.data.id);
      assert.equal(submit.body.data._id, submit.body.data.id);
      assert.equal(submit.body.data.rating, 5);
      assert.equal(submit.body.data.order_type, workflow.expectedType);
      assert.equal(submit.body.data.customer_name, workflow.customerName);
      assert.equal(submit.body.data.sentiment, 'positive');
      assert.equal(submit.body.data.follow_up_required, false);
      assert.equal(submit.body.data.feedback_status, 'new');
      // 4–5★ feedback is auto-published to the landing page.
      assert.equal(submit.body.data.public_display, true);
      assert.ok(submit.body.data.approved_at);

      const landing = await api('/public/summary');
      assert.equal(landing.status, 200);
      assert.equal(landing.body.data.total_reviews, 1);
      assert.equal(landing.body.data.reviews[0].customer_name, workflow.customerName);
      assert.equal(landing.body.data.reviews[0].rating, 5);

      // The request row records that feedback came back.
      const refreshedRequest = await prisma.reviewRequest.findUnique({ where: { id: request.id } });
      assert.ok(refreshedRequest.feedback_received_at instanceof Date);

      // Legacy order fields stay in step.
      const refreshedOrder = await prisma.order.findUnique({ where: { id: order.id } });
      assert.equal(refreshedOrder.rating, 5);
      assert.equal(refreshedOrder.feedback, 'The food was delicious, thank you!');

      // The feedback page now reports it as submitted.
      const afterRes = await api(`/public/request/${request.feedback_token}`);
      assert.equal(afterRes.body.data.submitted, true);
      assert.equal(afterRes.body.data.rating, 5);
      assert.ok(afterRes.body.data.submitted_at);

      // Owner was notified of the new feedback.
      const notifications = await prisma.notification.findMany({ where: { user_id: owner.id } });
      assert.equal(notifications.length, 1);
      assert.equal(notifications[0].type, 'review');
      assert.match(notifications[0].title, /New 5★ Feedback — Asha Rao|New 5★ Feedback — Rahul Mehta|New 5★ Feedback — Siya Khan/);
      // Managers do not receive owner notifications.
      const managerNotifications = await prisma.notification.findMany({ where: { user_id: manager.id } });
      assert.equal(managerNotifications.length, 0);
    });
  }

  test('rating is mandatory while written feedback is optional', async () => {
    const { request } = await seedRequest({ orderType: 'dine-in', orderNumber: 'BB-5210', customerName: 'Asha Rao' });

    const noRating = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, feedback_text: 'Nice biryani' },
    });
    assert.equal(noRating.status, 400);
    assert.match(noRating.body.message, /star rating/i);

    const ratingOnly = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 5 },
    });
    assert.equal(ratingOnly.status, 201);
    assert.equal(ratingOnly.body.data.rating, 5);
    assert.equal(ratingOnly.body.data.feedback_text, null);
    assert.equal(ratingOnly.body.data.sentiment, 'positive');
    assert.equal(ratingOnly.body.data.public_display, true);
  });

  test('low ratings (1–3 stars) are categorized as attention and create a complaint follow-up task', async () => {
    const { request } = await seedRequest({ orderType: 'delivery', orderNumber: 'BB-5301', customerName: 'Siya Khan' });

    const submit = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 2, feedback_text: 'The order arrived cold.' },
    });

    assert.equal(submit.status, 201);
    assert.equal(submit.body.data.sentiment, 'attention');
    assert.equal(submit.body.data.follow_up_required, true);
    assert.equal(submit.body.data.resolution_status, 'open');
    // 1–3★ feedback stays in the owner dashboard and is never auto-published.
    assert.equal(submit.body.data.public_display, false);
    assert.equal(submit.body.data.approved_at, null);
    const landing = await api('/public/summary');
    assert.equal(landing.status, 200);
    assert.equal(landing.body.data.total_reviews, 0);
    assert.equal(landing.body.data.reviews.length, 0);

    const notifications = await prisma.notification.findMany({ where: { user_id: owner.id } });
    assert.equal(notifications.length, 2);
    const types = notifications.map((n) => n.type).sort();
    assert.deepEqual(types, ['review_attention', 'review_followup']);
    const alert = notifications.find((n) => n.type === 'review_attention');
    assert.match(alert.title, /Low Rating \(2★\) — Siya Khan/);
    const followUp = notifications.find((n) => n.type === 'review_followup');
    assert.match(followUp.title, /Follow-up task — contact Siya Khan/);
  });

  test('4-star feedback counts as positive and does not open a follow-up', async () => {
    const { request } = await seedRequest({ orderNumber: 'BB-5302' });
    const submit = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 4, feedback_text: 'Good, but a little slow.' },
    });
    assert.equal(submit.status, 201);
    assert.equal(submit.body.data.sentiment, 'positive');
    assert.equal(submit.body.data.follow_up_required, false);
    assert.equal(submit.body.data.resolution_status, 'none');
    assert.equal(submit.body.data.public_display, true);
    assert.ok(submit.body.data.approved_at);
    const notifications = await prisma.notification.findMany({ where: { user_id: owner.id } });
    assert.equal(notifications.length, 1);
    assert.equal(notifications[0].type, 'review');
  });
});

describe('duplicate prevention and validation on submit', () => {
  test('a second submission with the same token is rejected and does not duplicate rows', async () => {
    const { request } = await seedRequest({ orderNumber: 'BB-5401' });

    const first = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 5, feedback_text: 'Loved it' },
    });
    assert.equal(first.status, 201);

    const second = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 1, feedback_text: 'Trying again' },
    });
    assert.equal(second.status, 409);
    assert.equal(second.body.code, 'ALREADY_SUBMITTED');

    const reviews = await prisma.customerReview.findMany({});
    assert.equal(reviews.length, 1);
    assert.equal(reviews[0].rating, 5);
    const notifications = await prisma.notification.findMany({ where: { user_id: owner.id } });
    assert.equal(notifications.length, 1);
  });

  test('a general landing-page review requires a name and is stored as general', async () => {
    const missingName = await api('/public/submit', {
      method: 'POST',
      body: { rating: 5, feedback_text: 'Great!' },
    });
    assert.equal(missingName.status, 400);

    const ok = await api('/public/submit', {
      method: 'POST',
      body: { customer_name: 'Walk-in Guest', rating: 5, feedback_text: 'Fantastic biryani' },
    });
    assert.equal(ok.status, 201);
    assert.equal(ok.body.data.order_type, 'general');
    assert.equal(ok.body.data.request_id, null);
    assert.equal(ok.body.data.feedback_token, null);
  });

  test('validates rating, token and feedback length', async () => {
    const { request } = await seedRequest({ orderNumber: 'BB-5402' });

    for (const rating of [0, 6, 3.5, 'abc', null]) {
      const res = await api('/public/submit', {
        method: 'POST',
        body: { token: request.feedback_token, rating, feedback_text: 'x' },
      });
      assert.equal(res.status, 400, `rating ${rating} must be rejected`);
      assert.match(res.body.message, /star rating between 1 and 5/);
    }

    const badToken = await api('/public/submit', {
      method: 'POST',
      body: { token: 'bad token!', rating: 5 },
    });
    assert.equal(badToken.status, 400);
    assert.equal(badToken.body.code, 'INVALID_TOKEN');

    const unknownToken = await api('/public/submit', {
      method: 'POST',
      body: { token: 'b'.repeat(48), rating: 5 },
    });
    assert.equal(unknownToken.status, 404);
    assert.equal(unknownToken.body.code, 'INVALID_TOKEN');

    // Nothing was stored by any rejected attempt.
    assert.equal((await prisma.customerReview.findMany({})).length, 0);
  });

  test('feedback text is sanitized and capped at 2000 characters', async () => {
    const { request } = await seedRequest({ orderNumber: 'BB-5403' });
    const longText = `  ${'a'.repeat(2500)}\u0007  `;

    const res = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 4, feedback_text: longText },
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.feedback_text.length, 2000);
    assert.ok(!res.body.data.feedback_text.includes('\u0007'));
  });

  test('public submit endpoint is rate limited', async () => {
    const limitedIp = '203.0.113.77';
    let last;
    for (let i = 0; i < 21; i += 1) {
      last = await api('/public/submit', {
        method: 'POST',
        ip: limitedIp,
        body: { rating: 0 },
      });
      if (i < 20) assert.equal(last.status, 400, `request ${i + 1} should reach validation`);
    }
    assert.equal(last.status, 429);
    assert.equal(last.body.code, 'RATE_LIMITED');
    assert.ok(last.headers.get('retry-after'));
  });
});

// ── Dashboard access control ─────────────────────────────────────────────────

describe('dashboard access control', () => {
  test('owner dashboard endpoints require an authenticated owner or manager', async () => {
    const noToken = await api('/stats');
    assert.equal(noToken.status, 401);

    const badToken = await api('/stats', { token: 'garbage' });
    assert.equal(badToken.status, 401);

    const asWaiter = await api('/stats', { token: waiterToken });
    assert.equal(asWaiter.status, 403);
    assert.match(asWaiter.body.message, /not authorized/);

    const asManager = await api('/stats', { token: managerToken });
    assert.equal(asManager.status, 200);

    const asOwner = await api('/stats', { token: ownerToken });
    assert.equal(asOwner.status, 200);

    for (const pathname of ['/reviews', '/automation', '/staff', '/export']) {
      const res = await api(pathname);
      assert.equal(res.status, 401, `${pathname} must be protected`);
    }

    const { request } = await seedRequest({ orderNumber: 'BB-5501' });
    const submit = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 3, feedback_text: 'Average' },
    });
    const reviewId = submit.body.data.id;

    const patchNoAuth = await api(`/reviews/${reviewId}/public`, {
      method: 'PATCH',
      body: { approved: true },
    });
    assert.equal(patchNoAuth.status, 401);

    const patchWaiter = await api(`/reviews/${reviewId}/public`, {
      method: 'PATCH',
      token: waiterToken,
      body: { approved: true },
    });
    assert.equal(patchWaiter.status, 403);

    const retryWaiter = await api(`/requests/${request.id}/retry`, { method: 'POST', token: waiterToken });
    assert.equal(retryWaiter.status, 403);
  });
});

// ── Analytics, filters and automation tracking ───────────────────────────────

describe('dashboard analytics and filters', () => {
  const seedDataset = async () => {
    const obs = await prisma.order.create({ data: { id: 'o_1', order_number: 'BB-7001', order_type: 'dine-in', status: 'paid' } });
    const obt = await prisma.order.create({ data: { id: 'o_2', order_number: 'BB-7002', order_type: 'takeaway', status: 'paid' } });
    const odv = await prisma.order.create({ data: { id: 'o_3', order_number: 'BB-7003', order_type: 'delivery', status: 'delivered' } });
    const odv2 = await prisma.order.create({ data: { id: 'o_4', order_number: 'BB-7004', order_type: 'delivery', status: 'delivered' } });
    const odv3 = await prisma.order.create({ data: { id: 'o_5', order_number: 'BB-7005', order_type: 'dine-in', status: 'paid' } });

    const q1 = await prisma.reviewRequest.create({
      data: { order_id: obs.id, order_number: 'BB-7001', customer_name: 'Asha Rao', whatsapp_number: '919876543210', order_type: 'dine-in', feedback_token: 'a'.repeat(48), feedback_url: `https://erp.example.test/feedback/${'a'.repeat(48)}`, sending_status: 'sent', delivery_status: 'delivered', sent_at: new Date(2026, 11, 20, 10, 0, 0), meta_message_id: 'wamid.q1' },
    });
    const q2 = await prisma.reviewRequest.create({
      data: { order_id: obt.id, customer_name: 'Rahul Mehta', whatsapp_number: null, order_type: 'takeaway', feedback_token: 'b'.repeat(48), feedback_url: `https://erp.example.test/feedback/${'b'.repeat(48)}`, sending_status: 'failed', error_details: 'No valid WhatsApp number on this order' },
    });
    const q3 = await prisma.reviewRequest.create({
      data: { order_id: odv.id, order_number: 'BB-7003', customer_name: 'Siya Khan', whatsapp_number: '919000000002', order_type: 'delivery', feedback_token: 'c'.repeat(48), feedback_url: `https://erp.example.test/feedback/${'c'.repeat(48)}`, sending_status: 'pending' },
    });
    const q4 = await prisma.reviewRequest.create({
      data: { order_id: odv2.id, order_number: 'BB-7004', customer_name: 'Arjun Das', whatsapp_number: '919000000003', order_type: 'delivery', feedback_token: 'd'.repeat(48), feedback_url: `https://erp.example.test/feedback/${'d'.repeat(48)}`, sending_status: 'sent', delivery_status: 'read', sent_at: new Date(2026, 11, 23, 10, 0, 0), meta_message_id: 'wamid.q4' },
    });
    const q5 = await prisma.reviewRequest.create({
      data: { order_id: odv3.id, order_number: 'BB-7005', customer_name: 'New Guest', whatsapp_number: '919000000004', order_type: 'dine-in', feedback_token: 'e'.repeat(48), feedback_url: `https://erp.example.test/feedback/${'e'.repeat(48)}`, sending_status: 'pending' },
    });

    const r1 = await seedReview({ customer_name: 'Asha Rao', order_id: obs.id, request_id: q1.id, feedback_token: 'a'.repeat(48), order_type: 'dine-in', rating: 5, sentiment: 'positive', feedback_status: 'new', public_display: true, submitted_at: new Date(2026, 11, 20, 12, 0, 0) });
    const r2 = await seedReview({ customer_name: 'Rahul Mehta', order_id: obt.id, request_id: q2.id, feedback_token: 'b'.repeat(48), order_type: 'takeaway', rating: 4, sentiment: 'positive', feedback_status: 'reviewed', submitted_at: new Date(2026, 11, 21, 12, 0, 0) });
    const r3 = await seedReview({ customer_name: 'Siya Khan', order_id: odv.id, request_id: q3.id, feedback_token: 'c'.repeat(48), order_type: 'delivery', rating: 2, sentiment: 'attention', feedback_status: 'new', follow_up_required: true, resolution_status: 'open', submitted_at: new Date(2026, 11, 22, 12, 0, 0) });
    const r4 = await seedReview({ customer_name: 'Arjun Das', order_id: odv2.id, request_id: q4.id, feedback_token: 'd'.repeat(48), order_type: 'delivery', rating: 1, sentiment: 'attention', feedback_status: 'resolved', follow_up_required: true, resolution_status: 'resolved', submitted_at: new Date(2026, 11, 23, 12, 0, 0) });
    const r5 = await seedReview({ customer_name: 'Meera Iyer', order_type: 'general', rating: 3, sentiment: 'attention', feedback_status: 'closed', follow_up_required: true, resolution_status: 'in_progress', submitted_at: new Date(2026, 11, 24, 12, 0, 0) });

    await prisma.reviewRequest.update({ where: { id: q1.id }, data: { feedback_received_at: new Date(2026, 11, 20, 12, 0, 0) } });
    await prisma.reviewRequest.update({ where: { id: q2.id }, data: { feedback_received_at: new Date(2026, 11, 21, 12, 0, 0) } });
    await prisma.reviewRequest.update({ where: { id: q3.id }, data: { feedback_received_at: new Date(2026, 11, 22, 12, 0, 0) } });
    await prisma.reviewRequest.update({ where: { id: q4.id }, data: { feedback_received_at: new Date(2026, 11, 23, 12, 0, 0) } });

    return { requests: { q1, q2, q3, q4, q5 }, reviews: { r1, r2, r3, r4, r5 }, orders: { obs, obt, odv, odv2, odv3 } };
  };

  test('stats returns the analytics the dashboard displays', async () => {
    await seedDataset();

    const res = await api('/stats', { token: ownerToken });
    assert.equal(res.status, 200);
    const data = res.body.data;

    assert.equal(data.total, 5);
    assert.equal(data.average_rating, 3);
    assert.deepEqual(data.rating_counts, { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 });
    assert.equal(data.positive, 2);
    assert.equal(data.attention, 3);
    assert.deepEqual(data.order_types, { 'dine-in': 1, takeaway: 1, delivery: 2, general: 1 });
    assert.deepEqual(data.status_counts, { new: 2, reviewed: 1, resolved: 1, closed: 1 });
    assert.equal(data.open_followups, 2);
    assert.equal(data.public_testimonials, 1);
    assert.deepEqual(data.automation, {
      total: 5,
      sent: 2,
      failed: 1,
      pending: 2,
      delivered: 2,
      feedback_received: 4,
    });
  });

  test('feedback list filters by rating, order type, customer name, order id, status and date range', async () => {
    const { reviews } = await seedDataset();

    const byRating = await api('/reviews?rating=2', { token: ownerToken });
    assert.equal(byRating.status, 200);
    assert.deepEqual(byRating.body.data.map((r) => r.id), [reviews.r3.id]);

    const byType = await api('/reviews?order_type=delivery', { token: ownerToken });
    assert.equal(byType.body.data.length, 2);
    assert.ok(byType.body.data.every((r) => r.order_type === 'delivery'));

    const byName = await api('/reviews?customer_name=siya', { token: ownerToken });
    assert.equal(byName.body.data.length, 1);
    assert.equal(byName.body.data[0].customer_name, 'Siya Khan');

    const byOrderNumber = await api('/reviews?order_id=BB-7004', { token: ownerToken });
    assert.equal(byOrderNumber.body.data.length, 1);
    assert.equal(byOrderNumber.body.data[0].customer_name, 'Arjun Das');
    assert.equal(byOrderNumber.body.data[0].order_number, 'BB-7004');

    const byStatus = await api('/reviews?status=reviewed', { token: ownerToken });
    assert.equal(byStatus.body.data.length, 1);
    assert.equal(byStatus.body.data[0].customer_name, 'Rahul Mehta');

    const byDate = await api('/reviews?date_from=2026-12-22&date_to=2026-12-23', { token: ownerToken });
    assert.deepEqual(byDate.body.data.map((r) => r.customer_name).sort(), ['Arjun Das', 'Siya Khan']);

    const combined = await api('/reviews?order_type=delivery&rating=2', { token: ownerToken });
    assert.equal(combined.body.data.length, 1);
    assert.equal(combined.body.data[0].customer_name, 'Siya Khan');

    const noMatch = await api('/reviews?customer_name=Nobody', { token: ownerToken });
    assert.equal(noMatch.body.data.length, 0);

    // List rows carry what the UI renders: _id, order number and type.
    const all = await api('/reviews', { token: ownerToken });
    assert.equal(all.body.count, 5);
    const delivery = all.body.data.find((r) => r.id === reviews.r3.id);
    assert.equal(delivery._id, reviews.r3.id);
    assert.equal(delivery.order_number, 'BB-7003');
    assert.equal(delivery.order_type, 'delivery');
    assert.equal(delivery.request.whatsapp_number, '919000000002');
  });

  test('WhatsApp automation tracking lists requests with delivery and feedback state and filters', async () => {
    const { requests } = await seedDataset();

    const all = await api('/automation', { token: ownerToken });
    assert.equal(all.status, 200);
    assert.equal(all.body.count, 5);

    const q1 = all.body.data.find((row) => row.id === requests.q1.id);
    assert.equal(q1.order_number, 'BB-7001');
    assert.equal(q1.order_type, 'dine-in');
    assert.equal(q1.whatsapp_number, '919876543210');
    assert.equal(q1.sending_status, 'sent');
    assert.equal(q1.delivery_status, 'delivered');
    assert.equal(q1.feedback_received, true);
    assert.equal(q1.rating, 5);
    assert.ok(q1.sent_at);
    assert.match(q1.feedback_url, /\/feedback\/a{48}$/);

    // Order number falls back to the linked order when the request row lacks one.
    const q2 = all.body.data.find((row) => row.id === requests.q2.id);
    assert.equal(q2.order_number, 'BB-7002');
    assert.equal(q2.sending_status, 'failed');
    assert.equal(q2.error_details, 'No valid WhatsApp number on this order');
    assert.equal(q2.whatsapp_number, null);
    assert.equal(q2.feedback_received, true);
    assert.equal(q2.rating, 4);

    const q3 = all.body.data.find((row) => row.id === requests.q3.id);
    assert.equal(q3.feedback_received, true);
    assert.equal(q3.rating, 2);

    // A pending request where the customer has not answered yet.
    const q5 = all.body.data.find((row) => row.id === requests.q5.id);
    assert.equal(q5.feedback_received, false);
    assert.equal(q5.rating, null);
    assert.equal(q5.sending_status, 'pending');
    assert.equal(q5.feedback_received_at, null);

    const byType = await api('/automation?order_type=takeaway', { token: ownerToken });
    assert.deepEqual(byType.body.data.map((r) => r.id), [requests.q2.id]);

    const byStatus = await api('/automation?sending_status=failed', { token: ownerToken });
    assert.deepEqual(byStatus.body.data.map((r) => r.id), [requests.q2.id]);

    const byDelivery = await api('/automation?delivery_status=read', { token: ownerToken });
    assert.deepEqual(byDelivery.body.data.map((r) => r.id), [requests.q4.id]);

    const byOrder = await api('/automation?order_id=BB-7001', { token: ownerToken });
    assert.deepEqual(byOrder.body.data.map((r) => r.id), [requests.q1.id]);

    const byName = await api('/automation?customer_name=Siya', { token: ownerToken });
    assert.deepEqual(byName.body.data.map((r) => r.id), [requests.q3.id]);

    const byPending = await api('/automation?sending_status=pending', { token: ownerToken });
    assert.deepEqual(byPending.body.data.map((r) => r.id).sort(), [requests.q3.id, requests.q5.id].sort());
  });
});

// ── Management actions ───────────────────────────────────────────────────────

describe('management actions', () => {
  const seedComplaint = async () => {
    const { order, request } = await seedRequest({ orderType: 'delivery', orderNumber: 'BB-6001', customerName: 'Siya Khan' });
    const submit = await api('/public/submit', {
      method: 'POST',
      body: { token: request.feedback_token, rating: 1, feedback_text: 'Order was spilled.' },
    });
    return { order, request, review: submit.body.data };
  };

  test('mark reviewed, assign staff, add internal notes and resolve a complaint', async () => {
    const { review } = await seedComplaint();
    const inactive = await seedUser({ id: 'u_inactive', name: 'Former Staff', role: 'waiter', is_active: false });

    // Status
    const invalidStatus = await api(`/reviews/${review.id}/status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { feedback_status: 'bogus' },
    });
    assert.equal(invalidStatus.status, 400);

    const reviewed = await api(`/reviews/${review.id}/status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { feedback_status: 'reviewed' },
    });
    assert.equal(reviewed.status, 200);
    assert.equal(reviewed.body.data.feedback_status, 'reviewed');

    const missing = await api('/reviews/does-not-exist/status', {
      method: 'PATCH',
      token: ownerToken,
      body: { feedback_status: 'reviewed' },
    });
    assert.equal(missing.status, 404);

    // Assign — invalid or inactive staff is rejected
    const badStaff = await api(`/reviews/${review.id}/assign`, {
      method: 'PATCH',
      token: ownerToken,
      body: { staff_id: 'u_inactive' },
    });
    assert.equal(badStaff.status, 400);

    const unknownStaff = await api(`/reviews/${review.id}/assign`, {
      method: 'PATCH',
      token: ownerToken,
      body: { staff_id: 'nope' },
    });
    assert.equal(unknownStaff.status, 400);

    const assigned = await api(`/reviews/${review.id}/assign`, {
      method: 'PATCH',
      token: managerToken,
      body: { staff_id: waiter.id },
    });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.data.assigned_staff_id, waiter.id);
    assert.equal(assigned.body.data.assignedStaff.name, 'Waiter One');
    // A complaint moves from open to in_progress when someone is assigned.
    assert.equal(assigned.body.data.resolution_status, 'in_progress');

    const staffList = await api('/staff', { token: ownerToken });
    assert.equal(staffList.status, 200);
    assert.deepEqual(staffList.body.data.map((u) => u.name), ['Manager One', 'Owner One', 'Waiter One']);
    assert.ok(!staffList.body.data.some((u) => u.id === inactive.id));

    // Internal notes stay internal
    const notes = await api(`/reviews/${review.id}/notes`, {
      method: 'PATCH',
      token: ownerToken,
      body: { internal_notes: 'Called customer, refunded the order.' },
    });
    assert.equal(notes.status, 200);
    assert.equal(notes.body.data.internal_notes, 'Called customer, refunded the order.');

    // Resolution
    const badResolution = await api(`/reviews/${review.id}/resolution`, {
      method: 'PATCH',
      token: ownerToken,
      body: { resolution_status: 'ignored' },
    });
    assert.equal(badResolution.status, 400);

    const resolved = await api(`/reviews/${review.id}/resolution`, {
      method: 'PATCH',
      token: ownerToken,
      body: { resolution_status: 'resolved', resolution_notes: 'Full refund issued and customer called.' },
    });
    assert.equal(resolved.status, 200);
    assert.equal(resolved.body.data.resolution_status, 'resolved');
    assert.equal(resolved.body.data.resolution_notes, 'Full refund issued and customer called.');
    assert.ok(!Number.isNaN(Date.parse(resolved.body.data.resolved_at)));

    // Re-opening clears the resolved timestamp.
    const reopened = await api(`/reviews/${review.id}/resolution`, {
      method: 'PATCH',
      token: ownerToken,
      body: { resolution_status: 'in_progress' },
    });
    assert.equal(reopened.body.data.resolution_status, 'in_progress');
    assert.equal(reopened.body.data.resolved_at, null);

    // Dashboard stats reflect the open follow-up again.
    const stats = await api('/stats', { token: ownerToken });
    assert.equal(stats.body.data.open_followups, 1);
  });

  test('approving a testimonial publishes it to the landing section; rejecting removes it', async () => {
    await seedReview({ customer_name: 'Priya Nair', rating: 4, feedback_text: 'Lovely meal', public_display: false, internal_notes: 'VIP guest' });

    const before = await api('/public/summary');
    assert.equal(before.body.data.total_reviews, 0);

    const list = await api('/reviews', { token: ownerToken });
    const id = list.body.data[0].id;

    const badBody = await api(`/reviews/${id}/public`, {
      method: 'PATCH',
      token: ownerToken,
      body: { approved: 'yes' },
    });
    assert.equal(badBody.status, 400);

    const approved = await api(`/reviews/${id}/public`, {
      method: 'PATCH',
      token: ownerToken,
      body: { approved: true },
    });
    assert.equal(approved.status, 200);
    assert.equal(approved.body.data.public_display, true);
    assert.equal(approved.body.data.approved_by, owner.id);
    assert.ok(!Number.isNaN(Date.parse(approved.body.data.approved_at)));

    const afterApprove = await api('/public/summary');
    assert.equal(afterApprove.body.data.total_reviews, 1);
    assert.equal(afterApprove.body.data.average_rating, 4);
    assert.equal(afterApprove.body.data.reviews[0].customer_name, 'Priya Nair');
    assert.equal(afterApprove.body.data.reviews[0].feedback_text, 'Lovely meal');
    assert.equal(afterApprove.body.data.reviews[0].internal_notes, undefined);

    const rejected = await api(`/reviews/${id}/public`, {
      method: 'PATCH',
      token: managerToken,
      body: { approved: false },
    });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.data.public_display, false);
    assert.equal(rejected.body.data.approved_by, null);

    const afterReject = await api('/public/summary');
    assert.equal(afterReject.body.data.total_reviews, 0);
  });

  test('manual retry re-sends a failed request and refuses duplicates or in-flight sends', async () => {
    const { request } = await seedRequest({ orderNumber: 'BB-6101', sendingStatus: 'failed' });
    await prisma.reviewRequest.update({
      where: { id: request.id },
      data: { attempt_count: 3, error_details: 'Meta was unavailable', next_retry_at: null },
    });
    orderBookingStub.templateResult = { sent: true, via: 'template', meta_id: 'wamid.manual-retry' };

    const retry = await api(`/requests/${request.id}/retry`, { method: 'POST', token: ownerToken });
    assert.equal(retry.status, 200);
    assert.equal(retry.body.data.result.sent, true);
    assert.equal(retry.body.data.request.sending_status, 'sent');
    assert.equal(retry.body.data.request.meta_message_id, 'wamid.manual-retry');
    assert.equal(retry.body.data.request.error_details, null);
    assert.equal(retry.body.data.request.attempt_count, 4);
    assert.equal(orderBookingStub.templateCalls.length, 1);

    const again = await api(`/requests/${request.id}/retry`, { method: 'POST', token: ownerToken });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'ALREADY_SENT');

    const { request: inFlight } = await seedRequest({ orderNumber: 'BB-6102', sendingStatus: 'sending' });
    const busy = await api(`/requests/${inFlight.id}/retry`, { method: 'POST', token: ownerToken });
    assert.equal(busy.status, 409);
    assert.equal(busy.body.code, 'IN_PROGRESS');

    const missing = await api('/requests/does-not-exist/retry', { method: 'POST', token: ownerToken });
    assert.equal(missing.status, 404);

    assert.equal(botFlowStub.calls.length, 0);
  });

  test('concurrent retry attempts only claim the request once', async () => {
    const { request } = await seedRequest({ orderNumber: 'BB-6103', sendingStatus: 'failed' });
    orderBookingStub.templateResult = { sent: true, via: 'template', meta_id: 'wamid.race' };

    const responses = await Promise.all([
      api(`/requests/${request.id}/retry`, { method: 'POST', token: ownerToken }),
      api(`/requests/${request.id}/retry`, { method: 'POST', token: ownerToken }),
    ]);

    // The loser is either refused as in-progress (409) or finds the claim taken
    // (200 with a non-sent result), but only one attempt reaches WhatsApp.
    for (const res of responses) {
      assert.ok([200, 409].includes(res.status), `unexpected status ${res.status}`);
    }
    const sentResponses = responses.filter((res) => res.status === 200 && res.body.data.result.sent);
    assert.equal(sentResponses.length, 1);
    assert.equal(orderBookingStub.templateCalls.length, 1);

    const row = await prisma.reviewRequest.findUnique({ where: { id: request.id } });
    assert.equal(row.sending_status, 'sent');
    assert.equal(row.meta_message_id, 'wamid.race');
  });
});

// ── CSV export ───────────────────────────────────────────────────────────────

describe('CSV export', () => {
  test('exports filtered feedback as a CSV attachment with spreadsheet-safe values', async () => {
    const staff = await seedUser({ id: 'u_staff_export', name: 'Waiter One', role: 'waiter' });
    await seedReview({
      customer_name: 'Asha Rao',
      order_type: 'dine-in',
      order_id: 'o_exp_1',
      feedback_text: '=SUM(A1:A2)',
      rating: 5,
      feedback_status: 'reviewed',
      internal_notes: 'Follow up "next week"',
      assigned_staff_id: staff.id,
      whatsapp_number: '919876543210',
      public_display: true,
    });
    await seedReview({
      customer_name: 'Siya Khan',
      order_type: 'delivery',
      rating: 1,
      feedback_text: 'Cold food',
      sentiment: 'attention',
      follow_up_required: true,
      resolution_status: 'open',
    });

    const all = await api('/export', { token: ownerToken, raw: true });
    assert.equal(all.status, 200);
    assert.match(all.headers.get('content-type'), /text\/csv/);
    assert.match(all.headers.get('content-disposition'), /attachment; filename="customer-feedback-\d{4}-\d{2}-\d{2}\.csv"/);

    const lines = all.text.split('\r\n');
    assert.match(lines[0], /^"Review ID","Submitted At","Customer Name","Order ID","Order Number","Order Type","Rating","Sentiment","Feedback","Feedback Status","Follow-up Required","Resolution Status","Resolution Notes","Assigned Staff","Internal Notes","Public Display","WhatsApp Number"$/);
    assert.equal(lines.length, 3);
    assert.ok(all.text.includes('"Asha Rao"'));
    assert.ok(all.text.includes('"Siya Khan"'));
    // Formula injection is neutralised.
    assert.ok(all.text.includes(`"'=SUM(A1:A2)"`));
    // Embedded quotes are doubled.
    assert.ok(all.text.includes(`"Follow up ""next week"""`));
    assert.ok(all.text.includes('"Waiter One"'));
    assert.ok(all.text.includes('"919876543210"'));

    const filtered = await api('/export?rating=1', { token: ownerToken, raw: true });
    assert.equal(filtered.status, 200);
    const filteredLines = filtered.text.split('\r\n');
    assert.equal(filteredLines.length, 2);
    assert.ok(filtered.text.includes('Siya Khan'));
    assert.ok(!filtered.text.includes('Asha Rao'));

    const noAuth = await api('/export', { raw: true });
    assert.equal(noAuth.status, 401);
  });
});
