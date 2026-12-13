// Notification writes, backed by Prisma.
//
// Notifications are created from eight different routes and both background
// jobs, always as fire-and-forget calls that ignore the return value. Keeping
// the two-function shape here means those call sites only change their import:
//
//   Notification.create({...})            ->  notify({...})
//   Notification.insertMany([{...}, ...]) ->  notifyMany([{...}, ...])
//
const prisma = require('../config/prisma');

// The columns that actually exist on the notifications table.
//
// Mongoose's schema silently dropped any key it did not declare — orders.js has
// been passing `order_id` for months and it was never stored — whereas Prisma
// rejects the whole statement with "Unknown argument". Filtering here keeps
// every call site working verbatim and stops a stray legacy field from taking
// down the operation that triggered it.
const COLUMNS = ['user_id', 'type', 'title', 'message', 'is_read'];

function pick(row) {
  const out = {};
  for (const key of COLUMNS) {
    if (row[key] !== undefined) out[key] = row[key];
  }
  return out;
}

// A notification is a side effect: the order, booking or delivery that triggered
// it has already been committed. Letting the error escape turned one bad field
// into a 500 after the order existed — the customer saw "failed", the row was
// there, and a retry would have duplicated it. Log and carry on instead; the
// smoke suite still asserts on the returned row, so a total outage is loud.
function swallow(scope, err) {
  console.error(`[notify] ${scope} failed: ${err.message}`);
  return { count: 0 };
}

/** Insert one notification. */
async function notify(data) {
  try {
    return await prisma.notification.create({ data: pick(data) });
  } catch (err) {
    return swallow('create', err);
  }
}

/**
 * Insert many notifications in one statement.
 * Returns { count } like createMany; an empty array is a no-op rather than an
 * error, matching what insertMany([]) did.
 */
async function notifyMany(rows) {
  const data = (rows || []).filter(Boolean).map(pick);
  if (!data.length) return { count: 0 };
  try {
    return await prisma.notification.createMany({ data });
  } catch (err) {
    return swallow('createMany', err);
  }
}

module.exports = { notify, notifyMany };
