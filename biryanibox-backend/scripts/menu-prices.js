/**
 * Menu price switch for live-payment testing.
 *
 *   node scripts/menu-prices.js test      snapshot the current prices, then set
 *                                         every menu item to ₹1.00
 *   node scripts/menu-prices.js restore   put the snapshot back, item by item
 *   node scripts/menu-prices.js show      print the current price spread
 *
 * The snapshot lives in .price-backup.json (gitignored) and is never overwritten
 * by `test`, so running the command twice at ₹1 cannot destroy the real prices.
 * Razorpay's floor is ₹1.00 (100 paise), which is what makes this the cheapest
 * amount that can still be charged for real in live mode.
 */
const fs = require('fs');
const path = require('path');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();
const BACKUP = path.join(__dirname, '..', '.price-backup.json');
const TEST_PRICE = 1;

const show = async () => {
  const items = await prisma.menuItem.findMany({ select: { price: true }, orderBy: { price: 'asc' } });
  const uniq = [...new Set(items.map(i => i.price))].sort((a, b) => a - b);
  console.log(`items: ${items.length}`);
  console.log(`prices: ${uniq.slice(0, 6).join(', ')}${uniq.length > 6 ? ` … ${uniq.slice(-3).join(', ')}` : ''}`);
  console.log(`distinct: ${uniq.length}; min ${uniq[0]}, max ${uniq[uniq.length - 1]}`);
};

const toTest = async () => {
  if (fs.existsSync(BACKUP)) {
    console.log(`backup already exists at ${path.basename(BACKUP)} — keeping it, not re-snapshotting`);
  } else {
    const rows = await prisma.menuItem.findMany({ select: { id: true, name: true, price: true } });
    fs.writeFileSync(BACKUP, JSON.stringify({ takenAt: new Date().toISOString(), items: rows }, null, 2));
    console.log(`snapshot written: ${rows.length} items → ${path.basename(BACKUP)}`);
  }

  const res = await prisma.menuItem.updateMany({ data: { price: TEST_PRICE } });
  console.log(`set ${res.count} items to ₹${TEST_PRICE}.00`);
  await show();
};

const restore = async () => {
  if (!fs.existsSync(BACKUP)) {
    console.error(`no snapshot at ${path.basename(BACKUP)} — nothing to restore`);
    process.exit(1);
  }
  const { takenAt, items } = JSON.parse(fs.readFileSync(BACKUP, 'utf8'));
  let restored = 0;
  for (const item of items) {
    // A menu item deleted after the snapshot must not abort the whole restore.
    const { count } = await prisma.menuItem.updateMany({ where: { id: item.id }, data: { price: item.price } });
    restored += count;
  }
  console.log(`restored ${restored}/${items.length} items from the snapshot taken ${takenAt}`);
  await show();
};

const command = (process.argv[2] || 'show').toLowerCase();

(command === 'test' ? toTest() : command === 'restore' ? restore() : show())
  .catch(async (e) => { console.error(e.message); await prisma.$disconnect(); process.exit(1); })
  .finally(() => prisma.$disconnect());
