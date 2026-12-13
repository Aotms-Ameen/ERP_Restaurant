// Global press feedback — a quick physical twist on every interactive click.
//
// One delegated listener instead of touching hundreds of buttons: it survives
// route changes, modals and lists that re-render, and it never re-renders React.
// The animation lives in index.css (`bbPressTwist`, class `bb-press`).

const TARGETS = 'button, [role="button"], a.btn-primary, a.gl-btn';
const CLASS = 'bb-press';
const ANIMATION = 'bbPressTwist';

export function installPressFeedback(doc = typeof document === 'undefined' ? null : document) {
  if (!doc) return () => {};

  const motionQuery =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-reduced-motion: reduce)')
      : null;

  const onPointerDown = (event) => {
    // Respect the OS setting, and ignore right/middle clicks.
    if (motionQuery?.matches) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    const target = event.target instanceof Element ? event.target.closest(TARGETS) : null;
    if (!target) return;
    if (target.disabled || target.getAttribute('aria-disabled') === 'true') return;
    // Opt-out for controls where the twist would fight a drag (sliders, maps).
    if (target.dataset.noPress !== undefined) return;

    // Restart the animation when a second click lands mid-flight.
    target.classList.remove(CLASS);
    void target.offsetWidth;
    target.classList.add(CLASS);

    const clear = (e) => {
      if (e.animationName !== ANIMATION) return;
      target.classList.remove(CLASS);
      target.removeEventListener('animationend', clear);
    };
    target.addEventListener('animationend', clear);
  };

  doc.addEventListener('pointerdown', onPointerDown, { passive: true });
  return () => doc.removeEventListener('pointerdown', onPointerDown);
}
