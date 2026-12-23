const express = require('express');
const router  = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
// Phase 6.3 Batch B: LoyaltyTier / LoyaltyTransaction moved to Postgres. They
// used to write Mongo copies while loyalty_points lived in Postgres, so the
// ledger and the balance could disagree.
const { protect, authorize } = require('../middleware/auth');
const { getRewardsSummary } = require('../services/orderDiscounts');

// ── Points config (matches screenshot criteria) ───────────────────────────
const POINTS_RULES = {
  order_placed:  10,   // every order placed
  order_above_500: 25, // order total above ₹500
  feedback:       5,   // submit feedback
  referral:      50,   // refer a friend
};

// Staff-only mutations; customers can only read their own summary/ledger.
const STAFF = ['owner', 'manager'];
const canReadAccount = (actor, userId) =>
  actor.id === userId || STAFF.includes(actor.role);

// ── GET /api/loyalty/rules ────────────────────────────────────────────────
router.get('/rules', (req, res) => {
  res.json({ success: true, data: POINTS_RULES });
});

// ── GET /api/loyalty/tiers ────────────────────────────────────────────────
router.get('/tiers', async (req, res, next) => {
  try {
    const tiers = withIds(await prisma.loyaltyTier.findMany({ orderBy: { min_points: 'asc' } }));
    res.json({ success: true, data: tiers });
  } catch (err) { next(err); }
});

// ── GET /api/loyalty/rewards — signed-in customer's spend rewards ─────────
// Must be declared before `/:userId` so 'rewards' is not read as a user id.
// Server-issued coupons + spend history replace the old localStorage scheme.
router.get('/rewards', protect, async (req, res, next) => {
  try {
    const summary = await getRewardsSummary(req.user.id);
    res.json({ success: true, data: summary });
  } catch (err) {
    if (err?.statusCode) {
      return res.status(err.statusCode).json({ success: false, code: err.code || 'REWARDS_ERROR', message: err.message });
    }
    next(err);
  }
});

// ── GET /api/loyalty/:userId — self or staff only ─────────────────────────
router.get('/:userId', protect, async (req, res, next) => {
  try {
    if (!canReadAccount(req.user, req.params.userId)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this loyalty account' });
    }
    const user = await prisma.user.findUnique({
      where: { id: req.params.userId },
      select: { id: true, name: true, loyalty_points: true, email: true },
    });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const tiers = withIds(await prisma.loyaltyTier.findMany({ orderBy: { min_points: 'asc' } }));
    const currentTier = [...tiers].reverse().find(t => user.loyalty_points >= t.min_points) || tiers[0];
    const nextTier    = tiers.find(t => t.min_points > user.loyalty_points);
    res.json({
      success: true,
      data: {
        user_id: user.id,
        name: user.name,
        points: user.loyalty_points,
        current_tier: currentTier,
        next_tier: nextTier || null,
        points_to_next: nextTier ? nextTier.min_points - user.loyalty_points : 0,
        rules: POINTS_RULES,
      }
    });
  } catch (err) { next(err); }
});

// ── GET /api/loyalty/:userId/transactions — self or staff only ────────────
router.get('/:userId/transactions', protect, async (req, res, next) => {
  try {
    if (!canReadAccount(req.user, req.params.userId)) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this loyalty account' });
    }
    const txns = foldRelations(
      await prisma.loyaltyTransaction.findMany({
        where: { user_id: req.params.userId },
        include: { order: { select: { id: true, order_number: true, total: true } } },
        orderBy: { created_at: 'desc' },
      }),
      { order_id: 'order' },
    );
    res.json({ success: true, data: txns });
  } catch (err) { next(err); }
});

// order_id is client-supplied and may point at a purged order; the ledger has a
// real foreign key now, so drop a stale id the way utils/notify drops actors.
const safeOrderId = async (value) => {
  if (!value) return null;
  const found = await prisma.order.findUnique({ where: { id: String(value) }, select: { id: true } });
  return found ? found.id : null;
};

// ── POST /api/loyalty/earn — award points (staff only) ────────────────────
// Order and rating points are awarded automatically by the order routes, and
// feedback points by POST /api/feedback. Exposing this to customers let anyone
// mint points for any account from the request body.
router.post('/earn', protect, authorize(...STAFF), async (req, res, next) => {
  try {
    const { user_id, order_id, rule, order_total, description, points } = req.body;
    // rule: 'order_placed' | 'order_above_500' | 'feedback' | 'referral' | 'custom'
    let pts = 0;
    if (rule === 'order_placed')    pts = POINTS_RULES.order_placed;
    else if (rule === 'order_above_500') pts = POINTS_RULES.order_above_500;
    else if (rule === 'feedback')   pts = POINTS_RULES.feedback;
    else if (rule === 'referral')   pts = POINTS_RULES.referral;
    else pts = Number(points) || 0;

    if (!Number.isFinite(pts) || pts <= 0 || pts > 10000) {
      return res.status(400).json({ success: false, message: 'Points must be a positive number up to 10000' });
    }

    // Auto-award extra 25 pts if order > 500
    let extraPts = 0;
    if (rule === 'order_placed' && order_total && order_total > 500) {
      extraPts = POINTS_RULES.order_above_500;
    }

    const totalPts = pts + extraPts;

    const target = await prisma.user.findUnique({ where: { id: String(user_id || '') }, select: { id: true } });
    if (!target) return res.status(404).json({ success: false, message: 'User not found' });

    const orderRef = await safeOrderId(order_id);
    const txns = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: target.id },
        data: { loyalty_points: { increment: totalPts } },
      });
      const created = [];
      created.push(await tx.loyaltyTransaction.create({
        data: {
          user_id: target.id, order_id: orderRef, type: 'earn', points: pts,
          description: description || `Points for ${rule}`,
        },
      }));
      if (extraPts > 0) {
        created.push(await tx.loyaltyTransaction.create({
          data: {
            user_id: target.id, order_id: orderRef, type: 'earn', points: extraPts,
            description: 'Bonus: order above ₹500',
          },
        }));
      }
      return created;
    });

    res.status(201).json({ success: true, data: withIds(txns), total_points_earned: totalPts });
  } catch (err) { next(err); }
});

// ── POST /api/loyalty/redeem — staff only, atomic balance guard ────────────
router.post('/redeem', protect, authorize(...STAFF), async (req, res, next) => {
  try {
    const { user_id, order_id, points, description } = req.body;
    const amount = Number(points);
    if (!Number.isInteger(amount) || amount <= 0) {
      return res.status(400).json({ success: false, message: 'Points must be a positive whole number' });
    }

    const user = await prisma.user.findUnique({ where: { id: String(user_id || '') } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.loyalty_points < amount)
      return res.status(400).json({ success: false, message: 'Insufficient loyalty points' });

    const orderRef = await safeOrderId(order_id);
    const txn = await prisma.$transaction(async (tx) => {
      // Guarded decrement: two concurrent redeems cannot take the balance below 0.
      const claimed = await tx.user.updateMany({
        where: { id: user.id, loyalty_points: { gte: amount } },
        data: { loyalty_points: { decrement: amount } },
      });
      if (claimed.count === 0) throw Object.assign(new Error('Insufficient loyalty points'), { statusCode: 400 });
      return tx.loyaltyTransaction.create({
        data: {
          user_id: user.id, order_id: orderRef, type: 'redeem', points: -amount,
          description: description || 'Points redeemed',
        },
      });
    });

    res.status(201).json({ success: true, data: withId(txn) });
  } catch (err) {
    if (err?.statusCode === 400) {
      return res.status(400).json({ success: false, message: err.message });
    }
    next(err);
  }
});

// ── POST /api/loyalty/referral — staff only, one bonus per referred customer ─
router.post('/referral', protect, authorize(...STAFF), async (req, res, next) => {
  try {
    const { referrer_id, referred_email } = req.body;
    const email = String(referred_email || '').toLowerCase().trim();
    if (!email) return res.status(400).json({ success: false, message: 'Referred email is required' });

    const referrer = await prisma.user.findUnique({ where: { id: String(referrer_id || '') }, select: { id: true, email: true } });
    if (!referrer) return res.status(404).json({ success: false, message: 'Referrer not found' });

    const referred = await prisma.user.findFirst({ where: { email, role: 'customer' } });
    if (!referred) return res.status(404).json({ success: false, message: 'Referred user not found' });
    if (referrer.id === referred.id || (referrer.email || '').toLowerCase() === email) {
      return res.status(400).json({ success: false, message: 'A customer cannot refer themselves' });
    }

    const description = `Referral bonus — referred ${email}`;
    const already = await prisma.loyaltyTransaction.findFirst({
      where: { type: 'earn', description },
      select: { id: true },
    });
    if (already) {
      return res.status(409).json({ success: false, message: 'A referral bonus was already awarded for this customer' });
    }

    const pts = POINTS_RULES.referral;
    const txn = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: referrer.id },
        data: { loyalty_points: { increment: pts } },
      });
      return tx.loyaltyTransaction.create({
        data: {
          user_id: referrer.id, type: 'earn', points: pts,
          description,
        },
      });
    });
    res.status(201).json({ success: true, data: withId(txn), points_earned: pts });
  } catch (err) { next(err); }
});

module.exports = router;
