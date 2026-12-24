// Global interaction FX — additive, delegated, zero re-renders.
//
// One runtime covers every page (customer, ERP, WhatsApp, POS, rider):
//   • ripple burst on press (uses the control's own text colour)
//   • one-shot spin on refresh / retry / sync icons
//   • truthful "Copied ✓" pill when the clipboard write actually resolves
//   • soft shake when a validation error / invalid field appears
//   • checkbox / radio selection pop
//
// All effects honour `prefers-reduced-motion` and can be opted out per control
// with `data-no-ripple`. The animation definitions live in styles/micro.css.

const RIPPLE_TARGETS = 'button, [role="button"], a.gl-btn, a.btn-primary';
const COPY_RE = /\bcopy\b/i;
const REFRESH_RE = /\b(refresh|retry|reload|sync|resync)\b/i;
const ANIM_COPIED = 'microCopiedPop';

let clipboardHooked = false;

export function installMotionFX(doc = typeof document === 'undefined' ? null : document) {
  if (!doc || !doc.body) return () => {};

  const win = typeof window !== 'undefined' ? window : null;
  const motionQuery = win && win.matchMedia ? win.matchMedia('(prefers-reduced-motion: reduce)') : null;
  const reduced = () => Boolean(motionQuery && motionQuery.matches);

  let lastCopyButton = null;

  const spawnRipple = (target, event) => {
    if (reduced()) return;
    if (target.disabled || target.getAttribute('aria-disabled') === 'true') return;
    if (target.dataset.noRipple !== undefined) return;
    if (target.classList.contains('micro-hold') || target.closest('.micro-swipe')) return;
    const rect = target.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const size = Math.max(rect.width, rect.height) * 1.7;
    const cx = (typeof event.clientX === 'number' ? event.clientX : rect.left + rect.width / 2) - rect.left;
    const cy = (typeof event.clientY === 'number' ? event.clientY : rect.top + rect.height / 2) - rect.top;

    const span = doc.createElement('span');
    span.className = 'micro-ripple';
    span.setAttribute('aria-hidden', 'true');
    span.style.width = `${size}px`;
    span.style.height = `${size}px`;
    span.style.left = `${rect.left + cx - size / 2}px`;
    span.style.top = `${rect.top + cy - size / 2}px`;
    span.style.color = (win && win.getComputedStyle ? win.getComputedStyle(target).color : '') || 'currentColor';
    doc.body.appendChild(span);

    const cleanup = () => span.remove();
    span.addEventListener('animationend', cleanup, { once: true });
    win && win.setTimeout(cleanup, 700);
  };

  const spinIfRefresh = (target) => {
    if (reduced()) return;
    const svg = target.querySelector('svg');
    if (!svg) return;
    const label = `${target.getAttribute('aria-label') || ''} ${target.getAttribute('title') || ''} ${target.textContent || ''}`;
    const iconClass = svg.getAttribute('class') || '';
    const isRefresh = target.dataset.refresh !== undefined
      || REFRESH_RE.test(label)
      || /lucide-(refresh|rotate)/.test(iconClass);
    if (!isRefresh) return;

    svg.classList.remove('micro-spin-once');
    void svg.getBoundingClientRect();
    svg.classList.add('micro-spin-once');
    const clear = (e) => {
      if (e.animationName !== 'microSpinOnce') return;
      svg.classList.remove('micro-spin-once');
      svg.removeEventListener('animationend', clear);
    };
    svg.addEventListener('animationend', clear);
  };

  const onPointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const target = event.target instanceof Element ? event.target.closest(RIPPLE_TARGETS) : null;
    if (!target) return;
    lastCopyButton = COPY_RE.test(`${target.getAttribute('aria-label') || ''} ${target.getAttribute('title') || ''} ${target.textContent || ''}`)
      ? target
      : null;
    spawnRipple(target, event);
    spinIfRefresh(target);
  };

  const showCopied = (anchor) => {
    if (reduced()) return;
    doc.querySelectorAll('.micro-copied').forEach((el) => el.remove());
    const pill = doc.createElement('span');
    pill.className = 'micro-copied';
    pill.setAttribute('role', 'status');
    pill.textContent = 'Copied ✓';
    doc.body.appendChild(pill);

    const rect = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : null;
    const width = 86;
    const vw = win ? win.innerWidth : 1024;
    const left = rect ? Math.min(vw - width - 8, Math.max(8, rect.left + rect.width / 2 - width / 2)) : 16;
    const top = rect ? Math.max(8, rect.top - 34) : 16;
    pill.style.left = `${left}px`;
    pill.style.top = `${top}px`;

    const remove = () => pill.remove();
    pill.addEventListener('animationend', (e) => {
      if (e.animationName === ANIM_COPIED) win && win.setTimeout(remove, 1100);
    });
    win && win.setTimeout(remove, 1800);
  };

  // Intercept clipboard writes once so the pill only appears on real success.
  const hookClipboard = () => {
    if (clipboardHooked) return;
    try {
      const clip = typeof navigator !== 'undefined' ? navigator.clipboard : null;
      if (!clip || typeof clip.writeText !== 'function') return;
      const original = clip.writeText.bind(clip);
      clip.writeText = (text) => original(text).then((result) => {
        doc.dispatchEvent(new CustomEvent('bb:copied'));
        return result;
      });
      clipboardHooked = true;
    } catch { /* clipboard may be read-only in some browsers */ }
  };

  const onCopied = () => showCopied(lastCopyButton);

  // Checkbox / radio micro pop on actual change
  const onChange = (event) => {
    const target = event.target;
    if (reduced()) return;
    if (!(target instanceof HTMLInputElement)) return;
    if (target.type !== 'checkbox' && target.type !== 'radio') return;
    target.classList.remove('micro-control-pop');
    void target.offsetWidth;
    target.classList.add('micro-control-pop');
    const clear = (e) => {
      if (e.animationName !== 'microControlPop') return;
      target.classList.remove('micro-control-pop');
      target.removeEventListener('animationend', clear);
    };
    target.addEventListener('animationend', clear);
  };

  // Error feedback: newly rendered validation text and invalid fields shake softly
  const shake = (el) => {
    if (reduced() || !(el instanceof Element)) return;
    el.classList.remove('micro-shake-soft');
    void el.offsetWidth;
    el.classList.add('micro-shake-soft');
    const clear = (e) => {
      if (e.animationName !== 'microShakeSoft') return;
      el.classList.remove('micro-shake-soft');
      el.removeEventListener('animationend', clear);
    };
    el.addEventListener('animationend', clear);
  };

  const observer = typeof MutationObserver !== 'undefined'
    ? new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes') {
          if (m.attributeName === 'aria-invalid' && m.target instanceof Element) {
            if (m.target.getAttribute('aria-invalid') === 'true') shake(m.target);
          }
          continue;
        }
        m.addedNodes.forEach((node) => {
          if (!(node instanceof Element)) return;
          if (node.matches('.gl-error-text, [data-error-shake]')) shake(node);
          node.querySelectorAll?.('.gl-error-text, [data-error-shake]').forEach(shake);
        });
      }
    })
    : null;

  if (observer) {
    observer.observe(doc.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['aria-invalid'],
    });
  }

  doc.addEventListener('pointerdown', onPointerDown, { passive: true });
  doc.addEventListener('change', onChange, true);
  doc.addEventListener('bb:copied', onCopied);
  hookClipboard();

  return () => {
    doc.removeEventListener('pointerdown', onPointerDown);
    doc.removeEventListener('change', onChange, true);
    doc.removeEventListener('bb:copied', onCopied);
    if (observer) observer.disconnect();
  };
}
