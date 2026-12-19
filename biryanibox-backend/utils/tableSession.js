const prisma = require('../config/prisma');

// "3" / "Table 3" / "table 3" → 3
const tableNumberOf = (raw) => {
  if (raw == null) return null;
  const match = String(raw).match(/\d+/);
  if (!match) return null;
  const n = parseInt(match[0], 10);
  return Number.isNaN(n) ? null : n;
};

// Every spelling an order row may carry for the same table ("3" or "Table 3").
const tableNumberVariants = (raw, n) => [...new Set([
  String(raw ?? '').trim(),
  String(n),
  `Table ${n}`,
].filter(Boolean))];

// An unpaid "served" ticket this recent still belongs to the sitting: the guest
// is at the table with an open bill. Anything older is a leftover from an
// earlier sitting and must not hold the table hostage forever.
const RECENT_SERVED_WINDOW_MS = 4 * 60 * 60 * 1000;

/**
 * The open, unpaid dine-in ticket currently holding this table, if any.
 *
 * While such a ticket exists the table is mid-sitting: its QR code must not
 * start a second order. Scanning it again only reports that the table is
 * occupied until the bill is paid (status `paid`) or the order is cancelled.
 * As with the release check, tickets older than the fresh-sitting window are
 * leftovers from an earlier sitting and must not hold the table hostage.
 */
const findActiveTableOrder = async (tableNumber, { excludeOrderId } = {}) => {
  const n = tableNumberOf(tableNumber);
  if (n == null) return null;

  const variants = tableNumberVariants(tableNumber, n);
  const since = new Date(Date.now() - RECENT_SERVED_WINDOW_MS);

  const candidates = await prisma.order.findMany({
    where: {
      ...(excludeOrderId ? { id: { not: excludeOrderId } } : {}),
      table_number: { in: variants },
      status: { notIn: ['paid', 'cancelled'] },
      OR: [
        { created_at: { gte: since } },
        { served_at: { gte: since } },
      ],
    },
    orderBy: { created_at: 'desc' },
    take: 5,
    select: {
      id: true,
      order_number: true,
      status: true,
      payment_status: true,
      total: true,
      order_type: true,
      table_number: true,
      created_at: true,
    },
  });

  return candidates.find((order) => {
    if (!/^dine-?in$/i.test(String(order.order_type || '').trim())) return false;
    // A paid bill frees the table even before staff flip the ticket to `paid`.
    // A zero-total order is born `paid` (nothing to collect) — it still holds
    // the table until its status leaves the kitchen flow.
    const settledByPayment = ['paid', 'refunded'].includes(String(order.payment_status || '').toLowerCase())
      && Number(order.total) > 0;
    return !settledByPayment;
  }) || null;
};

/**
 * Put a table back into free mode once its bill is paid (or the order is
 * cancelled): the table status returns to "available" so the dashboard shows
 * it free and the next guest can scan its QR.
 *
 * Older open rows on the same table (abandoned/pending tickets from earlier
 * sittings) no longer block the release — only a genuinely newer open ticket,
 * or a served ticket from the last few hours, keeps the table occupied.
 */
const releaseTableAfterPayment = async ({ tableNumber, orderId, orderCreatedAt } = {}) => {
  const n = tableNumberOf(tableNumber);
  if (n == null) return { released: false, table_number: null };

  try {
    const variants = tableNumberVariants(tableNumber, n);
    const newerThan = orderCreatedAt ? new Date(orderCreatedAt) : null;
    const recentServedSince = new Date(Date.now() - RECENT_SERVED_WINDOW_MS);

    const blockingOr = [
      ...(newerThan && !Number.isNaN(newerThan.getTime()) ? [{ created_at: { gt: newerThan } }] : []),
      { status: 'served', served_at: { gte: recentServedSince } },
    ];

    const stillLive = await prisma.order.findFirst({
      where: {
        ...(orderId ? { id: { not: orderId } } : {}),
        status: { notIn: ['paid', 'cancelled'] },
        table_number: { in: variants },
        OR: blockingOr,
      },
      select: { id: true },
    });

    if (stillLive) return { released: false, table_number: n };

    await prisma.restaurantTable.update({
      where: { table_number: n },
      data: { status: 'available' },
    }).catch((err) => {
      if (err?.code !== 'P2025') throw err;
    });

    return { released: true, table_number: n };
  } catch (err) {
    console.error('[Tables] The table was not released after payment:', err.message);
    return { released: false, table_number: n };
  }
};

module.exports = { tableNumberOf, releaseTableAfterPayment, findActiveTableOrder };
