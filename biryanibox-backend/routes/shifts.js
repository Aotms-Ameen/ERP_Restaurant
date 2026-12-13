const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
// Phase 6.3 Batch B: shift_logs moved to Postgres. That closes a live bug: the
// check-in flag used to be written for the Postgres user while the shift row
// lived in Mongo, so requireCheckIn only passed thanks to its ShiftLog fallback.
const { protect, authorize } = require('../middleware/auth');

// Projections replacing the Mongoose `.populate('user_id', 'name role ...')` calls.
const STAFF_CARD = { select: { id: true, name: true, role: true, email: true, phone: true } };
const STAFF_CARD_FULL = { select: { id: true, name: true, role: true, email: true, phone: true, avatar_url: true } };

// Mongoose dropped keys that were not on the schema; Prisma rejects the whole
// statement, so manual shift bodies go through an allowlist first.
const SHIFT_FIELDS = ['user_id', 'role', 'check_in', 'check_out', 'date', 'duration_minutes', 'notes', 'status'];
const DATE_FIELDS = ['check_in', 'check_out'];

const pickShift = (body) => {
  const data = {};
  for (const key of SHIFT_FIELDS) {
    if (body[key] === undefined) continue;
    if (DATE_FIELDS.includes(key)) data[key] = body[key] === null ? null : new Date(body[key]);
    else if (key === 'duration_minutes') data[key] = body[key] === null ? null : Number(body[key]) || 0;
    else data[key] = body[key];
  }
  return data;
};

// GET /api/shifts — list shifts (owner/manager see all, others see own)
router.get('/', protect, async (req, res, next) => {
  try {
    const { date, user_id, role, period } = req.query;
    const where = {};

    if (req.user.role !== 'owner' && req.user.role !== 'manager') {
      where.user_id = req.user.id;
    } else if (user_id) {
      where.user_id = user_id;
    }

    if (date) where.date = date;
    if (role) where.role = role;

    if (period) {
      if (period === 'today') {
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);
        where.check_in = { gte: todayStart, lte: todayEnd };
      } else if (period === 'weekly') {
        const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
        where.check_in = { gte: weekAgo };
      } else if (period === 'monthly') {
        const monthAgo = new Date(); monthAgo.setMonth(monthAgo.getMonth() - 1);
        where.check_in = { gte: monthAgo };
      }
    }

    const shifts = foldRelations(
      await prisma.shiftLog.findMany({
        where,
        include: { user: STAFF_CARD },
        orderBy: { created_at: 'desc' },
      }),
      { user_id: 'user' },
    );
    res.json({ success: true, count: shifts.length, data: shifts });
  } catch (err) { next(err); }
});

// GET /api/shifts/active — currently checked-in staff
router.get('/active', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const shifts = foldRelations(
      await prisma.shiftLog.findMany({
        where: { status: 'active' },
        include: { user: STAFF_CARD_FULL },
      }),
      { user_id: 'user' },
    );
    res.json({ success: true, data: shifts });
  } catch (err) { next(err); }
});

// POST /api/shifts/checkin
router.post('/checkin', protect, async (req, res, next) => {
  try {
    // Idempotent: an active shift already exists → just re-sync the user flag
    const existing = await prisma.shiftLog.findFirst({ where: { user_id: req.user.id, status: 'active' } });
    if (existing) {
      await prisma.user.update({ where: { id: req.user.id }, data: { is_checked_in: true } });
      return res.json({ success: true, data: withId(existing), message: 'Already checked in' });
    }

    const shift = await prisma.shiftLog.create({
      data: {
        user_id: req.user.id,
        role: req.user.role,
        check_in: new Date(),
        date: new Date().toISOString().split('T')[0],
        status: 'active',
        notes: req.body?.notes || '',
      },
    });
    // requireCheckIn middleware reads this flag — keep it in sync with the shift log
    await prisma.user.update({
      where: { id: req.user.id },
      data: { is_checked_in: true, last_checkin_at: shift.check_in },
    });
    res.status(201).json({ success: true, data: withId(shift) });
  } catch (err) { next(err); }
});

// PATCH /api/shifts/:id/checkout
router.patch('/:id/checkout', protect, async (req, res, next) => {
  try {
    const shift = await prisma.shiftLog.findUnique({ where: { id: req.params.id } });
    if (!shift) return res.status(404).json({ success: false, message: 'Shift not found' });

    if (shift.user_id !== req.user.id &&
        !['owner', 'manager'].includes(req.user.role)) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const checkOut = new Date();
    const duration = Math.round((checkOut - shift.check_in) / 60000); // minutes

    const updated = await prisma.shiftLog.update({
      where: { id: req.params.id },
      data: {
        check_out: checkOut,
        duration_minutes: duration,
        status: 'completed',
        notes: req.body.notes || shift.notes,
      },
      include: { user: { select: { id: true, name: true, role: true } } },
    });

    // Keep the check-in flag of the shift owner in sync. updateMany because the
    // id comes from a ShiftLog row, which may outlive its user row.
    await prisma.user.updateMany({
      where: { id: shift.user_id },
      data: {
        is_checked_in: false,
        last_checkout_at: checkOut,
      },
    });

    res.json({ success: true, data: foldRelations(updated, { user_id: 'user' }) });
  } catch (err) { next(err); }
});

// GET /api/shifts/my-active — get current user's active shift
router.get('/my-active', protect, async (req, res, next) => {
  try {
    const shift = await prisma.shiftLog.findFirst({ where: { user_id: req.user.id, status: 'active' } });
    res.json({ success: true, data: withIds(shift) });
  } catch (err) { next(err); }
});

// GET /api/shifts/checkin-status — current user's check-in status
router.get('/checkin-status', protect, async (req, res, next) => {
  try {
    const active = await prisma.shiftLog.findFirst({ where: { user_id: req.user.id, status: 'active' } });
    res.json({
      success: true,
      data: {
        is_checked_in:   !!active,
        last_checkin_at: active?.check_in || req.user.last_checkin_at || null,
        name: req.user.name,
        role: req.user.role,
      },
    });
  } catch (err) { next(err); }
});

// POST /api/shifts/checkout — close the caller's active shift (no id needed)
router.post('/checkout', protect, async (req, res, next) => {
  try {
    const shift = await prisma.shiftLog.findFirst({ where: { user_id: req.user.id, status: 'active' } });
    if (!shift) {
      await prisma.user.update({ where: { id: req.user.id }, data: { is_checked_in: false } });
      return res.status(400).json({ success: false, message: 'Not checked in' });
    }

    const checkOut = new Date();
    const updated = await prisma.shiftLog.update({
      where: { id: shift.id },
      data: {
        check_out: checkOut,
        duration_minutes: Math.round((checkOut - shift.check_in) / 60000),
        status: 'completed',
        ...(req.body?.notes ? { notes: req.body.notes } : {}),
      },
    });

    await prisma.user.update({
      where: { id: req.user.id },
      data: {
        is_checked_in: false,
        last_checkout_at: checkOut,
      },
    });

    res.json({ success: true, data: withId(updated), message: 'Checked out successfully' });
  } catch (err) { next(err); }
});

// POST /api/shifts — manual shift creation (owner/manager)
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const shift = await prisma.shiftLog.create({ data: pickShift(req.body) });
    res.status(201).json({ success: true, data: withId(shift) });
  } catch (err) {
    // shift_logs.user_id is a real FK now; Mongo accepted a dangling ObjectId.
    if (err && err.code === 'P2003') {
      return res.status(400).json({ success: false, message: 'User not found' });
    }
    next(err);
  }
});

// DELETE /api/shifts/:id
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    // deleteMany, not delete: findByIdAndDelete silently no-op'd for a stale id.
    await prisma.shiftLog.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Shift deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
