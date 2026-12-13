import { Flame } from 'lucide-react';

// One source of truth for the heat scale. The database stores an integer 0–3 on
// `menu_items.spice_level` and, from now on, also on the order (`spiceness`), so
// every surface — Menu Master, POS, checkout, order lists — reads from here.
export const SPICE_LEVELS = [
  { value: 0, label: 'No heat', short: 'None', tint: '#64748b', soft: 'rgba(100, 116, 139, 0.10)' },
  { value: 1, label: 'Mild', short: 'Mild', tint: '#f59e0b', soft: 'rgba(245, 158, 11, 0.12)' },
  { value: 2, label: 'Medium', short: 'Medium', tint: '#ea580c', soft: 'rgba(234, 88, 12, 0.12)' },
  { value: 3, label: 'Hot', short: 'Hot', tint: '#dc2626', soft: 'rgba(220, 38, 38, 0.12)' },
];

export const MAX_SPICE = 3;

// Accepts the number used by menu items and the legacy string stored on orders
// ("mild" / "medium" / "hot"), which predates the numeric field.
export const normalizeSpice = (input) => {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return Math.max(0, Math.min(MAX_SPICE, Math.round(input)));
  }
  const word = String(input ?? '').trim().toLowerCase();
  if (['none', 'no', 'no heat', 'zero', '0', 'american', 'plain'].includes(word)) return 0;
  if (['mild', 'low', '1'].includes(word)) return 1;
  if (['hot', 'high', 'spicy', '3'].includes(word)) return 3;
  if (['medium', 'med', '2'].includes(word)) return 2;
  return 2;
};

export const spiceMeta = (input) => SPICE_LEVELS[normalizeSpice(input)];

/**
 * Compact heat indicator: three flames, the first `level` of them filled.
 * Replaces the old 🌶 emoji string, which had no accessible name and rendered
 * differently on every OS.
 */
export const SpiceMeter = ({ level = 0, size = 14, showLabel = false, className = '', muted = false, emptyColor = 'rgba(15, 23, 42, 0.20)' }) => {
  const value = normalizeSpice(level);
  const meta = SPICE_LEVELS[value];

  return (
    <span
      className={`gl-spice-meter ${className}`}
      role="img"
      aria-label={`Spice level: ${meta.label}`}
      title={`Spice level: ${meta.label}`}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 4,
        color: muted ? 'var(--gl-ink-faint)' : meta.tint,
        opacity: muted ? 0.75 : 1,
        lineHeight: 1,
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 1 }}>
        {Array.from({ length: MAX_SPICE }, (_, i) => {
          const on = i < value;
          return (
            <Flame
              key={i}
              size={size}
              strokeWidth={on ? 2.4 : 1.8}
              fill={on ? 'currentColor' : 'none'}
              style={{
                color: on ? meta.tint : emptyColor,
                flexShrink: 0,
              }}
            />
          );
        })}
      </span>
      {showLabel && (
        <span style={{ fontSize: Math.max(10, size - 3), fontWeight: 700, letterSpacing: '.01em' }}>
          {meta.label}
        </span>
      )}
    </span>
  );
};

/**
 * Segmented heat picker used by Menu Master and the customer checkout. Four
 * tiles rather than a <select> so the chosen heat is visible at a glance.
 */
export const SpicePicker = ({ value = 2, onChange, name = 'spice_level', disabled = false, compact = false }) => {
  const current = normalizeSpice(value);

  return (
    <div
      className="gl-spice-picker"
      role="radiogroup"
      aria-label="Spice level"
      style={{ display: 'grid', gridTemplateColumns: `repeat(${SPICE_LEVELS.length}, minmax(0, 1fr))`, gap: 8 }}
    >
      {SPICE_LEVELS.map(opt => {
        const active = current === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange?.(opt.value)}
            aria-label={`${opt.label} spice level`}
            className="gl-spice-picker__tile"
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: compact ? '8px 4px' : '10px 6px',
              borderRadius: 'var(--gl-r-sm)',
              border: `1px solid ${active ? opt.tint : 'var(--gl-line-strong)'}`,
              background: active ? opt.soft : 'var(--gl-surface)',
              boxShadow: active ? `inset 0 0 0 1px ${opt.tint}22` : 'none',
              color: active ? opt.tint : 'var(--gl-ink-muted)',
              cursor: disabled ? 'not-allowed' : 'pointer',
              transition: 'border-color .15s, background .15s, color .15s',
            }}
          >
            <SpiceMeter level={opt.value} size={compact ? 11 : 13} muted={!active && opt.value === 0} />
            <span style={{ fontSize: 11, fontWeight: active ? 800 : 600, letterSpacing: '.01em' }}>
              {opt.label}
            </span>
          </button>
        );
      })}
      <input type="hidden" name={name} value={current} readOnly />
    </div>
  );
};

export default SpiceMeter;
