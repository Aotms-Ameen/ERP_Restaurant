// Baseline security headers for the API (audit A-06), applied without adding
// a dependency. The SPA's own headers are declared in
// biryanibox-frontend/vercel.json — this only covers JSON/upload responses.
const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // TLS terminates at Cloudflare/Render, so req.secure is only true behind the
  // proxy header; HSTS is still the right signal for the browser to send.
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  }
  next();
};

module.exports = { securityHeaders };
