import React, { useCallback, useEffect, useRef, useState } from 'react';

// Press-and-hold confirmation. Fills red while held; releasing/cancelling
// before the hold completes resets without calling onConfirm.
export default function HoldToDeleteButton({
  onConfirm,
  disabled = false,
  holdMs = 1000,
  className = '',
  children,
  holdLabel = 'Keep holding…',
  ariaLabel,
  title,
}) {
  const [holding, setHolding] = useState(false);
  const [progress, setProgress] = useState(0);
  const rafRef = useRef(0);
  const startAtRef = useRef(0);
  const firedRef = useRef(false);
  const holdingRef = useRef(false);

  const cancel = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    holdingRef.current = false;
    setHolding(false);
    setProgress(0);
    startAtRef.current = 0;
  }, []);

  const begin = useCallback(() => {
    if (disabled || holdingRef.current) return;
    firedRef.current = false;
    holdingRef.current = true;
    startAtRef.current = performance.now();
    setHolding(true);
    setProgress(0);

    const tick = (now) => {
      const p = Math.min(1, (now - startAtRef.current) / holdMs);
      setProgress(p);
      if (p >= 1) {
        rafRef.current = 0;
        holdingRef.current = false;
        if (!firedRef.current) {
          firedRef.current = true;
          setHolding(false);
          setProgress(0);
          onConfirm?.();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, holdMs, onConfirm]);

  useEffect(() => () => cancel(), [cancel]);

  const handleKeyDown = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      begin();
    } else if (e.key === 'Escape') {
      cancel();
    }
  };

  const handleKeyUp = (e) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      if (!firedRef.current) cancel();
    }
  };

  return (
    <button
      type="button"
      className={`micro-hold ${holding ? 'is-holding' : ''} ${className}`.trim()}
      style={{ '--micro-hold': `${Math.round(progress * 100)}%` }}
      disabled={disabled}
      title={title || 'Press and hold to delete'}
      aria-label={ariaLabel || (holding ? holdLabel : title || 'Press and hold to delete')}
      onPointerDown={(e) => {
        if (disabled) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
        begin();
      }}
      onPointerUp={(e) => {
        try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
        if (!firedRef.current) cancel();
      }}
      onPointerCancel={cancel}
      onPointerLeave={() => { if (!firedRef.current) cancel(); }}
      onKeyDown={handleKeyDown}
      onKeyUp={handleKeyUp}
      onBlur={() => { if (!firedRef.current) cancel(); }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span className="micro-hold__fill" aria-hidden="true" />
      <span className="micro-hold__body">{holding ? holdLabel : children}</span>
    </button>
  );
}
