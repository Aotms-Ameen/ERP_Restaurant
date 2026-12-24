import React from 'react';

// Animated success / failure checkmark with a progress ring.
// Colour is inherited (currentColor) so existing brand / semantic colours stay.
export default function SuccessCheck({
  size = 56,
  variant = 'success',
  play = true,
  ring = true,
  className = '',
  strokeWidth = 3.6,
  label,
}) {
  const ok = variant !== 'fail';
  const color = ok
    ? 'var(--micro-ok, #16a34a)'
    : 'var(--micro-fail, #e11d48)';

  return (
    <span
      className={`micro-check ${ok ? 'is-ok' : 'is-fail'} ${play ? 'is-playing' : ''} ${className}`.trim()}
      style={{ width: size, height: size, color }}
      role="img"
      aria-label={label || (ok ? 'Success' : 'Failed')}
    >
      <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden="true">
        {ring && (
          <circle
            className="micro-check__ring"
            cx="32"
            cy="32"
            r="28"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="176"
          />
        )}
        {ok ? (
          <path
            className="micro-check__mark"
            d={ring ? 'M19 33.5 L28.5 43 L46 23.5' : 'M14 34 L27 47 L50 21'}
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="48"
          />
        ) : (
          <path
            className="micro-check__mark micro-check__x"
            d={ring ? 'M23 23 L41 41 M41 23 L23 41' : 'M16 16 L48 48 M48 16 L16 48'}
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray="60"
          />
        )}
      </svg>
    </span>
  );
}
