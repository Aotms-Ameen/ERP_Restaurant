const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { publicUser, withId, foldRelations } = require('../utils/serialize');
const { hashPassword, resolveNameFields } = require('../services/userService');
// Phase 6.3 Batch B: ChefProfile / ChefOrderAssignment / ChefShift moved to
// Postgres. User moved in Phase 1 — every write here must land in Postgres or
// the account cannot sign in, because auth.js reads the Postgres row.
const { protect, authorize } = require('../middleware/auth');

// Projections replacing the Mongoose `.populate('field', 'name ...')` calls.
const USER_CARD = { select: { id: true, name: true, email: true, phone: true, avatar_url: true, is_active: true } };
const USER_CARD_SHORT = { select: { id: true, name: true, email: true, phone: true, avatar_url: true } };
const SOURCE_RELATIONS = { user_id: 'user', station_id: 'station' };

// order_id used to be a Mongoose ref to an unreliable Order document; Prisma
// returns the row, so this projection keeps the fields the kitchen UI reads.
const ASSIGNMENT_ORDER = { select: { id: true, order_number: true, table_number: true, total: true, status: true } };

// Prisma throws P2025 where findOneAndUpdate answered null.
const isNotFound = (err) => err && err.code === 'P2025';

// GET /api/chefs
router.get('/', protect, async (req, res, next) => {
  try {
    const { status } = req.query;
    const profileFilter = {};
    if (status) profileFilter.status = status;
    const profiles = foldRelations(
      await prisma.chefProfile.findMany({
        where: profileFilter,
        include: { user: USER_CARD, station: { select: { id: true, name: true } } },
      }),
      SOURCE_RELATIONS,
    );
    res.json({ success: true, count: profiles.length, data: profiles });
  } catch (err) { next(err); }
});

// GET /api/chefs/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const profile = await prisma.chefProfile.findUnique({
      where: { user_id: req.params.id },
      include: { user: USER_CARD_SHORT, station: { select: { id: true, name: true, capacity: true } } },
    });
    if (!profile) return res.status(404).json({ success: false, message: 'Chef not found' });
    res.json({ success: true, data: foldRelations(profile, SOURCE_RELATIONS) });
  } catch (err) { next(err); }
});

// POST /api/chefs
router.post('/', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { name, email, phone, password, specialization, experience_years, station_id } = req.body;
    // The old Mongoose User schema hashed password_hash in a pre('save') hook. Prisma has no
    // hooks, so the hash is explicit here — otherwise the literal password would
    // be stored and compare() would reject every login attempt.
    // is_verified is set because an owner is creating the account on the chef's
    // behalf; leaving it false would park the account in the OTP-pending state.
    const nameFields = resolveNameFields({ name });
    const user = await prisma.user.create({
      data: {
        name: nameFields.name || String(name || '').trim() || 'Chef',
        first_name: nameFields.first_name,
        last_name: nameFields.last_name,
        // Mongoose declared `lowercase: true` on email; Prisma does not apply it.
        email: email ? String(email).toLowerCase().trim() : null,
        phone: phone || null,
        password_hash: await hashPassword(password || 'Chef@123'),
        role: 'chef',
        is_verified: true,
      },
    });
    const profile = await prisma.chefProfile.create({
      data: {
        user_id: user.id,
        specialization: specialization || null,
        // "" used to be stored by Mongoose; the FK needs NULL for "no station".
        station_id: station_id || null,
        experience_years: experience_years === undefined ? 0 : Number(experience_years) || 0,
      },
    });
    // publicUser adds the `_id` alias and, unlike the old Mongoose document,
    // does not leak password_hash into the response.
    res.status(201).json({ success: true, data: { user: publicUser(user), profile: withId(profile) } });
  } catch (err) {
    if (err.code === 'P2002') {
      return res.status(409).json({ success: false, message: 'A user with that email already exists' });
    }
    next(err);
  }
});

// PUT /api/chefs/:id
router.put('/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { name, email, phone, specialization, experience_years, station_id } = req.body;
    if (name || email || phone) {
      const data = {};
      if (name) Object.assign(data, resolveNameFields({ name }));
      if (email) data.email = String(email).toLowerCase().trim();
      if (phone) data.phone = phone;
      // updateMany instead of update: the old findByIdAndUpdate silently did
      // nothing when the id did not exist, while update would throw P2025.
      await prisma.user.updateMany({ where: { id: req.params.id }, data });
    }
    const profile = await prisma.chefProfile.update({
      where: { user_id: req.params.id },
      data: {
        specialization,
        experience_years: experience_years === undefined ? undefined : Number(experience_years) || 0,
        station_id: station_id === undefined ? undefined : (station_id || null),
      },
      include: { user: { select: { id: true, name: true, email: true } }, station: { select: { id: true, name: true } } },
    });
    res.json({ success: true, data: foldRelations(profile, SOURCE_RELATIONS) });
  } catch (err) {
    // findOneAndUpdate answered null (200 with data:null) for an unknown chef.
    if (isNotFound(err)) return res.json({ success: true, data: null });
    next(err);
  }
});

// PATCH /api/chefs/:id/status
router.patch('/:id/status', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const profile = await prisma.chefProfile.update({
      where: { user_id: req.params.id },
      data: { status: req.body.status },
    });
    if (!profile) return res.status(404).json({ success: false, message: 'Chef not found' });
    res.json({ success: true, data: withId(profile) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Chef not found' });
    next(err);
  }
});

// DELETE /api/chefs/:id
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    // deleteMany, not delete: findOneAndDelete resolved null for a chef whose
    // profile was already gone, while delete() would throw P2025.
    await prisma.chefProfile.deleteMany({ where: { user_id: req.params.id } });
    // Same reasoning: a chef whose user row is already gone should still be
    // removable rather than 500 on P2025.
    await prisma.user.updateMany({
      where: { id: req.params.id },
      data: { is_active: false, role: 'customer' },
    });
    res.json({ success: true, message: 'Chef removed' });
  } catch (err) { next(err); }
});

// GET /api/chefs/:id/queue
router.get('/:id/queue', protect, async (req, res, next) => {
  try {
    const assignments = foldRelations(
      await prisma.chefOrderAssignment.findMany({
        where: { chef_id: req.params.id, status: { in: ['queued', 'cooking'] } },
        include: {
          order: ASSIGNMENT_ORDER,
          station: { select: { id: true, name: true } },
        },
        orderBy: { assigned_at: 'asc' },
      }),
      { order_id: 'order', station_id: 'station' },
    );
    res.json({ success: true, data: assignments });
  } catch (err) { next(err); }
});

// GET /api/chefs/:id/shifts
router.get('/:id/shifts', protect, async (req, res, next) => {
  try {
    const shifts = foldRelations(
      await prisma.chefShift.findMany({
        where: { chef_id: req.params.id },
        include: { station: { select: { id: true, name: true } } },
        orderBy: { date: 'asc' },
      }),
      { station_id: 'station' },
    );
    res.json({ success: true, data: shifts });
  } catch (err) { next(err); }
});

// GET /api/chefs/:id/performance
router.get('/:id/performance', protect, async (req, res, next) => {
  try {
    const profile = await prisma.chefProfile.findUnique({ where: { user_id: req.params.id } });
    if (!profile) return res.status(404).json({ success: false, message: 'Chef not found' });
    const completedToday = await prisma.chefOrderAssignment.count({
      where: {
        chef_id: req.params.id,
        status: 'done',
        completed_at: { gte: new Date(new Date().setHours(0, 0, 0, 0)) },
      },
    });
    res.json({ success: true, data: { orders_completed: profile.orders_completed, avg_prep_time_mins: profile.avg_prep_time_mins, rating: profile.rating, completed_today: completedToday } });
  } catch (err) { next(err); }
});

module.exports = router;
