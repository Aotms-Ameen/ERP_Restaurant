import React, { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { ArrowRight, ShoppingBag, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCart, useOrders } from '../../context/useContextHooks';
import { ReelMenuFlipbook } from './ReelSections';
import {
  HERO_FALLBACK_FRAME,
  getLocalMenuImage,
  resolveMenuImage,
} from '../../utils/menuImage';

const formatINR = (amount) => {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(0)}`;
};

// Places items hugging the inside of the brown circular rim, starting at LEFT (180°)
// and stepping clockwise UPWARD toward RIGHT (180° -> 225° -> 270° -> 315° -> 360° -> ...).
// Every existing item stays anchored in its spot while new items trace the upper arc!
function getTrayPositions(count) {
  if (count <= 0) return [];
  const positions = [];
  const outerMax = 8;
  const outerRadius = 33; // keeps outer bowl edge strictly inside the 50% brown rim
  const outerSize = count <= 6 ? 25 : 22; // large & clear, zero rim cutoff (33 + 12.5 = 45.5% <= 50%)
  const outerStep = 360 / outerMax; // 45° clockwise step: L -> UL -> T -> UR -> R -> BR -> B -> BL

  for (let i = 0; i < count; i += 1) {
    if (i < outerMax) {
      const deg = 180 + i * outerStep;
      const rad = (deg * Math.PI) / 180;
      positions.push({
        left: `${50 + outerRadius * Math.cos(rad)}%`,
        top: `${50 + outerRadius * Math.sin(rad)}%`,
        size: `${outerSize}%`,
      });
    } else {
      // 9+ items continue on a clean inner ring, also LEFT -> UP -> RIGHT
      const innerIdx = i - outerMax;
      const innerTotal = Math.max(4, count - outerMax);
      const innerRadius = 15;
      const innerSize = Math.max(15, Math.min(20, Math.floor((2 * Math.PI * innerRadius) / innerTotal) + 2));
      const deg = 180 + (innerIdx * 360) / innerTotal;
      const rad = (deg * Math.PI) / 180;
      positions.push({
        left: `${50 + innerRadius * Math.cos(rad)}%`,
        top: `${50 + innerRadius * Math.sin(rad)}%`,
        size: `${innerSize}%`,
      });
    }
  }
  return positions;
}

// Build smooth quadratic Bezier arc waypoints from left book photo -> wooden plate preview
function buildArcKeyframes(p0, p1, p2, steps = 12) {
  const xs = [];
  const ys = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const inv = 1 - t;
    xs.push(inv * inv * p0.x + 2 * inv * t * p1.x + t * t * p2.x);
    ys.push(inv * inv * p0.y + 2 * inv * t * p1.y + t * t * p2.y);
  }
  return { xs, ys };
}

export default function TableBuilderSection() {
  const prefersReducedMotion = useReducedMotion();
  const { menu } = useOrders();
  const { cart, removeFromCart, total } = useCart();
  const navigate = useNavigate();

  const trayRef = useRef(null);
  const trayControls = useAnimationControls();
  const flyCounterRef = useRef(0);
  const [flyingDishes, setFlyingDishes] = useState([]);

  const handleDishAdded = useCallback(
    (item, sourceRect, imgSrc) => {
      if (prefersReducedMotion || !sourceRect || !trayRef.current) return;
      const targetRect = trayRef.current.getBoundingClientRect();
      const size = 96; // base circle diameter in px before scaling
      const half = size / 2;

      // Determine exact slot inside the circular brown rim (LEFT -> UP -> RIGHT)
      const itemId = item._id || item.id;
      const existingIdx = cart.findIndex((c) => (c._id || c.id) === itemId);
      const nextCount = existingIdx !== -1 ? cart.length : cart.length + 1;
      const slotIdx = existingIdx !== -1 ? existingIdx : cart.length;
      const slot = getTrayPositions(nextCount)[slotIdx] || { left: '50%', top: '50%' };
      const slotLeftFrac = parseFloat(slot.left) / 100;
      const slotTopFrac = parseFloat(slot.top) / 100;

      // Start at the exact center of the big left-page photo inside the Menu Book
      const p0 = {
        x: sourceRect.left + sourceRect.width * 0.5 - half,
        y: sourceRect.top + sourceRect.height * 0.48 - half,
      };
      // Land directly onto that item's exact slot along the brown circular rim
      const p2 = {
        x: targetRect.left + targetRect.width * slotLeftFrac - half,
        y: targetRect.top + targetRect.height * slotTopFrac - half,
      };
      // High graceful upward arc curving from book -> exact rim slot
      const dx = Math.abs(p0.x - p2.x);
      const p1 = {
        x: (p0.x + p2.x) * 0.5,
        y: Math.min(p0.y, p2.y) - Math.max(115, dx * 0.4),
      };

      const { xs, ys } = buildArcKeyframes(p0, p1, p2, 12);
      flyCounterRef.current += 1;
      const key = `fly-${itemId}-${flyCounterRef.current}`;

      setFlyingDishes((prev) => [
        ...prev,
        {
          key,
          src: imgSrc || resolveMenuImage(item, { preferLocal: true }),
          fallback: getLocalMenuImage(item),
          xs,
          ys,
        },
      ]);
    },
    [prefersReducedMotion, cart]
  );

  const handleFlyComplete = useCallback(
    (key) => {
      setFlyingDishes((prev) => prev.filter((f) => f.key !== key));
      trayControls.start({
        scale: [1, 1.08, 0.97, 1],
        transition: { duration: 0.36, ease: [0.22, 1, 0.36, 1] },
      });
    },
    [trayControls]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + (entry.quantity || 1), 0),
    [cart]
  );

  // Show ALL added cart items inside the circular platter preview
  const trayItems = useMemo(() => (cart.length > 0 ? cart : []), [cart]);

  const emptyPreview = useMemo(() => {
    if (cart.length > 0) return [];
    const seen = new Set();
    const picks = [];
    for (const item of menu) {
      const cat = (item.category || '').toLowerCase();
      if (!seen.has(cat)) {
        seen.add(cat);
        picks.push(item);
      }
      if (picks.length >= 4) break;
    }
    return picks;
  }, [cart.length, menu]);

  const trayPositions = useMemo(
    () => getTrayPositions(trayItems.length > 0 ? trayItems.length : emptyPreview.length),
    [trayItems.length, emptyPreview.length]
  );

  return (
    <section id="menu" className="rl-table-section" aria-label="Set Your Own Table Menu Builder">
      <div className="rl-container">
        {/* Heading Row */}
        <motion.div
          className="rl-table-head"
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="rl-eyebrow-crimson">
            AOTMS ERP CULINARY COLLECTION · {menu.length} CREATIONS
          </span>
          <h2 className="rl-table-title">
            SET YOUR OWN <span className="rl-table-title-accent">TABLE</span>
          </h2>
          <p className="rl-table-sub">
            Pick your favourite dishes from every course — watch your handi platter fill up live.
          </p>
        </motion.div>

        {/* 3-Column Platter Builder (Desktop) / Stacked (Mobile) */}
        <div className="rl-builder-grid">
          {/* LEFT: Circular Wooden/Ceramic Serving Tray */}
          <div className="rl-tray-col">
            <motion.div className="rl-tray-outer" animate={trayControls}>
              <div ref={trayRef} className="rl-tray-inner">
                <div className="rl-tray-ring" aria-hidden="true" />
                <AnimatePresence>
                  {(trayItems.length > 0 ? trayItems : emptyPreview).map((item, idx) => {
                    const pos = trayPositions[idx] || { left: '50%', top: '50%', size: '34%' };
                    const isPreview = trayItems.length === 0;
                    const id = item._id || item.id;
                    return (
                      <motion.div
                        key={`${isPreview ? 'prev' : 'cart'}-${id}`}
                        className={`rl-tray-bowl ${isPreview ? 'is-preview' : ''}`}
                        style={{
                          left: pos.left,
                          top: pos.top,
                          width: pos.size,
                        }}
                        initial={{ scale: 0.25, opacity: 0, rotate: -18 }}
                        animate={{ scale: 1, opacity: isPreview ? 0.55 : 1, rotate: 0 }}
                        exit={{ scale: 0.25, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 260, damping: 20, delay: idx * 0.04 }}
                        title={item.name}
                      >
                        <img
                          src={resolveMenuImage(item, { preferLocal: true })}
                          alt={item.name}
                          onError={(e) => {
                            const fallback = getLocalMenuImage(item);
                            if (!e.currentTarget.dataset.localTried) {
                              e.currentTarget.dataset.localTried = '1';
                              e.currentTarget.src = fallback;
                            } else {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = HERO_FALLBACK_FRAME;
                            }
                          }}
                        />
                        {!isPreview && (
                          <button
                            type="button"
                            className="rl-tray-remove"
                            aria-label={`Remove one ${item.name}`}
                            onClick={() => removeFromCart(id)}
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </motion.div>
                    );
                  })}
                </AnimatePresence>

                {trayItems.length === 0 && (
                  <div className="rl-tray-empty-pill">
                    Open menu &amp; tap <strong>+ ADD</strong>
                  </div>
                )}
              </div>
            </motion.div>
            <p className="rl-tray-caption">
              {cartCount > 0
                ? `${cartCount} ${cartCount === 1 ? 'dish' : 'dishes'} plated on your table`
                : 'Preview platter · Add dishes to build your order'}
            </p>
          </div>

          {/* CENTER: 3D Interactive Menu Book */}
          <div className="rl-menu-col rl-menu-col-book">
            <ReelMenuFlipbook embedded onDishAdded={handleDishAdded} />
          </div>

          {/* RIGHT: Receipt-Style "YOUR TABLE" Cart Summary */}
          <aside className="rl-receipt-col" aria-label="Your Table Cart Summary">
            <div className="rl-receipt-card">
              <div className="rl-receipt-head">
                <span className="rl-receipt-title">YOUR TABLE</span>
                <span className="rl-receipt-count">{cartCount} items</span>
              </div>

              <div className="rl-receipt-body">
                {cart.length > 0 ? (
                  <ul className="rl-receipt-list">
                    {cart.map((entry) => {
                      const id = entry._id || entry.id;
                      return (
                        <li key={id} className="rl-receipt-item">
                          <div>
                            <span className="rl-receipt-item-name">{entry.name}</span>
                            <span className="rl-receipt-item-qty">
                              × {entry.quantity || 1}
                            </span>
                          </div>
                          <span className="rl-receipt-item-price">
                            {formatINR((entry.price || 0) * (entry.quantity || 1))}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="rl-receipt-empty">
                    Your table is waiting. Add dishes from the left to build your feast.
                  </p>
                )}

                <div className="rl-receipt-total-row">
                  <span>TOTAL</span>
                  <motion.strong
                    key={total}
                    initial={{ scale: 0.9 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                  >
                    {formatINR(total)}
                  </motion.strong>
                </div>

                <button
                  type="button"
                  className="rl-receipt-cta"
                  onClick={() => navigate('/cart')}
                >
                  <ShoppingBag size={14} strokeWidth={2.3} />
                  <span>
                    {cartCount > 0 ? 'Order With My Table' : 'View Cart'}
                  </span>
                  <ArrowRight size={14} strokeWidth={2.4} />
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Sticky mobile cart bar */}
      {cartCount > 0 && (
        <div className="rl-mobile-sticky-cart">
          <div>
            <span>YOUR TABLE · {cartCount} items</span>
            <strong>{formatINR(total)}</strong>
          </div>
          <button type="button" onClick={() => navigate('/cart')}>
            <span>Checkout</span>
            <ArrowRight size={14} strokeWidth={2.4} />
          </button>
        </div>
      )}

      {/* Curved fly-to-plate circular image clones portaled to body */}
      {typeof document !== 'undefined' &&
        flyingDishes.length > 0 &&
        createPortal(
          <div className="rl-fly-layer" aria-hidden="true">
            {flyingDishes.map((fly) => (
              <motion.div
                key={fly.key}
                className="rl-flying-dish"
                initial={{
                  x: fly.xs[0],
                  y: fly.ys[0],
                  scale: 0.45,
                  opacity: 0.9,
                  rotate: -18,
                }}
                animate={{
                  x: fly.xs,
                  y: fly.ys,
                  scale: [0.45, 1.08, 1.0, 0.72, 0.56],
                  opacity: [0.95, 1, 1, 0.96, 0.85],
                  rotate: [-18, -6, 6, 12, 0],
                }}
                transition={{
                  duration: 0.72,
                  ease: [0.22, 0.61, 0.36, 1],
                }}
                onAnimationComplete={() => handleFlyComplete(fly.key)}
              >
                <img
                  src={fly.src}
                  alt=""
                  onError={(e) => {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = fly.fallback || HERO_FALLBACK_FRAME;
                  }}
                />
              </motion.div>
            ))}
          </div>,
          document.body
        )}
    </section>
  );
}
