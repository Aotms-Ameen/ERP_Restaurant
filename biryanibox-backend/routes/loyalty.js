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

// ── GET /api/loyalty/:userId ──────────────────────────────────────────────
router.get('/:userId', protect, async (req, res, next) => {
  try {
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

// ── GET /api/loyalty/:userId/transactions ─────────────────────────────────
router.get('/:userId/transactions', protect, async (req, res, next) => {
  try {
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

// ── POST /api/loyalty/earn  — award points based on rule ─────────────────
router.post('/earn', protect, async (req, res, next) => {
  try {
    const { user_id, order_id, rule, order_total, description } = req.body;
    // rule: 'order_placed' | 'order_above_500' | 'feedback' | 'referral' | 'custom'
    let pts = 0;
    if (rule === 'order_placed')    pts = POINTS_RULES.order_placed;
    else if (rule === 'order_above_500') pts = POINTS_RULES.order_above_500;
    else if (rule === 'feedback')   pts = POINTS_RULES.feedback;
    else if (rule === 'referral')   pts = POINTS_RULES.referral;
    else pts = req.body.points || 0;

    // Auto-award extra 25 pts if order > 500
    let extraPts = 0;
    if (rule === 'order_placed' && order_total && order_total > 500) {
      extraPts = POINTS_RULES.order_above_500;
    }

    const totalPts = pts + extraPts;
    // updateMany, not update: the old findByIdAndUpdate silently did nothing for
    // an unknown id, while update would turn that into a P2025 500.
    await prisma.user.updateMany({
      where: { id: user_id },
      data: { loyalty_points: { increment: totalPts } },
    });

    // The ledger row has a real FK, so a Mongo-era user_id would fail the insert.
    if (!user_id || !(await prisma.user.findUnique({ where: { id: String(user_id) }, select: { id: true } }))) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    const orderRef = await safeOrderId(order_id);
    const txns = [];
    const txn = await prisma.loyaltyTransaction.create({
      data: {
        user_id: String(user_id), order_id: orderRef, type: 'earn', points: pts,
        description: description || `Points for ${rule}`,
      },
    });
    txns.push(txn);

    if (extraPts > 0) {
      const bonusTxn = await prisma.loyaltyTransaction.create({
        data: {
          user_id: String(user_id), order_id: orderRef, type: 'earn', points: extraPts,
          description: 'Bonus: order above ₹500',
        },
      });
      txns.push(bonusTxn);
    }

    res.status(201).json({ success: true, data: withIds(txns), total_points_earned: totalPts });
  } catch (err) { next(err); }
});

// ── POST /api/loyalty/redeem ──────────────────────────────────────────────
router.post('/redeem', protect, async (req, res, next) => {
  try {
    const { user_id, order_id, points, description } = req.body;
    const user = await prisma.user.findUnique({ where: { id: user_id } });
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.loyalty_points < points)
      return res.status(400).json({ success: false, message: 'Insufficient loyalty points' });
    await prisma.user.update({
      where: { id: user_id },
      data: { loyalty_points: { decrement: points } },
    });
    const txn = await prisma.loyaltyTransaction.create({
      data: {
        user_id: String(user_id), order_id: await safeOrderId(order_id), type: 'redeem', points: -points,
        description: description || 'Points redeemed',
      },
    });
    res.status(201).json({ success: true, data: withId(txn) });
  } catch (err) { next(err); }
});

// ── POST /api/loyalty/referral ────────────────────────────────────────────
router.post('/referral', protect, async (req, res, next) => {
  try {
    const { referrer_id, referred_email } = req.body;
    // Mongoose ran its `lowercase` setter on query values too, so the lookup was
    // case-insensitive in practice; do that explicitly now.
    const email = String(referred_email || '').toLowerCase().trim();
    const referred = await prisma.user.findFirst({ where: { email, role: 'customer' } });
    if (!referred) return res.status(404).json({ success: false, message: 'Referred user not found' });
    const pts = POINTS_RULES.referral;
    // updateMany first (no-op for an unknown id), then verify before the ledger
    // insert, which would otherwise fail the user_id foreign key.
    await prisma.user.updateMany({
      where: { id: referrer_id },
      data: { loyalty_points: { increment: pts } },
    });
    if (!referrer_id || !(await prisma.user.findUnique({ where: { id: String(referrer_id) }, select: { id: true } }))) {
      return res.status(404).json({ success: false, message: 'Referrer not found' });
    }
    const txn = await prisma.loyaltyTransaction.create({
      data: {
        user_id: String(referrer_id), type: 'earn', points: pts,
        description: `Referral bonus — referred ${referred_email}`,
      },
    });
    res.status(201).json({ success: true, data: withId(txn), points_earned: pts });
  } catch (err) { next(err); }
});

module.exports = router;