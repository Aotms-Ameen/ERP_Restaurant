// Cross-instance leases for background work.
//
// Every periodic job on the API (reservation sweep, catering reminders, receipt
// repair, WhatsApp campaign scheduler) used to assume it was the only process.
// With more than one instance each copy would run the same tick at the same
// minute and send the same notifications or emails twice.
//
// `withLease` runs a tick only on the process that wins the lease. The lease is
// released as soon as the tick finishes, so the next scheduled run — which can
// land on any instance — wins it again. A lease that is never released because
// the process died simply expires.
const sharedState = require('./sharedState');

/**
 * Runs `fn` under `name`. Returns `{ skipped: true }` when another instance
 * holds the lease, otherwise `{ skipped: false, result }`. A lease-store error
 * is logged and treated as "not acquired": a missed tick is better than a
 * duplicate send.
 */
async function withLease(name, ttlMs, fn) {
  let token = null;
  try {
    token = await sharedState.acquireLease(name, ttlMs);
  } catch (err) {
    console.error(`[JobLease] Could not acquire "${name}":`, err.message);
    return { skipped: true, reason: 'store-error' };
  }
  if (!token) return { skipped: true, reason: 'held-elsewhere' };

  try {
    return { skipped: false, result: await fn() };
  } finally {
    try {
      await sharedState.releaseLease(name, token);
    } catch (err) {
      // The TTL bounds how long a stale lease can block the next tick.
      console.error(`[JobLease] Could not release "${name}":`, err.message);
    }
  }
}

/**
 * Fleet-wide periodic tick: only one instance runs it per interval.
 *
 * Unlike withLease, the lease is kept until it expires (just before the next
 * tick would be due) instead of being released on completion. Releasing early
 * would let a second instance whose timer fires a moment later run the same
 * sweep again. `intervalMs` must match the caller's setInterval period.
 */
async function runScheduled(name, intervalMs, fn) {
  const ttlMs = Math.max(1000, intervalMs - Math.min(30000, Math.max(2000, Math.floor(intervalMs * 0.1))));
  let token = null;
  try {
    token = await sharedState.acquireLease(name, ttlMs);
  } catch (err) {
    console.error(`[JobLease] Could not acquire "${name}":`, err.message);
    return { skipped: true, reason: 'store-error' };
  }
  if (!token) return { skipped: true, reason: 'held-elsewhere' };

  return { skipped: false, result: await fn() };
}

module.exports = { withLease, runScheduled };
