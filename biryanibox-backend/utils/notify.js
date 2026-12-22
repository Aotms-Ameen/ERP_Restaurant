// Notification writes, backed by Prisma.
//
// Notifications are created from eight different routes and both background
// jobs, always as fire-and-forget calls that ignore the return value. Keeping
// the two-function shape here means those call sites only change their import:
//
//   Notification.create({...})            ->  notify({...})
//   Notification.insertMany([{...}, ...]) ->  notifyMany([{...}, ...])
//
// Every row written here is mirrored to FCM by services/push.js when the
// recipient has a registered device token (the rider mobile app). The optional
// `data` key is passed to FCM only for deep links and is never stored.
//
const prisma = require('../config/prisma');
const push = require('../services/push');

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

// Mirror freshly written notification rows to FCM. Fire-and-forget: one lookup
// for all recipients, then one multicast per distinct title/message so a fan-out
// to every rider is a single push call. Rows with no registered device are
// skipped silently — the web ERP has no phones attached.
function pushForRows(sources, rows) {
  try {
    const userIds = [...new Set(rows.map((r) => r.user_id).filter(Boolean))];
    if (!userIds.length) return;
    push.pushAsync((async () => {
      const devices = await prisma.deviceToken.findMany({
        where: { user_id: { in: userIds } },
        select: { user_id: true, token: true },
      });
      if (!devices.length) return;

      const tokensByUser = new Map();
      for (const d of devices) {
        if (!tokensByUser.has(d.user_id)) tokensByUser.set(d.user_id, []);
        tokensByUser.get(d.user_id).push(d.token);
      }

      const groups = new Map();
      rows.forEach((row, idx) => {
        const tokens = tokensByUser.get(row.user_id);
        if (!tokens || !tokens.length) return;
        const extra = sources[idx]?.data || {};
        const data = { type: row.type || 'info', ...extra };
        const key = JSON.stringify([row.title, row.message, data]);
        if (!groups.has(key)) {
          groups.set(key, { title: row.title, message: row.message, data, tokens: new Set() });
        }
        for (const token of tokens) groups.get(key).tokens.add(token);
      });

      for (const group of groups.values()) {
        await push.sendToTokens([...group.tokens], group);
      }
    })());
  } catch (err) {
    console.error('[notify] push hook failed:', err.message);
  }
}

/** Insert one notification. */
async function notify(data) {
  const row = pick(data);
  let created;
  try {
    created = await prisma.notification.create({ data: row });
  } catch (err) {
    return swallow('create', err);
  }
  pushForRows([data], [row]);
  return created;
}

/**
 * Insert many notifications in one statement.
 * Returns { count } like createMany; an empty array is a no-op rather than an
 * error, matching what insertMany([]) did.
 */
async function notifyMany(rows) {
  const sources = (rows || []).filter(Boolean);
  const data = sources.map(pick);
  if (!data.length) return { count: 0 };
  let created;
  try {
    created = await prisma.notification.createMany({ data });
  } catch (err) {
    return swallow('createMany', err);
  }
  pushForRows(sources, data);
  return created;
}

module.exports = { notify, notifyMany };
