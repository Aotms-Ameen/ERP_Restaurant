const express = require('express');
const prisma = require('../config/prisma');
const { optionalProtect } = require('../middleware/auth');
const razorpay = require('../services/razorpayService');
const { promotePaidDeliveryOrder } = require('../services/orderPlacement');

const router = express.Router();

// Money is stored in rupees on Order and in paise at Razorpay — convert once.
const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);

/**
 * A signed-in customer may only pay their own order. A guest order (placed from
 * a table QR, so customer_id is null) can be paid by whoever scanned the table.
 */
const authorizeOrder = (req, order) => {
  if (!order.customer_id) return null;
  if (!req.user) return 'Sign in to pay for this order.';
  if (String(req.user.id) !== String(order.customer_id)) return 'This order belongs to another customer.';
  return null;
};

const loadOrder = async (orderId) => {
  if (!orderId) return null;
  return prisma.order.findUnique({
    where: { id: String(orderId) },
    select: {
      id: true, order_number: true, total: true, status: true, payment_status: true,
      payment_method: true, customer_id: true, customer_name: true,
      customer_email: true, customer_phone: true,
    },
  });
};

// ── POST /api/payments/create ────────────────────────────────────────────────
// Called right after the order row exists. Returns what checkout.js needs to
// open the Razorpay modal; the amount always comes from the order row, never
// from the request body.
router.post('/create', optionalProtect, async (req, res, next) => {
  try {
    const order = await loadOrder(req.body.order_id || req.body.orderId);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const denied = authorizeOrder(req, order);
    if (denied) return res.status(403).json({ success: false, message: denied });

    if (order.status === 'cancelled') {
      return res.status(409).json({ success: false, message: 'This order was cancelled.' });
    }
    if (order.payment_status === 'paid') {
      return res.status(409).json({ success: false, code: 'ALREADY_PAID', message: 'This order is already paid.' });
    }
    if (order.payment_status === 'refunded') {
      return res.status(409).json({ success: false, code: 'ALREADY_REFUNDED', message: 'This order has already been refunded.' });
    }

    const amount = toPaise(order.total);
    if (!(amount > 0)) {
      return res.status(400).json({ success: false, message: 'This order has nothing to pay.' });
    }
    if (amount < razorpay.MIN_AMOUNT_PAISE) {
      return res.status(400).json({
        success: false,
        code: 'AMOUNT_TOO_SMALL',
        message: `Razorpay's minimum charge is ₹1.00 and this order is ₹${Number(order.total || 0).toFixed(2)}.`,
      });
    }

    const existing = await prisma.payment.findUnique({ where: { order_id: order.id } });

    // Retrying after closing the modal should reuse the provider order instead
    // of leaving a trail of abandoned ones.
    if (existing && existing.status === 'created' && existing.amount === amount) {
      return res.json({
        success: true,
        data: {
          key_id: razorpay.keyId(),
          razorpay_order_id: existing.provider_order_id,
          amount: existing.amount,
          currency: existing.currency,
          mode: razorpay.mode(),
          order: { id: order.id, number: order.order_number, total: order.total },
        },
      });
    }

    const providerOrder = await razorpay.createOrder({
      amount,
      receipt: order.order_number || order.id,
      notes: { order_id: order.id, order_number: order.order_number || '' },
    });

    const payload = {
      order_id: order.id,
      user_id: req.user?.id || null,
      provider: 'razorpay',
      provider_order_id: providerOrder.id,
      provider_payment_id: null,
      signature: null,
      amount,
      currency: providerOrder.currency || 'INR',
      status: 'created',
      method: null,
      verified_at: null,
      error_code: null,
      error_message: null,
    };

    const payment = existing
      ? await prisma.payment.update({ where: { order_id: order.id }, data: payload })
      : await prisma.payment.create({ data: payload });

    res.json({
      success: true,
      data: {
        key_id: razorpay.keyId(),
        razorpay_order_id: payment.provider_order_id,
        amount: payment.amount,
        currency: payment.currency,
        mode: razorpay.mode(),
        order: { id: order.id, number: order.order_number, total: order.total },
      },
    });
  } catch (err) { next(err); }
});

// ── POST /api/payments/verify ────────────────────────────────────────────────
// The modal's handler payload. Signature proves the payment is real; the extra
// provider lookup proves the amount and captured state match our order.
router.post('/verify', optionalProtect, async (req, res, next) => {
  try {
    const {
      order_id: orderId,
      razorpay_order_id: providerOrderId,
      razorpay_payment_id: providerPaymentId,
      razorpay_signature: signature,
    } = req.body || {};

    const order = await loadOrder(orderId);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const denied = authorizeOrder(req, order);
    if (denied) return res.status(403).json({ success: false, message: denied });

    if (order.status === 'cancelled') {
      return res.status(409).json({ success: false, code: 'ORDER_CANCELLED', message: 'This order was cancelled — payment cannot be accepted.' });
    }
    if (order.payment_status === 'refunded') {
      return res.status(409).json({ success: false, code: 'ALREADY_REFUNDED', message: 'This order has already been refunded.' });
    }

    const payment = await prisma.payment.findUnique({ where: { order_id: order.id } });
    if (!payment || payment.provider_order_id !== providerOrderId) {
      return res.status(400).json({ success: false, message: 'No payment session matches this order. Start the payment again.' });
    }
    if (payment.status === 'paid') {
      // Retry the post-payment placement in case the first attempt failed and
      // the webhook is not configured — never leave a paid order unplaced.
      try {
        await promotePaidDeliveryOrder(order.id);
      } catch (placeErr) {
        console.error('[Payments] The paid delivery order was not placed:', placeErr.message);
      }
      return res.json({
        success: true,
        data: { status: 'paid', amount: payment.amount, method: payment.method, paid_at: payment.verified_at, already: true },
      });
    }

    if (!razorpay.verifyCheckoutSignature({
      razorpay_order_id: providerOrderId,
      razorpay_payment_id: providerPaymentId,
      razorpay_signature: signature,
    })) {
      await prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'failed', error_code: 'SIGNATURE_MISMATCH', error_message: 'Signature verification failed' },
      });
      return res.status(400).json({ success: false, code: 'SIGNATURE_MISMATCH', message: 'Payment could not be verified. Nothing was charged to this order.' });
    }

    // Signature alone says Razorpay signed it; the provider read confirms the
    // amount and captured state. Fail closed when the provider cannot be read:
    // the signed webhook will confirm the payment once Razorpay reports it.
    let providerPayment = null;
    try {
      providerPayment = await razorpay.fetchPayment(providerPaymentId);
    } catch (providerErr) {
      console.error('[Payments] Could not re-read payment:', providerErr.message);
      return res.status(502).json({
        success: false,
        code: 'PROVIDER_UNAVAILABLE',
        message: 'Could not confirm the payment with Razorpay right now. If money was deducted it will be confirmed automatically — please do not pay again.',
      });
    }

    if (providerPayment.order_id !== providerOrderId || Number(providerPayment.amount) !== payment.amount) {
      return res.status(400).json({ success: false, message: 'Payment does not match this order.' });
    }
    if (!['captured', 'authorized'].includes(providerPayment.status)) {
      return res.status(402).json({ success: false, message: 'Payment is not complete yet. Please retry in a moment.' });
    }

    const verifiedAt = new Date();
    const updated = await prisma.$transaction([
      prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: 'paid',
          provider_payment_id: providerPaymentId,
          signature,
          method: providerPayment.method || null,
          verified_at: verifiedAt,
          error_code: null,
          error_message: null,
        },
      }),
      prisma.order.update({
        where: { id: order.id },
        data: { payment_status: 'paid', paid_at: order.status === 'served' ? verifiedAt : undefined },
      }),
    ]);

    // A delivery order is only placed once its payment is confirmed — hand it
    // to the kitchen now that the money is in. Never fail the payment response
    // because of a downstream booking hiccup; the webhook retries the same call.
    try {
      await promotePaidDeliveryOrder(order.id);
    } catch (placeErr) {
      console.error('[Payments] The paid delivery order was not placed:', placeErr.message);
    }

    res.json({
      success: true,
      data: {
        status: 'paid',
        amount: updated[0].amount,
        method: updated[0].method,
        payment_id: providerPaymentId,
        paid_at: updated[0].verified_at,
      },
    });
  } catch (err) { next(err); }
});

// ── GET /api/payments/config ─────────────────────────────────────────────────
// Public, secret-free view of the payment setup so staff screens and the cart
// can badge "test mode" instead of discovering it from a charge. Never returns
// the key itself or any secret.
router.get('/config', (req, res) => {
  res.json({
    success: true,
    data: {
      configured: razorpay.isConfigured(),
      webhook_configured: razorpay.isWebhookConfigured(),
      mode: razorpay.mode(),
      currency: 'INR',
      min_amount_paise: razorpay.MIN_AMOUNT_PAISE,
    },
  });
});

// ── GET /api/payments/order/:orderId ─────────────────────────────────────────
// Lets the tracker and the success banner show "paid" / "payment pending".
router.get('/order/:orderId', optionalProtect, async (req, res, next) => {
  try {
    const order = await loadOrder(req.params.orderId);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const denied = authorizeOrder(req, order);
    if (denied) return res.status(403).json({ success: false, message: denied });

    const payment = await prisma.payment.findUnique({ where: { order_id: order.id } });
    res.json({
      success: true,
      data: {
        order_id: order.id,
        payment_status: order.payment_status,
        payment: payment
          ? {
              status: payment.status,
              amount: payment.amount,
              currency: payment.currency,
              method: payment.method,
              provider_payment_id: payment.provider_payment_id,
              verified_at: payment.verified_at,
            }
          : null,
      },
    });
  } catch (err) { next(err); }
});

// ── POST /api/payments/webhook ───────────────────────────────────────────────
// Mounted with express.raw() in server.js, BEFORE express.json(), because the
// HMAC is computed over the exact bytes Razorpay sent.
router.post('/webhook', async (req, res) => {
  if (!razorpay.isWebhookConfigured()) {
    return res.status(503).json({ success: false, message: 'Webhook secret is not configured' });
  }
  const signature = req.headers['x-razorpay-signature'];
  if (!razorpay.verifyWebhookSignature(req.body, signature)) {
    return res.status(400).json({ success: false, message: 'Invalid webhook signature' });
  }

  let event;
  try { event = JSON.parse(req.body.toString('utf8')); }
  catch { return res.status(400).json({ success: false, message: 'Invalid webhook payload' }); }

  try {
    const type = event?.event;
    const entity = event?.payload?.payment?.entity || null;
    const refund = event?.payload?.refund?.entity || null;

    if ((type === 'payment.captured' || type === 'order.paid') && entity) {
      const payment = await prisma.payment.findFirst({
        where: {
          OR: [
            { provider_order_id: entity.order_id },
            { provider_payment_id: entity.id },
          ],
        },
      });
      if (payment) {
        const orderRow = await prisma.order.findUnique({
          where: { id: payment.order_id },
          select: { status: true },
        });
        const amountMatches = Number(entity.amount) === Number(payment.amount);
        if (!amountMatches) {
          console.warn(`[Payments] Webhook amount mismatch for order ${payment.order_id}: got ${entity.amount}, expected ${payment.amount}`);
        } else if (orderRow?.status === 'cancelled') {
          console.warn(`[Payments] Ignoring capture for cancelled order ${payment.order_id}`);
        } else {
          if (payment.status !== 'paid') {
            await prisma.$transaction([
              prisma.payment.update({
                where: { id: payment.id },
                data: {
                  status: 'paid',
                  provider_payment_id: entity.id,
                  method: entity.method || null,
                  verified_at: new Date(),
                  error_code: null,
                  error_message: null,
                },
              }),
              prisma.order.update({
                where: { id: payment.order_id },
                data: { payment_status: 'paid', paid_at: new Date() },
              }),
            ]);
          }
          // The webhook and /verify race safely: only the first promotion places
          // the delivery order with the kitchen.
          try {
            await promotePaidDeliveryOrder(payment.order_id);
          } catch (placeErr) {
            console.error('[Payments] The paid delivery order was not placed:', placeErr.message);
          }
        }
      }
    } else if (type === 'payment.failed' && entity) {
      const payment = await prisma.payment.findFirst({ where: { provider_order_id: entity.order_id } });
      // Never downgrade a payment the verify route already marked paid.
      if (payment && payment.status !== 'paid') {
        await prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: 'failed',
            error_code: entity.error_code || 'PAYMENT_FAILED',
            error_message: entity.error_description || null,
          },
        });
      }
    } else if (type === 'refund.processed' && refund) {
      const payment = await prisma.payment.findFirst({
        where: {
          OR: [
            { provider_payment_id: refund.payment_id },
            { provider_order_id: refund.order_id || '' },
          ],
        },
      });
      if (payment) {
        const refundAmount = Number(refund.amount) || 0;
        // A partial refund must not mark the whole order as refunded.
        if (refundAmount > 0 && refundAmount < Number(payment.amount)) {
          console.warn(`[Payments] Partial refund of ${refundAmount} paise on order ${payment.order_id} — order stays paid`);
        } else if (payment.status !== 'refunded') {
          await prisma.$transaction([
            prisma.payment.update({ where: { id: payment.id }, data: { status: 'refunded' } }),
            prisma.order.update({ where: { id: payment.order_id }, data: { payment_status: 'refunded' } }),
          ]);
        }
      }
    }

    res.json({ success: true, received: true });
  } catch (err) {
    // Razorpay retries non-2xx responses; a DB hiccup should be retried, so 500.
    console.error('[Payments] Webhook handling failed:', err.message);
    res.status(500).json({ success: false, message: 'Webhook could not be processed' });
  }
});

module.exports = router;
