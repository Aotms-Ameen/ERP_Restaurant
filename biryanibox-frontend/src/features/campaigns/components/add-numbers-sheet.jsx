import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/**
 * A right-hand sheet, the shape AOTMS slides in for adding recipients.
 *
 * The panel deliberately does not sit in the page flow: the recipients table
 * can be long, so a panel at the bottom of the page reads as though the button
 * did nothing at all. This slides in over the page instead, and the page
 * underneath keeps every number it already loaded.
 */

/** Everything a keyboard may land on, for the loop that keeps Tab inside. */
const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

export function AddNumbersSheet({ ariaLabel, eyebrow = 'Leads', onClose, subtitle, title, children }) {
  const panel = useRef(null);
  // The sheet is mounted only while it is open, so the close handler is read
  // through a ref: a new arrow function each render must not re-run the effect.
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const opener = document.activeElement;
    const overflow = document.body.style.overflow;

    // Nothing behind the sheet scrolls while it is open: on a phone that is
    // the difference between scrolling the list and scrolling the page.
    document.body.style.overflow = 'hidden';
    panel.current?.focus();

    function onKey(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close.current();
        return;
      }

      if (event.key !== 'Tab' || !panel.current) return;

      // The hidden file input answers the selector but cannot take focus, so
      // only what is actually on screen may close the loop.
      const items = [...panel.current.querySelectorAll(FOCUSABLE)].filter(
        (node) => node.offsetParent !== null,
      );

      if (items.length === 0) return;

      const first = items[0];
      const last = items[items.length - 1];

      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', onKey);

    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;

      // Focus goes back to the button that opened the sheet, not to the top
      // of the page.
      if (opener instanceof HTMLElement && opener !== document.body) opener.focus();
    };
  }, []);

  return createPortal(
    <div
      className="gl-sheet-backdrop"
      onMouseDown={(event) => {
        // The backdrop closes; a drag that ends on it does not, because the
        // press has to start there too.
        if (event.target === event.currentTarget) close.current();
      }}
    >
      <div
        aria-label={ariaLabel ?? title}
        aria-modal="true"
        className="gl-sheet"
        ref={panel}
        role="dialog"
        tabIndex={-1}
      >
        <div className="gl-sheet__head">
          <div style={{ minWidth: 0 }}>
            <span className="gl-eyebrow">{eyebrow}</span>
            <h2 className="gl-h3" style={{ margin: 0, fontSize: 16 }}>{title}</h2>
            {subtitle ? (
              <p className="gl-muted" style={{ margin: '4px 0 0', fontSize: 12, lineHeight: 1.55 }}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => close.current()} type="button">
            <X size={14} aria-hidden="true" />
            Close
          </button>
        </div>

        <div className="gl-sheet__body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
