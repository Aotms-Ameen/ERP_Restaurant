// Shared delivery-row lifecycle helpers.
//
// A delivery order gets its Delivery row the moment it is placed (COD in
// checkout/orders, prepaid once payment is verified), so riders see and can
// accept it in their Available tab right away. The counter's Dispatch step
// later records the handover (waiter_dispatched + pickup OTP), not visibility.
//
// Side-effect helpers swallow/log errors — the caller's write is committed.

const prisma = require('../config/prisma');
const { notify, notifyMany } = require('../utils/notify');
const { recordStatusChange } = require('./deliveryHistory');

const isDeliveryOrder = (order) =>
  !!order && String(order.order_type || '').toLowerCase() === 'delivery';

// One delivery row per delivery order. Returns the existing row when present
// (clearing any legacy expiry window on a still-pending request).
const ensureDeliveryRecord = async (order) => {
  if (!isDeliveryOrder(order)) return null;
  const existing = await prisma.delivery.findFirst({ where: { order_id: order.id } });
  if (existing) {
    if (existing.status === 'pending' && (existing.expires_at || existing.expired_at)) {
      // New requests stay open until claimed or cancelled.
      return prisma.delivery.update({
        where: { id: existing.id },
        data: { expires_at: null, expired_at: null },
      }).catch(() => existing);
    }
    return existing;
  }
  const customer = order.customer_id
    ? await prisma.user.findUnique({ where: { id: order.customer_id }, select: { name: true, phone: true, email: true } })
    : null;
  const deliveryName  = order.delivery_customer_name  || customer?.name  || order.customer_name  || 'Walk-in';
  const deliveryEmail = order.delivery_customer_email || customer?.email || order.customer_email || '';
  const deliveryPhone = order.delivery_customer_phone || customer?.phone || order.customer_phone || '';
  try {
    return await prisma.delivery.create({
      data: {
        order_id:         order.id,
        customer_id:      order.customer_id || null,
        customer_name:    deliveryName,
        customer_email:   deliveryEmail,
        phone:            deliveryPhone,
        delivery_address: order.delivery_address || 'Address not set',
        delivery_notes:   order.delivery_notes  || '',
        knock_bell:       order.knock_bell !== false,
        distance_km:      order.distance_km     || 0,
        delivery_fee:     order.delivery_fee    || 0,
        status:           'pending',
        order_placed_at:  new Date(),
        // Visible to riders from placement until claimed or cancelled — no
        // auto-expiry window.
        expires_at:       null,
        waiter_dispatched: false,
      },
    });
  } catch (err) {
    if (err?.code === 'P2002') {
      return prisma.delivery.findFirst({ where: { order_id: order.id } });
    }
    throw err;
  }
};

// Alerts every active rider that a new delivery order is open in Available.
const notifyRidersNewDelivery = async (order, delivery = null) => {
  if (!order) return;
  try {
    const riders = await prisma.user.findMany({
      where: { role: { in: ['delivery', 'rider'] }, is_active: true },
      select: { id: true },
    });
    if (!riders.length) return;
    await notifyMany(riders.map((u) => ({
      user_id: u.id, type: 'delivery', title: '🚴 New Delivery Order',
      message: `Order #${order.order_number || ''} — ${order.delivery_address || 'Address not set'}. Fee: ₹${order.delivery_fee || 0}`,
      data: { event: 'new_delivery', order_id: order.id, delivery_id: delivery?.id },
    })));
  } catch (err) {
    console.error('[DeliveryRecord] Rider alerts were not sent:', err?.message || err);
  }
};

// Closes the open (pending/assigned, not yet picked up) delivery row(s) of a
// cancelled order. Clears driver_id so Active, Completed and performance stats
// stop counting it, and tells an assigned rider to drop it.
const closeDeliveryForCancelledOrder = async (orderId, { reason = 'Order cancelled' } = {}) => {
  if (!orderId) return 0;
  try {
    const rows = await prisma.delivery.findMany({
      where: { order_id: String(orderId), status: { in: ['pending', 'assigned'] }, picked_up_at: null },
      select: { id: true, status: true, driver_id: true, order: { select: { order_number: true } } },
    });
    if (!rows.length) return 0;
    const closed = await prisma.delivery.updateMany({
      where: { id: { in: rows.map((r) => r.id) }, status: { in: ['pending', 'assigned'] }, picked_up_at: null },
      data: { status: 'cancelled', driver_id: null },
    });
    for (const row of rows) {
      await recordStatusChange({
        deliveryId: row.id,
        previousStatus: row.status,
        newStatus: 'cancelled',
        riderId: row.driver_id || null,
        remarks: reason,
      });
      if (row.driver_id) {
        await notify({
          user_id: row.driver_id, type: 'delivery',
          title: '❌ Delivery Order Cancelled',
          message: `Order #${row.order?.order_number || ''} was cancelled. ${reason} — you do not need to pick up or deliver it.`,
          data: { event: 'order_cancelled', delivery_id: row.id },
        });
      }
    }
    return closed.count;
  } catch (err) {
    console.error('[DeliveryRecord] The cancelled delivery was not closed:', err?.message || err);
    return 0;
  }
};

module.exports = { ensureDeliveryRecord, notifyRidersNewDelivery, closeDeliveryForCancelledOrder };
