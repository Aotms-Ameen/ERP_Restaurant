const express = require('express');
const router  = express.Router();
// Phase 6.3 Batch C: waste logs are Postgres rows. The three populate() calls
// became includes + foldRelations; the FK columns are real now, so a stale
// ingredient/menu id is verified before insert instead of stored as a dangling ref.
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');

const INGREDIENT_CARD = { select: { id: true, name: true, unit: true } };
const MENU_ITEM_CARD  = { select: { id: true, name: true, price: true } };
const USER_CARD       = { select: { id: true, name: true, role: true } };
const SOURCE_RELATIONS = {
  ingredient_id: 'ingredient',
  menu_item_id:  'menuItem',
  logged_by:     'loggedBy',
};

// populate() rendered a deleted reference as null; keeping null reproduces that
// instead of letting the FK throw P2003 on a Mongo-era orphan id.
const existingId = async (delegate, value) => {
  if (!value) return null;
  const row = await delegate.findUnique({ where: { id: String(value) }, select: { id: true } });
  return row ? row.id : null;
};

// GET /api/waste
router.get('/', protect, authorize('owner', 'manager', 'chef'), async (req, res, next) => {
  try {
    const { from, to, reason, item_type } = req.query;
    const where = {};
    if (reason)    where.reason    = reason;
    if (item_type) where.item_type = item_type;
    if (from || to) {
      where.created_at = {
        ...(from ? { gte: new Date(from) } : {}),
        ...(to ? { lte: new Date(to) } : {}),
      };
    }
    const logs = await prisma.wasteLog.findMany({
      where,
      include: { ingredient: INGREDIENT_CARD, menuItem: MENU_ITEM_CARD, loggedBy: USER_CARD },
      orderBy: { created_at: 'desc' },
    });
    const totalLoss = logs.reduce((s, l) => s + (l.total_loss || 0), 0);
    const rows = withIds(logs.map(l => foldRelations(l, SOURCE_RELATIONS)));
    res.json({ success: true, count: rows.length, totalLoss, data: rows });
  } catch (err) { next(err); }
});

// POST /api/waste — log a new waste entry
router.post('/', protect, async (req, res, next) => {
  try {
    const { ingredient_id, menu_item_id, item_type, item_name, quantity_wasted,
            unit, unit_cost_at_time, reason, notes } = req.body;

    // Mongo's `required` + Number cast produced an error; Prisma would hand a NaN
    // straight to Postgres, so reject it up front with a 400.
    const quantity = parseFloat(quantity_wasted);
    if (!item_name || Number.isNaN(quantity)) {
      return res.status(400).json({ success: false, message: 'item_name and quantity_wasted are required' });
    }

    const unitCost = parseFloat(unit_cost_at_time || 0);
    const total_loss = (Number.isNaN(unitCost) ? 0 : unitCost) * quantity;

    const log = await prisma.wasteLog.create({
      data: {
        ingredient_id: await existingId(prisma.ingredient, ingredient_id),
        menu_item_id:  await existingId(prisma.menuItem, menu_item_id),
        item_type:     item_type || 'ingredient',
        item_name,
        quantity_wasted: quantity,
        unit: unit || null,
        unit_cost_at_time: Number.isNaN(unitCost) ? 0 : unitCost,
        total_loss: parseFloat(total_loss.toFixed(2)),
        reason: reason || 'spoilage',
        notes: notes || null,
        logged_by: req.user.id,
      },
    });
    res.status(201).json({ success: true, data: withId(log) });
  } catch (err) { next(err); }
});

// DELETE /api/waste/:id
router.delete('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    // findByIdAndDelete() never threw on a missing id, so deleteMany keeps that contract.
    await prisma.wasteLog.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Waste log deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
