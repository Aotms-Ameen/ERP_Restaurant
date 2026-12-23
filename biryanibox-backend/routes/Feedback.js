const express = require('express');
const router  = express.Router();
const { Resend } = require('resend');
const prisma = require('../config/prisma');
const { withId, foldRelations } = require('../utils/serialize');
const { protect, optionalProtect, authorize } = require('../middleware/auth');

const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

// Feedback text, customer names and replies are user-controlled and get
// embedded into HTML emails — escape them so no markup is injected.
const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// The Mongoose version made four `.populate(...)` calls; these are their Prisma
// equivalents. The relation keys are also mapped back onto the foreign-key field
// names the frontend reads (`customer_id.name`, `order_id.order_number`, ...).
const FEEDBACK_INCLUDE = {
  customer:         { select: { id: true, name: true, email: true } },
  order:            { select: { id: true, order_number: true } },
  ownerRepliedBy:   { select: { id: true, name: true } },
  managerRepliedBy: { select: { id: true, name: true } },
};
const FEEDBACK_RELATIONS = {
  customer_id:       'customer',
  order_id:          'order',
  owner_replied_by:  'ownerRepliedBy',
  manager_replied_by:'managerRepliedBy',
};
const REPLIERS_INCLUDE = {
  ownerRepliedBy:   { select: { id: true, name: true } },
  managerRepliedBy: { select: { id: true, name: true } },
};

const normaliseCategory = (cat) => {
  if (!cat) return 'general';
  const lower = cat.toLowerCase().trim();
  if (lower === 'food quality' || lower === 'food') return 'food';
  if (lower === 'service') return 'service';
  if (lower === 'ambience' || lower === 'ambiance') return 'ambience';
  if (lower === 'delivery') return 'delivery';
  if (lower === 'general') return 'general';
  return 'general';
};

// ── Role-aware view: attach _role_* virtual fields based on caller's role ─────
const toRoleView = (doc, role) => {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  if (role === 'manager') {
    obj._role_is_read    = obj.manager_is_read    || false;
    obj._role_read_at    = obj.manager_read_at     || null;
    obj._role_reply      = obj.manager_reply       || null;
    obj._role_replied_at = obj.manager_replied_at  || null;
    obj._role_reply_sent = obj.manager_reply_sent_email || false;
    obj._role_label      = 'Manager Reply';
  } else {
    obj._role_is_read    = obj.is_read    || false;
    obj._role_read_at    = obj.read_at    || null;
    obj._role_reply      = obj.owner_reply || null;
    obj._role_replied_at = obj.owner_replied_at || null;
    obj._role_reply_sent = obj.reply_sent_email || false;
    obj._role_label      = 'Owner Reply';
  }
  return obj;
};

// A stale reference from an older Mongo session would violate the foreign key
// and surface as a 500, where Mongoose accepted any ObjectId. Drop it instead.
const resolveRef = async (model, id) => {
  if (!id) return null;
  const key = String(id);
  const row = await model.findUnique({ where: { id: key }, select: { id: true } });
  return row ? row.id : null;
};

// GET /api/feedback — role-aware listing
router.get('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const role = req.user.role;
    const { is_read, category } = req.query;
    const where = {};
    if (category) where.category = normaliseCategory(category);
    if (is_read !== undefined) {
      if (role === 'manager') where.manager_is_read = is_read === 'true';
      else where.is_read = is_read === 'true';
    }
    const feedback = await prisma.feedback.findMany({
      where,
      include: FEEDBACK_INCLUDE,
      orderBy: { created_at: 'desc' },
    });
    const data = foldRelations(feedback, FEEDBACK_RELATIONS).map(f => toRoleView(f, role));
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
});

// POST /api/feedback — public: customer submits
// optionalProtect links the row to the signed-in customer (ignoring any
// customer_id in the body) and awards the feedback points server-side, once
// per customer per day.
router.post('/', optionalProtect, async (req, res, next) => {
  try {
    // Mongoose declared customer_email as { required, lowercase }; Prisma has no
    // setter for that, so both are enforced here rather than silently stored raw.
    const customerEmail = String(req.body.customer_email || '').trim().toLowerCase();
    const rating = Number(req.body.rating);
    if (!req.body.rating || !Number.isFinite(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be between 1 and 5' });
    }
    if (!customerEmail) {
      return res.status(400).json({ success: false, message: 'Customer email is required' });
    }

    const actor = req.user || null;
    // Only a verified signed-in customer may link this feedback to an account;
    // an anonymous submission must never be able to attach itself to that
    // customer by guessing a customer_id in the body.
    const customerId = actor ? actor.id : null;

    // Prisma rejects unknown keys where Mongoose dropped them, so only the
    // fields a customer may set are copied — never the owner/manager tracking.
    const feedback = await prisma.feedback.create({
      data: {
        customer_id:   customerId,
        customer_name: req.body.customer_name || 'Anonymous',
        customer_email: customerEmail,
        mobile_number: req.body.mobile_number ?? null,
        order_id:      await resolveRef(prisma.order, req.body.order_id),
        rating:        Math.round(rating),
        message:       req.body.message ?? null,
        suggestion:    req.body.suggestion ?? null,
        category:      normaliseCategory(req.body.category),
      },
    });

    if (actor) {
      try {
        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const already = await prisma.loyaltyTransaction.findFirst({
          where: { user_id: actor.id, type: 'earn', description: 'Feedback submitted', created_at: { gte: since } },
          select: { id: true },
        });
        if (!already) {
          await prisma.$transaction([
            prisma.user.update({ where: { id: actor.id }, data: { loyalty_points: { increment: 5 } } }),
            prisma.loyaltyTransaction.create({
              data: { user_id: actor.id, type: 'earn', points: 5, description: 'Feedback submitted' },
            }),
          ]);
        }
      } catch (pointsErr) {
        console.error('[Feedback] points award failed:', pointsErr.message);
      }
    }

    res.status(201).json({ success: true, data: withId(feedback) });
  } catch (err) { next(err); }
});

// PATCH /api/feedback/:id/read — marks read for caller's role only
router.patch('/:id/read', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const role = req.user.role;
    const data = role === 'manager'
      ? { manager_is_read: true, manager_read_by: req.user.id, manager_read_at: new Date() }
      : { is_read: true, read_by: req.user.id, read_at: new Date() };
    // update() only accepts unique filters, so existence is checked explicitly —
    // findByIdAndUpdate answered null for an unknown id and the route 404'd.
    const existing = await prisma.feedback.findUnique({ where: { id: req.params.id }, select: { id: true } });
    if (!existing) return res.status(404).json({ success: false, message: 'Feedback not found' });
    const feedback = await prisma.feedback.update({
      where: { id: existing.id },
      data,
      include: REPLIERS_INCLUDE,
    });
    res.json({ success: true, data: toRoleView(foldRelations(feedback, FEEDBACK_RELATIONS), role) });
  } catch (err) { next(err); }
});

// PATCH /api/feedback/mark-all-read — marks all unread for caller's role
router.patch('/mark-all-read', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const role = req.user.role;
    const where = role === 'manager' ? { manager_is_read: false } : { is_read: false };
    const data = role === 'manager'
      ? { manager_is_read: true, manager_read_by: req.user.id, manager_read_at: new Date() }
      : { is_read: true, read_by: req.user.id, read_at: new Date() };
    await prisma.feedback.updateMany({ where, data });
    res.json({ success: true, message: 'All feedback marked as read' });
  } catch (err) { next(err); }
});

// POST /api/feedback/:id/reply — saves reply under caller's role field only
router.post('/:id/reply', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const rawReply = typeof req.body.reply_message === 'string' ? req.body.reply_message.trim() : '';
    if (!rawReply) return res.status(400).json({ success: false, message: 'Reply message is required' });
    const replyText = rawReply.slice(0, 2000);
    const role = req.user.role;
    const feedback = await prisma.feedback.findUnique({ where: { id: req.params.id } });
    if (!feedback) return res.status(404).json({ success: false, message: 'Feedback not found' });
    if (!feedback.customer_email) return res.status(400).json({ success: false, message: 'No customer email on this feedback' });

    let emailSent = false;
    if (process.env.RESEND_API_KEY) {
      try {
        const replierLabel = role === 'manager' ? 'Manager' : 'Owner';
        await resend.emails.send({
          from:    process.env.RESEND_FROM || 'Biryani Box <no-reply@biryanibox.com>',
          to:      feedback.customer_email,
          subject: 'Response to your Biryani Box Feedback',
          html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:32px;background:#111;color:#fff;border-radius:16px;">
            <h2 style="color:#f97316;">Biryani Box 🍛</h2>
            <p>Dear <strong>${escapeHtml(feedback.customer_name || 'Valued Customer')}</strong>,</p>
            <p>Thank you for your feedback. Here is our response from the <strong>${replierLabel}</strong>:</p>
            <div style="background:#1a1a1a;border-left:4px solid #f97316;padding:16px;border-radius:8px;margin:16px 0;">
              <p style="margin:0;color:#fff;">${escapeHtml(replyText).replace(/\r?\n/g, '<br/>')}</p>
            </div>
            <p>Your original feedback (Rating: ${'★'.repeat(Math.min(5, Math.max(1, Math.round(Number(feedback.rating) || 1))))}):</p>
            <blockquote style="color:#888;border-left:3px solid #444;padding-left:12px;">${escapeHtml(feedback.message || '')}</blockquote>
            <p style="color:#888;font-size:12px;margin-top:24px;">Biryani Box Management Team</p>
          </div>`,
        });
        emailSent = true;
      } catch (emailErr) { console.error('Reply email error:', emailErr.message); }
    }

    // Each role owns a separate set of columns, so one role's reply never
    // overwrites the other's.
    const data = role === 'manager'
      ? {
          manager_reply:            replyText,
          manager_replied_by:       req.user.id,
          manager_replied_at:       new Date(),
          manager_reply_sent_email: emailSent,
          manager_is_read:          true,
          manager_read_by:          req.user.id,
          manager_read_at:          feedback.manager_read_at || new Date(),
        }
      : {
          owner_reply:      replyText,
          owner_replied_by: req.user.id,
          owner_replied_at: new Date(),
          reply_sent_email: emailSent,
          is_read:          true,
          read_by:          req.user.id,
          read_at:          feedback.read_at || new Date(),
        };
    const updated = await prisma.feedback.update({
      where: { id: feedback.id },
      data,
      include: REPLIERS_INCLUDE,
    });
    res.json({
      success: true,
      data: toRoleView(foldRelations(updated, FEEDBACK_RELATIONS), role),
      email_sent: emailSent,
    });
  } catch (err) { next(err); }
});

// DELETE /api/feedback/:id — owner only
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    // deleteMany keeps findByIdAndDelete's silent success on an unknown id.
    await prisma.feedback.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Feedback deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
