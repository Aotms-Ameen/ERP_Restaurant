const express  = require('express');
const router   = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
const { notify, notifyMany } = require('../utils/notify');
const { protect, optionalProtect, authorize } = require('../middleware/auth');
const orderBooking = require('../services/orderBooking');

// Replaces the `.populate(...)` calls that used to decorate every delivery row.
const ORDER_SUMMARY = {
  select: {
    id: true, order_number: true, total: true, delivery_address: true,
    delivery_notes: true, order_type: true, status: true,
    knock_bell: true, payment_method: true, payment_status: true, created_at: true,
  },
};
const ORDER_SHORT = { select: { id: true, order_number: true, total: true, delivery_address: true } };
const DRIVER_SUMMARY = { select: { id: true, name: true, phone: true, vehicle_type: true } };
const DELIVERY_RELATIONS = { order_id: 'order', driver_id: 'driver' };

const shape = (rows) => withIds(
  (Array.isArray(rows) ? rows : [rows]).map((r) => (r ? foldRelations(r, DELIVERY_RELATIONS) : r)),
);

// Prisma rejects unknown keys, so the create body is shaped instead of spread.
const CREATE_FIELDS = [
  'driver_id', 'customer_id', 'customer_name', 'customer_email', 'phone',
  'delivery_address', 'delivery_notes', 'knock_bell', 'distance_km',
  'estimated_mins', 'current_location', 'delivery_fee', 'dispatched_by',
];
const pickCreateFields = (body = {}) => {
  const data = {};
  for (const key of CREATE_FIELDS) {
    if (body[key] !== undefined) data[key] = body[key];
  }
  return data;
};

const notifyRoles = async (roles, payload) => {
  const users = await prisma.user.findMany({
    where: { role: { in: roles }, is_active: true },
    select: { id: true },
  });
  if (!users.length) return;
  await notifyMany(users.map((u) => ({ user_id: u.id, ...payload })));
};

// GET /api/deliveries/geocode?q=ADDRESS — server-side Nominatim proxy
// Browser fetch cannot set User-Agent; server-side can, avoiding Nominatim blocks
router.get('/geocode', protect, async (req, res, next) => {
  try {
    const q = (req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, message: 'Query required' });
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1&addressdetails=0`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'BiryaniBox/1.0 (restaurant-delivery-management)',
        'Accept-Language': 'en',
        'Accept': 'application/json',
      },
    });
    if (!response.ok) return res.json({ success: true, data: [] });
    const data = await response.json();
    res.json({ success: true, data });
  } catch (err) {
    res.json({ success: true, data: [] }); // return empty instead of 500
  }
});

// GET /api/deliveries/reverse-geocode?lat=..&lng=.. — server-side Nominatim proxy
// Used by the cart's "Current Location" picker to fill a delivery address from
// GPS coordinates. optionalProtect lets guests place delivery orders too.
router.get('/reverse-geocode', optionalProtect, async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return res.status(400).json({ success: false, message: 'lat and lng are required' });
    }
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json&zoom=18&addressdetails=1`;
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'BiryaniBox/1.0 (restaurant-delivery-management)',
        'Accept-Language': 'en',
        'Accept': 'application/json',
      },
    });
    if (!response.ok) return res.json({ success: true, data: null });
    const data = await response.json();
    const addr = data?.address || {};
    const street = [addr.house_number, addr.road || addr.pedestrian].filter(Boolean).join(' ');
    const area = addr.neighbourhood || addr.suburb || addr.residential || addr.village || addr.hamlet || '';
    const city = addr.city || addr.town || addr.municipality || addr.city_district || addr.county || '';
    const address = [...new Set([street, area, city, addr.state, addr.postcode].filter(Boolean))].join(', ')
      || data?.display_name || '';
    res.json({ success: true, data: { address, display_name: data?.display_name || '', lat, lng } });
  } catch (err) {
    res.json({ success: true, data: null }); // keep the picker usable with raw coordinates
  }
});

// GET /api/deliveries/available
router.get('/available', protect, async (req, res, next) => {
  try {
    const where = { status: 'pending' };
    // Riders only see orders the manager has dispatched from the counter.
    // Mongo: rejected_by: { $nin: [userId] }
    if (req.user.role === 'delivery') {
      where.waiter_dispatched = true;
      where.NOT = { rejected_by: { has: req.user.id } };
    }
    const items = await prisma.delivery.findMany({
      where,
      include: { order: ORDER_SUMMARY },
      orderBy: { order_placed_at: 'asc' },
    });
    res.json({ success: true, count: items.length, data: shape(items) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/completed
router.get('/completed', protect, async (req, res, next) => {
  try {
    const where = { status: { in: ['delivered', 'paid'] } };
    if (req.user.role === 'delivery') where.driver_id = req.user.id;
    const items = await prisma.delivery.findMany({
      where,
      include: { order: { select: { id: true, order_number: true, total: true } }, driver: { select: { id: true, name: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: shape(items) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/my-active
router.get('/my-active', protect, async (req, res, next) => {
  try {
    const item = await prisma.delivery.findFirst({
      where: {
        driver_id: req.user.id,
        status: { in: ['assigned', 'picked_up', 'in_transit', 'delivered'] },
      },
      include: { order: ORDER_SUMMARY },
    });
    res.json({ success: true, data: item ? shape(item)[0] : null });
  } catch (err) { next(err); }
});

// GET /api/deliveries/my-skipped — deliveries this rider skipped
router.get('/my-skipped', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const items = await prisma.delivery.findMany({
      where: { rejected_by: { has: req.user.id } },
      include: { order: ORDER_SHORT },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    });
    res.json({ success: true, data: shape(items) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/stats
router.get('/stats', protect, async (req, res, next) => {
  try {
    const all = await prisma.delivery.findMany({
      where: { driver_id: req.user.id, status: { in: ['delivered', 'paid'] } },
    });
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayD = all.filter((d) => new Date(d.delivered_at || d.paid_at || d.updatedAt) >= today);
    const earnings  = all.reduce((s, d) => s + (d.delivery_fee || 0), 0);
    const todayEarn = todayD.reduce((s, d) => s + (d.delivery_fee || 0), 0);
    const skipped = await prisma.delivery.count({ where: { rejected_by: { has: req.user.id } } });
    res.json({ success: true, data: {
      total_deliveries: all.length, today_deliveries: todayD.length,
      total_earnings: earnings, today_earnings: todayEarn, total_skipped: skipped,
    }});
  } catch (err) { next(err); }
});

// GET /api/deliveries/live-locations — for owner/manager live map
router.get('/live-locations', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const active = await prisma.delivery.findMany({
      where: { status: { in: ['assigned', 'picked_up', 'in_transit'] } },
      include: { order: ORDER_SHORT, driver: DRIVER_SUMMARY },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: shape(active) });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/:id/location — rider updates location
router.patch('/:id/location', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const { lat, lng, address } = req.body;
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Not found' });
    if (delivery.driver_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'Not your delivery' });

    const latNum = Number(lat);
    const lngNum = Number(lng);
    const hasCoords = Number.isFinite(latNum) && Number.isFinite(lngNum);
    const data = {};
    if (address) data.current_location = address;
    else if (hasCoords) data.current_location = `${latNum},${lngNum}`;
    if (hasCoords) {
      data.rider_lat = latNum;
      data.rider_lng = lngNum;
      data.last_location_at = new Date();
    }

    const updated = await prisma.delivery.update({ where: { id: delivery.id }, data });
    res.json({ success: true, data: shape({ ...updated, order: delivery.order })[0] });
  } catch (err) { next(err); }
});

// GET /api/deliveries/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const item = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: {
        order: { select: { id: true, order_number: true, total: true, delivery_address: true, status: true } },
        driver: { select: { id: true, name: true, phone: true } },
      },
    });
    if (!item) return res.status(404).json({ success: false, message: 'Delivery not found' });
    res.json({ success: true, data: shape(item)[0] });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/accept
router.post('/:id/accept', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const current = await prisma.delivery.findFirst({
      where: { id: req.params.id, status: 'pending' },
      include: { order: { select: { id: true, order_number: true } } },
    });
    if (!current) return res.status(400).json({ success: false, message: 'Delivery no longer available' });
    if (!current.waiter_dispatched)
      return res.status(400).json({ success: false, message: 'Wait for the manager to dispatch this order before accepting it.' });

    // Guarded by status in the WHERE clause, so two riders racing for the same
    // delivery cannot both win — the second update matches zero rows.
    const claimed = await prisma.delivery.updateMany({
      where: { id: req.params.id, status: 'pending' },
      data: { status: 'assigned', driver_id: req.user.id, assigned_at: new Date() },
    });
    if (claimed.count === 0) return res.status(400).json({ success: false, message: 'Delivery no longer available' });

    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true } } },
    });

    await notifyRoles(['owner', 'manager'], {
      type: 'delivery', title: '🚴 Rider Accepted Delivery',
      message: `${req.user.name} accepted Order #${current.order?.order_number || ''} — rider is heading for pickup.`,
    });
    res.json({ success: true, data: shape(delivery)[0] });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/skip — rider skips + notifies owner/manager
router.post('/:id/skip', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, delivery_address: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });

    // Mongo used $addToSet; push would duplicate on a second skip, so check first.
    const alreadySkipped = delivery.rejected_by.includes(req.user.id);
    const updated = alreadySkipped
      ? delivery
      : await prisma.delivery.update({
          where: { id: delivery.id },
          data: { rejected_by: { push: req.user.id } },
          include: { order: { select: { id: true, order_number: true, delivery_address: true } } },
        });

    await notifyRoles(['owner', 'manager'], {
      type: 'delivery', title: '⚠️ Rider Skipped Order',
      message: `${req.user.name} skipped Order #${delivery.order?.order_number || '—'} — Address: ${(delivery.delivery_address || '—').slice(0, 60)}. Please assign another rider.`,
    });
    res.json({ success: true, data: shape(updated)[0], message: 'Order skipped. Managers notified.' });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/:id/dispatch
// Manager/owner/waiter dispatches a cooked delivery order at the counter. This
// happens BEFORE the rider accepts: dispatch opens the order to riders, who
// then accept it for pickup.
router.patch('/:id/dispatch', protect, authorize('waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.waiter_dispatched)
      return res.status(400).json({ success: false, message: 'This order is already dispatched.' });
    if (!['pending', 'assigned'].includes(delivery.status))
      return res.status(400).json({ success: false, message: 'This delivery can no longer be dispatched.' });
    if (delivery.order?.status !== 'completed_cooking')
      return res.status(400).json({ success: false, message: 'The kitchen must mark cooking done before this order can be dispatched.' });

    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        waiter_dispatched: true,
        dispatched_at: new Date(),
        dispatched_by: req.user.id,
      },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });

    // Also advance the linked Order status to 'dispatched' AND record who dispatched (served_by)
    if (delivery.order_id) {
      await prisma.order.update({
        where: { id: delivery.order_id },
        data: { status: 'dispatched', served_by: req.user.id },
      });
    }
    if (delivery.driver_id) {
      await notify({
        user_id: delivery.driver_id, type: 'delivery',
        title: '✅ Order Dispatched — Pick Up Now!',
        message: `Order #${delivery.order?.order_number || ''} dispatched by ${req.user.name}. Head to the restaurant for pickup!`,
      });
    } else {
      // No rider has claimed it yet — tell every rider the order is dispatched
      // so they can accept it and head to the counter.
      const riders = await prisma.user.findMany({ where: { role: 'delivery', is_active: true }, select: { id: true } });
      await notifyMany(riders.map(u => ({
        user_id: u.id, type: 'delivery',
        title: '🛵 Order Dispatched — Accept Pickup Now!',
        message: `Order #${delivery.order?.order_number || ''} is dispatched and ready at the counter. Accept it in Rider Hub to pick it up.`,
      })));
    }
    res.json({ success: true, data: shape(updated)[0], message: 'Order dispatched. Riders can now accept and pick up.' });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/:id/status
router.patch('/:id/status', protect, authorize('delivery', 'manager', 'owner', 'waiter'), async (req, res, next) => {
  try {
    const { status, current_location } = req.body;
    const VALID = ['picked_up', 'in_transit', 'delivered', 'paid', 'failed'];
    if (!VALID.includes(status))
      return res.status(400).json({ success: false, message: 'Invalid status' });

    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, total: true, payment_method: true, payment_status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Not found' });
    if (req.user.role === 'delivery' && delivery.driver_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'Not your delivery' });

    // ENFORCE DISPATCH GATE for pickup
    if (status === 'picked_up' && req.user.role === 'delivery' && !delivery.waiter_dispatched) {
      return res.status(403).json({
        success: false,
        message: 'Cannot pick up yet — waiting for waiter/manager to dispatch this order. You will receive a notification when ready.',
      });
    }

    const data = { status };
    if (current_location) data.current_location = current_location;
    if (status === 'picked_up')  data.picked_up_at  = new Date();
    if (status === 'in_transit') data.in_transit_at = new Date();
    if (status === 'delivered')  data.delivered_at  = new Date();
    if (status === 'paid')       data.paid_at       = new Date();

    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data,
      include: { order: { select: { id: true, order_number: true, total: true, delivery_fee: true, payment_method: true, payment_status: true } } },
    });

    // Sync order status so customer live tracking stays accurate
    const orderStatusMap = {
      picked_up:  'dispatched',   // rider picked up — still shows dispatched on customer side
      in_transit: 'dispatched',   // on the way — still dispatched from order perspective
      delivered:  'delivered',
      paid:       'paid',         // payment collected — order fully complete
    };
    if (orderStatusMap[status] && delivery.order_id) {
      // @updatedAt is maintained by Prisma, so the explicit touch the old code did
      // is no longer needed for the live-tracking window.
      await prisma.order.update({
        where: { id: delivery.order_id },
        data: {
          status: orderStatusMap[status],
          // Rider collected the cash — the order is settled now.
          ...(status === 'paid' ? { payment_status: 'paid' } : {}),
        },
      });
    }

    if (status === 'delivered') {
      // Notify owner, manager AND the delivery waiter.
      const orderNum = delivery.order?.order_number || delivery.order_id || 'unknown';
      const paidStatus = String(delivery.order?.payment_status || '').toLowerCase();
      const payMethod = String(delivery.order?.payment_method || '').toLowerCase();
      const isPrepaid = paidStatus === 'paid' || paidStatus === 'refunded'
        || (!['cod', 'cash'].includes(paidStatus) && payMethod !== 'cash');
      await notifyRoles(['owner', 'manager', 'waiter'], {
        type: 'delivery',
        title: isPrepaid ? '🏠 Order Delivered' : '🏠 Order Delivered — Collect Payment',
        message: isPrepaid
          ? `${req.user.name} delivered order #${orderNum} (prepaid online — no cash to collect).`
          : `${req.user.name} delivered order #${orderNum}. Please collect ₹${delivery.order?.total || delivery.delivery_fee || 0} payment from the customer.`,
      });
    }

    // ── Customer WhatsApp: order started (with rider live location) / delivered ──
    if (['picked_up', 'delivered'].includes(status) && delivery.order_id) {
      try {
        const fullOrder = await prisma.order.findUnique({
          where: { id: delivery.order_id },
          include: { items: true },
        });
        if (fullOrder && status === 'picked_up') {
          const rider = delivery.driver_id
            ? await prisma.user.findUnique({ where: { id: delivery.driver_id }, select: { name: true, phone: true } })
            : null;
          orderBooking.sendOrderStartedToCustomer({ order: fullOrder, delivery: updated, rider })
            .catch((err) => console.error('[Deliveries] The order-started WhatsApp was not sent:', err?.message || err));
        } else if (fullOrder && status === 'delivered') {
          orderBooking.sendThankYouToCustomer({ order: fullOrder })
            .catch((err) => console.error('[Deliveries] The delivery thank-you WhatsApp was not sent:', err?.message || err));
        }
      } catch (err) {
        console.error('[Deliveries] Could not load the order for the WhatsApp update:', err?.message || err);
      }
    }
    res.json({ success: true, data: shape(updated)[0] });
  } catch (err) { next(err); }
});

// GET /api/deliveries
router.get('/', protect, async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) where.status = req.query.status;
    if (req.query.driver_id) where.driver_id = req.query.driver_id;
    if (req.user.role === 'delivery' && !req.query.driver_id && req.query.status !== 'pending')
      where.driver_id = req.user.id;
    if (req.query.status === 'pending' && req.user.role === 'delivery')
      where.NOT = { rejected_by: { has: req.user.id } };
    const items = await prisma.delivery.findMany({
      where,
      include: { order: ORDER_SUMMARY, driver: DRIVER_SUMMARY },
      orderBy: { order_placed_at: 'desc' },
    });
    res.json({ success: true, count: items.length, data: shape(items) });
  } catch (err) { next(err); }
});

// POST /api/deliveries
router.post('/', protect, async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.create({
      data: {
        ...pickCreateFields(req.body),
        order_id: req.body.order_id,
        order_placed_at: new Date(),
        status: 'pending',
      },
    });
    res.status(201).json({ success: true, data: withId(delivery) });
  } catch (err) {
    // order_id is unique — Mongo raised a duplicate-key error here too, but said so
    // far less clearly than a 409.
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'A delivery already exists for this order' });
    }
    next(err);
  }
});

module.exports = router;
