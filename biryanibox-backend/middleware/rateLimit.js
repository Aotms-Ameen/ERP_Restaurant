// Per-IP fixed-window rate limiter (audit A-02).
//
// Counters live in sharedState so the budget is fleet-wide: with
// SHARED_STATE_DRIVER=postgres every instance adds to the same window instead
// of each replica handing out its own. In the default memory mode the buckets
// are process-local, which is correct for a single instance.
//
// The key carries the window number, so a window expires by TTL and two
// instances cannot disagree about where it started. If the shared store is
// unreachable the request is allowed through and the error is logged — a spam
// limiter must not take the API down with it.
//
// Only mutating requests are counted, so reads (health, menu, tracking) are
// never throttled and polling cannot lock a screen out.
const sharedState = require('../utils/sharedState');

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Cloudflare sits in front of Render, so CF-Connecting-IP is the client the
// edge actually saw; req.ip is the fallback for direct/local traffic.
function clientKey(req) {
  const edge = req.headers['cf-connecting-ip'];
  if (edge) return String(edge).trim();
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function rateLimit({ name, windowMs, max }) {
  return async (req, res, next) => {
    if (!MUTATING.has(req.method)) return next();

    const now = Date.now();
    const windowStart = Math.floor(now / windowMs) * windowMs;
    const resetAt = windowStart + windowMs;
    const key = `rl:${name}:${clientKey(req)}:${windowStart}`;

    try {
      const { count } = await sharedState.add(key, 1, windowMs + 1000);
      if (count > max) {
        const retryAfter = Math.max(1, Math.ceil((resetAt - now) / 1000));
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({
          success: false,
          code: 'RATE_LIMITED',
          message: 'Too many requests. Please wait a moment and try again.',
        });
      }
    } catch (err) {
      console.error(`[RateLimit:${name}] Shared store error, allowing request:`, err.message);
    }

    return next();
  };
}

module.exports = { rateLimit };
