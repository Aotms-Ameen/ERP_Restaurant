const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds } = require('../utils/serialize');
const { protect } = require('../middleware/auth');

// GET /api/notifications
router.get('/', protect, async (req, res, next) => {
  try {
    const items = await prisma.notification.findMany({
      where: { user_id: req.user.id },
      orderBy: { created_at: 'desc' },
      take: 50,
    });
    const unreadCount = await prisma.notification.count({
      where: { user_id: req.user.id, is_read: false },
    });
    res.json({ success: true, data: withIds(items), unreadCount });
  } catch (err) { next(err); }
});

// PATCH /api/notifications/read-all  (must be before /:id)
router.patch('/read-all', protect, async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { user_id: req.user.id, is_read: false },
      data: { is_read: true },
    });
    res.json({ success: true, message: 'All notifications marked as read' });
  } catch (err) { next(err); }
});

// DELETE /api/notifications — clear every notification for the signed-in user
router.delete('/', protect, async (req, res, next) => {
  try {
    const result = await prisma.notification.deleteMany({
      where: { user_id: req.user.id },
    });
    res.json({ success: true, message: 'All notifications cleared', deleted: result.count });
  } catch (err) { next(err); }
});

// PATCH /api/notifications/:id/read
router.patch('/:id/read', protect, async (req, res, next) => {
  try {
    // findFirst then update by primary key: Prisma's update() only accepts a
    // unique filter, and (id, user_id) is not one. Scoping the lookup to
    // user_id keeps the ownership check findOneAndUpdate provided.
    const found = await prisma.notification.findFirst({
      where: { id: req.params.id, user_id: req.user.id },
      select: { id: true },
    });
    if (!found) return res.status(404).json({ success: false, message: 'Notification not found' });

    const item = await prisma.notification.update({
      where: { id: found.id },
      data: { is_read: true },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// DELETE /api/notifications/:id
router.delete('/:id', protect, async (req, res, next) => {
  try {
    // deleteMany, not delete: a row that is missing or owned by someone else
    // must stay a silent success, as findOneAndDelete with a filter was.
    await prisma.notification.deleteMany({
      where: { id: req.params.id, user_id: req.user.id },
    });
    res.json({ success: true, message: 'Notification deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
