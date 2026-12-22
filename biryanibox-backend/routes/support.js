// Rider app — Step 9 support + emergency SOS endpoints.
//
// Mounted at /api/support. Riders open tickets (delivery/restaurant/payment/
// account/app issues), read FAQ + manager contact in one overview call, and
// raise an emergency SOS that alerts owner/manager/counter. Staff triage
// tickets and acknowledge/resolve SOS alerts from the same router.
const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { protect, authorize } = require('../middleware/auth');
const { notify, notifyMany } = require('../utils/notify');
const { withId, withIds } = require('../utils/serialize');
const orderBooking = require('../services/orderBooking');
const { restaurant } = require('../utils/restaurant');

const TICKET_CATEGORIES = ['delivery_issue', 'restaurant_issue', 'payment', 'account', 'app', 'other'];
const TICKET_CATEGORY_LABELS = {
  delivery_issue: 'Delivery issue',
  restaurant_issue: 'Restaurant issue',
  payment: 'Payment',
  account: 'Account',
  app: 'App problem',
  other: 'Other',
};
const TICKET_PRIORITIES = ['low', 'normal', 'high', 'urgent'];
const TICKET_STATUSES = ['open', 'in_review', 'resolved', 'closed'];
const TICKET_STATUS_LABELS = {
  open: 'open',
  in_review: 'in review',
  resolved: 'resolved',
  closed: 'closed',
};
const SOS_STATUSES = ['open', 'acknowledged', 'resolved', 'false_alarm'];
const SOS_COOLDOWN_MS = 30 * 60 * 1000;
const SOS_WHATSAPP_ENABLED = String(process.env.SOS_WHATSAPP_ALERTS || 'true').toLowerCase() !== 'false';

// Static rider FAQ served with the overview so copy can be updated server-side.
const FAQ = [
  {
    id: 'request-expired',
    category: 'deliveries',
    question: 'Why did a delivery request disappear from my list?',
    answer: 'New delivery orders are offered to riders from the moment they are placed and stay listed until a rider accepts or the order is cancelled. Once you accept one it stays reserved for you while the kitchen prepares it and the counter dispatches it for pickup. Keep the app online to see new requests.',
  },
  {
    id: 'pickup-otp',
    category: 'pickup',
    question: 'Where do I get the pickup OTP?',
    answer: 'Counter staff see the pickup OTP on their screen once the parcel is packed. Ask them for the 4-digit code and enter it on the pickup screen. The plain code never appears in the rider app.',
  },
  {
    id: 'delivery-otp',
    category: 'delivery',
    question: 'The customer did not receive the delivery OTP.',
    answer: 'The 4-digit delivery OTP is sent to the customer on WhatsApp when you tap "Mark reached customer". If they cannot find it, tap "Resend OTP" on the delivery screen. There is a short cooldown between resends.',
  },
  {
    id: 'failed-delivery',
    category: 'delivery',
    question: 'What do I do if the delivery fails?',
    answer: 'Pick a reason on the delivery screen and submit it. If you already collected the parcel, take it back to the restaurant and tap "Mark returned to restaurant" so managers can reconcile the order.',
  },
  {
    id: 'earnings',
    category: 'earnings',
    question: 'How are my earnings calculated?',
    answer: 'Each completed delivery earns its delivery charge plus any incentive or bonus added by the restaurant. Today, weekly and monthly totals appear on the Earnings tab along with the cash and online payment split.',
  },
  {
    id: 'cash-settlement',
    category: 'earnings',
    question: 'Why is cash shown as pending settlement?',
    answer: 'Cash collected on COD orders must be handed over to the counter or manager at the end of your shift. Until that handover is recorded, the amount stays in Pending Settlements.',
  },
  {
    id: 'sos',
    category: 'safety',
    question: 'When should I use Emergency SOS?',
    answer: 'Use SOS only if you are in danger or face an emergency during a delivery. It shares your location and active trip with managers and the counter. Misuse can pause your account, so never tap it by mistake.',
  },
];

const clean = (value) => (typeof value === 'string' ? value.trim() : '');

// Active manager/owner contact shown on the rider support screen: prefer a
// manager with a phone, then any owner/manager with a phone, then any row.
const managerContact = async () => {
  const managers = await prisma.user.findMany({
    where: { role: { in: ['owner', 'manager'] }, is_active: true },
    select: { id: true, name: true, role: true, phone: true },
    orderBy: { name: 'asc' },
  });
  const withPhone = managers.filter((m) => clean(m.phone));
  const chosen = withPhone.find((m) => m.role === 'manager') || withPhone[0] || managers[0] || null;
  if (!chosen) return null;
  return {
    id: chosen.id,
    name: chosen.name || (chosen.role === 'owner' ? 'Restaurant owner' : 'Restaurant manager'),
    role: chosen.role,
    phone: clean(chosen.phone) || null,
  };
};

const notifyOwnerAndManagers = async (payload) => {
  const managers = await prisma.user.findMany({
    where: { role: { in: ['owner', 'manager'] }, is_active: true },
    select: { id: true },
  });
  if (!managers.length) return;
  await notifyMany(managers.map((u) => ({ user_id: u.id, ...payload })));
};

// Owner/manager plus the counter handover account (the active waiter with no
// tables assigned), matching the delivery notification fan-out.
const notifySupervisors = async (payload) => {
  const [managers, waiters] = await Promise.all([
    prisma.user.findMany({ where: { role: { in: ['owner', 'manager'] }, is_active: true }, select: { id: true } }),
    prisma.user.findMany({ where: { role: 'waiter', is_active: true }, select: { id: true } }),
  ]);
  const counterIds = [];
  for (const waiter of waiters) {
    const hasTables = await prisma.restaurantTable.findFirst({
      where: { waiter_id: waiter.id, is_active: true },
      select: { id: true },
    });
    if (!hasTables) counterIds.push(waiter.id);
  }
  const ids = [...new Set([...managers.map((u) => u.id), ...counterIds])];
  if (!ids.length) return;
  await notifyMany(ids.map((id) => ({ user_id: id, ...payload })));
};

const ticketOut = (row, orderNumber = null) => ({
  id: row.id,
  category: row.category,
  subject: row.subject,
  description: row.description,
  priority: row.priority,
  status: row.status,
  reply: row.reply || null,
  replied_at: row.replied_at || null,
  resolved_at: row.resolved_at || null,
  delivery_id: row.delivery_id || null,
  order_id: row.order_id || null,
  order_number: orderNumber,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

const attachOrderNumbers = async (rows) => {
  const orderIds = [...new Set(rows.map((r) => r.order_id).filter(Boolean))];
  if (!orderIds.length) return rows.map((r) => ({ ...r, order_number: null }));
  const orders = await prisma.order.findMany({
    where: { id: { in: orderIds } },
    select: { id: true, order_number: true },
  });
  const numbers = new Map(orders.map((o) => [o.id, o.order_number]));
  return rows.map((r) => ({ ...r, order_number: r.order_id ? numbers.get(r.order_id) || null : null }));
};

// ── GET /api/support/overview ─────────────────────────────────────────────
// Everything the rider Support & SOS screen needs in one call: manager
// contact, FAQ, own ticket history and any active SOS alert.
router.get('/overview', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const [manager, tickets, activeSos] = await Promise.all([
      managerContact(),
      prisma.supportTicket.findMany({
        where: { rider_id: req.user.id },
        orderBy: { created_at: 'desc' },
        take: 50,
      }),
      prisma.sosAlert.findFirst({
        where: { rider_id: req.user.id, status: { in: ['open', 'acknowledged'] } },
        orderBy: { created_at: 'desc' },
      }),
    ]);
    const withNumbers = await attachOrderNumbers(tickets);
    res.json({ success: true, data: withIds({
      manager,
      restaurant_phone: restaurant.phone || manager?.phone || null,
      faq: FAQ,
      tickets: withNumbers.map((row) => ticketOut(row, row.order_number)),
      active_sos: activeSos || null,
      open_tickets: tickets.filter((t) => ['open', 'in_review'].includes(t.status)).length,
      server_time: new Date().toISOString(),
    }) });
  } catch (err) { next(err); }
});

// ── GET /api/support/tickets ─────────────────────────────────────────────
// Riders see only their own tickets; staff see the whole queue.
router.get('/tickets', protect, async (req, res, next) => {
  try {
    const isRider = req.user.role === 'delivery';
    const isStaff = ['owner', 'manager', 'waiter'].includes(req.user.role);
    if (!isRider && !isStaff) {
      return res.status(403).json({ success: false, message: `Role '${req.user.role}' is not authorized` });
    }
    const where = isRider ? { rider_id: req.user.id } : {};
    if (req.query.status) where.status = String(req.query.status);
    if (!isRider && req.query.rider_id) where.rider_id = String(req.query.rider_id);
    const rows = await prisma.supportTicket.findMany({
      where,
      include: { rider: { select: { id: true, name: true, phone: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    const withNumbers = await attachOrderNumbers(rows);
    const data = withNumbers.map((row) => ({
      ...ticketOut(row, row.order_number),
      ...(isStaff ? { rider: row.rider || null } : {}),
    }));
    res.json({ success: true, count: data.length, data: withIds(data) });
  } catch (err) { next(err); }
});

// ── POST /api/support/tickets ────────────────────────────────────────────
// A rider opens a support ticket. Optional delivery_id links the trip (and
// derives the order) when the issue is about a specific delivery.
router.post('/tickets', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const category = clean(body.category).toLowerCase();
    if (!TICKET_CATEGORIES.includes(category)) {
      return res.status(400).json({
        success: false,
        message: `category must be one of: ${TICKET_CATEGORIES.join(', ')}`,
      });
    }
    const subject = clean(body.subject);
    if (subject.length < 3 || subject.length > 150) {
      return res.status(400).json({ success: false, message: 'Subject must be between 3 and 150 characters.' });
    }
    const description = clean(body.description);
    if (description.length < 5 || description.length > 2000) {
      return res.status(400).json({ success: false, message: 'Description must be between 5 and 2000 characters.' });
    }
    const priorityRaw = clean(body.priority).toLowerCase();
    const priority = priorityRaw || 'normal';
    if (!TICKET_PRIORITIES.includes(priority)) {
      return res.status(400).json({
        success: false,
        message: `priority must be one of: ${TICKET_PRIORITIES.join(', ')}`,
      });
    }

    let deliveryId = null;
    let orderId = null;
    let orderNumber = null;
    const deliveryIdRaw = clean(body.delivery_id);
    if (deliveryIdRaw) {
      const delivery = await prisma.delivery.findUnique({
        where: { id: deliveryIdRaw },
        select: {
          id: true, driver_id: true, order_id: true, status: true,
          order: { select: { order_number: true } },
        },
      });
      if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found.' });
      if (delivery.driver_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'You can only link a ticket to your own delivery.' });
      }
      deliveryId = delivery.id;
      orderId = delivery.order_id || null;
      orderNumber = delivery.order?.order_number || null;
    }

    const created = await prisma.supportTicket.create({
      data: {
        rider_id: req.user.id,
        delivery_id: deliveryId,
        order_id: orderId,
        category,
        subject,
        description,
        priority,
      },
    });
    const categoryLabel = TICKET_CATEGORY_LABELS[category] || category;
    await notifyOwnerAndManagers({
      type: 'support',
      title: '🎫 New Support Ticket',
      message: `${req.user.name || 'A rider'} opened a ${categoryLabel} ticket: "${subject.slice(0, 80)}".`,
      data: { event: 'support_ticket', ticket_id: created.id },
    });
    res.status(201).json({
      success: true,
      data: withId(ticketOut(created, orderNumber)),
      message: 'Support ticket submitted.',
    });
  } catch (err) { next(err); }
});

// ── PATCH /api/support/tickets/:ticketId ─────────────────────────────────
// Owner/manager replies and/or moves the ticket status; the rider is notified.
router.patch('/tickets/:ticketId', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const hasStatus = body.status !== undefined;
    const hasReply = body.reply !== undefined;
    if (!hasStatus && !hasReply) {
      return res.status(400).json({ success: false, message: 'Provide status and/or reply.' });
    }
    const existing = await prisma.supportTicket.findUnique({ where: { id: req.params.ticketId } });
    if (!existing) return res.status(404).json({ success: false, message: 'Support ticket not found.' });

    const data = {};
    if (hasStatus) {
      const status = clean(body.status).toLowerCase();
      if (!TICKET_STATUSES.includes(status)) {
        return res.status(400).json({
          success: false,
          message: `status must be one of: ${TICKET_STATUSES.join(', ')}`,
        });
      }
      data.status = status;
      if (['resolved', 'closed'].includes(status)) data.resolved_at = new Date();
      else data.resolved_at = null;
    }
    if (hasReply) {
      const reply = clean(body.reply).slice(0, 2000);
      if (!reply) return res.status(400).json({ success: false, message: 'Reply cannot be empty.' });
      data.reply = reply;
      data.replied_by = req.user.id;
      data.replied_at = new Date();
      if (!data.status && existing.status === 'open') data.status = 'in_review';
    }

    const updated = await prisma.supportTicket.update({
      where: { id: existing.id },
      data,
    });
    const statusLabel = TICKET_STATUS_LABELS[updated.status] || updated.status;
    await notify({
      user_id: existing.rider_id,
      type: 'support',
      title: '🎫 Support Ticket Updated',
      message: `Your ticket "${existing.subject.slice(0, 60)}" is now ${statusLabel}.${data.reply ? ` Reply: ${data.reply.slice(0, 120)}` : ''}`,
      data: { event: 'support_ticket', ticket_id: existing.id },
    });
    const [withNumber] = await attachOrderNumbers([updated]);
    res.json({
      success: true,
      data: withId(ticketOut(withNumber, withNumber.order_number)),
      message: 'Ticket updated.',
    });
  } catch (err) { next(err); }
});

// ── POST /api/support/sos ────────────────────────────────────────────────
// Emergency SOS: alerts owner/manager/counter (in-app + FCM + optional
// WhatsApp) and records the alert for manager acknowledgement.
router.post('/sos', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const latRaw = body.lat;
    const lngRaw = body.lng;
    const hasLat = latRaw !== undefined && latRaw !== null && latRaw !== '';
    const hasLng = lngRaw !== undefined && lngRaw !== null && lngRaw !== '';
    let lat = null;
    let lng = null;
    if (hasLat || hasLng) {
      lat = Number(latRaw);
      lng = Number(lngRaw);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return res.status(400).json({ success: false, message: 'lat and lng must both be valid coordinates.' });
      }
    }
    const address = clean(body.address).slice(0, 300) || null;
    const message = clean(body.message).slice(0, 300) || null;

    let deliveryId = clean(body.delivery_id) || null;
    let orderId = null;
    let orderNumber = null;
    if (deliveryId) {
      const delivery = await prisma.delivery.findUnique({
        where: { id: deliveryId },
        select: { id: true, driver_id: true, order_id: true, order: { select: { order_number: true } } },
      });
      if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found.' });
      if (delivery.driver_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'You can only attach your own delivery to an SOS alert.' });
      }
      deliveryId = delivery.id;
      orderId = delivery.order_id || null;
      orderNumber = delivery.order?.order_number || null;
    } else {
      const active = await prisma.delivery.findFirst({
        where: {
          driver_id: req.user.id,
          status: { in: ['assigned', 'picked_up', 'in_transit'] },
        },
        orderBy: { updatedAt: 'desc' },
        select: { id: true, order_id: true, order: { select: { order_number: true } } },
      });
      if (active) {
        deliveryId = active.id;
        orderId = active.order_id || null;
        orderNumber = active.order?.order_number || null;
      }
    }

    // Re-tapping SOS while an alert is live returns the active alert instead of
    // flooding managers with duplicates (30 minute window).
    const existing = await prisma.sosAlert.findFirst({
      where: {
        rider_id: req.user.id,
        status: { in: ['open', 'acknowledged'] },
        created_at: { gte: new Date(Date.now() - SOS_COOLDOWN_MS) },
      },
      orderBy: { created_at: 'desc' },
    });
    if (existing) {
      return res.json({
        success: true,
        already_active: true,
        data: withId(existing),
        message: 'An SOS alert is already active. Managers have been notified and are responding.',
      });
    }

    const alert = await prisma.sosAlert.create({
      data: {
        rider_id: req.user.id,
        delivery_id: deliveryId,
        order_id: orderId,
        lat,
        lng,
        address,
        message,
      },
    });

    const whereText = address
      || (lat !== null ? `${lat}, ${lng}` : 'location unavailable');
    await notifySupervisors({
      type: 'sos',
      title: '🚨 SOS ALERT — Rider Needs Help',
      message: `${req.user.name || 'A rider'}${req.user.phone ? ` (${req.user.phone})` : ''} triggered an emergency SOS${orderNumber ? ` on order #${orderNumber}` : ''}. Location: ${whereText}.${message ? ` Note: ${message}.` : ''} Respond immediately.`,
      data: { event: 'sos', sos_id: alert.id, delivery_id: deliveryId || '' },
    });

    if (SOS_WHATSAPP_ENABLED) {
      try {
        const managers = await prisma.user.findMany({
          where: { role: { in: ['owner', 'manager'] }, is_active: true, phone: { not: null } },
          select: { id: true, name: true, phone: true },
          take: 3,
        });
        for (const manager of managers) {
          if (!clean(manager.phone)) continue;
          orderBooking.sendStaffWhatsApp({
            phone: manager.phone,
            name: manager.name || '',
            text: `🚨 SOS ALERT: Rider ${req.user.name || 'Unknown'}${req.user.phone ? ` (${req.user.phone})` : ''} triggered an emergency SOS${orderNumber ? ` on order #${orderNumber}` : ''}. Location: ${whereText}.${message ? ` Note: ${message}.` : ''} Please respond immediately.`,
            source: 'sos-alert',
            facts: { event: 'sos', sos_id: alert.id, rider: req.user.name || '' },
            payload: { sos_id: alert.id, rider_id: req.user.id, delivery_id: deliveryId, order_id: orderId },
          }).catch((err) => {
            console.error('[Support] The SOS WhatsApp was not sent:', err?.message || err);
          });
        }
      } catch (err) {
        console.error('[Support] Could not send the SOS WhatsApp alerts:', err?.message || err);
      }
    }

    res.status(201).json({
      success: true,
      data: withId(alert),
      message: 'SOS alert sent. Managers and the counter have been notified with your location.',
    });
  } catch (err) { next(err); }
});

// ── GET /api/support/sos ─────────────────────────────────────────────────
// Staff queue of SOS alerts (owner/manager/waiter).
router.get('/sos', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const where = {};
    const status = clean(req.query.status);
    if (status && SOS_STATUSES.includes(status)) where.status = status;
    const rows = await prisma.sosAlert.findMany({
      where,
      include: { rider: { select: { id: true, name: true, phone: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    res.json({ success: true, count: rows.length, data: withIds(rows) });
  } catch (err) { next(err); }
});

// ── PATCH /api/support/sos/:sosId ────────────────────────────────────────
// Owner/manager acknowledges or closes an SOS alert; the rider is notified.
router.patch('/sos/:sosId', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const status = clean(req.body?.status).toLowerCase();
    if (!['acknowledged', 'resolved', 'false_alarm'].includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'status must be one of: acknowledged, resolved, false_alarm',
      });
    }
    const alert = await prisma.sosAlert.findUnique({ where: { id: req.params.sosId } });
    if (!alert) return res.status(404).json({ success: false, message: 'SOS alert not found.' });
    if (alert.status === status) {
      return res.json({ success: true, data: withId(alert), message: `SOS alert is already ${status}.` });
    }
    if (status === 'acknowledged' && alert.status !== 'open') {
      return res.status(400).json({ success: false, message: 'Only an open SOS alert can be acknowledged.' });
    }
    if (['resolved', 'false_alarm'].includes(status) && !['open', 'acknowledged'].includes(alert.status)) {
      return res.status(400).json({ success: false, message: 'This SOS alert is already closed.' });
    }

    const now = new Date();
    const note = clean(req.body?.note).slice(0, 300) || null;
    const data = { status };
    if (status === 'acknowledged') {
      data.acknowledged_by = req.user.id;
      data.acknowledged_at = now;
    } else {
      data.resolved_by = req.user.id;
      data.resolved_at = now;
      if (note) data.resolution_note = note;
    }
    const updated = await prisma.sosAlert.update({ where: { id: alert.id }, data });

    await notify({
      user_id: alert.rider_id,
      type: 'sos',
      title: status === 'acknowledged'
        ? '🚨 SOS Acknowledged'
        : (status === 'false_alarm' ? 'SOS Closed' : '✅ SOS Resolved'),
      message: status === 'acknowledged'
        ? `${req.user.name || 'A manager'} acknowledged your SOS and is responding.`
        : `${req.user.name || 'A manager'} marked your SOS as ${status === 'false_alarm' ? 'a false alarm' : 'resolved'}.${note ? ` Note: ${note}` : ''}`,
      data: { event: 'sos', sos_id: alert.id },
    });
    res.json({ success: true, data: withId(updated), message: 'SOS alert updated.' });
  } catch (err) { next(err); }
});

module.exports = router;
