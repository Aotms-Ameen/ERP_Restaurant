const express = require('express');
const router = express.Router();
const multer = require('multer');
const csv = require('csv-parser');
const fs = require('fs');
const prisma = require('../config/prisma');
const { withId, withIds } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');

const upload = multer({ dest: 'uploads/' });

// Prisma rejects unknown keys and casts nothing, so request bodies are shaped
// explicitly. Mongoose silently ignored unknown fields; `reorder_lead_days` is
// dropped here for the same reason the old PUT stripped it.
const FIELDS = ['name', 'unit', 'stock', 'min_stock', 'unit_cost', 'category', 'supplier', 'notes'];
const DATE_FIELDS = ['date_added', 'expiry_date'];
const NUM_FIELDS = ['stock', 'min_stock', 'unit_cost'];

function pickIngredientFields(body = {}) {
  const data = {};
  for (const key of FIELDS) {
    if (body[key] === undefined) continue;
    data[key] = NUM_FIELDS.includes(key) ? Number(body[key]) || 0 : body[key];
  }
  for (const key of DATE_FIELDS) {
    if (body[key] === undefined) continue;
    data[key] = body[key] ? new Date(body[key]) : null;
  }
  return data;
}

const isMissingRecord = (err) => err.code === 'P2025';

// GET /api/ingredients/reorder-forecast
router.get('/reorder-forecast', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const ingredients = await prisma.ingredient.findMany();
    // Mongoose returned `...ing.toObject()`; Prisma rows are already plain objects.
    const forecast = ingredients.map((ing) => ({
      ...withId(ing),
      needsReorder: ing.stock < ing.min_stock,
    }));
    res.json({ success: true, data: forecast });
  } catch (err) { next(err); }
});

// GET /api/ingredients/export
router.get('/export', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const ingredients = await prisma.ingredient.findMany();
    const header = 'id,name,unit,stock,min_stock,unit_cost\n';
    const rows = ingredients.map((i) => `${i.id},${i.name},${i.unit},${i.stock},${i.min_stock},${i.unit_cost}`).join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=ingredients.csv');
    res.send(header + rows);
  } catch (err) { next(err); }
});

// GET /api/ingredients
router.get('/', protect, async (req, res, next) => {
  try {
    const ingredients = await prisma.ingredient.findMany({ orderBy: { name: 'asc' } });
    res.json({ success: true, count: ingredients.length, data: withIds(ingredients) });
  } catch (err) { next(err); }
});

// GET /api/ingredients/:id
router.get('/:id', protect, async (req, res, next) => {
  try {
    const ing = await prisma.ingredient.findUnique({ where: { id: req.params.id } });
    if (!ing) return res.status(404).json({ success: false, message: 'Ingredient not found' });
    res.json({ success: true, data: withId(ing) });
  } catch (err) { next(err); }
});

// POST /api/ingredients
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const ing = await prisma.ingredient.create({ data: pickIngredientFields(req.body) });
    res.status(201).json({ success: true, data: withId(ing) });
  } catch (err) { next(err); }
});

// PUT /api/ingredients/:id
router.put('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const ing = await prisma.ingredient.update({
      where: { id: req.params.id },
      data: pickIngredientFields(req.body),
    });
    res.json({ success: true, data: withId(ing) });
  } catch (err) {
    if (isMissingRecord(err)) return res.status(404).json({ success: false, message: 'Ingredient not found' });
    next(err);
  }
});

// PATCH /api/ingredients/:id/stock
router.patch('/:id/stock', protect, authorize('owner', 'manager', 'chef'), async (req, res, next) => {
  try {
    const ing = await prisma.ingredient.update({
      where: { id: req.params.id },
      data: { stock: Number(req.body.stock) || 0 },
    });
    res.json({ success: true, data: withId(ing) });
  } catch (err) {
    if (isMissingRecord(err)) return res.status(404).json({ success: false, message: 'Ingredient not found' });
    next(err);
  }
});

// DELETE /api/ingredients/:id
// MenuRecipe rows cascade, matching Mongo's "leave the recipe pointing at nothing"
// closely enough: a recipe line for a deleted ingredient has no meaning either way.
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    await prisma.ingredient.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Ingredient deleted' });
  } catch (err) {
    if (isMissingRecord(err)) return res.status(404).json({ success: false, message: 'Ingredient not found' });
    next(err);
  }
});

// POST /api/ingredients/import
router.post('/import', protect, authorize('owner', 'manager'), upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No CSV file uploaded' });
    const results = [];
    fs.createReadStream(req.file.path)
      .pipe(csv())
      .on('data', (data) => results.push(data))
      .on('error', next)
      .on('end', async () => {
        fs.unlinkSync(req.file.path);
        let imported = 0;
        for (const row of results) {
          const data = {
            name: row.name,
            unit: row.unit || 'kg',
            stock: Number(row.stock) || 0,
            min_stock: Number(row.min_stock) || 0,
            unit_cost: Number(row.unit_cost) || 0,
          };
          // Mongo upserted on a non-unique `name`. Prisma's upsert needs a unique
          // key, so resolve the existing row first and update it by id.
          const existing = await prisma.ingredient.findFirst({ where: { name: row.name } });
          if (existing) {
            await prisma.ingredient.update({ where: { id: existing.id }, data });
          } else {
            await prisma.ingredient.create({ data });
          }
          imported++;
        }
        res.json({ success: true, message: `${imported} ingredients imported` });
      });
  } catch (err) { next(err); }
});

module.exports = router;
