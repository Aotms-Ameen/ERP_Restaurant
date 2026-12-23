// Per-IP fixed-window rate limiter (audit A-02).
//
// Dependency-free on purpose: the API only needs a coarse budget to stop OTP
// brute-forcing and public form spam, and the counters live in memory because
// the API runs as a single Render instance. A restart resets the budgets,
// which is acceptable — it never widens an already-limited window.
//
// Only mutating requests are counted, so reads (health, menu, tracking) are
// never throttled and polling cannot lock a screen out.
const buckets = new Map(); // `${name}:${ip}` -> { count, resetAt }

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Cloudflare sits in front of Render, so CF-Connecting-IP is the client the
// edge actually saw; req.ip is the fallback for direct/local traffic.
function clientKey(req) {
  const edge = req.headers['cf-connecting-ip'];
  if (edge) return String(edge).trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function rateLimit({ name, windowMs, max }) {
  return (req, res, next) => {
    if (!MUTATING.has(req.method)) return next();

    const now = Date.now();
    const key = `${name}:${clientKey(req)}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowMs };
      buckets.set(key, bucket);
    }

    bucket.count += 1;
    if (bucket.count > max) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfter));
      return res.status(429).json({
        success: false,
        code: 'RATE_LIMITED',
        message: 'Too many requests. Please wait a moment and try again.',
      });
    }

    return next();
  };
}

// Drop expired buckets so a long-running process does not grow forever.
const sweep = setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}, 60 * 1000);
if (sweep.unref) sweep.unref();

module.exports = { rateLimit };
