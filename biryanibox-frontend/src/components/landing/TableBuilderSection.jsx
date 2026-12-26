import React, { useCallback, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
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

// Dynamic count-aware layout strictly INSIDE the inner dotted circle (.rl-tray-ring, r = 39%).
// 1 item = center · 2 items = side-by-side · 3+ = balanced ring starting LEFT -> UP -> RIGHT.
function getTrayPositions(count) {
  if (count <= 0) return [];
  if (count === 1) {
    return [{ left: '50%', top: '50%', size: '46%' }];
  }
  if (count === 2) {
    return [
      { left: '32%', top: '50%', size: '33%' },
      { left: '68%', top: '50%', size: '33%' },
    ];
  }
  if (count <= 6) {
    const cfg = {
      3: { radius: 20, size: 29 },
      4: { radius: 21, size: 27 },
      5: { radius: 23, size: 24 },
      6: { radius: 24, size: 22 },
    }[count];
    return Array.from({ length: count }, (_, i) => {
      const deg = 180 + (i * 360) / count;
      const rad = (deg * Math.PI) / 180;
      return {
        left: `${50 + cfg.radius * Math.cos(rad)}%`,
        top: `${50 + cfg.radius * Math.sin(rad)}%`,
        size: `${cfg.size}%`,
      };
    });
  }
  if (count <= 9) {
    const outerCount = count - 1;
    const outerRadius = 25;
    const size = count === 7 ? 20 : count === 8 ? 19 : 18;
    return [
      { left: '50%', top: '50%', size: `${size}%` },
      ...Array.from({ length: outerCount }, (_, i) => {
        const deg = 180 + (i * 360) / outerCount;
        const rad = (deg * Math.PI) / 180;
        return {
          left: `${50 + outerRadius * Math.cos(rad)}%`,
          top: `${50 + outerRadius * Math.sin(rad)}%`,
          size: `${size}%`,
        };
      }),
    ];
  }
  // 10+ items: neat inner ring + outer ring inside the dotted circle
  const innerCount = Math.min(3, Math.floor(count / 3));
  const outerCount = count - innerCount;
  const innerRadius = 13;
  const outerRadius = 27;
  const size = Math.max(13, Math.min(17, Math.floor((2 * Math.PI * outerRadius) / outerCount) - 1));
  const inner = Array.from({ length: innerCount }, (_, i) => {
    const deg = 180 + (i * 360) / innerCount;
    const rad = (deg * Math.PI) / 180;
    return {
      left: `${50 + innerRadius * Math.cos(rad)}%`,
      top: `${50 + innerRadius * Math.sin(rad)}%`,
      size: `${size}%`,
    };
  });
  const outer = Array.from({ length: outerCount }, (_, i) => {
    const deg = 180 + (i * 360) / outerCount;
    const rad = (deg * Math.PI) / 180;
    return {
      left: `${50 + outerRadius * Math.cos(rad)}%`,
      top: `${50 + outerRadius * Math.sin(rad)}%`,
      size: `${size}%`,
    };
  });
  return [...inner, ...outer];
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
  const { cart, addToCart, removeFromCart, total } = useCart();
  const navigate = useNavigate();

  const trayRef = useRef(null);
  const trayControls = useAnimationControls();
  const flyCounterRef = useRef(0);
  const pendingIdsRef = useRef(new Set());
  const commitMapRef = useRef(new Map());
  const [flyingDishes, setFlyingDishes] = useState([]);

  const handleDishAdded = useCallback(
    (item, sourceRect, imgSrc, commitAdd) => {
      if (prefersReducedMotion || !sourceRect || !trayRef.current) {
        commitAdd?.();
        return;
      }
      const targetRect = trayRef.current.getBoundingClientRect();
      const size = 96;
      const half = size / 2;

      const itemId = item._id || item.id;
      const existingIdx = cart.findIndex((c) => (c._id || c.id) === itemId);
      const isAlreadyQueued = pendingIdsRef.current.has(itemId);
      const pendingNewCount = [...pendingIdsRef.current].filter(
        (pid) => !cart.some((c) => (c._id || c.id) === pid)
      ).length;

      let nextCount = cart.length + pendingNewCount;
      let slotIdx;
      if (existingIdx !== -1) {
        slotIdx = existingIdx;
      } else if (isAlreadyQueued) {
        slotIdx = Math.max(0, nextCount - 1);
      } else {
        slotIdx = nextCount;
        nextCount += 1;
        pendingIdsRef.current.add(itemId);
      }

      const slot = getTrayPositions(nextCount)[slotIdx] || { left: '50%', top: '50%' };
      const slotLeftFrac = parseFloat(slot.left) / 100;
      const slotTopFrac = parseFloat(slot.top) / 100;

      // Start at center of the big left-page photo in the Menu Book
      const p0 = {
        x: sourceRect.left + sourceRect.width * 0.5 - half,
        y: sourceRect.top + sourceRect.height * 0.48 - half,
      };
      // Land on the exact calculated slot inside the inner dotted circle
      const p2 = {
        x: targetRect.left + targetRect.width * slotLeftFrac - half,
        y: targetRect.top + targetRect.height * slotTopFrac - half,
      };
      // High graceful upward arc curving from book -> platter slot
      const dx = Math.abs(p0.x - p2.x);
      const p1 = {
        x: (p0.x + p2.x) * 0.5,
        y: Math.min(p0.y, p2.y) - Math.max(118, dx * 0.42),
      };

      const { xs, ys } = buildArcKeyframes(p0, p1, p2, 14);
      flyCounterRef.current += 1;
      const key = `fly-${itemId}-${flyCounterRef.current}`;
      commitMapRef.current.set(key, { itemId, commitAdd });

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
      const pending = commitMapRef.current.get(key);
      commitMapRef.current.delete(key);
      if (pending) {
        pendingIdsRef.current.delete(pending.itemId);
        // Dish lands on the plate RIGHT as the flying circle arrives!
        pending.commitAdd?.();
      }
      setFlyingDishes((prev) => prev.filter((f) => f.key !== key));
      trayControls.start({
        scale: [1, 1.07, 0.97, 1],
        transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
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
                          x: '-50%',
                          y: '-50%',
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
                      const qty = entry.quantity || 1;
                      return (
                        <li key={id} className="rl-receipt-item">
                          <div className="rl-receipt-item-left">
                            <span className="rl-receipt-item-name">{entry.name}</span>
                            <div className="rl-receipt-stepper" aria-label={`Quantity for ${entry.name}`}>
                              <button
                                type="button"
                                aria-label={`Decrease quantity of ${entry.name}`}
                                onClick={() => removeFromCart(id)}
                              >
                                <Minus size={10} strokeWidth={2.8} />
                              </button>
                              <span>{qty}</span>
                              <button
                                type="button"
                                aria-label={`Increase quantity of ${entry.name}`}
                                onClick={() =>
                                  addToCart({
                                    id,
                                    _id: id,
                                    name: entry.name,
                                    category: entry.category,
                                    price: Number(entry.price || 0),
                                    image: entry.image,
                                    image_url: entry.image_url,
                                  })
                                }
                              >
                                <Plus size={10} strokeWidth={2.8} />
                              </button>
                            </div>
                          </div>
                          <span className="rl-receipt-item-price">
                            {formatINR((entry.price || 0) * qty)}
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
                  scale: 0.32,
                  opacity: 0,
                  rotate: -18,
                }}
                animate={{
                  x: fly.xs,
                  y: fly.ys,
                  scale: [0.32, 1.12, 1.04, 0.78, 0.58],
                  opacity: [0, 1, 1, 1, 0.92],
                  rotate: [-18, -6, 6, 12, 0],
                }}
                transition={{
                  duration: 0.78,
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
