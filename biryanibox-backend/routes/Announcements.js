const express = require('express');
const router  = express.Router();
const { protect, authorize } = require('../middleware/auth');
const { notifyMany } = require('../utils/notify');
const jwt = require('jsonwebtoken');
const { Resend } = require('resend');
const prisma = require('../config/prisma');
const { publicUser, withId, withIds, foldRelations } = require('../utils/serialize');
// Phase 6.3 Batch C: announcements live in Postgres too, so every query below is
// Prisma. populate('created_by', 'name role') -> include + foldRelations.

const CREATOR_CARD = { select: { id: true, name: true, role: true } };
const SOURCE_RELATIONS = { created_by: 'createdBy' };
const isNotFound = (err) => err && err.code === 'P2025';

// Fields an announcement PUT may touch. Mongoose dropped unknown keys silently;
// Prisma rejects them, and updated_at is @updatedAt so it can never be written.
const UPDATABLE = [
  'title', 'message', 'priority', 'target_roles', 'is_active',
  'scheduled_date', 'is_scheduled', 'is_festival', 'festival_name',
  'has_offer', 'offer_discount', 'offer_scope', 'offer_items',
];
const toUpdateData = (body) => {
  const data = {};
  for (const field of UPDATABLE) {
    if (body[field] === undefined) continue;
    if (field === 'scheduled_date') {
      data[field] = body[field] ? new Date(body[field]) : null;
    } else if (field === 'offer_discount') {
      data[field] = Number(body[field]) || 0;
    } else if (field === 'target_roles' || field === 'offer_items') {
      data[field] = Array.isArray(body[field]) ? body[field].map(String) : [];
    } else {
      data[field] = body[field];
    }
  }
  return data;
};

/* ── Email (Resend) ─────────────────────────────────────────────────────── */
const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

const sendEmail = async ({ to, subject, html }) => {
  if (!process.env.RESEND_API_KEY) { console.log(`[Email] ${subject} → ${to}`); return; }
  try { await resend.emails.send({ from: process.env.RESEND_FROM || 'Biryani Box <no-reply@biryanibox.com>', to, subject, html }); }
  catch (err) { console.error('[Email]', err.message); }
};

// Announcement copy is written in the ERP but still interpolated into HTML
// emails sent to every customer — escape it and keep subjects single-line.
const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Middleware: optionally decode token without blocking unauthenticated requests
const optionalAuth = async (req, res, next) => {
  try {
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      const token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const found = await prisma.user.findUnique({ where: { id: decoded.id } });
      if (found) req.user = publicUser(found);
    }
  } catch (_) { /* token invalid or missing — that's OK */ }
  next();
};

// Helper: resolve offer_items (array of menu item _id strings) to name objects
const resolveOfferItems = async (announcements) => {
  // Collect all unique item IDs across all announcements
  const allIds = [...new Set(
    announcements.flatMap(a =>
      a.has_offer && a.offer_scope === 'selected' ? (a.offer_items || []) : []
    )
  )];
  if (allIds.length === 0) return announcements;

  // Fetch all relevant menu items in one query
  const items = await prisma.menuItem.findMany({
    where: { id: { in: allIds } },
    select: { id: true, name: true },
  });
  const idToName = {};
  items.forEach(it => { idToName[String(it.id)] = it.name; });

  // Return announcements with offer_items replaced by { id, name } objects
  return announcements.map(a => {
    const obj = { ...a };
    if (obj.has_offer && obj.offer_scope === 'selected' && Array.isArray(obj.offer_items)) {
      obj.offer_items = obj.offer_items.map(id => ({
        id,
        name: idToName[String(id)] || id,
      }));
    }
    return obj;
  });
};

// GET /api/announcements — public + authenticated customers see customer-targeted ones
router.get('/', optionalAuth, async (req, res, next) => {
  try {
    const where = { is_active: true };

    // Customers (logged in or not) always see 'customer' targeted announcements
    const role = req.user?.role || 'customer';
    // Show announcements targeting the user's role OR customer role (so owners/managers see customer ones too)
    // $in over a string[] column is Prisma's hasSome.
    where.target_roles = { hasSome: role === 'customer' ? ['customer'] : [role, 'customer'] };

    // Only show scheduled announcements that have passed their date
    where.OR = [
      { is_scheduled: false },
      { is_scheduled: true, scheduled_date: { lte: new Date() } },
    ];

    const announcements = await prisma.announcement.findMany({
      where,
      include: { createdBy: CREATOR_CARD },
      orderBy: { created_at: 'desc' },
    });
    const folded = announcements.map(a => foldRelations(a, SOURCE_RELATIONS));

    // Resolve offer_items (MenuItem ids) → { id, name } objects
    const resolved = await resolveOfferItems(folded);
    res.json({ success: true, data: withIds(resolved) });
  } catch (err) { next(err); }
});

// GET /api/announcements/all — owner/manager see everything
router.get('/all', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const announcements = await prisma.announcement.findMany({
      include: { createdBy: CREATOR_CARD },
      orderBy: { created_at: 'desc' },
    });
    const folded = announcements.map(a => foldRelations(a, SOURCE_RELATIONS));
    const resolved = await resolveOfferItems(folded);
    res.json({ success: true, data: withIds(resolved) });
  } catch (err) { next(err); }
});

// POST /api/announcements
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const {
      title, message, priority, target_roles,
      is_scheduled, scheduled_date,
      is_festival, festival_name,
      has_offer, offer_discount, offer_scope, offer_items,
    } = req.body;

    const roles = target_roles || ['customer'];
    const announcement = await prisma.announcement.create({ data: {
      title, message,
      priority: priority || 'normal',
      target_roles: roles.map(String),
      is_active: true,
      created_by: req.user.id,
      is_scheduled: !!is_scheduled,
      scheduled_date: is_scheduled && scheduled_date ? new Date(scheduled_date) : null,
      is_festival: !!is_festival,
      festival_name: festival_name || '',
      has_offer: !!has_offer,
      offer_discount: has_offer ? Number(offer_discount) || 0 : 0,
      offer_scope: offer_scope || 'all',
      offer_items: has_offer ? (offer_items || []).map(String) : [],
    } });

    // ── Send notifications to target staff roles immediately (non-scheduled) ─
    if (!is_scheduled) {
      const staffRoles = roles.filter(r => r !== 'customer');
      const emoji = is_festival ? '🎉' : has_offer ? '🎁' : priority === 'urgent' ? '🚨' : '📢';
      const notifTitle = `${emoji} ${title}`;
      const notifMsg   = has_offer ? `${message} — ${offer_discount}% OFF offer!` : message;

      // Notify targeted staff roles
      if (staffRoles.length > 0) {
        const staffTargets = await prisma.user.findMany({
          where: { role: { in: staffRoles }, is_active: true },
          select: { id: true },
        });
        if (staffTargets.length > 0) {
          await notifyMany(staffTargets.map(u => ({
            user_id: u.id, type: 'announcement', title: notifTitle, message: notifMsg,
          })));
        }
      }
      // Owner/manager always gets a ping when a customer announcement is posted
      if (roles.includes('customer')) {
        const admins = await prisma.user.findMany({
          where: { role: { in: ['owner', 'manager'] }, is_active: true },
          select: { id: true },
        });
        if (admins.length > 0) {
          await notifyMany(admins.map(u => ({
            user_id: u.id, type: 'announcement',
            title: `📢 Customer Announcement: ${title}`,
            message: `Posted to customers: "${message.slice(0, 80)}${message.length > 80 ? '…' : ''}"`,
          })));
        }
      }

      // ── Bulk email to all registered customers ───────────────────────────
      if (roles.includes('customer')) {
        const customers = await prisma.user.findMany({
          where: { role: 'customer', is_active: true, email: { not: null, notIn: [''] } },
          select: { name: true, email: true },
        });

        if (customers.length > 0) {
          const emoji      = is_festival ? '🎉' : has_offer ? '🎁' : priority === 'urgent' ? '🚨' : '📢';
          const badgeColor = priority === 'urgent' ? '#ef4444' : has_offer ? '#22c55e' : '#f97316';
          const badgeText  = priority === 'urgent' ? 'URGENT' : is_festival ? 'FESTIVAL' : has_offer ? `${offer_discount}% OFF` : 'ANNOUNCEMENT';
          const safeTitle = String(title || '').replace(/[\r\n]+/g, ' ').trim();
          const safeMessageHtml = escapeHtml(message || '').replace(/\r?\n/g, '<br/>');

          // Send all emails concurrently (Promise.allSettled so one failure doesn't block others)
          await Promise.allSettled(customers.map(customer => sendEmail({
            to: customer.email,
            subject: `${emoji} ${safeTitle} — Biryani Box`,
            html: `
              <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px;">
                  <h1 style="color:#f97316;margin:0;font-size:22px;">Biryani Box 🍛</h1>
                  <span style="background:${badgeColor}22;color:${badgeColor};border:1px solid ${badgeColor}44;padding:4px 12px;border-radius:20px;font-size:11px;font-weight:800;letter-spacing:0.1em;">${escapeHtml(badgeText)}</span>
                </div>

                <h2 style="font-size:20px;margin:0 0 12px;color:#fff;">${emoji} ${escapeHtml(safeTitle)}</h2>
                <p style="color:#ccc;font-size:14px;line-height:1.7;margin-bottom:20px;">${safeMessageHtml}</p>

                ${has_offer ? `
                <div style="background:#0a1a0a;border:1px solid #22c55e44;border-radius:12px;padding:20px;margin-bottom:20px;text-align:center;">
                  <p style="color:#888;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 8px;">Special Offer</p>
                  <p style="color:#22c55e;font-size:36px;font-weight:900;margin:0;">${escapeHtml(offer_discount)}% OFF</p>
                  ${offer_scope === 'all' ? '<p style="color:#aaa;font-size:13px;margin:8px 0 0;">Applicable on all menu items</p>' : ''}
                </div>` : ''}

                ${is_festival && festival_name ? `
                <div style="background:#1a1200;border:1px solid #f9731644;border-radius:12px;padding:16px;margin-bottom:20px;text-align:center;">
                  <p style="color:#f97316;font-size:16px;font-weight:800;margin:0;">🎊 ${escapeHtml(festival_name)}</p>
                </div>` : ''}

                <div style="background:#1a1a1a;border-radius:12px;padding:16px;margin-bottom:20px;border-left:3px solid #f97316;">
                  <p style="color:#888;font-size:11px;margin:0 0 4px;text-transform:uppercase;letter-spacing:0.1em;">From Biryani Box</p>
                  <p style="color:#aaa;font-size:12px;margin:0;">Hi ${escapeHtml(customer.name || 'Valued Customer')}, thank you for being a part of our community. We hope to see you soon!</p>
                </div>

                <p style="color:#444;font-size:11px;margin-top:20px;text-align:center;">
                  You are receiving this because you have an account with Biryani Box.<br/>
                  <strong style="color:#f97316;">The Biryani Box Team</strong>
                </p>
              </div>
            `,
          })));
        }
      }
    }

    res.status(201).json({ success: true, data: withId(announcement) });
  } catch (err) { next(err); }
});

// PUT /api/announcements/:id
router.put('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    // findByIdAndUpdate() resolved to null for a missing id; update() throws P2025.
    let announcement;
    try {
      announcement = await prisma.announcement.update({
        where: { id: req.params.id },
        data: toUpdateData(req.body),
      });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Announcement not found' });
      throw err;
    }
    res.json({ success: true, data: withId(announcement) });
  } catch (err) { next(err); }
});

// DELETE /api/announcements/:id
router.delete('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    // findByIdAndDelete() was a silent no-op on a missing id; deleteMany matches that.
    await prisma.announcement.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Announcement deleted' });
  } catch (err) { next(err); }
});

module.exports = router;