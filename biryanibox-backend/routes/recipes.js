const express = require('express');
const router = express.Router();
const prisma = require('../config/prisma');
const { withIds, foldRelations } = require('../utils/serialize');
const { protect, authorize } = require('../middleware/auth');

// Replaces the two `.populate()` calls on MenuRecipe documents.
const RECIPE_RELATIONS = { menu_item_id: 'menuItem', ingredient_id: 'ingredient' };

const MENU_SELECT = { select: { id: true, name: true } };
const INGREDIENT_SELECT = { select: { id: true, name: true, unit: true, unit_cost: true } };

const listRecipes = (where) =>
  prisma.menuRecipe.findMany({
    where,
    include: { menuItem: MENU_SELECT, ingredient: INGREDIENT_SELECT },
    orderBy: { id: 'asc' },
  });

// Bodies used to be handed to insertMany unchecked; Prisma rejects unknown keys
// and missing required columns, so shape the rows explicitly.
const buildRows = (menuItemId, ingredients) =>
  (ingredients || []).map((i) => ({
    menu_item_id: menuItemId,
    ingredient_id: i.ingredient_id,
    qty_per_serving: Number(i.qty_per_serving) || 0,
  }));

// GET /api/recipes
router.get('/', protect, async (req, res, next) => {
  try {
    const recipes = await listRecipes();
    res.json({ success: true, data: withIds(recipes.map((r) => foldRelations(r, RECIPE_RELATIONS))) });
  } catch (err) { next(err); }
});

// GET /api/recipes/:menuItemId
router.get('/:menuItemId', protect, async (req, res, next) => {
  try {
    const recipes = await listRecipes({ menu_item_id: req.params.menuItemId });
    res.json({ success: true, data: withIds(recipes.map((r) => foldRelations(r, RECIPE_RELATIONS))) });
  } catch (err) { next(err); }
});

// POST /api/recipes/:menuItemId
// Mongo used insertMany({ ordered: false }); createMany + skipDuplicates keeps the
// "insert what you can, report the rest as already present" behaviour.
router.post('/:menuItemId', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const rows = buildRows(req.params.menuItemId, req.body.ingredients);
    if (rows.length) {
      await prisma.menuRecipe.createMany({ data: rows, skipDuplicates: true });
    }
    const created = await listRecipes({ menu_item_id: req.params.menuItemId });
    res.status(201).json({ success: true, data: withIds(created.map((r) => foldRelations(r, RECIPE_RELATIONS))) });
  } catch (err) { next(err); }
});

// PUT /api/recipes/:menuItemId
// Mongo did delete-then-insert as two separate writes, so a failure in between
// wiped the recipe. One transaction makes replace atomic.
router.put('/:menuItemId', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const rows = buildRows(req.params.menuItemId, req.body.ingredients);
    await prisma.$transaction([
      prisma.menuRecipe.deleteMany({ where: { menu_item_id: req.params.menuItemId } }),
      prisma.menuRecipe.createMany({ data: rows, skipDuplicates: true }),
    ]);
    const created = await listRecipes({ menu_item_id: req.params.menuItemId });
    res.json({ success: true, data: withIds(created.map((r) => foldRelations(r, RECIPE_RELATIONS))) });
  } catch (err) { next(err); }
});

// DELETE /api/recipes/:menuItemId
router.delete('/:menuItemId', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    await prisma.menuRecipe.deleteMany({ where: { menu_item_id: req.params.menuItemId } });
    res.json({ success: true, message: 'Recipe deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
