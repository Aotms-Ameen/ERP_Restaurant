const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
// Phase 6.3 Batch B: kitchen_stations, chef_order_assignments, chef_shifts and
// chef_profiles moved to Postgres. Every `.populate()` became include+fold.
const { protect, authorize } = require('../middleware/auth');

// Projections replacing the Mongoose `.populate('field', 'name ...')` calls.
const NAME_ONLY = { select: { id: true, name: true } };
const ORDER_CARD = {
  select: { id: true, order_number: true, table_number: true, total: true, status: true, created_at: true },
};

// Prisma throws P2025 where findByIdAndUpdate answered null.
const isNotFound = (err) => err && err.code === 'P2025';
// Order/chef/station ids come from the client and the child tables now have real
// foreign keys, so a stale id is rejected instead of stored as a dangling ref.
const isFkError = (err) => err && err.code === 'P2003';

// Mongoose dropped keys that were not on the schema; Prisma rejects the whole
// statement, so every body goes through an allowlist first.
const STATION_FIELDS = ['name', 'handles_categories', 'capacity', 'is_active'];
const ASSIGNMENT_FIELDS = ['order_id', 'chef_id', 'station_id', 'status', 'assigned_at', 'started_at', 'completed_at'];
const CSHIFT_FIELDS = ['chef_id', 'date', 'start_time', 'end_time', 'station_id', 'notes'];
const DATE_FIELDS = ['assigned_at', 'started_at', 'completed_at', 'date'];

const pick = (body, fields) => {
  const data = {};
  for (const key of fields) {
    if (body[key] === undefined) continue;
    if (DATE_FIELDS.includes(key)) data[key] = body[key] === null ? null : new Date(body[key]);
    else if (key === 'capacity') data[key] = Number(body[key]) || 1;
    else if (key === 'handles_categories') data[key] = Array.isArray(body[key]) ? body[key].map(String) : body[key];
    else data[key] = body[key];
  }
  return data;
};

// ── STATIONS ──────────────────────────────────────────────────────

// GET /api/kitchen/stations
router.get('/stations', protect, async (req, res, next) => {
  try {
    const stations = withIds(await prisma.kitchenStation.findMany({ orderBy: { name: 'asc' } }));
    res.json({ success: true, data: stations });
  } catch (err) { next(err); }
});

// GET /api/kitchen/stations/:id
router.get('/stations/:id', protect, async (req, res, next) => {
  try {
    const station = await prisma.kitchenStation.findUnique({ where: { id: req.params.id } });
    if (!station) return res.status(404).json({ success: false, message: 'Station not found' });
    const chef = await prisma.chefProfile.findFirst({
      where: { station_id: req.params.id },
      include: { user: NAME_ONLY },
    });
    res.json({
      success: true,
      data: { ...withId(station), assigned_chef: chef ? foldRelations(chef, { user_id: 'user' }) : null },
    });
  } catch (err) { next(err); }
});

// POST /api/kitchen/stations
router.post('/stations', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const station = await prisma.kitchenStation.create({ data: pick(req.body, STATION_FIELDS) });
    res.status(201).json({ success: true, data: withId(station) });
  } catch (err) { next(err); }
});

// PUT /api/kitchen/stations/:id
router.put('/stations/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const station = await prisma.kitchenStation.update({
      where: { id: req.params.id },
      data: pick(req.body, STATION_FIELDS),
    });
    res.json({ success: true, data: withId(station) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Station not found' });
    next(err);
  }
});

// PATCH /api/kitchen/stations/:id/assign
router.patch('/stations/:id/assign', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const profile = await prisma.chefProfile.update({
      where: { user_id: req.body.chef_id },
      data: { station_id: req.params.id },
    });
    res.json({ success: true, data: withId(profile) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Chef not found' });
    if (isFkError(err)) return res.status(404).json({ success: false, message: 'Station not found' });
    next(err);
  }
});

// DELETE /api/kitchen/stations/:id
router.delete('/stations/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    // updateMany, not update: findByIdAndUpdate no-op'd for an unknown id.
    await prisma.kitchenStation.updateMany({ where: { id: req.params.id }, data: { is_active: false } });
    res.json({ success: true, message: 'Station deactivated' });
  } catch (err) { next(err); }
});

// ── QUEUE ─────────────────────────────────────────────────────────

// GET /api/kitchen/queue
router.get('/queue', protect, async (req, res, next) => {
  try {
    const queue = foldRelations(
      await prisma.chefOrderAssignment.findMany({
        where: { status: { in: ['queued', 'cooking'] } },
        include: { order: ORDER_CARD, chef: NAME_ONLY, station: NAME_ONLY },
        orderBy: { assigned_at: 'asc' },
      }),
      { order_id: 'order', chef_id: 'chef', station_id: 'station' },
    );
    res.json({ success: true, count: queue.length, data: queue });
  } catch (err) { next(err); }
});

// POST /api/kitchen/assignments
router.post('/assignments', protect, authorize('owner','manager','waiter'), async (req, res, next) => {
  try {
    const assignment = await prisma.chefOrderAssignment.create({ data: pick(req.body, ASSIGNMENT_FIELDS) });
    res.status(201).json({ success: true, data: withId(assignment) });
  } catch (err) {
    if (isFkError(err)) return res.status(400).json({ success: false, message: 'Order or chef not found' });
    next(err);
  }
});

// PATCH /api/kitchen/assignments/:id/status
router.patch('/assignments/:id/status', protect, async (req, res, next) => {
  try {
    const { status } = req.body;
    const update = { status };
    if (status === 'cooking') update.started_at = new Date();
    if (status === 'done') {
      update.completed_at = new Date();
      const assignment = await prisma.chefOrderAssignment.findUnique({ where: { id: req.params.id } });
      if (assignment) {
        // Mongo produced NaN for a missing started_at, which Prisma's Float
        // rejects; 0 keeps the assignment updatable.
        const mins = assignment.started_at
          ? (Date.now() - new Date(assignment.started_at).getTime()) / 60000
          : 0;
        const profile = await prisma.chefProfile.findUnique({ where: { user_id: assignment.chef_id } });
        if (profile) {
          const newAvg = profile.orders_completed > 0
            ? (profile.avg_prep_time_mins * profile.orders_completed + mins) / (profile.orders_completed + 1)
            : mins;
          await prisma.chefProfile.update({
            where: { id: profile.id },
            data: {
              orders_completed: { increment: 1 },
              avg_prep_time_mins: +newAvg.toFixed(2),
            },
          });
        }
      }
    }
    const item = await prisma.chefOrderAssignment.update({ where: { id: req.params.id }, data: update });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Assignment not found' });
    next(err);
  }
});

// PATCH /api/kitchen/assignments/:id/reassign
router.patch('/assignments/:id/reassign', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const item = await prisma.chefOrderAssignment.update({
      where: { id: req.params.id },
      data: {
        chef_id: req.body.chef_id,
        station_id: req.body.station_id || null,
        status: 'queued',
        started_at: null,
      },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Assignment not found' });
    if (isFkError(err)) return res.status(400).json({ success: false, message: 'Chef or station not found' });
    next(err);
  }
});

// ── SHIFTS ────────────────────────────────────────────────────────

// GET /api/kitchen/shifts
router.get('/shifts', protect, async (req, res, next) => {
  try {
    const { date } = req.query;
    const where = {};
    if (date) { const d = new Date(date); where.date = { gte: d, lt: new Date(d.getTime() + 86400000) }; }
    const shifts = foldRelations(
      await prisma.chefShift.findMany({
        where,
        include: { chef: NAME_ONLY, station: NAME_ONLY },
        orderBy: [{ date: 'asc' }, { start_time: 'asc' }],
      }),
      { chef_id: 'chef', station_id: 'station' },
    );
    res.json({ success: true, data: shifts });
  } catch (err) { next(err); }
});

// POST /api/kitchen/shifts
router.post('/shifts', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const shift = await prisma.chefShift.create({ data: pick(req.body, CSHIFT_FIELDS) });
    res.status(201).json({ success: true, data: withId(shift) });
  } catch (err) {
    if (isFkError(err)) return res.status(400).json({ success: false, message: 'Chef or station not found' });
    next(err);
  }
});

// PUT /api/kitchen/shifts/:id
router.put('/shifts/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const shift = await prisma.chefShift.update({
      where: { id: req.params.id },
      data: pick(req.body, CSHIFT_FIELDS),
    });
    res.json({ success: true, data: withId(shift) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Shift not found' });
    if (isFkError(err)) return res.status(400).json({ success: false, message: 'Chef or station not found' });
    next(err);
  }
});

// DELETE /api/kitchen/shifts/:id
router.delete('/shifts/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    // deleteMany, not delete: findByIdAndDelete silently no-op'd for a stale id.
    await prisma.chefShift.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Shift removed' });
  } catch (err) { next(err); }
});

// ── PERFORMANCE ───────────────────────────────────────────────────

// GET /api/kitchen/leaderboard
router.get('/leaderboard', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const profiles = foldRelations(
      await prisma.chefProfile.findMany({
        include: { user: { select: { id: true, name: true, avatar_url: true } }, station: NAME_ONLY },
        orderBy: [{ orders_completed: 'desc' }, { avg_prep_time_mins: 'asc' }],
        take: 10,
      }),
      { user_id: 'user', station_id: 'station' },
    );
    res.json({ success: true, data: profiles });
  } catch (err) { next(err); }
});

// GET /api/kitchen/load
router.get('/load', protect, async (req, res, next) => {
  try {
    const stations = await prisma.kitchenStation.findMany({ where: { is_active: true } });
    const result = [];
    for (const s of stations) {
      const active = await prisma.chefOrderAssignment.count({
        where: { station_id: s.id, status: { in: ['queued', 'cooking'] } },
      });
      result.push({ station: s.name, capacity: s.capacity, active_orders: active, load_percent: +((active / s.capacity) * 100).toFixed(0) });
    }
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
});

module.exports = router;
