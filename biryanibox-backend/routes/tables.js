const express = require('express');
const crypto  = require('crypto');
const router  = express.Router();
const prisma = require('../config/prisma');
const { withIds, foldRelations } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');
const { tableNumberOf, findActiveTableOrder } = require('../utils/tableSession');

// Phase 6: restaurant_tables lives in Postgres. User was already there, so the
// waiter validation and populate() fallbacks below had been crossing databases.
const WAITER_RELATION = { waiter_id: 'waiter' };
const WAITER_FIELDS = { select: { id: true, name: true, email: true, phone: true } };

// Prisma throws P2025 where findByIdAndUpdate answered null.
const isNotFound = (err) => err && err.code === 'P2025';

// ── Table QR tokens ────────────────────────────────────────────────────────
// A printed card points at /?table=N&qr=<token>. Staff mint the token from the
// dashboard; a scanned token that is unknown or past its expiry cannot place a
// guest order. Tables without a minted token keep working through the legacy
// ?table=N link, so cards already on the tables do not stop working overnight.
const QR_TOKEN_TTL_HOURS     = 12;
const QR_TOKEN_MAX_TTL_HOURS = 24 * 30;

const mintQrToken  = () => crypto.randomBytes(18).toString('base64url');
const qrExpiryFor  = (hours) => new Date(Date.now() + hours * 3600 * 1000);
const isQrExpired  = (table) =>
  !table?.qr_token_expires_at || new Date(table.qr_token_expires_at).getTime() <= Date.now();

// Tokens are staff-only — never ship them inside a normal table payload.
const withoutQrToken = ({ qr_token, qr_token_expires_at, ...rest }) => rest;

const withQrMeta = (table) => ({
  table_id:            table.id,
  table_number:        table.table_number,
  label:               table.label,
  qr_token:            table.qr_token || null,
  qr_token_expires_at: table.qr_token_expires_at || null,
  expired:             table.qr_token ? isQrExpired(table) : null,
});

// ── Seed 9 tables on startup ───────────────────────────────────────────────
// Zone map:
//   Waiter 1 → Tables 1, 2, 3   (regular)
//   Waiter 2 → Tables 4, 5, 6   (regular)
//   Waiter 3 → Tables 7, 8, 9   (regular/vip)
//   Waiter 4 → no tables (delivery/pickup orders only)
async function seedTables() {
  try {
    const count = await prisma.restaurantTable.count({ where: { is_active: true } });
    if (count >= 9) {
      console.log('[Tables] Tables already exist — skipping seed (waiter assignments preserved)');
      return;
    }
    // Only seed from scratch if tables don't exist
    // Run utils/seed.js to fully reset with waiter zone assignments
    const tables = [
      { table_number: 1, label: 'Table 1', capacity: 4,  type: 'regular', status: 'available', is_active: true },
      { table_number: 2, label: 'Table 2', capacity: 4,  type: 'regular', status: 'available', is_active: true },
      { table_number: 3, label: 'Table 3', capacity: 6,  type: 'regular', status: 'available', is_active: true },
      { table_number: 4, label: 'Table 4', capacity: 6,  type: 'regular', status: 'available', is_active: true },
      { table_number: 5, label: 'Table 5', capacity: 8,  type: 'regular', status: 'available', is_active: true },
      { table_number: 6, label: 'Table 6', capacity: 8,  type: 'regular', status: 'available', is_active: true },
      { table_number: 7, label: 'Table 7', capacity: 10, type: 'vip',     status: 'available', is_active: true },
      { table_number: 8, label: 'Table 8', capacity: 12, type: 'vip',     status: 'available', is_active: true },
      { table_number: 9, label: 'Table 9', capacity: 8,  type: 'vip',     status: 'available', is_active: true },
    ];
    await prisma.restaurantTable.createMany({ data: tables, skipDuplicates: true });
    console.log('[Tables] 9 tables seeded: Tables 1-9');
    console.log('[Tables] NOTE: Run utils/seed.js to assign waiters to their zones');
  } catch (err) {
    console.error('[Tables] Seed error:', err.message);
  }
}
seedTables();

// ── GET /api/tables  — all tables with waiter ─────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const tables = await prisma.restaurantTable.findMany({
      where: { is_active: true },
      include: { waiter: WAITER_FIELDS },
      orderBy: { table_number: 'asc' },
    });
    const data = foldRelations(tables, WAITER_RELATION).map(withoutQrToken);
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
});

// ── GET /api/tables/qr-tokens — staff view of every table token ────────────
router.get('/qr-tokens', protect, authorize('owner', 'manager', 'waiter'), async (req, res, next) => {
  try {
    const tables = await prisma.restaurantTable.findMany({
      where: { is_active: true },
      select: { id: true, table_number: true, label: true, qr_token: true, qr_token_expires_at: true },
      orderBy: { table_number: 'asc' },
    });
    res.json({ success: true, count: tables.length, data: tables.map(withQrMeta) });
  } catch (err) { next(err); }
});

// ── GET /api/tables/qr/:token — public check of a scanned QR token ─────────
router.get('/qr/:token', async (req, res, next) => {
  try {
    const token = String(req.params.token || '').trim();
    if (!token) return res.status(400).json({ success: false, message: 'A table token is required' });

    const table = await prisma.restaurantTable.findFirst({
      where: { qr_token: token, is_active: true },
      select: {
        table_number: true, label: true, capacity: true, type: true, status: true,
        qr_token_expires_at: true,
      },
    });
    if (!table) {
      return res.status(404).json({
        success: false,
        code: 'TABLE_TOKEN_INVALID',
        message: 'This table QR code is not recognised — please ask our staff for a fresh one.',
      });
    }
    if (isQrExpired(table)) {
      return res.status(410).json({
        success: false,
        code: 'TABLE_TOKEN_EXPIRED',
        message: 'This table QR code has expired — please ask our staff for a fresh one.',
        data: { table_number: table.table_number, qr_token_expires_at: table.qr_token_expires_at },
      });
    }

    // A table with an open, unpaid bill cannot start a second order. The only
    // exception is the "Add Items" link, which names the running ticket in
    // add_order_id and is meant to merge into that same bill.
    const addOrderId = String(req.query.add_order_id || '').trim();
    const activeOrder = await findActiveTableOrder(table.table_number);
    if (activeOrder && activeOrder.id !== addOrderId) {
      return res.status(409).json({
        success: false,
        code: 'TABLE_ORDER_IN_PROGRESS',
        message: `Table ${table.table_number} already has an order in progress${activeOrder.order_number ? ` (#${activeOrder.order_number})` : ''}. This QR code can be used for a new order only after the current bill is paid.`,
        data: {
          table_number: table.table_number,
          label: table.label,
          status: 'occupied',
          order_number: activeOrder.order_number || null,
          order_status: activeOrder.status,
        },
      });
    }

    res.json({
      success: true,
      data: {
        table_number: table.table_number,
        label:        table.label,
        capacity:     table.capacity,
        type:         table.type,
        status:       activeOrder ? 'occupied' : table.status,
        qr_token_expires_at: table.qr_token_expires_at,
        expires_in_seconds: Math.max(0, Math.round((new Date(table.qr_token_expires_at).getTime() - Date.now()) / 1000)),
      },
    });
  } catch (err) { next(err); }
});

// ── GET /api/tables/occupancy/:table — public: is this table mid-order? ────
// The token check above only covers QR cards carrying a token. The plain
// /?table=N link (and the "Back to menu" button) needs the same answer so a
// table with an open, unpaid bill can never start a second order either.
// ?add_order_id=<orderId> lets the "Add Items" flow point at the running
// ticket and stay open so additions merge into that same bill.
router.get('/occupancy/:table', async (req, res, next) => {
  try {
    const tableParam = String(req.params.table || '').trim();
    const n = tableNumberOf(tableParam);
    if (n == null) {
      return res.json({ success: true, data: { table_number: null, occupied: false, message: '' } });
    }
    const addOrderId = String(req.query.add_order_id || '').trim();
    const activeOrder = await findActiveTableOrder(tableParam);
    const occupied = !!activeOrder && activeOrder.id !== addOrderId;
    res.json({
      success: true,
      data: {
        table_number: n,
        occupied,
        order_number: occupied ? (activeOrder.order_number || null) : null,
        order_status: occupied ? activeOrder.status : null,
        message: occupied
          ? `Table ${n} already has an order in progress${activeOrder.order_number ? ` (#${activeOrder.order_number})` : ''}. This table can be ordered from again only after the current bill is paid.`
          : '',
      },
    });
  } catch (err) { next(err); }
});

// ── POST /api/tables/:id/qr-token — mint (or rotate) a table token ─────────
router.post('/:id/qr-token', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const requested = Number(req.body?.ttl_hours);
    const hours = Number.isFinite(requested) && requested > 0
      ? Math.min(QR_TOKEN_MAX_TTL_HOURS, Math.round(requested))
      : QR_TOKEN_TTL_HOURS;

    const table = await prisma.restaurantTable.update({
      where: { id: req.params.id },
      data: { qr_token: mintQrToken(), qr_token_expires_at: qrExpiryFor(hours) },
      select: { id: true, table_number: true, label: true, qr_token: true, qr_token_expires_at: true },
    });
    res.json({ success: true, data: { ...withQrMeta(table), ttl_hours: hours } });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Table not found' });
    next(err);
  }
});

// ── DELETE /api/tables/:id/qr-token — revoke a table token ─────────────────
router.delete('/:id/qr-token', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    await prisma.restaurantTable.update({
      where: { id: req.params.id },
      data: { qr_token: null, qr_token_expires_at: null },
    });
    res.json({ success: true, message: 'Table QR token revoked' });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Table not found' });
    next(err);
  }
});

// ── GET /api/tables/available ──────────────────────────────────────────────
router.get('/available', async (req, res, next) => {
  try {
    const tables = await prisma.restaurantTable.findMany({
      where: { is_active: true, status: 'available' },
      include: { waiter: { select: { id: true, name: true } } },
      orderBy: { table_number: 'asc' },
    });
    const data = foldRelations(tables, WAITER_RELATION).map(withoutQrToken);
    res.json({ success: true, count: data.length, data });
  } catch (err) { next(err); }
});

// ── GET /api/tables/my-tables  — waiter's own tables ─────────────────────
router.get('/my-tables', protect, authorize('waiter'), async (req, res, next) => {
  try {
    const tables = await prisma.restaurantTable.findMany({
      where: { waiter_id: req.user.id, is_active: true },
      orderBy: { table_number: 'asc' },
    });
    res.json({ success: true, data: withIds(tables).map(withoutQrToken) });
  } catch (err) { next(err); }
});

// ── GET /api/tables/waiter-zone/:waiterId  — zone info for a waiter ────
router.get('/waiter-zone/:waiterId', protect, async (req, res, next) => {
  try {
    const tables = await prisma.restaurantTable.findMany({
      where: { waiter_id: req.params.waiterId, is_active: true },
      orderBy: { table_number: 'asc' },
    });
    const data = withIds(tables).map(withoutQrToken);
    const isDeliveryWaiter = data.length === 0;
    res.json({
      success: true,
      data: {
        tables: data,
        tableNumbers: data.map(t => t.table_number),
        isDeliveryWaiter,
        zoneLabel: isDeliveryWaiter
          ? 'Delivery & Pickup'
          : data.map(t => t.label).join(', '),
      }
    });
  } catch (err) { next(err); }
});

// ── POST /api/tables  — create a new table (owner/manager only) ───────────
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { label, capacity, type, waiter_id } = req.body;

    if (!label || !label.trim()) {
      return res.status(400).json({ success: false, message: 'Table label is required' });
    }

    // Check for duplicate label
    const existingLabel = await prisma.restaurantTable.findFirst({ where: { label: label.trim() } });
    if (existingLabel) {
      return res.status(400).json({ success: false, message: `A table with label "${label.trim()}" already exists` });
    }

    // Auto-assign next table_number
    const last = await prisma.restaurantTable.findFirst({ orderBy: { table_number: 'desc' } });
    const nextNumber = last ? last.table_number + 1 : 1;

    // Validate waiter if provided
    if (waiter_id) {
      const waiter = await prisma.user.findFirst({ where: { id: waiter_id, role: 'waiter' }, select: { id: true } });
      if (!waiter) return res.status(400).json({ success: false, message: 'User is not a waiter' });
    }

    const table = await prisma.restaurantTable.create({
      data: {
        table_number: nextNumber,
        label: label.trim(),
        capacity: capacity || 4,
        type: type || 'regular',
        status: 'available',
        waiter_id: waiter_id || null,
        is_active: true,
      },
    });

    const populated = await prisma.restaurantTable.findUnique({
      where: { id: table.id },
      include: { waiter: { select: { id: true, name: true, email: true } } },
    });
    res.status(201).json({ success: true, data: withoutQrToken(foldRelations(populated, WAITER_RELATION)) });
  } catch (err) { next(err); }
});

// ── PATCH /api/tables/:id/status ──────────────────────────────────────────
router.patch('/:id/status', protect, async (req, res, next) => {
  try {
    const table = await prisma.restaurantTable.findUnique({ where: { id: req.params.id } });
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });

    // Waiters can only update their own tables
    if (req.user.role === 'waiter') {
      if (!table.waiter_id || table.waiter_id !== req.user.id) {
        return res.status(403).json({ success: false, message: 'You can only update your assigned tables' });
      }
    }

    const updated = await prisma.restaurantTable.update({
      where: { id: req.params.id },
      data: { status: req.body.status },
    });
    res.json({ success: true, data: withoutQrToken(withIds(updated)) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Table not found' });
    next(err);
  }
});

// ── PATCH /api/tables/:id/assign-waiter ──────────────────────────────────
router.patch('/:id/assign-waiter', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { waiter_id } = req.body;
    if (waiter_id) {
      const waiter = await prisma.user.findFirst({ where: { id: waiter_id, role: 'waiter' }, select: { id: true } });
      if (!waiter) return res.status(400).json({ success: false, message: 'User is not a waiter' });
    }
    const table = await prisma.restaurantTable.update({
      where: { id: req.params.id },
      data: { waiter_id: waiter_id || null },
      include: { waiter: { select: { id: true, name: true, email: true } } },
    });
    res.json({ success: true, data: foldRelations(table, WAITER_RELATION) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Table not found' });
    next(err);
  }
});

// ── POST /api/tables/assign-waiters-bulk ─────────────────────────────────
// Supports zone-bulk assignment:
//   { zone: 1, waiter_id: "<id>" }  → assigns tables 1-3
//   { zone: 2, waiter_id: "<id>" }  → assigns tables 4-6
//   { zone: 3, waiter_id: "<id>" }  → assigns tables 7-9
// OR traditional { assignments: [{ table_number, waiter_id }] }
router.post('/assign-waiters-bulk', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { assignments, zone, waiter_id } = req.body;

    // Zone shortcut
    if (zone !== undefined && waiter_id !== undefined) {
      const zoneMap = {
        1: [1, 2, 3],
        2: [4, 5, 6],
        3: [7, 8, 9],
      };
      const tableNums = zoneMap[zone];
      if (!tableNums) return res.status(400).json({ success: false, message: 'Zone must be 1, 2, or 3' });
      if (waiter_id) {
        const waiter = await prisma.user.findFirst({ where: { id: waiter_id, role: 'waiter' }, select: { id: true } });
        if (!waiter) return res.status(400).json({ success: false, message: 'User is not a waiter' });
      }
      const results = [];
      for (const num of tableNums) {
        try {
          const t = await prisma.restaurantTable.update({
            where: { table_number: num },
            data: { waiter_id: waiter_id || null },
            include: { waiter: { select: { id: true, name: true, email: true } } },
          });
          results.push(foldRelations(t, WAITER_RELATION));
        } catch (err) {
          if (!isNotFound(err)) throw err; // a missing table number is skipped, as before
        }
      }
      return res.json({ success: true, data: results });
    }

    // Traditional assignments array
    if (!Array.isArray(assignments))
      return res.status(400).json({ success: false, message: 'assignments array required' });
    const results = [];
    for (const a of assignments) {
      try {
        const t = await prisma.restaurantTable.update({
          where: { table_number: a.table_number },
          data: { waiter_id: a.waiter_id || null },
          include: { waiter: { select: { id: true, name: true, email: true } } },
        });
        results.push(foldRelations(t, WAITER_RELATION));
      } catch (err) {
        if (!isNotFound(err)) throw err;
      }
    }
    res.json({ success: true, data: results });
  } catch (err) { next(err); }
});

// ── PATCH /api/tables/:id/assign-waiter-tables ───────────────────────────
// Assign/unassign multiple tables to/from a waiter at once
// Body: { table_ids: [id1, id2, ...], waiter_id: "<id>" | null }
router.patch('/assign-waiter-tables', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { table_ids, waiter_id } = req.body;
    if (!Array.isArray(table_ids)) {
      return res.status(400).json({ success: false, message: 'table_ids array required' });
    }
    if (waiter_id) {
      const waiter = await prisma.user.findFirst({ where: { id: waiter_id, role: 'waiter' }, select: { id: true } });
      if (!waiter) return res.status(400).json({ success: false, message: 'User is not a waiter' });
    }
    const results = [];
    for (const id of table_ids) {
      try {
        const t = await prisma.restaurantTable.update({
          where: { id },
          data: { waiter_id: waiter_id || null },
          include: { waiter: { select: { id: true, name: true, email: true } } },
        });
        results.push(foldRelations(t, WAITER_RELATION));
      } catch (err) {
        if (!isNotFound(err)) throw err;
      }
    }
    res.json({ success: true, data: results });
  } catch (err) { next(err); }
});

// ── PUT /api/tables/:id  — edit a table (owner/manager only) ──────────────
router.put('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { label, capacity, type, waiter_id } = req.body;
    const table = await prisma.restaurantTable.findUnique({ where: { id: req.params.id } });
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });

    const data = {};

    if (label !== undefined) {
      const trimmed = String(label).trim();
      if (!trimmed) return res.status(400).json({ success: false, message: 'Table label is required' });
      const clash = await prisma.restaurantTable.findFirst({
        where: { label: trimmed, id: { not: table.id } },
      });
      if (clash) return res.status(400).json({ success: false, message: `A table with label "${trimmed}" already exists` });
      data.label = trimmed;
    }

    if (capacity !== undefined) data.capacity = Number(capacity) || table.capacity;
    if (type) data.type = type;

    if (waiter_id !== undefined) {
      if (waiter_id) {
        const waiter = await prisma.user.findFirst({ where: { id: waiter_id, role: 'waiter' }, select: { id: true } });
        if (!waiter) return res.status(400).json({ success: false, message: 'User is not a waiter' });
        data.waiter_id = waiter_id;
      } else {
        data.waiter_id = null;
      }
    }

    const updated = await prisma.restaurantTable.update({
      where: { id: table.id },
      data,
      include: { waiter: { select: { id: true, name: true, email: true } } },
    });
    res.json({ success: true, data: foldRelations(updated, WAITER_RELATION) });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Table not found' });
    next(err);
  }
});

// ── DELETE /api/tables/:id ─────────────────────────────────────────────────
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    const table = await prisma.restaurantTable.update({
      where: { id: req.params.id },
      data: { is_active: false },
    });
    if (!table) return res.status(404).json({ success: false, message: 'Table not found' });
    res.json({ success: true, message: 'Table deactivated' });
  } catch (err) {
    if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Table not found' });
    next(err);
  }
});

module.exports = router;
