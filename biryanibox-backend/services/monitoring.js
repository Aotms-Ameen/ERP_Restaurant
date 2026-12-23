// Optional error monitoring. When SENTRY_DSN is not configured this module is
// a no-op and the Sentry SDK is never loaded, so local/offline runs stay lean.
let sentry = null;

const dsn = () => String(process.env.SENTRY_DSN || '').trim();

function initErrorMonitoring() {
  if (sentry || !dsn()) return Boolean(sentry);
  try {
    // Loaded lazily so an unset DSN costs nothing at startup.
    sentry = require('@sentry/node');
    sentry.init({
      dsn: dsn(),
      environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'production',
      release: process.env.RENDER_GIT_COMMIT || undefined,
      tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0) || 0,
      sendDefaultPii: false,
    });
    console.log('[Monitoring] Sentry error monitoring enabled');
    return true;
  } catch (err) {
    sentry = null;
    console.error('[Monitoring] Sentry init failed:', err.message);
    return false;
  }
}

// Must be called after every route is mounted and before our own errorHandler.
function attachExpressErrorHandler(app) {
  if (sentry && app && typeof sentry.setupExpressErrorHandler === 'function') {
    sentry.setupExpressErrorHandler(app);
  }
}

function captureError(error, context) {
  if (!sentry) return;
  try {
    sentry.captureException(error, context ? { extra: context } : undefined);
  } catch {
    // Monitoring must never break the request path.
  }
}

module.exports = { initErrorMonitoring, attachExpressErrorHandler, captureError };
