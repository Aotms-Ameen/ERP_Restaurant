const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withId, withIds } = require('../utils/serialize');
const { protect } = require('../middleware/auth');

// Prisma rejects unknown keys and does not cast, so writes are whitelisted.
const ADDRESS_FIELDS = ['label', 'street', 'city', 'state', 'pincode', 'type', 'is_default'];

const pickAddressFields = (body = {}) => {
  const data = {};
  for (const field of ADDRESS_FIELDS) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  if (data.is_default !== undefined) data.is_default = Boolean(data.is_default);
  return data;
};

// Ports the old Mongoose Address schema pre-save hook: address_line is denormalised from
// the structured fields, falling back to the client value then 'N/A'.
const buildLine = (body) => {
  const parts = [body.street, body.city, body.state, body.pincode].filter(Boolean);
  return parts.length ? parts.join(', ') : (body.address_line || 'N/A');
};

// GET /api/addresses
router.get('/', protect, async (req, res, next) => {
  try {
    const items = await prisma.address.findMany({
      where: { user_id: req.user.id },
      orderBy: { is_default: 'desc' },
    });
    res.json({ success: true, data: withIds(items) });
  } catch (err) { next(err); }
});

// POST /api/addresses
router.post('/', protect, async (req, res, next) => {
  try {
    const data = pickAddressFields(req.body);
    if (data.is_default) {
      await prisma.address.updateMany({
        where: { user_id: req.user.id },
        data: { is_default: false },
      });
    }
    const item = await prisma.address.create({
      data: {
        ...data,
        user_id: req.user.id,
        address_line: buildLine(req.body),
      },
    });
    res.status(201).json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// PUT /api/addresses/:id
router.put('/:id', protect, async (req, res, next) => {
  try {
    const where = { id: req.params.id, user_id: req.user.id };
    const { count } = await prisma.address.updateMany({
      where,
      data: { ...pickAddressFields(req.body), address_line: buildLine(req.body) },
    });
    if (!count) return res.status(404).json({ success: false, message: 'Address not found' });

    const item = await prisma.address.findFirst({ where });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// PATCH /api/addresses/:id/default
router.patch('/:id/default', protect, async (req, res, next) => {
  try {
    await prisma.address.updateMany({
      where: { user_id: req.user.id },
      data: { is_default: false },
    });
    const where = { id: req.params.id, user_id: req.user.id };
    const { count } = await prisma.address.updateMany({ where, data: { is_default: true } });
    if (!count) return res.status(404).json({ success: false, message: 'Address not found' });

    const item = await prisma.address.findFirst({ where });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// DELETE /api/addresses/:id
router.delete('/:id', protect, async (req, res, next) => {
  try {
    // deleteMany + count check keeps the row scoped to its owner; `delete` would
    // only match on the primary key.
    const { count } = await prisma.address.deleteMany({
      where: { id: req.params.id, user_id: req.user.id },
    });
    if (!count) return res.status(404).json({ success: false, message: 'Address not found' });
    res.json({ success: true, message: 'Address removed' });
  } catch (err) { next(err); }
});

module.exports = router;
