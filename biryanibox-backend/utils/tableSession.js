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

module.exports = { tableNumberOf, releaseTableAfterPayment };
