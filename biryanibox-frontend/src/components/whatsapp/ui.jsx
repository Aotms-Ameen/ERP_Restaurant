// Shared pieces for the WhatsApp Automation module. Every screen is built from
// the dashboard's own glass primitives (gl-*) so the module reads as part of the
// ERP rather than a transplanted product.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, ToggleLeft, ToggleRight } from 'lucide-react';

/** Owner/manager screen header: eyebrow, title, one-line purpose, actions. */
export const Pane = ({ eyebrow, title, description, actions, children }) => (
  <div className="gl-stack" style={{ gap: 16 }}>
    <div className="gl-section-head" style={{ marginBottom: 0 }}>
      <div style={{ minWidth: 0 }}>
        {eyebrow && <span className="gl-eyebrow">{eyebrow}</span>}
        <h3 className="gl-h3">{title}</h3>
        {description && <p className="gl-muted" style={{ marginTop: 4, fontSize: 13 }}>{description}</p>}
      </div>
      {actions && <div className="gl-row" style={{ gap: 8 }}>{actions}</div>}
    </div>
    {children}
  </div>
);

/** One KPI tile; `ink`/`soft` follow the dashboard's per-metric colour code. */
export const Kpi = ({ label, value, ink = 'var(--gl-ink-strong)', soft = 'var(--gl-surface-sunken)', icon: Icon }) => (
  <div className="gl-kpi" style={{ minWidth: 0 }}>
    <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
      <span className="gl-kpi__label" style={{ minWidth: 0 }}>{label}</span>
      {Icon && (
        <span
          className="hidden sm:flex"
          style={{ width: 26, height: 26, borderRadius: 'var(--gl-r-xs)', background: soft, color: ink, alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}
        >
          <Icon size={14} />
        </span>
      )}
    </div>
    <span className="gl-kpi__value" style={{ color: ink }}>{value}</span>
  </div>
);

export const Field = ({ label, help, children }) => (
  <div className="gl-field">
    <span className="gl-label">{label}</span>
    {children}
    {help && <span className="gl-help">{help}</span>}
  </div>
);

export const INPUT = 'gl-input';
export const SELECT = 'gl-select';
export const TEXTAREA = 'gl-textarea';

/** The dashboard's own switch idiom: an icon button that announces its state. */
export const Toggle = ({ checked, onChange, label, help }) => (
  <button
    type="button"
    onClick={() => onChange(!checked)}
    aria-pressed={checked}
    className="gl-row"
    style={{
      gap: 12, width: '100%', textAlign: 'left', padding: '10px 12px',
      borderRadius: 'var(--gl-r-md)', border: '1px solid var(--gl-line)',
      background: checked ? 'var(--gl-accent-soft)' : 'var(--gl-surface)',
      cursor: 'pointer',
    }}
  >
    {checked
      ? <ToggleRight size={22} style={{ color: 'var(--gl-accent)', flexShrink: 0 }} />
      : <ToggleLeft size={22} style={{ color: 'var(--gl-ink-faint)', flexShrink: 0 }} />}
    <span style={{ minWidth: 0 }}>
      <span style={{ display: 'block', fontWeight: 700, fontSize: 13, color: 'var(--gl-ink-strong)' }}>{label}</span>
      {help && <span className="gl-muted" style={{ display: 'block', fontSize: 11, marginTop: 2 }}>{help}</span>}
    </span>
  </button>
);

/** Tone per status string; unknown values fall back to neutral. */
const TONES = {
  connected: 'success', approved: 'success', sent: 'success', read: 'success', active: 'success', open: 'success',
  pending: 'warning', draft: 'neutral', sending: 'warning', scheduled: 'info', delivered: 'info', received: 'info', closed: 'neutral',
  cancelled: 'neutral', skipped: 'neutral', queued: 'neutral',
  unconfirmed: 'warning',
  error: 'error', failed: 'error', rejected: 'error', disconnected: 'error',
};

export const Status = ({ value }) => (
  <span className={`gl-badge gl-badge--${TONES[String(value).toLowerCase()] || 'neutral'}`}>
    {String(value || '—').replace(/_/g, ' ')}
  </span>
);

export const Empty = ({ icon: Icon, title, body, action }) => (
  <div className="gl-empty" style={{ padding: '32px 20px', textAlign: 'center' }}>
    {Icon && <Icon size={26} style={{ margin: '0 auto 10px', color: 'var(--gl-ink-faint)' }} />}
    <p style={{ fontWeight: 800, color: 'var(--gl-ink-strong)', fontSize: 14 }}>{title}</p>
    {body && <p className="gl-muted" style={{ fontSize: 12, maxWidth: 420, margin: '6px auto 0' }}>{body}</p>}
    {action && <div style={{ marginTop: 14 }}>{action}</div>}
  </div>
);

export const Loading = ({ rows = 3 }) => (
  <div className="gl-stack" style={{ gap: 8 }}>
    {Array.from({ length: rows }).map((_, index) => (
      <div key={index} className="gl-skeleton" style={{ height: 44, borderRadius: 'var(--gl-r-md)' }} />
    ))}
  </div>
);

/** Success / failure banner. `tone` is 'ok' or 'bad'. */
export const Flash = ({ flash, onDismiss }) => {
  if (!flash) return null;
  const ok = flash.tone === 'ok';
  return (
    <div
      className="gl-row"
      role="status"
      style={{
        gap: 10, padding: '10px 12px', borderRadius: 'var(--gl-r-md)', alignItems: 'flex-start',
        background: ok ? 'var(--gl-success-soft)' : 'var(--gl-error-soft)',
        border: `1px solid ${ok ? 'var(--gl-success)' : 'var(--gl-error)'}`,
      }}
    >
      {ok
        ? <CheckCircle2 size={16} style={{ color: 'var(--gl-success)', flexShrink: 0, marginTop: 1 }} />
        : <AlertCircle size={16} style={{ color: 'var(--gl-error)', flexShrink: 0, marginTop: 1 }} />}
      <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: ok ? '#15803d' : '#b91c1c', wordBreak: 'break-word' }}>
        {flash.text}
      </span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="gl-btn gl-btn-ghost gl-btn-sm" style={{ padding: '0 6px' }}>✕</button>
      )}
    </div>
  );
};

/**
 * Loads on mount (and when `reload` is called). `silent` refreshes keep the
 * current data on screen instead of flashing skeletons over it.
 */
export const useLoader = (load, deps = []) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const saved = useRef(load);
  useEffect(() => { saved.current = load; }, [load]);

  const run = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError('');
    try {
      const answer = await saved.current();
      setData(answer?.data ?? answer ?? null);
    } catch (err) {
      setError(err.message || 'Could not load this screen');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { run(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, deps);

  return { data, setData, loading, error, reload: run };
};

/** Wraps a mutating call so every screen shows the same banner on failure. */
export const useAction = () => {
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(null);

  const run = useCallback(async (task, successText) => {
    setBusy(true);
    setFlash(null);
    try {
      const result = await task();
      if (successText) setFlash({ tone: 'ok', text: successText });
      return result;
    } catch (err) {
      setFlash({ tone: 'bad', text: err.message || 'That did not work' });
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  return { busy, flash, setFlash, run };
};

export const Busy = ({ busy }) => (busy ? <Loader2 size={15} className="animate-spin" /> : null);

export const timeAgo = (value) => {
  if (!value) return '—';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return '—';
  const diff = Math.max(0, Date.now() - then);
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

export const when = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

/**
 * A clock that ticks.
 *
 * A countdown that only updates when something else re-renders is a countdown
 * that lies between those renders, so the deadline gets a timer of its own. The
 * interval is a parameter because a caller may want a cheap idle rate.
 */
export const useNow = (intervalMs = 1000) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);

  return now;
};

/** Hours:minutes:seconds, rounded down — the shape a deadline is read in. */
export const countdown = (ms) => {
  const total = Math.max(0, Math.floor(Number(ms) / 1000) || 0);
  const pad = (value) => String(value).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
};

/** Splits a phone into the readable form the inbox header shows. */
export const prettyPhone = (raw) => {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  return digits ? `+${digits}` : '—';
};
