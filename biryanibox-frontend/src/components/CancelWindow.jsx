import { useEffect, useState } from 'react';
import { AlertCircle, Loader, PencilLine, Timer, Trash2 } from 'lucide-react';
import { ordersAPI } from '../services/api';

// The server owns the window; these values only drive the clock before the
// first poll answers, and keep the bar smooth while it ticks.
const DEFAULT_WINDOW_SECONDS = 120;

const pad = (n) => String(Math.max(0, n)).padStart(2, '0');

/**
 * Live mm:ss window that lets a customer cancel — or put the lines back in the
 * cart and "change" — the order they just placed. Renders nothing once the
 * order left the window, was cancelled, or was paid.
 */
const CancelWindow = ({ order, onDone, className = '' }) => {
  const orderId = order?._id || order?.id;
  const status = order?.status;
  const windowSeconds = Number(order?.cancel_window_seconds) || DEFAULT_WINDOW_SECONDS;

  const createdMs = new Date(order?.created_at || Date.now()).getTime();
  const deadlineMs = order?.cancel_deadline
    ? new Date(order.cancel_deadline).getTime()
    : (Number.isFinite(createdMs) ? createdMs : Date.now()) + windowSeconds * 1000;

  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(null);        // 'change' | 'cancel' while the request runs
  // Cancel asks for an explicit confirmation (Keep order / Yes, cancel) instead
  // of a vague two-tap toggle.
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const secondsLeft = Math.max(0, Math.ceil((deadlineMs - now) / 1000));
  const paid = ['paid', 'refunded'].includes(order?.payment_status);
  const inWindow = ['pending', 'pending_confirmation'].includes(status) && !paid && order?.can_cancel !== false;

  if (!orderId || !inWindow || secondsLeft <= 0) return null;

  const run = async (mode) => {
    if (busy) return;
    setBusy(mode);
    setError('');
    try {
      const res = await ordersAPI.cancel(orderId, { reason: mode === 'change' ? 'change_order' : 'changed_mind' });
      onDone?.(mode, res?.data || {});
    } catch (err) {
      setError(err?.message || 'Could not cancel this order — please talk to our staff.');
      setBusy(null);
      setConfirmOpen(false);
    }
  };

  const handleChange = () => {
    setConfirmOpen(false);
    setError('');
    run('change');
  };

  const handleCancelAsk = () => {
    if (busy) return;
    setError('');
    setConfirmOpen(true);
  };

  const handleCancelConfirm = () => {
    if (busy) return;
    run('cancel');
  };

  const handleCancelKeep = () => {
    if (busy) return;
    setConfirmOpen(false);
    setError('');
  };

  const pct = Math.max(0, Math.min(100, Math.round((secondsLeft / windowSeconds) * 100)));

  return (
    <div className={`rounded-2xl border border-amber-500/30 bg-amber-500/[0.07] px-4 py-3.5 ${className}`}
      role="group" aria-label="Change or cancel this order">
      <div className="flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-amber-300">
          <Timer size={11} className="shrink-0" />
          {/* 390px cannot fit the full phrase beside the mm:ss — the short form
              is the same promise in fewer glyphs. */}
          <span className="truncate">
            <span className="sm:hidden">2-min window</span>
            <span className="hidden sm:inline">Change or cancel — 2 min window</span>
          </span>
        </span>
        <span className="shrink-0 tabular-nums text-base font-black leading-none text-white" role="timer" aria-live="off">
          {pad(Math.floor(secondsLeft / 60))}:{pad(secondsLeft % 60)}
        </span>
      </div>

      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-500 ${secondsLeft <= 20 ? 'bg-red-400' : 'bg-amber-400'}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* /50 rather than /45: the light cart theme remaps the standard opacity
          steps, and an unlisted one would leave white ink on a cream card. */}
      <p className="mt-2 text-[11px] font-semibold leading-snug text-white/50">
        Nothing is cooking yet — change or cancel now and nothing is charged.
      </p>

      {error && (
        <p className="mt-2 flex items-start gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] font-bold text-red-300" role="alert">
          <AlertCircle size={13} className="mt-px shrink-0" /> {error}
        </p>
      )}

      <div className="mt-3">
        {confirmOpen ? (
          <div
            role="alertdialog"
            aria-label="Confirm cancel order"
            className="rounded-xl border border-red-500/50 bg-red-500/15 p-3"
          >
            <p className="text-xs font-black text-red-200">Cancel this order?</p>
            <p className="mt-1 text-[11px] font-semibold leading-snug text-white/60">
              The kitchen has not started cooking — nothing will be charged. This cannot be undone.
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCancelKeep}
                disabled={!!busy}
                className="rounded-xl border border-white/15 bg-white/5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white transition-all hover:bg-white/10 disabled:opacity-50"
              >
                Keep order
              </button>
              <button
                type="button"
                onClick={handleCancelConfirm}
                disabled={!!busy}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-red-500/60 bg-red-500/25 py-2.5 text-[10px] font-black uppercase tracking-widest text-red-100 transition-all hover:bg-red-500/40 disabled:opacity-50"
              >
                {busy === 'cancel' ? <Loader size={13} className="animate-spin" /> : <Trash2 size={13} />}
                {busy === 'cancel' ? 'Cancelling…' : 'Yes, cancel'}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleChange}
              disabled={!!busy}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 text-[10px] font-black uppercase tracking-widest text-white transition-all hover:border-amber-400/60 hover:bg-amber-500/10 disabled:opacity-50"
            >
              {busy === 'change' ? <Loader size={13} className="animate-spin" /> : <PencilLine size={13} />}
              Change order
            </button>
            <button
              type="button"
              onClick={handleCancelAsk}
              disabled={!!busy}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-red-500/40 bg-red-500/10 py-2.5 text-[10px] font-black uppercase tracking-widest text-red-300 transition-all hover:bg-red-500/20 disabled:opacity-50"
            >
              {busy === 'cancel' ? <Loader size={13} className="animate-spin" /> : <Trash2 size={13} />}
              Cancel order
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default CancelWindow;
