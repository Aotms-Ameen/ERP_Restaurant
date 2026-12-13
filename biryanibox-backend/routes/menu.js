const express = require('express');
const crypto = require('crypto');
const multer = require('multer');
const router = express.Router();
const prisma = require('../config/prisma');
const { protect, authorize } = require('../middleware/auth');
const { withId, withIds } = require('../utils/serialize');
const { supabase, isConfigured: storageReady, MENU_IMAGE_BUCKET, ensureMenuImageBucket } = require('../config/supabase');

// Dish photos arrive as multipart/form-data. Buffer them in memory (5 MB cap) and
// hand the bytes straight to Supabase Storage — no local disk to clean up.
const IMAGE_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (!IMAGE_TYPES[file.mimetype]) {
      return cb(new Error('Unsupported image type. Use JPG, PNG, WebP or AVIF.'));
    }
    return cb(null, true);
  },
});

// Prisma rejects unknown keys, while Mongoose silently dropped them. Whitelisting
// keeps the previous permissive behaviour (stray `_id`, `__v`, timestamps in a
// request body are ignored instead of throwing).
const MENU_FIELDS = [
  'name', 'description', 'price', 'category', 'image_url', 'prep_time',
  'rating', 'spice_level', 'is_veg', 'is_halal', 'stock', 'min_stock', 'is_available',
];

const pickMenuFields = (body = {}) => {
  const data = {};
  for (const field of MENU_FIELDS) {
    if (body[field] !== undefined) data[field] = body[field];
  }
  return data;
};

// GET /api/menu
router.get('/', async (req, res, next) => {
  try {
    const { category, isVeg, isHalal, spiceLevel, search, available } = req.query;
    const where = {};
    if (category) where.category = category;
    if (isVeg !== undefined) where.is_veg = isVeg === 'true';
    if (isHalal !== undefined) where.is_halal = isHalal === 'true';
    if (spiceLevel) where.spice_level = Number(spiceLevel);
    if (available !== undefined) where.is_available = available === 'true';
    if (search) {
      // Replaces the Mongo $text index with a case-insensitive substring match
      // across the same two fields (name, description).
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
      ];
    }
    const items = await prisma.menuItem.findMany({
      where,
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    });
    res.json({ success: true, count: items.length, data: withIds(items) });
  } catch (err) { next(err); }
});

// GET /api/menu/:id
router.get('/:id', async (req, res, next) => {
  try {
    const item = await prisma.menuItem.findUnique({ where: { id: req.params.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Menu item not found' });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// POST /api/menu/upload-image
// Stores a dish photo in Supabase Storage and answers with its public URL, which
// the client then saves on the menu item as `image_url`.
router.post('/upload-image', protect, authorize('owner', 'manager'), (req, res, next) => {
  upload.single('image')(req, res, err => {
    if (err) {
      const message = err.code === 'LIMIT_FILE_SIZE'
        ? 'Image is too large — the limit is 5 MB.'
        : err.message || 'Upload failed';
      return res.status(400).json({ success: false, message });
    }
    next();
  });
}, async (req, res, next) => {
  try {
    if (!storageReady || !supabase) {
      return res.status(503).json({
        success: false,
        message: 'Image storage is not configured on the server.',
      });
    }
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No image file received.' });
    }

    await ensureMenuImageBucket();

    // Random suffix keeps two uploads of `biryani.jpg` from overwriting each other.
    const ext = IMAGE_TYPES[req.file.mimetype];
    const base = String(req.file.originalname || 'dish')
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'dish';
    const path = `menu/${Date.now()}-${crypto.randomBytes(4).toString('hex')}-${base}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from(MENU_IMAGE_BUCKET)
      .upload(path, req.file.buffer, {
        contentType: req.file.mimetype,
        cacheControl: '31536000',
        upsert: false,
      });

    if (uploadError) {
      return res.status(502).json({ success: false, message: uploadError.message });
    }

    const { data: publicUrl } = supabase.storage.from(MENU_IMAGE_BUCKET).getPublicUrl(path);
    res.status(201).json({ success: true, data: { url: publicUrl.publicUrl, path } });
  } catch (err) { next(err); }
});

// POST /api/menu
router.post('/', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const item = await prisma.menuItem.create({ data: pickMenuFields(req.body) });
    res.status(201).json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// PUT /api/menu/:id
router.put('/:id', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const existing = await prisma.menuItem.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Menu item not found' });

    const item = await prisma.menuItem.update({
      where: { id: req.params.id },
      data: pickMenuFields(req.body),
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// PATCH /api/menu/:id/availability
router.patch('/:id/availability', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const existing = await prisma.menuItem.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Menu item not found' });

    const item = await prisma.menuItem.update({
      where: { id: req.params.id },
      data: { is_available: !existing.is_available },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// PATCH /api/menu/:id/stock
router.patch('/:id/stock', protect, authorize('owner', 'manager'), async (req, res, next) => {
  try {
    const existing = await prisma.menuItem.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Menu item not found' });

    const item = await prisma.menuItem.update({
      where: { id: req.params.id },
      data: { stock: req.body.stock },
    });
    res.json({ success: true, data: withId(item) });
  } catch (err) { next(err); }
});

// DELETE /api/menu/:id
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    const existing = await prisma.menuItem.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Menu item not found' });

    await prisma.menuItem.delete({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Menu item deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
