// ── Dashboard reporting queries ──────────────────────────────────────────────
// routes/dashboard.js used nine MongoDB aggregation pipelines. None of them can
// be expressed in the Prisma query API:
//   - SUM()/COUNT() with GROUP BY (the whole point of an aggregation)
//   - ORDER BY on an aggregate alias
//   - a column-to-column comparison (stock <= min_stock), which Prisma only
//     supports behind a preview feature and which must not depend on one
//   - a three-table join for cost of goods
// They are therefore raw SQL, kept isolated here so the route file stays a
// transport layer and so every statement is reviewable in one place.
//
// Every value is a bound parameter: `prisma.$queryRaw\`...\`` turns each
// interpolation into a placeholder, so nothing here concatenates user input into
// SQL text. The one non-obvious parameter is the date_trunc unit, which is
// whitelisted by the caller (BUCKETS below) and still sent as a binding with an
// explicit ::text cast, because Postgres cannot infer a type for a bare
// parameter in a function-call position.

const { Prisma } = require('@prisma/client');
const prisma = require('../../config/prisma');

// Postgres returns COUNT() as bigint, which the driver surfaces as BigInt and
// which JSON.stringify refuses to serialise. Every count is cast to ::int so the
// handlers can hand rows straight to res.json().
const num = (value) => Number(value || 0);

// ── Revenue ──────────────────────────────────────────────────────────────────
async function revenueTotals(start, end) {
  const [row] = await prisma.$queryRaw`
    SELECT COALESCE(SUM(total), 0) AS total, COUNT(*)::int AS count
    FROM orders
    WHERE status = 'paid' AND created_at >= ${start} AND created_at <= ${end}
  `;
  return { revenue: num(row?.total), paidCount: num(row?.count) };
}

// The Mongo pipeline grouped by {$year,$month,$day,$hour} object keys and the
// frontend reads exactly that shape (pt._id.hour / pt._id.day / pt._id.month).
// `buckets` maps a period to the date_trunc unit plus which _id keys the client
// expects back, so the response shape stays byte-compatible.
const BUCKETS = {
  hour: ['hour'],
  day: ['year', 'month', 'day'],
  month: ['year', 'month'],
};

// Mongo returned only the buckets that actually had paid orders, so a quiet week
// came back as a single point and the dashboard drew one dot instead of a line.
// Pad the gaps with zero-revenue buckets so the chart always spans the range.
// All-time ranges start in 1970 and would allocate hundreds of buckets, so the
// fill is capped and the sparse rows are returned unchanged in that case.
const MAX_FILL_BUCKETS = 62;

function fillBucketGaps(rows, start, end, unit, keys) {
  if (!(start instanceof Date) || !(end instanceof Date)) return rows;

  const index = new Map();
  for (const r of rows) index.set(keys.map((k) => r._id[k]).join('|'), r);

  const cursor = new Date(start.getTime());
  if (unit === 'hour') {
    cursor.setUTCMinutes(0, 0, 0);
  } else if (unit === 'day') {
    cursor.setUTCHours(0, 0, 0, 0);
  } else {
    cursor.setUTCHours(0, 0, 0, 0);
    cursor.setUTCDate(1);
  }

  const stepped = [];
  while (cursor <= end && stepped.length <= MAX_FILL_BUCKETS) {
    const parts = {
      year: cursor.getUTCFullYear(),
      month: cursor.getUTCMonth() + 1,
      day: cursor.getUTCDate(),
      hour: cursor.getUTCHours(),
    };
    const _id = {};
    for (const k of keys) _id[k] = parts[k];
    const hit = index.get(keys.map((k) => _id[k]).join('|'));
    stepped.push(hit || { _id, revenue: 0, orders: 0 });

    if (unit === 'hour') cursor.setUTCHours(cursor.getUTCHours() + 1);
    else if (unit === 'day') cursor.setUTCDate(cursor.getUTCDate() + 1);
    else cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }

  return stepped.length > MAX_FILL_BUCKETS ? rows : stepped;
}

async function revenueChart(start, end, unit) {
  const keys = BUCKETS[unit];
  if (!keys) throw new Error(`revenueChart: unsupported bucket "${unit}"`);

  // created_at is TIMESTAMP(3) without time zone holding UTC, so EXTRACT here
  // returns the same UTC calendar parts Mongo's $hour/$year returned.
  const rows = await prisma.$queryRaw`
    SELECT
      EXTRACT(YEAR  FROM b)::int AS year,
      EXTRACT(MONTH FROM b)::int AS month,
      EXTRACT(DAY   FROM b)::int AS day,
      EXTRACT(HOUR  FROM b)::int AS hour,
      SUM(total)                 AS revenue,
      COUNT(*)::int              AS orders
    FROM (
      SELECT date_trunc(${unit}::text, created_at) AS b, total
      FROM orders
      WHERE status = 'paid' AND created_at >= ${start} AND created_at <= ${end}
    ) bucketed
    GROUP BY b
    ORDER BY b
  `;

  const sparse = rows.map((r) => {
    const _id = {};
    for (const key of keys) _id[key] = r[key];
    return { _id, revenue: num(r.revenue), orders: num(r.orders) };
  });

  return fillBucketGaps(sparse, start, end, unit, keys);
}

// /dashboard/revenue used different windows and an extra "week" bucket.
const REVENUE_PERIODS = {
  daily: { daysBack: 7, unit: 'day', keys: ['year', 'month', 'day'] },
  weekly: { daysBack: 28, unit: 'week', keys: ['year', 'week'] },
  monthly: { daysBack: 180, unit: 'month', keys: ['year', 'month'] },
};

async function revenueByPeriod(start, unit, keys) {
  const rows = await prisma.$queryRaw`
    SELECT
      EXTRACT(YEAR  FROM b)::int AS year,
      EXTRACT(MONTH FROM b)::int AS month,
      EXTRACT(DAY   FROM b)::int AS day,
      EXTRACT(WEEK  FROM b)::int AS week,
      SUM(total)                 AS revenue,
      COUNT(*)::int              AS orders
    FROM (
      SELECT date_trunc(${unit}::text, created_at) AS b, total
      FROM orders
      WHERE status = 'paid' AND created_at >= ${start}
    ) bucketed
    GROUP BY b
    ORDER BY b
  `;

  return rows.map((r) => {
    const _id = {};
    for (const key of keys) _id[key] = r[key];
    return { _id, revenue: num(r.revenue), orders: num(r.orders) };
  });
}

// ── Order pipeline ───────────────────────────────────────────────────────────
async function pipelineByStatus(start, end) {
  return prisma.$queryRaw`
    SELECT status, COUNT(*)::int AS count
    FROM orders
    WHERE created_at >= ${start} AND created_at <= ${end}
    GROUP BY status
  `;
}

// ── Cancelled / calendar listings ────────────────────────────────────────────
// Replaces `.populate('customer_id', 'name email')` with a LEFT JOIN: an order
// whose customer was deleted must still appear, with a null customer.
async function ordersWithCustomer(whereSql, limit) {
  // whereSql is a Prisma.sql fragment built by the caller from bound values.
  return prisma.$queryRaw`
    SELECT
      o.id, o.order_number, o.status, o.total, o.order_type, o.table_number,
      o.created_at, o.cancelled_at, o.cancelled_by, o.cancel_reason,
      u.name AS customer_name, u.email AS customer_email
    FROM orders o
    LEFT JOIN users u ON u.id = o.customer_id
    ${whereSql}
    ORDER BY o.created_at DESC
    ${limit ? Prisma.sql`LIMIT ${limit}` : Prisma.empty}
  `;
}

// The route reports the total number of cancellations but only lists the newest
// 50, so the count cannot be derived from the (limit-capped) row set.
async function cancelledOrders(start, end, limit = 50) {
  const [countRow] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS count
    FROM orders
    WHERE status = 'cancelled' AND created_at >= ${start} AND created_at <= ${end}
  `;
  const rows = await ordersWithCustomer(
    Prisma.sql`WHERE o.status = 'cancelled' AND o.created_at >= ${start} AND o.created_at <= ${end}`,
    limit
  );
  return { count: num(countRow?.count), rows };
}

const calendarOrders = (start, end) =>
  ordersWithCustomer(
    Prisma.sql`WHERE o.created_at >= ${start} AND o.created_at <= ${end}`,
    null
  );

// ── Top dishes ───────────────────────────────────────────────────────────────
// The Mongo version did $lookup from order_items into orders plus $unwind; this
// is the same inner join. menu_item_id is nullable, and Postgres groups NULLs
// together just as Mongo grouped a missing key, so the shapes agree.
async function topDishes(start, end, limit) {
  const rows = await prisma.$queryRaw`
    SELECT
      oi.menu_item_id                          AS "_id",
      MAX(oi.name)                             AS name,
      SUM(oi.quantity)::int                    AS total_qty,
      SUM(oi.quantity * oi.unit_price)         AS total_revenue,
      COUNT(*)::int                            AS order_count
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.created_at >= ${start} AND o.created_at <= ${end} AND o.status = 'paid'
    GROUP BY oi.menu_item_id
    ORDER BY total_qty DESC
    ${limit ? Prisma.sql`LIMIT ${limit}` : Prisma.empty}
  `;
  return rows.map((r) => ({
    _id: r._id,
    name: r.name,
    total_qty: num(r.total_qty),
    total_revenue: num(r.total_revenue),
    order_count: num(r.order_count),
  }));
}

// /dashboard/top-items folded the lookup into a single pipeline; here it is the
// same join with a limit of 10 and no order_count column.
async function topItemsSince(start, limit = 10) {
  const rows = await prisma.$queryRaw`
    SELECT
      oi.menu_item_id                  AS "_id",
      MAX(oi.name)                     AS name,
      SUM(oi.quantity)::int            AS total_qty,
      SUM(oi.quantity * oi.unit_price) AS total_revenue
    FROM order_items oi
    JOIN orders o ON o.id = oi.order_id
    WHERE o.created_at >= ${start} AND o.status = 'paid'
    GROUP BY oi.menu_item_id
    ORDER BY total_qty DESC
    LIMIT ${limit}
  `;
  return rows.map((r) => ({
    _id: r._id,
    name: r.name,
    total_qty: num(r.total_qty),
    total_revenue: num(r.total_revenue),
  }));
}

// ── Overview ─────────────────────────────────────────────────────────────────
// Three Mongo countDocuments + two aggregations become one pass over orders.
async function overviewCounts(todayStart) {
  const [row] = await prisma.$queryRaw`
    SELECT
      COUNT(*)::int                                                        AS total_orders,
      COUNT(*) FILTER (WHERE created_at >= ${todayStart})::int             AS today_orders,
      COUNT(*) FILTER (WHERE status IN ('pending', 'preparing'))::int      AS pending_orders,
      COALESCE(SUM(total) FILTER (WHERE status = 'paid'), 0)               AS total_revenue,
      COALESCE(SUM(total) FILTER (WHERE status = 'paid'
                                    AND created_at >= ${todayStart}), 0)   AS today_revenue
    FROM orders
  `;
  return {
    total_orders: num(row?.total_orders),
    today_orders: num(row?.today_orders),
    pending_orders: num(row?.pending_orders),
    total_revenue: num(row?.total_revenue),
    today_revenue: num(row?.today_revenue),
  };
}

// ── Financials ───────────────────────────────────────────────────────────────
// The old route looped over every paid order and issued an OrderItem.find plus a
// MenuRecipe.find per line — N + 1 queries inside a loop. This is the same
// arithmetic as one join. An inner join on menu_recipes reproduces the old
// `if (r.ingredient_id)` skip: an order line for a dish with no recipe, or a
// recipe whose ingredient was deleted, contributes nothing.
async function financials() {
  const [revenueRow] = await prisma.$queryRaw`
    SELECT COALESCE(SUM(total), 0) AS revenue, COUNT(*)::int AS paid_orders
    FROM orders
    WHERE status = 'paid'
  `;
  const [costRow] = await prisma.$queryRaw`
    SELECT COALESCE(SUM(r.qty_per_serving * oi.quantity * i.unit_cost), 0) AS cost_of_goods
    FROM orders o
    JOIN order_items  oi ON oi.order_id     = o.id
    JOIN menu_recipes r  ON r.menu_item_id  = oi.menu_item_id
    JOIN ingredients  i  ON i.id            = r.ingredient_id
    WHERE o.status = 'paid'
  `;
  return {
    revenue: num(revenueRow?.revenue),
    paidOrders: num(revenueRow?.paid_orders),
    costOfGoods: num(costRow?.cost_of_goods),
  };
}

// ── Staff performance ────────────────────────────────────────────────────────
async function staffPerformance() {
  // $exists:true + $ne:null is exactly IS NOT NULL. The Mongo $lookup/$unwind on
  // users dropped orders whose waiter no longer exists; an inner join does too.
  const waiters = await prisma.$queryRaw`
    SELECT u.id AS "_id", u.name, u.role,
           COUNT(*)::int AS orders,
           SUM(o.total)  AS revenue
    FROM orders o
    JOIN users u ON u.id = o.waiter_id
    WHERE o.waiter_id IS NOT NULL
    GROUP BY u.id, u.name, u.role
    ORDER BY orders DESC
  `;

  const drivers = await prisma.$queryRaw`
    SELECT u.id AS "_id", u.name,
           COUNT(*)::int          AS deliveries,
           u.driver_rating        AS rating
    FROM deliveries d
    JOIN users u ON u.id = d.driver_id
    WHERE d.driver_id IS NOT NULL AND d.status = 'delivered'
    GROUP BY u.id, u.name, u.driver_rating
    ORDER BY deliveries DESC
  `;

  return {
    waiters: waiters.map((w) => ({
      _id: w._id,
      name: w.name,
      role: w.role,
      orders: num(w.orders),
      revenue: num(w.revenue),
    })),
    drivers: drivers.map((d) => ({
      _id: d._id,
      name: d.name,
      deliveries: num(d.deliveries),
      rating: d.rating === null ? null : num(d.rating),
    })),
  };
}

// ── Inventory alerts ─────────────────────────────────────────────────────────
// The one query Prisma's API genuinely cannot express: a comparison between two
// columns of the same row. `reorder_lead_days` was in the old .select() but never
// existed on the old Mongoose Ingredient schema, so Mongoose omitted it from the JSON; it is
// likewise absent rather than null here.
async function inventoryAlerts() {
  const lowMenuItems = await prisma.$queryRaw`
    SELECT id AS "_id", name, category, stock, min_stock
    FROM menu_items
    WHERE stock <= min_stock AND is_available = true
  `;
  const lowIngredients = await prisma.$queryRaw`
    SELECT id AS "_id", name, unit, stock, min_stock
    FROM ingredients
    WHERE stock <= min_stock
  `;
  return { lowMenuItems, lowIngredients };
}

module.exports = {
  BUCKETS,
  REVENUE_PERIODS,
  revenueTotals,
  revenueChart,
  revenueByPeriod,
  pipelineByStatus,
  cancelledOrders,
  calendarOrders,
  topDishes,
  topItemsSince,
  overviewCounts,
  financials,
  staffPerformance,
  inventoryAlerts,
};
