const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const reports = require('../services/reports/dashboardReports');
const { protect, authorize } = require('../middleware/auth');

// Phase 5a: this file no longer imports any Mongoose model. Order, OrderItem,
// User, MenuItem, Ingredient, MenuRecipe and Delivery are all Prisma tables now,
// so the owner dashboard finally sees orders created by the Phase 4 checkout.
// Reservation was imported here but never used.
//
// The nine aggregation pipelines this route used to run live in
// services/reports/dashboardReports.js as parameterised raw SQL.

// ── Helpers ─────────────────────────────────────────────────────────────────
const getDateRange = (period, from, to) => {
  const now = new Date();
  if (from && to) {
    const start = new Date(from); start.setHours(0, 0, 0, 0);
    const end   = new Date(to);   end.setHours(23, 59, 59, 999);
    return { start, end };
  }
  switch (period) {
    case 'day': {
      const start = new Date(now); start.setHours(0, 0, 0, 0);
      return { start, end: now };
    }
    case 'week': {
      const start = new Date(now); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0);
      return { start, end: now };
    }
    case 'month': {
      const start = new Date(now.getFullYear(), now.getMonth(), 1);
      return { start, end: now };
    }
    case 'year': {
      const start = new Date(now.getFullYear(), 0, 1);
      return { start, end: now };
    }
    default: {
      // All time
      return { start: new Date(0), end: now };
    }
  }
};

// Mongo grouped by hour for a single day, by day for week/month/custom, and by
// month for year/all-time. Same rule, now selecting a date_trunc unit.
const chartUnit = (period) => {
  if (period === 'day') return 'hour';
  if (period === 'week' || period === 'custom' || period === 'month') return 'day';
  return 'month';
};

// ── GET /api/dashboard/command-hub ──────────────────────────────────────────
// Main endpoint for the enhanced Command Hub
// Query params:
//   period = day | week | month | year | custom (default: all)
//   from   = YYYY-MM-DD (for custom range)
//   to     = YYYY-MM-DD (for custom range)
//   calendar_date = YYYY-MM-DD (for calendar order lookup)
router.get('/command-hub', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { period = 'all', from, to, calendar_date } = req.query;
    const { start, end } = getDateRange(period, from, to);

    // ── 1. Revenue: total from paid orders in period ─────────────────────────
    const { revenue, paidCount } = await reports.revenueTotals(start, end);
    const avgOrderValue = paidCount > 0 ? revenue / paidCount : 0;

    // ── 2. Revenue chart — daily breakdown for the period ──────────────────
    // ── 3. Order Pipeline stats ──────────────────────────────────────────────
    // ── 5. Top dishes — from orders in period ───────────────────────────────
    const [revenueChart, pipeline, cancelled, topDishesAll] = await Promise.all([
      reports.revenueChart(start, end, chartUnit(period)),
      reports.pipelineByStatus(start, end),
      reports.cancelledOrders(start, end, 50),
      reports.topDishes(start, end, null),
    ]);

    // Pipeline map. total_orders counts paid orders only (revenue-consistent);
    // total_all_orders counts every status, which is the sum of the same rows.
    const pipelineMap = {};
    let totalAllOrders = 0;
    for (const p of pipeline) {
      pipelineMap[p.status] = Number(p.count);
      totalAllOrders += Number(p.count);
    }
    const totalOrders = pipelineMap['paid'] || 0;

    // ── 4. Calendar date orders (if requested) ──────────────────────────────
    // Returns ALL orders so owner can see full picture per day.
    // calendar_paid_total sums only paid orders for accurate revenue.
    let calOrders = [];
    if (calendar_date) {
      const calStart = new Date(calendar_date); calStart.setHours(0, 0, 0, 0);
      const calEnd   = new Date(calendar_date); calEnd.setHours(23, 59, 59, 999);
      calOrders = await reports.calendarOrders(calStart, calEnd);
    }
    const calendarPaidTotal = calOrders
      .filter(o => o.status === 'paid')
      .reduce((s, o) => s + (o.total || 0), 0);

    // Top 10 for pie/bar chart
    const topDishes10 = topDishesAll.slice(0, 10);
    // Top 5 for initial display (show more expands to all)
    const topDishes5  = topDishesAll.slice(0, 5);

    res.json({
      success: true,
      data: {
        period,
        date_range: { start, end },
        // Revenue
        revenue:         +revenue.toFixed(2),
        paid_count:      paidCount,
        avg_order_value: +avgOrderValue.toFixed(2),
        // Chart data
        revenue_chart:   revenueChart,
        // Pipeline — total_orders counts paid orders only (revenue-consistent)
        total_orders:     totalOrders,
        total_all_orders: totalAllOrders,
        pipeline: {
          pending:           pipelineMap['pending']           || 0,
          pending_confirmation: pipelineMap['pending_confirmation'] || 0,
          start_cooking:     pipelineMap['start_cooking']     || 0,
          completed_cooking: pipelineMap['completed_cooking'] || 0,
          served:            pipelineMap['served']            || 0,
          paid:              pipelineMap['paid']              || 0,
          cancelled:         pipelineMap['cancelled']         || 0,
          dispatched:        pipelineMap['dispatched']        || 0,
          delivered:         pipelineMap['delivered']         || 0,
        },
        cancelled_count:  cancelled.count,
        cancelled_orders: cancelled.rows.map(o => ({
          _id:           o.id,
          order_number:  o.order_number,
          total:         o.total,
          order_type:    o.order_type,
          table_number:  o.table_number,
          created_at:    o.created_at,
          cancelled_at:  o.cancelled_at,
          cancelled_by:  o.cancelled_by,
          cancel_reason: o.cancel_reason,
          customer:      o.customer_name ? { name: o.customer_name, email: o.customer_email } : null,
        })),
        // Calendar
        calendar_date,
        calendar_paid_total: +calendarPaidTotal.toFixed(2),
        calendar_orders: calOrders.map(o => ({
          _id:          o.id,
          order_number: o.order_number,
          status:       o.status,
          total:        o.total,
          order_type:   o.order_type,
          created_at:   o.created_at,
          customer:     o.customer_name ? { name: o.customer_name } : null,
        })),
        // Dishes
        top_dishes:     topDishes5,
        top_dishes_10:  topDishes10,
        top_dishes_all: topDishesAll,
      },
    });
  } catch (err) { next(err); }
});

// GET /api/dashboard/overview (kept for backward compat)
router.get('/overview', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const [counts, totalUsers] = await Promise.all([
      reports.overviewCounts(todayStart),
      prisma.user.count({ where: { role: 'customer' } }),
    ]);
    res.json({
      success: true,
      data: {
        total_orders: counts.total_orders,
        today_orders: counts.today_orders,
        total_customers: totalUsers,
        pending_orders: counts.pending_orders,
        total_revenue: +counts.total_revenue.toFixed(2),
        today_revenue: +counts.today_revenue.toFixed(2)
      }
    });
  } catch (err) { next(err); }
});

// GET /api/dashboard/financials
router.get('/financials', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { revenue, paidOrders, costOfGoods } = await reports.financials();
    const profit = revenue - costOfGoods;
    res.json({
      success: true,
      data: {
        revenue: +revenue.toFixed(2),
        cost_of_goods: +costOfGoods.toFixed(2),
        gross_profit: +profit.toFixed(2),
        profit_margin: revenue > 0 ? +((profit / revenue) * 100).toFixed(2) : 0,
        total_paid_orders: paidOrders
      }
    });
  } catch (err) { next(err); }
});

// GET /api/dashboard/revenue?period=daily
router.get('/revenue', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { period = 'daily' } = req.query;
    const spec = reports.REVENUE_PERIODS[period] || reports.REVENUE_PERIODS.monthly;
    const since = new Date(); since.setDate(since.getDate() - spec.daysBack);
    const data = await reports.revenueByPeriod(since, spec.unit, spec.keys);
    res.json({ success: true, period, data });
  } catch (err) { next(err); }
});

// GET /api/dashboard/top-items
router.get('/top-items', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const todayStart = new Date(); todayStart.setHours(0,0,0,0);
    const data = await reports.topItemsSince(todayStart, 10);
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// GET /api/dashboard/staff-performance
router.get('/staff-performance', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const data = await reports.staffPerformance();
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

// GET /api/dashboard/inventory-alerts
router.get('/inventory-alerts', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { lowMenuItems, lowIngredients } = await reports.inventoryAlerts();
    res.json({
      success: true,
      data: {
        low_menu_items: lowMenuItems,
        low_ingredients: lowIngredients,
        total_alerts: lowMenuItems.length + lowIngredients.length
      }
    });
  } catch (err) { next(err); }
});

module.exports = router;
