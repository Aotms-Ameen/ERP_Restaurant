// Failed-login budget per email address.
//
// The IP rate limiter stops one host from hammering /auth/login, but a
// distributed attacker spreading guesses across many IPs still only gets a
// handful of attempts per account. Counts live in memory like otpAttempts.js:
// the API is a single Render instance, and a restart only resets the budget.
const MAX_FAILURES = 8;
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

/** Is this account currently locked out of password login? */
function isLocked(email) {
  const now = Date.now();
  const { entry } = entryFor(email, now);
  if (entry.lockedUntil > now) {
    return { blocked: true, retryAfterSeconds: Math.ceil((entry.lockedUntil - now) / 1000) };
  }
  return { blocked: false, retryAfterSeconds: 0 };
}

/** Count one wrong password; locks the account after MAX_FAILURES in the window. */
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

/** A successful sign-in starts a clean budget. */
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
