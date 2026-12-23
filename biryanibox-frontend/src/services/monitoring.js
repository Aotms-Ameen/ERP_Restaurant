// Optional error monitoring. When VITE_SENTRY_DSN is not set at build time the
// Sentry SDK is never downloaded or initialized. The dynamic import keeps the
// monitoring bundle out of the main entry chunk.
const DSN = String(import.meta.env.VITE_SENTRY_DSN || '').trim();

let sentry = null;
let started = false;

export async function initMonitoring() {
  if (!DSN || started) return;
  started = true;
  try {
    const Sentry = await import('@sentry/react');
    Sentry.init({
      dsn: DSN,
      environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
      release: import.meta.env.VITE_APP_RELEASE || undefined,
      tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE || 0) || 0,
      replaysSessionSampleRate: 0,
      replaysOnErrorSampleRate: 0,
      sendDefaultPii: false,
    });
    sentry = Sentry;
  } catch (err) {
    console.warn('[Monitoring] Sentry init failed:', err?.message || err);
  }
}

export function reportError(error, context) {
  if (!sentry) return;
  try {
    sentry.captureException(error, context ? { extra: context } : undefined);
  } catch {
    // Monitoring must never break the app.
  }
}
