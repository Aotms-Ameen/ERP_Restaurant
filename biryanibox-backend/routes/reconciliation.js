// Rider app — Step 10 cash reconciliation (COD handover + manager verification).
//
// Mounted at /api/reconciliation. Riders see how much COD cash they collected,
// what is still pending and every past handover, then submit a handover that
// sweeps all unsettled cash deliveries into one CashReconciliation row.
// Owner/manager list those rows and verify or flag them as a mismatch.
const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { protect, authorize } = require('../middleware/auth');
const { notify, notifyMany } = require('../utils/notify');
const { withId, withIds } = require('../utils/serialize');
const { paymentSummary } = require('../utils/restaurant');

const STATUSES = ['pending', 'verified', 'mismatch'];
const clean = (value) => (typeof value === 'string' ? value.trim() : '');
const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const completedAtOf = (delivery) => new Date(delivery.delivered_at || delivery.paid_at || delivery.updatedAt);
const isCashOrder = (order) => paymentSummary(order).is_cod;

const ORDER_SELECT = {
  select: { id: true, order_number: true, total: true, payment_method: true, payment_status: true },
};

const handoverOut = (row) => ({
  id: row.id,
  rider_id: row.rider_id,
  delivery_ids: row.delivery_ids || [],
  delivery_count: (row.delivery_ids || []).length,
  collected_amount: money(row.collected_amount),
  submitted_amount: money(row.submitted_amount),
  difference: money(row.difference),
  verification_status: row.verification_status,
  notes: row.notes || null,
  reconciled_by: row.reconciled_by || null,
  reconciled_at: row.reconciled_at || null,
  created_at: row.created_at,
  updated_at: row.updated_at,
});

// COD deliveries completed by this rider plus the handovers that already cover
// some of them. A delivery is unsettled until any handover references it.
const riderCashState = async (riderId) => {
  const [completed, reconciliations] = await Promise.all([
    prisma.delivery.findMany({
      where: { driver_id: riderId, status: { in: ['delivered', 'paid'] } },
      include: { order: ORDER_SELECT },
      orderBy: { updatedAt: 'desc' },
    }),
    prisma.cashReconciliation.findMany({
      where: { rider_id: riderId },
      orderBy: { created_at: 'desc' },
    }),
  ]);

  const settledIds = new Set();
  for (const row of reconciliations) {
    for (const id of row.delivery_ids || []) settledIds.add(id);
  }

  const cashDeliveries = completed.filter((delivery) => isCashOrder(delivery.order));
  const cashCollected = money(cashDeliveries.reduce((sum, d) => sum + (Number(d.order?.total) || 0), 0));
  const submittedAmount = money(reconciliations.reduce((sum, r) => sum + (Number(r.submitted_amount) || 0), 0));
  const unsettled = cashDeliveries.filter((delivery) => !settledIds.has(delivery.id));

  return {
    reconciliations,
    cashDeliveries,
    cashCollected,
    submittedAmount,
    pendingAmount: Math.max(0, money(cashCollected - submittedAmount)),
    unsettled,
  };
};

const unsettledOut = (delivery) => {
  const order = delivery.order || {};
  return {
    delivery_id: delivery.id,
    order_id: delivery.order_id,
    order_number: order.order_number || null,
    order_total: money(order.total),
    payment_method: String(order.payment_method || 'cash').toLowerCase(),
    payment_status: String(order.payment_status || '').toLowerCase(),
    delivered_at: delivery.delivered_at,
    paid_at: delivery.paid_at,
    completed_at: completedAtOf(delivery),
  };
};

// ── GET /api/reconciliation/summary — rider's own cash position ─────────────
router.get('/summary', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const state = await riderCashState(req.user.id);
    const unsettled = state.unsettled.map(unsettledOut);
    const history = state.reconciliations.map(handoverOut);
    res.json({ success: true, data: withIds({
      rider_id: req.user.id,
      currency: 'INR',
      cash_collected: state.cashCollected,
      submitted_amount: state.submittedAmount,
      pending_amount: state.pendingAmount,
      unsettled_amount: money(unsettled.reduce((sum, d) => sum + d.order_total, 0)),
      unsettled_deliveries: unsettled,
      pending_handovers: history.filter((h) => h.verification_status === 'pending').length,
      last_handover_at: history[0]?.reconciled_at || history[0]?.created_at || null,
      history,
      server_time: new Date().toISOString(),
    }) });
  } catch (err) { next(err); }
});

// ── POST /api/reconciliation — rider submits a cash handover ────────────────
router.post('/', protect, authorize('delivery'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const raw = body.submitted_amount;
    if (raw === undefined || raw === null || raw === '') {
      return res.status(400).json({ success: false, message: 'Enter the cash amount you are handing over.' });
    }
    const submitted = Number(raw);
    if (!Number.isFinite(submitted) || submitted < 0 || submitted > 1000000) {
      return res.status(400).json({ success: false, message: 'Enter a valid cash amount.' });
    }
    const notes = clean(body.notes).slice(0, 300) || null;

    const state = await riderCashState(req.user.id);
    if (!state.unsettled.length) {
      return res.status(400).json({ success: false, message: 'No pending cash to hand over.' });
    }

    const collected = money(state.unsettled.reduce((sum, d) => sum + (Number(d.order?.total) || 0), 0));
    const submittedAmount = money(submitted);
    const difference = money(submittedAmount - collected);

    const created = await prisma.cashReconciliation.create({
      data: {
        rider_id: req.user.id,
        delivery_ids: state.unsettled.map((d) => d.id),
        collected_amount: collected,
        submitted_amount: submittedAmount,
        difference,
        verification_status: 'pending',
        notes,
      },
    });

    const managers = await prisma.user.findMany({
      where: { role: { in: ['owner', 'manager'] }, is_active: true },
      select: { id: true },
    });
    if (managers.length) {
      await notifyMany(managers.map((u) => ({
        user_id: u.id,
        type: 'reconciliation',
        title: '💵 Cash Handover Submitted',
        message: `${req.user.name || 'A rider'} submitted ₹${submittedAmount} for ${created.delivery_ids.length} cash order(s). Collected ₹${collected}, difference ₹${difference}. Awaiting verification.`,
        data: { event: 'cash_handover', reconciliation_id: created.id },
      })));
    }

    res.status(201).json({
      success: true,
      data: withId(handoverOut(created)),
      message: 'Cash handover submitted for manager verification.',
    });
  } catch (err) { next(err); }
});

// ── GET /api/reconciliation — owner/manager handover queue ──────────────────
router.get('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const where = {};
    const status = clean(req.query.status).toLowerCase();
    if (status && STATUSES.includes(status)) where.verification_status = status;
    if (req.query.rider_id) where.rider_id = String(req.query.rider_id);

    const rows = await prisma.cashReconciliation.findMany({
      where,
      include: { rider: { select: { id: true, name: true, phone: true } } },
      orderBy: { created_at: 'desc' },
      take: 100,
    });
    const data = rows.map((row) => ({
      ...handoverOut(row),
      rider: row.rider || null,
    }));
    res.json({ success: true, count: data.length, data: withIds(data) });
  } catch (err) { next(err); }
});

// ── PATCH /api/reconciliation/:id/verify — manager verifies or flags ────────
router.patch('/:id/verify', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const status = clean(body.status).toLowerCase();
    if (!['verified', 'mismatch'].includes(status)) {
      return res.status(400).json({ success: false, message: 'status must be verified or mismatch.' });
    }
    const existing = await prisma.cashReconciliation.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Cash handover not found.' });

    const note = clean(body.notes);
    if (note.length > 300) {
      return res.status(400).json({ success: false, message: 'Notes must be 300 characters or fewer.' });
    }

    const now = new Date();
    const updated = await prisma.cashReconciliation.update({
      where: { id: existing.id },
      data: {
        verification_status: status,
        reconciled_by: req.user.id,
        reconciled_at: now,
        ...(note ? { notes: note } : {}),
      },
      include: { rider: { select: { id: true, name: true, phone: true } } },
    });

    await notify({
      user_id: existing.rider_id,
      type: 'reconciliation',
      title: status === 'verified' ? '✅ Cash Handover Verified' : '⚠️ Cash Handover Mismatch',
      message: status === 'verified'
        ? `${req.user.name || 'A manager'} verified your cash handover of ₹${money(updated.submitted_amount)} (collected ₹${money(updated.collected_amount)}).${note ? ` Note: ${note}` : ''}`
        : `${req.user.name || 'A manager'} flagged a mismatch on your cash handover. Collected ₹${money(updated.collected_amount)}, submitted ₹${money(updated.submitted_amount)}, difference ₹${money(updated.difference)}.${note ? ` Note: ${note}` : ''}`,
      data: { event: 'cash_handover', reconciliation_id: updated.id },
    });

    res.json({
      success: true,
      data: withIds({ ...handoverOut(updated), rider: updated.rider || null }),
      message: status === 'verified' ? 'Cash handover verified.' : 'Cash handover flagged as mismatch.',
    });
  } catch (err) { next(err); }
});

module.exports = router;
