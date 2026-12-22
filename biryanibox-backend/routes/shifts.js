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

// ── Step 10: working hours + break helpers ──────────────────────────────────
const startOfDay = (date = new Date()) => {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
};

const minutesBetween = (from, to) => {
  if (!from) return 0;
  const ms = new Date(to).getTime() - new Date(from).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.round(ms / 60000) : 0;
};

const liveBreakMinutes = (shift, now = new Date()) => {
  let total = Number(shift.break_minutes) || 0;
  if (shift.break_started_at) {
    total += minutesBetween(shift.break_started_at, now);
  }
  return Math.max(0, total);
};

const shiftElapsedMinutes = (shift, now = new Date()) => {
  if (shift.status === 'active') return minutesBetween(shift.check_in || shift.created_at, now);
  return Number(shift.duration_minutes) || 0;
};

const shiftWorkingMinutes = (shift, now = new Date()) => {
  return Math.max(0, shiftElapsedMinutes(shift, now) - liveBreakMinutes(shift, now));
};

// Fold a still-running break into break_minutes (used on break end + checkout).
const closeOpenBreak = (shift, at = new Date()) => {
  const base = Number(shift.break_minutes) || 0;
  if (!shift.break_started_at) return base;
  return base + minutesBetween(shift.break_started_at, at);
};

const shapeShift = (shift, now = new Date()) => ({
  ...shift,
  on_break: shift.status === 'active' && !!shift.break_started_at,
  duration_minutes: shiftElapsedMinutes(shift, now),
  break_minutes: liveBreakMinutes(shift, now),
  working_minutes: shiftWorkingMinutes(shift, now),
});

const sumShiftBucket = (shifts, now) => {
  const bucket = { shifts: 0, working_minutes: 0, break_minutes: 0, total_minutes: 0 };
  for (const shift of shifts) {
    bucket.shifts += 1;
    bucket.working_minutes += shiftWorkingMinutes(shift, now);
    bucket.break_minutes += liveBreakMinutes(shift, now);
    bucket.total_minutes += shiftElapsedMinutes(shift, now);
  }
  return bucket;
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

// GET /api/shifts/summary — Step 10 rider working-hours dashboard: active
// shift with live break state, today/week/month/all buckets and shift history.
router.get('/summary', protect, async (req, res, next) => {
  try {
    const now = new Date();
    const today = startOfDay(now);
    const weekStart = new Date(today); weekStart.setDate(weekStart.getDate() - 6);
    const monthStart = new Date(today); monthStart.setDate(monthStart.getDate() - 29);

    const shifts = await prisma.shiftLog.findMany({
      where: { user_id: req.user.id },
      orderBy: [{ check_in: 'desc' }, { created_at: 'desc' }],
    });

    // Mongo-era rows may have a null check_in: fall back to created_at.
    const startedAt = (shift) => new Date(shift.check_in || shift.created_at);
    const activeRow = shifts.find((shift) => shift.status === 'active') || null;
    const inRange = (from) => shifts.filter((shift) => !from || startedAt(shift) >= from);

    const history = shifts.slice(0, 30).map((shift) => {
      const shaped = shapeShift(shift, now);
      return {
        id: shaped.id,
        date: shaped.date,
        role: shaped.role,
        status: shaped.status,
        check_in: shaped.check_in,
        check_out: shaped.check_out,
        notes: shaped.notes,
        on_break: shaped.on_break,
        duration_minutes: shaped.duration_minutes,
        break_minutes: shaped.break_minutes,
        working_minutes: shaped.working_minutes,
        created_at: shaped.created_at,
      };
    });

    res.json({ success: true, data: withIds({
      is_checked_in: !!activeRow,
      active: activeRow ? shapeShift(activeRow, now) : null,
      summary: {
        today: sumShiftBucket(inRange(today), now),
        week: sumShiftBucket(inRange(weekStart), now),
        month: sumShiftBucket(inRange(monthStart), now),
        all: sumShiftBucket(shifts, now),
      },
      history,
      server_time: now.toISOString(),
    }) });
  } catch (err) { next(err); }
});

// POST /api/shifts/break/start — pause the caller's active shift
router.post('/break/start', protect, async (req, res, next) => {
  try {
    const shift = await prisma.shiftLog.findFirst({ where: { user_id: req.user.id, status: 'active' } });
    if (!shift) return res.status(400).json({ success: false, message: 'Not checked in' });
    if (shift.break_started_at) {
      return res.json({ success: true, data: withId(shapeShift(shift)), message: 'Already on break' });
    }
    const updated = await prisma.shiftLog.update({
      where: { id: shift.id },
      data: { break_started_at: new Date() },
    });
    res.json({ success: true, data: withId(shapeShift(updated)), message: 'Break started' });
  } catch (err) { next(err); }
});

// POST /api/shifts/break/end — resume the caller's active shift
router.post('/break/end', protect, async (req, res, next) => {
  try {
    const shift = await prisma.shiftLog.findFirst({ where: { user_id: req.user.id, status: 'active' } });
    if (!shift) return res.status(400).json({ success: false, message: 'Not checked in' });
    if (!shift.break_started_at) {
      return res.json({ success: true, data: withId(shapeShift(shift)), message: 'Not on break' });
    }
    const now = new Date();
    const updated = await prisma.shiftLog.update({
      where: { id: shift.id },
      data: {
        break_minutes: closeOpenBreak(shift, now),
        break_started_at: null,
      },
    });
    res.json({ success: true, data: withId(shapeShift(updated, now)), message: 'Break ended' });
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
    const duration = minutesBetween(shift.check_in || shift.created_at, checkOut); // minutes

    const updated = await prisma.shiftLog.update({
      where: { id: req.params.id },
      data: {
        check_out: checkOut,
        duration_minutes: duration,
        // Step 10: a running break ends with the shift.
        break_minutes: closeOpenBreak(shift, checkOut),
        break_started_at: null,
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
        duration_minutes: minutesBetween(shift.check_in || shift.created_at, checkOut),
        // Step 10: a running break ends with the shift.
        break_minutes: closeOpenBreak(shift, checkOut),
        break_started_at: null,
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
