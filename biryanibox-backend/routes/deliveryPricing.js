const express          = require('express');
const router           = express.Router();
const { protect, optionalProtect } = require('../middleware/auth');
// Phase 6.3 Batch C: the config row is a Postgres row. The service owns the
// "create the default if none is active" behaviour, so the route reuses it.
const prisma           = require('../config/prisma');
const { withId }       = require('../utils/serialize');
const { calculateDeliveryPrice, getPricingConfig } = require('../services/deliveryPricingService');

const NUMBER_FIELDS = [
  'base_price', 'base_km', 'per_km_rate', 'max_delivery_km',
  'peak_hour_charge',
  'late_night_charge', 'late_night_start', 'late_night_end',
  'small_order_fee', 'small_order_threshold', 'free_delivery_threshold',
  'surge_multiplier',
];
// late_night_start/end are Int columns; Mongoose cast "22" for us, Prisma will not.
const INT_FIELDS = ['late_night_start', 'late_night_end'];

const toConfigData = (body) => {
  const data = {};
  for (const field of NUMBER_FIELDS) {
    if (body[field] === undefined) continue;
    const num = Number(body[field]);
    data[field] = INT_FIELDS.includes(field)
      ? Math.trunc(num || 0)
      : (Number.isFinite(num) ? num : 0);
  }
  if (body.surge_active !== undefined) data.surge_active = !!body.surge_active;
  // peak_hours is a jsonb array of {start,end} windows — the old subdoc array.
  if (body.peak_hours !== undefined) {
    data.peak_hours = Array.isArray(body.peak_hours)
      ? body.peak_hours.map(p => ({ start: Number(p.start) || 0, end: Number(p.end) || 0 }))
      : [];
  }
  return data;
};

// ── POST /api/delivery-pricing/calculate ──────────────────────────────────────
// Calculate delivery fee for a destination + current cart value.
// Body: { destination: string|{lat,lng}, orderValue?: number, time?: ISO-string }
// Public (optionalProtect): guests place delivery orders without an account, so
// the cart's live fee estimate must not require a login. Pricing is read-only.
router.post('/calculate', optionalProtect, async (req, res, next) => {
  try {
    const { destination, orderValue = 0, time } = req.body;
    if (!destination) {
      return res.status(400).json({ success: false, message: 'destination is required' });
    }

    const result = await calculateDeliveryPrice(
      destination,
      parseFloat(orderValue) || 0,
      time || null
    );

    if (result.error) {
      return res.status(422).json({ success: false, message: result.error, distanceKm: result.distanceKm });
    }

    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ── GET /api/delivery-pricing/config ─────────────────────────────────────────
// Returns the active pricing configuration (any authenticated user).
router.get('/config', protect, async (req, res, next) => {
  try {
    const config = await getPricingConfig();
    res.json({ success: true, data: withId(config) });
  } catch (err) { next(err); }
});

// ── PUT /api/delivery-pricing/config ─────────────────────────────────────────
// Update pricing rules. Owner / Manager only.
router.put('/config', protect, async (req, res, next) => {
  try {
    if (!['owner', 'manager'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Owner or Manager access required.' });
    }

    // getPricingConfig() already creates the default row when none is active,
    // which is what the old `new DeliveryPricing({name:'default'})` fallback did.
    const current = await getPricingConfig();
    const config  = await prisma.deliveryPricing.update({
      where: { id: current.id },
      data: toConfigData(req.body),
    });

    res.json({ success: true, data: withId(config), message: 'Pricing config updated.' });
  } catch (err) { next(err); }
});

module.exports = router;