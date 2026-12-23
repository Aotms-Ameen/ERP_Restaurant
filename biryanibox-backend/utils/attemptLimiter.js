// Per-account attempt budget shared by the login and OTP lockouts.
//
// The IP rate limiter stops one host from hammering /auth/*, but a distributed
// attacker spreading guesses across many IPs still only gets a handful of
// tries per account. Counts live in sharedState so every API instance sees the
// same budget — an attacker cannot get a fresh allowance by landing on another
// replica.
//
// If the shared store is unreachable the limiter degrades to a process-local
// count instead of failing the sign-in flow, and logs about it once a minute.
const sharedState = require('./sharedState');

let lastStoreError = 0;
function reportStoreError(err) {
  const now = Date.now();
  if (now - lastStoreError < 60 * 1000) return;
  lastStoreError = now;
  console.error('[AttemptLimiter] Shared store unavailable, using process-local counts:', err.message);
}

function createAttemptLimiter({ name, maxFailures, lockMs, windowMs }) {
  const local = new Map(); // key -> { count, firstAt, lockedUntil }

  const normalize = (email) => String(email || '').trim().toLowerCase();
  const failKey = (key) => `${name}:attempts:${key}`;
  const lockKey = (key) => `${name}:lock:${key}`;

  const blockedFor = (lockedUntil, now) => ({
    blocked: true,
    retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000),
  });

  // ── Process-local fallback (mirrors the old in-memory behaviour) ──────────
  function localEntry(key, now) {
    let entry = local.get(key);
    const stale = entry
      && ((entry.lockedUntil && entry.lockedUntil <= now) || (!entry.lockedUntil && now - entry.firstAt > windowMs));
    if (!entry || stale) {
      entry = { count: 0, firstAt: now, lockedUntil: 0 };
      local.set(key, entry);
    }
    return entry;
  }

  function localIsLocked(key) {
    const now = Date.now();
    const entry = localEntry(key, now);
    if (entry.lockedUntil > now) return blockedFor(entry.lockedUntil, now);
    return { blocked: false, retryAfterSeconds: 0 };
  }

  function localRecordFailure(key) {
    const now = Date.now();
    const entry = localEntry(key, now);
    if (entry.lockedUntil > now) return blockedFor(entry.lockedUntil, now);
    entry.count += 1;
    if (entry.count >= maxFailures) {
      entry.lockedUntil = now + lockMs;
      return blockedFor(entry.lockedUntil, now);
    }
    return { blocked: false, attemptsLeft: Math.max(0, maxFailures - entry.count) };
  }

  // ── Shared implementation ─────────────────────────────────────────────────
  /** Is this account currently locked out? */
  async function isLocked(email) {
    const key = normalize(email);
    const now = Date.now();
    try {
      const lock = await sharedState.get(lockKey(key));
      if (lock && Number(lock.lockedUntil) > now) return blockedFor(Number(lock.lockedUntil), now);
      return { blocked: false, retryAfterSeconds: 0 };
    } catch (err) {
      reportStoreError(err);
      return localIsLocked(key);
    }
  }

  /** Count one failure; locks the account after maxFailures in the window. */
  async function recordFailure(email) {
    const key = normalize(email);
    const now = Date.now();
    try {
      const lock = await sharedState.get(lockKey(key));
      if (lock && Number(lock.lockedUntil) > now) return blockedFor(Number(lock.lockedUntil), now);

      const { count } = await sharedState.add(failKey(key), 1, windowMs);
      if (count >= maxFailures) {
        const lockedUntil = now + lockMs;
        await sharedState.set(lockKey(key), { lockedUntil }, lockMs);
        // A lock replaces the window count, so the first failure after it
        // expires starts a clean budget (same as the old stale-entry reset).
        await sharedState.del(failKey(key));
        return blockedFor(lockedUntil, now);
      }
      return { blocked: false, attemptsLeft: Math.max(0, maxFailures - count) };
    } catch (err) {
      reportStoreError(err);
      return localRecordFailure(key);
    }
  }

  /** A successful sign-in / fresh code starts a clean budget. */
  async function clearFailures(email) {
    const key = normalize(email);
    local.delete(key);
    try {
      await Promise.all([sharedState.del(failKey(key)), sharedState.del(lockKey(key))]);
    } catch (err) {
      reportStoreError(err);
    }
  }

  // Drop stale fallback entries so a long-running process does not grow forever.
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of local) {
      const stale = entry.lockedUntil
        ? entry.lockedUntil <= now
        : now - entry.firstAt > windowMs;
      if (stale) local.delete(key);
    }
  }, 60 * 1000);
  if (sweep.unref) sweep.unref();

  return { MAX_FAILURES: maxFailures, isLocked, recordFailure, clearFailures };
}

module.exports = { createAttemptLimiter };
