const express = require('express');
const router  = express.Router();
const prisma = require('../config/prisma');
const { withId, foldRelations } = require('../utils/serialize');
// Converted to Prisma in Phase 4: CartItem, Order, OrderItem, User.
// Phase 5a: MenuRecipe, Ingredient, Delivery.
// Phase 6.3 Batch B: GiftCard, GiftCardTransaction, LoyaltyTransaction.
const { protect } = require('../middleware/auth');
const { normalizeSpiceWord, cleanInstructions } = require('../utils/spice');
const { ensureDeliveryRecord, notifyRidersNewDelivery } = require('../services/deliveryRecord');
const { resolveOrderDiscounts, consumeDiscounts, recordOrderSpend } = require('../services/orderDiscounts');
const { restaurant, haversineKm, DINE_IN_RADIUS_KM } = require('../utils/restaurant');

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
      gift_card_amount,    // optional partial amount to use from the gift card
      order_type,          // 'delivery' | 'pickup' | 'dine-in'
      delivery_address,    // required when order_type === 'delivery'
      delivery_notes,
      knock_bell,          // true = ring bell/knock, false = do not disturb (delivery only)
      pickup_extra_items,  // extra items requested at pickup (e.g. spoons, sambar)
      spiceness,           // customer heat preference: word or 0–3
      special_instructions,// free-text request typed at checkout
      // Reward coupon code — the discount is priced server-side, never sent by the client
      coupon_code,
      // Device location sent for website dine-in — checked against the restaurant radius
      customer_lat,
      customer_lng,
    } = req.body;

    // Validate delivery address
    if (order_type === 'delivery' && !delivery_address) {
      return res.status(400).json({ success: false, message: 'Delivery address is required for delivery orders.' });
    }

    // ── Dine-in from the website requires being at the restaurant ─────────
    const isDineInOrder = /^dine-?in$/i.test(String(order_type || '').trim() || 'dine-in');
    if (isDineInOrder && req.user.role === 'customer') {
      const lat = Number(customer_lat);
      const lng = Number(customer_lng);
      const hasCoords = Number.isFinite(lat) && Number.isFinite(lng)
        && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
        && !(lat === 0 && lng === 0);
      if (!hasCoords) {
        return res.status(403).json({
          success: false,
          code: 'DINE_IN_LOCATION_REQUIRED',
          message: 'Dine-in orders from the website are only available when you are at the restaurant. Please allow location access and try again, or scan the QR code on your table to order.',
        });
      }
      const distanceKm = haversineKm(lat, lng, restaurant.lat, restaurant.lng);
      if (distanceKm > DINE_IN_RADIUS_KM) {
        return res.status(403).json({
          success: false,
          code: 'DINE_IN_OUTSIDE_LOCATION',
          message: `Dine-in orders from the website can only be placed when you are at the restaurant — you appear to be about ${Math.max(1, Math.round(distanceKm * 1000))} m away. Please scan the QR code on your table to order, or choose Take Away / Delivery.`,
        });
      }
    }

    const cartItems = await loadCart(req.user.id);
    if (!cartItems.length) return res.status(400).json({ success: false, message: 'Cart is empty' });

    // A deleted menu item would have crashed the old populate path too; surface it.
    if (cartItems.some((ci) => !ci.menuItem)) {
      return res.status(400).json({ success: false, message: 'An item in your cart is no longer on the menu' });
    }

    // ── 1. Calculate base subtotal from cart ──────────────────────────────
    const subtotal = +cartItems.reduce((s, i) => s + i.menuItem.price * i.quantity, 0).toFixed(2);

    // ── 2. Discounts priced from the database ─────────────────────────────
    // The reward code and gift card code are validated here; a client-sent
    // coupon_discount amount is ignored completely.
    let discounts;
    try {
      discounts = await resolveOrderDiscounts({
        userId: req.user.role === 'customer' ? req.user.id : null,
        subtotal,
        couponCode: coupon_code,
        giftCardCode: gift_card_code,
        requestedGiftAmount: gift_card_amount,
      });
    } catch (err) {
      if (err?.statusCode) {
        return res.status(err.statusCode).json({ success: false, code: err.code || 'DISCOUNT_ERROR', message: err.message });
      }
      throw err;
    }
    const couponDiscount = discounts.couponDiscount;
    const giftCardUsed   = discounts.giftDiscount;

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

    // Cash at the counter / on delivery is allowed for takeaway and delivery
    // alike. A takeaway or delivery order paid by Card/UPI stays prepaid: the
    // order waits in `awaiting_payment` until the gateway confirms it, and
    // payments/verify then calls promotePaidDeliveryOrder, which deducts stock,
    // notifies the kitchen and records the booking — only then is the order
    // actually placed. A cash order is placed immediately like any counter order.
    const isDeliveryOrder = order_type === 'delivery';
    const isTakeawayOrder = /^(pickup|takeaway|take-away|take_away)$/i.test(String(order_type || '').trim());
    const requestedMethod = String(payment_method || '').trim().toLowerCase() || 'cash';
    const isCashOrder = requestedMethod === 'cash';
    const prepayNeeded = (isDeliveryOrder || isTakeawayOrder) && finalTotal > 0 && !isCashOrder;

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
    let finalPaymentMethod = requestedMethod;
    if (giftCardUsed > 0 && couponDiscount > 0) finalPaymentMethod = 'mixed';
    else if (giftCardUsed > 0) finalPaymentMethod = 'gift_card';

    // ── 8. Create order + items, deduct stock, award loyalty, clear cart ────
    // Mongo could not do this as one unit: a failure mid-way left an order with
    // no items, stock undeducted, and a cart still populated. Order, items, cart
    // and ingredients are all Prisma models now, so they share one transaction.
    // Gift cards and loyalty transactions stay outside it because they are still
    // Mongoose and cannot enlist.
    // A prepaid takeaway/delivery order is only placed after its online payment
    // is confirmed, so stock, loyalty points and the order_count bump happen in
    // promotePaidDeliveryOrder when /api/payments/verify succeeds.
    const points = prepayNeeded ? 0 : Math.floor(finalTotal);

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
            coupon_code:        couponDiscount > 0 ? discounts.couponCode : null,
            gift_card_code:     giftCardUsed > 0 ? discounts.giftCardCode : null,
            status:             prepayNeeded ? 'awaiting_payment' : 'pending',
            order_type:         order_type || 'dine-in',
            payment_method:     finalPaymentMethod,
            // Cash (counter or on delivery) is collected by staff/rider;
            // card/UPI stay unpaid until the gateway signature is confirmed
            // by /api/payments/verify. A zero-total order is already settled.
            payment_status:     finalTotal <= 0
                                  ? 'paid'
                                  : (isCashOrder ? 'cod' : 'unpaid'),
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
        // save the order without ever touching stock. A prepaid takeaway/delivery
        // order deducts stock when its payment is confirmed instead.
        if (!prepayNeeded) {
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

        // Claim the coupon and debit the gift card inside the same transaction
        // as the order: a used code or a moved balance aborts the whole order.
        await consumeDiscounts(tx, {
          coupon: discounts.coupon,
          couponDiscount,
          giftCard: discounts.giftCard,
          giftDiscount: giftCardUsed,
          orderId: created.id,
        });

        // Reward spend toward the ₹1000 milestone. A prepaid takeaway/delivery
        // order is booked once payment is confirmed (promotePaidDeliveryOrder).
        if (req.user.role === 'customer' && !prepayNeeded) {
          await recordOrderSpend(tx, { userId: req.user.id, amount: finalTotal, orderId: created.id });
        }

        return created;
      });
    } catch (err) {
      // 409 rather than 400 so a client can tell a lost race from an empty cart.
      if (err.code === 'CART_EMPTY') {
        return res.status(409).json({ success: false, message: 'Cart is empty' });
      }
      if (err?.statusCode) {
        return res.status(err.statusCode).json({ success: false, code: err.code || 'DISCOUNT_ERROR', message: err.message });
      }
      throw err;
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

    // ── 12. Delivery record ────────────────────────────────────────────────
    // A cash-on-delivery delivery order is placed right away, so its delivery
    // row and the rider alert go out now — it lists in every rider's Available
    // tab immediately. Prepaid delivery orders get theirs when payment is
    // verified (services/orderPlacement.js).
    let deliveryRecord = null;
    if (isDeliveryOrder && !prepayNeeded) {
      try {
        deliveryRecord = await ensureDeliveryRecord(order);
      } catch (err) {
        console.error('[Checkout] The delivery record was not created:', err?.message || err);
      }
      await notifyRidersNewDelivery(order, deliveryRecord);
    }

    res.status(201).json({
      success: true,
      data: {
        order:                 withId(order),
        delivery:              deliveryRecord ? withId(deliveryRecord) : null,
        message:               prepayNeeded
                                 ? 'Order reserved — complete payment to confirm it'
                                 : 'Order placed successfully',
        awaiting_payment:      prepayNeeded,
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
