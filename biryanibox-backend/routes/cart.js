const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withId, foldRelations } = require('../utils/serialize');
const { protect } = require('../middleware/auth');

// Mirrors `.populate('menu_item_id', 'name price image_url category is_available')`.
// Mongoose always included `_id` alongside an explicit projection, and withId()
// re-adds it here.
const MENU_SUMMARY = {
  id: true,
  name: true,
  price: true,
  image_url: true,
  category: true,
  is_available: true,
};

const CART_RELATIONS = { menu_item_id: 'menuItem' };

// Prisma has no implicit trims/casts, so validate the one numeric input by hand.
const parseQuantity = (value) => {
  const quantity = Number(value);
  return Number.isFinite(quantity) ? quantity : null;
};

// GET /api/cart
router.get('/', protect, async (req, res, next) => {
  try {
    const rows = await prisma.cartItem.findMany({
      where: { user_id: req.user.id },
      include: { menuItem: { select: MENU_SUMMARY } },
    });
    const items = foldRelations(rows, CART_RELATIONS);
    const total = items.reduce((sum, i) => sum + (i.menu_item_id?.price || 0) * i.quantity, 0);
    res.json({ success: true, data: items, total: +total.toFixed(2) });
  } catch (err) { next(err); }
});

// POST /api/cart/items
router.post('/items', protect, async (req, res, next) => {
  try {
    const { menu_item_id, quantity } = req.body;
    const qty = quantity === undefined ? 1 : parseQuantity(quantity);
    if (qty === null || qty < 1) {
      return res.status(400).json({ success: false, message: 'quantity must be a positive number' });
    }

    const menuItem = await prisma.menuItem.findUnique({ where: { id: String(menu_item_id || '') } });
    if (!menuItem) return res.status(404).json({ success: false, message: 'Menu item not found' });
    if (!menuItem.is_available) return res.status(400).json({ success: false, message: 'Item not available' });

    // The (user_id, menu_item_id) pair is unique, so look it up by that key.
    const key = { user_id_menu_item_id: { user_id: req.user.id, menu_item_id: menuItem.id } };

    const existing = await prisma.cartItem.findUnique({ where: key });
    if (existing) {
      const item = await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: { increment: qty } },
      });
      return res.json({ success: true, data: withId(item) });
    }

    const item = await prisma.cartItem.create({
      data: { user_id: req.user.id, menu_item_id: menuItem.id, quantity: qty },
    });
    res.status(201).json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// PUT /api/cart/items/:menuItemId
router.put('/items/:menuItemId', protect, async (req, res, next) => {
  try {
    const quantity = parseQuantity(req.body.quantity);
    if (quantity === null) {
      return res.status(400).json({ success: false, message: 'quantity must be a number' });
    }

    const where = { user_id: req.user.id, menu_item_id: req.params.menuItemId };

    if (quantity < 1) {
      await prisma.cartItem.deleteMany({ where });
      return res.json({ success: true, message: 'Item removed' });
    }

    // updateMany instead of update: the row is identified by the (user, item)
    // pair, not by its primary key.
    const { count } = await prisma.cartItem.updateMany({ where, data: { quantity } });
    if (!count) return res.status(404).json({ success: false, message: 'Cart item not found' });

    const item = await prisma.cartItem.findFirst({ where });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// DELETE /api/cart/items/:menuItemId
router.delete('/items/:menuItemId', protect, async (req, res, next) => {
  try {
    await prisma.cartItem.deleteMany({
      where: { user_id: req.user.id, menu_item_id: req.params.menuItemId },
    });
    res.json({ success: true, message: 'Item removed from cart' });
  } catch (err) { next(err); }
});

// DELETE /api/cart
router.delete('/', protect, async (req, res, next) => {
  try {
    await prisma.cartItem.deleteMany({ where: { user_id: req.user.id } });
    res.json({ success: true, message: 'Cart cleared' });
  } catch (err) { next(err); }
});

module.exports = router;
