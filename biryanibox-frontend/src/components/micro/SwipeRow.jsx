import React, { useCallback, useRef, useState } from 'react';

// Pointer/touch swipe-left row with an accessible background action button.
// onArchive may return a Promise<boolean>; if it resolves to false the row
// snaps back instead of pretending the archive succeeded.
export default function SwipeRow({
  children,
  onArchive,
  disabled = false,
  archiveLabel = 'Archive',
  ariaLabel = 'Archive item',
  className = '',
}) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const dxRef = useRef(0);
  const state = useRef({ pointerId: null, startX: 0, startY: 0, axis: null, startDx: 0, width: 0, suppressClick: false, dragged: false });
  const threshold = 84;

  const setOffset = useCallback((value) => {
    dxRef.current = value;
    setDx(value);
  }, []);

  const snapBack = useCallback(() => {
    state.current.axis = null;
    state.current.pointerId = null;
    setDragging(false);
    setOffset(0);
  }, [setOffset]);

  const commitArchive = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setDragging(false);
    const width = state.current.width || 300;
    setOffset(-width);
    try {
      const ok = await onArchive?.();
      if (ok === false) {
        setBusy(false);
        setDragging(true);
        snapBack();
      }
    } catch {
      setBusy(false);
      setDragging(true);
      snapBack();
    }
    // On success the parent removes/unmounts this row.
  }, [busy, onArchive, setOffset, snapBack]);

  const onPointerDown = (e) => {
    if (disabled || busy) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const s = state.current;
    s.pointerId = e.pointerId;
    s.startX = e.clientX;
    s.startY = e.clientY;
    s.axis = null;
    s.startDx = dxRef.current;
    s.width = e.currentTarget.offsetWidth || 320;
    s.dragged = false;
  };

  const onPointerMove = (e) => {
    const s = state.current;
    if (s.pointerId !== e.pointerId) return;
    const mx = e.clientX - s.startX;
    const my = e.clientY - s.startY;
    if (!s.axis) {
      if (Math.abs(mx) < 7 && Math.abs(my) < 7) return;
      if (Math.abs(my) > Math.abs(mx)) {
        // Vertical gesture — let the list scroll.
        s.pointerId = null;
        return;
      }
      s.axis = 'x';
      setDragging(true);
      try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    }
    if (s.axis !== 'x') return;
    s.dragged = Math.abs(mx) > 5;
    const raw = s.startDx + mx;
    // Resist past the threshold a little; never allow dragging right.
    const min = -s.width * 0.72;
    const next = Math.max(min, Math.min(0, raw));
    setOffset(next);
  };

  const endDrag = (e) => {
    const s = state.current;
    if (s.pointerId !== e.pointerId) return;
    try { e.currentTarget.releasePointerCapture?.(e.pointerId); } catch {}
    const wasDragged = s.dragged;
    s.pointerId = null;
    s.axis = null;
    s.suppressClick = wasDragged;
    if (wasDragged) window.setTimeout(() => { state.current.suppressClick = false; }, 60);
    if (dxRef.current <= -threshold) {
      commitArchive();
    } else {
      snapBack();
    }
  };

  const reveal = () => {
    if (disabled || busy) return;
    state.current.width = state.current.width || 300;
    setDragging(true);
    setOffset(-threshold);
  };

  const revealed = dx <= -threshold + 4;

  return (
    <div
      className={`micro-swipe ${revealed ? 'is-revealed' : ''} ${className}`.trim()}
      onClickCapture={(e) => {
        if (state.current.suppressClick) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div className="micro-swipe__bg" aria-hidden={!revealed}>
        <button
          type="button"
          className="micro-swipe__bg-btn"
          disabled={disabled || busy}
          aria-label={ariaLabel}
          onFocus={reveal}
          onClick={(e) => {
            e.stopPropagation();
            commitArchive();
          }}
        >
          {archiveLabel}
        </button>
      </div>
      <div
        className={`micro-swipe__content ${dragging ? 'is-dragging' : 'is-snapping'}`}
        style={{ '--micro-swipe-x': `${dx}px` }}
      >
        {children}
      </div>
    </div>
  );
}
