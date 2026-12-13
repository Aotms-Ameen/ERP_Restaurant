const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { foldRelations } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');

// Replaces the two `.populate(...)` calls the Mongoose version made: the
// frontend reads `row.user_id.name` and `row.menu_item_id.name`, so the related
// rows keep their original field names.
const REVIEW_INCLUDE = {
  user:     { select: { id: true, name: true, avatar_url: true } },
  menuItem: { select: { id: true, name: true, category: true } },
};
const REVIEW_RELATIONS = { user_id: 'user', menu_item_id: 'menuItem' };
const STAFF_ROLES = ['owner', 'manager'];

// GET /api/reviews
router.get('/', async (req, res, next) => {
  try {
    const { featured, menu_item_id } = req.query;
    const where = {};
    if (featured === 'true') where.is_featured = true;
    if (menu_item_id) where.menu_item_id = String(menu_item_id);
    const reviews = await prisma.review.findMany({
      where,
      include: REVIEW_INCLUDE,
      orderBy: { created_at: 'desc' },
    });
    res.json({ success: true, count: reviews.length, data: foldRelations(reviews, REVIEW_RELATIONS) });
  } catch (err) { next(err); }
});

// POST /api/reviews
router.post('/', protect, async (req, res, next) => {
  try {
    // Mongoose enforced required/min/max; Prisma would only fail on the NOT NULL.
    const rating = Number(req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return res.status(400).json({ success: false, message: 'Rating must be a whole number between 1 and 5' });
    }
    const menuItemId = req.body.menu_item_id ? String(req.body.menu_item_id) : null;

    // Prisma rejects unknown keys where Mongoose silently dropped them, so the
    // schema fields are picked explicitly instead of spreading req.body.
    const data = {
      user_id: req.user.id,
      menu_item_id: menuItemId,
      order_id: req.body.order_id ? String(req.body.order_id) : null,
      rating,
      review_text: req.body.review_text ?? null,
      reviewer_name: req.body.reviewer_name || req.user.name,
      reviewer_role: req.body.reviewer_role ?? null,
      // Mongoose accepted is_featured from the body; featuring is a staff action,
      // so a customer-supplied value is ignored rather than honoured.
      is_featured: STAFF_ROLES.includes(req.user.role) ? Boolean(req.body.is_featured) : false,
    };
    const review = await prisma.review.create({ data, include: REVIEW_INCLUDE });

    // Update menu item rating average
    if (menuItemId) {
      const { _avg } = await prisma.review.aggregate({
        where: { menu_item_id: menuItemId },
        _avg: { rating: true },
      });
      // updateMany rather than update: a review can point at a menu item that has
      // since been deleted, and the old findByIdAndUpdate silently did nothing.
      await prisma.menuItem.updateMany({
        where: { id: menuItemId },
        data: { rating: +(_avg.rating || 0).toFixed(1) },
      });
    }

    res.status(201).json({ success: true, data: foldRelations(review, REVIEW_RELATIONS) });
  } catch (err) { next(err); }
});

// PATCH /api/reviews/:id/featured
router.patch('/:id/featured', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const existing = await prisma.review.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Review not found' });
    const review = await prisma.review.update({
      where: { id: existing.id },
      data: { is_featured: !existing.is_featured },
      include: REVIEW_INCLUDE,
    });
    res.json({ success: true, data: foldRelations(review, REVIEW_RELATIONS) });
  } catch (err) { next(err); }
});

// DELETE /api/reviews/:id
router.delete('/:id', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    // deleteMany keeps findByIdAndDelete's silent success on an unknown id.
    await prisma.review.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Review removed' });
  } catch (err) { next(err); }
});

module.exports = router;
