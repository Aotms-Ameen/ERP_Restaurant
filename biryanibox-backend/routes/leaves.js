const express = require('express');
const router = express.Router();
// Phase 6.3 Batch C: leaves are Postgres rows now, joined through Prisma includes.
// populate('user_id', 'name role') became include + foldRelations so the JSON keeps
// the populated shape the frontend already reads.
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');

const USER_CARD = { select: { id: true, name: true, email: true, role: true } };
const APPROVER_CARD = { select: { id: true, name: true, role: true } };
const SOURCE_RELATIONS = { user_id: 'user', approved_by: 'approvedBy' };
const isNotFound = (err) => err && err.code === 'P2025';

// Apply for leave (waiter, chef, manager, owner can apply)
router.post('/', protect, async (req, res, next) => {
  try {
    const { from_date, to_date, leave_type, reason } = req.body;
    if (!from_date || !to_date || !reason)
      return res.status(400).json({ success: false, message: 'from_date, to_date and reason are required' });

    const from = new Date(from_date);
    const to = new Date(to_date);
    const days = Math.ceil((to - from) / (1000 * 60 * 60 * 24)) + 1;
    if (days < 1)
      return res.status(400).json({ success: false, message: 'to_date must be >= from_date' });

    // Mongoose's populate() ran after create(); Prisma can join in the same round-trip.
    const leave = await prisma.leave.create({
      data: {
        user_id: req.user.id,
        role: req.user.role,
        from_date: from,
        to_date: to,
        days,
        leave_type: leave_type || 'casual',
        reason,
      },
      include: { user: USER_CARD },
    });
    res.status(201).json({ success: true, data: withId(foldRelations(leave, SOURCE_RELATIONS)) });
  } catch (err) { next(err); }
});

// Get leaves - own leaves for waiter/chef, all for manager/owner
router.get('/', protect, async (req, res, next) => {
  try {
    const { role: filterRole, status } = req.query;
    const where = {};
    if (status) where.status = status;

    if (req.user.role === 'waiter' || req.user.role === 'chef') {
      // Staff see only their own leaves
      where.user_id = req.user.id;
    } else if (req.user.role === 'manager') {
      // Manager sees waiter and chef leaves (+ their own)
      if (filterRole) {
        where.role = filterRole;
      } else {
        where.role = { in: ['waiter', 'chef', 'manager'] };
      }
    } else if (req.user.role === 'owner') {
      // Owner sees everyone
      if (filterRole) where.role = filterRole;
    }

    const leaves = await prisma.leave.findMany({
      where,
      include: { user: USER_CARD, approvedBy: APPROVER_CARD },
      orderBy: { created_at: 'desc' },
    });
    const rows = withIds(leaves.map(l => foldRelations(l, SOURCE_RELATIONS)));

    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) { next(err); }
});

// Approve or reject a leave
router.patch('/:id/status', protect, async (req, res, next) => {
  try {
    const { status, remarks } = req.body;
    if (!['approved', 'rejected'].includes(status))
      return res.status(400).json({ success: false, message: 'status must be approved or rejected' });

    const leave = await prisma.leave.findUnique({
      where: { id: req.params.id },
      include: { user: USER_CARD },
    });
    if (!leave) return res.status(404).json({ success: false, message: 'Leave not found' });

    // Permission: manager can approve waiter/chef; owner can approve anyone
    if (req.user.role === 'manager') {
      if (!['waiter', 'chef', 'manager'].includes(leave.role)) {
        return res.status(403).json({ success: false, message: 'Managers can only approve waiter/chef/manager leaves' });
      }
    } else if (req.user.role !== 'owner') {
      return res.status(403).json({ success: false, message: 'Not authorized to approve/reject leaves' });
    }

    // document.save() wrote every field back; update() takes the same three writes.
    let updated;
    try {
      updated = await prisma.leave.update({
        where: { id: leave.id },
        data: {
          status,
          approved_by: req.user.id,
          approved_at: new Date(),
          ...(remarks ? { remarks } : {}),
        },
        include: { user: USER_CARD, approvedBy: APPROVER_CARD },
      });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Leave not found' });
      throw err;
    }

    res.json({ success: true, data: withId(foldRelations(updated, SOURCE_RELATIONS)) });
  } catch (err) { next(err); }
});

// Delete own leave (only if pending)
router.delete('/:id', protect, async (req, res, next) => {
  try {
    const leave = await prisma.leave.findUnique({ where: { id: req.params.id } });
    if (!leave) return res.status(404).json({ success: false, message: 'Leave not found' });
    if (leave.user_id !== req.user.id && req.user.role !== 'owner')
      return res.status(403).json({ success: false, message: 'Not authorized' });
    if (leave.status !== 'pending' && req.user.role !== 'owner')
      return res.status(400).json({ success: false, message: 'Can only delete pending leaves' });
    // deleteOne() on a doc we already loaded; deleteMany keeps Mongo's silent no-op.
    await prisma.leave.deleteMany({ where: { id: leave.id } });
    res.json({ success: true, message: 'Leave deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
