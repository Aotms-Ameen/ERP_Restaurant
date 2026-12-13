const express = require('express');
const router = express.Router();
// Phase 6.3 Batch C: ContactMessage is a Postgres row now. User already was.
// The public POST accepts a raw browser payload, so fields are picked explicitly —
// Prisma throws on unknown keys where Mongoose silently dropped them.
const prisma = require('../config/prisma');
const { withId, withIds } = require('../utils/serialize');
const { notifyMany } = require('../utils/notify');
const { protect, authorize } = require('../middleware/auth');

const isNotFound = (err) => err && err.code === 'P2025';

// POST /api/contact
router.post('/', async (req, res, next) => {
  try {
    const { name, email, date_requested, guest_count, message, status } = req.body;
    if (!name || !email)
      return res.status(400).json({ success: false, message: 'name and email are required' });

    // Mongoose cast these string inputs for us; Prisma needs the real types.
    const requested = date_requested ? new Date(date_requested) : null;
    const guests = guest_count === undefined || guest_count === null || guest_count === ''
      ? null
      : Number(guest_count);

    const msg = await prisma.contactMessage.create({
      data: {
        name,
        email,
        date_requested: requested && !Number.isNaN(requested.getTime()) ? requested : null,
        guest_count: Number.isFinite(guests) ? Math.trunc(guests) : null,
        message: message ?? null,
        status: status || 'new',
      },
    });

    // Alert owners/managers in-app — there is no dedicated inbox screen yet,
    // so the notification bell is how staff learn about a new enquiry.
    const staff = await prisma.user.findMany({
      where: { role: { in: ['owner', 'manager'] }, is_active: true },
      select: { id: true },
    });
    if (staff.length) {
      await notifyMany(staff.map(u => ({
        user_id: u.id,
        type: 'contact',
        title: '✉️ New Contact Message',
        message: `${msg.name} (${msg.email})${msg.guest_count ? ` — ${msg.guest_count} guests` : ''}: ${(msg.message || '').slice(0, 140)}`,
      })));
    }

    res.status(201).json({ success: true, data: withId(msg), message: 'Message received! We will contact you shortly.' });
  } catch (err) { next(err); }
});

// GET /api/contact
router.get('/', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const msgs = await prisma.contactMessage.findMany({
      where: status ? { status } : {},
      orderBy: { created_at: 'desc' },
    });
    res.json({ success: true, count: msgs.length, data: withIds(msgs) });
  } catch (err) { next(err); }
});

// PATCH /api/contact/:id/status
router.patch('/:id/status', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    // findByIdAndUpdate() resolved to null when the id was gone; update() throws P2025.
    let msg;
    try {
      msg = await prisma.contactMessage.update({
        where: { id: req.params.id },
        data: { status: req.body.status },
      });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Message not found' });
      throw err;
    }
    res.json({ success: true, data: withId(msg) });
  } catch (err) { next(err); }
});

// DELETE /api/contact/:id
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    // findByIdAndDelete() never threw on a missing id, so deleteMany keeps that contract.
    await prisma.contactMessage.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Message deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
