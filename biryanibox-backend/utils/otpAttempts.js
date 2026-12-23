// Failed-OTP budget per email address (audit A-02).
//
// A 6-digit code has only 1,000,000 possibilities, so the verify routes need a
// cap or the code can be guessed. Counts are in memory: the API is a single
// Render instance, and a restart only resets a budget rather than widening it.
const MAX_FAILURES = 5;
const LOCK_MS = 15 * 60 * 1000;
const WINDOW_MS = 15 * 60 * 1000;

const entries = new Map(); // email -> { count, firstAt, lockedUntil }

function entryFor(email, now) {
  const key = String(email || '').trim().toLowerCase();
  let entry = entries.get(key);
  const stale = entry
    && ((entry.lockedUntil && entry.lockedUntil <= now) || (!entry.lockedUntil && now - entry.firstAt > WINDOW_MS));
  if (!entry || stale) {
    entry = { count: 0, firstAt: now, lockedUntil: 0 };
    entries.set(key, entry);
  }
  return { key, entry };
}

/** Is this address currently locked out of OTP verification? */
function isLocked(email) {
  const now = Date.now();
  const { entry } = entryFor(email, now);
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

/** Count one wrong code; locks the address after MAX_FAILURES in the window. */
function recordFailure(email) {
  const now = Date.now();
  const { entry } = entryFor(email, now);
  entry.count += 1;
  if (entry.count >= MAX_FAILURES) entry.lockedUntil = now + LOCK_MS;
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  return { blocked: false, attemptsLeft: Math.max(0, MAX_FAILURES - entry.count) };
}

/** A fresh code was sent or verified — start a clean budget. */
function clearFailures(email) {
  entries.delete(String(email || '').trim().toLowerCase());
}

const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of entries) {
    const stale = entry.lockedUntil
      ? entry.lockedUntil <= now
      : now - entry.firstAt > WINDOW_MS;
    if (stale) entries.delete(key);
  }
}, 60 * 1000);
if (sweep.unref) sweep.unref();

module.exports = { MAX_FAILURES, isLocked, recordFailure, clearFailures };
