const express    = require('express');
const router     = express.Router();
const crypto     = require('crypto');
const { Resend } = require('resend');
const prisma     = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
// Phase 6.3 Batch B: gift_cards / gift_card_transactions moved to Postgres.
const { protect, authorize } = require('../middleware/auth');

// ── Email (Resend) ────────────────────────────────────────────────────────
const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const sendGiftCardEmail = async ({ receiver_email, receiver_name, sender_name, code, denomination }) => {
  if (!process.env.RESEND_API_KEY) {
    console.log(`[GiftCard] Code ${code} for ${receiver_email} (Resend not configured)`);
    return;
  }
  try {
    await resend.emails.send({
      from:    process.env.RESEND_FROM || 'Biryani Box <no-reply@biryanibox.com>',
      to:      receiver_email,
      subject: `${sender_name || 'Someone'} sent you a Biryani Box Gift Card!`,
      html: `
        <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:40px;border-radius:20px;color:#fff;">
          <h1 style="color:#f97316;font-size:28px;margin-bottom:4px;">BIRYANI BOX</h1>
          <p style="color:#888;font-size:13px;margin-bottom:30px;">Gift Card</p>
          <h2 style="font-size:20px;margin-bottom:8px;">Hi ${escapeHtml(receiver_name || 'Friend')} 🎁</h2>
          <p style="color:#ccc;margin-bottom:20px;">${escapeHtml(sender_name || 'Someone special')} sent you a gift card worth <strong style="color:#f97316;">₹${escapeHtml(denomination)}</strong>!</p>
          <div style="background:#1a1a1a;border:2px solid #f97316;border-radius:16px;padding:24px;text-align:center;margin:24px 0;">
            <p style="font-size:12px;color:#888;letter-spacing:0.2em;text-transform:uppercase;margin-bottom:8px;">Your Gift Card Code</p>
            <p style="font-size:32px;font-weight:900;letter-spacing:8px;color:#f97316;font-family:monospace;">${escapeHtml(code)}</p>
          </div>
          <p style="color:#f97316;font-size:13px;font-weight:bold;margin-top:8px;">⚠️ One-time use only — this code becomes invalid after first use.</p>
          <p style="color:#888;font-size:12px;margin-top:8px;">Use this code at checkout on Biryani Box. Valid for 1 year.</p>
          <p style="color:#444;font-size:11px;margin-top:24px;">Do not share this code with anyone you don't trust.</p>
        </div>
      `,
    });
    console.log(`[GiftCard] Email sent to ${receiver_email}`);
  } catch (err) {
    console.error('[GiftCard] Email error:', err.message);
  }
};

// ── Generate unique code ──────────────────────────────────────────────────
const generateCode = () => {
  const seg = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `BB-${seg()}-${seg()}-${seg()}`;
};

const CODE_RE = /^BB-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/;
const normalizeCode = (raw) => String(raw || '').trim().toUpperCase();
const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '');

// A gift card is worth real money, so who may see or spend it matters:
//  - managers/owners administer every card (issuing, listing, support),
//  - the recipient may view and spend their card,
//  - the sender may view the card they bought (it is listed under /sent).
const MANAGER_ROLES = ['owner', 'manager'];
const isStaff = (user) => MANAGER_ROLES.includes(user?.role);
const sameEmail = (a, b) => !!a && !!b && String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
const canViewCard = (card, user) =>
  isStaff(user)
  || card.sent_by_user_id === user.id
  || sameEmail(card.receiver_email, user.email)
  || sameEmail(card.sender_email, user.email);
const canRedeemCard = (card, user) =>
  isStaff(user) || sameEmail(card.receiver_email, user.email);

// order_id is client-supplied; the transaction table has a real FK now, so a
// purged order is stored as null instead of failing the insert.
const safeOrderId = async (value) => {
  if (!value) return null;
  const found = await prisma.order.findUnique({ where: { id: String(value) }, select: { id: true } });
  return found ? found.id : null;
};

// ── GET /api/gift-cards/validate/:code ────────────────────────────────────
// Returns balance info for checkout validation — does NOT consume the card and
// never exposes sender/receiver details to an unauthenticated caller.
router.get('/validate/:code', async (req, res, next) => {
  try {
    const code = normalizeCode(req.params.code);
    if (!CODE_RE.test(code))
      return res.status(404).json({ success: false, message: 'Gift card not found' });

    const card = await prisma.giftCard.findUnique({ where: { code } });
    if (!card)
      return res.status(404).json({ success: false, message: 'Gift card not found' });
    if (card.status !== 'active')
      return res.status(400).json({ success: false, message: `Gift card is ${card.status}` });
    if (card.expiry_date && card.expiry_date < new Date()) {
      await prisma.giftCard.update({ where: { id: card.id }, data: { status: 'expired' } });
      return res.status(400).json({ success: false, message: 'Gift card has expired' });
    }
    res.json({
      success: true,
      data: {
        code:         card.code,
        balance:      card.balance,
        denomination: card.denomination,
        status:       card.status,
      },
    });
  } catch (err) { next(err); }
});

// ── GET /api/gift-cards  (admin only) ────────────────────────────────────
router.get('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const cards = withIds(await prisma.giftCard.findMany({ orderBy: { created_at: 'desc' } }));
    res.json({ success: true, count: cards.length, data: cards });
  } catch (err) { next(err); }
});

// ── GET /api/gift-cards/my — active cards with receiver_email = logged-in user ──
router.get('/my', protect, async (req, res, next) => {
  try {
    const cards = withIds(await prisma.giftCard.findMany({
      where: {
        receiver_email: req.user.email,
        status: 'active',
      },
      orderBy: { created_at: 'desc' },
    }));
    res.json({ success: true, data: cards });
  } catch (err) { next(err); }
});

// ── GET /api/gift-cards/sent — cards purchased by logged-in user ──────────
router.get('/sent', protect, async (req, res, next) => {
  try {
    const cards = withIds(await prisma.giftCard.findMany({
      where: {
        sent_by_user_id: req.user.id,
      },
      orderBy: { created_at: 'desc' },
    }));
    res.json({ success: true, data: cards });
  } catch (err) { next(err); }
});

// ── GET /api/gift-cards/:id — owner of the card or staff only ─────────────
router.get('/:id', protect, async (req, res, next) => {
  try {
    const card = await prisma.giftCard.findUnique({ where: { id: req.params.id } });
    if (!card)
      return res.status(404).json({ success: false, message: 'Gift card not found' });
    if (!canViewCard(card, req.user))
      return res.status(403).json({ success: false, message: 'Not authorized to view this gift card' });
    res.json({ success: true, data: withId(card) });
  } catch (err) { next(err); }
});

// ── POST /api/gift-cards — staff-issued gift card ─────────────────────────
// This endpoint mints an active, spendable balance with no payment step, so it
// must never be open to the public or to customers: issuance is restricted to
// owners/managers (front desk / campaign grants) and capped per card.
const MAX_DENOMINATION = 50000;
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const {
      denomination, sender_name, sender_email,
      receiver_name, receiver_email,
      purchased_by, recipient_name, recipient_contact, delivery_method,
    } = req.body;

    const amount = Number(denomination);
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_DENOMINATION)
      return res.status(400).json({ success: false, message: `Denomination must be between 1 and ${MAX_DENOMINATION}` });

    const finalReceiverEmail = String(receiver_email || recipient_contact || '').trim().toLowerCase();
    if (!finalReceiverEmail || !isValidEmail(finalReceiverEmail))
      return res.status(400).json({ success: false, message: 'A valid receiver email is required' });

    if (sender_email && !isValidEmail(String(sender_email).trim().toLowerCase()))
      return res.status(400).json({ success: false, message: 'Enter a valid sender email address' });

    const lower = (value) => (value ? String(value).toLowerCase().trim() : null);

    const code = generateCode();
    const expiry_date = new Date();
    expiry_date.setFullYear(expiry_date.getFullYear() + 1);

    const card = await prisma.giftCard.create({
      data: {
        code,
        denomination: amount,
        balance:      amount,
        sender_name:   sender_name   || purchased_by,
        sender_email:  lower(sender_email),
        receiver_name: receiver_name || recipient_name,
        receiver_email: finalReceiverEmail,
        purchased_by:  purchased_by  || sender_name,
        recipient_name: recipient_name || receiver_name,
        recipient_contact: finalReceiverEmail,
        delivery_method: delivery_method || 'email',
        expiry_date,
        // The issuing staff member is recorded as the sender account.
        sent_by_user_id: req.user.id,
      },
    });

    // Send email asynchronously
    sendGiftCardEmail({
      receiver_email: finalReceiverEmail,
      receiver_name:  receiver_name || recipient_name || 'Friend',
      sender_name:    sender_name   || purchased_by   || 'Someone',
      code,
      denomination:   amount,
    }).then(() => {
      prisma.giftCard.update({ where: { id: card.id }, data: { email_sent: true } }).catch(() => {});
    });

    res.status(201).json({ success: true, data: withId(card) });
  } catch (err) { next(err); }
});

// ── POST /api/gift-cards/redeem — Supports partial or full use ─────────────
// Pass `amount_to_use` to deduct a specific amount. If omitted, full balance used.
// Card stays 'active' until balance reaches 0, then marked 'used'.
// Recipient (or staff) only; balance updates are claimed atomically so two
// concurrent requests cannot spend the same rupees twice.
router.post('/redeem', protect, async (req, res, next) => {
  try {
    const { code, amount_to_use, order_id } = req.body;

    if (!code)
      return res.status(400).json({ success: false, message: 'Gift card code is required' });

    const card = await prisma.giftCard.findFirst({ where: { code: normalizeCode(code), status: 'active' } });

    if (!card)
      return res.status(404).json({ success: false, message: 'Gift card not found, already used, or expired' });

    if (!canRedeemCard(card, req.user))
      return res.status(403).json({ success: false, message: 'Not authorized to redeem this gift card' });

    if (card.expiry_date && card.expiry_date < new Date()) {
      await prisma.giftCard.update({ where: { id: card.id }, data: { status: 'expired' } });
      return res.status(400).json({ success: false, message: 'Gift card has expired' });
    }

    // Determine how much to use
    const requestedAmount = amount_to_use !== undefined && amount_to_use !== null && amount_to_use !== ''
      ? Number(amount_to_use)
      : card.balance;
    if (!Number.isFinite(requestedAmount) || requestedAmount <= 0)
      return res.status(400).json({ success: false, message: 'Invalid amount_to_use' });

    const orderRef = await safeOrderId(order_id);

    const result = await prisma.$transaction(async (tx) => {
      const fresh = await tx.giftCard.findUnique({ where: { id: card.id } });
      if (!fresh || fresh.status !== 'active') {
        throw Object.assign(new Error('Gift card is no longer active'), { statusCode: 409 });
      }
      if (fresh.expiry_date && fresh.expiry_date < new Date()) {
        throw Object.assign(new Error('Gift card has expired'), { statusCode: 400 });
      }

      const amountUsed = Math.min(requestedAmount, fresh.balance);
      if (!(amountUsed > 0)) throw Object.assign(new Error('Gift card has no balance'), { statusCode: 400 });

      const remaining = parseFloat((fresh.balance - amountUsed).toFixed(2));
      const fullyUsed = remaining <= 0;

      const claimed = await tx.giftCard.updateMany({
        where: { id: card.id, status: 'active', balance: fresh.balance },
        data: {
          balance: remaining,
          ...(fullyUsed
            ? { status: 'used', redeemed_by_order_id: orderRef, redeemed_at: new Date() }
            : {}),
        },
      });
      if (claimed.count === 0) {
        throw Object.assign(new Error('Gift card was updated by another request. Please try again.'), { statusCode: 409 });
      }

      await tx.giftCardTransaction.create({
        data: {
          gift_card_id: card.id,
          order_id:     orderRef,
          amount_used:  amountUsed,
        },
      });

      return {
        amount_used: amountUsed,
        remaining_balance: remaining,
        status: fullyUsed ? 'used' : 'active',
      };
    });

    res.json({
      success: true,
      data: {
        ...result,
        message: result.remaining_balance > 0
          ? `₹${result.amount_used.toFixed(2)} redeemed. Remaining balance: ₹${result.remaining_balance.toFixed(2)}`
          : 'Gift card fully redeemed.',
      },
    });
  } catch (err) {
    if (err?.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
});

// ── GET /api/gift-cards/:id/transactions — card owner or staff only ───────
router.get('/:id/transactions', protect, async (req, res, next) => {
  try {
    const card = await prisma.giftCard.findUnique({ where: { id: req.params.id } });
    if (!card)
      return res.status(404).json({ success: false, message: 'Gift card not found' });
    if (!canViewCard(card, req.user))
      return res.status(403).json({ success: false, message: 'Not authorized to view this gift card' });

    const txns = foldRelations(
      await prisma.giftCardTransaction.findMany({
        where: { gift_card_id: card.id },
        include: { order: { select: { id: true, order_number: true, total: true } } },
      }),
      { order_id: 'order' },
    );
    res.json({ success: true, data: txns });
  } catch (err) { next(err); }
});

module.exports = router;
