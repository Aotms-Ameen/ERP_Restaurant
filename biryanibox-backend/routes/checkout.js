const express = require('express');
const router  = express.Router();
const prisma = require('../config/prisma');
const { withId, foldRelations } = require('../utils/serialize');
// Converted to Prisma in Phase 4: CartItem, Order, OrderItem, User.
// Phase 5a: MenuRecipe, Ingredient, Delivery.
// Phase 6.3 Batch B: GiftCard, GiftCardTransaction, LoyaltyTransaction.
const { protect } = require('../middleware/auth');
const { normalizeSpiceWord, cleanInstructions } = require('../utils/spice');

// The old Mongoose Order schema generated this in a pre('save') hook; Prisma has no hooks.
const nextOrderNumber = () => 'BOX-' + Date.now();

// Cart rows with their menu item, resolved by FK. `menuItem` is null only if the
// item was hard-deleted, which the Mongo populate also surfaced as null.
const loadCart = (userId) =>
  prisma.cartItem.findMany({
    where: { user_id: userId },
    include: { menuItem: true },
  });

// ── POST /api/checkout/validate
router.post('/validate', protect, async (req, res, next) => {
  try {
    const cartItems = await loadCart(req.user.id);
    if (!cartItems.length) return res.status(400).json({ success: false, message: 'Cart is empty' });
    const issues = [];
    for (const ci of cartItems) {
      if (!ci.menuItem) {
        issues.push('An item in your cart is no longer on the menu');
        continue;
      }
      if (!ci.menuItem.is_available) {
        issues.push(`${ci.menuItem.name} is no longer available`);
        continue;
      }
      const recipes = await prisma.menuRecipe.findMany({
        where: { menu_item_id: ci.menuItem.id },
        include: { ingredient: true },
      });
      for (const r of recipes) {
        if (r.ingredient && r.ingredient.stock < r.qty_per_serving * ci.quantity) {
          issues.push(`Insufficient stock for ${r.ingredient.name}`);
        }
      }
    }
    if (issues.length) return res.status(400).json({ success: false, issues });
    const total = cartItems.reduce((s, i) => s + (i.menuItem?.price || 0) * i.quantity, 0);
    res.json({ success: true, message: 'Cart is valid', total: +total.toFixed(2) });
  } catch (err) { next(err); }
});

// ── GET /api/checkout/invoice/:orderId
router.get('/invoice/:orderId', protect, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { customer: { select: { id: true, name: true, email: true, phone: true } } },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const items = await prisma.orderItem.findMany({ where: { order_id: order.id } });

    // Use stored subtotal if available; fall back to order.total for legacy orders
    const subtotal = order.subtotal || order.total;

    res.json({
      success: true,
      data: {
        invoice_number:   `INV-${order.id.slice(-8).toUpperCase()}`,
        order:            foldRelations(order, { customer_id: 'customer' }),
        items:            items.map(withId),
        subtotal,
        coupon_discount:    order.coupon_discount    || 0,
        gift_card_discount: order.gift_card_discount || 0,
        delivery_fee:       order.delivery_fee       || 0,
        grand_total:        order.total,
        issued_at:          new Date(),
      },
    });
  } catch (err) { next(err); }
});

// ── POST /api/checkout
router.post('/', protect, async (req, res, next) => {
  try {
    const {
      payment_method,
      gift_card_code,
      order_type,          // 'delivery' | 'pickup' | 'dine-in'
      delivery_address,    // required when order_type === 'delivery'
      delivery_notes,
      knock_bell,          // true = ring bell/knock, false = do not disturb (delivery only)
      pickup_extra_items,  // extra items requested at pickup (e.g. spoons, sambar)
      spiceness,           // customer heat preference: word or 0–3
      special_instructions,// free-text request typed at checkout
      // ── DISCOUNT FIELDS (sent from Checkout.jsx) ──────────────────────────
      coupon_code,         // reward coupon code used
      coupon_discount: rawCouponDiscount, // discount amount from reward coupon (₹200 etc.)
    } = req.body;

    // Validate delivery address
    if (order_type === 'delivery' && !delivery_address) {
      return res.status(400).json({ success: false, message: 'Delivery address is required for delivery orders.' });
    }

    const cartItems = await loadCart(req.user.id);
    if (!cartItems.length) return res.status(400).json({ success: false, message: 'Cart is empty' });

    // A deleted menu item would have crashed the old populate path too; surface it.
    if (cartItems.some((ci) => !ci.menuItem)) {
      return res.status(400).json({ success: false, message: 'An item in your cart is no longer on the menu' });
    }

    // ── 1. Calculate base subtotal from cart ──────────────────────────────
    const subtotal = +cartItems.reduce((s, i) => s + i.menuItem.price * i.quantity, 0).toFixed(2);

    // ── 2. Gift card handling ──────────────────────────────────────────────
    let giftCard     = null;
    let giftCardUsed = 0;
    if (gift_card_code) {
      giftCard = await prisma.giftCard.findFirst({ where: { code: gift_card_code.toUpperCase().trim(), status: 'active' } });
      if (!giftCard) return res.status(400).json({ success: false, message: 'Invalid or expired gift card' });
      if (giftCard.expiry_date && giftCard.expiry_date < new Date()) {
        await prisma.giftCard.update({ where: { id: giftCard.id }, data: { status: 'expired' } });
        return res.status(400).json({ success: false, message: 'Gift card has expired' });
      }
      // Deduct gift card BEFORE coupon so coupon applies to the already-reduced price
      giftCardUsed = +Math.min(giftCard.balance, subtotal).toFixed(2);
    }

    // ── 3. Reward coupon discount ──────────────────────────────────────────
    // Only trust non-negative values; cap at remaining price after gift card
    const afterGiftCard  = subtotal - giftCardUsed;
    const couponDiscount = +Math.max(0, Math.min(
      parseFloat(rawCouponDiscount) || 0,
      afterGiftCard
    )).toFixed(2);

    // ── 4. Delivery fee (dynamic — computed by pricing engine) ─────────────
    let deliveryFee = 0;
    let deliveryDistanceKm = 0;
    if (order_type === 'delivery' && delivery_address) {
      try {
        const { calculateDeliveryPrice } = require('../services/deliveryPricingService');
        const pricing = await calculateDeliveryPrice(delivery_address, subtotal);
        if (!pricing.error) {
          deliveryFee        = pricing.deliveryFee;
          deliveryDistanceKm = pricing.distanceKm || 0;
        } else {
          // Address out of range — reject order
          return res.status(422).json({ success: false, message: pricing.error });
        }
      } catch (pErr) {
        console.error('[Checkout] Pricing engine error:', pErr.message);
        deliveryFee = 40; // safe fallback if service is temporarily unavailable
      }
    }

    // ── 5. Final total ─────────────────────────────────────────────────────
    const finalTotal = +Math.max(0, subtotal - giftCardUsed - couponDiscount + deliveryFee).toFixed(2);

    // Delivery is prepaid online only: no Cash on delivery, and the order stays
    // awaiting_payment until the gateway confirms it. payments/verify then calls
    // promotePaidDeliveryOrder, which deducts stock, notifies the kitchen and
    // records the booking — only then is the order actually placed.
    const isDeliveryOrder = order_type === 'delivery';
    const deliveryNeedsPayment = isDeliveryOrder && finalTotal > 0;
    if (deliveryNeedsPayment) {
      const requested = String(payment_method || '').trim().toLowerCase();
      if (!requested || requested === 'cash') {
        return res.status(400).json({
          success: false,
          code: 'DELIVERY_PAYMENT_REQUIRED',
          message: 'Online payment is required to place a delivery order. Please pay by Card or UPI.',
        });
      }
    }

    // ── 6. Stock check ─────────────────────────────────────────────────────
    for (const ci of cartItems) {
      const recipes = await prisma.menuRecipe.findMany({
        where: { menu_item_id: ci.menuItem.id },
        include: { ingredient: true },
      });
      for (const r of recipes) {
        if (r.ingredient && r.ingredient.stock < r.qty_per_serving * ci.quantity) {
          return res.status(400).json({ success: false, message: `Insufficient stock: ${r.ingredient.name}` });
        }
      }
    }

    // ── 7. Determine payment method ────────────────────────────────────────
    let finalPaymentMethod = String(payment_method || '').trim().toLowerCase() || 'cash';
    if (giftCardUsed > 0 && couponDiscount > 0) finalPaymentMethod = 'mixed';
    else if (giftCardUsed > 0) finalPaymentMethod = 'gift_card';

    // ── 8. Create order + items, deduct stock, award loyalty, clear cart ────
    // Mongo could not do this as one unit: a failure mid-way left an order with
    // no items, stock undeducted, and a cart still populated. Order, items, cart
    // and ingredients are all Prisma models now, so they share one transaction.
    // Gift cards and loyalty transactions stay outside it because they are still
    // Mongoose and cannot enlist.
    // A delivery order is only placed after its online payment is confirmed, so
    // stock, loyalty points and the order_count bump happen in
    // promotePaidDeliveryOrder when /api/payments/verify succeeds.
    const points = deliveryNeedsPayment ? 0 : Math.floor(finalTotal);

    let order;
    try {
      order = await prisma.$transaction(async (tx) => {
        // ── 8a. Claim the cart ──────────────────────────────────────────────
        // Deleting first is what makes two simultaneous checkouts exclusive:
        // under READ COMMITTED the second DELETE blocks on the row locks, then
        // re-checks and finds the rows gone, so it reports count 0. Mongo had
        // no such guard, so parallel requests could each mint an order from the
        // same cart. A 0 count here means another request already checked out.
        const claimed = await tx.cartItem.deleteMany({ where: { user_id: req.user.id } });
        if (claimed.count === 0) {
          const raced = new Error('Cart is empty');
          raced.code = 'CART_EMPTY';
          throw raced;
        }

        const created = await tx.order.create({
          data: {
            order_number:       nextOrderNumber(),
            customer_id:        req.user.id,
            subtotal,                                    // pre-discount item total
            coupon_discount:    couponDiscount,           // reward coupon deduction
            gift_card_discount: giftCardUsed,             // gift card deduction
            delivery_fee:       deliveryFee,
            total:              finalTotal,               // ← CORRECT final amount
            coupon_code:        couponDiscount > 0 ? (coupon_code || null) : null,
            gift_card_code:     giftCardUsed > 0 ? gift_card_code : null,
            status:             deliveryNeedsPayment ? 'awaiting_payment' : 'pending',
            order_type:         order_type || 'dine-in',
            payment_method:     finalPaymentMethod,
            // Cash settles at the counter; card/UPI stay unpaid until the
            // gateway signature is confirmed by /api/payments/verify.
            // Delivery is always prepaid online (no COD).
            payment_status:     isDeliveryOrder
                                  ? (deliveryNeedsPayment ? 'unpaid' : 'paid')
                                  : (finalPaymentMethod === 'cash' ? 'cod' : 'unpaid'),
            delivery_address:   order_type === 'delivery' ? delivery_address : null,
            delivery_notes:     order_type === 'delivery' ? (delivery_notes || '') : null,
            knock_bell:         order_type === 'delivery' ? (knock_bell !== false) : undefined,
            pickup_extra_items: order_type === 'pickup' ? (pickup_extra_items || '') : null,
            distance_km:        order_type === 'delivery' ? deliveryDistanceKm : null,
            spiceness:          normalizeSpiceWord(spiceness),
            special_instructions: cleanInstructions(special_instructions) ?? null,
          },
        });

        await tx.orderItem.createMany({
          data: cartItems.map((ci) => ({
            order_id:     created.id,
            menu_item_id: ci.menuItem.id,
            name:         ci.menuItem.name,
            quantity:     ci.quantity,
            unit_price:   ci.menuItem.price,
          })),
        });

        // ── Deduct ingredient stock ─────────────────────────────────────────
        // Inside the transaction: Mongo used a separate $inc, so a failure could
        // save the order without ever touching stock. A prepaid delivery order
        // deducts stock when its payment is confirmed instead.
        if (!deliveryNeedsPayment) {
          for (const ci of cartItems) {
            const recipes = await tx.menuRecipe.findMany({ where: { menu_item_id: ci.menuItem.id } });
            for (const r of recipes) {
              await tx.ingredient.update({
                where: { id: r.ingredient_id },
                data: { stock: { decrement: r.qty_per_serving * ci.quantity } },
              });
            }
          }
        }

        // ── 11. Award loyalty points (based on final amount paid, not subtotal) ─
        if (points > 0) {
          await tx.user.update({
            where: { id: req.user.id },
            data: {
              loyalty_points: { increment: points },
              order_count:    { increment: 1 },
            },
          });
        }

        return created;
      });
    } catch (err) {
      // 409 rather than 400 so a client can tell a lost race from an empty cart.
      if (err.code === 'CART_EMPTY') {
        return res.status(409).json({ success: false, message: 'Cart is empty' });
      }
      throw err;
    }

    // ── 9. Commit gift card deduction ─────────────────────────────────────
    if (giftCard && giftCardUsed > 0) {
      const remaining = +(giftCard.balance - giftCardUsed).toFixed(2);
      await prisma.giftCard.update({
        where: { id: giftCard.id },
        data: {
          balance: remaining,
          ...(remaining <= 0
            ? { status: 'used', redeemed_by_order_id: order.id, redeemed_at: new Date() }
            : {}),
        },
      });
      await prisma.giftCardTransaction.create({
        data: {
          gift_card_id: giftCard.id,
          order_id:     order.id,
          amount_used:  giftCardUsed,
        },
      });
    }

    if (points > 0) {
      await prisma.loyaltyTransaction.create({
        data: {
          user_id:     req.user.id,
          order_id:    order.id,
          type:        'earn',
          points,
          description: `Points for order #${order.order_number}`,
        },
      });
    }

    // ── 12. Auto-create delivery record ────────────────────────────────────
    // A prepaid delivery order only gets its delivery row once the chef marks
    // cooking done (orders.js), just like the main cart checkout.
    let deliveryRecord = null;
    if (order_type === 'delivery' && !deliveryNeedsPayment) {
      const customer = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { name: true, phone: true },
      });
      deliveryRecord = await prisma.delivery.create({
        data: {
          order_id:         order.id,
          customer_id:      req.user.id,
          customer_name:    customer?.name || '',
          phone:            customer?.phone || '',
          delivery_address,
          delivery_notes:   delivery_notes || '',
          knock_bell:       knock_bell !== false,
          delivery_fee:     deliveryFee,
          distance_km:      deliveryDistanceKm || null,
          status:           'pending',
          order_placed_at:  new Date(),
        },
      });
      deliveryRecord = withId(deliveryRecord);
    }

    res.status(201).json({
      success: true,
      data: {
        order:                 withId(order),
        delivery:              deliveryRecord,
        message:               deliveryNeedsPayment
                                 ? 'Order reserved — complete payment to confirm it'
                                 : 'Order placed successfully',
        awaiting_payment:      deliveryNeedsPayment,
        loyalty_points_earned: points,
        delivery_fee:          deliveryFee,
        // Discount summary for frontend confirmation screen
        discount_summary: {
          subtotal,
          coupon_discount:    couponDiscount,
          gift_card_discount: giftCardUsed,
          delivery_fee:       deliveryFee,
          final_total:        finalTotal,
        },
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
