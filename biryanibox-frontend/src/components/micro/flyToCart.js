import { prefersReducedMotion } from './motion';

// Bump the cart badge (and notify listeners) without any layout shift.
export function pulseCartBadge(targetEl) {
  const el = targetEl || document.querySelector('.bb-bag-pill') || document.querySelector('.bb-nav .bb-bag-pill');
  if (el) {
    el.classList.remove('is-bump');
    // Force reflow so the animation can replay on rapid adds.
    void el.offsetWidth;
    el.classList.add('is-bump');
    window.setTimeout(() => el.classList.remove('is-bump'), 520);
  }
  window.dispatchEvent(new CustomEvent('bb:cart-bump'));
}

// Animate the product image / gold dot from the Add to Cart button along a
// curved arc into the navbar cart pill. Falls back to a badge bump when the
// cart pill is not on screen or the user prefers reduced motion.
export function flyToCart(sourceEl, targetEl, options = {}) {
  const target = targetEl || document.querySelector('.bb-bag-pill');
  if (!target) return false;

  if (prefersReducedMotion()) {
    pulseCartBadge(target);
    return true;
  }

  const from = sourceEl?.getBoundingClientRect?.();
  const to = target.getBoundingClientRect();
  if (!from || !from.width || !to.width) {
    pulseCartBadge(target);
    return true;
  }

  const size = options.size || 34;
  const sx = from.left + from.width / 2;
  const sy = from.top + from.height / 2;
  const tx = to.left + to.width / 2;
  const ty = to.top + to.height / 2;

  // If the cart pill is off-screen (e.g. mobile nav scrolled away), just bump.
  if (ty < -20 || ty > window.innerHeight + 20) {
    pulseCartBadge(target);
    return true;
  }

  const flyer = document.createElement('div');
  flyer.className = 'micro-flyer';
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.width = `${size}px`;
  flyer.style.height = `${size}px`;

  const image = options.image;
  if (image) {
    const img = document.createElement('img');
    img.src = image;
    img.alt = '';
    img.style.cssText =
      'width:100%;height:100%;object-fit:cover;border-radius:10px;border:2px solid rgba(255,253,248,.9);box-shadow:0 8px 22px rgba(42,31,20,.22);display:block;';
    img.onerror = () => {
      img.remove();
      flyer.classList.add('micro-flyer--dot');
      flyer.style.background = 'var(--gold-saffron, #D9A441)';
    };
    flyer.appendChild(img);
  } else {
    flyer.classList.add('micro-flyer--dot');
    flyer.style.background = 'var(--gold-saffron, #D9A441)';
  }
  document.body.appendChild(flyer);

  const duration = 640;
  const start = performance.now();
  // Apex of the arc sits between button and cart, lifted upward.
  const ctrlX = (sx + tx) / 2 - 36;
  const ctrlY = Math.min(sy, ty) - 96;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    flyer.remove();
    pulseCartBadge(target);
  };

  const frame = (now) => {
    if (finished) return;
    const p = Math.min(1, (now - start) / duration);
    const e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    const inv = 1 - e;
    const x = inv * inv * sx + 2 * inv * e * ctrlX + e * e * tx;
    const y = inv * inv * sy + 2 * inv * e * ctrlY + e * e * ty;
    const scale = 1 - e * 0.42;
    flyer.style.transform = `translate3d(${x - size / 2}px, ${y - size / 2}px, 0) scale(${scale}) rotate(${e * 10}deg)`;
    flyer.style.opacity = String(e > 0.82 ? Math.max(0, 1 - (e - 0.82) / 0.18) : 1);
    if (p < 1) requestAnimationFrame(frame);
    else finish();
  };
  requestAnimationFrame(frame);
  window.setTimeout(finish, duration + 250);
  return true;
}
