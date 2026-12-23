const express = require('express');
const router  = express.Router();
const crypto = require('crypto');
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
const { normalizeOrderItems } = require('../utils/orderLines');
// Converted to Prisma in Phase 4: Order, OrderItem, MenuItem, User.
// Phase 5a: MenuRecipe, Ingredient, Delivery.
// Phase 6.3: RestaurantTable (Batch A); ChefOrderAssignment and
// LoyaltyTransaction (Batch B). No Mongoose models are imported here anymore.
const { notify, notifyMany } = require('../utils/notify');
const { Resend } = require('resend');
const { protect, optionalProtect, authorize, requireCheckIn } = require('../middleware/auth');
const { normalizeSpiceWord, cleanInstructions } = require('../utils/spice');
const { releaseTableAfterPayment, findActiveTableOrder } = require('../utils/tableSession');
const orderBooking = require('../services/orderBooking');
const {
  ensureDeliveryRecord, notifyRidersNewDelivery, closeDeliveryForCancelledOrder,
} = require('../services/deliveryRecord');
const {
  resolveOrderDiscounts, consumeDiscounts, recordOrderSpend, releaseOrderDiscounts,
} = require('../services/orderDiscounts');

// ── Email (Resend) ─────────────────────────────────────────────────────────
// Placeholder keeps the module loadable when RESEND_API_KEY is unset; every
// send path is already guarded by the env check above the call.
const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

const sendEmail = async ({ to, subject, html }) => {
  if (!process.env.RESEND_API_KEY) return;
  try {
    await resend.emails.send({ from: process.env.RESEND_FROM || 'Biryani Box <no-reply@biryanibox.com>', to, subject, html });
  } catch (err) { console.error('[Email]', err.message); }
};

// Projections replacing the Mongoose `.populate('field', 'name ...')` calls.
const STAFF_NAME = { select: { id: true, name: true } };
const ORDER_STAFF_RELATIONS = { waiter_id: 'waiter', chef_id: 'chef', served_by: 'servedBy' };

// The old Mongoose Order schema generated this in a pre('save') hook; Prisma has no hooks.
// order_number is unique, so two orders created in the same millisecond must still
// differ — append two random digits to the timestamp.
const nextOrderNumber = () => 'BOX-' + Date.now() + String(crypto.randomInt(0, 100)).padStart(2, '0');

// Mongoose's findOneAndUpdate() resolved to null when no row matched (e.g. a QR
// for a deleted table); Prisma's update() throws P2025 — swallow only that code.
const setTableStatus = (table_number, status) =>
  prisma.restaurantTable
    .update({ where: { table_number }, data: { status } })
    .catch(err => { if (err?.code !== 'P2025') throw err; return null; });

// Takeaway and pickup are the same counter-collection flow.
const isTakeawayOrder = (order) => /^(pickup|takeaway|take-away|take_away)$/i.test(String(order?.order_type || '').trim());

// Waiter 4 is the active waiter with no tables assigned — the one who handles
// delivery and takeaway counter handovers.
const findDeliveryWaiterIds = async () => {
  const allWaiters = await prisma.user.findMany({ where: { role: 'waiter', is_active: true }, select: { id: true } });
  const ids = [];
  for (const waiter of allWaiters) {
    const hasTables = await prisma.restaurantTable.findFirst({
      where: { waiter_id: waiter.id, is_active: true },
      select: { id: true },
    });
    if (!hasTables) ids.push(waiter.id);
  }
  return ids;
};

// ── Customer self-service window ───────────────────────────────────────────
// A customer may cancel (or change) an order for two minutes after placing it —
// the kitchen has not started cooking yet, so nothing is wasted. The window is
// computed from created_at on every read, so no scheduler is needed.
const CANCEL_WINDOW_SECONDS = 120;
// 'pending' is the only status createOrder writes; the second entry keeps the
// window working if a checkout flow ever parks an order for confirmation.
const CANCELLABLE_STATUSES = ['pending', 'pending_confirmation', 'awaiting_payment'];

const cancelMetaFor = (order) => {
  const createdMs  = new Date(order.created_at).getTime();
  const deadlineMs = Number.isFinite(createdMs) ? createdMs + CANCEL_WINDOW_SECONDS * 1000 : 0;
  const secondsLeft = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
  return {
    // A prepaid order cannot be self-cancelled — the money would be stranded
    // without a refund flow, so it has to go through staff.
    can_cancel: secondsLeft > 0
      && !['paid', 'refunded'].includes(order.payment_status)
      && CANCELLABLE_STATUSES.includes(order.status),
    cancel_deadline:       deadlineMs ? new Date(deadlineMs).toISOString() : null,
    cancel_seconds_left:   secondsLeft,
    cancel_window_seconds: CANCEL_WINDOW_SECONDS,
  };
};

// `table_number` is a VarChar(10) holding "1", "Table 1" or "Takeaway".
const tableNumberToInt = (value) => {
  if (!value || value === 'Takeaway') return null;
  const n = parseInt(String(value).match(/\d+/)?.[0] ?? '', 10);
  return Number.isNaN(n) ? null : n;
};

const round2 = (value) => Number((Number(value) || 0).toFixed(2));

// Put ingredient stock back when a kitchen removes an unavailable line from an
// order — the mirror of the deduction createOrder makes.
const restoreIngredientStock = async (items) => {
  const menuIds = [...new Set((items || []).map((item) => item.menu_item_id).filter(Boolean))];
  if (!menuIds.length) return;

  const recipes = await prisma.menuRecipe.findMany({ where: { menu_item_id: { in: menuIds } } });
  if (!recipes.length) return;

  const qtyByItem = new Map();
  for (const item of items) {
    if (!item.menu_item_id) continue;
    qtyByItem.set(item.menu_item_id, (qtyByItem.get(item.menu_item_id) || 0) + (item.quantity || 1));
  }

  await Promise.all(recipes.map((recipe) =>
    prisma.ingredient
      .update({
        where: { id: recipe.ingredient_id },
        data: { stock: { increment: recipe.qty_per_serving * (qtyByItem.get(recipe.menu_item_id) || 1) } },
      })
      .catch(() => {}) // a deleted ingredient must not block the kitchen
  ));
};

// ── Helper: get waiter for a table number ────────────────────────────────
// Tables 1-3 → waiter 1, 4-6 → waiter 2, 7-9 → waiter 3 (dynamic, based on DB assignments)
// Takeaway/Delivery → waiter with role 'waiter' who handles delivery (4th waiter)
const getWaiterForTable = async (tableNumber) => {
  const findWaiter = (waiterId) =>
    waiterId ? prisma.user.findUnique({ where: { id: String(waiterId) } }) : null;

  if (!tableNumber || tableNumber === 'Takeaway') {
    // Waiter 4: delivery/pickup waiter — no tables assigned
    const allWaiters = await prisma.user.findMany({ where: { role: 'waiter', is_active: true } });
    for (const waiter of allWaiters) {
      const hasTables = await prisma.restaurantTable.findFirst({
        where: { waiter_id: waiter.id, is_active: true },
        select: { id: true },
      });
      if (!hasTables) return waiter; // waiter with no tables = delivery waiter
    }
    return null;
  }
  // Try label match first (e.g. "Table 7", "Table 2")
  const byLabel = await prisma.restaurantTable.findFirst({
    where: { label: tableNumber },
    select: { waiter_id: true },
  });
  if (byLabel) return findWaiter(byLabel.waiter_id);
  // Fallback: numeric match
  const tNum = parseInt(tableNumber);
  if (!isNaN(tNum)) {
    const byNum = await prisma.restaurantTable.findFirst({
      where: { table_number: tNum },
      select: { waiter_id: true },
    });
    return findWaiter(byNum?.waiter_id);
  }
  return null;
};

// ── Status permission rules ────────────────────────────────────────────────
const STATUS_PERMISSIONS = {
  start_cooking:     ['chef', 'waiter'],          // only chef/waiter can start cooking
  completed_cooking: ['chef', 'waiter'],          // only chef/waiter can mark cooking done
  at_counter:        ['waiter', 'manager', 'owner'], // counter confirms the packed order is at the counter
  dispatched:        ['waiter', 'manager', 'owner'],
  served:            ['waiter', 'manager', 'owner'],
  paid:              ['waiter', 'manager', 'owner', 'delivery', 'chef'], // rider can mark paid; chef can close pending/cooking orders
  cancelled:         ['manager', 'owner'],
};
// Note: actual next-status is computed dynamically in getNextStatus() based on order_type
// Delivery: completed_cooking → at_counter → dispatched → delivered → paid
// Pickup:   completed_cooking → dispatched (At Counter) → paid
// Dine-in:  completed_cooking → served → paid
const VALID_TRANSITIONS = {
  pending:           ['start_cooking', 'cancelled'],
  start_cooking:     ['completed_cooking', 'cancelled'],
  completed_cooking: ['at_counter', 'dispatched', 'served', 'paid'],   // delivery: at counter → dispatch; pickup skips dispatch → directly paid; dine-in → served
  at_counter:        ['dispatched', 'paid'],     // delivery: at counter → dispatch; pickup → paid
  dispatched:        ['served', 'paid'],          // delivery: dispatched→paid; dine-in: dispatched→served
  delivered:         ['paid'],                    // delivery: delivered→paid (rider marks paid)
  served:            ['paid'],
  paid:              [],
  cancelled:         [],
};

// ── GET /api/orders/financials ────────────────────────────────────────────
router.get('/financials', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const paidOrders = await prisma.order.findMany({ where: { status: 'paid' } });
    let costOfGoods = 0;
    const revenue = paidOrders.reduce((sum, order) => sum + (order.total || 0), 0);

    // OrderItem.menu_item_id is nullable (item may be deleted from the menu, the
    // order keeps its name/price snapshot). Filtering on `null` makes Prisma throw,
    // so those rows are excluded here and the recipe lookup is batched to avoid an
    // N+1 query per order item.
    const orderIds = paidOrders.map((o) => o.id);
    const items = orderIds.length
      ? await prisma.orderItem.findMany({
          where: { order_id: { in: orderIds }, menu_item_id: { not: null } },
        })
      : [];

    const menuItemIds = [...new Set(items.map((i) => i.menu_item_id))];
    const recipes = menuItemIds.length
      ? await prisma.menuRecipe.findMany({
          where: { menu_item_id: { in: menuItemIds } },
          include: { ingredient: true },
        })
      : [];

    const recipesByItem = new Map();
    for (const r of recipes) {
      if (!recipesByItem.has(r.menu_item_id)) recipesByItem.set(r.menu_item_id, []);
      recipesByItem.get(r.menu_item_id).push(r);
    }

    for (const item of items) {
      for (const r of recipesByItem.get(item.menu_item_id) || []) {
        if (r.ingredient) costOfGoods += r.qty_per_serving * item.quantity * (r.ingredient.unit_cost || 0);
      }
    }
    const profit = revenue - costOfGoods;

    // Breakeven analysis
    const fixedCosts = parseFloat(process.env.MONTHLY_FIXED_COSTS || '5000');
    const avgOrderValue = paidOrders.length > 0 ? revenue / paidOrders.length : 0;
    const avgCostPerOrder = paidOrders.length > 0 ? costOfGoods / paidOrders.length : 0;
    const contributionMargin = avgOrderValue - avgCostPerOrder;
    const breakevenOrders = contributionMargin > 0 ? Math.ceil(fixedCosts / contributionMargin) : 0;
    const breakevenRevenue = breakevenOrders * avgOrderValue;

    res.json({
      success: true,
      data: {
        revenue: +revenue.toFixed(2),
        costOfGoods: +costOfGoods.toFixed(2),
        profit: +profit.toFixed(2),
        profitMargin: revenue > 0 ? +((profit / revenue) * 100).toFixed(2) : 0,
        totalOrders: paidOrders.length,
        avgOrderValue: +avgOrderValue.toFixed(2),
        breakeven: {
          fixedCosts: +fixedCosts.toFixed(2),
          contributionMarginPerOrder: +contributionMargin.toFixed(2),
          ordersNeeded: breakevenOrders,
          revenueNeeded: +breakevenRevenue.toFixed(2),
          achieved: revenue >= breakevenRevenue,
        }
      }
    });
  } catch (err) { next(err); }
});

// ── GET /api/orders/history/:customerId ───────────────────────────────────
router.get('/history/:customerId', protect, async (req, res, next) => {
  try {
    // Customers can only retrieve their own order history
    if (req.user.role === 'customer' && req.user.id !== req.params.customerId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    // Sort: paid/delivered orders first (most recently completed), then active orders by date
    const orders = await prisma.order.findMany({
      where: { customer_id: req.params.customerId },
      orderBy: [{ updated_at: 'desc' }, { created_at: 'desc' }],
    });

    // Batch-fetch delivery records for all delivery orders in one query
    const deliveryOrderIds = orders.filter(o => o.order_type === 'delivery').map(o => o.id);
    const deliveries = deliveryOrderIds.length
      ? await prisma.delivery.findMany({
          where: { order_id: { in: deliveryOrderIds } },
          select: {
            order_id: true, status: true, waiter_dispatched: true,
            picked_up_at: true, in_transit_at: true, delivered_at: true,
          },
        })
      : [];
    const deliveryByOrderId = {};
    deliveries.forEach(d => { deliveryByOrderId[d.order_id] = withId(d); });

    const result = [];
    for (const o of orders) {
      const items = await prisma.orderItem.findMany({
        where: { order_id: o.id },
        include: { menuItem: { select: { id: true, name: true, image_url: true, category: true, price: true } } },
      });
      result.push({
        ...withId(o),
        delivery: deliveryByOrderId[o.id] || null,
        items: items.map(item => ({
          _id: item.id,
          menu_item_id: item.menuItem?.id || item.menu_item_id,
          name: item.name || item.menuItem?.name || 'Item',
          category: item.menuItem?.category || '',
          image_url: item.menuItem?.image_url || '',
          quantity: item.quantity,
          unit_price: item.unit_price,
          price: item.unit_price,
          added_quantity: item.added_quantity || 0,
        })),
      });
    }
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ── GET /api/orders/live/:customerId — ALL active orders for THIS customer ─
router.get('/live/:customerId', protect, async (req, res, next) => {
  try {
    // Customers can only see their own live orders
    if (req.user.role === 'customer' && req.user.id !== req.params.customerId) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    // Include 'delivered' and 'paid' so the customer sees the final completed step
    // Only show truly active orders — paid/delivered/cancelled go to Order History
    const orders = await prisma.order.findMany({
      where: {
        customer_id: req.params.customerId,
        status: { notIn: ['paid', 'cancelled', 'delivered'] },
      },
      include: { waiter: STAFF_NAME, chef: STAFF_NAME, servedBy: STAFF_NAME },
      orderBy: { created_at: 'desc' },
    });
    if (!orders.length) return res.json({ success: true, data: null, all: [] });
    // Return first as 'data' for backward compat, plus full array as 'all'
    const all = [];
    for (const order of orders) {
      const items = foldRelations(
        await prisma.orderItem.findMany({
          where: { order_id: order.id },
          include: { menuItem: { select: { id: true, name: true } } },
        }),
        { menu_item_id: 'menuItem' },
      );
      // For delivery orders, include delivery record with live rider location
      let delivery = null;
      if (order.order_type === 'delivery') {
        delivery = await prisma.delivery.findFirst({
          where: { order_id: order.id },
          select: {
            status: true, waiter_dispatched: true, driver_id: true,
            rider_lat: true, rider_lng: true, current_location: true,
            assigned_at: true, dispatched_at: true, picked_up_at: true,
            in_transit_at: true, delivered_at: true,
            driver: { select: { id: true, name: true, phone: true, vehicle_type: true } },
          },
        });
        if (delivery) delivery = foldRelations(delivery, { driver_id: 'driver' });
      }
      all.push({ ...foldRelations(order, ORDER_STAFF_RELATIONS), items, delivery });
    }
    res.json({ success: true, data: all[0], all });
  } catch (err) { next(err); }
});

// ── GET /api/orders/my-waiter-orders/:waiterId ──────────────────────────
router.get('/my-waiter-orders/:waiterId', protect, async (req, res, next) => {
  try {
    const canViewOthers = ['owner', 'manager'].includes(req.user.role);
    const isSelf = req.user.role === 'waiter' && String(req.user.id) === String(req.params.waiterId);
    if (!canViewOthers && !isSelf) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const { period } = req.query;
    let dateFilter = {};
    const now = new Date();
    if (period === 'today') dateFilter = { created_at: { gte: new Date(now.setHours(0,0,0,0)) } };
    else if (period === 'weekly') { const w = new Date(); w.setDate(w.getDate()-7); dateFilter = { created_at: { gte: w } }; }
    else if (period === 'monthly') { const m = new Date(); m.setMonth(m.getMonth()-1); dateFilter = { created_at: { gte: m } }; }
    const orders = await prisma.order.findMany({
      where: {
        waiter_id: req.params.waiterId,
        status: { in: ['served', 'paid'] },
        ...dateFilter,
      },
      include: { customer: { select: { id: true, name: true, phone: true } } },
      orderBy: { created_at: 'desc' },
    });
    const result = [];
    for (const o of orders) {
      const items = await prisma.orderItem.findMany({
        where: { order_id: o.id },
        include: { menuItem: { select: { id: true, name: true } } },
      });
      result.push({
        ...foldRelations(o, { customer_id: 'customer' }),
        items: items.map(i => ({ _id: i.id, name: i.name || i.menuItem?.name || 'Unknown', quantity: i.quantity, unit_price: i.unit_price, added_quantity: i.added_quantity || 0 })),
      });
    }
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ── GET /api/orders/my-chef-orders/:chefId ───────────────────────────────
router.get('/my-chef-orders/:chefId', protect, async (req, res, next) => {
  try {
    const canViewOthers = ['owner', 'manager'].includes(req.user.role);
    const isSelf = req.user.role === 'chef' && String(req.user.id) === String(req.params.chefId);
    if (!canViewOthers && !isSelf) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const { period } = req.query;
    let dateFilter = {};
    if (period === 'today') { const t = new Date(); t.setHours(0,0,0,0); dateFilter = { created_at: { gte: t } }; }
    else if (period === 'weekly') { const w = new Date(); w.setDate(w.getDate()-7); dateFilter = { created_at: { gte: w } }; }
    else if (period === 'monthly') { const m = new Date(); m.setMonth(m.getMonth()-1); dateFilter = { created_at: { gte: m } }; }
    const orders = await prisma.order.findMany({
      where: {
        chef_id: req.params.chefId,
        status: { in: ['completed_cooking', 'served', 'paid'] },
        ...dateFilter,
      },
      include: { customer: { select: { id: true, name: true, phone: true } } },
      orderBy: { created_at: 'desc' },
    });
    const result = [];
    for (const o of orders) {
      const items = await prisma.orderItem.findMany({
        where: { order_id: o.id },
        include: { menuItem: { select: { id: true, name: true, category: true } } },
      });
      result.push({
        ...foldRelations(o, { customer_id: 'customer' }),
        items: items.map(i => ({ _id: i.id, name: i.name || i.menuItem?.name || 'Unknown', category: i.menuItem?.category || '', quantity: i.quantity, unit_price: i.unit_price, added_quantity: i.added_quantity || 0 })),
      });
    }
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

// ── GET /api/orders ───────────────────────────────────────────────────────
router.get('/', protect, async (req, res, next) => {
  try {
    const { status, table, waiter_id, chef_id, order_type, period, customer_id } = req.query;
    const filter = {};

    // ── CUSTOMER: only see their own orders ───────────────────────────────────
    if (req.user.role === 'customer') {
      filter.customer_id = req.user.id;
      if (status) filter.status = status;
      const orders = await prisma.order.findMany({
        where: filter,
        orderBy: { created_at: 'desc' },
        take: 50,
      });
      const orderIds = orders.map(o => o.id);
      const allItems = await prisma.orderItem.findMany({
        where: { order_id: { in: orderIds } },
        include: { menuItem: { select: { id: true, name: true, category: true, image_url: true } } },
      });
      const itemsByOrder = {};
      allItems.forEach(item => {
        const key = item.order_id;
        if (!itemsByOrder[key]) itemsByOrder[key] = [];
        itemsByOrder[key].push({ _id: item.id, name: item.name || item.menuItem?.name || 'Item', category: item.menuItem?.category || '', quantity: item.quantity, added_quantity: item.added_quantity || 0, unit_price: item.unit_price, price: item.unit_price });
      });
      const data = orders.map(o => ({ ...withId(o), items: itemsByOrder[o.id] || [] }));
      return res.json({ success: true, count: data.length, data });
    }

    // ── STAFF: full query support ─────────────────────────────────────────────
    if (status) filter.status = status;
    if (table) filter.table_number = table;
    if (waiter_id) filter.waiter_id = waiter_id;
    if (chef_id) filter.chef_id = chef_id;
    if (order_type) filter.order_type = order_type;
    if (customer_id) filter.customer_id = customer_id;
    if (period) {
      if (period === 'today') filter.created_at = { gte: new Date(new Date().setHours(0,0,0,0)) };
      else if (period === 'weekly') { const w = new Date(); w.setDate(w.getDate()-7); filter.created_at = { gte: w }; }
      else if (period === 'monthly') { const m = new Date(); m.setMonth(m.getMonth()-1); filter.created_at = { gte: m }; }
    }
    if (req.user.role === 'chef') {
      // Pending orders are the live queue; cancelled orders stay visible so the
      // chef sees what the customer called off (and why) instead of it vanishing.
      filter.OR = [{ status: 'pending' }, { status: 'cancelled' }, { chef_id: req.user.id }];
      delete filter.chef_id;
    }

    // ── WAITER: only see orders in their zone ────────────────────────────────
    if (req.user.role === 'waiter') {
      const waiterTables = await prisma.restaurantTable.findMany({
        where: { waiter_id: req.user.id, is_active: true },
        select: { table_number: true },
      });
      const waiterTableNums = waiterTables.map(t => t.table_number);
      const isDeliveryWaiter = waiterTableNums.length === 0;
      if (isDeliveryWaiter) {
        // Delivery waiter sees only delivery/pickup/takeaway orders
        filter.order_type = { in: ['delivery', 'pickup', 'takeaway'] };
      } else {
        // Dine-in waiter sees only orders for their tables
        // table_number stored as "1", "2", "Table 1", "Table 2" — match both formats
        const tablePatterns = waiterTableNums.flatMap(n => [String(n), `Table ${n}`]);
        filter.table_number = { in: tablePatterns };
      }
    }
    const orders = await prisma.order.findMany({
      where: filter,
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        waiter:   STAFF_NAME,
        chef:     STAFF_NAME,
        servedBy: STAFF_NAME,
      },
      orderBy: { created_at: 'desc' },
    });
    const orderIds = orders.map(o => o.id);
    const allItems = await prisma.orderItem.findMany({
      where: { order_id: { in: orderIds } },
      include: { menuItem: { select: { id: true, name: true, category: true, image_url: true } } },
    });
    const itemsByOrder = {};
    allItems.forEach(item => {
      const key = item.order_id;
      if (!itemsByOrder[key]) itemsByOrder[key] = [];
      itemsByOrder[key].push({ _id: item.id, menu_item_id: item.menuItem?.id || item.menu_item_id, name: item.name || item.menuItem?.name || 'Unknown Item', category: item.menuItem?.category || '', image_url: item.menuItem?.image_url || '', quantity: item.quantity, added_quantity: item.added_quantity || 0, unit_price: item.unit_price, price: item.unit_price });
    });
    // Include delivery record for delivery AND pickup orders (for waiter name + dispatch gating)
    const deliveryOrderIds = orders
      .filter(o => ['delivery','pickup','takeaway'].includes(o.order_type))
      .map(o => o.id);
    const deliveryRecords = deliveryOrderIds.length
      ? (await prisma.delivery.findMany({
          where: { order_id: { in: deliveryOrderIds } },
          select: {
            id: true, order_id: true, status: true, driver_id: true, waiter_dispatched: true,
            rider_lat: true, rider_lng: true, dispatched_by: true,
            pickup_otp_verified_at: true,
            dispatchedBy: { select: { id: true, name: true } },
            driver: { select: { id: true, name: true } },
          },
        })).map(d => foldRelations(d, { driver_id: 'driver', dispatched_by: 'dispatchedBy' }))
      : [];
    const deliveryByOrder = {};
    deliveryRecords.forEach(d => { deliveryByOrder[d.order_id] = d; });

    const data = orders.map(o => ({
      ...foldRelations(o, { customer_id: 'customer', ...ORDER_STAFF_RELATIONS }),
      items:    itemsByOrder[o.id] || [],
      delivery: ['delivery','pickup','takeaway'].includes(o.order_type)
        ? (deliveryByOrder[o.id] || null)
        : null,
    }));
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
});

// ── GET /api/orders/track/:id — public tracker for guest (table QR) orders ──
// Returns only the fields the customer tracker needs (including the bill total
// and payment status so the tracker can show Paid / Pending and the bill). For
// delivery orders the assigned rider's name, phone and live position are
// included so the customer can follow the order on the live map — never any
// other staff data. Order ids are random tokens, so they are not guessable.
router.get('/track/:id', optionalProtect, async (req, res, next) => {
  try {
    // No format guard: ids are either preserved ObjectIds or Prisma cuids, and
    // an unknown id simply misses below, so nothing is enumerable either way.
    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const items = await prisma.orderItem.findMany({
      where: { order_id: order.id },
      select: { name: true, quantity: true, unit_price: true, added_quantity: true },
    });

    // Delivery orders carry the rider's live position for the customer's map.
    let delivery = null;
    if (String(order.order_type || '').toLowerCase() === 'delivery') {
      const d = await prisma.delivery.findFirst({
        where: { order_id: order.id },
        include: { driver: { select: { name: true, phone: true } } },
      });
      if (d) {
        delivery = {
          status: d.status,
          waiter_dispatched: d.waiter_dispatched,
          assigned_at: d.assigned_at,
          dispatched_at: d.dispatched_at,
          picked_up_at: d.picked_up_at,
          in_transit_at: d.in_transit_at,
          delivered_at: d.delivered_at,
          estimated_mins: d.estimated_mins,
          distance_km: d.distance_km,
          rider_lat: d.rider_lat,
          rider_lng: d.rider_lng,
          last_location_at: d.last_location_at,
          rider_name: d.driver?.name || null,
          rider_phone: d.driver?.phone || null,
        };
      }
    }

    res.json({
      success: true,
      data: {
        _id:          order.id,
        order_number: order.order_number,
        status:       order.status,
        order_type:   order.order_type,
        table_number: order.table_number,
        delivery_address: order.delivery_address,
        total:        order.total,
        // Payment state + bill breakdown for the tracker's Payment Status / View Bill
        subtotal:           order.subtotal,
        coupon_discount:    order.coupon_discount,
        gift_card_discount: order.gift_card_discount,
        tier_discount:      order.tier_discount,
        delivery_fee:       order.delivery_fee,
        coupon_code:        order.coupon_code,
        gift_card_code:     order.gift_card_code,
        payment_status:     order.payment_status,
        payment_method:     order.payment_method,
        customer_name:  order.customer_name,
        customer_phone: order.customer_phone,
        customer_email: order.customer_email,
        created_at:   order.created_at,
        updated_at:   order.updated_at,
        // The live countdown needs the kitchen clock and the ride length to show
        // an honest ETA. These are timestamps and a distance — no prices.
        estimated_cooking_minutes: order.estimated_cooking_minutes,
        cooking_started_at:   order.cooking_started_at,
        cooking_completed_at: order.cooking_completed_at,
        paid_at:      order.paid_at,
        served_at:    order.served_at,
        distance_km:  order.distance_km,
        items,
        delivery,
        // Lines the kitchen took off as unavailable (kept after the item rows go)
        removed_items: Array.isArray(order.removed_items) ? order.removed_items : [],
        // Cancellation audit for the customer tracker / history card
        cancelled_at:  order.cancelled_at,
        cancelled_by:  order.cancelled_by,
        cancel_reason: order.cancel_reason,
        // Drives the 2-minute cancel / change countdown on the customer side.
        ...cancelMetaFor(order),
      },
    });
  } catch (err) { next(err); }
});

router.get('/:id', protect, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: {
        customer: { select: { id: true, name: true, email: true, phone: true } },
        waiter:   STAFF_NAME,
        chef:     STAFF_NAME,
      },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    // A customer may only read their own order; staff roles need full access.
    if (req.user.role === 'customer' && String(order.customer_id || '') !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const items = foldRelations(
      await prisma.orderItem.findMany({
        where: { order_id: order.id },
        include: { menuItem: { select: { id: true, name: true, image_url: true, category: true } } },
      }),
      { menu_item_id: 'menuItem' },
    );
    // For delivery orders, bundle delivery status so the customer tracker can show
    // Dispatched / Delivering / Delivered steps accurately.
    let delivery = null;
    if (order.order_type === 'delivery') {
      delivery = await prisma.delivery.findFirst({
        where: { order_id: order.id },
        select: {
          status: true, waiter_dispatched: true, driver_id: true,
          assigned_at: true, dispatched_at: true, picked_up_at: true,
          in_transit_at: true, delivered_at: true,
        },
      });
      if (delivery) delivery = withId(delivery);
    }
    res.json({ success: true, data: { ...foldRelations(order, { customer_id: 'customer', ...ORDER_STAFF_RELATIONS }), items, delivery, ...cancelMetaFor(order) } });
  } catch (err) { next(err); }
});

/**
 * Add-on items for a table that already has an open bill.
 *
 * The WhatsApp "Add Items" button reopens the menu with `?table=N&add=<id>`;
 * whatever the guest picks is merged into that same order — same table, same
 * order number, same bill — instead of opening a second order. The chef sees
 * it again in the kitchen queue so the new lines get their own confirm/time
 * (and can be taken off if unavailable), and the customer gets an updated
 * WhatsApp copy.
 */
const mergeItemsIntoOrder = async ({
  res,
  target,
  incomingItems,
  contactName,
  contactPhone,
  contactEmail,
  assignedWaiterId,
  resolvedTableNum,
  tableLabel,
}) => {
  // 1. Merge lines: bump quantity when the same dish at the same price is
  //    already on the bill, otherwise append a new line.
  let existing = target.items || [];
  for (const line of incomingItems) {
    const match = existing.find(
      (row) => row.menu_item_id === line.menu_item_id && Number(row.unit_price) === Number(line.unit_price)
    );
    if (match) {
      const bumped = await prisma.orderItem.update({
        where: { id: match.id },
        data: {
          quantity: { increment: line.quantity },
          // Mark these units as added after the first order so every view can
          // tell the line grew ("added twice").
          added_quantity: { increment: line.quantity },
        },
      });
      existing = existing.map((row) => (row.id === match.id ? bumped : row));
    } else {
      const created = await prisma.orderItem.create({
        data: { ...line, order_id: target.id, added_quantity: line.quantity },
      });
      existing = [...existing, created];
    }
  }

  const items = await prisma.orderItem.findMany({ where: { order_id: target.id } });
  const subtotal = round2(items.reduce(
    (sum, item) => sum + (Number(item.unit_price) || 0) * (Number(item.quantity) || 0),
    0
  ));
  const coupon = round2(Math.min(target.coupon_discount || 0, subtotal));
  const gift = round2(Math.min(target.gift_card_discount || 0, Math.max(0, subtotal - coupon)));
  const tier = round2(Math.min(target.tier_discount || 0, Math.max(0, subtotal - coupon - gift)));
  const deliveryFee = Number(target.delivery_fee) || 0;
  const total = round2(Math.max(0, subtotal - coupon - gift - tier + deliveryFee));

  // 2. The added lines go back through the kitchen queue: any chef can pick
  //    the order up, confirm a fresh cook time and take off anything missing.
  const backToKitchen = target.status !== 'pending';
  const updated = await prisma.order.update({
    where: { id: target.id },
    data: {
      subtotal,
      coupon_discount: coupon,
      gift_card_discount: gift,
      tier_discount: tier,
      total,
      status: 'pending',
      chef_id: null,
      cooking_started_at: null,
      cooking_completed_at: null,
      cooking_duration_minutes: null,
      served_at: null,
      served_by: null,
      cancelled_at: null,
      cancelled_by: null,
      cancel_reason: null,
      estimated_cooking_minutes: backToKitchen ? 20 : (target.estimated_cooking_minutes || 20),
      // A first order placed by staff may lack contact; fill in what the guest typed.
      customer_name: target.customer_name || contactName || null,
      customer_phone: target.customer_phone || contactPhone || null,
      customer_email: target.customer_email || contactEmail || null,
      waiter_id: target.waiter_id || assignedWaiterId || null,
    },
    include: { waiter: STAFF_NAME, chef: STAFF_NAME, servedBy: STAFF_NAME },
  });

  // The added lines grew the bill: book the extra spend toward the customer's
  // reward milestone (a prepaid order still waiting on payment is booked when
  // its payment is confirmed instead).
  const spendDelta = round2(total - (Number(target.total) || 0));
  if (target.customer_id && spendDelta > 0 && target.status !== 'awaiting_payment') {
    try {
      await prisma.$transaction((tx) =>
        recordOrderSpend(tx, { userId: target.customer_id, amount: spendDelta, orderId: target.id }));
    } catch (err) {
      console.error('[Orders] Reward spend was not recorded for the add-on:', err?.message || err);
    }
  }

  // 3. Deduct ingredients for the added lines (same best-effort rule as createOrder).
  const menuIds = [...new Set(incomingItems.map((item) => item.menu_item_id).filter(Boolean))];
  if (menuIds.length) {
    const recipeRows = await prisma.menuRecipe.findMany({ where: { menu_item_id: { in: menuIds } } });
    if (recipeRows.length) {
      const qtyByItem = new Map(incomingItems.map((item) => [item.menu_item_id, item.quantity || 1]));
      await Promise.all(recipeRows.map((r) =>
        prisma.ingredient
          .update({
            where: { id: r.ingredient_id },
            data: { stock: { decrement: r.qty_per_serving * (qtyByItem.get(r.menu_item_id) || 1) } },
          })
          .catch(() => {})
      ));
    }
  }

  // 4. Back to the kitchen: the same ERP alert the chef already knows.
  const addedSummary = incomingItems.map((item) => `${item.name} ×${item.quantity}`).join(', ');
  const whereLabel = tableLabel || (/^(pickup|takeaway|take-away|take_away)$/i.test(String(target.order_type || ''))
    ? 'Pickup'
    : target.order_type === 'delivery' ? 'Delivery' : `Table ${resolvedTableNum}`);
  const notifyStaff = (async () => {
    const staff = await prisma.user.findMany({
      where: { role: { in: ['chef', 'owner', 'manager'] }, is_active: true },
      select: { id: true, role: true },
    });
    if (!staff.length) return;
    await notifyMany(staff.map((u) => (u.role === 'chef'
      ? {
          user_id: u.id, type: 'new_order', title: '👨‍🍳 Customer Added Items — Kitchen',
          message: `Order #${updated.order_number} — ${whereLabel}. Added later by customer: ${addedSummary}. Same bill, new total ₹${total}. Earlier items stay as they are.`,
        }
      : {
          user_id: u.id, type: 'new_order', title: '➕ Items Added to Order',
          message: `Order #${updated.order_number} — ${whereLabel}. Added later by customer: ${addedSummary}. Same bill, new total ₹${total}.`,
        })));
  })();
  const occupyTable = resolvedTableNum ? setTableStatus(resolvedTableNum, 'occupied') : Promise.resolve();
  await Promise.all([notifyStaff, occupyTable]);

  // Waiter4 also keeps the counter handover in step when a takeaway order grows.
  if (/^(pickup|takeaway|take-away|take_away)$/i.test(String(target.order_type || ''))) {
    const waiter4Ids = await findDeliveryWaiterIds();
    await notifyMany(waiter4Ids.map((id) => ({
      user_id: id, type: 'new_order',
      title: `📦 Takeaway Order Updated — ${updated.order_number}`,
      message: `Customer added more items to takeaway order #${updated.order_number}: ${addedSummary}. New total: ₹${total}. It goes back to the chef — wait for the ready alert.`,
    })));
  }

  // 5. The customer's updated copy on WhatsApp (same bill, new total).
  const bookingPhone = contactPhone || updated.customer_phone || '';
  if (bookingPhone) {
    orderBooking.recordOrderBooking({
      addon: true,
      name: contactName || updated.customer_name || '',
      email: contactEmail || updated.customer_email || null,
      phone: bookingPhone,
      order_type: updated.order_type || 'dine-in',
      table_number: updated.table_number || tableLabel || '',
      payment_method: updated.payment_method,
      items: items.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
        added_quantity: item.added_quantity || 0,
      })),
      added_items: incomingItems.map((item) => ({
        name: item.name,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
      total,
      order_id: updated.id,
      order_number: updated.order_number,
    }).catch((err) => {
      console.error('[Leads] The add-on booking was not recorded:', err?.message || err);
    });
  }

  return res.status(200).json({
    success: true,
    message: 'Items added to your order',
    data: {
      ...withId(updated),
      items: withIds(items),
      ...cancelMetaFor(updated),
      add_to_existing: true,
    },
  });
};

// ── POST /api/orders ───────────────────────────────────────────────────────
// Shared by the signed-in route (customers + staff POS) and the public
// /guest route used by table-QR ordering.
const createOrder = async (req, res, next) => {
  try {
    const { items, table_number: rawTableNumber, table_token, order_type, payment_method, spiceness,
            delivery_address, delivery_notes, distance_km, knock_bell, pickup_extra_items,
            // Customer-typed request ("no onions", "pack separately") shown to the kitchen
            special_instructions,
            // Customer contact details (name + phone mandatory, email optional)
            customer_name, customer_phone, customer_email,
            // Discount codes sent from Cart.jsx — the server prices them from the
            // database; any client-sent coupon_discount / gift_card_discount is ignored
            coupon_code,
            gift_card_code,
            gift_card_amount,
            // Add-on items to an existing dine-in order (from the WhatsApp "Add Items" button)
            add_to_order: rawAddToOrder,
          } = req.body;

    // A QR token is authoritative and may stand in for the ?table=N parameter,
    // so the table number stays mutable for the guest validation below.
    let table_number = rawTableNumber;

    // Guests (no token) can order from a table QR without signing in.
    // Every other role keeps the existing behaviour.
    const actor    = req.user || null;
    const isGuest  = !actor;
    const isCustomerRole = actor?.role === 'customer';

    // For customers: always use their own ID as customer_id; ignore any waiter_id from body
    // For staff (POS): use the customer_id from body if provided
    // For guests: no customer account is linked — contact details are stored on the order
    const customer_id = isCustomerRole
      ? actor._id
      : (actor ? (req.body.customer_id || null) : null);

    // waiter_id: only trust it from staff, never from customers/guests
    const waiter_id = (isCustomerRole || isGuest) ? null : (req.body.waiter_id || null);

    // ── Customer contact details (name + phone required, email optional) ──────
    // An add-on from the WhatsApp "Add Items" button comes from a guest who
    // already gave their details on the first order: borrow the missing ones
    // from that order instead of asking again.
    const addToOrderId = String(rawAddToOrder || '').trim();
    let addOnContact = null;
    if (addToOrderId && (isCustomerRole || isGuest)) {
      try {
        addOnContact = await prisma.order.findUnique({
          where: { id: addToOrderId },
          select: { customer_name: true, customer_phone: true, customer_email: true },
        });
      } catch {
        addOnContact = null;
      }
    }
    const contactName  = String(customer_name  || addOnContact?.customer_name  || '').trim();
    const contactPhone = String(customer_phone || addOnContact?.customer_phone || '').trim();
    const contactEmail = String(customer_email || addOnContact?.customer_email || '').trim();
    if (isCustomerRole || isGuest) {
      if (!contactName)
        return res.status(400).json({ success: false, message: 'Full name is required to place the order' });
      if (!contactPhone)
        return res.status(400).json({ success: false, message: 'Phone number is required to place the order' });
      if (contactEmail && !/^\S+@\S+\.\S+$/.test(contactEmail))
        return res.status(400).json({ success: false, message: 'Please enter a valid email address' });
    }

    if (!items || !items.length) return res.status(400).json({ success: false, message: 'No items in order' });

    const isTakeaway  = order_type === 'takeaway' || order_type === 'pickup' || table_number === 'Takeaway';
    const isDelivery  = order_type === 'delivery';
    const needsAddress = isDelivery;
    // An add-on to a delivery order reuses that order's existing address, so the
    // address is only required when a fresh order is being created (checked below).
    if (needsAddress && (!delivery_address || !delivery_address.trim()) && !addToOrderId)
      return res.status(400).json({ success: false, message: 'Delivery address is required for home delivery orders.' });

    // Guests may order dine-in from a table, or take away / get delivery.
    // A dine-in order still needs a table (QR token or table number); take away
    // and delivery only need the contact details checked above (plus an address
    // for delivery).
    const needsTable = !isDelivery && !isTakeaway;
    if (isGuest && needsTable && (!table_number && !table_token))
      return res.status(403).json({
        success: false,
        message: 'Please scan the QR code on your table to place a dine-in order, or choose take away / delivery.',
      });

    // Validate items. One query instead of one per line, and the response names
    // the stale ids. A cart persisted in localStorage outlives a menu change, so
    // a generic 404 left the same dead line blocking checkout on every retry.
    const requestedIds = [...new Set(items.map((item) => String(item.menu_item_id || '')))];
    const foundItems = await prisma.menuItem.findMany({
      where: { id: { in: requestedIds } },
      select: { id: true, name: true, price: true, is_available: true },
    });
    const menuById = new Map(foundItems.map((menuItem) => [menuItem.id, menuItem]));

    const staleItemIds = requestedIds.filter((id) => !menuById.has(id));
    if (staleItemIds.length) {
      return res.status(404).json({
        success: false,
        code: 'MENU_ITEM_NOT_FOUND',
        message: staleItemIds.length === 1
          ? 'An item in your cart is no longer on the menu'
          : `${staleItemIds.length} items in your cart are no longer on the menu`,
        stale_item_ids: staleItemIds,
      });
    }

    const unavailableItem = foundItems.find((menuItem) => !menuItem.is_available);
    if (unavailableItem) {
      return res.status(400).json({
        success: false,
        code: 'MENU_ITEM_UNAVAILABLE',
        message: `${unavailableItem.name} is unavailable`,
      });
    }

    // Quantities are validated as whole numbers (1–99) before any money is
    // calculated, so a negative/fractional/NaN quantity can never corrupt the
    // subtotal or turn the order into a ₹0 "paid" order.
    const normalizedLines = normalizeOrderItems(items, menuById);
    if (normalizedLines.error) {
      return res.status(normalizedLines.error.status).json({
        success: false,
        code: normalizedLines.error.code,
        message: normalizedLines.error.message,
      });
    }
    const { orderItems } = normalizedLines;
    const subtotal = normalizedLines.subtotal;

    const dist = parseFloat(distance_km) || 0;

    // Dynamic delivery fee via pricing engine
    let deliveryFee = 0;
    if (isDelivery && delivery_address) {
      try {
        const { calculateDeliveryPrice } = require('../services/deliveryPricingService');
        const pricing = await calculateDeliveryPrice(delivery_address, subtotal);
        if (!pricing.error) {
          deliveryFee = pricing.deliveryFee;
        } else {
          return res.status(422).json({ success: false, message: pricing.error });
        }
      } catch (pErr) {
        console.error('[Orders] Pricing engine error:', pErr.message);
        deliveryFee = dist > 0 ? Math.round(dist * 10) : 40; // fallback
      }
    }

    // Discounts are priced from the database, never from amounts the client
    // sends: only signed-in customers can redeem a reward code or gift card.
    const customerAccountId = isCustomerRole ? (actor?._id || actor?.id || customer_id || null) : null;
    const discounts = customerAccountId && !addToOrderId
      ? await resolveOrderDiscounts({
          userId: customerAccountId,
          subtotal,
          couponCode: coupon_code,
          giftCardCode: gift_card_code,
          requestedGiftAmount: gift_card_amount,
        })
      : { coupon: null, couponDiscount: 0, couponCode: null, giftCard: null, giftDiscount: 0, giftCardCode: null };
    const couponDiscount = discounts.couponDiscount;
    const giftDiscount = discounts.giftDiscount;

    const total = +Math.max(0, subtotal - couponDiscount - giftDiscount + deliveryFee).toFixed(2);

    // Resolve numeric table number — handles both '1' and 'Table 1' formats
    let resolvedTableNum = null;
    if (table_number && table_number !== 'Takeaway') {
      const parsed = parseInt(table_number);
      if (!isNaN(parsed)) {
        resolvedTableNum = parsed;
      } else {
        // Try to extract number from label like "Table 1" or "Table 7"
        const match = String(table_number).match(/\d+/);
        if (match) resolvedTableNum = parseInt(match[0]);
      }
    }

    // A guest's QR must point at a real table. A token, when the card carries
    // one, is authoritative: it fixes the table number and must not be expired.
    // Cards printed before tokens existed still work through ?table=N alone.
    // Either way the row carries the waiter, so no second lookup is needed.
    let tableWaiterId = null;
    if (isGuest && needsTable) {
      const token = String(table_token || '').trim();
      if (token) {
        const tokenTable = await prisma.restaurantTable.findFirst({
          where: { qr_token: token, is_active: true },
          select: { table_number: true, qr_token_expires_at: true, waiter_id: true },
        });
        if (!tokenTable) {
          return res.status(403).json({
            success: false,
            code: 'TABLE_TOKEN_INVALID',
            message: 'This table QR code is not recognised — please ask our staff for a fresh one.',
          });
        }
        if (!tokenTable.qr_token_expires_at || new Date(tokenTable.qr_token_expires_at).getTime() <= Date.now()) {
          return res.status(403).json({
            success: false,
            code: 'TABLE_TOKEN_EXPIRED',
            message: 'This table QR code has expired — please ask our staff for a fresh one.',
          });
        }
        if (resolvedTableNum && resolvedTableNum !== tokenTable.table_number) {
          return res.status(403).json({
            success: false,
            code: 'TABLE_TOKEN_MISMATCH',
            message: 'That QR code belongs to another table — please rescan the code on your table.',
          });
        }
        // The token wins over whatever the URL claimed.
        resolvedTableNum = tokenTable.table_number;
        table_number = String(tokenTable.table_number);
        tableWaiterId = tokenTable.waiter_id || null;
      } else {
        // Legacy ?table=N link — same single lookup proves the table and its waiter.
        const tableRow = resolvedTableNum
          ? await prisma.restaurantTable.findFirst({
              where: { table_number: resolvedTableNum },
              select: { id: true, waiter_id: true },
            })
          : null;
        if (!tableRow)
          return res.status(400).json({ success: false, message: 'Unknown table — please rescan the QR code on your table.' });
        tableWaiterId = tableRow.waiter_id || null;
      }
    }

    // Auto-assign waiter based on table
    let assignedWaiterId = waiter_id;
    if (!assignedWaiterId && resolvedTableNum) {
      const waiterFromTable = tableWaiterId !== null
        ? tableWaiterId
        : (await prisma.restaurantTable.findFirst({
            where: { table_number: resolvedTableNum },
            select: { waiter_id: true },
          }))?.waiter_id;
      if (waiterFromTable) assignedWaiterId = String(waiterFromTable);
    }
    // If still no waiter and the staff member placing the order IS a waiter, assign them
    if (!assignedWaiterId && actor?.role === 'waiter') {
      assignedWaiterId = actor.id;
    }

    const finalOrderType = isDelivery ? 'delivery' : isTakeaway ? 'pickup' : (order_type || 'dine-in');

    // Dine-in orders are NOT gated behind a waiter/manager approval step —
    // every order lands in the kitchen queue immediately so the chef is
    // notified the moment the customer places it.
    const isDineIn = finalOrderType === 'dine-in';
    let initialStatus = 'pending';

    // ── Add-on items on an open order: same order, same bill ───────────────
    // The WhatsApp confirmation's "Add Items" button reopens the menu with
    // `?table=N&add=<orderId>` (dine-in) or `?add=<orderId>&mode=pickup|delivery`;
    // what is picked there belongs on that same order.
    if (addToOrderId) {
      const target = await prisma.order.findUnique({
        where: { id: addToOrderId },
        include: { items: true },
      });
      const phoneTail = (value) => String(value || '').replace(/\D/g, '').slice(-10);
      const targetActive = target
        && !['paid', 'cancelled', 'pending_confirmation'].includes(target.status);
      const isPickupRow = (type) => /^(pickup|takeaway|take-away|take_away)$/i.test(String(type || ''));
      const sameType = target && (isDineIn
        ? target.order_type === 'dine-in' && tableNumberToInt(target.table_number) === resolvedTableNum
        : finalOrderType === 'pickup'
          ? isPickupRow(target.order_type)
          : target.order_type === finalOrderType);
      // Pickup/delivery add-ons have no table to tie them to the order, so the
      // contact on the add-on must match the order's customer (account or phone).
      const sameOwner = isDineIn || !target || (
        (customer_id && target.customer_id && String(target.customer_id) === String(customer_id))
        || (phoneTail(contactPhone)
          && [target.customer_phone, target.delivery_customer_phone]
            .some((phone) => phoneTail(phone) === phoneTail(contactPhone)))
      );
      if (targetActive && sameType && sameOwner) {
        const mergeTableLabel = isDineIn
          ? (() => {
              const raw = String(table_number || '');
              const n = parseInt(raw, 10);
              return !isNaN(n) && String(n) === raw ? `Table ${n}` : raw;
            })()
          : (finalOrderType === 'delivery' ? 'Delivery' : 'Pickup');
        return await mergeItemsIntoOrder({
          res,
          target,
          incomingItems: orderItems,
          contactName,
          contactPhone,
          contactEmail,
          assignedWaiterId,
          resolvedTableNum,
          tableLabel: mergeTableLabel,
        });
      }
    }

    // Not a merge: a delivery order needs its own address.
    if (needsAddress && (!delivery_address || !delivery_address.trim()))
      return res.status(400).json({ success: false, message: 'Delivery address is required for home delivery orders.' });

    // A table with an open, unpaid dine-in ticket must not start a second
    // order from a fresh QR scan. The guest is told to settle the running bill
    // first; scanning the QR again after payment opens a new bill. Staff (POS)
    // can still punch extra tickets for a table.
    if (isDineIn && resolvedTableNum && (isGuest || isCustomerRole)) {
      const activeTableOrder = await findActiveTableOrder(resolvedTableNum);
      if (activeTableOrder) {
        return res.status(409).json({
          success: false,
          code: 'TABLE_ORDER_IN_PROGRESS',
          message: `Table ${resolvedTableNum} already has an order in progress${activeTableOrder.order_number ? ` (#${activeTableOrder.order_number})` : ''}. Please complete the current bill before placing a new order.`,
          data: {
            table_number: resolvedTableNum,
            order_number: activeTableOrder.order_number || null,
            order_status: activeTableOrder.status,
          },
        });
      }
    }

    // Cash on delivery is allowed for takeaway and delivery alike. A delivery
    // order paid by Card/UPI stays prepaid: it is not shown to the kitchen until
    // Razorpay confirms the payment. Such a fresh order with an amount to pay is
    // parked in `awaiting_payment` and promoted to `pending` by
    // services/orderPlacement.js from /payments/verify or the webhook. (This
    // sits after the add-on merge above, which already returned for a merge.)
    const requestedPaymentMethod = String(payment_method || '').trim().toLowerCase();
    const isCashOrder = requestedPaymentMethod === 'cash' || (!requestedPaymentMethod && !isDelivery);
    const needsOnlinePayment = isDelivery && total > 0 && !isCashOrder;
    if (isDelivery) initialStatus = needsOnlinePayment ? 'awaiting_payment' : 'pending';

    // ── Order + items + coupon claim + gift-card debit + reward spend ────────
    // One transaction: if the coupon was already used, the gift card balance
    // moved, or the insert fails, nothing is left half-written.
    let order;
    let createdItems;
    try {
      const placed = await prisma.$transaction(async (tx) => {
        const created = await tx.order.create({
          data: {
            // The old Mongoose Order schema set this in a pre('save') hook.
            order_number: nextOrderNumber(),
            customer_id:  customer_id || null,
            waiter_id:    assignedWaiterId || null,
            table_number,
            subtotal,                                          // original item total before discounts
            coupon_discount:    couponDiscount,                // reward coupon deduction
            gift_card_discount: giftDiscount,                  // gift card deduction
            coupon_code:        couponDiscount > 0 ? discounts.couponCode : null,
            gift_card_code:     giftDiscount > 0 ? discounts.giftCardCode : null,
            total,                                             // FINAL amount paid
            order_type: finalOrderType,
            payment_method: (couponDiscount > 0 && giftDiscount > 0) ? 'mixed'
                            : giftDiscount > 0 ? 'gift_card'
                            : (requestedPaymentMethod || (isDelivery ? 'card' : 'cash')),
            // Cash (counter or on delivery) is collected by staff/rider; card/UPI
            // stay unpaid until POST /api/payments/verify confirms the gateway
            // signature. A fully discounted order has nothing left to pay.
            payment_status: total <= 0
              ? 'paid'
              : (isCashOrder ? 'cod' : 'unpaid'),
            status: initialStatus,
            spiceness: normalizeSpiceWord(spiceness),
            special_instructions: cleanInstructions(special_instructions),
            // Contact details for this order
            customer_name:  contactName  || undefined,
            customer_phone: contactPhone || undefined,
            customer_email: contactEmail || undefined,
            delivery_customer_name:  needsAddress ? (contactName  || undefined) : undefined,
            delivery_customer_email: needsAddress ? (contactEmail || undefined) : undefined,
            delivery_customer_phone: needsAddress ? (contactPhone || undefined) : undefined,
            delivery_address: needsAddress ? delivery_address.trim() : undefined,
            delivery_notes:   needsAddress ? (delivery_notes || '') : undefined,
            knock_bell:       needsAddress ? (knock_bell !== false) : undefined,
            distance_km:      needsAddress ? dist : undefined,
            delivery_fee:     deliveryFee,
            pickup_extra_items: finalOrderType === 'pickup' ? (pickup_extra_items || undefined) : undefined,
          },
        });

        // createManyAndReturn hands the rows back in the same round-trip, so the
        // customer is not billed an extra ~700 ms for the ids we echo in the response.
        const items = await tx.orderItem.createManyAndReturn({
          data: orderItems.map(i => ({ ...i, order_id: created.id })),
        });

        await consumeDiscounts(tx, {
          coupon: discounts.coupon,
          couponDiscount,
          giftCard: discounts.giftCard,
          giftDiscount,
          orderId: created.id,
        });

        // Prepaid delivery orders only count toward rewards once the gateway
        // confirms payment (services/orderPlacement.js promotes them), so an
        // abandoned payment screen cannot mint reward coupons.
        if (customerAccountId && !needsOnlinePayment) {
          await recordOrderSpend(tx, { userId: customerAccountId, amount: total, orderId: created.id });
        }

        return { created, items };
      });
      order = placed.created;
      createdItems = placed.items;
    } catch (err) {
      if (err?.statusCode) {
        return res.status(err.statusCode).json({ success: false, code: err.code || 'DISCOUNT_ERROR', message: err.message });
      }
      throw err;
    }

    // A delivery order waits in `awaiting_payment`: stock, kitchen alerts and
    // the lead note are only touched once payment is verified (see
    // services/orderPlacement.js). Return the row so checkout can open Razorpay.
    if (needsOnlinePayment) {
      return res.status(201).json({
        success: true,
        data: { ...withId(order), items: withIds(createdItems), ...cancelMetaFor(order), awaiting_payment: true },
      });
    }

    // Delivery orders open to riders straight away: create the delivery row
    // now so it lists in every rider's Available tab the moment it is placed.
    let deliveryRecord = null;
    if (finalOrderType === 'delivery') {
      try {
        deliveryRecord = await ensureDeliveryRecord(order);
      } catch (err) {
        console.error('[Orders] The delivery record was not created:', err?.message || err);
      }
    }

    // Deduct ingredients — one recipe lookup for the whole order and the stock
    // writes in parallel, instead of one round-trip per recipe row.
    const recipeRows = await prisma.menuRecipe.findMany({
      where: { menu_item_id: { in: orderItems.map(i => i.menu_item_id) } },
    });
    if (recipeRows.length) {
      const qtyByItem = new Map(orderItems.map(i => [i.menu_item_id, i.quantity || 1]));
      await Promise.all(recipeRows.map(r =>
        prisma.ingredient
          .update({
            where: { id: r.ingredient_id },
            data: { stock: { decrement: r.qty_per_serving * (qtyByItem.get(r.menu_item_id) || 1) } },
          })
          .catch(() => {}) // a deleted ingredient must not block the order
      ));
    }

    // ── Kitchen first: the chef is notified the moment the order is placed ───
    const tableLabel = (() => {
      const raw = String(table_number || '');
      const n = parseInt(raw, 10);
      if (!isNaN(n) && String(n) === raw) return `Table ${n}`;
      return raw;
    })();
    const itemsSummary = orderItems.map(i => `${i.name} ×${i.quantity}`).join(', ');
    const whereLabel = isDineIn && tableLabel ? tableLabel : finalOrderType;

    // Customer counter, staff notifications and the table flip are independent:
    // one staff lookup, one insert, the rest in parallel.
    const bumpCustomer = customer_id
      ? prisma.user.update({
          where: { id: customer_id },
          data: { order_count: { increment: 1 } },
        })
      : Promise.resolve();

    const notifyStaff = (async () => {
      const staff = await prisma.user.findMany({
        where: { role: { in: ['chef', 'owner', 'manager'] }, is_active: true },
        select: { id: true, role: true },
      });
      if (!staff.length) return;
      await notifyMany(staff.map(u => (u.role === 'chef'
        ? {
            user_id: u.id, type: 'new_order', title: '👨‍🍳 New Order in Kitchen',
            message: `Order #${order.order_number} — ${whereLabel}. ${itemsSummary}`,
          }
        : {
            user_id: u.id, type: 'new_order', title: '🛒 New Order Placed',
            message: `Order #${order.order_number} — ${whereLabel}. Total: ₹${order.total}`,
          })));
    })();

    // Dine-in: the table is taken as soon as the order is placed
    const occupyTable = (isDineIn && resolvedTableNum)
      ? setTableStatus(resolvedTableNum, 'occupied')
      : Promise.resolve();

    await Promise.all([bumpCustomer, notifyStaff, occupyTable]);

    // ── For delivery/pickup: notify ONLY waiter4 (no-table waiter) ─────────
    if (finalOrderType === 'delivery' || isTakeaway) {
      const allWaiters = await prisma.user.findMany({ where: { role: 'waiter', is_active: true }, select: { id: true } });
      for (const waiter of allWaiters) {
        const hasTables = await prisma.restaurantTable.findFirst({
          where: { waiter_id: waiter.id, is_active: true },
          select: { id: true },
        });
        if (!hasTables) {
          await notify({
            user_id: waiter.id, type: 'new_order',
            title: finalOrderType === 'delivery' ? '🚗 New Delivery Order' : '📦 New Pickup Order',
            message: `Order #${order.order_number} — ${finalOrderType}. Total: ₹${order.total}`,
          });
        }
      }
      // Also notify all riders for delivery orders
      if (finalOrderType === 'delivery') {
        await notifyRidersNewDelivery(order, deliveryRecord);
      }
    }

    // ── The lead and the customer's own copy ─────────────────────────────
    // Whoever typed a name and a number gets recorded in Leads, and their
    // WhatsApp gets the same note the team sees — name, lines, total and
    // table. This runs in the backend so a QR guest lands there whether or
    // not the page called the leads route, and it never holds up the order:
    // a slow Meta call must not delay the receipt to the table.
    if (contactPhone) {
      orderBooking.recordOrderBooking({
        name: contactName,
        email: contactEmail || null,
        phone: contactPhone,
        order_type: finalOrderType,
        // Only a dine-in order has a table; pickup and delivery carry none.
        table_number: isDineIn ? (tableLabel || (resolvedTableNum ?? '')) : '',
        payment_method: order.payment_method,
        items: createdItems.map(item => ({
          name: item.name,
          quantity: item.quantity,
          unit_price: item.unit_price,
        })),
        total: order.total,
        order_id: order.id,
        order_number: order.order_number,
      }).catch(err => {
        console.error('[Leads] The order booking was not recorded:', err?.message || err);
      });
    }

    res.status(201).json({ success: true, data: { ...withId(order), items: withIds(createdItems), ...cancelMetaFor(order) } });
  } catch (err) {
    if (err?.statusCode) {
      return res.status(err.statusCode).json({ success: false, code: err.code || 'DISCOUNT_ERROR', message: err.message });
    }
    next(err);
  }
};

// POST /api/orders — signed-in customers & staff (POS)
router.post('/', protect, requireCheckIn, createOrder);
// POST /api/orders/guest — table-QR ordering without an account
router.post('/guest', optionalProtect, createOrder);

// ── POST /api/orders/:id/cancel — customer cancels inside the 2-minute window ──
// Guests have no token, so their order id (a random 24-hex string) is the secret
// — the same trust model as GET /track/:id. Staff may cancel any order here too;
// the kitchen lifecycle routes keep their own permission rules.
router.post('/:id/cancel', optionalProtect, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const actor = req.user || null;
    const isOwnOrder = !!actor && order.customer_id && String(order.customer_id) === String(actor.id);
    const isStaff    = !!actor && ['owner', 'manager', 'waiter'].includes(actor.role);
    // A guest order has no customer_id: whoever holds the order id placed it —
    // even if the browser still carries a login token from earlier.
    const isGuestOrder = !order.customer_id;
    if (!isOwnOrder && !isStaff && !isGuestOrder) {
      return res.status(403).json({ success: false, message: 'You can only cancel your own order' });
    }

    if (order.status === 'cancelled') {
      return res.json({
        success: true,
        message: 'This order is already cancelled',
        data: { ...withId(order), ...cancelMetaFor(order) },
      });
    }

    const meta = cancelMetaFor(order);
    if (!meta.can_cancel) {
      const alreadyPaid = ['paid', 'refunded'].includes(order.payment_status);
      return res.status(409).json({
        success: false,
        code: alreadyPaid ? 'CANCEL_PAID_ORDER' : 'CANCEL_WINDOW_CLOSED',
        message: alreadyPaid
          ? 'This order is already paid — please talk to our staff to cancel it.'
          : 'The 2-minute change window has closed — please talk to our staff.',
        data: meta,
      });
    }

    // Why it was cancelled — "Change order" sends the lines back to the cart
    // while a plain cancel closes the order. Staff cancels are labelled too.
    const reason = String(req.body?.reason || '').trim();
    const requesterIsStaff = !!actor && ['owner', 'manager', 'waiter'].includes(actor.role);
    const isChangeRequest = reason === 'change_order' && !requesterIsStaff;
    const cancelReasonCode = requesterIsStaff ? 'cancelled_by_staff' : (isChangeRequest ? 'change_order' : 'changed_mind');
    const cancelledByLabel = requesterIsStaff
      ? (actor?.name || actor?.role || 'Staff')
      : (order.customer_name || actor?.name || 'Customer');
    const cancelledAt = new Date();

    // Guard the write on the status we just read so two taps cannot both win.
    const { count } = await prisma.order.updateMany({
      where: { id: order.id, status: { in: CANCELLABLE_STATUSES } },
      data: {
        status: 'cancelled',
        cancelled_at: cancelledAt,
        cancelled_by: cancelledByLabel,
        cancel_reason: cancelReasonCode,
      },
    });
    if (!count) {
      return res.status(409).json({
        success: false,
        code: 'CANCEL_WINDOW_CLOSED',
        message: 'The kitchen has already started this order — please talk to our staff.',
        data: cancelMetaFor({ ...order, status: 'start_cooking' }),
      });
    }

    // The cancel is committed. Everything below is bookkeeping, so it runs in
    // parallel and the customer is not kept waiting behind ~700 ms round-trips
    // per step (a sequential loop here took the cancel call to ~8 s).
    const menuIds = [...new Set(order.items.map(i => i.menu_item_id).filter(Boolean))];

    // The kitchen never touched the ingredients — put them back.
    const restock = (async () => {
      if (!menuIds.length) return;
      const recipes = await prisma.menuRecipe.findMany({ where: { menu_item_id: { in: menuIds } } });
      if (!recipes.length) return;
      const qtyByItem = new Map(order.items.map(i => [i.menu_item_id, i.quantity || 1]));
      await Promise.all(recipes.map(r =>
        prisma.ingredient
          .update({
            where: { id: r.ingredient_id },
            data: { stock: { increment: r.qty_per_serving * (qtyByItem.get(r.menu_item_id) || 1) } },
          })
          .catch(() => {}) // a deleted ingredient must not block the cancel
      ));
    })();

    // Free the table, but only when nothing newer is still open on it.
    const releaseTable = (async () => {
      if (order.order_type !== 'dine-in') return;
      await releaseTableAfterPayment({
        tableNumber: order.table_number,
        orderId: order.id,
        orderCreatedAt: order.created_at,
      });
    })();

    const decrementCustomer = order.customer_id
      ? prisma.user
          .update({ where: { id: order.customer_id }, data: { order_count: { decrement: 1 } } })
          .catch(() => {})
      : Promise.resolve();

    const alertStaff = (async () => {
      const itemSummary = order.items.map(i => `${i.name} \u00d7${i.quantity || 1}`).join(', ') || 'no items';
      const tableNum = order.table_number ? tableNumberToInt(order.table_number) : null;
      const where = [
        tableNum ? `Table ${tableNum}` : (order.table_number || ''),
        order.order_type && order.order_type !== 'dine-in' ? order.order_type : '',
      ].filter(Boolean).join(' \u00b7 ');
      const whereLabel = where ? ` (${where})` : '';
      // A "Change order" tap is not a real cancellation: the guest is only
      // editing the lines and will re-place. Keep it in its own type and say
      // "order is changing" so the kitchen never reads it as a cancelled ticket.
      const notifType = isChangeRequest ? 'order_changing' : 'order_cancelled';
      const summary = isChangeRequest
        ? `Order #${order.order_number}${whereLabel} is being CHANGED by the customer inside the 2-minute window \u2014 do not cook this order. Items returned to their cart: ${itemSummary}. The updated order will arrive as a new ticket.`
        : `Order #${order.order_number}${whereLabel} was CANCELLED ${requesterIsStaff ? 'by staff' : 'by the customer'} inside the 2-minute window \u2014 do not cook it. Items: ${itemSummary}.`;
      const title = isChangeRequest ? '\u{1F504} Order is Changing \u2014 Customer Updating' : '\u274c Order Cancelled';
      // One lookup for everyone who needs to hear about it, one insert for them all.
      const staff = await prisma.user.findMany({
        where: { role: { in: ['chef', 'owner', 'manager'] }, is_active: true },
        select: { id: true },
      });
      await notifyMany(staff.map(u => ({
        user_id: u.id, type: notifType, title, message: summary,
      })));
      // The waiter serving that table also needs to know not to serve it.
      if (order.waiter_id) {
        await notify({
          user_id: order.waiter_id, type: notifType, title,
          message: isChangeRequest
            ? `Order #${order.order_number}${whereLabel} is being CHANGED by the customer \u2014 do not serve it yet. Items: ${itemSummary}.`
            : `Order #${order.order_number}${whereLabel} was CANCELLED ${requesterIsStaff ? 'by staff' : 'by the customer'} \u2014 do not serve it. Items: ${itemSummary}.`,
        });
      }
    })();

    // A delivery order that was already open to riders is withdrawn from their
    // Available/Active lists (and its rider told it was cancelled).
    const closeRiderDelivery = closeDeliveryForCancelledOrder(order.id, {
      reason: isChangeRequest
        ? `Order #${order.order_number} is being changed by the customer`
        : `Order #${order.order_number} was cancelled`,
    });

    // Give back the reward coupon / gift-card balance this order spent, and undo
    // the spend it added toward the next reward.
    const releaseDiscounts = releaseOrderDiscounts(order);

    // allSettled never rejects, and attaching it now means a failure can never
    // surface as an unhandled rejection if the response wins the race.
    const cleanup = Promise.allSettled([restock, releaseTable, decrementCustomer, alertStaff, closeRiderDelivery, releaseDiscounts]);

    // Enough data for the customer to rebuild the cart and edit the order.
    const menuRows = menuIds.length
      ? await prisma.menuItem.findMany({
          where: { id: { in: menuIds } },
          select: { id: true, name: true, price: true, image_url: true, category: true, is_available: true },
        })
      : [];
    const menuById = new Map(menuRows.map(m => [m.id, m]));
    const restore_items = order.items.map(i => {
      const m = i.menu_item_id ? menuById.get(i.menu_item_id) : null;
      return {
        menu_item_id: i.menu_item_id,
        name:         m?.name || i.name || 'Item',
        price:        m?.price ?? i.unit_price,
        image_url:    m?.image_url || '',
        category:     m?.category || '',
        quantity:     i.quantity,
        available:    !!m && m.is_available !== false,
      };
    });

    res.json({
      success: true,
      message: isChangeRequest
        ? 'Order is being changed — your items are back in the cart. Adjust them and place again.'
        : 'Order cancelled — your items were not cooked, nothing was charged.',
      data: {
        ...withId(order),
        status: 'cancelled',
        cancelled_at: cancelledAt,
        cancelled_by: cancelledByLabel,
        cancel_reason: cancelReasonCode,
        items: withIds(order.items),
        restore_items,
        ...cancelMetaFor({ ...order, status: 'cancelled' }),
      },
    });

    cleanup.then(results => results
      .filter(r => r.status === 'rejected')
      .forEach(r => console.error('[orders] cancel cleanup failed:', r.reason?.message)));
  } catch (err) { next(err); }
});

// ── POST /api/orders/:id/bill — Generate the guest's bill on WhatsApp ─────
// After the waiter marks the order SERVED, the next step is the bill: the
// itemised bill goes to the guest's WhatsApp with three payment buttons under
// it (CASH · UPI ID · QR). The order gets bill_sent_at so the ticket's next
// action becomes "Bill Paid".
router.post('/:id/bill', protect, requireCheckIn, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.status === 'cancelled') {
      return res.status(409).json({ success: false, message: 'This order was cancelled — no bill to generate.' });
    }
    if (order.status === 'paid') {
      return res.status(409).json({ success: false, message: 'This order is already paid.' });
    }
    if (order.status !== 'served') {
      return res.status(400).json({ success: false, message: 'The bill can be generated once the order is served.' });
    }

    // Waiters may only bill tables in their own zone (same rule as status changes).
    if (req.user.role === 'waiter') {
      const waiterTables = await prisma.restaurantTable.findMany({
        where: { waiter_id: req.user.id, is_active: true },
        select: { table_number: true },
      });
      const waiterTableNums = waiterTables.map(t => t.table_number);
      const rawTable = String(order.table_number || '');
      const match = rawTable.match(/\d+/);
      const orderTableNum = match ? parseInt(match[0]) : NaN;
      if (waiterTableNums.length > 0 && (isNaN(orderTableNum) || !waiterTableNums.includes(orderTableNum))) {
        return res.status(403).json({
          success: false,
          message: `Table ${order.table_number} is not in your zone. You manage: ${waiterTableNums.map(n => `Table ${n}`).join(', ')}.`,
        });
      }
    }

    const items = (order.items || []).map((item) => ({
      ...item,
      line_total: round2((Number(item.unit_price) || 0) * (Number(item.quantity) || 1)),
    }));

    let delivery;
    try {
      delivery = await orderBooking.sendOrderBill({ order: { ...order, items }, items });
    } catch (err) {
      console.error('[Orders] Bill WhatsApp failed:', err?.message || err);
      delivery = { sent: false, reason: 'error', error: String(err?.message || 'Could not send') };
    }

    const billAt = new Date();
    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { bill_sent_at: billAt },
      include: { waiter: STAFF_NAME, chef: STAFF_NAME, servedBy: STAFF_NAME, items: true },
    });

    const sent = Boolean(delivery?.sent);
    const message = sent
      ? 'Bill sent on WhatsApp — CASH · UPI ID · QR buttons included.'
      : delivery?.reason === 'no-phone'
        ? 'Bill generated, but this order has no customer phone number for WhatsApp.'
        : delivery?.reason === 'outside-24h'
          ? 'Bill generated, but WhatsApp can only message a guest who has messaged in the last 24 hours.'
          : `Bill generated, but WhatsApp delivery failed${delivery?.error ? `: ${delivery.error}` : ''}`;

    res.json({
      success: true,
      message,
      data: {
        ...foldRelations(updated, ORDER_STAFF_RELATIONS),
        items: withIds(updated.items || []),
        bill_sent_at: billAt,
        delivery,
      },
    });
  } catch (err) { next(err); }
});

// ── PATCH /api/orders/:id/confirm — Accept or Reject a dine-in order ──────
router.patch('/:id/confirm', protect, requireCheckIn, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const { action } = req.body; // 'accept' | 'reject'
    if (!['accept', 'reject'].includes(action))
      return res.status(400).json({ success: false, message: 'action must be accept or reject' });

    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    if (order.status !== 'pending_confirmation')
      return res.status(400).json({ success: false, message: 'Order is not awaiting confirmation' });

    // Check if expired
    if (order.confirmation_expires_at && order.confirmation_expires_at < new Date()) {
      await prisma.order.update({ where: { id: order.id }, data: {
        status: 'cancelled',
        cancelled_at: new Date(),
        cancelled_by: 'System',
        cancel_reason: 'confirmation_expired',
      } });
      await releaseOrderDiscounts(order).catch((err) => {
        console.error('[Orders] Discount release failed:', err?.message || err);
      });
      return res.status(400).json({ success: false, message: 'Confirmation window expired — order auto-cancelled' });
    }

    if (action === 'reject') {
      const rejected = await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'cancelled',
          confirmation_expires_at: null,
          cancelled_at: new Date(),
          cancelled_by: req.user?.name || req.user?.role || 'Staff',
          cancel_reason: 'rejected',
        },
      });
      await releaseOrderDiscounts(order).catch((err) => {
        console.error('[Orders] Discount release failed:', err?.message || err);
      });

      // Notify customer
      if (order.customer_id) {
        await notify({
          user_id: order.customer_id, type: 'order_rejected',
          title: '❌ Order Rejected',
          message: `Sorry, Order #${order.order_number} has been rejected. Please contact the restaurant or try a different table.`,
        });
      }
      return res.json({ success: true, message: 'Order rejected', data: withId(rejected) });
    }

    // Accept: move to pending, mark table occupied, notify chefs
    const accepted = await prisma.order.update({
      where: { id: order.id },
      data: { status: 'pending', confirmation_expires_at: null },
    });

    // Mark table occupied
    if (order.table_number) {
      const match = String(order.table_number).match(/\d+/);
      const tNum = match ? parseInt(match[0]) : null;
      if (tNum) await setTableStatus(tNum, 'occupied');
    }

    // Notify chefs
    const chefs = await prisma.user.findMany({ where: { role: 'chef', is_active: true }, select: { id: true } });
    const orderItems = await prisma.orderItem.findMany({ where: { order_id: order.id } });
    await notifyMany(chefs.map(u => ({
      user_id: u.id, type: 'new_order', title: '👨‍🍳 New Order in Kitchen',
      message: `Order #${order.order_number} confirmed. ${orderItems.map(i => `${i.name} ×${i.quantity}`).join(', ')}`,
    })));

    // Notify customer: order confirmed
    if (order.customer_id) {
      await notify({
        user_id: order.customer_id, type: 'order_accepted',
        title: '✅ Order Confirmed!',
        message: `Your Order #${order.order_number} has been accepted and is being prepared. Sit tight!`,
      });
    }

    res.json({ success: true, message: 'Order accepted', data: withId(accepted) });
  } catch (err) { next(err); }
});

// ── PATCH /api/orders/:id/status ──────────────────────────────────────────
router.patch('/:id/status', protect, requireCheckIn, async (req, res, next) => {
  try {
    const { status, estimated_minutes: rawEstimate, unavailable_item_ids: rawUnavailable, unavailable_items: rawUnavailableItems } = req.body;
    const userRole = req.user.role;

    const allowedRoles = STATUS_PERMISSIONS[status];
    if (!allowedRoles) return res.status(400).json({ success: false, message: `Invalid status: ${status}` });
    if (!allowedRoles.includes(userRole))
      return res.status(403).json({ success: false, message: `Role '${userRole}' cannot set status to '${status}'` });

    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const validNext = VALID_TRANSITIONS[order.status] || [];
    if (!validNext.includes(status))
      return res.status(400).json({ success: false, message: `Cannot transition from '${order.status}' to '${status}'` });

    // ── Chef constraint: if another chef already accepted this order, block ──
    if (status === 'start_cooking') {
      if (order.chef_id && order.chef_id !== req.user.id) {
        return res.status(409).json({ success: false, message: 'This order has already been accepted by another chef.' });
      }
    }

    // ── Waiter zone constraint: waiter can only serve/pay their own tables ──
    if (userRole === 'waiter' && ['served', 'paid', 'start_cooking', 'completed_cooking', 'at_counter'].includes(status)) {
      const waiterTables = await prisma.restaurantTable.findMany({
        where: { waiter_id: req.user.id, is_active: true },
        select: { table_number: true },
      });
      const waiterTableNums = waiterTables.map(t => t.table_number);
      const isDeliveryWaiter = waiterTableNums.length === 0;
      if (isDeliveryWaiter) {
        // Delivery waiter can only advance delivery/pickup orders
        if (!['delivery', 'pickup', 'takeaway'].includes(order.order_type)) {
          return res.status(403).json({ success: false, message: 'You handle delivery & pickup orders only. This is a dine-in order.' });
        }
      } else {
        // Dine-in waiter: verify table is in their zone
        const rawTable = String(order.table_number || '');
        const match = rawTable.match(/\d+/);
        const orderTableNum = match ? parseInt(match[0]) : NaN;
        if (isNaN(orderTableNum) || !waiterTableNums.includes(orderTableNum)) {
          return res.status(403).json({
            success: false,
            message: `Table ${order.table_number} is not in your zone. You manage: ${waiterTableNums.map(n => `Table ${n}`).join(', ')}.`
          });
        }
      }
    }

    const timeUpdate = {};
    if (status === 'start_cooking')    timeUpdate.cooking_started_at   = new Date();
    if (status === 'completed_cooking') timeUpdate.cooking_completed_at = new Date();
    if (status === 'served')            timeUpdate.served_at             = new Date();
    if (status === 'delivered')         timeUpdate.served_at             = new Date(); // reuse served_at for delivery
    if (status === 'paid')              timeUpdate.paid_at               = new Date();

    // Delivery role: can ONLY mark paid on delivery/pickup orders they handled
    if (userRole === 'delivery') {
      if (status !== 'paid') {
        return res.status(403).json({ success: false, message: 'Riders can only mark orders as Paid.' });
      }
      if (!['delivery', 'pickup', 'takeaway'].includes(order.order_type)) {
        return res.status(403).json({ success: false, message: 'Riders can only mark delivery/pickup orders.' });
      }
      // Verify the rider was assigned this order
      const dlv = await prisma.delivery.findFirst({ where: { order_id: order.id } });
      if (!dlv || dlv.driver_id !== String(req.user.id)) {
        return res.status(403).json({ success: false, message: 'You are not assigned to this order.' });
      }
    }

    const updateData = { status, ...timeUpdate };
    if (status === 'cancelled') {
      updateData.cancelled_at = new Date();
      updateData.cancelled_by = req.user?.name || req.user?.role || 'Staff';
      updateData.cancel_reason = 'cancelled_by_staff';
    }
    if ((status === 'start_cooking' || status === 'completed_cooking') && userRole === 'chef') {
      updateData.chef_id = req.user.id;
    }
    // Closing a bill by staff settles the order in the payment ledger too, so
    // reports and /payments/order stop showing a paid order as "cod"/"unpaid".
    if (status === 'paid' && !['paid', 'refunded'].includes(String(order.payment_status || '').toLowerCase())) {
      updateData.payment_status = 'paid';
    }

    // ── Chef confirmation on start_cooking: cook time + lines the kitchen can't serve ──
    // The kitchen alert opens with a confirm step: the chef promises a cook
    // time and, when something is not available, takes that line (or just some
    // of its quantity) off the order before the customer is told.
    // Accepts `unavailable_items: [{ item_id, quantity }]` (partial allowed;
    // quantity omitted = whole line) and the older `unavailable_item_ids`.
    let removedItems = [];
    let removedItemDeletes = [];
    let removedItemUpdates = [];
    if (status === 'start_cooking') {
      if (rawEstimate !== undefined && rawEstimate !== null && rawEstimate !== '') {
        const parsedEstimate = Number(rawEstimate);
        if (!Number.isFinite(parsedEstimate)) {
          return res.status(400).json({ success: false, message: 'estimated_minutes must be a number' });
        }
        // Same 5–240 minute window the estimate nudge uses.
        updateData.estimated_cooking_minutes = Math.min(240, Math.max(5, Math.round(parsedEstimate)));
      }

      // One request per item: combine repeated entries (null = whole line).
      const removalByItem = new Map();
      const addRemoval = (itemId, quantity) => {
        const key = String(itemId || '').trim();
        if (!key) return;
        const prev = removalByItem.get(key);
        if (!prev) {
          removalByItem.set(key, { item_id: key, quantity });
        } else if (prev.quantity === null || quantity === null) {
          prev.quantity = null;
        } else {
          prev.quantity += quantity;
        }
      };
      if (Array.isArray(rawUnavailableItems)) {
        for (const entry of rawUnavailableItems) {
          if (!entry) continue;
          const itemId = typeof entry === 'string' ? entry : (entry.item_id || entry.id || entry._id);
          const qty = Number(entry?.quantity);
          addRemoval(itemId, Number.isFinite(qty) && qty > 0 ? Math.trunc(qty) : null);
        }
      }
      const legacyIds = (Array.isArray(rawUnavailable) ? rawUnavailable : [rawUnavailable])
        .map((itemId) => String(itemId || '').trim())
        .filter(Boolean);
      for (const itemId of legacyIds) addRemoval(itemId, null);

      if (removalByItem.size > 0) {
        const orderItems = await prisma.orderItem.findMany({ where: { order_id: order.id } });
        const removedAt = new Date().toISOString();
        const history = [];
        const remaining = [];

        for (const item of orderItems) {
          const have = Math.max(1, Number(item.quantity) || 1);
          const request = removalByItem.get(item.id);
          if (!request) {
            remaining.push({ ...item, quantity: have });
            continue;
          }
          const removeQty = request.quantity === null ? have : Math.min(have, Math.max(1, request.quantity));
          const left = have - removeQty;
          const unitPrice = Number(item.unit_price) || 0;
          // What was actually taken off (and how many), recorded on the order
          // so every order detail view can still show it later.
          const removedLine = {
            id: `removed-${item.id}-${history.length + 1}`,
            menu_item_id: item.menu_item_id || null,
            name: item.name || 'Item',
            quantity: removeQty,
            unit_price: unitPrice,
            line_total: round2(unitPrice * removeQty),
            menu_product_id: item.id,
            removed_at: removedAt,
          };
          removedItems.push(removedLine);
          history.push(removedLine);

          if (left <= 0) {
            removedItemDeletes.push(item.id);
          } else {
            // Partial removal: keep the line with the remaining units and make
            // sure the added-later badge never exceeds what is left.
            const addedLeft = Math.min(Math.max(0, Number(item.added_quantity) || 0), left);
            removedItemUpdates.push({ id: item.id, quantity: left, added_quantity: addedLeft });
            remaining.push({ ...item, quantity: left, added_quantity: addedLeft });
          }
        }

        if (removedItems.length > 0) {
          if (remaining.length === 0) {
            return res.status(400).json({
              success: false,
              code: 'ORDER_EMPTY',
              message: 'At least one item must stay on the order — cancel the order instead.',
            });
          }

          const subtotal = round2(remaining.reduce(
            (sum, item) => sum + (Number(item.unit_price) || 0) * (Number(item.quantity) || 0),
            0
          ));
          const coupon = round2(Math.min(order.coupon_discount || 0, subtotal));
          const gift = round2(Math.min(order.gift_card_discount || 0, Math.max(0, subtotal - coupon)));
          const tier = round2(Math.min(order.tier_discount || 0, Math.max(0, subtotal - coupon - gift)));
          const fee = Number(order.delivery_fee) || 0;
          updateData.subtotal = subtotal;
          updateData.coupon_discount = coupon;
          updateData.gift_card_discount = gift;
          updateData.tier_discount = tier;
          updateData.total = round2(Math.max(0, subtotal - coupon - gift - tier + fee));

          const priorRemoved = Array.isArray(order.removed_items) ? order.removed_items : [];
          updateData.removed_items = [...priorRemoved, ...history];
        }
      }
    }

    // ── Chef cook-time: advertise an ETA on start, stamp the real time on done ──
    if (status === 'start_cooking' && updateData.estimated_cooking_minutes == null && !order.estimated_cooking_minutes) {
      updateData.estimated_cooking_minutes = 20; // default ETA, chef can nudge it later
    }
    let cookTimeMins = null;
    if (status === 'completed_cooking' && order.cooking_started_at) {
      cookTimeMins = Math.max(1, Math.round((Date.now() - new Date(order.cooking_started_at).getTime()) / 60000));
      updateData.cooking_duration_minutes = cookTimeMins;
    }
    const cookTimeLabel = cookTimeMins ? ` Chef took ${cookTimeMins} min.` : '';
    // Human-friendly table label — table_number is sometimes stored as "Table 4"
    const rawTableLabel = String(order.table_number || '').trim();
    const tableLabel = !rawTableLabel ? '' : (/table/i.test(rawTableLabel) ? rawTableLabel : `Table ${rawTableLabel}`);

    // ── Create/update ChefOrderAssignment when chef starts or completes cooking ──
    if (status === 'start_cooking' && userRole === 'chef') {
      const existing = await prisma.chefOrderAssignment.findFirst({
        where: { order_id: order.id, chef_id: req.user.id },
      });
      if (!existing) {
        await prisma.chefOrderAssignment.create({
          data: {
            order_id:   order.id,
            chef_id:    req.user.id,
            status:     'cooking',
            started_at: new Date(),
          },
        });
      } else {
        await prisma.chefOrderAssignment.update({
          where: { id: existing.id },
          data: { status: 'cooking', started_at: new Date() },
        });
      }
    }
    if (status === 'completed_cooking' && userRole === 'chef') {
      // findOneAndUpdate touched at most one row and no-op'd when none matched.
      const assignment = await prisma.chefOrderAssignment.findFirst({ where: { order_id: order.id } });
      if (assignment) {
        await prisma.chefOrderAssignment.update({
          where: { id: assignment.id },
          data: { status: 'done', completed_at: new Date() },
        });
      }
    }
    if (status === 'served' && ['waiter','manager','owner'].includes(userRole)) {
      updateData.waiter_id = req.user.id;
      updateData.served_by  = req.user.id; // track who served for dine-in
    }

    // Track who dispatched for pickup and delivery orders
    if (status === 'dispatched' && ['waiter','manager','owner'].includes(userRole)) {
      updateData.served_by = req.user.id;
    }

    const orderInclude = { waiter: STAFF_NAME, chef: STAFF_NAME, servedBy: STAFF_NAME, items: true };
    // Loyalty points are minted inside the same guarded transaction as the
    // status move, so two concurrent requests cannot both transition to `paid`
    // (and award the points twice).
    const loyaltyPts = status === 'paid' && order.customer_id
      ? 10 + (Number(order.total) > 500 ? 25 : 0)
      : 0;
    let updated;
    try {
      updated = await prisma.$transaction(async (tx) => {
        if (removedItemDeletes.length > 0) {
          await tx.orderItem.deleteMany({ where: { id: { in: removedItemDeletes } } });
        }
        for (const item of removedItemUpdates) {
          await tx.orderItem.update({
            where: { id: item.id },
            data: { quantity: item.quantity, added_quantity: item.added_quantity },
          });
        }
        const claimed = await tx.order.updateMany({
          where: { id: order.id, status: order.status },
          data: updateData,
        });
        if (claimed.count === 0) {
          throw Object.assign(
            new Error('This order was updated by someone else — refresh and try again.'),
            { statusCode: 409, code: 'ORDER_STATUS_CONFLICT' },
          );
        }
        if (loyaltyPts > 0) {
          await tx.user.update({
            where: { id: order.customer_id },
            data: { loyalty_points: { increment: loyaltyPts } },
          });
          await tx.loyaltyTransaction.create({
            data: {
              user_id: order.customer_id, order_id: order.id, type: 'earn', points: loyaltyPts,
              description: `Points for order #${order.order_number}`,
            },
          });
        }
        return tx.order.findUnique({ where: { id: order.id }, include: orderInclude });
      });
    } catch (err) {
      if (err?.statusCode === 409) {
        return res.status(409).json({ success: false, code: err.code || 'ORDER_STATUS_CONFLICT', message: err.message });
      }
      throw err;
    }

    // Put the ingredient stock back for lines the kitchen could not serve.
    if (removedItems.length > 0) {
      restoreIngredientStock(removedItems).catch((err) => {
        console.error('[Orders] Ingredient restore failed:', err?.message || err);
      });
    }

    // A staff cancellation gives back the coupon / gift card and reverses the
    // reward spend the order added.
    if (status === 'cancelled') {
      try {
        await releaseOrderDiscounts(updated);
      } catch (err) {
        console.error('[Orders] Discount release failed:', err?.message || err);
      }
    }

    // Delivery orders already get their delivery row when placed (see
    // services/deliveryRecord.js). Keep this safety net for older orders; a
    // cancelled order closes its open delivery right away.
    let deliveryRecord = null;
    if (String(updated.order_type || '').toLowerCase() === 'delivery') {
      if (status === 'cancelled') {
        await closeDeliveryForCancelledOrder(updated.id, {
          reason: `Order #${updated.order_number} was cancelled by the restaurant`,
        });
      } else if (['start_cooking', 'completed_cooking', 'at_counter'].includes(status)) {
        try {
          deliveryRecord = await ensureDeliveryRecord(updated);
        } catch (err) {
          console.error('[Orders] The delivery record was not created:', err?.message || err);
        }
      }
    }

    // ── Customer WhatsApp: bill settled — thank-you & please visit again ────
    // Sent only at the moment the bill is marked paid (the waiter's "Bill Paid"
    // click); generating the bill itself sends the bill alone.
    // Delivery orders get their delivery-specific thank-you + review request
    // when the rider marks them delivered (routes/deliveries.js), not here.
    if (status === 'paid' && updated.order_type !== 'delivery') {
      orderBooking.sendThankYouToCustomer({ order: updated })
        .then((res) => {
          if (res && res.sent === false) {
            console.warn('[Orders] Thank-you WhatsApp not delivered:', res.reason || 'unknown', res.error || '');
          }
        })
        .catch((err) => {
          console.error('[Orders] The thank-you message was not sent:', err?.message || err);
        });
    }

    // ── Notify when cooking starts ────────────────────────────────────────
    if (status === 'start_cooking') {
      const isTakeaway = isTakeawayOrder(updated);
      const isDelivery = String(updated.order_type || '').toLowerCase() === 'delivery';
      const eta = updated.estimated_cooking_minutes || 20;
      const itemLines = (updated.items || []).map(i => `${i.name} ×${i.quantity}`).join(', ');
      const payMethod = String(updated.payment_method || 'cash').toLowerCase();
      const collectCash = payMethod === 'cash' || String(updated.payment_status || '').toLowerCase() === 'cod';
      // Notify owner/manager
      const managers = await prisma.user.findMany({ where: { role: { in: ['owner','manager'] }, is_active: true }, select: { id: true } });
      if (isTakeaway) {
        // Takeaway: the manager gets the whole order up front — items, total
        // and how the guest will pay — so the counter can plan the handover.
        const prepaid = ['paid', 'refunded'].includes(String(updated.payment_status || '').toLowerCase());
        const payLabel = prepaid
          ? `Paid online${payMethod && payMethod !== 'cash' ? ` (${payMethod.toUpperCase()})` : ''}`
          : (payMethod === 'card' || payMethod === 'upi')
            ? `${payMethod.toUpperCase()} pending — pay online or at counter`
            : 'Cash at counter';
        await notifyMany(managers.map(u => ({
          user_id: u.id, type: 'cooking',
          title: `📦 Takeaway Order Accepted — ${updated.order_number}`,
          message: `Order #${updated.order_number} accepted by the chef (about ${eta} min).${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total} · Payment: ${payLabel}. Order and payment details are being sent to the customer on WhatsApp.`,
        })));
      } else if (isDelivery) {
        await notifyMany(managers.map(u => ({
          user_id: u.id, type: 'cooking',
          title: `🛵 Delivery Order Accepted — ${updated.order_number}`,
          message: `Order #${updated.order_number} accepted by the chef (about ${eta} min).${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total} · ${collectCash ? `Cash on Delivery — collect ₹${updated.total}` : `Prepaid (${payMethod.toUpperCase()})`}. Customer confirmation is being sent now, and riders can already see it in their Available tab.`,
        })));
      } else {
        await notifyMany(managers.map(u => ({
          user_id: u.id, type: 'cooking', title: '🔥 Cooking Started',
          message: `Order #${updated.order_number} — chef started cooking`,
        })));
      }
      // For delivery/pickup: also notify waiter4 (the counter) that cooking has started
      if (['delivery','pickup','takeaway'].includes(updated.order_type)) {
        const waiter4Ids = await findDeliveryWaiterIds();
        await notifyMany(waiter4Ids.map(id => ({
          user_id: id, type: 'cooking',
          title: isTakeaway
            ? `📦 Takeaway Order Accepted — ${updated.order_number}`
            : `🍳 New Delivery Order Accepted — ${updated.order_number}`,
          message: isTakeaway
            ? `Order #${updated.order_number} accepted by the chef (about ${eta} min). Wait for the ready alert to collect it from the chef.`
            : `Order #${updated.order_number} accepted by the chef (about ${eta} min).${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total} · ${collectCash ? 'Cash on Delivery' : 'Prepaid'}. Riders have been alerted — wait for the ready alert, then collect the packed order from the chef.`,
        })));
      }
      // Delivery riders are alerted on WhatsApp as soon as the chef accepts
      // (orderBooking.notifyRidersOnAccept below). The ERP in-app notification
      // reaches them once the kitchen marks the order prepared (completed_cooking).
    }

    // ── Customer WhatsApp: accepted + ETA (and anything unavailable) ────────
    // Fired without waiting: the order is already moving and Meta must not
    // hold the kitchen response. `updated.items` is the order after removals.
    if (status === 'start_cooking') {
      if (removedItems.length > 0 && updated.waiter_id) {
        const removedSummary = removedItems.map((item) => `${item.name} ×${item.quantity}`).join(', ');
        await notify({
          user_id: updated.waiter_id,
          type: 'cooking',
          title: '⚠️ Items Removed — Not Available',
          message: `Order #${updated.order_number}${tableLabel ? ` (${tableLabel})` : ''} — removed: ${removedSummary}. New total: ₹${updated.total}.`,
        });
      }

      orderBooking.sendKitchenConfirmation({
        order: updated,
        items: updated.items || [],
        removedItems,
        etaMinutes: updated.estimated_cooking_minutes || 20,
      }).catch((err) => {
        console.error('[Orders] The customer confirmation was not sent:', err?.message || err);
      });

      // Delivery riders: WhatsApp alert to accept or reject the order, linking
      // straight into the Biryani Box app (web Rider Hub fallback). Fired
      // without waiting so Meta never holds the kitchen response.
      if (String(updated.order_type || '').toLowerCase() === 'delivery') {
        orderBooking.notifyRidersOnAccept({
          order: updated,
          etaMinutes: updated.estimated_cooking_minutes || 20,
          deliveryId: deliveryRecord?.id || null,
        }).then((res) => {
          if (res && res.notified === 0 && (res.results || []).length > 0) {
            console.warn('[Orders] Rider accept WhatsApp reached no riders:', res.results.map((r) => r.reason || r.error || 'unknown').join(', '));
          }
        }).catch((err) => {
          console.error('[Orders] The rider accept WhatsApp was not sent:', err?.message || err);
        });
      }
    }

    // ── Notify when cooking done — ONLY relevant waiter ────────────────────
    if (status === 'completed_cooking') {
      const isTakeaway = isTakeawayOrder(updated);
      const itemLines = (updated.items || []).map(i => `${i.name} ×${i.quantity}`).join(', ');
      const collectCash = String(updated.payment_method || '').toLowerCase() === 'cash'
        || String(updated.payment_status || '').toLowerCase() === 'cod';

      // ── Delivery: food is packed — ensure the delivery row exists ──────────
      // The row is normally created when the order is placed; this is a safety
      // net for orders that were already in flight before that change.
      if (updated.order_type === 'delivery' && !deliveryRecord) {
        try {
          deliveryRecord = await ensureDeliveryRecord(updated);
        } catch (err) {
          console.error('[Orders] The delivery record was not created:', err?.message || err);
        }
      }

      // Always notify owner + manager
      const managers = await prisma.user.findMany({ where: { role: { in: ['owner', 'manager'] }, is_active: true }, select: { id: true } });
      if (isTakeaway) {
        await notifyMany(managers.map(c => ({
          user_id: c.id, type: 'order_ready',
          title: `📦 Takeaway Ready — Collect from Chef (${updated.order_number})`,
          message: `Order #${updated.order_number} is cooked${cookTimeMins ? ` (chef took ${cookTimeMins} min)` : ''}. Chef marked it ready — collect the packed takeaway order from the chef and keep it at the counter.${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total}. Customer is being told on WhatsApp to come collect from the counter.`,
        })));
      } else if (updated.order_type === 'delivery') {
        // Manager/counter next step: mark the packed order AT COUNTER, then Dispatch.
        await notifyMany(managers.map(c => ({
          user_id: c.id, type: 'order_ready',
          title: `🏪 Delivery Cooked — Mark AT Counter (${updated.order_number})`,
          message: `Order #${updated.order_number} is cooked${cookTimeMins ? ` in ${cookTimeMins} min` : ''} and packed. Open Orders and tap 🏪 At Counter once it is at the counter, then tap 🚗 Dispatch to hand it over to the rider — riders can already see it in Available.${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total} (${collectCash ? 'Cash on Delivery — rider collects cash' : 'prepaid'}).`,
        })));
      } else {
        await notifyMany(managers.map(c => ({
          user_id: c.id, type: 'order_ready', title: '✅ Order Ready to Serve',
          message: `Order #${updated.order_number} cooking done${cookTimeMins ? ` in ${cookTimeMins} min` : ''} — ${tableLabel || updated.order_type}`,
        })));
      }

      if (updated.order_type === 'dine-in' && updated.waiter_id) {
        // Notify only the waiter assigned to this table — include the chef's cook time
        await notify({
          user_id: updated.waiter_id, type: 'order_ready',
          title: '✅ Order Ready — Your Table',
          message: `Order #${updated.order_number} is ready. ${tableLabel} — serve now!${cookTimeLabel}`,
        });
      } else if (updated.order_type === 'delivery') {
        // Counter (no-table waiter): chef finished — collect the packed order from
        // the chef, tap AT Counter, then Dispatch it to riders.
        const waiter4Ids = await findDeliveryWaiterIds();
        await notifyMany(waiter4Ids.map(id => ({
          user_id: id, type: 'order_ready',
          title: `🍱 Collect from Chef — Delivery Ready (${updated.order_number})`,
          message: `Order #${updated.order_number} is cooked${cookTimeMins ? ` (chef took ${cookTimeMins} min)` : ''} and packed. Collect it from the chef, tap 🏪 At Counter on the order, then tap 🚗 Dispatch to hand it over to the rider.${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total}${collectCash ? ' (Cash on Delivery)' : ''}.`,
        })));
        // Riders: order is packed — if they have not claimed it yet, point them
        // to the Available tab; pickup still waits for the counter's dispatch.
        const riders = await prisma.user.findMany({ where: { role: { in: ['delivery', 'rider'] }, is_active: true }, select: { id: true } });
        await notifyMany(riders.map(u => ({
          user_id: u.id, type: 'delivery', title: `🍱 Order Cooked — Collect from Counter (${updated.order_number})`,
          message: `Order #${updated.order_number} is cooked and packed at the counter.${collectCash ? ` Collect ₹${updated.total} cash from the customer on delivery.` : ''} Accept it in your Available tab if you haven't yet — the counter will dispatch it for pickup with the OTP.`,
          data: { event: 'counter_ready', order_id: updated.id, delivery_id: deliveryRecord?.id },
        })));
      } else if (isTakeaway) {
        // Waiter4 handles the counter handover on takeaway orders too and gets
        // the same details as the manager's "collect from chef" alert.
        const waiter4Ids = await findDeliveryWaiterIds();
        await notifyMany(waiter4Ids.map(id => ({
          user_id: id, type: 'order_ready',
          title: `📦 Takeaway Ready — Collect from Chef (${updated.order_number})`,
          message: `Order #${updated.order_number} is cooked${cookTimeMins ? ` (chef took ${cookTimeMins} min)` : ''}. Collect the packed takeaway order from the chef and keep it at the counter.${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''} Items: ${itemLines || '—'}. Total: ₹${updated.total}.`,
        })));

        // Customer WhatsApp: prepared — come and collect from the counter.
        orderBooking.sendTakeawayReadyToCustomer({
          order: updated,
          items: updated.items || [],
        }).catch((err) => {
          console.error('[Orders] The takeaway-ready WhatsApp message was not sent:', err?.message || err);
        });
      }
    }

    // ── Notify when the packed delivery order is marked AT COUNTER — dispatch next ──
    if (status === 'at_counter' && updated.order_type === 'delivery') {
      const managers = await prisma.user.findMany({ where: { role: { in: ['owner', 'manager'] }, is_active: true }, select: { id: true } });
      const counterIds = await findDeliveryWaiterIds();
      const recipientIds = [...new Set([...managers.map(u => u.id), ...counterIds])];
      await notifyMany(recipientIds.map(id => ({
        user_id: id, type: 'order_ready',
        title: `🏪 Packed Order at Counter — Dispatch Now (${updated.order_number})`,
        message: `Order #${updated.order_number} is packed and AT the counter. Tap 🚗 Dispatch on the order to hand it over to the rider — the pickup OTP becomes available as soon as it is dispatched.${updated.customer_name ? ` Customer: ${updated.customer_name}.` : ''}`,
      })));
    }

    // ── Mark table available only when order is PAID or CANCELLED (not served) ──
    if (['paid', 'cancelled'].includes(status) && updated.order_type === 'dine-in' && updated.table_number) {
      await releaseTableAfterPayment({
        tableNumber: updated.table_number,
        orderId: updated.id,
        orderCreatedAt: updated.created_at,
      });
    }

    res.json({
      success: true,
      data: {
        ...foldRelations(updated, ORDER_STAFF_RELATIONS),
        items: withIds(updated.items || []),
        removed_items: Array.isArray(updated.removed_items) ? updated.removed_items : [],
      },
    });
  } catch (err) { next(err); }
});

// ── PATCH /api/orders/:id/estimate ────────────────────────────────────────
// A chef can nudge the prep-time ETA up/down in 10-minute steps once he has
// accepted (started cooking) the order. Body: { delta: -10 | 10 } or { minutes: 30 }
router.patch('/:id/estimate', protect, requireCheckIn, async (req, res, next) => {
  try {
    const userRole = req.user.role;
    if (!['chef', 'owner', 'manager'].includes(userRole))
      return res.status(403).json({ success: false, message: 'Only a chef, owner or manager can adjust the prep time' });

    const order = await prisma.order.findUnique({ where: { id: req.params.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.status !== 'start_cooking')
      return res.status(400).json({ success: false, message: 'Prep time can only be adjusted while the order is cooking' });

    // Chef may only adjust the order they accepted
    if (userRole === 'chef' && order.chef_id && order.chef_id !== req.user.id)
      return res.status(403).json({ success: false, message: 'This order is being cooked by another chef' });

    const current = order.estimated_cooking_minutes || 20;
    let estimate;
    if (req.body.delta !== undefined) {
      const delta = Number(req.body.delta);
      if (!Number.isFinite(delta)) return res.status(400).json({ success: false, message: 'delta must be a number' });
      estimate = current + delta;
    } else if (req.body.minutes !== undefined) {
      estimate = Number(req.body.minutes);
      if (!Number.isFinite(estimate)) return res.status(400).json({ success: false, message: 'minutes must be a number' });
    } else {
      return res.status(400).json({ success: false, message: 'Provide delta or minutes' });
    }

    // Clamp to a sane 5–240 minute window
    estimate = Math.min(240, Math.max(5, Math.round(estimate)));

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: { estimated_cooking_minutes: estimate },
      include: { waiter: STAFF_NAME, chef: STAFF_NAME, servedBy: STAFF_NAME },
    });

    // Tell the serving waiter the ETA moved
    if (updated.waiter_id) {
      const rawTableLabel = String(updated.table_number || '').trim();
      const tableLabel = !rawTableLabel ? '' : (/table/i.test(rawTableLabel) ? rawTableLabel : `Table ${rawTableLabel}`);
      await notify({
        user_id: updated.waiter_id, type: 'cooking',
        title: `⏱ Prep Time ${estimate > current ? 'Increased' : 'Reduced'} — ${estimate} min`,
        message: `Order #${updated.order_number}${tableLabel ? ` (${tableLabel})` : ''} — the chef set the new ETA to ${estimate} min.`,
      });
    }

    res.json({ success: true, message: `Prep time set to ${estimate} min`, data: foldRelations(updated, ORDER_STAFF_RELATIONS) });
  } catch (err) { next(err); }
});

// ── PATCH /api/orders/:id/rating ─────────────────────────────────────────
// Only the order's own customer (or an owner/manager) may rate it, and the
// one-time 5 loyalty points are awarded on the first rating only — never on
// repeated calls.
router.patch('/:id/rating', protect, async (req, res, next) => {
  try {
    const { rating, feedback } = req.body || {};
    const existing = await prisma.order.findUnique({
      where: { id: req.params.id },
      select: { id: true, customer_id: true, status: true, rating: true },
    });
    if (!existing) return res.status(404).json({ success: false, message: 'Order not found' });

    const isOwner = String(existing.customer_id || '') === String(req.user.id);
    const isStaff = ['owner', 'manager'].includes(req.user.role);
    if (!isOwner && !isStaff) {
      return res.status(403).json({ success: false, message: 'You can only rate your own order' });
    }
    if (existing.status === 'cancelled') {
      return res.status(400).json({ success: false, message: 'A cancelled order cannot be rated' });
    }

    const data = {};
    let parsedRating = null;
    if (rating !== undefined) {
      const parsed = Number(rating);
      if (!Number.isFinite(parsed)) return res.status(400).json({ success: false, message: 'rating must be a number' });
      parsedRating = Math.min(5, Math.max(1, Math.round(parsed)));
      data.rating = parsedRating;
    }
    if (feedback !== undefined) {
      data.feedback = String(feedback ?? '').trim().slice(0, 1000);
    }
    if (!Object.keys(data).length) {
      return res.status(400).json({ success: false, message: 'Provide a rating or feedback' });
    }

    const firstRating = parsedRating !== null && existing.rating == null;
    let firstRatingClaimed = false;
    if (firstRating) {
      // Guarded write: only the first request flips rating from null, so two
      // concurrent submissions cannot both earn the points.
      const claimed = await prisma.order.updateMany({ where: { id: existing.id, rating: null }, data });
      firstRatingClaimed = claimed.count === 1;
      if (!firstRatingClaimed) {
        if (data.rating !== undefined) delete data.rating;
        if (Object.keys(data).length) await prisma.order.update({ where: { id: existing.id }, data });
      }
    } else {
      await prisma.order.update({ where: { id: existing.id }, data });
    }

    if (firstRatingClaimed && existing.customer_id) {
      await prisma.$transaction([
        prisma.user.update({
          where: { id: existing.customer_id },
          data: { loyalty_points: { increment: 5 } },
        }),
        prisma.loyaltyTransaction.create({
          data: { user_id: existing.customer_id, order_id: existing.id, type: 'earn', points: 5, description: 'Rating submitted' },
        }),
      ]);
    }

    const order = await prisma.order.findUnique({ where: { id: existing.id } });
    res.json({ success: true, data: withId(order) });
  } catch (err) { next(err); }
});

// ── DELETE /api/orders/:id ────────────────────────────────────────────────
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({ where: { id: req.params.id }, select: { id: true, customer_id: true } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    // Return any reward coupon / gift-card balance this order consumed before
    // the row (and its ledger link) disappears.
    await releaseOrderDiscounts(order).catch((err) => {
      console.error('[Orders] Discount release failed:', err?.message || err);
    });
    // OrderItem has onDelete: Cascade, so the line items go with the order.
    await prisma.order.delete({ where: { id: order.id } });
    res.json({ success: true, message: 'Order deleted' });
  } catch (err) { next(err); }
});

module.exports = router;