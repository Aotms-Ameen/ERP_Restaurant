const express  = require('express');
const router   = express.Router();
const prisma        = require('../config/prisma');
const { withId, withIds } = require('../utils/serialize');
// Phase 6: catering_orders lives in Postgres, so this route and the hourly
// reminder job in server.js finally read the same table.
const { notifyMany } = require('../utils/notify');
const { Resend } = require('resend');
const { protect, authorize } = require('../middleware/auth');

const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

const sendEmail = async ({ to, subject, html }) => {
  if (!process.env.RESEND_API_KEY) { console.log(`[Email] ${subject} → ${to}`); return; }
  try { await resend.emails.send({ from: process.env.RESEND_FROM || 'Biryani Box <no-reply@biryanibox.com>', to, subject, html }); }
  catch (err) { console.error('[Email]', err.message); }
};

// Customer-supplied fields are interpolated into HTML emails, so escape them
// before they reach an inbox.
const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const formatDate = (value) => {
  const d = value instanceof Date ? value : new Date(value);
  return d instanceof Date && !Number.isNaN(d.getTime())
    ? d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })
    : '—';
};

// Only columns that exist on catering_orders. These routes (and the frontend)
// also send contact_name / contact_email / guests / quotation_message, which
// Mongoose dropped silently. Prisma rejects the whole statement, so filter.
const CATERING_FIELDS = [
  'customer_name', 'email', 'phone', 'event_type', 'event_date', 'delivery_time',
  'guest_count', 'venue', 'menu_items', 'menu_selection', 'package_id',
  'quote_value', 'budget', 'total_price', 'status', 'notes', 'reminder_24h_sent',
];

const pickCatering = (body) => {
  const data = {};
  for (const key of CATERING_FIELDS) {
    if (body[key] === undefined) continue;
    if (key === 'event_date') data.event_date = new Date(body[key]);
    else if (key === 'guest_count') data.guest_count = Number(body[key]);
    else if (key === 'menu_items') data.menu_items = Array.isArray(body[key]) ? body[key].map(String) : body[key];
    else if (key === 'reminder_24h_sent') data.reminder_24h_sent = body[key] === true || body[key] === 'true';
    else if (['quote_value', 'budget', 'total_price'].includes(key)) {
      data[key] = body[key] === null ? null : Number(body[key]);
    }
    else data[key] = body[key];
  }
  return data;
};

// Prisma throws P2025 where findByIdAndUpdate answered null.
const isNotFound = (err) => err && err.code === 'P2025';

// ── GET all catering orders ────────────────────────────────────────────────
router.get('/', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const where = status ? { status } : {};
    const items = withIds(await prisma.cateringOrder.findMany({ where, orderBy: { event_date: 'asc' } }));
    res.json({ success: true, count: items.length, data: items });
  } catch (err) { next(err); }
});

// ── GET single ────────────────────────────────────────────────────────────
// NOTE: the id segment is constrained to a 24-char ObjectId so that static
// routes declared further down (e.g. GET /send-reminders) are not swallowed
// by this catch-all — otherwise Express returns a CastError 500 instead.
router.get('/:id([0-9a-fA-F]{24})', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.cateringOrder.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Catering order not found' });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// ── POST — customer submits catering request ───────────────────────────────
router.post('/', async (req, res, next) => {
  try {
    const item = withId(await prisma.cateringOrder.create({
      data: pickCatering({ ...req.body, status: 'pending' }),
    }));

    // Notify owners and managers
    const managers = await prisma.user.findMany({
      where: { role: { in: ['owner', 'manager'] }, is_active: true },
      select: { id: true },
    });
    await notifyMany(managers.map(u => ({
      user_id: u.id, type: 'catering', title: '🍽️ New Catering Request',
      message: `${item.contact_name || item.customer_name} requests catering for ${item.guests || item.guest_count} guests on ${item.event_date}. Review and send quotation.`,
    })));

    // Send acknowledgement email to customer
    const customerEmail = item.email || item.contact_email;
    if (customerEmail) {
      const customerName  = escapeHtml(item.contact_name || item.customer_name || 'there');
      const eventDateLabel = formatDate(item.event_date);
      const guestLabel    = escapeHtml(item.guests || item.guest_count || 'TBD');
      const typeLabel     = escapeHtml(item.event_type || 'Catering');
      await sendEmail({
        to: customerEmail,
        subject: 'Catering Request Received — Biryani Box',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
            <h1 style="color:#f97316;margin-bottom:4px;">Biryani Box 🍛</h1>
            <p style="color:#888;font-size:13px;margin-bottom:28px;">Catering Request</p>
            <h2 style="font-size:20px;margin-bottom:8px;">Hi ${customerName}!</h2>
            <p style="color:#ccc;margin-bottom:20px;">We've received your catering request. Our team will prepare a detailed quotation and send it to you shortly.</p>
            <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin-bottom:20px;">
              <p style="color:#888;font-size:12px;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.1em;">Request Summary</p>
              <table style="width:100%;font-size:14px;">
                <tr><td style="color:#888;padding:4px 0;">Event Date</td><td style="text-align:right;color:#fff;">${eventDateLabel}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${guestLabel}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Type</td><td style="text-align:right;color:#fff;">${typeLabel}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#f97316;font-weight:bold;">Pending Quotation</td></tr>
              </table>
            </div>
            <p style="color:#666;font-size:12px;">We'll be in touch within 24 hours with a custom quotation.</p>
          </div>
        `,
      });
    }

    res.status(201).json({ success: true, data: item, message: 'Catering request submitted. We will contact you shortly.' });
  } catch (err) { next(err); }
});

// ── PUT /api/catering/:id ─────────────────────────────────────────────────
router.put('/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.cateringOrder.update({
      where: { id: req.params.id },
      data: pickCatering(req.body),
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Catering order not found' });
    next(err);
  }
});

// ── PATCH /api/catering/:id/status ────────────────────────────────────────
router.patch('/:id/status', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { status } = req.body;
    const existing = await prisma.cateringOrder.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Not found' });

    // Enforce: cannot confirm without sending a quotation first.
    // `quotation_message` was never a column — Mongoose dropped every write to
    // it — so the gate is exactly what it effectively was: a price must exist.
    if (status === 'confirmed' && !existing.total_price) {
      return res.status(400).json({ success: false, message: 'Please send a quotation before confirming the catering order.' });
    }

    const item = await prisma.cateringOrder.update({
      where: { id: req.params.id },
      data: { status },
    });

    // Send cancellation email with sorry note
    if (status === 'cancelled' && existing.status !== 'cancelled') {
      const customerEmail = item.email || item.contact_email;
      if (customerEmail) {
        const customerName   = escapeHtml(item.contact_name || item.customer_name || 'Customer');
        const eventDateLabel = formatDate(item.event_date);
        const guestLabel     = escapeHtml(item.guests || item.guest_count || '—');
        await sendEmail({
          to: customerEmail,
          subject: '❌ Catering Request Cancelled — Biryani Box',
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
              <h1 style="color:#f97316;margin-bottom:4px;">Biryani Box 🍛</h1>
              <p style="color:#888;font-size:13px;margin-bottom:28px;">Catering Cancellation</p>
              <h2 style="font-size:20px;margin-bottom:8px;">Dear ${customerName},</h2>
              <p style="color:#ccc;margin-bottom:20px;">We are truly sorry to inform you that your catering request has been <strong style="color:#ef4444;">cancelled</strong>.</p>
              <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin-bottom:20px;">
                <table style="width:100%;font-size:14px;">
                  <tr><td style="color:#888;padding:4px 0;">Event Date</td><td style="text-align:right;color:#fff;">${eventDateLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${guestLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#ef4444;font-weight:bold;">❌ Cancelled</td></tr>
                </table>
              </div>
              <div style="background:#1a0000;border-left:3px solid #ef4444;border-radius:8px;padding:16px;margin-bottom:20px;">
                <p style="color:#ef4444;font-size:13px;font-weight:bold;margin:0 0 6px;">We sincerely apologise for any inconvenience caused.</p>
                <p style="color:#ccc;font-size:13px;line-height:1.6;margin:0;">We are sorry for the disappointment this may have caused. Our team was unable to accommodate your catering request at this time. We genuinely hope you will give us another opportunity to serve you — please reach out and we will do our best to make it right!</p>
              </div>
              <p style="color:#666;font-size:12px;">Please contact us if you would like to discuss alternative options or reschedule.</p>
              <p style="color:#444;font-size:12px;margin-top:20px;">With sincere apologies,<br/><strong style="color:#f97316;">The Biryani Box Team</strong></p>
            </div>
          `,
        });
      }
    }

    // ── Completion greeting email to customer ─────────────────────────────
    if (status === 'completed' && existing.status !== 'completed') {
      const customerEmail = item.email || item.contact_email;
      const customerName  = escapeHtml(item.customer_name || item.contact_name || 'Valued Customer');
      const guestCount    = escapeHtml(item.guest_count || item.guests || '—');
      const eventType     = escapeHtml(item.event_type || 'Catering');
      const eventDate     = formatDate(item.event_date);

      if (customerEmail) {
        await sendEmail({
          to: customerEmail,
          subject: '🎉 Thank You — Catering Event Completed! | Biryani Box',
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
              <h1 style="color:#f97316;margin-bottom:4px;">Biryani Box 🍛</h1>
              <p style="color:#888;font-size:13px;margin-bottom:28px;">Event Completion</p>
              <h2 style="font-size:22px;margin-bottom:8px;">Thank you, ${customerName}! 🎊</h2>
              <p style="color:#ccc;line-height:1.7;margin-bottom:20px;">
                It was a pleasure serving you and your guests! We hope the food was exceptional and your event was a grand success.
              </p>
              <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin-bottom:20px;border-left:3px solid #f97316;">
                <p style="color:#888;font-size:12px;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.1em;">Event Summary</p>
                <table style="width:100%;font-size:14px;">
                  <tr><td style="color:#888;padding:4px 0;">Event Type</td><td style="text-align:right;color:#fff;">${eventType}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Date</td><td style="text-align:right;color:#fff;">${eventDate}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Guests Served</td><td style="text-align:right;color:#fff;">${guestCount}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#22c55e;font-weight:bold;">✅ Completed</td></tr>
                </table>
              </div>
              <div style="background:#0a1a0a;border:1px solid #22c55e30;border-radius:12px;padding:16px;margin-bottom:20px;">
                <p style="color:#22c55e;font-size:13px;font-weight:bold;margin:0 0 6px;">We would love to hear from you!</p>
                <p style="color:#ccc;font-size:13px;line-height:1.6;margin:0;">Your feedback means the world to us. We look forward to being part of your next celebration. 🍛</p>
              </div>
              <p style="color:#444;font-size:12px;margin-top:24px;">With warm regards,<br/><strong style="color:#f97316;">The Biryani Box Team</strong></p>
            </div>
          `,
        });
      }
    }

    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Not found' });
    next(err);
  }
});

// ── PATCH /api/catering/:id/send-quotation — owner sends custom quotation + email
router.patch('/:id/send-quotation', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { total_price, quotation_message, status: newStatus } = req.body;
    // quotation_message has no column (Mongoose silently dropped it) — it is
    // only used in the email body below.
    const item = await prisma.cateringOrder.update({
      where: { id: req.params.id },
      data: {
        total_price: total_price === undefined ? undefined : Number(total_price),
        status: newStatus || 'confirmed',
      },
    });

    const customerEmail = item.email || item.contact_email;
    if (customerEmail) {
      const customerName   = escapeHtml(item.contact_name || item.customer_name || 'Customer');
      const eventDateLabel = formatDate(item.event_date);
      const guestLabel     = escapeHtml(item.guests || item.guest_count || 'TBD');
      const typeLabel      = escapeHtml(item.event_type || 'Catering');
      const quotePrice     = Number.isFinite(item.total_price) ? escapeHtml(item.total_price) : null;
      const safeMessage    = quotation_message ? escapeHtml(quotation_message).replace(/\r?\n/g, '<br/>') : '';
      await sendEmail({
        to: customerEmail,
        subject: '📋 Your Catering Quotation — Biryani Box',
        html: `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
            <h1 style="color:#f97316;margin-bottom:4px;">Biryani Box 🍛</h1>
            <p style="color:#888;font-size:13px;margin-bottom:28px;">Catering Quotation</p>
            <h2 style="font-size:20px;margin-bottom:8px;">Dear ${customerName},</h2>
            <p style="color:#ccc;margin-bottom:20px;">Thank you for choosing Biryani Box for your event! Here is our quotation for your catering request.</p>
            <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin-bottom:20px;">
              <p style="color:#888;font-size:12px;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.1em;">Event Details</p>
              <table style="width:100%;font-size:14px;">
                <tr><td style="color:#888;padding:4px 0;">Event Date</td><td style="text-align:right;color:#fff;">${eventDateLabel}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${guestLabel}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Event Type</td><td style="text-align:right;color:#fff;">${typeLabel}</td></tr>
                ${quotePrice ? `<tr><td style="color:#888;padding:4px 0;">Total Quote</td><td style="text-align:right;color:#f97316;font-weight:bold;font-size:18px;">₹${quotePrice}</td></tr>` : ''}
              </table>
            </div>
            ${safeMessage ? `
            <div style="background:#1a1a1a;border-left:3px solid #f97316;border-radius:8px;padding:16px;margin-bottom:20px;">
              <p style="color:#888;font-size:11px;text-transform:uppercase;letter-spacing:0.1em;margin:0 0 8px;">Message from our team</p>
              <p style="color:#ccc;font-size:14px;line-height:1.6;margin:0;">${safeMessage}</p>
            </div>` : ''}
            <p style="color:#666;font-size:12px;">Please reply to this email or contact us to confirm your booking. We look forward to making your event special!</p>
            <p style="color:#444;font-size:12px;margin-top:20px;">Warm regards,<br/><strong style="color:#f97316;">The Biryani Box Team</strong></p>
          </div>
        `,
      });
    }

    res.json({ success: true, data: withId(item), message: 'Quotation sent to customer email.' });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Not found' });
    next(err);
  }
});

// ── PATCH /api/catering/:id/price ─────────────────────────────────────────
router.patch('/:id/price', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.cateringOrder.update({
      where: { id: req.params.id },
      data: { total_price: req.body.total_price === undefined ? undefined : Number(req.body.total_price) },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Not found' });
    next(err);
  }
});

// ── DELETE /api/catering/:id ──────────────────────────────────────────────
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    await prisma.cateringOrder.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Catering request deleted' });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Not found' });
    next(err);
  }
});

// ── GET /api/catering/send-reminders ─────────────────────────────────────
// Call this periodically (e.g. once a day). Sends notifications to owner,
// manager AND customer for catering events happening tomorrow.
router.get('/send-reminders', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    // event_date is a Date field, so query a real date range (a $regex on a
    // Date column is rejected by MongoDB).
    const tomorrowStart = new Date();
    tomorrowStart.setDate(tomorrowStart.getDate() + 1);
    tomorrowStart.setHours(0, 0, 0, 0);
    const tomorrowEnd = new Date(tomorrowStart);
    tomorrowEnd.setHours(23, 59, 59, 999);
    const tomorrowStr = tomorrowStart.toISOString().split('T')[0]; // YYYY-MM-DD

    // Find catering orders whose event_date falls tomorrow
    const events = await prisma.cateringOrder.findMany({
      where: {
        event_date: { gte: tomorrowStart, lte: tomorrowEnd },
        status: { in: ['pending', 'confirmed'] },
        // NOT NULL column, so `not: true` is the same set Mongo's $ne matched.
        reminder_24h_sent: { not: true }, // guard: never remind twice
      },
    });

    let sentCount = 0;
    for (const event of events) {
      // Escaped copies for the HTML reminder emails (the plain-text in-app
      // notification keeps the raw values).
      const eventTypeLabel = escapeHtml(event.event_type || 'Catering');
      const guestLabel     = escapeHtml(event.guest_count || event.guests || 'TBD');
      const customerLabel  = escapeHtml(event.customer_name || event.contact_name || '—');
      const emailLabel     = escapeHtml(event.email || event.contact_email || '—');
      const statusLabel    = escapeHtml(event.status || '');
      // Notify owner, manager AND chefs
      const staff = await prisma.user.findMany({
        where: { role: { in: ['owner', 'manager', 'chef'] }, is_active: true },
        select: { id: true },
      });
      await notifyMany(staff.map(u => ({
        user_id: u.id, type: 'catering_reminder',
        title: '📅 Catering Event Tomorrow!',
        message: `Reminder: "${event.event_type || 'Catering event'}" for ${event.guest_count || event.guests} guests is scheduled for tomorrow (${tomorrowStr}). Contact: ${event.customer_name || event.contact_name} — ${event.email || event.contact_email}.`,
      })));
      // Email chefs about tomorrow's catering event
      const chefs = await prisma.user.findMany({
        where: { role: 'chef', is_active: true, email: { not: null, notIn: [''] } },
        select: { email: true },
      });
      for (const chef of chefs) {
        await sendEmail({
          to: chef.email,
          subject: '👨‍🍳 Catering Event Tomorrow — Prep Heads Up! | Biryani Box',
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
              <h1 style="color:#f97316;">Biryani Box 🍛</h1>
              <p>Hi <strong>${escapeHtml(chef.name)}</strong>,</p>
              <p style="color:#ccc;">Just a heads-up — there's a <strong style="color:#f97316;">catering event tomorrow</strong> that needs your prep:</p>
              <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin:20px 0;">
                <table style="width:100%;font-size:14px;">
                  <tr><td style="color:#888;padding:4px 0;">Event Type</td><td style="text-align:right;color:#fff;">${eventTypeLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Date</td><td style="text-align:right;color:#f97316;font-weight:bold;">${tomorrowStr}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${guestLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Customer</td><td style="text-align:right;color:#fff;">${customerLabel}</td></tr>
                </table>
              </div>
              <p style="color:#666;font-size:12px;">Please coordinate with the manager for any special preparations.</p>
              <p style="color:#444;font-size:12px;margin-top:20px;">Biryani Box Kitchen Team</p>
            </div>
          `,
        });
      }
      // Also email owner + manager
      const managers = await prisma.user.findMany({
        where: { role: { in: ['owner', 'manager'] }, is_active: true, email: { not: null, notIn: [''] } },
        select: { email: true },
      });
      for (const mgr of managers) {
        await sendEmail({
          to: mgr.email,
          subject: '📅 Catering Reminder — Event Tomorrow | Biryani Box',
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
              <h1 style="color:#f97316;">Biryani Box 🍛</h1>
              <p>Hi <strong>${escapeHtml(mgr.name)}</strong>,</p>
              <p style="color:#ccc;">Reminder — catering event scheduled for <strong style="color:#f97316;">tomorrow (${tomorrowStr})</strong>:</p>
              <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin:20px 0;">
                <table style="width:100%;font-size:14px;">
                  <tr><td style="color:#888;padding:4px 0;">Event Type</td><td style="text-align:right;color:#fff;">${eventTypeLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${guestLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Contact</td><td style="text-align:right;color:#fff;">${customerLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Email</td><td style="text-align:right;color:#fff;">${emailLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#f97316;font-weight:bold;">${statusLabel}</td></tr>
                </table>
              </div>
              <p style="color:#666;font-size:12px;">Biryani Box Management System</p>
            </div>
          `,
        });
      }

      // Notify customer via email
      const customerEmail = event.email || event.contact_email;
      if (customerEmail) {
        await sendEmail({
          to: customerEmail,
          subject: '⏰ Your Catering Event is Tomorrow — Biryani Box',
          html: `
            <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
              <h1 style="color:#f97316;">Biryani Box 🍛</h1>
              <p style="color:#888;font-size:13px;margin-bottom:28px;">Catering Reminder</p>
              <h2 style="font-size:20px;">Your event is tomorrow, ${customerLabel}!</h2>
              <p style="color:#ccc;margin:16px 0;">This is a friendly reminder that your catering order is scheduled for <strong style="color:#f97316;">${tomorrowStr}</strong>.</p>
              <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin:20px 0;">
                <table style="width:100%;font-size:14px;">
                  <tr><td style="color:#888;padding:4px 0;">Event Type</td><td style="text-align:right;color:#fff;">${eventTypeLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;">${guestLabel}</td></tr>
                  <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#f97316;font-weight:bold;">${statusLabel}</td></tr>
                </table>
              </div>
              <p style="color:#666;font-size:12px;">If you have any last-minute changes, please contact us immediately. We look forward to serving you!</p>
              <p style="color:#444;font-size:12px;margin-top:20px;">Warm regards,<br/><strong style="color:#f97316;">The Biryani Box Team</strong></p>
            </div>
          `,
        });
      }
      sentCount++;
      await prisma.cateringOrder.update({ where: { id: event.id }, data: { reminder_24h_sent: true } });
    }

    res.json({ success: true, message: `Reminders sent for ${sentCount} event(s) happening tomorrow.` });
  } catch (err) { next(err); }
});

module.exports = router;