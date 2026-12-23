const express   = require('express');
const router    = express.Router();
const prisma      = require('../config/prisma');
const { withId, withIds } = require('../utils/serialize');
const { notifyMany } = require('../utils/notify');
const { Resend } = require('resend');
const { protect, authorize } = require('../middleware/auth');

// Phase 6: reservations lives in Postgres. RestaurantTable moved in the same
// batch, so the auto-reserve job and this route stop crossing databases.
const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

const sendEmail = async ({ to, subject, html }) => {
  if (!process.env.RESEND_API_KEY) { console.log(`[Email] Would send to ${to}: ${subject}`); return; }
  try {
    await resend.emails.send({ from: process.env.RESEND_FROM || 'Biryani Box <no-reply@biryanibox.com>', to, subject, html });
    console.log(`[Email] Sent to ${to}`);
  } catch (err) { console.error('[Email]', err.message); }
};

// User-supplied values are interpolated into HTML emails — escape them so a
// reservation name or note cannot inject markup into the message.
const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

// Mongoose silently dropped keys it did not declare; Prisma rejects the whole
// statement, so every write is built from an explicit field list.
const RESERVATION_FIELDS = [
  'customer_name', 'email', 'phone', 'date', 'time', 'guests',
  'notes', 'status', 'table_assigned', 'table_reserved', 'quotation_message',
];

const pickReservation = (body) => {
  const data = {};
  for (const key of RESERVATION_FIELDS) {
    if (body[key] === undefined) continue;
    if (key === 'date') data.date = new Date(body[key]);
    else if (key === 'guests') data.guests = Number(body[key]);
    else if (key === 'table_reserved') data.table_reserved = body[key] === true || body[key] === 'true';
    else data[key] = body[key];
  }
  return data;
};

// Prisma throws P2025 where findByIdAndUpdate answered null.
const isNotFound = (err) => err && err.code === 'P2025';

// ── Helper: parse "7:30 PM" → minutes since midnight ───────────────────────
const timeToMinutes = (timeStr) => {
  if (!timeStr) return null;
  const m = timeStr.match(/(\d+):(\d+)\s*(AM|PM)?/i);
  if (!m) return null;
  let h = parseInt(m[1]), min = parseInt(m[2]);
  const ampm = (m[3] || '').toUpperCase();
  if (ampm === 'PM' && h < 12) h += 12;
  if (ampm === 'AM' && h === 12) h = 0;
  return h * 60 + min;
};

// ── Helper: check if a table is blocked for a given date+time (±30 min) ───
const checkTableConflict = async (table_assigned, date, time, excludeId = null) => {
  if (!table_assigned || !date || !time) return [];
  const reqMins = timeToMinutes(time);
  if (reqMins === null) return [];

  // Get all confirmed (and pending) reservations for the same table on the same date
  const dayStart = new Date(date); dayStart.setHours(0, 0, 0, 0);
  const dayEnd   = new Date(date); dayEnd.setHours(23, 59, 59, 999);

  const where = {
    // Mongo used a case-insensitive anchored regex; equals + mode is the same match.
    table_assigned: { equals: String(table_assigned), mode: 'insensitive' },
    status: { in: ['pending', 'confirmed'] },
    date: { gte: dayStart, lte: dayEnd },
  };
  if (excludeId) where.id = { not: excludeId };

  const existing = await prisma.reservation.findMany({ where });

  // Find ones within ±30 minutes
  return existing.filter(r => {
    const rMins = timeToMinutes(r.time);
    if (rMins === null) return false;
    return Math.abs(rMins - reqMins) < 30; // strict less than 30 min gap
  });
};

// ── GET /api/reservations/check-conflict — frontend calls this before confirming
router.get('/check-conflict', protect, async (req, res, next) => {
  try {
    const { table_assigned, date, time, exclude_id } = req.query;
    if (!table_assigned || !date || !time)
      return res.json({ success: true, conflicts: [], hasConflict: false });

    const conflicts = await checkTableConflict(table_assigned, new Date(date), time, exclude_id);
    res.json({
      success: true,
      hasConflict: conflicts.length > 0,
      conflicts: conflicts.map(r => ({
        _id: r.id,
        customer_name: r.customer_name,
        time: r.time,
        guests: r.guests,
        status: r.status,
      })),
    });
  } catch (err) { next(err); }
});

// ── PUBLIC search ──────────────────────────────────────────────────────────
router.get('/public/search', async (req, res, next) => {
  try {
    const { phone, email } = req.query;
    // Require a phone or email: a bare name (or contains-match) would let anyone
    // enumerate every reservation and read other customers' details.
    const phoneQ = typeof phone === 'string' ? phone.trim() : '';
    const emailQ = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!phoneQ && !emailQ) {
      return res.status(400).json({ success: false, message: 'Enter the phone number or email used for the reservation.' });
    }
    const conditions = [];
    if (phoneQ) conditions.push({ phone: { equals: phoneQ, mode: 'insensitive' } });
    if (emailQ) conditions.push({ email: { equals: emailQ, mode: 'insensitive' } });
    const rows = await prisma.reservation.findMany({
      where: { OR: conditions },
      orderBy: { date: 'asc' },
      select: { id: true, customer_name: true, date: true, time: true, guests: true, status: true, table_assigned: true },
    });
    // Only the fields needed to show booking status — never notes, phone or email.
    const items = rows.map((r) => ({
      _id: r.id,
      customer_name: r.customer_name,
      date: r.date,
      time: r.time,
      guests: r.guests,
      status: r.status,
      table_assigned: r.table_assigned,
    }));
    res.json({ success: true, count: items.length, data: items });
  } catch (err) { next(err); }
});

// ── GET /api/reservations ──────────────────────────────────────────────────
router.get('/', protect, async (req, res, next) => {
  try {
    const { status, date, email } = req.query;
    const where = {};

    // Customers can ONLY see their own reservations — enforce by their email
    if (req.user.role === 'customer') {
      where.email = { equals: req.user.email, mode: 'insensitive' };
    } else {
      // Staff can filter by email or status/date
      if (status) where.status = status;
      if (email)  where.email  = { contains: email, mode: 'insensitive' };
      if (date)   { const d = new Date(date); where.date = { gte: d, lt: new Date(d.getTime() + 86400000) }; }
    }

    const items = withIds(await prisma.reservation.findMany({ where, orderBy: { date: 'asc' } }));
    res.json({ success: true, count: items.length, data: items });
  } catch (err) { next(err); }
});

// ── GET /api/reservations/:id ──────────────────────────────────────────────
router.get('/:id', protect, async (req, res, next) => {
  try {
    const item = await prisma.reservation.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Reservation not found' });
    // Customers may only open their own reservation.
    if (req.user.role === 'customer' && String(item.email || '').toLowerCase() !== String(req.user.email || '').toLowerCase()) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// ── POST /api/reservations — customer submits reservation ─────────────────
router.post('/', async (req, res, next) => {
  try {
    const item = await prisma.reservation.create({
      data: pickReservation({ ...req.body, status: 'pending' }),
    });
    const managers = await prisma.user.findMany({
      where: { role: { in: ['owner', 'manager'] }, is_active: true },
      select: { id: true },
    });
    await notifyMany(managers.map(u => ({
      user_id: u.id, type: 'reservation', title: '📅 New Reservation Request',
      message: `${item.customer_name} wants to book for ${item.guests} guests on ${item.date} at ${item.time}. Review & confirm.`,
    })));
    if (item.email) {
      await sendEmail({
        to: item.email,
        subject: 'Reservation Request Received — Biryani Box',
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
          <h1 style="color:#f97316;">Biryani Box 🍛</h1>
          <h2>Hi ${escapeHtml(item.customer_name)}!</h2>
          <p style="color:#ccc;">We've received your reservation request. Our team will review and confirm it shortly.</p>
          <p style="color:#f97316;font-weight:bold;">Date: ${escapeHtml(item.date)} · Time: ${escapeHtml(item.time)} · Guests: ${escapeHtml(item.guests)}</p>
        </div>`,
      });
    }
    res.status(201).json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// ── PUT /api/reservations/:id ─────────────────────────────────────────────
router.put('/:id', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const item = await prisma.reservation.update({
      where: { id: req.params.id },
      data: pickReservation(req.body),
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Reservation not found' });
    next(err);
  }
});

// ── PATCH /api/reservations/:id ───────────────────────────────────────────
router.patch('/:id', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const prev = await prisma.reservation.findUnique({ where: { id: req.params.id } });
    const updated = await prisma.reservation.update({
      where: { id: req.params.id },
      data: pickReservation(req.body),
    });
    const item = withId(updated);
    // Send completion greeting email
    if (req.body.status === 'completed' && prev?.status !== 'completed' && item.email) {
      await sendEmail({
        to: item.email,
        subject: '🎉 Thank You for Dining with Us — Biryani Box',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
            <h1 style="color:#f97316;margin-bottom:4px;">Biryani Box 🍛</h1>
            <p style="color:#888;font-size:13px;margin-bottom:28px;">Your Visit is Complete</p>
            <h2 style="font-size:22px;">Dear ${escapeHtml(item.customer_name)},</h2>
            <p style="color:#ccc;margin:12px 0 20px;">It was a pleasure having you with us today! We hope you enjoyed your dining experience and that every bite was memorable.</p>
            <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin:20px 0;">
              <table style="width:100%;font-size:14px;">
                <tr><td style="color:#888;padding:6px 0;">Date</td><td style="text-align:right;color:#fff;">${item.date ? new Date(item.date).toLocaleDateString('en-US',{weekday:'long',day:'numeric',month:'long',year:'numeric'}) : '—'}</td></tr>
                <tr><td style="color:#888;padding:6px 0;">Time</td><td style="text-align:right;color:#fff;">${escapeHtml(item.time) || '—'}</td></tr>
                <tr><td style="color:#888;padding:6px 0;">Guests</td><td style="text-align:right;color:#fff;">${escapeHtml(item.guests) || '—'}</td></tr>
                ${item.table_assigned ? `<tr><td style="color:#888;padding:6px 0;">Table</td><td style="text-align:right;color:#f97316;">${escapeHtml(item.table_assigned)}</td></tr>` : ''}
                <tr><td style="color:#888;padding:6px 0;">Status</td><td style="text-align:right;color:#10b981;font-weight:bold;">✅ Completed</td></tr>
              </table>
            </div>
            <div style="background:#0a1f0a;border-left:3px solid #10b981;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="color:#10b981;font-weight:bold;margin:0 0 8px;">We'd love to see you again!</p>
              <p style="color:#ccc;margin:0;font-size:14px;">Your satisfaction is our greatest reward. We look forward to welcoming you back soon for another unforgettable experience.</p>
            </div>
            <p style="color:#666;font-size:12px;margin-top:20px;">Thank you for choosing Biryani Box. See you next time! 🙏</p>
            <p style="color:#444;margin-top:16px;">Warm regards,<br/><strong style="color:#f97316;">The Biryani Box Team</strong></p>
          </div>
        `,
      });
    }

    if (req.body.status === 'cancelled' && prev?.status !== 'cancelled' && item.email) {
      const cancelReason = String(req.body.cancellation_reason || req.body.cancel_reason || '').slice(0, 500);
      await sendEmail({
        to: item.email,
        subject: '❌ Reservation Cancelled — Biryani Box',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
            <h1 style="color:#f97316;margin-bottom:4px;">Biryani Box 🍛</h1>
            <p style="color:#888;font-size:13px;margin-bottom:28px;">Reservation Update</p>
            <h2 style="font-size:20px;">Dear ${escapeHtml(item.customer_name)},</h2>
            <p style="color:#ccc;margin:12px 0;">We are truly sorry to inform you that your reservation has been <strong style="color:#ef4444;">cancelled</strong>.</p>
            <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin:20px 0;">
              <table style="width:100%;font-size:14px;">
                <tr><td style="color:#888;padding:4px 0;">Date</td><td style="text-align:right;color:#fff;">${escapeHtml(item.date) || '—'}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${escapeHtml(item.guests) || '—'}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#ef4444;font-weight:bold;">❌ Cancelled</td></tr>
              </table>
            </div>
            ${cancelReason ? `
            <div style="background:#1a0000;border-left:3px solid #ef4444;border-radius:8px;padding:16px;margin:16px 0;">
              <p style="color:#ef4444;font-size:12px;font-weight:bold;margin:0 0 6px;text-transform:uppercase;letter-spacing:1px;">Reason for Cancellation</p>
              <p style="color:#ccc;font-size:14px;line-height:1.6;margin:0;">${escapeHtml(cancelReason).replace(/\r?\n/g, '<br/>')}</p>
            </div>` : ''}
            <div style="background:#1a0000;border-left:3px solid #ef4444;border-radius:8px;padding:16px;margin:16px 0;">
              <p style="color:#ef4444;font-weight:bold;margin:0 0 6px;">We sincerely apologise for any inconvenience caused.</p>
              <p style="color:#ccc;margin:0;">Please feel free to make a new reservation — we would love to make it up to you!</p>
            </div>
            <p style="color:#444;font-size:12px;margin-top:24px;">With sincere apologies,<br/><strong style="color:#f97316;">The Biryani Box Team</strong></p>
          </div>
        `,
      });
    }
    res.json({ success: true, data: item });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Reservation not found' });
    next(err);
  }
});

// ── PATCH /api/reservations/:id/status ────────────────────────────────────
router.patch('/:id/status', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.reservation.update({
      where: { id: req.params.id },
      data: { status: req.body.status },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Reservation not found' });
    next(err);
  }
});

// ── PATCH /api/reservations/:id/confirm — with 30-min conflict check ──────
router.patch('/:id/confirm', protect, authorize('owner','manager','waiter'), async (req, res, next) => {
  try {
    const { quotation_message, table_assigned } = req.body;

    // ── CONFLICT CHECK — block if same table booked ±30 min on same date ──
    if (table_assigned) {
      const pending = await prisma.reservation.findUnique({ where: { id: req.params.id } });
      if (pending && pending.date && pending.time) {
        const conflicts = await checkTableConflict(
          table_assigned, pending.date, pending.time, pending.id
        );
        if (conflicts.length > 0) {
          const c = withId(conflicts[0]);
          return res.status(409).json({
            success: false,
            message: `Table "${table_assigned}" is already booked for ${c.customer_name} at ${c.time} (within 30 minutes of this reservation). Please choose a different table or time.`,
            conflicts: withIds(conflicts),
          });
        }
      }
    }

    const item = await prisma.reservation.update({
      where: { id: req.params.id },
      data: {
        status: 'confirmed',
        // undefined keeps the existing column, matching findByIdAndUpdate
        table_assigned: table_assigned || undefined,
        quotation_message,
      },
    });
    const shaped = withId(item);

    if (shaped.email) {
      await sendEmail({
        to: shaped.email,
        subject: '✅ Reservation Confirmed — Biryani Box',
        html: `<div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
          <h1 style="color:#f97316;">Biryani Box 🍛</h1>
          <h2>Great news, ${escapeHtml(shaped.customer_name)}! 🎉</h2>
          <p style="color:#ccc;">Your reservation is <strong style="color:#10b981;">confirmed</strong>.</p>
          <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin:16px 0;">
            <table style="width:100%;font-size:14px;">
              <tr><td style="color:#888;">Date</td><td style="text-align:right;color:#fff;">${shaped.date ? new Date(shaped.date).toLocaleDateString('en-US',{weekday:'long',day:'numeric',month:'long',year:'numeric'}) : '—'}</td></tr>
              <tr><td style="color:#888;">Time</td><td style="text-align:right;color:#fff;">${escapeHtml(shaped.time) || '—'}</td></tr>
              <tr><td style="color:#888;">Guests</td><td style="text-align:right;color:#fff;">${escapeHtml(shaped.guests)}</td></tr>
              ${table_assigned ? `<tr><td style="color:#888;">Table</td><td style="text-align:right;color:#f97316;font-weight:bold;">${escapeHtml(table_assigned)}</td></tr>` : ''}
            </table>
          </div>
          ${quotation_message ? `<div style="background:#1a1a1a;border-left:3px solid #f97316;padding:16px;border-radius:8px;margin:16px 0;"><p style="color:#ccc;">${escapeHtml(quotation_message).replace(/\r?\n/g, '<br/>')}</p></div>` : ''}
          <p style="color:#666;font-size:12px;">Please arrive 5 minutes early. Looking forward to seeing you!</p>
          <p style="color:#444;">— The Biryani Box Team</p>
        </div>`,
      });
    }

    res.json({ success: true, data: shaped, message: 'Reservation confirmed and email sent to customer.' });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Reservation not found' });
    next(err);
  }
});

// ── PATCH /api/reservations/:id/table ─────────────────────────────────────
router.patch('/:id/table', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.reservation.update({
      where: { id: req.params.id },
      data: { table_assigned: req.body.table_assigned, status: 'confirmed' },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Reservation not found' });
    next(err);
  }
});

// ── DELETE /api/reservations/:id ──────────────────────────────────────────
router.delete('/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.reservation.delete({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Reservation not found' });
    res.json({ success: true, message: 'Reservation deleted' });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Reservation not found' });
    next(err);
  }
});

module.exports = router;
