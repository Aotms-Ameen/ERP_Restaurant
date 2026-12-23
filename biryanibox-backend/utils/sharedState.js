// Shared state for horizontal scaling.
//
// Anything that must agree across API instances — rate-limit windows, login and
// OTP lockouts, AI usage counters, background-job leases and the inbox SSE bus —
// goes through this module. Two drivers:
//
//   memory   (default) process-local Maps. Correct for one instance, and what
//            every local run and test uses.
//   postgres           rows in the `shared_state` / `shared_events` tables, so
//            any number of instances see the same counters, leases and events.
//            Needs the `shared_state_tables` migration applied.
//
// Select with SHARED_STATE_DRIVER=memory|postgres. The Prisma client is loaded
// lazily, so the memory driver never creates a database client.
//
// Postgres adds one round trip per operation. Callers treat store errors as a
// degraded condition (fail open for spam limits, fall back for lockouts, fail
// closed where money is at stake) rather than crashing the request.
const crypto = require('crypto');

const POSTGRES = 'postgres';
const MEMORY = 'memory';

const warnOnce = (() => {
  const seen = new Set();
  return (key, message) => {
    if (seen.has(key)) return;
    seen.add(key);
    console.warn(message);
  };
})();

/** Which driver the current environment selects. Never throws. */
function driverName() {
  const raw = String(process.env.SHARED_STATE_DRIVER || MEMORY).trim().toLowerCase();
  if (raw === POSTGRES || raw === 'postgresql') return POSTGRES;
  if (raw !== MEMORY && raw !== '') {
    warnOnce('driver', `[SharedState] Unknown SHARED_STATE_DRIVER "${raw}" — falling back to memory (single instance only)`);
  }
  return MEMORY;
}

function getPrisma() {
  // Lazy on purpose: tests stub config/prisma via require.cache, and the memory
  // driver must not construct a PrismaClient at all.
  return require('../config/prisma');
}

// ── Listener registry (shared by both drivers) ───────────────────────────────

const channelListeners = new Map(); // channel -> Set<fn(payload)>

function deliverChannel(channel, payload) {
  const listeners = channelListeners.get(channel);
  if (!listeners) return;
  for (const listener of [...listeners]) {
    try {
      listener(payload);
    } catch (err) {
      console.error(`[SharedState] listener for ${channel} failed:`, err.message);
    }
  }
}

// ── Memory driver ────────────────────────────────────────────────────────────

const memoryEntries = new Map(); // key -> { value, expiresAt }
const memoryLeases = new Map(); // name -> { token, expiresAt }

function memoryAdd(key, delta, ttlMs) {
  const now = Date.now();
  let entry = memoryEntries.get(key);
  if (!entry || entry.expiresAt <= now) {
    entry = { value: { count: delta }, expiresAt: now + ttlMs };
    memoryEntries.set(key, entry);
  } else {
    const current = Number(entry.value && entry.value.count) || 0;
    entry.value = { ...(entry.value || {}), count: current + delta };
  }
  return { count: entry.value.count, expiresAt: entry.expiresAt };
}

function memoryGet(key) {
  const entry = memoryEntries.get(key);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    memoryEntries.delete(key);
    return null;
  }
  return entry.value;
}

function memorySet(key, value, ttlMs) {
  memoryEntries.set(key, { value, expiresAt: Date.now() + ttlMs });
}

function memoryDel(key) {
  return memoryEntries.delete(key);
}

function memoryAcquireLease(name, ttlMs) {
  const now = Date.now();
  const current = memoryLeases.get(name);
  if (current && current.expiresAt > now) return null;
  const token = crypto.randomUUID();
  memoryLeases.set(name, { token, expiresAt: now + ttlMs });
  return token;
}

function memoryRenewLease(name, token, ttlMs) {
  const now = Date.now();
  const current = memoryLeases.get(name);
  if (!current || current.token !== token || current.expiresAt <= now) return false;
  current.expiresAt = now + ttlMs;
  return true;
}

function memoryReleaseLease(name, token) {
  const current = memoryLeases.get(name);
  if (!current || current.token !== token) return false;
  memoryLeases.delete(name);
  return true;
}

async function memoryPublish(channel, payload) {
  deliverChannel(channel, payload);
  return null;
}

const memorySweep = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of memoryEntries) {
    if (entry.expiresAt <= now) memoryEntries.delete(key);
  }
  for (const [name, lease] of memoryLeases) {
    if (lease.expiresAt <= now) memoryLeases.delete(name);
  }
}, 60 * 1000);
if (memorySweep.unref) memorySweep.unref();

// ── Postgres driver ──────────────────────────────────────────────────────────
//
// shared_state(key text pk, value jsonb, expires_at timestamptz)
//   Counters live in value.count. Every read filters `expires_at > now()`, and
//   the increment is one INSERT ... ON CONFLICT so two instances cannot both
//   start a window from zero.
//
// shared_events(id bigserial pk, channel text, payload jsonb, created_at)
//   Append-only hint log for the SSE bus. Each subscriber polls its own cursor,
//   which keeps the transport on the same Prisma connection pooler as
//   everything else (LISTEN/NOTIFY needs a dedicated session connection).

const EVENT_POLL_MS = Math.max(200, Number(process.env.SHARED_EVENTS_POLL_MS) || 1000);
const EVENT_RETENTION_POLLS = 60;

const pollers = new Map(); // channel -> { lastId, busy, timer, polls, ready }
const ownEventIds = new Map(); // locally published event ids, skipped by the poller

function rememberOwnEvent(id) {
  ownEventIds.set(id, Date.now());
  if (ownEventIds.size > 500) {
    const oldest = ownEventIds.keys().next().value;
    ownEventIds.delete(oldest);
  }
}

let lastPollError = 0;
function reportPollError(err) {
  const now = Date.now();
  if (now - lastPollError < 30 * 1000) return;
  lastPollError = now;
  console.error('[SharedState] Event poll failed:', err.message);
}

async function postgresAdd(key, delta, ttlMs) {
  const prisma = getPrisma();
  const expiresAt = new Date(Date.now() + ttlMs);
  const rows = await prisma.$queryRaw`
    INSERT INTO "shared_state" ("key", "value", "expires_at")
    VALUES (${key}, jsonb_build_object('count', ${String(delta)}::double precision), ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "value" = CASE
        WHEN "shared_state"."expires_at" <= now()
          THEN jsonb_build_object('count', ${String(delta)}::double precision)
        ELSE jsonb_build_object(
          'count', COALESCE(("shared_state"."value"->>'count')::double precision, 0)
            + ${String(delta)}::double precision
        )
      END,
      "expires_at" = CASE
        WHEN "shared_state"."expires_at" <= now() THEN ${expiresAt}
        ELSE "shared_state"."expires_at"
      END
    RETURNING ("value"->>'count')::double precision AS "count",
              (EXTRACT(EPOCH FROM "expires_at") * 1000)::double precision AS "expiresAt"
  `;
  const row = rows && rows[0];
  return {
    count: row ? Number(row.count) : delta,
    expiresAt: row ? Number(row.expiresAt) : expiresAt.getTime(),
  };
}

async function postgresGet(key) {
  const prisma = getPrisma();
  const rows = await prisma.$queryRaw`
    SELECT "value" FROM "shared_state"
    WHERE "key" = ${key} AND "expires_at" > now()
    LIMIT 1
  `;
  return rows && rows.length ? rows[0].value : null;
}

async function postgresSet(key, value, ttlMs) {
  const prisma = getPrisma();
  const expiresAt = new Date(Date.now() + ttlMs);
  await prisma.$executeRaw`
    INSERT INTO "shared_state" ("key", "value", "expires_at")
    VALUES (${key}, ${JSON.stringify(value ?? null)}::jsonb, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "value" = EXCLUDED."value",
      "expires_at" = EXCLUDED."expires_at"
  `;
}

async function postgresDel(key) {
  const prisma = getPrisma();
  const count = await prisma.$executeRaw`
    DELETE FROM "shared_state" WHERE "key" = ${key}
  `;
  return count > 0;
}

const leaseKey = (name) => `lease:${name}`;

async function postgresAcquireLease(name, ttlMs) {
  const prisma = getPrisma();
  const token = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + ttlMs);
  const rows = await prisma.$queryRaw`
    INSERT INTO "shared_state" ("key", "value", "expires_at")
    VALUES (${leaseKey(name)}, ${JSON.stringify({ token })}::jsonb, ${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET
      "value" = EXCLUDED."value",
      "expires_at" = EXCLUDED."expires_at"
    WHERE "shared_state"."expires_at" <= now()
    RETURNING "key"
  `;
  return rows && rows.length ? token : null;
}

async function postgresRenewLease(name, token, ttlMs) {
  const prisma = getPrisma();
  const expiresAt = new Date(Date.now() + ttlMs);
  const count = await prisma.$executeRaw`
    UPDATE "shared_state" SET "expires_at" = ${expiresAt}
    WHERE "key" = ${leaseKey(name)}
      AND "value"->>'token' = ${token}
      AND "expires_at" > now()
  `;
  return count > 0;
}

async function postgresReleaseLease(name, token) {
  const prisma = getPrisma();
  const count = await prisma.$executeRaw`
    DELETE FROM "shared_state"
    WHERE "key" = ${leaseKey(name)} AND "value"->>'token' = ${token}
  `;
  return count > 0;
}

async function postgresPublish(channel, payload) {
  const prisma = getPrisma();
  const rows = await prisma.$queryRaw`
    INSERT INTO "shared_events" ("channel", "payload")
    VALUES (${channel}, ${JSON.stringify(payload ?? null)}::jsonb)
    RETURNING "id"::text AS "id"
  `;
  const id = rows && rows[0]?.id ? Number(rows[0].id) : null;
  if (id != null) rememberOwnEvent(id);
  // Local listeners get it immediately; the poller skips the id above.
  deliverChannel(channel, payload);
  return id;
}

async function maxEventId(channel) {
  const prisma = getPrisma();
  const rows = await prisma.$queryRaw`
    SELECT COALESCE(MAX("id"), 0)::text AS "max"
    FROM "shared_events" WHERE "channel" = ${channel}
  `;
  return rows && rows[0]?.max ? Number(rows[0].max) : 0;
}

async function pollChannel(channel, poller) {
  if (poller.busy || !poller.ready) return;
  poller.busy = true;
  try {
    const prisma = getPrisma();
    const rows = await prisma.$queryRaw`
      SELECT "id"::text AS "id", "payload"
      FROM "shared_events"
      WHERE "channel" = ${channel} AND "id" > ${String(poller.lastId)}::bigint
      ORDER BY "id" ASC
      LIMIT 100
    `;
    for (const row of rows || []) {
      const id = Number(row.id);
      if (id > poller.lastId) poller.lastId = id;
      if (ownEventIds.has(id)) continue;
      deliverChannel(channel, row.payload);
    }
    poller.polls += 1;
    if (poller.polls % EVENT_RETENTION_POLLS === 0) {
      await prisma.$executeRaw`
        DELETE FROM "shared_events" WHERE "created_at" < now() - interval '1 hour'
      `;
    }
  } catch (err) {
    reportPollError(err);
  } finally {
    poller.busy = false;
  }
}

function ensurePoller(channel) {
  if (pollers.has(channel)) return;
  const poller = { lastId: 0, busy: false, ready: false, polls: 0, timer: null };
  pollers.set(channel, poller);
  (async () => {
    // Start at the current head so history is never replayed as fresh events.
    try {
      poller.lastId = await maxEventId(channel);
    } catch (err) {
      reportPollError(err);
    }
    poller.ready = true;
    poller.timer = setInterval(() => { pollChannel(channel, poller); }, EVENT_POLL_MS);
    if (poller.timer.unref) poller.timer.unref();
    await pollChannel(channel, poller);
  })();
}

function stopPoller(channel) {
  const poller = pollers.get(channel);
  if (!poller) return;
  if (poller.timer) clearInterval(poller.timer);
  pollers.delete(channel);
}

async function postgresProbe() {
  const prisma = getPrisma();
  // Reading the table (not just SELECT 1) proves the migration was applied.
  await prisma.$queryRaw`SELECT 1 FROM "shared_state" LIMIT 1`;
  return true;
}

// ── Public API ───────────────────────────────────────────────────────────────

/** Atomically add `delta` to a counter that expires after ttlMs. */
async function add(key, delta, ttlMs) {
  if (driverName() === POSTGRES) return postgresAdd(key, delta, ttlMs);
  return memoryAdd(key, delta, ttlMs);
}

async function get(key) {
  if (driverName() === POSTGRES) return postgresGet(key);
  return memoryGet(key);
}

async function set(key, value, ttlMs) {
  if (driverName() === POSTGRES) return postgresSet(key, value, ttlMs);
  return memorySet(key, value, ttlMs);
}

async function del(key) {
  if (driverName() === POSTGRES) return postgresDel(key);
  return memoryDel(key);
}

/** Acquire a named lease. Returns a token, or null when another holder has it. */
async function acquireLease(name, ttlMs) {
  if (driverName() === POSTGRES) return postgresAcquireLease(name, ttlMs);
  return memoryAcquireLease(name, ttlMs);
}

/** Extend a lease this process still owns. */
async function renewLease(name, token, ttlMs) {
  if (driverName() === POSTGRES) return postgresRenewLease(name, token, ttlMs);
  return memoryRenewLease(name, token, ttlMs);
}

async function releaseLease(name, token) {
  if (driverName() === POSTGRES) return postgresReleaseLease(name, token);
  return memoryReleaseLease(name, token);
}

/**
 * Publish a hint on a channel. Local listeners fire immediately; listeners on
 * other instances receive it on the next poll tick.
 */
async function publish(channel, payload) {
  if (driverName() === POSTGRES) return postgresPublish(channel, payload);
  return memoryPublish(channel, payload);
}

/** Listen for messages published here or on any other instance. */
function subscribe(channel, listener) {
  let listeners = channelListeners.get(channel);
  if (!listeners) {
    listeners = new Set();
    channelListeners.set(channel, listeners);
  }
  listeners.add(listener);
  if (driverName() === POSTGRES) ensurePoller(channel);

  return () => {
    const current = channelListeners.get(channel);
    if (current) {
      current.delete(listener);
      if (current.size === 0) channelListeners.delete(channel);
    }
    if (driverName() === POSTGRES && (!channelListeners.get(channel) || channelListeners.get(channel).size === 0)) {
      stopPoller(channel);
    }
  };
}

/** Checks the selected driver is reachable (used by /api/ready). */
async function probe() {
  const driver = driverName();
  if (driver === POSTGRES) {
    await postgresProbe();
  }
  return { ok: true, driver };
}

/** Test helper: clears every in-memory entry, lease and listener cursor. */
function resetMemoryForTests() {
  memoryEntries.clear();
  memoryLeases.clear();
  for (const channel of [...pollers.keys()]) stopPoller(channel);
  ownEventIds.clear();
  lastPollError = 0;
}

module.exports = {
  MEMORY,
  POSTGRES,
  driverName,
  add,
  get,
  set,
  del,
  acquireLease,
  renewLease,
  releaseLease,
  publish,
  subscribe,
  probe,
  resetMemoryForTests,
};
