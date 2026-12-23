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
          <h2 style="font-size:20px;margin-bottom:8px;">Hi ${receiver_name || 'Friend'} 🎁</h2>
          <p style="color:#ccc;margin-bottom:20px;">${sender_name || 'Someone special'} sent you a gift card worth <strong style="color:#f97316;">₹${denomination}</strong>!</p>
          <div style="background:#1a1a1a;border:2px solid #f97316;border-radius:16px;padding:24px;text-align:center;margin:24px 0;">
            <p style="font-size:12px;color:#888;letter-spacing:0.2em;text-transform:uppercase;margin-bottom:8px;">Your Gift Card Code</p>
            <p style="font-size:32px;font-weight:900;letter-spacing:8px;color:#f97316;font-family:monospace;">${code}</p>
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

// order_id is client-supplied; the transaction table has a real FK now, so a
// purged order is stored as null instead of failing the insert.
const safeOrderId = async (value) => {
  if (!value) return null;
  const found = await prisma.order.findUnique({ where: { id: String(value) }, select: { id: true } });
  return found ? found.id : null;
};

// ── GET /api/gift-cards/validate/:code ────────────────────────────────────
// Returns card info for checkout validation — does NOT consume the card
router.get('/validate/:code', async (req, res, next) => {
  try {
    const card = await prisma.giftCard.findUnique({ where: { code: req.params.code.toUpperCase().trim() } });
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
        receiver_name: card.receiver_name,
        sender_name:   card.sender_name,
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

// ── GET /api/gift-cards/:id ───────────────────────────────────────────────
router.get('/:id', protect, async (req, res, next) => {
  try {
    const card = await prisma.giftCard.findUnique({ where: { id: req.params.id } });
    if (!card)
      return res.status(404).json({ success: false, message: 'Gift card not found' });
    res.json({ success: true, data: withId(card) });
  } catch (err) { next(err); }
});

// ── POST /api/gift-cards — purchase and email unique code to receiver ─────
router.post('/', async (req, res, next) => {
  try {
    const {
      denomination, sender_name, sender_email,
      receiver_name, receiver_email,
      purchased_by, recipient_name, recipient_contact, delivery_method,
    } = req.body;

    if (!denomination || denomination <= 0)
      return res.status(400).json({ success: false, message: 'Denomination required' });

    const finalReceiverEmail = receiver_email || recipient_contact;
    if (!finalReceiverEmail)
      return res.status(400).json({ success: false, message: 'Receiver email is required' });

    // The old Mongoose GiftCard schema cast these strings to numbers and lowercased the two
    // email fields via setters; Prisma applies neither, so do both here.
    const amount = Number(denomination);
    const lower = (value) => (value ? String(value).toLowerCase().trim() : null);

    const code = generateCode();
    const expiry_date = new Date();
    expiry_date.setFullYear(expiry_date.getFullYear() + 1);

    // Detect logged-in sender
    let sent_by_user_id = null;
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      try {
        const jwt  = require('jsonwebtoken');
        const prisma = require('../config/prisma');
        const decoded = jwt.verify(authHeader.split(' ')[1], process.env.JWT_SECRET);
        // users moved to Postgres in Phase 1; this used to read the Mongo copy.
        const u = await prisma.user.findUnique({ where: { id: decoded.id }, select: { id: true } });
        if (u) sent_by_user_id = u.id;
      } catch (_) { /* optional */ }
    }

    const card = await prisma.giftCard.create({
      data: {
        code,
        denomination: amount,
        balance:      amount,
        sender_name:   sender_name   || purchased_by,
        sender_email:  lower(sender_email),
        receiver_name: receiver_name || recipient_name,
        receiver_email: lower(finalReceiverEmail),
        purchased_by:  purchased_by  || sender_name,
        recipient_name: recipient_name || receiver_name,
        recipient_contact: finalReceiverEmail,
        delivery_method: delivery_method || 'email',
        expiry_date,
        sent_by_user_id,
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
router.post('/redeem', protect, async (req, res, next) => {
  try {
    const { code, amount_to_use, order_id } = req.body;

    if (!code)
      return res.status(400).json({ success: false, message: 'Gift card code is required' });

    const card = await prisma.giftCard.findFirst({ where: { code: code.toUpperCase().trim(), status: 'active' } });

    if (!card)
      return res.status(404).json({ success: false, message: 'Gift card not found, already used, or expired' });

    if (card.expiry_date && card.expiry_date < new Date()) {
      await prisma.giftCard.update({ where: { id: card.id }, data: { status: 'expired' } });
      return res.status(400).json({ success: false, message: 'Gift card has expired' });
    }

    // Determine how much to use
    const requestedAmount = amount_to_use ? parseFloat(amount_to_use) : card.balance;
    if (isNaN(requestedAmount) || requestedAmount <= 0)
      return res.status(400).json({ success: false, message: 'Invalid amount_to_use' });

    const amount_used = Math.min(requestedAmount, card.balance);
    const remaining_balance = parseFloat((card.balance - amount_used).toFixed(2));

    // Update card — mark used only when balance hits zero
    const fullyUsed = remaining_balance <= 0;
    const updated = await prisma.giftCard.update({
      where: { id: card.id },
      data: {
        balance: remaining_balance,
        ...(fullyUsed
          ? { status: 'used', redeemed_by_order_id: await safeOrderId(order_id), redeemed_at: new Date() }
          : {}),
      },
    });

    await prisma.giftCardTransaction.create({
      data: {
        gift_card_id: card.id,
        order_id:     await safeOrderId(order_id),
        amount_used,
      },
    });

    res.json({
      success: true,
      data: {
        amount_used,
        remaining_balance,
        status: updated.status,
        message: remaining_balance > 0
          ? `₹${amount_used.toFixed(2)} redeemed. Remaining balance: ₹${remaining_balance.toFixed(2)}`
          : 'Gift card fully redeemed.',
      },
    });
  } catch (err) { next(err); }
});

// ── GET /api/gift-cards/:id/transactions ─────────────────────────────────
router.get('/:id/transactions', protect, async (req, res, next) => {
  try {
    const txns = foldRelations(
      await prisma.giftCardTransaction.findMany({
        where: { gift_card_id: req.params.id },
        include: { order: { select: { id: true, order_number: true, total: true } } },
      }),
      { order_id: 'order' },
    );
    res.json({ success: true, data: txns });
  } catch (err) { next(err); }
});

module.exports = router;