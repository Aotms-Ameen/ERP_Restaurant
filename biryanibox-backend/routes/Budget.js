const express = require('express');
const router  = express.Router();
// Phase 6.3 Batch C: budget entries are Postgres rows. populate('created_by')
// became include + foldRelations, and insertMany({ordered:false}) is createMany.
const prisma = require('../config/prisma');
const { withId, withIds, foldRelations } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');

const CREATOR_CARD = { select: { id: true, name: true, role: true } };
const SOURCE_RELATIONS = { created_by: 'createdBy' };
const isNotFound = (err) => err && err.code === 'P2025';

// Mongoose dropped unknown keys and cast values; Prisma needs both done by hand.
const FIELDS = ['title', 'amount', 'category', 'entry_type', 'period', 'date', 'notes'];
const toEntryData = (body, { withOwner } = {}) => {
  const data = {};
  for (const field of FIELDS) {
    if (body[field] === undefined) continue;
    if (field === 'amount') data[field] = Number(body[field]) || 0;
    else if (field === 'date') data[field] = body[field] ? new Date(body[field]) : new Date();
    else data[field] = body[field];
  }
  if (withOwner) data.created_by = withOwner;
  return data;
};
const dateRange = (from, to) => {
  if (!from && !to) return undefined;
  return { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) };
};

// GET /api/budget — list all entries (owner/manager)
router.get('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { period, entry_type, from, to } = req.query;
    const where = {};
    if (period)     where.period     = period;
    if (entry_type) where.entry_type = entry_type;
    const range = dateRange(from, to);
    if (range) where.date = range;

    const entries = await prisma.budgetEntry.findMany({
      where,
      include: { createdBy: CREATOR_CARD },
      orderBy: { date: 'desc' },
    });
    const rows = withIds(entries.map(e => foldRelations(e, SOURCE_RELATIONS)));
    res.json({ success: true, count: rows.length, data: rows });
  } catch (err) { next(err); }
});

// GET /api/budget/summary — totals for finance center
router.get('/summary', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const { from, to } = req.query;
    const range = dateRange(from, to);
    const entries = await prisma.budgetEntry.findMany({
      where: range ? { date: range } : {},
    });
    const totalExpenses = entries.filter(e => e.entry_type === 'expense').reduce((s, e) => s + e.amount, 0);
    const totalIncome   = entries.filter(e => e.entry_type === 'income').reduce((s, e) => s + e.amount, 0);
    res.json({ success: true, data: { totalExpenses, totalIncome, entries: withIds(entries) } });
  } catch (err) { next(err); }
});

// POST /api/budget — create a new entry
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const entry = await prisma.budgetEntry.create({
      data: toEntryData(req.body, { withOwner: req.user.id }),
    });
    res.status(201).json({ success: true, data: withId(entry) });
  } catch (err) { next(err); }
});

// PUT /api/budget/:id
router.put('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    // findByIdAndUpdate() returned null for a missing id; update() throws P2025.
    let entry;
    try {
      entry = await prisma.budgetEntry.update({
        where: { id: req.params.id },
        data: toEntryData(req.body),
      });
    } catch (err) {
      if (isNotFound(err)) return res.status(404).json({ success: false, message: 'Entry not found' });
      throw err;
    }
    res.json({ success: true, data: withId(entry) });
  } catch (err) { next(err); }
});

// DELETE /api/budget/:id
router.delete('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    // findByIdAndDelete() never threw on a missing id, so deleteMany keeps that contract.
    await prisma.budgetEntry.deleteMany({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Budget entry deleted' });
  } catch (err) { next(err); }
});


// POST /api/budget/bulk — import multiple entries (from Excel upload)
// Accepts JSON array: [{ title, amount, entry_type, category, date, notes, period }]
router.post('/bulk', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const rows = req.body.rows;
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ success: false, message: 'No rows provided' });
    }

    const VALID_TYPES     = ['expense', 'income'];
    const VALID_CATS      = ['rent','salary','utilities','supplies','marketing','maintenance','equipment','other'];
    const VALID_PERIODS   = ['daily','weekly','monthly','yearly','one-time'];

    const toInsert = [];
    const errors   = [];

    rows.forEach((row, i) => {
      const rowNum = i + 2; // Excel rows start at 2 (row 1 is header)
      const title      = String(row.title || row.Title || row.TITLE || '').trim();
      const amount     = parseFloat(row.amount || row.Amount || row.AMOUNT || 0);
      const entry_type = String(row.entry_type || row['Entry Type'] || row.type || 'expense').toLowerCase().trim();
      const category   = String(row.category || row.Category || 'other').toLowerCase().trim();
      const period     = String(row.period || row.Period || 'one-time').toLowerCase().trim();
      const date       = row.date || row.Date || new Date().toISOString();
      const notes      = String(row.notes || row.Notes || '').trim();

      if (!title)                           { errors.push(`Row ${rowNum}: Title is required`); return; }
      if (!amount || amount <= 0)           { errors.push(`Row ${rowNum}: Amount must be > 0`); return; }
      if (!VALID_TYPES.includes(entry_type)){ errors.push(`Row ${rowNum}: entry_type must be 'expense' or 'income'`); return; }

      toInsert.push({
        title,
        amount,
        entry_type,
        category:   VALID_CATS.includes(category)    ? category   : 'other',
        period:     VALID_PERIODS.includes(period)    ? period     : 'one-time',
        date:       new Date(date),
        notes,
        created_by: req.user.id,
      });
    });

    if (errors.length > 0 && toInsert.length === 0) {
      return res.status(400).json({ success: false, message: 'All rows have errors', errors });
    }

    // insertMany({ordered:false}) inserted every valid row independently; createMany
    // with skipDuplicates does the same and returns the row count directly.
    const { count } = await prisma.budgetEntry.createMany({ data: toInsert, skipDuplicates: true });
    res.status(201).json({
      success: true,
      imported: count,
      skipped:  rows.length - toInsert.length,
      errors:   errors.length > 0 ? errors : undefined,
      message:  `Successfully imported ${count} entries${errors.length > 0 ? ` (${errors.length} rows skipped)` : ''}`,
    });
  } catch (err) { next(err); }
});

module.exports = router;