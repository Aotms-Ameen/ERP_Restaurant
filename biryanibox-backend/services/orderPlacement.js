// Delivering an order is gated on payment: createOrder parks a fresh takeaway
// (pickup) or delivery order paid by Card/UPI in `awaiting_payment` without
// touching stock, the kitchen or the customer's WhatsApp. Once Razorpay
// confirms the money, the order is promoted to `pending` here so it enters the
// kitchen queue exactly like a normal order.

const prisma = require('../config/prisma');
const { notify, notifyMany } = require('../utils/notify');
const orderBooking = require('./orderBooking');
const { ensureDeliveryRecord, notifyRidersNewDelivery } = require('./deliveryRecord');
const { recordOrderSpend } = require('./orderDiscounts');

/**
 * Promote a paid prepaid (takeaway/pickup or delivery) order from
 * `awaiting_payment` to `pending` and hand it to the kitchen. Idempotent: only
 * the call that flips the status does the work, so /payments/verify and the
 * Razorpay webhook can both race safely.
 */
const promotePaidDeliveryOrder = async (orderId) => {
  if (!orderId) return { promoted: false, reason: 'no-order' };

  let order;
  try {
    order = await prisma.order.findUnique({
      where: { id: String(orderId) },
      include: { items: true },
    });
  } catch {
    return { promoted: false, reason: 'not-found' };
  }
  if (!order) return { promoted: false, reason: 'not-found' };
  if (order.status !== 'awaiting_payment') return { promoted: false, reason: 'already-placed' };

  // Guarded by the status we just read — a duplicate verify/webhook matches
  // zero rows and does not double-notify or double-deduct stock.
  const claimed = await prisma.order.updateMany({
    where: { id: order.id, status: 'awaiting_payment' },
    data: { status: 'pending', payment_status: 'paid' },
  });
  if (claimed.count === 0) return { promoted: false, reason: 'already-placed' };

  const items = order.items || [];
  const itemsSummary = items.map((item) => `${item.name} ×${item.quantity}`).join(', ');
  const finalOrderType = order.order_type || 'delivery';
  const isDelivery = /^delivery$/i.test(String(finalOrderType).trim());
  const isPickup = /^(pickup|takeaway|take-away|take_away)$/i.test(String(finalOrderType).trim());
  const whereLabel = isPickup ? 'pickup' : finalOrderType;

  // Deduct ingredient stock — the mirror of what createOrder does for orders
  // that did not wait on a payment.
  const menuIds = [...new Set(items.map((item) => item.menu_item_id).filter(Boolean))];
  if (menuIds.length) {
    const recipes = await prisma.menuRecipe.findMany({ where: { menu_item_id: { in: menuIds } } });
    if (recipes.length) {
      const qtyByItem = new Map(items.map((item) => [item.menu_item_id, item.quantity || 1]));
      await Promise.all(recipes.map((recipe) =>
        prisma.ingredient
          .update({
            where: { id: recipe.ingredient_id },
            data: { stock: { decrement: recipe.qty_per_serving * (qtyByItem.get(recipe.menu_item_id) || 1) } },
          })
          .catch(() => {}) // a deleted ingredient must not block the order
      ));
    }
  }

  // Customer counter, staff notifications and waiter4 are independent.
  const bumpCustomer = order.customer_id
    ? prisma.user.update({
        where: { id: order.customer_id },
        data: { order_count: { increment: 1 } },
      }).catch(() => {})
    : Promise.resolve();

  // Reward spend was skipped when this order was parked in awaiting_payment
  // (services/orderDiscounts.js) — book it now that the money is confirmed.
  const recordRewardSpend = order.customer_id && Number(order.total) > 0
    ? prisma.$transaction((tx) => recordOrderSpend(tx, {
        userId: order.customer_id, amount: order.total, orderId: order.id,
      })).catch((err) => {
        console.error('[OrderPlacement] Reward spend was not recorded:', err?.message || err);
      })
    : Promise.resolve();

  const notifyStaff = (async () => {
    const staff = await prisma.user.findMany({
      where: { role: { in: ['chef', 'owner', 'manager'] }, is_active: true },
      select: { id: true, role: true },
    });
    if (!staff.length) return;
    await notifyMany(staff.map((u) => (u.role === 'chef'
      ? {
          user_id: u.id, type: 'new_order', title: '👨‍🍳 New Order in Kitchen',
          message: `Order #${order.order_number} — ${whereLabel}. ${itemsSummary}`,
        }
      : {
          user_id: u.id, type: 'new_order', title: '🛒 New Order Placed',
          message: `Order #${order.order_number} — ${whereLabel}. Total: ₹${order.total} (paid online)`,
        })));
  })();

  // Delivery/pickup: notify ONLY waiter4 (the waiter with no tables).
  const notifyWaiter4 = (async () => {
    const allWaiters = await prisma.user.findMany({ where: { role: 'waiter', is_active: true }, select: { id: true } });
    for (const waiter of allWaiters) {
      const hasTables = await prisma.restaurantTable.findFirst({
        where: { waiter_id: waiter.id, is_active: true },
        select: { id: true },
      });
      if (!hasTables) {
        await notify({
          user_id: waiter.id, type: 'new_order',
          title: isPickup ? '📦 New Pickup Order' : '🚗 New Delivery Order',
          message: `Order #${order.order_number} — ${whereLabel} (paid online). Total: ₹${order.total}`,
        });
      }
    }
  })();

  // Delivery row + rider alert: only delivery orders go to riders, and the paid
  // order opens to them right away. Pickup orders stay with the counter.
  const notifyRiders = isDelivery ? (async () => {
    try {
      const deliveryRecord = await ensureDeliveryRecord(order);
      await notifyRidersNewDelivery(order, deliveryRecord);
    } catch (err) {
      console.error('[OrderPlacement] The delivery record was not created:', err?.message || err);
    }
  })() : Promise.resolve();

  await Promise.all([bumpCustomer, recordRewardSpend, notifyStaff, notifyWaiter4, notifyRiders]);

  // The lead and the team's copy — the customer's own WhatsApp update goes out
  // when the chef accepts the order and confirms the cook time.
  const contactPhone = order.delivery_customer_phone || order.customer_phone || '';
  if (contactPhone) {
    orderBooking.recordOrderBooking({
      name: order.delivery_customer_name || order.customer_name || '',
      email: order.delivery_customer_email || order.customer_email || null,
      phone: contactPhone,
      order_type: finalOrderType,
      table_number: '',
      payment_method: order.payment_method,
      items: items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
      total: order.total,
      order_id: order.id,
      order_number: order.order_number,
    }).catch((err) => {
      console.error('[Leads] The order booking was not recorded:', err?.message || err);
    });
  }

  return { promoted: true };
};

module.exports = { promotePaidDeliveryOrder };
