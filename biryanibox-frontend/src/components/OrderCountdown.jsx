import { useEffect, useState } from 'react';
import { Timer, PartyPopper } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';

// Statuses where the clock stops and we report the total time instead.
const TERMINAL = ['served', 'paid', 'delivered', 'collected', 'picked_up', 'cancelled'];

// Fallback kitchen windows, in minutes. The API wins when it sends one.
const COOK_BY_TYPE = { delivery: 20, pickup: 25, takeaway: 25, 'dine-in': 20 };

const BLAST_COLORS = ['#A2691B', '#D9A441', '#3F7A34', '#1D6FB8', '#B42318', '#6D28D9'];
// Deterministic ring of confetti so the burst never jitters between renders.
const PIECES = Array.from({ length: 18 }, (_, i) => {
  const angle = (i / 18) * Math.PI * 2;
  const reach = 58 + (i % 5) * 13;
  return {
    id: i,
    x: Math.round(Math.cos(angle) * reach),
    y: Math.round(Math.sin(angle) * reach * 0.55 + 20),
    rotate: (i % 2 ? 1 : -1) * (150 + (i % 4) * 70),
    delay: (i % 6) * 0.03,
    size: i % 3 === 0 ? 8 : 5,
    color: BLAST_COLORS[i % BLAST_COLORS.length],
  };
});

const pad = (n) => String(Math.max(0, n)).padStart(2, '0');

// A delivery keeps counting after the food leaves the kitchen, so the ride is
// part of the estimate: the pricing engine budgets ~3 min per km
// (services/deliveryPricingService.js).
const travelMinutesFor = (order) => {
  const km = Number(order?.distance_km);
  if (order?.order_type !== 'delivery' || !Number.isFinite(km) || km <= 0) return 0;
  return Math.max(5, Math.ceil(km * 3));
};

const etaMinutesFor = (order) => {
  const fromApi = Number(order?.eta_minutes ?? order?.estimated_cooking_minutes);
  const cook = Number.isFinite(fromApi) && fromApi > 0
    ? Math.round(fromApi)
    : (COOK_BY_TYPE[order?.order_type] ?? 20);
  return cook + travelMinutesFor(order);
};

// `updated_at` only moves on the last write, so prefer the real event stamps.
const finishMsFor = (order) =>
  new Date(
    order?.paid_at || order?.served_at || order?.cooking_completed_at || order?.updated_at || Date.now(),
  ).getTime();

const clockLabel = (ms) =>
  new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

/** One-shot confetti burst drawn inside the counter card. */
const PartyBlast = () => {
  const reduce = useReducedMotion();
  if (reduce) return null;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden="true">
      {PIECES.map((p) => (
        <motion.span
          key={p.id}
          className="absolute left-1/2 top-1/2 rounded-[1px]"
          style={{
            width: p.size,
            height: p.size,
            marginLeft: -p.size / 2,
            marginTop: -p.size / 2,
            backgroundColor: p.color,
          }}
          initial={{ x: 0, y: 0, opacity: 0.95, rotate: 0, scale: 1 }}
          animate={{ x: p.x, y: p.y, opacity: 0, rotate: p.rotate, scale: 0.35 }}
          transition={{ duration: 1.25, delay: p.delay, ease: 'easeOut' }}
        />
      ))}
    </div>
  );
};

/**
 * Live MM:SS counter for a customer order.
 * Counts down to the estimated ready time while the order is in flight, then
 * switches to the total time taken and fires a one-shot party blast.
 */
const OrderCountdown = ({ order, className = '' }) => {
  const startMs = new Date(order?.created_at || Date.now()).getTime();
  const done = TERMINAL.includes(order?.status);
  const cancelled = order?.status === 'cancelled';
  const [now, setNow] = useState(() => Date.now());
  const [blasting, setBlasting] = useState(false);

  useEffect(() => {
    if (done) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [done, order?._id]);

  // Celebrate once per order per tab — a refresh should not re-fire the burst.
  useEffect(() => {
    if (!done || cancelled) return undefined;
    const key = `bb_party_${order?._id || order?.order_number || 'na'}`;
    try {
      if (sessionStorage.getItem(key)) return undefined;
      sessionStorage.setItem(key, '1');
    } catch { /* private mode: still celebrate */ }
    setBlasting(true);
    const t = setTimeout(() => setBlasting(false), 1600);
    return () => clearTimeout(t);
  }, [done, cancelled, order?._id, order?.order_number]);

  if (!order || Number.isNaN(startMs)) return null;

  // The estimate starts when the chef accepts the order (start_cooking). Until
  // then the customer only waits — no ETA clock is shown for a pending order.
  const awaitingKitchen = !done && ['pending', 'pending_confirmation'].includes(order?.status);
  if (awaitingKitchen) {
    return (
      <div className={`relative overflow-hidden rounded-2xl border border-white/10 bg-secondary/40 px-4 py-3.5 ${className}`}>
        <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-white/40">
          <Timer size={11} className="shrink-0" />
          <span className="truncate">
            {order?.status === 'pending_confirmation' ? 'Waiting for restaurant confirmation' : 'Waiting for kitchen to accept'}
          </span>
        </div>
        <p className="mt-2 text-xs font-bold text-white/70">
          Estimated time will appear here once the chef accepts your order.
        </p>
      </div>
    );
  }

  const etaMin = etaMinutesFor(order);
  // The kitchen's clock starts when cooking starts, so a late start pushes the
  // ETA out instead of making us look overdue. Before that, count from placement.
  const cookedFromMs = new Date(order?.cooking_started_at || order?.created_at || Date.now()).getTime();
  const anchorMs = Number.isNaN(cookedFromMs) ? startMs : cookedFromMs;
  const etaMs = anchorMs + etaMin * 60 * 1000;
  // A finished order reports the time it actually took, not a countdown.
  const endMs = done ? finishMsFor(order) : now;
  const elapsedSec = Math.max(0, Math.floor((endMs - startMs) / 1000));
  const remainingSec = Math.max(0, Math.floor((etaMs - endMs) / 1000));
  const overdue = !done && remainingSec === 0;
  const shownSec = done || overdue ? elapsedSec : remainingSec;

  const cookedSec = Math.max(0, Math.floor((endMs - anchorMs) / 1000));
  const pct = Math.min(100, Math.round((cookedSec / (etaMin * 60)) * 100));
  const mm = pad(Math.floor(shownSec / 60));
  const ss = pad(shownSec % 60);

  // Only the finished states need a caption — the live branches build their own.
  const caption = cancelled ? 'Order cancelled' : 'Total time taken';

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-white/10 bg-secondary/40 px-4 py-3.5 ${className}`}>
      {done && blasting && !cancelled && <PartyBlast />}

      <div className="relative flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-white/40">
          {done ? <PartyPopper size={11} className="shrink-0" /> : <Timer size={11} className="shrink-0" />}
          <span className="truncate">
            {done
              ? caption
              : overdue
                ? (
                  <>
                    <span className="hidden sm:inline">Running past the estimate</span>
                    <span className="sm:hidden">Past estimate</span>
                  </>
                )
                : (
                  <>
                    <span className="hidden sm:inline">Estimated </span>time left
                  </>
                )}
          </span>
        </span>
        <span className="shrink-0 whitespace-nowrap text-[9px] font-black uppercase tracking-widest text-white/40">
          {cancelled ? '' : done ? 'Finished' : `ETA ${clockLabel(etaMs)}`}
        </span>
      </div>

      {/* The digits tick once a second — role=timer keeps it quiet for screen readers. */}
      <div className="relative mt-1.5 flex items-end gap-1.5" role="timer" aria-live="off">
        <span className="text-3xl font-black leading-none tabular-nums text-white">{mm}</span>
        <span className="mb-0.5 text-[9px] font-black uppercase tracking-widest text-white/40">min</span>
        <span className="ml-1 text-3xl font-black leading-none tabular-nums text-white">{ss}</span>
        <span className="mb-0.5 text-[9px] font-black uppercase tracking-widest text-white/40">sec</span>
        <span className="ml-auto mb-0.5 text-[10px] font-bold text-white/40">
          {done ? `placed ${clockLabel(startMs)}` : `${Math.min(pct, 100)}%`}
        </span>
      </div>

      <div className="relative mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            cancelled ? 'bg-red-500' : done ? 'bg-green-500' : overdue ? 'bg-primary/60' : 'bg-primary'
          }`}
          style={{ width: `${done ? 100 : pct}%` }}
        />
      </div>

      {done && (
        <div
          role="status"
          className={`relative mt-2.5 rounded-xl border px-3 py-2 ${
            cancelled ? 'border-red-500/30 bg-red-500/10' : 'border-green-500/30 bg-green-500/10'
          }`}
        >
          <p className={`text-center text-[11px] font-black uppercase tracking-widest ${cancelled ? 'text-red-400' : 'text-green-400'}`}>
            {cancelled ? 'Order cancelled' : '🎉 Party blast — order complete!'}
          </p>
          {!cancelled && (
            <p className="mt-0.5 text-center text-[10px] font-bold text-white/50">
              Thank you for dining with Biryani Box — enjoy your meal!
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default OrderCountdown;
