// The two chart pieces the template screens need, hand-rolled in SVG.
//
// The reference dashboard has four cards; this feature uses two of them — the
// multi-line trend that a template's sent/delivered/read curves are drawn on,
// and the KPI tile that carries a cost figure. Pulling in a chart library for
// two shapes would be an extra dependency this port does not need.
//
// Every colour is a prop or a `--gl-*` token. Nothing here reads Tailwind or
// shadcn variables, because those do not exist in this dashboard.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

export const CHART_COLORS = {
  /* Series draw on white cards, so the first one is the brand orange itself. */
  accent: 'var(--gl-accent)',
  info: 'var(--gl-info)',
  success: 'var(--gl-success)',
};

const fmt = (n) => Math.round(n).toLocaleString('en-US');

// The dashboard's mono face is not installed here; the browser's own fixed
// pitch is used so figures still line up under each other.
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

/** Measures the box it is attached to, so the chart can fill its cell. */
function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const observer = new ResizeObserver(([entry]) => {
      const w = Math.round(entry.contentRect.width);
      const h = Math.round(entry.contentRect.height);
      setSize((was) => (was.w === w && was.h === h ? was : { w, h }));
    });

    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  return [ref, size];
}

/** Smooth path through points (catmull-rom as cubic beziers). */
function smooth(points) {
  const n = points.length;
  if (n < 2) return '';

  const at = (i) => points[Math.max(0, Math.min(n - 1, i))];
  let d = `M${points[0][0]},${points[0][1]}`;

  for (let i = 0; i < n - 1; i += 1) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const k = 0.18;
    d += `C${p1[0] + (p2[0] - p0[0]) * k},${p1[1] + (p2[1] - p0[1]) * k} ${p2[0] - (p3[0] - p1[0]) * k},${p2[1] - (p3[1] - p1[1]) * k} ${p2[0]},${p2[1]}`;
  }

  return d;
}

/**
 * A pointer tooltip pinned to the viewport. It measures itself once it has
 * content so it can flip sides near an edge instead of running off screen.
 */
function useTip() {
  const api = useRef(null);
  const [tip, setTip] = useState(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const box = useRef(null);

  useEffect(() => {
    api.current = {
      show: (x, y, next) => setTip({ ...next, x, y }),
      hide: () => setTip(null),
    };

    return () => {
      api.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    if (!tip || !box.current) return;

    const rect = box.current.getBoundingClientRect();
    let left = tip.x + 14;
    let top = tip.y - rect.height - 12;

    if (left + rect.width > window.innerWidth - 8) left = tip.x - rect.width - 14;
    if (top < 8) top = tip.y + 16;

    setPos({ left, top });
  }, [tip]);

  const node = (
    <div
      ref={box}
      role="tooltip"
      style={{
        position: 'fixed',
        zIndex: 50,
        pointerEvents: 'none',
        whiteSpace: 'nowrap',
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        boxShadow: 'var(--gl-shadow-3)',
        padding: '8px 10px',
        fontSize: 11.5,
        color: 'var(--gl-ink)',
        opacity: tip ? 1 : 0,
        transition: 'opacity 150ms ease',
        left: pos.left,
        top: pos.top,
      }}
    >
      {tip ? (
        <>
          <div style={{ marginBottom: 4, color: 'var(--gl-ink-muted)' }}>{tip.title}</div>
          {tip.rows.map((row) => (
            <div
              key={row.label}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--gl-ink-muted)' }}>
                {row.color ? (
                  <i
                    aria-hidden="true"
                    style={{
                      display: 'inline-block',
                      width: 8,
                      height: 8,
                      borderRadius: 2,
                      background: row.color,
                    }}
                  />
                ) : null}
                {row.label}
              </span>
              <b style={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', fontFamily: MONO }}>
                {row.value}
              </b>
            </div>
          ))}
        </>
      ) : null}
    </div>
  );

  return { api, node };
}

/* ---------------- card chrome ---------------- */

export function ChartCard({ title, meta, children, footer, className }) {
  return (
    <div
      className={className}
      style={{ display: 'flex', height: '100%', minHeight: 0, flexDirection: 'column', gap: 12, padding: 16 }}
    >
      <div style={{ display: 'flex', flexShrink: 0, alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 13, fontWeight: 600, letterSpacing: '-0.01em', color: 'var(--gl-ink-strong)' }}>
          {title}
        </h2>
        {meta}
      </div>
      {children}
      {footer}
    </div>
  );
}

/* ---------------- multi-series trend ---------------- */

/**
 * Several lines sharing one axis and one x scale.
 *
 * The single-series trend card answers "how many"; this answers "which of
 * these is moving", which is what a template's sent/delivered/read curves are
 * for. The top of the axis is rounded up to a readable step so the gridlines
 * name numbers a human would have chosen.
 */
export function MultiTrendCard({ title, meta, note, series, className }) {
  const [ref, { w: W, h: H }] = useSize();
  const [hover, setHover] = useState(null);
  const { api, node } = useTip();

  const count = series.reduce((most, line) => Math.max(most, line.points.length), 0);
  const peak = series.reduce(
    (most, line) => Math.max(most, ...line.points.map((point) => point.value)),
    0,
  );
  const max = niceMax(peak);

  const padLeft = 38;
  const padRight = 14;
  const top = 10;
  const bottom = 22;
  const wide = Math.max(1, W - padLeft - padRight);
  const tall = Math.max(1, H - top - bottom);
  const x = (index) => padLeft + (index / Math.max(1, count - 1)) * wide;
  const y = (value) => top + (1 - value / max) * tall;

  const ticks = [0, 0.25, 0.5, 0.75, 1].map((share) => Math.round(max * share));

  const move = (event) => {
    const svg = event.currentTarget.ownerSVGElement;
    if (!svg || count === 0) return;

    const rect = svg.getBoundingClientRect();
    const index = Math.max(
      0,
      Math.min(count - 1, Math.round(((event.clientX - rect.left - padLeft) / wide) * (count - 1))),
    );

    setHover(index);
    api.current?.show(rect.left + x(index), rect.top + 12, {
      title: series[0]?.points[index]?.label ?? '',
      rows: series.map((line) => ({
        label: line.label,
        value: fmt(line.points[index]?.value ?? 0),
        color: line.color,
      })),
    });
  };

  return (
    <ChartCard title={title} meta={meta} className={className}>
      <div
        ref={ref}
        style={{
          position: 'relative',
          minHeight: 0,
          flex: 1,
          overflow: 'hidden',
          borderRadius: 'var(--gl-r-lg)',
          border: '1px solid var(--gl-line)',
          background: 'var(--gl-surface-subtle)',
        }}
      >
        {W > 0 && H > 0 ? (
          <svg
            width={W}
            height={H}
            role="img"
            aria-label={`${title}: ${series.map((line) => line.label).join(', ')}`}
            style={{ display: 'block' }}
          >
            {ticks.map((tick) => (
              <g key={tick}>
                <line
                  x1={padLeft}
                  x2={W - padRight}
                  y1={y(tick)}
                  y2={y(tick)}
                  stroke="var(--gl-line)"
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y(tick) + 3}
                  textAnchor="end"
                  fontSize={10}
                  fill="var(--gl-ink-faint)"
                  style={{ fontFamily: MONO }}
                >
                  {tick >= 1000 ? `${(tick / 1000).toFixed(tick % 1000 === 0 ? 0 : 1)}K` : tick}
                </text>
              </g>
            ))}

            {series.map((line) => {
              const points = line.points.map((point, index) => [x(index), y(point.value)]);
              const last = points[points.length - 1];

              if (!last) return null;

              return (
                <g key={line.label}>
                  {/* Two or more points curve; a single day is a dot, not a path. */}
                  {points.length > 1 ? (
                    <path
                      d={smooth(points)}
                      fill="none"
                      stroke={line.color}
                      strokeWidth={2.2}
                      strokeLinecap="round"
                    />
                  ) : null}
                  <circle cx={last[0]} cy={last[1]} r={3} fill={line.color} stroke="var(--gl-surface)" strokeWidth={1.5} />
                </g>
              );
            })}

            {hover !== null ? (
              <g>
                <line
                  x1={x(hover)}
                  x2={x(hover)}
                  y1={top}
                  y2={H - bottom}
                  stroke="var(--gl-line-strong)"
                  strokeWidth={1}
                />
                {series.map((line) => {
                  const point = line.points[hover];

                  return point ? (
                    <circle
                      key={line.label}
                      cx={x(hover)}
                      cy={y(point.value)}
                      r={3.5}
                      fill={line.color}
                      stroke="var(--gl-surface)"
                      strokeWidth={1.5}
                    />
                  ) : null;
                })}
              </g>
            ) : null}

            {/* Three date labels: the ends and the middle, so the window reads. */}
            {[0, Math.floor((count - 1) / 2), count - 1]
              .filter((index, at, all) => index >= 0 && all.indexOf(index) === at)
              .map((index) => (
                <text
                  key={index}
                  x={x(index)}
                  y={H - 6}
                  textAnchor={index === 0 ? 'start' : index === count - 1 ? 'end' : 'middle'}
                  fontSize={10}
                  fill="var(--gl-ink-faint)"
                  style={{ fontFamily: MONO }}
                >
                  {series[0]?.points[index]?.label ?? ''}
                </text>
              ))}

            <rect
              width={W}
              height={H}
              fill="transparent"
              onPointerMove={move}
              onPointerLeave={() => {
                setHover(null);
                api.current?.hide();
              }}
            />
          </svg>
        ) : null}
      </div>

      <div
        style={{
          display: 'flex',
          flexShrink: 0,
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 12,
          rowGap: 4,
          fontSize: 11,
          color: 'var(--gl-ink-muted)',
        }}
      >
        {series.map((line) => (
          <span key={line.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <i
              aria-hidden="true"
              style={{ display: 'inline-block', height: 2, width: 12, borderRadius: 2, background: line.color }}
            />
            {line.label}
          </span>
        ))}
        {note ? <span style={{ marginLeft: 'auto' }}>{note}</span> : null}
      </div>
      {node}
    </ChartCard>
  );
}

/** Rounds an axis top up to 1, 2, 2.5 or 5 times a power of ten. */
function niceMax(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;

  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= value) ?? 10;

  return step * magnitude;
}

/* ---------------- KPI tile ---------------- */

/**
 * One big figure with a small label and a sentence saying what it counts.
 * The icon sits in a tinted square whose colour names the accent, so three
 * tiles in a row read as three different measures at a glance.
 */
export function KpiTile({ label, value, hint, icon: Icon, accent = 'brand' }) {
  const tints =
    accent === 'brand'
      ? { background: 'var(--gl-accent-soft)', color: 'var(--gl-accent)' }
      : accent === 'blue'
        ? { background: 'var(--gl-info-soft)', color: 'var(--gl-info)' }
        : accent === 'lime'
          ? { background: 'var(--gl-success-soft)', color: 'var(--gl-success)' }
          : { background: 'var(--gl-surface-sunken)', color: 'var(--gl-ink-muted)' };

  return (
    <div
      style={{
        display: 'flex',
        height: '100%',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 12,
        padding: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
        <p
          style={{
            margin: 0,
            fontSize: 11,
            fontWeight: 600,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: 'var(--gl-ink-muted)',
          }}
        >
          {label}
        </p>
        <span
          style={{
            display: 'grid',
            placeItems: 'center',
            width: 32,
            height: 32,
            flexShrink: 0,
            borderRadius: 'var(--gl-r-md)',
            ...tints,
          }}
        >
          <Icon size={16} aria-hidden="true" />
        </span>
      </div>
      <div>
        <p
          style={{
            margin: 0,
            fontSize: 30,
            lineHeight: 1,
            fontWeight: 600,
            letterSpacing: '-0.03em',
            color: 'var(--gl-ink-strong)',
            fontVariantNumeric: 'tabular-nums',
            fontFamily: MONO,
          }}
        >
          {value}
        </p>
        <p
          style={{
            margin: '6px 0 0',
            fontSize: 11,
            lineHeight: 1.45,
            color: 'var(--gl-ink-muted)',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {hint}
        </p>
      </div>
    </div>
  );
}
