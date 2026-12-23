// Server-side order discounts (closes A-01).
//
// Before this module the storefront sent `coupon_discount` / `gift_card_discount`
// straight to the order API and the server only clamped them: any caller could
// zero out an order, reward codes were minted in browser localStorage and never
// verified, and gift cards were never debited by the order itself. Everything
// now flows through here:
//
//   resolveOrderDiscounts  — validates the coupon code / gift card and computes
//                            the discount from database values, never the price.
//   consumeDiscounts        — claims the coupon and debits the gift card inside
//                            the caller's transaction, guarded so a double-spend
//                            loses the race instead of going negative.
//   recordOrderSpend        — books the paid total toward the ₹1000 reward
//                            milestone and issues the ₹200 coupon server-side.
//   releaseOrderDiscounts   — reverses all three when an order is cancelled.
//   getRewardsSummary       — the single source the customer UI reads.
//
// Money is rounded to paise at every step so the order total and the stored
// rows always agree.

const crypto = require('crypto');
const prisma = require('../config/prisma');

const REWARD_MILESTONE = 1000;
const REWARD_AMOUNT = 200;
const REWARD_VALID_MONTHS = 12;
const COUPON_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

const orderError = (statusCode, code, message) => {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
};

// Cryptographically random reward code, e.g. BB-RW-7K3M-Q9XD. A code is now
// the only thing standing between a stranger and ₹200 off, so it must not be
// predictable from the user id like the old `BB-<user>-C<cycle>-<random>` codes.
const generateCouponCode = async (db) => {
  const pick = (bytes, offset) => COUPON_CODE_CHARS[bytes[offset] % COUPON_CODE_CHARS.length];
  for (let attempt = 0; attempt < 8; attempt++) {
    const bytes = crypto.randomBytes(8);
    const code = `BB-RW-${pick(bytes, 0)}${pick(bytes, 1)}${pick(bytes, 2)}${pick(bytes, 3)}-${pick(bytes, 4)}${pick(bytes, 5)}${pick(bytes, 6)}${pick(bytes, 7)}`;
    const clash = await db.coupon.findUnique({ where: { code }, select: { id: true } });
    if (!clash) return code;
  }
  // 32^8 ≈ 1.1 × 10^12 combinations — reaching here means something is very wrong.
  throw orderError(500, 'COUPON_CODE_EXHAUSTED', 'Could not generate a reward code — please try again.');
};

// Pure calculation, exported so it can be tested without a database.
const computeCouponDiscount = (coupon, subtotal) => {
  const base = round2(Math.max(0, Number(subtotal) || 0));
  const minOrder = Number(coupon.min_order) || 0;
  if (base < minOrder) {
    throw orderError(400, 'COUPON_MIN_ORDER', `This reward code needs a minimum order of ₹${minOrder}.`);
  }
  let discount = Number(coupon.amount) || 0;
  const percent = Number(coupon.percent) || 0;
  if (percent > 0) discount = Math.max(discount, (base * percent) / 100);
  if (coupon.max_discount != null) discount = Math.min(discount, Number(coupon.max_discount));
  discount = round2(Math.min(discount, base));
  if (discount <= 0) throw orderError(400, 'COUPON_INVALID', 'This reward code has no discount value.');
  return discount;
};

// The user may ask for a partial gift-card amount; it can never exceed what is
// left on the card or what is still payable after the coupon.
const computeGiftApplied = (balance, requested, remainingPayable) => {
  const cardBalance = round2(Math.max(0, Number(balance) || 0));
  const ceiling = round2(Math.max(0, Number(remainingPayable) || 0));
  const hasRequested = requested !== undefined && requested !== null && String(requested).trim() !== '';
  let want = cardBalance;
  if (hasRequested) {
    const parsed = Number(requested);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      throw orderError(400, 'GIFT_CARD_AMOUNT_INVALID', 'Enter a valid gift card amount.');
    }
    want = round2(parsed);
  }
  const applied = round2(Math.min(want, cardBalance, ceiling));
  if (applied <= 0) {
    throw orderError(400, 'GIFT_CARD_NOTHING_TO_APPLY', 'There is nothing left on this order for the gift card to cover.');
  }
  return applied;
};

const serializeCoupon = (coupon) => {
  const expired = coupon.status === 'active'
    && coupon.expires_at
    && new Date(coupon.expires_at).getTime() < Date.now();
  const status = expired ? 'expired' : coupon.status;
  return {
    id: coupon.id,
    _id: coupon.id,
    code: coupon.code,
    amount: coupon.amount,
    percent: coupon.percent,
    min_order: coupon.min_order,
    max_discount: coupon.max_discount,
    source: coupon.source,
    cycle: coupon.cycle,
    status,
    is_used: status === 'used',
    earned_order_id: coupon.earned_order_id,
    issued_at: coupon.issued_at,
    expires_at: coupon.expires_at,
    used_at: coupon.used_at,
    used_order_id: coupon.used_order_id,
  };
};

/**
 * Validate the codes a customer sent with an order and return the discounts
 * computed from the database. Never trusts a client-sent amount.
 *
 * A guest / staff-POS caller has no customer id: any code they send is refused
 * rather than silently honoured, so discounts cannot ride on a staff session.
 */
const resolveOrderDiscounts = async ({ userId, subtotal, couponCode, giftCardCode, requestedGiftAmount }) => {
  const result = {
    coupon: null,
    couponDiscount: 0,
    couponCode: null,
    giftCard: null,
    giftDiscount: 0,
    giftCardCode: null,
  };

  const normalizedCoupon = String(couponCode || '').trim().toUpperCase();
  const normalizedGift = String(giftCardCode || '').trim().toUpperCase();
  if (!normalizedCoupon && !normalizedGift) return result;

  if (!userId) {
    throw orderError(400, 'DISCOUNT_REQUIRES_ACCOUNT', 'Sign in to use a reward code or gift card.');
  }

  const base = round2(Math.max(0, Number(subtotal) || 0));
  if (base <= 0) {
    throw orderError(400, 'DISCOUNT_NOTHING_TO_APPLY', 'There is nothing on this order to discount.');
  }

  if (normalizedCoupon) {
    const coupon = await prisma.coupon.findUnique({ where: { code: normalizedCoupon } });
    if (!coupon) throw orderError(400, 'COUPON_INVALID', 'That reward code is not valid.');
    if (coupon.user_id && coupon.user_id !== userId) {
      throw orderError(403, 'COUPON_NOT_YOURS', 'That reward code belongs to another account.');
    }
    if (coupon.status === 'used') throw orderError(400, 'COUPON_USED', 'This reward code has already been used.');
    if (coupon.status !== 'active') throw orderError(400, 'COUPON_INACTIVE', 'This reward code is no longer active.');
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now()) {
      throw orderError(400, 'COUPON_EXPIRED', 'This reward code has expired.');
    }
    const discount = computeCouponDiscount(coupon, base);
    result.coupon = coupon;
    result.couponCode = coupon.code;
    result.couponDiscount = discount;
  }

  if (normalizedGift) {
    const card = await prisma.giftCard.findUnique({ where: { code: normalizedGift } });
    if (!card) throw orderError(400, 'GIFT_CARD_INVALID', 'That gift card code is not valid.');
    if (card.status !== 'active') {
      throw orderError(400, 'GIFT_CARD_INACTIVE', `This gift card is ${card.status}.`);
    }
    if (card.expiry_date && new Date(card.expiry_date).getTime() < Date.now()) {
      await prisma.giftCard
        .update({ where: { id: card.id }, data: { status: 'expired' } })
        .catch(() => {});
      throw orderError(400, 'GIFT_CARD_EXPIRED', 'This gift card has expired.');
    }
    const balance = round2(card.balance);
    if (balance <= 0) throw orderError(400, 'GIFT_CARD_EMPTY', 'This gift card has no balance left.');
    const remainingAfterCoupon = round2(Math.max(0, base - result.couponDiscount));
    const applied = computeGiftApplied(balance, requestedGiftAmount, remainingAfterCoupon);
    result.giftCard = card;
    result.giftCardCode = card.code;
    result.giftDiscount = applied;
  }

  return result;
};

/**
 * Claim the resolved discounts inside the caller's order transaction. Both
 * writes are guarded (`status = active`, `balance >= amount`) so two orders
 * racing for the same coupon / gift card cannot both succeed.
 */
const consumeDiscounts = async (tx, { coupon, couponDiscount, giftCard, giftDiscount, orderId }) => {
  if (coupon && couponDiscount > 0) {
    const claim = await tx.coupon.updateMany({
      where: { id: coupon.id, status: 'active' },
      data: { status: 'used', used_at: new Date(), used_order_id: orderId },
    });
    if (claim.count !== 1) {
      throw orderError(409, 'COUPON_USED', 'This reward code has already been used.');
    }
  }

  if (giftCard && giftDiscount > 0) {
    const debit = await tx.giftCard.updateMany({
      where: { id: giftCard.id, status: 'active', balance: { gte: giftDiscount } },
      data: { balance: { decrement: giftDiscount } },
    });
    if (debit.count !== 1) {
      throw orderError(409, 'GIFT_CARD_INSUFFICIENT', 'The gift card balance changed — please refresh and try again.');
    }
    const after = await tx.giftCard.findUnique({ where: { id: giftCard.id }, select: { balance: true } });
    if (after && round2(after.balance) <= 0) {
      await tx.giftCard.update({
        where: { id: giftCard.id },
        data: { balance: 0, status: 'used', redeemed_by_order_id: orderId, redeemed_at: new Date() },
      });
    }
    await tx.giftCardTransaction.create({
      data: { gift_card_id: giftCard.id, order_id: orderId, amount_used: giftDiscount },
    });
  }
};

/**
 * Book `amount` toward the user's lifetime spend and issue one ₹200 reward
 * coupon for every ₹1000 milestone the new total crosses. Runs inside the
 * order transaction (`db` is the tx client); the SELECT ... FOR UPDATE on the
 * user row serialises concurrent orders for the same customer so two orders
 * cannot both claim the same milestone.
 *
 * A ledger row keyed by order id records exactly what the order added (an
 * add-on merge grows the same row), which is what releaseOrderDiscounts
 * reverses on cancel.
 */
const recordOrderSpend = async (db, { userId, amount, orderId }) => {
  const spend = round2(amount);
  if (!userId || spend <= 0) return { coupons: [], totalSpent: null };

  const rows = await db.$queryRaw`SELECT id, total_spent FROM users WHERE id = ${userId} FOR UPDATE`;
  const userRow = Array.isArray(rows) ? rows[0] : null;
  if (!userRow) return { coupons: [], totalSpent: null };

  const before = round2(userRow.total_spent);
  const after = round2(before + spend);

  if (orderId) {
    const existing = await db.rewardLedger.findUnique({ where: { order_id: orderId } });
    if (existing) {
      if (!existing.reversed) {
        await db.rewardLedger.update({
          where: { id: existing.id },
          data: { amount: round2(existing.amount + spend) },
        });
      }
    } else {
      await db.rewardLedger.create({
        data: { user_id: userId, order_id: orderId, amount: spend },
      });
    }
  }

  await db.user.update({ where: { id: userId }, data: { total_spent: { increment: spend } } });

  const prevCycles = Math.floor(before / REWARD_MILESTONE);
  const newCycles = Math.floor(after / REWARD_MILESTONE);
  const coupons = [];
  if (newCycles > prevCycles) {
    for (let cycle = prevCycles + 1; cycle <= newCycles; cycle++) {
      // Any row for this cycle (even a revoked one) means the milestone was
      // already paid out — a cancelled-and-reordered cycle must not double-issue.
      const existingCycle = await db.coupon.findFirst({
        where: { user_id: userId, source: 'reward', cycle },
        select: { id: true },
      });
      if (existingCycle) continue;
      const expires = new Date();
      expires.setMonth(expires.getMonth() + REWARD_VALID_MONTHS);
      const created = await db.coupon.create({
        data: {
          code: await generateCouponCode(db),
          user_id: userId,
          amount: REWARD_AMOUNT,
          percent: 0,
          min_order: 0,
          source: 'reward',
          cycle,
          status: 'active',
          earned_order_id: orderId || null,
          expires_at: expires,
        },
      });
      coupons.push(serializeCoupon(created));
    }
  }

  return { coupons, totalSpent: after };
};

/**
 * Reverse everything an order claimed: put the coupon back, refund the gift
 * card, and undo the spend it added (revoking any coupon that spend unlocked).
 * Idempotent — safe to call from every cancellation path.
 */
const releaseOrderDiscounts = async (order) => {
  if (!order || !order.id) return;

  await prisma.$transaction(async (tx) => {
    // 1. Coupon used on this order goes back to the customer.
    const usedCoupons = await tx.coupon.findMany({
      where: { used_order_id: order.id, status: 'used' },
    });
    for (const coupon of usedCoupons) {
      const expired = coupon.expires_at && new Date(coupon.expires_at).getTime() < Date.now();
      await tx.coupon.update({
        where: { id: coupon.id },
        data: {
          status: expired ? 'expired' : 'active',
          used_at: null,
          used_order_id: null,
        },
      });
    }

    // 2. Gift card debit recorded for this order goes back onto the card.
    const debits = await tx.giftCardTransaction.findMany({ where: { order_id: order.id } });
    for (const debit of debits) {
      const refund = round2(debit.amount_used);
      if (refund <= 0) continue;
      await tx.giftCard.update({
        where: { id: debit.gift_card_id },
        data: { balance: { increment: refund } },
      });
      await tx.giftCard.updateMany({
        where: { id: debit.gift_card_id, status: 'used', redeemed_by_order_id: order.id },
        data: { status: 'active', redeemed_by_order_id: null, redeemed_at: null },
      });
      await tx.giftCardTransaction.delete({ where: { id: debit.id } }).catch(() => {});
    }

    // 3. Spend ledger: take this order's amount back out of total_spent and
    //    revoke the coupons it unlocked (unused ones are removed outright).
    if (order.customer_id) {
      const ledger = await tx.rewardLedger.findUnique({ where: { order_id: order.id } });
      if (ledger && !ledger.reversed) {
        await tx.rewardLedger.update({ where: { id: ledger.id }, data: { reversed: true } });
        const rows = await tx.$queryRaw`SELECT id, total_spent FROM users WHERE id = ${ledger.user_id} FOR UPDATE`;
        const userRow = Array.isArray(rows) ? rows[0] : null;
        if (userRow) {
          const next = round2(Math.max(0, round2(userRow.total_spent) - round2(ledger.amount)));
          await tx.user.update({ where: { id: ledger.user_id }, data: { total_spent: next } });
        }
        const earned = await tx.coupon.findMany({ where: { earned_order_id: order.id } });
        for (const coupon of earned) {
          if (coupon.status === 'active' && !coupon.used_order_id) {
            await tx.coupon.delete({ where: { id: coupon.id } });
          } else {
            await tx.coupon.update({ where: { id: coupon.id }, data: { status: 'revoked' } });
          }
        }
      }
    }
  });
};

/**
 * Everything the customer Rewards UI needs, from one place: lifetime spend,
 * milestone progress, active / past coupons and recent spend rows.
 */
const getRewardsSummary = async (userId) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, total_spent: true, loyalty_points: true },
  });
  if (!user) throw orderError(404, 'USER_NOT_FOUND', 'User not found.');

  // Lazily flip coupons that passed their expiry so they land in the used /
  // expired list instead of being offered at checkout.
  await prisma.coupon
    .updateMany({
      where: { user_id: userId, status: 'active', expires_at: { lt: new Date() } },
      data: { status: 'expired' },
    })
    .catch(() => {});

  const [active, past, recentSpend] = await Promise.all([
    prisma.coupon.findMany({
      where: { user_id: userId, status: 'active' },
      orderBy: { issued_at: 'desc' },
    }),
    prisma.coupon.findMany({
      where: { user_id: userId, status: { in: ['used', 'expired', 'revoked'] } },
      orderBy: { issued_at: 'desc' },
      take: 30,
    }),
    prisma.rewardLedger.findMany({
      where: { user_id: userId, reversed: false },
      orderBy: { created_at: 'desc' },
      take: 10,
    }),
  ]);

  const totalSpent = round2(user.total_spent);
  const milestonesEarned = Math.floor(totalSpent / REWARD_MILESTONE);
  const nextMilestone = (milestonesEarned + 1) * REWARD_MILESTONE;
  const spendToNext = round2(Math.max(0, nextMilestone - totalSpent));
  const towardNext = totalSpent - milestonesEarned * REWARD_MILESTONE;

  return {
    total_spent: totalSpent,
    milestone: REWARD_MILESTONE,
    reward_amount: REWARD_AMOUNT,
    milestones_earned: milestonesEarned,
    next_milestone: nextMilestone,
    spend_to_next: spendToNext,
    progress_pct: Math.min(100, round2((towardNext / REWARD_MILESTONE) * 100)),
    loyalty_points: user.loyalty_points,
    coupons: active.map(serializeCoupon),
    used_coupons: past.map(serializeCoupon),
    recent_spend: recentSpend.map((row) => ({
      id: row.id,
      order_id: row.order_id,
      amount: row.amount,
      date: row.created_at,
    })),
  };
};

module.exports = {
  REWARD_MILESTONE,
  REWARD_AMOUNT,
  resolveOrderDiscounts,
  consumeDiscounts,
  recordOrderSpend,
  releaseOrderDiscounts,
  getRewardsSummary,
  // Pure helpers — exported for tests
  computeCouponDiscount,
  computeGiftApplied,
  serializeCoupon,
};
