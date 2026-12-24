const express  = require('express');
const crypto   = require('crypto');
const multer   = require('multer');
const router   = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
const { notify, notifyMany } = require('../utils/notify');
const { protect, optionalProtect, authorize } = require('../middleware/auth');
const orderBooking = require('../services/orderBooking');
const reviewAutomation = require('../services/reviewAutomation');
const { recordStatusChange } = require('../services/deliveryHistory');
const {
  supabase,
  isConfigured: storageReady,
  RIDER_DOCUMENT_BUCKET,
  ensureRiderDocumentBucket,
} = require('../config/supabase');
const {
  restaurant, REQUEST_TTL_SECONDS,
  haversineKm, round1, paymentSummary, parseCoord,
} = require('../utils/restaurant');

// Replaces the `.populate(...)` calls that used to decorate every delivery row.
const ORDER_SUMMARY = {
  select: {
    id: true, order_number: true, total: true, delivery_address: true,
    delivery_notes: true, order_type: true, status: true,
    knock_bell: true, payment_method: true, payment_status: true, created_at: true,
    items: { select: { name: true, quantity: true } },
  },
};
const ORDER_SHORT = { select: { id: true, order_number: true, total: true, delivery_address: true } };
const DRIVER_SUMMARY = { select: { id: true, name: true, phone: true, vehicle_type: true } };
const DELIVERY_RELATIONS = { order_id: 'order', driver_id: 'driver' };

const shape = (rows) => withIds(
  (Array.isArray(rows) ? rows : [rows]).map((r) => (r ? foldRelations(r, DELIVERY_RELATIONS) : r)),
);

// ── Step 7: pickup management helpers ─────────────────────────────────────
// Pickup/delivery OTP codes belong to the counter/customer side only. Any row
// returned to a rider goes through stripSecrets so the plain code never
// leaves the server for the delivery role.
const SECRET_FIELDS = ['pickup_otp', 'delivery_otp'];
const STAFF_ROLES = ['owner', 'manager', 'waiter'];

const stripSecrets = (row) => {
  if (!row || typeof row !== 'object') return row;
  const out = { ...row };
  for (const key of SECRET_FIELDS) delete out[key];
  return out;
};

const staffSafe = (req, row) => (STAFF_ROLES.includes(req.user?.role) ? row : stripSecrets(row));

const PICKUP_OTP_TTL_MS = Math.max(1, Number(process.env.PICKUP_OTP_TTL_MINUTES) || 720) * 60 * 1000;
const ISSUE_TYPES = ['missing_items', 'damaged_package', 'wrong_order', 'restaurant_delay', 'other'];
const ISSUE_TYPE_LABELS = {
  missing_items: 'Missing items',
  damaged_package: 'Damaged package',
  wrong_order: 'Incorrect order',
  restaurant_delay: 'Restaurant delay',
  other: 'Other',
};
const ISSUE_STATUSES = ['open', 'in_review', 'resolved', 'rejected'];

// True once the counter has dispatched the packed order to riders. The pickup
// OTP is only issued/valid after dispatch (AT Counter → Dispatch).
const pickupReady = (delivery) => !!delivery && (
  delivery.waiter_dispatched
  || String(delivery.order?.status || '') === 'dispatched'
);

// Reuse the live code; mint a new 4-digit one when missing, expired or forced.
const ensurePickupOtp = async (delivery, { force = false } = {}) => {
  const now = new Date();
  const expired = delivery.pickup_otp_expires
    ? new Date(delivery.pickup_otp_expires).getTime() <= now.getTime()
    : false;
  if (!force && delivery.pickup_otp && !expired) return delivery;
  return prisma.delivery.update({
    where: { id: delivery.id },
    data: {
      pickup_otp: String(crypto.randomInt(1000, 10000)),
      pickup_otp_expires: new Date(now.getTime() + PICKUP_OTP_TTL_MS),
      pickup_otp_verified_at: null,
    },
  });
};

const pickupOtpPayload = (delivery) => ({
  delivery_id: delivery.id,
  order_number: delivery.order?.order_number || null,
  pickup_otp: delivery.pickup_otp,
  pickup_otp_expires: delivery.pickup_otp_expires,
  pickup_otp_verified_at: delivery.pickup_otp_verified_at,
  waiter_dispatched: delivery.waiter_dispatched,
  status: delivery.status,
});

// ── Step 8: delivery management / handover helpers ────────────────────────
// The delivery OTP is shared with the customer on WhatsApp. Like the pickup
// code, the plain value never leaves the server for the delivery role
// (stripSecrets removes it from every rider response).
const DELIVERY_OTP_TTL_MS = Math.max(1, Number(process.env.DELIVERY_OTP_TTL_MINUTES) || 720) * 60 * 1000;
const DELIVERY_OTP_RESEND_MS = Math.max(0, Number(process.env.DELIVERY_OTP_RESEND_SECONDS) || 20) * 1000;
const OUT_FOR_DELIVERY = ['picked_up', 'in_transit'];
const otpResendAt = new Map();

const resendWaitSeconds = (id) => {
  const last = otpResendAt.get(id) || 0;
  const remaining = DELIVERY_OTP_RESEND_MS - (Date.now() - last);
  return remaining > 0 ? Math.ceil(remaining / 1000) : 0;
};

// Reuse the live code; mint a fresh 4-digit one when missing, expired or forced.
const ensureDeliveryOtp = async (delivery, { force = false } = {}) => {
  const now = new Date();
  const expired = delivery.delivery_otp_expires
    ? new Date(delivery.delivery_otp_expires).getTime() <= now.getTime()
    : false;
  if (!force && delivery.delivery_otp && !expired) return { row: delivery, minted: false };
  const row = await prisma.delivery.update({
    where: { id: delivery.id },
    data: {
      delivery_otp: String(crypto.randomInt(1000, 10000)),
      delivery_otp_expires: new Date(now.getTime() + DELIVERY_OTP_TTL_MS),
      delivery_otp_verified_at: null,
    },
  });
  return { row: { ...delivery, ...row }, minted: true };
};

const deliveryOtpPayload = (delivery) => ({
  delivery_id: delivery.id,
  order_number: delivery.order?.order_number || null,
  delivery_otp: delivery.delivery_otp,
  delivery_otp_expires: delivery.delivery_otp_expires,
  delivery_otp_verified_at: delivery.delivery_otp_verified_at,
  reached_customer_at: delivery.reached_customer_at || null,
  status: delivery.status,
});

const isValidHttpUrl = (value) => /^https?:\/\/\S+$/i.test(value);

// Sends the current delivery OTP to the customer on WhatsApp. Never throws: the
// route outcome carries the result so the rider sees whether it left.
const whatsappDeliveryOtp = async (deliveryRow) => {
  if (!deliveryRow?.order_id) return null;
  try {
    const fullOrder = await prisma.order.findUnique({
      where: { id: deliveryRow.order_id },
      include: { items: true },
    });
    if (!fullOrder) return null;
    return await orderBooking.sendDeliveryOtpToCustomer({ order: fullOrder, delivery: deliveryRow });
  } catch (err) {
    console.error('[Deliveries] The delivery OTP WhatsApp was not sent:', err?.message || err);
    return null;
  }
};

// Proof-of-delivery photos go to the rider documents bucket (public URLs).
const PROOF_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const uploadProof = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!PROOF_TYPES[file.mimetype]) {
      return cb(new Error('Unsupported file type. Use a JPG, PNG or WebP photo.'));
    }
    return cb(null, true);
  },
});

// Orders open to riders: a delivery order is offered in Available from the
// moment it is placed (pending) until it is claimed or cancelled. Dispatch
// (AT Counter → Dispatch) only records the counter handover and issues the
// pickup OTP — it no longer gates visibility.
const OPEN_ORDER_STATUSES = ['pending', 'start_cooking', 'completed_cooking', 'at_counter', 'dispatched'];
const OPEN_REQUEST_OR = [
  { waiter_dispatched: true },
  { order: { status: { in: OPEN_ORDER_STATUSES } } },
];

// A pending request is live while expires_at is unset (legacy rows) or in the
// future. Auto-expiry stamps expired_at so the expiry is recorded once.
const expiryFilter = (now) => ({ OR: [{ expires_at: null }, { expires_at: { gt: now } }] });

const markExpired = async (ids, now = new Date()) => {
  if (!ids.length) return 0;
  const marked = await prisma.delivery.updateMany({
    where: { id: { in: ids }, status: 'pending', expires_at: { lte: now }, expired_at: null },
    data: { expired_at: now },
  });
  for (const id of ids) {
    await recordStatusChange({
      deliveryId: id,
      previousStatus: 'pending',
      newStatus: 'pending',
      remarks: 'request expired — not accepted within the request window',
    }).catch(() => {});
  }
  return marked.count;
};

// Expiry only closes the rider broadcast window: the delivery stays pending for
// the kitchen/counter, and a later counter dispatch reopens it with a fresh TTL.
const expireStaleRequests = async (now = new Date()) => {
  const stale = await prisma.delivery.findMany({
    where: { status: 'pending', expires_at: { lte: now }, expired_at: null },
    select: { id: true },
  });
  return markExpired(stale.map((row) => row.id), now);
};

// Pending requests never expire for riders anymore. Strip any legacy countdown
// stamps so the app never renders 00:00 or drops the card when it hits zero.
const clearLegacyExpiry = async () => prisma.delivery.updateMany({
  where: {
    status: 'pending',
    OR: [{ expires_at: { not: null } }, { expired_at: { not: null } }],
  },
  data: { expires_at: null, expired_at: null },
});

// Rider position for the pickup-distance estimate: explicit query coords first,
// then the rider's last known delivery GPS ping.
const riderOrigin = async (req) => {
  const lat = parseCoord(req.query.lat, null);
  const lng = parseCoord(req.query.lng, null);
  if (lat !== null && lng !== null) return { lat, lng };
  const last = await prisma.delivery.findFirst({
    where: { driver_id: req.user.id, rider_lat: { not: null }, rider_lng: { not: null } },
    orderBy: { last_location_at: 'desc' },
    select: { rider_lat: true, rider_lng: true },
  });
  return last ? { lat: last.rider_lat, lng: last.rider_lng } : null;
};

// Adds the request-card fields the rider app renders: restaurant pickup info,
// pickup/delivery distances, ETA, payment summary and the expiry countdown.
// Rider payloads pass showExpiry: false — open requests have no countdown.
const decorate = (row, { now = new Date(), origin = null, showExpiry = true } = {}) => {
  if (!row || typeof row !== 'object') return row;
  const order = row.order || row.order_id || null;
  const rawKm = row.distance_km;
  const deliveryKm = rawKm !== null && rawKm !== undefined && Number.isFinite(Number(rawKm))
    ? Number(rawKm)
    : null;
  const pickupKm = origin ? round1(haversineKm(origin.lat, origin.lng, restaurant.lat, restaurant.lng)) : null;
  const etaMins = Number.isFinite(Number(row.estimated_mins)) && Number(row.estimated_mins) > 0
    ? Math.round(Number(row.estimated_mins))
    : (deliveryKm !== null ? Math.max(1, Math.ceil(deliveryKm * 3 + 8)) : null);
  const expiresAt = showExpiry && row.expires_at ? new Date(row.expires_at) : null;
  const secondsToExpiry = expiresAt
    ? Math.max(0, Math.ceil((expiresAt.getTime() - now.getTime()) / 1000))
    : null;
  return {
    ...stripSecrets(row),
    restaurant,
    pickup_distance_km: pickupKm,
    delivery_distance_km: deliveryKm,
    eta_mins: etaMins,
    payment: paymentSummary(order),
    seconds_to_expiry: secondsToExpiry,
  };
};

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

// The counter handover account is the active waiter with no tables assigned.
const findCounterIds = async () => {
  const waiters = await prisma.user.findMany({ where: { role: 'waiter', is_active: true }, select: { id: true } });
  const ids = [];
  for (const waiter of waiters) {
    const hasTables = await prisma.restaurantTable.findFirst({
      where: { waiter_id: waiter.id, is_active: true },
      select: { id: true },
    });
    if (!hasTables) ids.push(waiter.id);
  }
  return ids;
};

const notifyManagersAndCounter = async (payload) => {
  const [managers, counterIds] = await Promise.all([
    prisma.user.findMany({ where: { role: { in: ['owner', 'manager'] }, is_active: true }, select: { id: true } }),
    findCounterIds(),
  ]);
  const ids = [...new Set([...managers.map((u) => u.id), ...counterIds])];
  if (!ids.length) return;
  await notifyMany(ids.map((id) => ({ user_id: id, ...payload })));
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
        'User-Agent': 'AOTMS-ERP/1.0 (restaurant-delivery-management)',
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
        'User-Agent': 'AOTMS-ERP/1.0 (restaurant-delivery-management)',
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
    const now = new Date();
    const isRider = req.user.role === 'delivery';

    const where = { status: 'pending' };
    if (isRider) {
      // Riders see every open delivery order from placement until it is
      // claimed or cancelled — no expiry window and no dispatch gate. Legacy
      // countdown stamps are cleared so cards stay put and show no timer.
      await clearLegacyExpiry();
      // Mongo: rejected_by: { $nin: [userId] }
      where.NOT = { rejected_by: { has: req.user.id } };
      where.OR = OPEN_REQUEST_OR;
    } else {
      // Staff listings keep the legacy expiry filters.
      await expireStaleRequests(now);
      where.expired_at = null;
      where.AND = [expiryFilter(now)];
    }
    const items = await prisma.delivery.findMany({
      where,
      include: { order: ORDER_SUMMARY },
      orderBy: { order_placed_at: 'asc' },
    });
    const origin = isRider ? await riderOrigin(req) : null;
    const data = shape(items).map((row) => decorate(row, { now, origin, showExpiry: !isRider }));
    res.json({
      success: true,
      count: data.length,
      data,
      restaurant,
      server_time: now.toISOString(),
      request_ttl_seconds: REQUEST_TTL_SECONDS,
    });
  } catch (err) { next(err); }
});

// GET /api/deliveries/completed
router.get('/completed', protect, async (req, res, next) => {
  try {
    const now = new Date();
    const where = { status: { in: ['delivered', 'paid'] } };
    if (req.user.role === 'delivery') where.driver_id = req.user.id;
    const items = await prisma.delivery.findMany({
      where,
      include: { order: { select: { id: true, order_number: true, total: true, status: true } }, driver: { select: { id: true, name: true } } },
      orderBy: { updatedAt: 'desc' },
    });
    res.json({ success: true, data: shape(items).map((row) => decorate(row, { now, showExpiry: false })) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/my-active
router.get('/my-active', protect, async (req, res, next) => {
  try {
    const now = new Date();
    const item = await prisma.delivery.findFirst({
      where: {
        driver_id: req.user.id,
        status: { in: ['assigned', 'picked_up', 'in_transit', 'delivered'] },
      },
      include: { order: ORDER_SUMMARY },
      // Always the trip the rider touched last: accepting and every step along
      // the way bumps updatedAt, so the current delivery never gets replaced
      // by an older row.
      orderBy: { updatedAt: 'desc' },
    });
    if (!item) return res.json({ success: true, data: null });
    const origin = await riderOrigin(req);
    res.json({ success: true, data: decorate(shape(item)[0], { now, origin, showExpiry: false }) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/my-skipped — deliveries this rider skipped, with reason
router.get('/my-skipped', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const now = new Date();
    const items = await prisma.delivery.findMany({
      where: { rejected_by: { has: req.user.id } },
      include: { order: ORDER_SHORT },
      orderBy: { updatedAt: 'desc' },
      take: 30,
    });
    const skips = items.length
      ? await prisma.deliverySkip.findMany({
          where: { rider_id: req.user.id, delivery_id: { in: items.map((d) => d.id) } },
          select: { delivery_id: true, reason: true, created_at: true },
        })
      : [];
    const skipByDelivery = new Map(skips.map((s) => [s.delivery_id, s]));
    const origin = await riderOrigin(req);
    const data = shape(items).map((row) => {
      const skip = skipByDelivery.get(row.id);
      return decorate(
        { ...row, skip_reason: skip?.reason || null, skipped_at: skip?.created_at || row.updatedAt },
        { now, origin },
      );
    });
    res.json({ success: true, data });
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

// ── Step 9: earnings breakdown helpers ────────────────────────────────────
const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const dayKey = (date) => {
  const d = new Date(date);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const completedAtOf = (delivery) => new Date(delivery.delivered_at || delivery.paid_at || delivery.updatedAt);
const isCashOrder = (order) => paymentSummary(order).is_cod;
const deliveryEarning = (delivery) => money(
  (Number(delivery.delivery_fee) || 0) + (Number(delivery.incentive) || 0) + (Number(delivery.bonus) || 0),
);

const emptyEarningBucket = () => ({
  deliveries: 0,
  delivery_charges: 0,
  incentives: 0,
  bonuses: 0,
  total_earnings: 0,
  cash_collected: 0,
  online_payments: 0,
  distance_km: 0,
});

const addToEarningBucket = (bucket, delivery) => {
  const order = delivery.order || {};
  const cash = isCashOrder(order);
  const amount = Number(order.total) || 0;
  bucket.deliveries += 1;
  bucket.delivery_charges = money(bucket.delivery_charges + (Number(delivery.delivery_fee) || 0));
  bucket.incentives = money(bucket.incentives + (Number(delivery.incentive) || 0));
  bucket.bonuses = money(bucket.bonuses + (Number(delivery.bonus) || 0));
  bucket.total_earnings = money(bucket.total_earnings + deliveryEarning(delivery));
  if (cash) bucket.cash_collected = money(bucket.cash_collected + amount);
  else bucket.online_payments = money(bucket.online_payments + amount);
  bucket.distance_km = round1((Number(bucket.distance_km) || 0) + (Number(delivery.distance_km) || 0));
  return bucket;
};

// Latest cash handover row per delivery; verified beats pending beats mismatch.
const mapSettlements = (reconciliations) => {
  const rank = { mismatch: 1, pending: 2, verified: 3 };
  const map = new Map();
  for (const row of reconciliations) {
    for (const deliveryId of row.delivery_ids || []) {
      const prev = map.get(deliveryId);
      if (!prev || (rank[row.verification_status] || 0) > (rank[prev.verification_status] || 0)) {
        map.set(deliveryId, row);
      }
    }
  }
  return map;
};

const settlementStatusOf = (delivery, order, settlementMap) => {
  if (!isCashOrder(order)) return 'online';
  const row = settlementMap.get(delivery.id);
  if (!row) return 'pending';
  if (row.verification_status === 'verified') return 'settled';
  return row.verification_status === 'mismatch' ? 'mismatch' : 'pending';
};

// GET /api/deliveries/earnings — the rider's own earnings dashboard (Step 9).
// A rider only ever sees their own rows: the query is pinned to req.user.id.
router.get('/earnings', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const riderId = req.user.id;
    const now = new Date();
    const today = startOfDay(now);
    const weekStart = new Date(today); weekStart.setDate(weekStart.getDate() - 6);
    const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);

    const [completed, reconciliations, submittedAgg] = await Promise.all([
      prisma.delivery.findMany({
        where: { driver_id: riderId, status: { in: ['delivered', 'paid'] } },
        include: {
          order: {
            select: { id: true, order_number: true, total: true, payment_method: true, payment_status: true },
          },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.cashReconciliation.findMany({
        where: { rider_id: riderId },
        orderBy: { created_at: 'desc' },
        take: 50,
      }),
      prisma.cashReconciliation.aggregate({
        where: { rider_id: riderId },
        _sum: { submitted_amount: true },
      }),
    ]);

    const settlementMap = mapSettlements(reconciliations);
    const bucketFor = (from) => {
      const bucket = emptyEarningBucket();
      for (const delivery of completed) {
        if (from && completedAtOf(delivery) < from) continue;
        addToEarningBucket(bucket, delivery);
      }
      return bucket;
    };

    const todayBucket = bucketFor(today);
    const weekBucket = bucketFor(weekStart);
    const monthBucket = bucketFor(monthStart);
    const allBucket = bucketFor(null);

    // Last 7 days (oldest -> newest) for the weekly earnings chart.
    const dailyMap = new Map();
    for (let i = 6; i >= 0; i -= 1) {
      const dayDate = new Date(today); dayDate.setDate(dayDate.getDate() - i);
      dailyMap.set(dayKey(dayDate), {
        date: dayKey(dayDate),
        deliveries: 0,
        earnings: 0,
        delivery_charges: 0,
        incentives: 0,
        bonuses: 0,
        cash_collected: 0,
        online_payments: 0,
      });
    }
    for (const delivery of completed) {
      const entry = dailyMap.get(dayKey(completedAtOf(delivery)));
      if (!entry) continue;
      const order = delivery.order || {};
      entry.deliveries += 1;
      entry.earnings = money(entry.earnings + deliveryEarning(delivery));
      entry.delivery_charges = money(entry.delivery_charges + (Number(delivery.delivery_fee) || 0));
      entry.incentives = money(entry.incentives + (Number(delivery.incentive) || 0));
      entry.bonuses = money(entry.bonuses + (Number(delivery.bonus) || 0));
      if (isCashOrder(order)) entry.cash_collected = money(entry.cash_collected + (Number(order.total) || 0));
      else entry.online_payments = money(entry.online_payments + (Number(order.total) || 0));
    }

    const submitted = money(submittedAgg?._sum?.submitted_amount || 0);
    const pendingAmount = Math.max(0, money(allBucket.cash_collected - submitted));
    const limitRaw = Number(req.query.limit);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(200, Math.round(limitRaw)) : 50;

    const paymentHistory = completed.slice(0, limit).map((delivery) => {
      const order = delivery.order || {};
      return {
        delivery_id: delivery.id,
        order_id: delivery.order_id,
        order_number: order.order_number || null,
        delivered_at: delivery.delivered_at,
        paid_at: delivery.paid_at,
        completed_at: completedAtOf(delivery),
        payment_method: String(order.payment_method || 'cash').toLowerCase(),
        payment_status: String(order.payment_status || '').toLowerCase(),
        is_cash: isCashOrder(order),
        order_total: money(order.total),
        delivery_fee: money(delivery.delivery_fee),
        incentive: money(delivery.incentive),
        bonus: money(delivery.bonus),
        total_earning: deliveryEarning(delivery),
        settlement_status: settlementStatusOf(delivery, order, settlementMap),
      };
    });

    res.json({ success: true, data: withIds({
      rider_id: riderId,
      currency: 'INR',
      generated_at: now.toISOString(),
      today: todayBucket,
      week: weekBucket,
      month: monthBucket,
      all: allBucket,
      settlement: {
        cash_collected: allBucket.cash_collected,
        submitted_amount: submitted,
        pending_amount: pendingAmount,
        last_settlement_at: reconciliations[0]?.reconciled_at || reconciliations[0]?.created_at || null,
        history: reconciliations,
      },
      daily: [...dailyMap.values()],
      payment_history: paymentHistory,
    }) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/earnings/report — manager/owner financial report by rider.
router.get('/earnings/report', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const periodRaw = String(req.query.period || 'today').toLowerCase();
    const period = ['today', 'week', 'month', 'all'].includes(periodRaw) ? periodRaw : 'today';
    const now = new Date();
    const today = startOfDay(now);
    let from = today;
    if (period === 'week') { from = new Date(today); from.setDate(from.getDate() - 6); }
    if (period === 'month') { from = new Date(today); from.setDate(from.getDate() - 29); }
    if (period === 'all') from = null;

    const where = { driver_id: { not: null }, status: { in: ['delivered', 'paid'] } };
    if (from) {
      where.OR = [
        { delivered_at: { gte: from } },
        { delivered_at: null, paid_at: { gte: from } },
        { delivered_at: null, paid_at: null, updatedAt: { gte: from } },
      ];
    }

    const [completed, submittedRows] = await Promise.all([
      prisma.delivery.findMany({
        where,
        include: {
          order: { select: { id: true, order_number: true, total: true, payment_method: true, payment_status: true } },
          driver: { select: { id: true, name: true, phone: true } },
        },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.cashReconciliation.groupBy({
        by: ['rider_id'],
        _sum: { submitted_amount: true },
      }),
    ]);

    const submittedByRider = new Map(
      submittedRows.map((row) => [row.rider_id, money(row._sum?.submitted_amount || 0)]),
    );
    const buckets = new Map();
    for (const delivery of completed) {
      if (from && completedAtOf(delivery) < from) continue;
      const riderId = delivery.driver_id;
      if (!riderId) continue;
      if (!buckets.has(riderId)) {
        buckets.set(riderId, {
          rider_id: riderId,
          name: delivery.driver?.name || 'Rider',
          phone: delivery.driver?.phone || null,
          ...emptyEarningBucket(),
        });
      }
      addToEarningBucket(buckets.get(riderId), delivery);
    }

    // Pending settlement is all-time cash collected minus submitted handovers.
    const riderIds = [...buckets.keys()];
    const allTimeCash = new Map();
    if (riderIds.length) {
      const allCompleted = await prisma.delivery.findMany({
        where: { driver_id: { in: riderIds }, status: { in: ['delivered', 'paid'] } },
        select: {
          driver_id: true,
          order: { select: { total: true, payment_method: true, payment_status: true } },
        },
      });
      for (const delivery of allCompleted) {
        if (!isCashOrder(delivery.order)) continue;
        const riderId = delivery.driver_id;
        allTimeCash.set(riderId, money((allTimeCash.get(riderId) || 0) + (Number(delivery.order?.total) || 0)));
      }
    }

    const totals = emptyEarningBucket();
    const riders = [...buckets.values()].map((row) => {
      for (const key of Object.keys(totals)) {
        if (key === 'deliveries') totals.deliveries += row.deliveries;
        else totals[key] = money(totals[key] + (Number(row[key]) || 0));
      }
      const pending = Math.max(0, money((allTimeCash.get(row.rider_id) || 0) - (submittedByRider.get(row.rider_id) || 0)));
      return { ...row, submitted_amount: submittedByRider.get(row.rider_id) || 0, pending_settlement: pending };
    }).sort((a, b) => b.total_earnings - a.total_earnings);

    res.json({ success: true, data: withIds({
      period,
      from: from ? from.toISOString() : null,
      generated_at: now.toISOString(),
      totals,
      riders,
    }) });
  } catch (err) { next(err); }
});

// ── Step 10: rider performance metrics ──────────────────────────────────────
const PERF_DELIVERY_SELECT = {
  driver_id: true,
  status: true,
  picked_up_at: true,
  delivered_at: true,
  paid_at: true,
  updatedAt: true,
  distance_km: true,
};

const emptyPerfBucket = () => ({ completed: 0, failed: 0, average_delivery_time_mins: 0, _time_sum: 0, _time_count: 0 });

const deliveryMinutes = (delivery) => {
  const end = delivery.delivered_at || delivery.paid_at;
  if (!end || !delivery.picked_up_at) return null;
  const ms = new Date(end).getTime() - new Date(delivery.picked_up_at).getTime();
  return Number.isFinite(ms) && ms >= 0 ? ms / 60000 : null;
};

const addToPerfBucket = (bucket, delivery) => {
  if (delivery.status === 'failed') {
    bucket.failed += 1;
    return;
  }
  bucket.completed += 1;
  const mins = deliveryMinutes(delivery);
  if (mins !== null) {
    bucket._time_sum += mins;
    bucket._time_count += 1;
  }
};

const finishPerfBucket = (bucket) => ({
  completed: bucket.completed,
  failed: bucket.failed,
  average_delivery_time_mins: bucket._time_count
    ? round1(bucket._time_sum / bucket._time_count)
    : 0,
});

const buildPerfBuckets = (deliveries, now) => {
  const today = startOfDay(now);
  const weekStart = new Date(today); weekStart.setDate(weekStart.getDate() - 6);
  const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);
  const buckets = { today: emptyPerfBucket(), week: emptyPerfBucket(), month: emptyPerfBucket(), all: emptyPerfBucket() };
  for (const delivery of deliveries) {
    const at = delivery.status === 'failed'
      ? new Date(delivery.updatedAt)
      : completedAtOf(delivery);
    for (const [key, from] of [['today', today], ['week', weekStart], ['month', monthStart], ['all', null]]) {
      if (from && at < from) continue;
      addToPerfBucket(buckets[key], delivery);
    }
  }
  return {
    today: finishPerfBucket(buckets.today),
    week: finishPerfBucket(buckets.week),
    month: finishPerfBucket(buckets.month),
    all: finishPerfBucket(buckets.all),
  };
};

const shiftMetrics = (shift, now) => {
  const start = shift.check_in || shift.created_at;
  const active = shift.status === 'active';
  const total = active
    ? Math.max(0, Math.round((now.getTime() - new Date(start).getTime()) / 60000))
    : Number(shift.duration_minutes) || 0;
  let breakMins = Number(shift.break_minutes) || 0;
  if (shift.break_started_at) {
    breakMins += Math.max(0, Math.round((now.getTime() - new Date(shift.break_started_at).getTime()) / 60000));
  }
  return { start, total, breakMins, working: Math.max(0, total - breakMins) };
};

const attendanceFor = (shifts, now) => {
  const today = startOfDay(now);
  const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);
  const days = new Set();
  let shiftsCount = 0;
  let workingMinutes = 0;
  let breakMinutes = 0;
  for (const shift of shifts) {
    const metrics = shiftMetrics(shift, now);
    const at = new Date(metrics.start);
    if (at < monthStart) continue;
    shiftsCount += 1;
    days.add(dayKey(at));
    workingMinutes += metrics.working;
    breakMinutes += metrics.breakMins;
  }
  return {
    shifts_last_30_days: shiftsCount,
    days_worked_last_30_days: days.size,
    working_minutes_last_30_days: workingMinutes,
    break_minutes_last_30_days: breakMinutes,
    attendance_rate: round1((days.size / 30) * 100),
  };
};

// GET /api/deliveries/performance — rider's own performance dashboard
router.get('/performance', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const riderId = req.user.id;
    const now = new Date();
    const today = startOfDay(now);
    const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);

    const [rider, deliveries, rejected, shifts] = await Promise.all([
      prisma.user.findUnique({
        where: { id: riderId },
        select: { id: true, name: true, driver_rating: true, delivery_count: true },
      }),
      prisma.delivery.findMany({
        where: { driver_id: riderId },
        select: PERF_DELIVERY_SELECT,
      }),
      prisma.deliverySkip.count({ where: { rider_id: riderId } }),
      prisma.shiftLog.findMany({
        where: {
          user_id: riderId,
          OR: [{ check_in: { gte: monthStart } }, { check_in: null, created_at: { gte: monthStart } }],
        },
      }),
    ]);

    const buckets = buildPerfBuckets(deliveries, now);
    const accepted = deliveries.length;
    const resolved = accepted + rejected;
    const acceptanceRate = resolved ? round1((accepted / resolved) * 100) : 0;

    res.json({ success: true, data: withIds({
      rider_id: riderId,
      generated_at: now.toISOString(),
      ...buckets,
      accepted_requests: accepted,
      rejected_requests: rejected,
      acceptance_rate: acceptanceRate,
      completed_deliveries: buckets.all.completed,
      failed_deliveries: buckets.all.failed,
      average_delivery_time_mins: buckets.all.average_delivery_time_mins,
      customer_rating: rider?.driver_rating ?? null,
      attendance: attendanceFor(shifts, now),
    }) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/performance/report — staff view of every rider
router.get('/performance/report', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const now = new Date();
    const today = startOfDay(now);
    const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);

    const riders = await prisma.user.findMany({
      where: { role: 'delivery' },
      select: { id: true, name: true, phone: true, driver_rating: true, delivery_count: true, is_active: true },
      orderBy: { name: 'asc' },
    });
    const riderIds = riders.map((r) => r.id);
    if (!riderIds.length) {
      return res.json({ success: true, data: withIds({ generated_at: now.toISOString(), riders: [] }) });
    }

    const [deliveries, skips, shifts] = await Promise.all([
      prisma.delivery.findMany({
        where: { driver_id: { in: riderIds } },
        select: { ...PERF_DELIVERY_SELECT, driver_id: true },
      }),
      prisma.deliverySkip.groupBy({
        by: ['rider_id'],
        where: { rider_id: { in: riderIds } },
        _count: { _all: true },
      }),
      prisma.shiftLog.findMany({
        where: {
          user_id: { in: riderIds },
          OR: [{ check_in: { gte: monthStart } }, { check_in: null, created_at: { gte: monthStart } }],
        },
      }),
    ]);

    const byRider = new Map();
    for (const delivery of deliveries) {
      if (!delivery.driver_id) continue;
      if (!byRider.has(delivery.driver_id)) byRider.set(delivery.driver_id, []);
      byRider.get(delivery.driver_id).push(delivery);
    }
    const skipsByRider = new Map(skips.map((row) => [row.rider_id, row._count?._all || 0]));
    const shiftsByRider = new Map();
    for (const shift of shifts) {
      if (!shiftsByRider.has(shift.user_id)) shiftsByRider.set(shift.user_id, []);
      shiftsByRider.get(shift.user_id).push(shift);
    }

    const rows = riders.map((rider) => {
      const own = byRider.get(rider.id) || [];
      const buckets = buildPerfBuckets(own, now);
      const rejected = skipsByRider.get(rider.id) || 0;
      const accepted = own.length;
      const resolved = accepted + rejected;
      return {
        rider_id: rider.id,
        name: rider.name || 'Rider',
        phone: rider.phone || null,
        is_active: rider.is_active,
        completed_deliveries: buckets.all.completed,
        failed_deliveries: buckets.all.failed,
        today_completed: buckets.today.completed,
        average_delivery_time_mins: buckets.all.average_delivery_time_mins,
        accepted_requests: accepted,
        rejected_requests: rejected,
        acceptance_rate: resolved ? round1((accepted / resolved) * 100) : 0,
        customer_rating: rider.driver_rating ?? null,
        attendance: attendanceFor(shiftsByRider.get(rider.id) || [], now),
      };
    }).sort((a, b) => b.completed_deliveries - a.completed_deliveries);

    res.json({ success: true, data: withIds({
      generated_at: now.toISOString(),
      riders: rows,
    }) });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/:id/earnings — owner/manager sets incentive/bonus on a
// completed delivery (audit-logged in status history, rider notified).
router.patch('/:id/earnings', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const hasIncentive = req.body?.incentive !== undefined;
    const hasBonus = req.body?.bonus !== undefined;
    if (!hasIncentive && !hasBonus) {
      return res.status(400).json({ success: false, message: 'Provide incentive and/or bonus.' });
    }
    const parseAmount = (value, label) => {
      const num = Number(value);
      if (!Number.isFinite(num) || num < 0 || num > 10000) {
        return { error: `${label} must be a number between 0 and 10000.` };
      }
      return { value: money(num) };
    };
    const data = {};
    if (hasIncentive) {
      const parsed = parseAmount(req.body.incentive, 'incentive');
      if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
      data.incentive = parsed.value;
    }
    if (hasBonus) {
      const parsed = parseAmount(req.body.bonus, 'bonus');
      if (parsed.error) return res.status(400).json({ success: false, message: parsed.error });
      data.bonus = parsed.value;
    }

    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, total: true, delivery_fee: true, payment_method: true, payment_status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (!['delivered', 'paid'].includes(delivery.status)) {
      return res.status(400).json({
        success: false,
        message: 'Incentives and bonuses can only be adjusted on completed deliveries.',
      });
    }

    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data,
      include: { order: { select: { id: true, order_number: true, total: true, delivery_fee: true, payment_method: true, payment_status: true } } },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      riderId: delivery.driver_id || null,
      remarks: `earnings adjusted by ${req.user.name || req.user.role}: incentive ${updated.incentive}, bonus ${updated.bonus}`,
    });
    if (delivery.driver_id) {
      await notify({
        user_id: delivery.driver_id,
        type: 'earnings',
        title: '💰 Earnings Updated',
        message: `Your earnings for order #${delivery.order?.order_number || delivery.order_id} were updated. Incentive ₹${updated.incentive}, bonus ₹${updated.bonus}.`,
      });
    }
    res.json({
      success: true,
      data: staffSafe(req, decorate(shape(updated)[0])),
      message: 'Earnings updated.',
    });
  } catch (err) { next(err); }
});

// GET /api/deliveries/dashboard-summary — everything the rider home screen needs
// in one call: profile + availability, active delivery, available requests,
// today/week/month earnings and distance, unread notification count.
router.get('/dashboard-summary', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const riderId = req.user.id;
    const now = new Date();
    const today = new Date(now); today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today); weekStart.setDate(weekStart.getDate() - 6);
    const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);

    const [rider, active, completed, skipped, availableCount, unreadCount] = await Promise.all([
      prisma.user.findUnique({
        where: { id: riderId },
        select: {
          id: true, name: true, email: true, phone: true, avatar_url: true,
          role: true, vehicle_type: true, driver_rating: true, delivery_count: true,
          is_active: true, is_approved: true, riderProfile: true,
        },
      }),
      prisma.delivery.findFirst({
        where: { driver_id: riderId, status: { in: ['assigned', 'picked_up', 'in_transit', 'delivered'] } },
        include: { order: ORDER_SUMMARY },
        orderBy: { updatedAt: 'desc' },
      }),
      prisma.delivery.findMany({
        where: { driver_id: riderId, status: { in: ['delivered', 'paid'] } },
        select: { delivery_fee: true, incentive: true, distance_km: true, delivered_at: true, paid_at: true, updatedAt: true },
      }),
      prisma.delivery.count({ where: { rejected_by: { has: riderId } } }),
      prisma.delivery.count({
        where: {
          status: 'pending',
          NOT: { rejected_by: { has: riderId } },
          OR: OPEN_REQUEST_OR,
        },
      }),
      prisma.notification.count({ where: { user_id: riderId, is_read: false } }),
    ]);
    if (!rider) return res.status(404).json({ success: false, message: 'User not found' });

    const completedAt = (d) => new Date(d.delivered_at || d.paid_at || d.updatedAt);
    const inRange = (from) => completed.filter((d) => completedAt(d) >= from);
    const total = (rows, key) => rows.reduce((sum, r) => sum + (Number(r[key]) || 0), 0);
    const earned = (rows) => total(rows, 'delivery_fee') + total(rows, 'incentive');
    const distance = (rows) => Math.round(total(rows, 'distance_km') * 10) / 10;
    const bucket = (rows) => ({ deliveries: rows.length, earnings: earned(rows), distance_km: distance(rows) });

    const day = inRange(today);
    const week = inRange(weekStart);
    const month = inRange(monthStart);
    const profile = rider.riderProfile;
    const { riderProfile, ...riderInfo } = rider;

    res.json({ success: true, data: withIds({
      rider: {
        ...riderInfo,
        is_online: profile?.is_online || false,
        profile_status: profile?.status || (rider.is_approved ? 'approved' : 'pending'),
        total_distance_km: profile?.total_distance_km || 0,
      },
      active_delivery: active ? stripSecrets(shape(active)[0]) : null,
      available_count: availableCount,
      unread_notifications: unreadCount,
      today: bucket(day),
      week: bucket(week),
      month: bucket(month),
      totals: { deliveries: completed.length, earnings: earned(completed), distance_km: distance(completed), skipped },
      server_time: now.toISOString(),
    }) });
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

// GET /api/deliveries/issues — staff queue of rider-reported problems
router.get('/issues', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const where = {};
    if (req.query.status) where.status = String(req.query.status);
    if (req.query.delivery_id) where.delivery_id = String(req.query.delivery_id);
    const rows = await prisma.deliveryIssue.findMany({
      where,
      include: {
        rider: { select: { id: true, name: true, phone: true } },
        delivery: {
          select: {
            id: true, status: true,
            order: { select: { id: true, order_number: true } },
          },
        },
      },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    res.json({ success: true, count: rows.length, data: withIds(rows) });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/issues/:issueId — manager/owner triages an issue
router.patch('/issues/:issueId', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const status = String(req.body?.status || '').trim();
    if (!ISSUE_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `status must be one of: ${ISSUE_STATUSES.join(', ')}`,
      });
    }
    const existing = await prisma.deliveryIssue.findUnique({
      where: { id: req.params.issueId },
      select: { id: true },
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Issue not found' });
    const updated = await prisma.deliveryIssue.update({
      where: { id: existing.id },
      data: { status },
      include: { rider: { select: { id: true, name: true } } },
    });
    res.json({ success: true, data: withId(updated) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/:id/pickup-otp — the code shown on the counter screen.
// Staff-only: the rider app never receives the plain code.
router.get('/:id/pickup-otp', protect, authorize('waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.pickup_otp_verified_at) {
      return res.json({ success: true, data: pickupOtpPayload(delivery) });
    }
    if (['picked_up', 'in_transit', 'delivered', 'paid', 'failed'].includes(delivery.status)) {
      return res.status(400).json({ success: false, message: 'This delivery has already been picked up.' });
    }
    if (!pickupReady(delivery)) {
      return res.status(400).json({
        success: false,
        message: 'The counter must dispatch the packed order before the pickup OTP is shown.',
      });
    }
    const withOtp = await ensurePickupOtp(delivery);
    res.json({ success: true, data: pickupOtpPayload({ ...delivery, ...withOtp, order: delivery.order }) });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/pickup-otp/regenerate — counter issues a fresh code
router.post('/:id/pickup-otp/regenerate', protect, authorize('waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.pickup_otp_verified_at) {
      return res.status(400).json({ success: false, message: 'The pickup OTP has already been verified.' });
    }
    if (['picked_up', 'in_transit', 'delivered', 'paid', 'failed'].includes(delivery.status)) {
      return res.status(400).json({ success: false, message: 'This delivery has already been picked up.' });
    }
    if (!pickupReady(delivery)) {
      return res.status(400).json({
        success: false,
        message: 'The counter must dispatch the packed order before the pickup OTP is shown.',
      });
    }
    const withOtp = await ensurePickupOtp(delivery, { force: true });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      remarks: `pickup OTP regenerated by ${req.user.name || req.user.role}`,
    });
    res.json({
      success: true,
      data: pickupOtpPayload({ ...delivery, ...withOtp, order: delivery.order }),
      message: 'A new pickup OTP has been generated.',
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/pickup-otp/verify — rider enters the counter code
router.post('/:id/pickup-otp/verify', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const now = new Date();
    const code = String(req.body?.pickup_otp ?? '').trim();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Enter the pickup OTP shown by counter staff.' });
    }
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (delivery.pickup_otp_verified_at) {
      return res.json({ success: true, data: decorate(shape(delivery)[0], { now }), message: 'Pickup OTP already verified.' });
    }
    if (delivery.status !== 'assigned') {
      return res.status(400).json({ success: false, message: 'This delivery is not waiting for pickup.' });
    }
    if (!pickupReady(delivery)) {
      return res.status(403).json({
        success: false,
        message: 'The counter has not dispatched this order yet. Wait for the counter to dispatch it, then enter the pickup OTP.',
      });
    }
    if (!delivery.pickup_otp) {
      return res.status(400).json({
        success: false,
        message: 'No pickup OTP has been issued yet. Ask counter staff to show the pickup OTP on their screen.',
      });
    }
    if (delivery.pickup_otp_expires && new Date(delivery.pickup_otp_expires).getTime() <= now.getTime()) {
      return res.status(400).json({
        success: false,
        message: 'This pickup OTP has expired. Ask counter staff to generate a new one.',
        code: 'pickup_otp_expired',
      });
    }
    if (code !== delivery.pickup_otp) {
      return res.status(400).json({
        success: false,
        message: 'Incorrect pickup OTP. Please check the code shown by counter staff.',
        code: 'invalid_pickup_otp',
      });
    }
    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: { pickup_otp_verified_at: now },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: 'assigned',
      newStatus: 'assigned',
      riderId: req.user.id,
      remarks: 'pickup OTP verified',
    });
    res.json({
      success: true,
      data: decorate(shape(updated)[0], { now }),
      message: 'Pickup OTP verified.',
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/reached-restaurant — step 2 of the pickup flow
router.post('/:id/reached-restaurant', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const now = new Date();
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (delivery.status !== 'assigned') {
      return res.status(400).json({
        success: false,
        message: delivery.status === 'pending'
          ? 'Accept this delivery before heading to the restaurant.'
          : 'This delivery is already past pickup.',
      });
    }
    if (delivery.reached_restaurant_at) {
      return res.json({
        success: true,
        data: decorate(shape(delivery)[0], { now }),
        message: 'Restaurant arrival already recorded.',
      });
    }
    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: { reached_restaurant_at: now },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: 'assigned',
      newStatus: 'assigned',
      riderId: req.user.id,
      lat: req.body?.lat,
      lng: req.body?.lng,
      remarks: 'reached restaurant',
    });
    await notifyManagersAndCounter({
      type: 'delivery',
      title: '📍 Rider Reached Restaurant',
      message: `${req.user.name} reached the restaurant for order #${delivery.order?.order_number || delivery.order_id}. Please share the pickup OTP at the counter.`,
    });
    res.json({ success: true, data: decorate(shape(updated)[0], { now }) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/:id/delivery-otp — staff view of the customer code.
// The rider app never receives the plain code; the customer gets it on WhatsApp.
router.get('/:id/delivery-otp', protect, authorize('waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.delivery_otp_verified_at) {
      return res.json({ success: true, data: deliveryOtpPayload(delivery) });
    }
    if (['delivered', 'paid', 'failed', 'cancelled'].includes(delivery.status)) {
      return res.status(400).json({ success: false, message: 'This delivery is already completed.' });
    }
    if (!OUT_FOR_DELIVERY.includes(delivery.status)) {
      return res.status(400).json({
        success: false,
        message: 'The delivery OTP is shared with the customer on WhatsApp once the rider picks up the order.',
      });
    }
    const { row } = await ensureDeliveryOtp(delivery);
    res.json({ success: true, data: deliveryOtpPayload({ ...delivery, ...row }) });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/delivery-otp/regenerate — staff issues a fresh code
// (e.g. the customer lost the WhatsApp message) and it is sent to the customer.
router.post('/:id/delivery-otp/regenerate', protect, authorize('waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.delivery_otp_verified_at) {
      return res.status(400).json({ success: false, message: 'The delivery OTP has already been verified.' });
    }
    if (!OUT_FOR_DELIVERY.includes(delivery.status)) {
      return res.status(400).json({ success: false, message: 'The delivery OTP is only available once the rider picks up the order.' });
    }
    const { row } = await ensureDeliveryOtp(delivery, { force: true });
    otpResendAt.set(delivery.id, Date.now());
    const whatsapp = await whatsappDeliveryOtp(row);
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      remarks: `delivery OTP regenerated by ${req.user.name || req.user.role}`,
    });
    res.json({
      success: true,
      data: deliveryOtpPayload({ ...delivery, ...row }),
      whatsapp,
      message: 'A new delivery OTP has been generated and sent to the customer on WhatsApp.',
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/delivery-otp/verify — rider enters the customer code
router.post('/:id/delivery-otp/verify', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const now = new Date();
    const code = String(req.body?.delivery_otp ?? req.body?.otp ?? '').trim();
    if (!code) {
      return res.status(400).json({ success: false, message: 'Enter the delivery OTP shared by the customer.' });
    }
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (delivery.delivery_otp_verified_at) {
      return res.json({ success: true, data: decorate(shape(delivery)[0], { now }), message: 'Delivery OTP already verified.' });
    }
    if (!OUT_FOR_DELIVERY.includes(delivery.status)) {
      return res.status(400).json({ success: false, message: 'This delivery is not out for delivery yet.' });
    }
    if (!delivery.delivery_otp) {
      return res.status(400).json({
        success: false,
        code: 'delivery_otp_missing',
        message: 'No delivery OTP has been issued yet. Tap "Resend OTP" so the customer receives it on WhatsApp.',
      });
    }
    if (delivery.delivery_otp_expires && new Date(delivery.delivery_otp_expires).getTime() <= now.getTime()) {
      return res.status(400).json({
        success: false,
        code: 'delivery_otp_expired',
        message: 'This delivery OTP has expired. Tap "Resend OTP" to send a new code to the customer.',
      });
    }
    if (code !== delivery.delivery_otp) {
      return res.status(400).json({
        success: false,
        code: 'invalid_delivery_otp',
        message: 'Incorrect delivery OTP. Ask the customer for the code sent on WhatsApp.',
      });
    }
    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: { delivery_otp_verified_at: now },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      riderId: req.user.id,
      remarks: 'delivery OTP verified',
    });
    res.json({
      success: true,
      data: decorate(shape(updated)[0], { now }),
      message: 'Delivery OTP verified.',
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/delivery-otp/resend — rider asks for the code again
router.post('/:id/delivery-otp/resend', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (delivery.delivery_otp_verified_at) {
      return res.status(400).json({ success: false, message: 'The delivery OTP is already verified.' });
    }
    if (!OUT_FOR_DELIVERY.includes(delivery.status)) {
      return res.status(400).json({ success: false, message: 'You can send the delivery OTP once the order is picked up.' });
    }
    const wait = resendWaitSeconds(delivery.id);
    if (wait > 0) {
      return res.status(429).json({
        success: false,
        message: `Please wait ${wait}s before resending the OTP.`,
        retry_after: wait,
      });
    }
    const { row } = await ensureDeliveryOtp(delivery);
    otpResendAt.set(delivery.id, Date.now());
    const whatsapp = await whatsappDeliveryOtp(row);
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      riderId: req.user.id,
      remarks: 'delivery OTP resent to customer',
    });
    const sent = !!whatsapp?.sent;
    res.json({
      success: true,
      data: decorate(shape({ ...delivery, ...row })[0]),
      whatsapp,
      message: sent
        ? 'A new delivery OTP has been sent to the customer on WhatsApp.'
        : 'Delivery OTP refreshed, but WhatsApp could not be sent right now. Ask the customer to check again in a moment.',
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/reached-customer — step 3 of the delivery flow.
// Stamps reached_customer_at, moves picked_up → in_transit and, when needed,
// sends the customer their delivery OTP on WhatsApp.
router.post('/:id/reached-customer', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const now = new Date();
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (!OUT_FOR_DELIVERY.includes(delivery.status)) {
      return res.status(400).json({
        success: false,
        message: delivery.status === 'assigned'
          ? 'Pick up the order from the restaurant before heading to the customer.'
          : 'This delivery is already completed.',
      });
    }
    if (delivery.reached_customer_at) {
      return res.json({
        success: true,
        data: decorate(shape(delivery)[0], { now }),
        message: 'Customer arrival already recorded.',
      });
    }
    const moving = delivery.status === 'picked_up';
    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        reached_customer_at: now,
        ...(moving ? { status: 'in_transit', in_transit_at: delivery.in_transit_at || now } : {}),
      },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    const { row: otpRow, minted } = await ensureDeliveryOtp(updated);
    let whatsapp = null;
    if (minted) {
      otpResendAt.set(delivery.id, Date.now());
      whatsapp = await whatsappDeliveryOtp(otpRow);
    }
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: updated.status,
      riderId: req.user.id,
      lat: req.body?.lat,
      lng: req.body?.lng,
      remarks: 'reached customer',
    });
    await notifyManagersAndCounter({
      type: 'delivery',
      title: '📍 Rider Reached Customer',
      message: `${req.user.name} reached the customer for order #${delivery.order?.order_number || delivery.order_id}.`,
    });
    res.json({
      success: true,
      data: decorate(shape({ ...updated, ...otpRow })[0], { now }),
      whatsapp,
      message: minted
        ? 'Customer arrival recorded. The delivery OTP has been sent to the customer on WhatsApp.'
        : 'Customer arrival recorded. Ask the customer for the delivery OTP.',
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/proof-of-delivery — optional handover photo
router.post('/:id/proof-of-delivery', protect, authorize('delivery'), (req, res, next) => {
  uploadProof.single('file')(req, res, (err) => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'Photo is too large — the limit is 5 MB.'
        : err.message || 'Upload failed';
      return res.status(400).json({ success: false, message });
    }
    next();
  });
}, async (req, res, next) => {
  try {
    if (!storageReady || !supabase) {
      return res.status(503).json({ success: false, message: 'Proof photo storage is not configured on the server.' });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No photo received. Attach the photo as field "file".' });
    }
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      select: { id: true, driver_id: true, status: true },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (!OUT_FOR_DELIVERY.includes(delivery.status)) {
      return res.status(400).json({
        success: false,
        message: delivery.status === 'assigned'
          ? 'Pick up the order before adding proof of delivery.'
          : 'Proof of delivery can no longer be added for this delivery.',
      });
    }
    await ensureRiderDocumentBucket();
    const ext = PROOF_TYPES[req.file.mimetype];
    const path = `delivery-proofs/${delivery.id}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const { error: uploadError } = await supabase.storage
      .from(RIDER_DOCUMENT_BUCKET)
      .upload(path, req.file.buffer, {
        contentType: req.file.mimetype,
        cacheControl: '31536000',
        upsert: false,
      });
    if (uploadError) {
      return res.status(502).json({ success: false, message: uploadError.message });
    }
    const { data: publicUrl } = supabase.storage.from(RIDER_DOCUMENT_BUCKET).getPublicUrl(path);
    const url = String(publicUrl?.publicUrl || '');
    if (!url) {
      return res.status(502).json({ success: false, message: 'Storage did not return a photo URL.' });
    }
    await prisma.delivery.update({
      where: { id: delivery.id },
      data: { proof_of_delivery_url: url.slice(0, 500) },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      riderId: req.user.id,
      remarks: 'proof of delivery uploaded',
    });
    res.status(201).json({
      success: true,
      data: {
        delivery_id: delivery.id,
        url,
        proof_of_delivery_url: url,
        path,
        size: req.file.size,
        mime: req.file.mimetype,
      },
    });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/returned — hand a failed order back to the restaurant
router.post('/:id/returned', protect, authorize('delivery', 'waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (req.user.role === 'delivery' && delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    if (delivery.return_status === 'returned') {
      return res.json({
        success: true,
        data: staffSafe(req, decorate(shape(delivery)[0])),
        message: 'Return to restaurant already recorded.',
      });
    }
    if (delivery.status !== 'failed') {
      return res.status(400).json({ success: false, message: 'Only a failed delivery can be marked as returned.' });
    }
    if (delivery.return_status !== 'return_initiated') {
      return res.status(400).json({ success: false, message: 'This delivery has no picked-up parcel to return.' });
    }
    const remarks = String(req.body?.remarks ?? '').trim().slice(0, 200) || 'returned to restaurant';
    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: { return_status: 'returned' },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: 'failed',
      newStatus: 'failed',
      riderId: req.user.role === 'delivery' ? req.user.id : (delivery.driver_id || null),
      remarks,
    });
    await notifyManagersAndCounter({
      type: 'delivery',
      title: '🏪 Order Returned to Restaurant',
      message: `${req.user.name || req.user.role} returned the failed order #${delivery.order?.order_number || delivery.order_id} to the restaurant.`,
    });
    res.json({
      success: true,
      data: staffSafe(req, decorate(shape(updated)[0])),
      message: 'Return to restaurant recorded.',
    });
  } catch (err) { next(err); }
});

// GET /api/deliveries/:id/issues — issues reported on one delivery
router.get('/:id/issues', protect, async (req, res, next) => {
  try {
    const viewerRoles = ['owner', 'manager', 'waiter', 'delivery'];
    if (!viewerRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: `Role '${req.user.role}' is not authorized` });
    }
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      select: { id: true, driver_id: true },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (req.user.role === 'delivery' && delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    const rows = await prisma.deliveryIssue.findMany({
      where: { delivery_id: delivery.id },
      include: { rider: { select: { id: true, name: true } } },
      orderBy: { created_at: 'desc' },
    });
    res.json({ success: true, count: rows.length, data: withIds(rows) });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/issues — rider reports missing/damaged/wrong/slow order
router.post('/:id/issues', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const issueType = String(req.body?.issue_type || '').trim().toLowerCase();
    if (!ISSUE_TYPES.includes(issueType)) {
      return res.status(400).json({
        success: false,
        message: `issue_type must be one of: ${ISSUE_TYPES.join(', ')}`,
      });
    }
    const descriptionRaw = String(req.body?.description ?? '').trim();
    const description = descriptionRaw ? descriptionRaw.slice(0, 1000) : null;
    const imageRaw = String(req.body?.image_url ?? '').trim();
    const imageUrl = imageRaw ? imageRaw.slice(0, 500) : null;

    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }

    const issue = await prisma.deliveryIssue.create({
      data: {
        delivery_id: delivery.id,
        order_id: delivery.order_id || null,
        rider_id: req.user.id,
        issue_type: issueType,
        description,
        image_url: imageUrl,
      },
    });
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      riderId: req.user.id,
      remarks: `issue reported: ${issueType}`,
    });
    const label = ISSUE_TYPE_LABELS[issueType] || issueType;
    await notifyManagersAndCounter({
      type: 'delivery',
      title: '⚠️ Delivery Issue Reported',
      message: `${req.user.name} reported "${label}" on order #${delivery.order?.order_number || delivery.order_id}.${description ? ` Note: ${description.slice(0, 80)}` : ''}`,
    });
    res.status(201).json({ success: true, data: withId(issue), message: 'Issue reported. Managers notified.' });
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
    res.json({ success: true, data: stripSecrets(shape({ ...updated, order: delivery.order })[0]) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/:id/history — append-only status transitions
router.get('/:id/history', protect, async (req, res, next) => {
  try {
    const viewerRoles = ['owner', 'manager', 'waiter', 'chef', 'delivery'];
    if (!viewerRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, message: `Role '${req.user.role}' is not authorized` });
    }
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      select: { id: true, driver_id: true },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (req.user.role === 'delivery' && delivery.driver_id !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Not your delivery' });
    }
    const rows = await prisma.deliveryStatusHistory.findMany({
      where: { delivery_id: delivery.id },
      include: { rider: { select: { id: true, name: true } } },
      orderBy: { created_at: 'asc' },
    });
    res.json({ success: true, count: rows.length, data: withIds(rows) });
  } catch (err) { next(err); }
});

// GET /api/deliveries/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const item = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: {
        order: {
          select: {
            id: true, order_number: true, total: true, delivery_address: true, delivery_notes: true,
            knock_bell: true, order_type: true, payment_method: true, payment_status: true, status: true,
            items: { select: { name: true, quantity: true } },
          },
        },
        driver: { select: { id: true, name: true, phone: true } },
      },
    });
    if (!item) return res.status(404).json({ success: false, message: 'Delivery not found' });
    res.json({ success: true, data: staffSafe(req, shape(item)[0]) });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/accept
router.post('/:id/accept', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const now = new Date();
    const current = await prisma.delivery.findFirst({
      where: { id: req.params.id, status: 'pending' },
      include: { order: { select: { id: true, order_number: true, status: true } } },
    });
    if (!current) {
      const existing = await prisma.delivery.findUnique({
        where: { id: req.params.id },
        select: { status: true },
      });
      if (existing && existing.status !== 'pending') {
        return res.status(409).json({
          success: false,
          message: 'This delivery has already been accepted by another rider.',
          code: 'already_accepted',
        });
      }
      return res.status(400).json({ success: false, message: 'Delivery no longer available' });
    }
    const orderStatus = String(current.order?.status || '');
    const orderOpen = OPEN_ORDER_STATUSES.includes(orderStatus);
    // Requests are open from placement until the order closes; a legacy row
    // already handed over at the counter stays claimable.
    if (!orderOpen && !current.waiter_dispatched)
      return res.status(400).json({ success: false, message: 'This order is no longer available for delivery.' });
    // Legacy requests created with a countdown still honour their window.
    if (!orderOpen && current.expires_at && new Date(current.expires_at).getTime() <= now.getTime()) {
      await markExpired([current.id], now);
      return res.status(400).json({
        success: false,
        message: 'This delivery request has expired. Please pick another request.',
        code: 'request_expired',
      });
    }

    // A rider works one trip at a time — otherwise the previous trip would be
    // stranded on the server and later surface as a ghost Active delivery.
    const existingActive = await prisma.delivery.findFirst({
      where: {
        driver_id: req.user.id,
        status: { in: ['assigned', 'picked_up', 'in_transit', 'delivered'] },
      },
      select: { id: true },
    });
    if (existingActive) {
      return res.status(409).json({
        success: false,
        message: 'You already have an active delivery. Complete it before accepting another order.',
        code: 'active_delivery_exists',
      });
    }

    // Guarded by status in the WHERE clause, so two riders racing for the same
    // delivery cannot both win — the second update matches zero rows.
    const claimed = await prisma.delivery.updateMany({
      where: { id: req.params.id, status: 'pending' },
      data: { status: 'assigned', driver_id: req.user.id, assigned_at: now, accepted_at: now },
    });
    if (claimed.count === 0) {
      return res.status(409).json({
        success: false,
        message: 'This delivery has already been accepted by another rider.',
        code: 'already_accepted',
      });
    }

    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true } } },
    });

    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: 'pending',
      newStatus: 'assigned',
      riderId: req.user.id,
      remarks: `accepted by ${req.user.name || 'rider'}`,
    });

    await notifyManagersAndCounter({
      type: 'delivery', title: '🚴 Rider Accepted Delivery',
      message: `${req.user.name} accepted Order #${current.order?.order_number || ''} — rider is heading to the counter for pickup.`,
    });
    res.json({ success: true, data: decorate(shape(delivery)[0], { now }) });
  } catch (err) { next(err); }
});

// POST /api/deliveries/:id/skip — rider skips (with optional reason) + notifies owner/manager
router.post('/:id/skip', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, delivery_address: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.status !== 'pending')
      return res.status(400).json({ success: false, message: 'This delivery can no longer be skipped.' });

    const reason = String(req.body?.reason || '').trim().slice(0, 200) || null;

    // Mongo used $addToSet; push would duplicate on a second skip, so check first.
    const alreadySkipped = delivery.rejected_by.includes(req.user.id);
    const updated = alreadySkipped
      ? delivery
      : await prisma.delivery.update({
          where: { id: delivery.id },
          data: { rejected_by: { push: req.user.id } },
          include: { order: { select: { id: true, order_number: true, delivery_address: true } } },
        });

    // One skip row per rider per delivery: a repeat reject updates the reason.
    await prisma.deliverySkip.upsert({
      where: { delivery_id_rider_id: { delivery_id: delivery.id, rider_id: req.user.id } },
      create: { delivery_id: delivery.id, rider_id: req.user.id, reason },
      update: { reason },
    }).catch((err) => {
      console.error('[Deliveries] The skip reason was not saved:', err?.message || err);
    });

    const reasonLine = reason ? ` Reason: ${reason}.` : '';
    await notifyRoles(['owner', 'manager'], {
      type: 'delivery', title: '⚠️ Rider Skipped Order',
      message: `${req.user.name} skipped Order #${delivery.order?.order_number || '—'} — Address: ${(delivery.delivery_address || '—').slice(0, 60)}.${reasonLine} Please assign another rider.`,
    });
    res.json({ success: true, data: stripSecrets(shape(updated)[0]), message: 'Order skipped. Managers notified.' });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/:id/dispatch
// The counter hands over the packed order sitting at the counter (AT Counter).
// The order is already visible in the rider app (Available) from placement;
// dispatch records the handover and issues the pickup OTP the rider must verify
// before picking it up.
router.patch('/:id/dispatch', protect, authorize('waiter', 'manager', 'owner'), async (req, res, next) => {
  try {
    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: {
        order: { select: { id: true, order_number: true, status: true, total: true, delivery_address: true, payment_method: true, payment_status: true } },
        driver: DRIVER_SUMMARY,
      },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Delivery not found' });
    if (delivery.waiter_dispatched)
      return res.status(400).json({ success: false, message: 'This order is already dispatched.' });
    if (!['pending', 'assigned'].includes(delivery.status))
      return res.status(400).json({ success: false, message: 'This delivery can no longer be dispatched.' });
    if (!['completed_cooking', 'at_counter', 'dispatched'].includes(String(delivery.order?.status || '')))
      return res.status(400).json({ success: false, message: 'The kitchen must mark cooking done and the counter must mark AT Counter before this order can be dispatched.' });

    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data: {
        waiter_dispatched: true,
        dispatched_at: new Date(),
        dispatched_by: req.user.id,
        // No rider yet: make sure the request stays open to riders (no expiry).
        ...(delivery.driver_id ? {} : { expires_at: null, expired_at: null }),
      },
      include: { order: { select: { id: true, order_number: true, status: true, total: true, delivery_address: true, payment_method: true, payment_status: true } } },
    });

    // Also advance the linked Order status to 'dispatched' AND record who dispatched (served_by)
    if (delivery.order_id) {
      await prisma.order.update({
        where: { id: delivery.order_id },
        data: { status: 'dispatched', served_by: req.user.id },
      });
    }
    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: delivery.status,
      riderId: delivery.driver_id || null,
      remarks: `dispatched at counter by ${req.user.name || req.user.role}`,
    });
    // Mint (or reuse) the pickup OTP the counter shows the rider at handover.
    let pickupOtp = null;
    let pickupOtpExpires = null;
    try {
      const withOtp = await ensurePickupOtp(updated);
      pickupOtp = withOtp.pickup_otp || null;
      pickupOtpExpires = withOtp.pickup_otp_expires || null;
    } catch (err) {
      console.error('[Deliveries] The pickup OTP was not issued on dispatch:', err?.message || err);
    }
    // FCM deep-link hint for the rider app (never stored in notifications).
    const dispatchData = { event: 'dispatch', order_id: delivery.order_id, delivery_id: delivery.id };
    if (delivery.driver_id) {
      await notify({
        user_id: delivery.driver_id, type: 'delivery',
        title: '✅ Order Dispatched — Collect from Counter Now!',
        message: `Order #${delivery.order?.order_number || ''} dispatched by ${req.user.name}. Collect the packet from the counter with the 4-digit pickup OTP shown at the counter, then tap Picked Up in Rider Hub!`,
        data: dispatchData,
      });
    } else {
      // No rider has claimed it yet — tell every rider the order is ready at
      // the counter so they can accept it and collect it.
      const riders = await prisma.user.findMany({ where: { role: { in: ['delivery', 'rider'] }, is_active: true }, select: { id: true } });
      await notifyMany(riders.map(u => ({
        user_id: u.id, type: 'delivery',
        title: '🛵 Order Dispatched — Accept Pickup Now!',
        message: `Order #${delivery.order?.order_number || ''} is dispatched and waiting at the counter. Accept it in Rider Hub, collect it with the pickup OTP shown at the counter.`,
        data: dispatchData,
      })));
    }
    // WhatsApp the assigned rider (or every rider when unassigned) with the
    // Rider Hub link so the handover reaches them even off the ERP screen.
    orderBooking.notifyRidersOnDispatch({
      order: { ...delivery.order, id: delivery.order_id },
      delivery: updated,
      rider: delivery.driver_id ? delivery.driver : null,
    }).catch((err) => {
      console.error('[Deliveries] The rider handover WhatsApp was not sent:', err?.message || err);
    });
    const shaped = shape(updated)[0];
    res.json({
      success: true,
      data: { ...shaped, pickup_otp: pickupOtp, pickup_otp_expires: pickupOtpExpires },
      message: pickupOtp
        ? `Order dispatched. Pickup OTP: ${pickupOtp}. Riders can now collect it.`
        : 'Order dispatched. Riders can now collect it.',
    });
  } catch (err) { next(err); }
});

// PATCH /api/deliveries/:id/status
router.patch('/:id/status', protect, authorize('delivery', 'manager', 'owner', 'waiter'), async (req, res, next) => {
  try {
    const { status, current_location, remarks } = req.body;
    const pickupOtp = String(req.body?.pickup_otp ?? '').trim();
    const deliveryOtp = String(req.body?.delivery_otp ?? '').trim();
    const VALID = ['picked_up', 'in_transit', 'delivered', 'paid', 'failed'];
    if (!VALID.includes(status))
      return res.status(400).json({ success: false, message: 'Invalid status' });

    const delivery = await prisma.delivery.findUnique({
      where: { id: req.params.id },
      include: { order: { select: { id: true, order_number: true, status: true, total: true, payment_method: true, payment_status: true } } },
    });
    if (!delivery) return res.status(404).json({ success: false, message: 'Not found' });
    const isRider = req.user.role === 'delivery';
    if (isRider && delivery.driver_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'Not your delivery' });

    // Repeating the state the delivery is already in is a no-op, not an error.
    if (delivery.status === status) {
      return res.json({
        success: true,
        data: staffSafe(req, shape(delivery)[0]),
        message: `Delivery is already ${status}.`,
      });
    }

    // Status lifecycle: every transition is validated on the backend, never
    // trusted from the client. Staff have the wider override map.
    const RIDER_FLOW = {
      picked_up:  ['assigned'],
      in_transit: ['picked_up'],
      delivered:  ['picked_up', 'in_transit'],
      paid:       ['delivered'],
      failed:     ['assigned', 'picked_up', 'in_transit'],
    };
    const STAFF_FLOW = {
      picked_up:  ['pending', 'assigned'],
      in_transit: ['picked_up'],
      delivered:  ['picked_up', 'in_transit'],
      paid:       ['delivered'],
      failed:     ['pending', 'assigned', 'picked_up', 'in_transit'],
    };
    const allowedFrom = (isRider ? RIDER_FLOW : STAFF_FLOW)[status] || [];
    if (!allowedFrom.includes(delivery.status)) {
      return res.status(400).json({
        success: false,
        code: 'invalid_transition',
        message: `Cannot move delivery from ${delivery.status} to ${status}.`,
      });
    }

    // Handover gate: the counter must dispatch the order first (AT Counter →
    // Dispatch), then the rider must verify the pickup OTP shown at the counter
    // before the delivery can move to picked_up.
    let pickupOtpVerifiedNow = false;
    if (status === 'picked_up' && isRider) {
      if (!pickupReady(delivery)) {
        return res.status(403).json({
          success: false,
          message: 'The counter has not dispatched this order yet. Wait for the counter to dispatch it before picking up.',
        });
      }
      if (pickupOtp) {
        if (!delivery.pickup_otp) {
          return res.status(400).json({
            success: false,
            message: 'No pickup OTP has been issued yet. Ask counter staff to show the pickup OTP on their screen.',
          });
        }
        if (delivery.pickup_otp_expires && new Date(delivery.pickup_otp_expires).getTime() <= Date.now()) {
          return res.status(400).json({
            success: false,
            message: 'This pickup OTP has expired. Ask counter staff to generate a new one.',
            code: 'pickup_otp_expired',
          });
        }
        if (pickupOtp !== delivery.pickup_otp) {
          return res.status(400).json({
            success: false,
            message: 'Incorrect pickup OTP. Please check the code shown by counter staff.',
            code: 'invalid_pickup_otp',
          });
        }
        pickupOtpVerifiedNow = true;
      } else if (!delivery.pickup_otp_verified_at) {
        return res.status(403).json({
          success: false,
          code: 'pickup_otp_required',
          message: 'Enter the 4-digit pickup OTP shown by counter staff before marking this order picked up.',
        });
      }
    }

    // Delivery handover gate: the customer's delivery OTP (sent on WhatsApp)
    // must be verified before a rider may complete the delivery.
    let deliveryOtpVerifiedNow = false;
    if (status === 'delivered' && !delivery.delivery_otp_verified_at) {
      if (deliveryOtp) {
        if (!delivery.delivery_otp) {
          return res.status(400).json({
            success: false,
            code: 'delivery_otp_missing',
            message: 'No delivery OTP has been issued yet. Tap "Resend OTP" so the customer receives it on WhatsApp.',
          });
        }
        if (delivery.delivery_otp_expires && new Date(delivery.delivery_otp_expires).getTime() <= Date.now()) {
          return res.status(400).json({
            success: false,
            code: 'delivery_otp_expired',
            message: 'This delivery OTP has expired. Tap "Resend OTP" to send a new code to the customer.',
          });
        }
        if (deliveryOtp !== delivery.delivery_otp) {
          return res.status(400).json({
            success: false,
            code: 'invalid_delivery_otp',
            message: 'Incorrect delivery OTP. Ask the customer for the code sent on WhatsApp.',
          });
        }
        deliveryOtpVerifiedNow = true;
      } else if (isRider) {
        return res.status(403).json({
          success: false,
          code: 'delivery_otp_required',
          message: 'Verify the customer delivery OTP before completing this delivery.',
        });
      }
    }

    // Proof URL is checked before anything is written.
    const proofRaw = status === 'delivered' ? String(req.body?.proof_of_delivery_url ?? '').trim() : '';
    if (proofRaw && (!isValidHttpUrl(proofRaw) || proofRaw.length > 500)) {
      return res.status(400).json({
        success: false,
        message: 'proof_of_delivery_url must be a valid http(s) URL of at most 500 characters.',
      });
    }

    // Failed deliveries: the rider must say why, and an order already in the
    // rider's hands starts the return-to-restaurant workflow.
    const failureRaw = status === 'failed' ? String(req.body?.failure_reason ?? '').trim() : '';
    if (status === 'failed' && isRider && !failureRaw) {
      return res.status(400).json({ success: false, message: 'Tell us why the delivery could not be completed.' });
    }
    const hadPickedUp = Boolean(delivery.picked_up_at) || OUT_FOR_DELIVERY.includes(delivery.status);

    // A rider heading out with the order issues/reuses the customer's OTP.
    let deliveryOtpMinted = false;
    if (isRider && OUT_FOR_DELIVERY.includes(status)) {
      const otpState = await ensureDeliveryOtp(delivery);
      deliveryOtpMinted = otpState.minted;
      if (otpState.minted) otpResendAt.set(delivery.id, Date.now());
    }

    const now = new Date();
    const data = { status };
    if (current_location) data.current_location = current_location;
    if (status === 'picked_up') {
      data.picked_up_at = now;
      if (isRider && (pickupOtpVerifiedNow || delivery.pickup_otp_verified_at)) {
        data.pickup_otp_verified_at = delivery.pickup_otp_verified_at || now;
        // A verified pickup OTP is itself the counter handover.
        if (!delivery.waiter_dispatched) {
          data.waiter_dispatched = true;
          data.dispatched_at = delivery.dispatched_at || now;
        }
      }
    }
    if (status === 'in_transit') data.in_transit_at = now;
    if (status === 'delivered') {
      data.delivered_at = now;
      if (!delivery.reached_customer_at) data.reached_customer_at = now;
      if (!isRider || deliveryOtpVerifiedNow || delivery.delivery_otp_verified_at) {
        data.delivery_otp_verified_at = delivery.delivery_otp_verified_at || now;
      }
      if (proofRaw) data.proof_of_delivery_url = proofRaw;
    }
    if (status === 'paid') data.paid_at = now;
    if (status === 'failed') {
      if (failureRaw) data.failure_reason = failureRaw.slice(0, 200);
      const returnRaw = String(req.body?.return_status ?? '').trim();
      if (hadPickedUp || returnRaw === 'return_initiated') data.return_status = 'return_initiated';
    }

    const updated = await prisma.delivery.update({
      where: { id: delivery.id },
      data,
      include: { order: { select: { id: true, order_number: true, total: true, delivery_fee: true, payment_method: true, payment_status: true } } },
    });

    await recordStatusChange({
      deliveryId: delivery.id,
      previousStatus: delivery.status,
      newStatus: status,
      riderId: isRider ? req.user.id : (delivery.driver_id || null),
      lat: req.body.lat,
      lng: req.body.lng,
      remarks: remarks || (status === 'failed' ? (failureRaw.slice(0, 200) || null) : null),
    });

    // Lifetime distance + delivery count for the rider. updateMany (not upsert)
    // so riders who predate rider_profiles never get an implicit "pending" row.
    if (status === 'delivered' && delivery.driver_id) {
      if (Number(delivery.distance_km) > 0) {
        await prisma.riderProfile.updateMany({
          where: { user_id: delivery.driver_id },
          data: { total_distance_km: { increment: Number(delivery.distance_km) } },
        }).catch((err) => console.error('[Deliveries] rider distance update failed:', err.message));
      }
      await prisma.user.updateMany({
        where: { id: delivery.driver_id },
        data: { delivery_count: { increment: 1 } },
      }).catch((err) => console.error('[Deliveries] rider delivery count update failed:', err.message));
    }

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

    if (status === 'picked_up') {
      const orderNum = delivery.order?.order_number || delivery.order_id || 'unknown';
      await notifyManagersAndCounter({
        type: 'delivery',
        title: '🛵 Order Started — Rider Picked Up',
        message: `${req.user.name} collected order #${orderNum} from the counter. Customer has been sent the "order has started" WhatsApp with the live tracking link.`,
      });
    }

    if (status === 'failed') {
      const orderNum = delivery.order?.order_number || delivery.order_id || 'unknown';
      const reason = (failureRaw || String(req.body?.failure_reason ?? '').trim()).slice(0, 120);
      await notifyManagersAndCounter({
        type: 'delivery',
        title: hadPickedUp ? '⚠️ Delivery Failed — Return to Restaurant' : '⚠️ Delivery Failed',
        message: `${req.user.name || req.user.role} could not deliver order #${orderNum}.${reason ? ` Reason: ${reason}.` : ''}${hadPickedUp ? ' The order must be returned to the restaurant.' : ''}`,
      });
    }

    if (status === 'delivered') {
      // Notify owner, manager AND the counter handover account.
      const orderNum = delivery.order?.order_number || delivery.order_id || 'unknown';
      const paidStatus = String(delivery.order?.payment_status || '').toLowerCase();
      const payMethod = String(delivery.order?.payment_method || '').toLowerCase();
      const isPrepaid = paidStatus === 'paid' || paidStatus === 'refunded'
        || (!['cod', 'cash'].includes(paidStatus) && payMethod !== 'cash');
      await notifyManagersAndCounter({
        type: 'delivery',
        title: isPrepaid ? '🏠 Order Delivered' : '🏠 Order Delivered — Collect Payment',
        message: isPrepaid
          ? `${req.user.name} delivered order #${orderNum} (prepaid online — no cash to collect).`
          : `${req.user.name} delivered order #${orderNum}. Please collect ₹${delivery.order?.total || delivery.delivery_fee || 0} payment from the customer.`,
      });
    }

    // ── Customer WhatsApp: order started (+ delivery OTP) / delivery OTP / delivered ──
    if (['picked_up', 'in_transit', 'delivered'].includes(status) && delivery.order_id) {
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
        } else if (fullOrder && status === 'in_transit' && isRider && deliveryOtpMinted) {
          orderBooking.sendDeliveryOtpToCustomer({ order: fullOrder, delivery: updated })
            .catch((err) => console.error('[Deliveries] The delivery OTP WhatsApp was not sent:', err?.message || err));
        } else if (fullOrder && status === 'delivered') {
          orderBooking.sendThankYouToCustomer({ order: fullOrder })
            .catch((err) => console.error('[Deliveries] The delivery thank-you WhatsApp was not sent:', err?.message || err));
          // Delivery completion: the one trigger for the review request.
          reviewAutomation.triggerReviewRequest(fullOrder)
            .then((res) => {
              if (res && res.sent === false && !['already-sent', 'busy'].includes(res.reason)) {
                console.warn('[Deliveries] Review request not sent:', res.reason || 'unknown', res.error || '');
              }
            })
            .catch((err) => console.error('[Deliveries] The review request was not sent:', err?.message || err));
        }
      } catch (err) {
        console.error('[Deliveries] Could not load the order for the WhatsApp update:', err?.message || err);
      }
    }
    res.json({ success: true, data: staffSafe(req, shape(updated)[0]) });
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
    res.json({ success: true, count: items.length, data: shape(items).map((row) => staffSafe(req, row)) });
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
        expires_at: null,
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
