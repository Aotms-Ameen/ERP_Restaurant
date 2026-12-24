// Customer review management — the public feedback page endpoints and the
// owner/manager dashboard module (analytics, filters, actions, CSV export and
// WhatsApp automation tracking).
//
// Public routes live under /public and only accept a valid one-time feedback
// token (or a general landing-page review with a name). Every dashboard route
// sits behind protect + authorize('owner','manager') so customer names, phone
// numbers and internal notes never leak to other roles.

const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withId } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');
const { rateLimit } = require('../middleware/rateLimit');
const { notifyMany } = require('../utils/notify');
const reviewAutomation = require('../services/reviewAutomation');

const ADMIN_ROLES = ['owner', 'manager'];
const FEEDBACK_STATUSES = ['new', 'reviewed', 'resolved', 'closed'];
const RESOLUTION_STATUSES = ['none', 'open', 'in_progress', 'resolved'];
const TOKEN_RE = /^[a-f0-9]{16,64}$/i;

const REVIEW_INCLUDE = {
  order: { select: { id: true, order_number: true, order_type: true, status: true, total: true } },
  assignedStaff: { select: { id: true, name: true, role: true } },
  approvedByUser: { select: { id: true, name: true } },
  request: {
    select: {
      id: true,
      order_id: true,
      order_number: true,
      order_type: true,
      whatsapp_number: true,
      feedback_url: true,
      sending_status: true,
      delivery_status: true,
      meta_message_id: true,
      sent_at: true,
      delivered_at: true,
      feedback_received_at: true,
      error_details: true,
    },
  },
};

/** Trim, drop control characters and cap length — one rule for every text field. */
const cleanText = (value, max) => String(value ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .trim()
  .slice(0, max);

const parseRating = (raw) => {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
};

const parseDateBound = (raw, endOfDay = false) => {
  const value = String(raw || '').trim();
  if (!value) return null;
  // Date-only inputs (YYYY-MM-DD) cover the whole local day they name.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}`)
    : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const buildReviewWhere = (query = {}) => {
  const where = {};
  const from = parseDateBound(query.date_from || query.from, false);
  const to = parseDateBound(query.date_to || query.to, true);
  if (from || to) {
    where.submitted_at = {};
    if (from) where.submitted_at.gte = from;
    if (to) where.submitted_at.lte = to;
  }

  const rating = query.rating != null && query.rating !== '' ? parseRating(query.rating) : null;
  if (rating) where.rating = rating;

  const name = cleanText(query.customer_name || query.name, 100);
  if (name) where.customer_name = { contains: name, mode: 'insensitive' };

  const orderQ = cleanText(query.order_id || query.order, 100);
  if (orderQ) {
    where.OR = [
      { order_id: { contains: orderQ, mode: 'insensitive' } },
      { order: { order_number: { contains: orderQ, mode: 'insensitive' } } },
    ];
  }

  const orderType = cleanText(query.order_type || query.type, 20).toLowerCase();
  if (orderType) where.order_type = orderType === 'general' ? 'general' : reviewAutomation.normalizeOrderType(orderType);

  const status = cleanText(query.status || query.feedback_status, 20).toLowerCase();
  if (status && FEEDBACK_STATUSES.includes(status)) where.feedback_status = status;

  const sentiment = cleanText(query.sentiment, 20).toLowerCase();
  if (sentiment === 'positive' || sentiment === 'attention') where.sentiment = sentiment;

  if (query.public === 'true' || query.public_display === 'true') where.public_display = true;
  if (query.public === 'false' || query.public_display === 'false') where.public_display = false;

  return where;
};

const buildRequestWhere = (query = {}) => {
  const where = {};
  const from = parseDateBound(query.date_from || query.from, false);
  const to = parseDateBound(query.date_to || query.to, true);
  if (from || to) {
    where.created_at = {};
    if (from) where.created_at.gte = from;
    if (to) where.created_at.lte = to;
  }

  const name = cleanText(query.customer_name || query.name, 100);
  if (name) where.customer_name = { contains: name, mode: 'insensitive' };

  const orderQ = cleanText(query.order_id || query.order, 100);
  if (orderQ) {
    where.OR = [
      { order_id: { contains: orderQ, mode: 'insensitive' } },
      { order_number: { contains: orderQ, mode: 'insensitive' } },
    ];
  }

  const orderType = cleanText(query.order_type || query.type, 20).toLowerCase();
  if (orderType) where.order_type = reviewAutomation.normalizeOrderType(orderType);

  const sending = cleanText(query.sending_status, 20).toLowerCase();
  if (sending) where.sending_status = sending;

  const delivery = cleanText(query.delivery_status, 20).toLowerCase();
  if (delivery) where.delivery_status = delivery;

  return where;
};

const notifyOwnersAboutReview = async ({ review, orderNumber, orderType }) => {
  let owners = [];
  try {
    owners = await prisma.user.findMany({
      where: { role: 'owner', is_active: true },
      select: { id: true },
    });
  } catch (err) {
    console.error('[Reviews] owner lookup failed:', err.message);
  }
  if (!owners.length) return;

  const low = review.rating <= 3;
  const name = review.customer_name || 'A customer';
  const label = reviewAutomation.orderTypeLabel(orderType);
  const snippet = review.feedback_text ? ` "${review.feedback_text.slice(0, 200)}"` : '';
  const orderRef = orderNumber ? ` (Order #${orderNumber})` : '';

  await notifyMany(owners.map((u) => ({
    user_id: u.id,
    type: low ? 'review_attention' : 'review',
    title: low
      ? `⚠️ Low Rating (${review.rating}★) — ${name}`
      : `⭐ New ${review.rating}★ Feedback — ${name}`,
    message: low
      ? `${name} rated their ${label} order${orderRef} ${review.rating}/5.${snippet} A complaint follow-up task has been created in Review Management.`
      : `${name} rated their ${label} order${orderRef} ${review.rating}/5.${snippet}`,
  })));

  // Complaints become an explicit follow-up task for the owner to assign.
  if (low) {
    await notifyMany(owners.map((u) => ({
      user_id: u.id,
      type: 'review_followup',
      title: `📋 Follow-up task — contact ${name}`,
      message: `Please contact ${name} about order${orderRef}, assign a staff member and record the resolution in Review Management.`,
    })));
  }
};

const loadReview = async (id) => prisma.customerReview.findUnique({ where: { id } });

// ── Public: landing page testimonials + rating summary ───────────────────────
router.get('/public/summary', async (req, res, next) => {
  try {
    const where = { public_display: true };
    const [rows, total, agg] = await Promise.all([
      prisma.customerReview.findMany({
        where,
        orderBy: { submitted_at: 'desc' },
        take: 12,
        select: {
          id: true,
          customer_name: true,
          rating: true,
          feedback_text: true,
          submitted_at: true,
          order_type: true,
        },
      }),
      prisma.customerReview.count({ where }),
      prisma.customerReview.aggregate({ where, _avg: { rating: true } }),
    ]);

    const average = agg?._avg?.rating ? Number(Number(agg._avg.rating).toFixed(2)) : 0;
    res.json({
      success: true,
      data: {
        average_rating: average,
        total_reviews: total,
        reviews: rows.map((row) => ({
          id: row.id,
          customer_name: row.customer_name || 'Guest',
          rating: row.rating,
          feedback_text: row.feedback_text || '',
          submitted_at: row.submitted_at,
          order_type: row.order_type || 'general',
        })),
      },
    });
  } catch (err) { next(err); }
});

// ── Public: resolve a one-time feedback token for the feedback page ──────────
router.get('/public/request/:token', async (req, res, next) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!TOKEN_RE.test(token)) {
      return res.status(400).json({ success: false, code: 'INVALID_TOKEN', message: 'This feedback link is not valid.' });
    }

    const request = await prisma.reviewRequest.findUnique({
      where: { feedback_token: token },
      include: {
        order: { select: { order_number: true } },
        review: { select: { id: true, rating: true, submitted_at: true } },
      },
    });
    if (!request) {
      return res.status(404).json({ success: false, code: 'INVALID_TOKEN', message: 'This feedback link is invalid or has expired.' });
    }

    const submitted = Boolean(request.review || request.feedback_received_at);
    res.json({
      success: true,
      data: {
        submitted,
        customer_name: request.customer_name || '',
        order_number: request.order_number || request.order?.order_number || request.order_id,
        order_type: reviewAutomation.normalizeOrderType(request.order_type),
        rating: request.review?.rating ?? null,
        submitted_at: request.review?.submitted_at || request.feedback_received_at || null,
      },
    });
  } catch (err) { next(err); }
});

// ── Public: submit feedback (tokenized order link or general landing review) ─
router.post('/public/submit', rateLimit({ name: 'review-submit', windowMs: 15 * 60 * 1000, max: 20 }), async (req, res, next) => {
  try {
    const body = req.body || {};
    const rating = parseRating(body.rating);
    if (!rating) {
      return res.status(400).json({ success: false, message: 'Please choose a star rating between 1 and 5.' });
    }

    const feedbackText = cleanText(body.feedback_text ?? body.feedback ?? body.comment, 2000) || null;
    const tokenRaw = body.token != null ? String(body.token).trim() : '';
    if (tokenRaw && !TOKEN_RE.test(tokenRaw)) {
      return res.status(400).json({ success: false, code: 'INVALID_TOKEN', message: 'This feedback link is not valid.' });
    }

    const sentiment = rating >= 4 ? 'positive' : 'attention';
    const low = rating <= 3;
    // 4–5★ feedback is safe to showcase on the landing page immediately;
    // 1–3★ stays in the owner dashboard as an attention / follow-up item.
    const autoPublish = rating >= 4;
    const publishedAt = autoPublish ? new Date() : null;
    let data;
    let request = null;
    let orderNumber = null;
    let orderType = 'general';

    if (tokenRaw) {
      request = await prisma.reviewRequest.findUnique({
        where: { feedback_token: tokenRaw },
        include: { order: { select: { order_number: true } }, review: { select: { id: true } } },
      });
      if (!request) {
        return res.status(404).json({ success: false, code: 'INVALID_TOKEN', message: 'This feedback link is invalid or has expired.' });
      }
      if (request.feedback_received_at || request.review) {
        return res.status(409).json({ success: false, code: 'ALREADY_SUBMITTED', message: 'Feedback for this order has already been submitted. Thank you!' });
      }

      orderNumber = request.order_number || request.order?.order_number || request.order_id;
      orderType = reviewAutomation.normalizeOrderType(request.order_type);
      data = {
        customer_id: request.customer_id || null,
        order_id: request.order_id || null,
        request_id: request.id,
        customer_name: request.customer_name || cleanText(body.customer_name, 120) || 'Guest',
        whatsapp_number: request.whatsapp_number || null,
        order_type: orderType,
        rating,
        feedback_text: feedbackText,
        feedback_token: tokenRaw,
        sentiment,
        feedback_status: 'new',
        resolution_status: low ? 'open' : 'none',
        follow_up_required: low,
        public_display: autoPublish,
        approved_at: publishedAt,
        approved_by: null,
      };
    } else {
      const customerName = cleanText(body.customer_name || body.name, 120);
      if (!customerName) {
        return res.status(400).json({ success: false, message: 'Your name is required.' });
      }
      data = {
        customer_id: req.user?.id || null,
        order_id: null,
        request_id: null,
        customer_name: customerName,
        whatsapp_number: null,
        order_type: 'general',
        rating,
        feedback_text: feedbackText,
        feedback_token: null,
        sentiment,
        feedback_status: 'new',
        resolution_status: low ? 'open' : 'none',
        follow_up_required: low,
        public_display: autoPublish,
        approved_at: publishedAt,
        approved_by: null,
      };
    }

    let review;
    try {
      review = await prisma.customerReview.create({ data });
    } catch (err) {
      // Unique order_id / request_id / feedback_token: a racing submit already won.
      if (err?.code === 'P2002') {
        return res.status(409).json({ success: false, code: 'ALREADY_SUBMITTED', message: 'Feedback for this order has already been submitted. Thank you!' });
      }
      throw err;
    }

    if (request) {
      await prisma.reviewRequest.updateMany({
        where: { id: request.id, feedback_received_at: null },
        data: { feedback_received_at: new Date() },
      });
      if (request.order_id) {
        // Keep the legacy order fields in step for screens that read them.
        await prisma.order.updateMany({
          where: { id: request.order_id },
          data: { rating, feedback: feedbackText },
        }).catch(() => {});
      }
    }

    await notifyOwnersAboutReview({ review, orderNumber, orderType });

    res.status(201).json({
      success: true,
      data: withId(review),
      message: 'Thank you for your feedback!',
    });
  } catch (err) { next(err); }
});

// ── Staff routes: owner + manager only ───────────────────────────────────────
router.use(protect, authorize(...ADMIN_ROLES));

// GET /api/review-management/stats
router.get('/stats', async (req, res, next) => {
  try {
    const [rows, requests] = await Promise.all([
      prisma.customerReview.findMany({
        select: {
          rating: true,
          order_type: true,
          sentiment: true,
          feedback_status: true,
          resolution_status: true,
          follow_up_required: true,
          public_display: true,
        },
      }),
      prisma.reviewRequest.findMany({
        select: { sending_status: true, delivery_status: true, feedback_received_at: true },
      }),
    ]);

    const ratingCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const orderTypes = { 'dine-in': 0, takeaway: 0, delivery: 0, general: 0 };
    const statusCounts = { new: 0, reviewed: 0, resolved: 0, closed: 0 };
    let ratingSum = 0;
    let positive = 0;
    let attention = 0;
    let openFollowUps = 0;
    let publicTestimonials = 0;

    for (const row of rows) {
      ratingSum += row.rating || 0;
      if (ratingCounts[row.rating] != null) ratingCounts[row.rating] += 1;
      const type = row.order_type || 'general';
      if (orderTypes[type] != null) orderTypes[type] += 1;
      else orderTypes.general += 1;
      if (statusCounts[row.feedback_status] != null) statusCounts[row.feedback_status] += 1;
      if (row.sentiment === 'attention' || (row.rating || 0) <= 3) attention += 1;
      else positive += 1;
      if (row.follow_up_required && row.resolution_status !== 'resolved') openFollowUps += 1;
      if (row.public_display) publicTestimonials += 1;
    }

    const automation = {
      total: requests.length,
      sent: requests.filter((r) => r.sending_status === 'sent').length,
      failed: requests.filter((r) => r.sending_status === 'failed').length,
      pending: requests.filter((r) => ['pending', 'sending'].includes(r.sending_status)).length,
      delivered: requests.filter((r) => ['delivered', 'read'].includes(r.delivery_status)).length,
      feedback_received: requests.filter((r) => Boolean(r.feedback_received_at)).length,
    };

    const total = rows.length;
    res.json({
      success: true,
      data: {
        total,
        average_rating: total ? Number((ratingSum / total).toFixed(2)) : 0,
        rating_counts: ratingCounts,
        positive,
        attention,
        order_types: orderTypes,
        status_counts: statusCounts,
        open_followups: openFollowUps,
        public_testimonials: publicTestimonials,
        automation,
      },
    });
  } catch (err) { next(err); }
});

// GET /api/review-management/reviews — filtered feedback list
router.get('/reviews', async (req, res, next) => {
  try {
    const where = buildReviewWhere(req.query);
    const take = Math.min(200, Math.max(1, Number.parseInt(req.query.limit, 10) || 100));
    const rows = await prisma.customerReview.findMany({
      where,
      include: REVIEW_INCLUDE,
      orderBy: { submitted_at: 'desc' },
      take,
    });
    res.json({
      success: true,
      count: rows.length,
      data: rows.map((row) => ({
        ...withId(row),
        order_number: row.order?.order_number || row.request?.order_number || null,
        order_type: row.order_type || row.order?.order_type || row.request?.order_type || 'general',
      })),
    });
  } catch (err) { next(err); }
});

// GET /api/review-management/automation — WhatsApp review-request tracking
router.get('/automation', async (req, res, next) => {
  try {
    const where = buildRequestWhere(req.query);
    const take = Math.min(300, Math.max(1, Number.parseInt(req.query.limit, 10) || 150));
    const rows = await prisma.reviewRequest.findMany({
      where,
      include: {
        order: { select: { id: true, order_number: true, order_type: true, status: true } },
        review: { select: { id: true, rating: true, submitted_at: true } },
      },
      orderBy: { created_at: 'desc' },
      take,
    });
    res.json({
      success: true,
      count: rows.length,
      data: rows.map((row) => ({
        ...withId(row),
        order_number: row.order_number || row.order?.order_number || null,
        order_type: row.order_type || row.order?.order_type || null,
        feedback_received: Boolean(row.feedback_received_at || row.review),
        feedback_received_at: row.feedback_received_at || row.review?.submitted_at || null,
        rating: row.review?.rating ?? null,
      })),
    });
  } catch (err) { next(err); }
});

// GET /api/review-management/staff — assignable staff
router.get('/staff', async (req, res, next) => {
  try {
    const staff = await prisma.user.findMany({
      where: { is_active: true, role: { in: ['owner', 'manager', 'waiter'] } },
      select: { id: true, name: true, role: true },
      orderBy: { name: 'asc' },
    });
    res.json({ success: true, data: staff.map(withId) });
  } catch (err) { next(err); }
});

// PATCH /api/review-management/reviews/:id/status — new | reviewed | resolved | closed
router.patch('/reviews/:id/status', async (req, res, next) => {
  try {
    const status = cleanText(req.body?.feedback_status ?? req.body?.status, 20).toLowerCase();
    if (!FEEDBACK_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: `feedback_status must be one of: ${FEEDBACK_STATUSES.join(', ')}` });
    }
    const existing = await loadReview(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Feedback not found' });
    const updated = await prisma.customerReview.update({
      where: { id: existing.id },
      data: { feedback_status: status },
      include: REVIEW_INCLUDE,
    });
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

// PATCH /api/review-management/reviews/:id/assign — assign a complaint to staff
router.patch('/reviews/:id/assign', async (req, res, next) => {
  try {
    const staffId = req.body?.staff_id ?? req.body?.staffId ?? null;
    const existing = await loadReview(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Feedback not found' });

    let assignee = null;
    if (staffId) {
      assignee = await prisma.user.findUnique({ where: { id: String(staffId) } });
      if (!assignee || !assignee.is_active || !['owner', 'manager', 'waiter'].includes(assignee.role)) {
        return res.status(400).json({ success: false, message: 'Please choose an active staff member.' });
      }
    }

    const data = { assigned_staff_id: assignee ? assignee.id : null };
    if (assignee && existing.follow_up_required) {
      if (existing.resolution_status === 'none' || existing.resolution_status === 'open') {
        data.resolution_status = 'in_progress';
      }
    }

    const updated = await prisma.customerReview.update({
      where: { id: existing.id },
      data,
      include: REVIEW_INCLUDE,
    });
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

// PATCH /api/review-management/reviews/:id/notes — internal notes (never public)
router.patch('/reviews/:id/notes', async (req, res, next) => {
  try {
    const existing = await loadReview(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Feedback not found' });
    const notes = cleanText(req.body?.internal_notes, 4000);
    const updated = await prisma.customerReview.update({
      where: { id: existing.id },
      data: { internal_notes: notes || null },
      include: REVIEW_INCLUDE,
    });
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

// PATCH /api/review-management/reviews/:id/resolution — complaint resolution state
router.patch('/reviews/:id/resolution', async (req, res, next) => {
  try {
    const status = cleanText(req.body?.resolution_status, 20).toLowerCase();
    if (!RESOLUTION_STATUSES.includes(status)) {
      return res.status(400).json({ success: false, message: `resolution_status must be one of: ${RESOLUTION_STATUSES.join(', ')}` });
    }
    const existing = await loadReview(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Feedback not found' });

    const data = {
      resolution_status: status,
      resolved_at: status === 'resolved' ? new Date() : null,
    };
    if (req.body?.resolution_notes !== undefined) {
      data.resolution_notes = cleanText(req.body.resolution_notes, 4000) || null;
    }

    const updated = await prisma.customerReview.update({
      where: { id: existing.id },
      data,
      include: REVIEW_INCLUDE,
    });
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

// PATCH /api/review-management/reviews/:id/public — approve/reject testimonial
router.patch('/reviews/:id/public', async (req, res, next) => {
  try {
    if (typeof req.body?.approved !== 'boolean') {
      return res.status(400).json({ success: false, message: 'approved must be true or false' });
    }
    const existing = await loadReview(req.params.id);
    if (!existing) return res.status(404).json({ success: false, message: 'Feedback not found' });

    const approved = req.body.approved;
    const updated = await prisma.customerReview.update({
      where: { id: existing.id },
      data: approved
        ? { public_display: true, approved_at: new Date(), approved_by: req.user.id }
        : { public_display: false, approved_at: null, approved_by: null },
      include: REVIEW_INCLUDE,
    });
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

// POST /api/review-management/requests/:id/retry — manual retry of a failed send
router.post('/requests/:id/retry', async (req, res, next) => {
  try {
    const request = await prisma.reviewRequest.findUnique({ where: { id: req.params.id } });
    if (!request) return res.status(404).json({ success: false, message: 'Review request not found' });
    if (request.sending_status === 'sent') {
      return res.status(409).json({ success: false, code: 'ALREADY_SENT', message: 'The review request was already sent.' });
    }
    if (request.sending_status === 'sending') {
      return res.status(409).json({ success: false, code: 'IN_PROGRESS', message: 'A send is already in progress.' });
    }

    // Manual retries get one extra attempt even after the automatic budget ran out.
    await prisma.reviewRequest.update({
      where: { id: request.id },
      data: {
        sending_status: 'pending',
        next_retry_at: null,
        error_details: null,
        max_attempts: Math.max(request.max_attempts || 3, (request.attempt_count || 0) + 1),
      },
    });
    const result = await reviewAutomation.sendReviewRequest(request.id);
    const refreshed = await prisma.reviewRequest.findUnique({ where: { id: request.id } });
    res.json({ success: true, data: { result, request: withId(refreshed) } });
  } catch (err) { next(err); }
});

// GET /api/review-management/export — CSV download of the filtered feedback
router.get('/export', async (req, res, next) => {
  try {
    const where = buildReviewWhere(req.query);
    const rows = await prisma.customerReview.findMany({
      where,
      include: REVIEW_INCLUDE,
      orderBy: { submitted_at: 'desc' },
      take: 5000,
    });

    const csvCell = (value) => {
      if (value == null) return '';
      let text = String(value);
      // Neutralise spreadsheet formula injection before quoting.
      if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };

    const header = [
      'Review ID', 'Submitted At', 'Customer Name', 'Order ID', 'Order Number', 'Order Type',
      'Rating', 'Sentiment', 'Feedback', 'Feedback Status', 'Follow-up Required',
      'Resolution Status', 'Resolution Notes', 'Assigned Staff', 'Internal Notes',
      'Public Display', 'WhatsApp Number',
    ];

    const lines = [header.map(csvCell).join(',')];
    for (const row of rows) {
      lines.push([
        row.id,
        row.submitted_at ? new Date(row.submitted_at).toISOString() : '',
        row.customer_name || '',
        row.order_id || '',
        row.order?.order_number || row.request?.order_number || '',
        row.order_type || row.order?.order_type || 'general',
        row.rating,
        row.sentiment,
        row.feedback_text || '',
        row.feedback_status,
        row.follow_up_required ? 'yes' : 'no',
        row.resolution_status,
        row.resolution_notes || '',
        row.assignedStaff?.name || '',
        row.internal_notes || '',
        row.public_display ? 'yes' : 'no',
        row.whatsapp_number || row.request?.whatsapp_number || '',
      ].map(csvCell).join(','));
    }

    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="customer-feedback-${stamp}.csv"`);
    res.send(lines.join('\r\n'));
  } catch (err) { next(err); }
});

module.exports = router;
