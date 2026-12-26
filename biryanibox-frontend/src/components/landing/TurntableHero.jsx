import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  animate,
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCart, useOrders } from '../../context/useContextHooks';
import { MOCK_MENU } from '../../context/menuData';
import {
  HERO_FALLBACK_FRAME,
  getLocalMenuImage,
  resolveMenuImage,
} from '../../utils/menuImage';
import {
  FLAVOR_AXES,
  MARQUEE_MESSAGES,
  getDishMeta,
  getKitchenStatus,
  getShortDishLabel,
  selectDomainShowcaseItems,
  splitDisplayTitle,
} from '../../data/turntableMeta';

const formatINR = (amount) => {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(0)}`;
};

const RING_COLORS = [
  '#84cc16', // lime green
  '#f97316', // fiery orange
  '#f2c438', // saffron gold
  '#38bdf8', // sky blue
  '#fb7185', // rose
  '#34d399', // emerald
  '#a78bfa', // violet
  '#facc15', // bright yellow
];

const LINE_EASE = [0.22, 1, 0.36, 1];

const lineAnim = (delay = 0) => ({
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.36, delay, ease: LINE_EASE },
});

function DishPlateItem({
  dish,
  index,
  count,
  wheelAngle,
  isActive,
  isHovered,
  ringColor,
  quarterTable,
  onHoverStart,
  onHoverEnd,
  onSelect,
}) {
  const baseDeg = (360 / count) * index;
  const rad = (baseDeg * Math.PI) / 180;
  // Balanced 35% orbit inside the half-moon curve so larger bowls stay cleanly spaced
  const radiusPct = quarterTable ? 35 : 31.5;
  const left = `${50 + radiusPct * Math.cos(rad)}%`;
  const top = `${50 + radiusPct * Math.sin(rad)}%`;

  // Keep every dish photo AND its name tag upright as the table rotates rightward
  const counterRotate = useTransform(wheelAngle, (a) => -a);
  // Desktop half-table: the pivot sits on the right edge of the hero, so the
  // entire left semicircle (angles 90°–270°, cos < 0) is visible. Dishes fade
  // out smoothly only as they sweep behind the right edge.
  const halfVisibility = useTransform(wheelAngle, (a) => {
    const cos = Math.cos(((baseDeg + a) * Math.PI) / 180);
    return Math.min(1, Math.max(0, -cos / 0.14));
  });
  const dishLabel = getShortDishLabel(dish.name);

  return (
    <motion.div
      className={`tw-plate-slot ${isActive ? 'is-active' : ''} ${isHovered ? 'is-hovered' : ''}`}
      style={{
        left,
        top,
        rotate: counterRotate,
        opacity: quarterTable ? halfVisibility : 1,
        '--plate-ring': ringColor,
      }}
      animate={{
        // Generous larger bowls sized for the spacious 8-dish (3-per-frame) half-moon
        scale: isHovered ? 1.5 : isActive ? 1.44 : 0.78,
      }}
      transition={{ type: 'spring', stiffness: 260, damping: 21 }}
      onMouseEnter={() => onHoverStart(index)}
      onMouseLeave={() => onHoverEnd()}
      onFocus={() => onHoverStart(index)}
      onBlur={() => onHoverEnd()}
      onPointerDown={(e) => {
        e.currentTarget.dataset.downX = String(e.clientX);
        e.currentTarget.dataset.downY = String(e.clientY);
      }}
      onClick={(e) => {
        const dx = Math.abs(e.clientX - Number(e.currentTarget.dataset.downX || e.clientX));
        const dy = Math.abs(e.clientY - Number(e.currentTarget.dataset.downY || e.clientY));
        if (dx < 8 && dy < 8) {
          onSelect(index);
        }
      }}
    >
      <button
        type="button"
        className="tw-plate-button"
        aria-label={`${dish.name} — ${formatINR(dish.price)}`}
      >
        <img
          src={resolveMenuImage(dish, { preferLocal: true })}
          alt={dish.name}
          draggable={false}
          onError={(e) => {
            const fallback = getLocalMenuImage(dish);
            if (!e.currentTarget.dataset.localTried) {
              e.currentTarget.dataset.localTried = '1';
              e.currentTarget.src = fallback;
            } else {
              e.currentTarget.onerror = null;
              e.currentTarget.src = HERO_FALLBACK_FRAME;
            }
          }}
        />
      </button>
      <span className="tw-plate-tag">{dishLabel}</span>
    </motion.div>
  );
}

export default function TurntableHero({ introComplete = true }) {
  const prefersReducedMotion = useReducedMotion();
  const { menu } = useOrders();
  const { cart, addToCart, removeFromCart } = useCart();
  const navigate = useNavigate();

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 860 : false
  );

  const sourceMenu = menu && menu.length > 0 ? menu : MOCK_MENU;
  // 8 dishes (45° spacing) so EXACTLY 3 spacious, larger bowls frame cleanly
  // inside the right half-moon (1 huge center + 1 above + 1 below).
  const dishes = useMemo(() => selectDomainShowcaseItems(sourceMenu, 8), [sourceMenu]);
  const count = dishes.length || 1;
  const stepDeg = 360 / count;

  // Two-stage entrance:
  // 'center' (table waits pulled in from the left side, small) -> 'docked' (springs right
  // & scales up into the bottom-right quarter) then the text slides in from the middle-right
  const [heroStage, setHeroStage] = useState(() =>
    prefersReducedMotion ? 'docked' : 'center'
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const [viewMode, setViewMode] = useState('wheel'); // 'wheel' | 'detail'
  const [justAddedId, setJustAddedId] = useState(null);
  const [kitchenStatus, setKitchenStatus] = useState(() => getKitchenStatus());

  useEffect(() => {
    if (!introComplete) return undefined;
    if (prefersReducedMotion) {
      setHeroStage('docked');
      return undefined;
    }
    const timer = setTimeout(() => {
      setHeroStage('docked');
    }, 880);
    return () => clearTimeout(timer);
  }, [introComplete, prefersReducedMotion]);

  // Highlight the dish once it reaches the middle-left (180°) of the circle
  // so 1 small dish frames cleanly above (216°) and 1 below (144°).
  const spotlightDeg = isMobile ? 270 : 180;

  const wheelAngle = useMotionValue(spotlightDeg);
  const wheelRef = useRef(null);
  const animControlsRef = useRef(null);
  const pauseAutoRef = useRef(false);
  const activeIdxRef = useRef(0);
  const dragStateRef = useRef({
    dragging: false,
    startPointerDeg: 0,
    startWheelDeg: 0,
    lastPointerDeg: 0,
    lastTime: 0,
    velocity: 0,
  });

  useEffect(() => {
    activeIdxRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    pauseAutoRef.current =
      hoveredIndex !== null || viewMode !== 'wheel' || heroStage !== 'docked';
  }, [hoveredIndex, viewMode, heroStage]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth <= 860);
    window.addEventListener('resize', onResize, { passive: true });
    const clock = setInterval(() => setKitchenStatus(getKitchenStatus()), 60000);
    return () => {
      window.removeEventListener('resize', onResize);
      clearInterval(clock);
    };
  }, []);

  useEffect(() => {
    if (activeIndex >= dishes.length) setActiveIndex(0);
  }, [dishes.length, activeIndex]);

  // Compute nearest index from any arbitrary wheel angle
  const angleToNearestIndex = useCallback(
    (angle) => {
      const raw = (spotlightDeg - angle) / stepDeg;
      return ((Math.round(raw) % count) + count) % count;
    },
    [spotlightDeg, stepDeg, count]
  );

  // Balanced continuous rightward (clockwise) auto-rotation when idle
  useAnimationFrame((_, delta) => {
    if (prefersReducedMotion || pauseAutoRef.current || dragStateRef.current.dragging) return;
    const clampedDelta = Math.min(delta, 50);
    const nextAngle = wheelAngle.get() + (clampedDelta / 1000) * 20; // ~2.25s per dish for 8 dishes (45° step)
    wheelAngle.set(nextAngle);

    const nearest = angleToNearestIndex(nextAngle);
    if (nearest !== activeIdxRef.current) {
      activeIdxRef.current = nearest;
      setActiveIndex(nearest);
    }
  });

  // Spin cleanly along shortest arc to bring `targetIndex` to spotlightDeg
  const spinToIndex = useCallback(
    (targetIndex) => {
      if (!dishes.length) return;
      const wrapped = ((targetIndex % dishes.length) + dishes.length) % dishes.length;
      const desiredMod = (spotlightDeg - wrapped * stepDeg) % 360;
      const current = wheelAngle.get();
      const delta = ((desiredMod - current) % 360 + 540) % 360 - 180;
      const target = current + delta;

      setActiveIndex(wrapped);
      activeIdxRef.current = wrapped;
      if (animControlsRef.current) animControlsRef.current.stop();
      if (prefersReducedMotion) {
        wheelAngle.set(target);
      } else {
        animControlsRef.current = animate(wheelAngle, target, {
          type: 'spring',
          stiffness: 150,
          damping: 22,
          mass: 1.05,
        });
      }
    },
    [dishes.length, spotlightDeg, stepDeg, wheelAngle, prefersReducedMotion]
  );

  const getPointerAngle = (clientX, clientY) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  };

  const handlePointerDown = (e) => {
    if (viewMode !== 'wheel') return;
    if (animControlsRef.current) animControlsRef.current.stop();
    const pointerDeg = getPointerAngle(e.clientX, e.clientY);
    dragStateRef.current = {
      dragging: true,
      startPointerDeg: pointerDeg,
      startWheelDeg: wheelAngle.get(),
      lastPointerDeg: pointerDeg,
      lastTime: performance.now(),
      velocity: 0,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e) => {
    const st = dragStateRef.current;
    if (!st.dragging) return;
    const currentDeg = getPointerAngle(e.clientX, e.clientY);
    let stepDelta = currentDeg - st.lastPointerDeg;
    if (stepDelta > 180) stepDelta -= 360;
    if (stepDelta < -180) stepDelta += 360;

    const nextAngle = wheelAngle.get() + stepDelta;
    wheelAngle.set(nextAngle);

    const now = performance.now();
    const dt = Math.max(8, now - st.lastTime);
    st.velocity = (stepDelta / dt) * 160;
    st.lastPointerDeg = currentDeg;
    st.lastTime = now;

    const liveIdx = angleToNearestIndex(nextAngle);
    if (liveIdx !== activeIdxRef.current) {
      activeIdxRef.current = liveIdx;
      setActiveIndex(liveIdx);
    }
  };

  const handlePointerUp = () => {
    const st = dragStateRef.current;
    if (!st.dragging) return;
    st.dragging = false;

    const projected = wheelAngle.get() + Math.max(-90, Math.min(90, st.velocity));
    const snappedIdx = angleToNearestIndex(projected);
    spinToIndex(snappedIdx);
  };

  const handlePlateSelect = (idx) => {
    setHoveredIndex(null);
    setActiveIndex(idx);
    activeIdxRef.current = idx;
    setViewMode('detail');
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.key === 'Escape' && viewMode === 'detail') {
        setViewMode('wheel');
      } else if (e.key === 'ArrowRight') {
        spinToIndex(activeIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        spinToIndex(activeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, viewMode, spinToIndex]);

  // Whenever cursor touches a plate, IMMEDIATELY show that dish's details!
  const displayedIndex = hoveredIndex !== null ? hoveredIndex : activeIndex;
  const activeDish = dishes[displayedIndex] || dishes[0];
  const meta = useMemo(() => getDishMeta(activeDish), [activeDish]);
  const titleParts = useMemo(() => splitDisplayTitle(activeDish?.name), [activeDish?.name]);

  const activeId = activeDish?._id || activeDish?.id;
  const cartEntry = cart.find((item) => (item._id || item.id) === activeId);
  const qtyInCart = cartEntry?.quantity || 0;
  const isJustAdded = justAddedId === activeId;

  const handleAddDish = () => {
    if (!activeDish) return;
    addToCart({
      id: activeId,
      _id: activeId,
      name: activeDish.name,
      category: activeDish.category,
      price: Number(activeDish.price || 0),
      image: activeDish.image,
      image_url: activeDish.image_url,
    });
    setJustAddedId(activeId);
    setTimeout(() => {
      setJustAddedId((prev) => (prev === activeId ? null : prev));
    }, 1500);
  };

  const handleDecrementDish = () => {
    if (!activeDish || qtyInCart <= 0) return;
    removeFromCart(activeId);
  };

  const indexLabel = String(displayedIndex + 1).padStart(2, '0');
  const totalLabel = String(dishes.length).padStart(2, '0');
  const marqueeList = [...MARQUEE_MESSAGES, ...MARQUEE_MESSAGES];

  const dishDesc =
    activeDish?.description ||
    activeDish?.desc ||
    'Slow-crafted daily with freshly stone-ground spices and heirloom ingredients.';

  return (
    <section id="top" className="tw-root" aria-label="AOTMS ERP Interactive Dish Showcase">
      <div className={`tw-stage ${viewMode === 'detail' ? 'is-detail' : ''} ${heroStage === 'center' && !isMobile ? 'is-intro-center' : 'is-docked'}`}>
        {/* ── LEFT INFORMATION COLUMN ── */}
        <motion.div
          className="tw-info-col"
          initial={prefersReducedMotion ? false : { opacity: 0, x: 140 }}
          animate={{
            opacity: heroStage === 'docked' || isMobile ? 1 : 0,
            x: heroStage === 'docked' || isMobile ? 0 : 140,
          }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <span className="tw-eyebrow-brand">AOTMS ERP · Royal Dum Kitchen</span>

          <AnimatePresence mode="wait">
            {viewMode === 'wheel' ? (
              <motion.div
                key={`wheel-info-${activeId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, y: -10, transition: { duration: 0.18 } }}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', width: '100%' }}
              >
                <motion.div className="tw-dish-index" {...lineAnim(0.03)}>
                  <strong>
                    {indexLabel} / {totalLabel}
                  </strong>
                  <span className="tw-dish-index-sep">·</span>
                  <span>{activeDish?.category?.toUpperCase() || meta.eyebrow}</span>
                </motion.div>

                <h1 className="tw-headline tw-headline-single">
                  <span className="tw-line-mask">
                    <motion.span
                      className="tw-line-inner"
                      initial={{ y: '105%', opacity: 0 }}
                      animate={{ y: '0%', opacity: 1 }}
                      transition={{ duration: 0.42, delay: 0.1, ease: LINE_EASE }}
                    >
                      {titleParts.topLine && (
                        <>
                          <span className="tw-headline-top">{titleParts.topLine}</span>{' '}
                        </>
                      )}
                      <span className="tw-headline-bottom">{titleParts.bottomLine}</span>
                    </motion.span>
                  </span>
                </h1>

                <motion.p className="tw-desc" {...lineAnim(0.25)}>
                  {dishDesc}
                </motion.p>

                {/* Live mini flavor bar preview directly on hover/spotlight */}
                <motion.div className="tw-mini-flavors" {...lineAnim(0.32)}>
                  <span className="tw-mini-tagline">{meta.tagline}</span>
                  <div className="tw-mini-bars">
                    {FLAVOR_AXES.slice(0, 3).map((axis) => (
                      <div key={axis.key} className="tw-mini-bar-item">
                        <span>{axis.label}</span>
                        <div>
                          {[1, 2, 3, 4, 5].map((b) => (
                            <i key={b} className={b <= (meta.flavors[axis.key] || 0) ? 'is-on' : ''} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </motion.div>

                <motion.div className="tw-price-row" {...lineAnim(0.39)}>
                  <span className="tw-price">{formatINR(activeDish?.price)}</span>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.96 }}
                    className="tw-btn-cream"
                    onClick={() => setViewMode('detail')}
                  >
                    <span>View the Dish</span>
                    <ArrowRight size={14} strokeWidth={2.4} />
                  </motion.button>
                </motion.div>

                <motion.div className="tw-hint" {...lineAnim(0.46)}>
                  <span className="tw-hint-dot" aria-hidden="true" />
                  <span>Hover any dish to preview · Click to see ingredients</span>
                </motion.div>

                <motion.div className="tw-carousel-controls" {...lineAnim(0.52)}>
                  <button
                    type="button"
                    className="tw-arrow-btn"
                    aria-label="Previous dish"
                    onClick={() => spinToIndex(activeIndex - 1)}
                  >
                    <ChevronLeft size={16} strokeWidth={2.2} />
                  </button>

                  <div className="tw-dot-rail" role="tablist" aria-label="Featured dishes">
                    {dishes.map((dish, idx) => (
                      <button
                        key={dish._id || dish.id}
                        type="button"
                        role="tab"
                        aria-selected={idx === displayedIndex}
                        aria-label={`Show ${dish.name}`}
                        className={`tw-dot ${idx === displayedIndex ? 'is-active' : ''}`}
                        onClick={() => spinToIndex(idx)}
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    className="tw-arrow-btn"
                    aria-label="Next dish"
                    onClick={() => spinToIndex(activeIndex + 1)}
                  >
                    <ChevronRight size={16} strokeWidth={2.2} />
                  </button>
                </motion.div>
              </motion.div>
            ) : (
              <motion.div
                key={`detail-info-${activeId}`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, x: -16, transition: { duration: 0.18 } }}
                style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', width: '100%' }}
              >
                <motion.div className="tw-dish-index" {...lineAnim(0.03)}>
                  <strong>
                    {indexLabel} / {totalLabel}
                  </strong>
                  <span className="tw-dish-index-sep">·</span>
                  <span>{activeDish?.category?.toUpperCase() || meta.eyebrow}</span>
                </motion.div>

                <h1 className="tw-headline">
                  {titleParts.topLine && (
                    <span className="tw-line-mask">
                      <motion.span
                        className="tw-headline-top tw-line-inner"
                        initial={{ y: '105%', opacity: 0 }}
                        animate={{ y: '0%', opacity: 1 }}
                        transition={{ duration: 0.42, delay: 0.08, ease: LINE_EASE }}
                      >
                        {titleParts.topLine}
                      </motion.span>
                    </span>
                  )}
                  <span className="tw-line-mask">
                    <motion.span
                      className="tw-headline-bottom tw-line-inner"
                      initial={{ y: '105%', opacity: 0 }}
                      animate={{ y: '0%', opacity: 1 }}
                      transition={{ duration: 0.44, delay: 0.15, ease: LINE_EASE }}
                    >
                      {titleParts.bottomLine}
                    </motion.span>
                  </span>
                </h1>

                <motion.button
                  type="button"
                  className="tw-back-btn"
                  onClick={() => setViewMode('wheel')}
                  {...lineAnim(0.22)}
                >
                  <ArrowLeft size={14} strokeWidth={2.4} />
                  <span>Back to the Table</span>
                </motion.button>

                <motion.p className="tw-desc" style={{ marginBottom: 14 }} {...lineAnim(0.27)}>
                  {dishDesc}
                </motion.p>

                <motion.div className="tw-flavor-block" {...lineAnim(0.33)}>
                  <span className="tw-meta-label">Flavour</span>
                  <p className="tw-flavor-tagline">{meta.tagline}</p>

                  <div className="tw-meter-grid" role="list" aria-label="Flavour profile">
                    {FLAVOR_AXES.map((axis, axisIdx) => {
                      const score = meta.flavors[axis.key] || 0;
                      return (
                        <div key={axis.key} className="tw-meter-item" role="listitem">
                          <span className="tw-meter-name">{axis.label}</span>
                          <div className="tw-meter-bars" aria-label={`${axis.label}: ${score} of 5`}>
                            {[1, 2, 3, 4, 5].map((bar) => {
                              const filled = bar <= score;
                              return (
                                <motion.span
                                  key={bar}
                                  className={`tw-meter-seg ${filled ? 'is-filled' : ''}`}
                                  initial={filled ? { scaleY: 0, opacity: 0.2 } : false}
                                  animate={{ scaleY: 1, opacity: 1 }}
                                  transition={{
                                    duration: 0.26,
                                    delay: prefersReducedMotion ? 0 : 0.14 + axisIdx * 0.05 + bar * 0.035,
                                    ease: [0.22, 1, 0.36, 1],
                                  }}
                                />
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </motion.div>

                <motion.div className="tw-detail-notes" {...lineAnim(0.41)}>
                  <div>
                    <span className="tw-meta-label">Key Ingredients</span>
                    <p className="tw-detail-note-text">{meta.ingredientsText}</p>
                  </div>
                  <div className="tw-detail-pair-grid">
                    <div>
                      <span className="tw-meta-label">Allergens</span>
                      <p className="tw-detail-note-text">{meta.allergens}</p>
                    </div>
                    <div>
                      <span className="tw-meta-label">We Pair With</span>
                      <p className="tw-detail-note-text">{meta.pairWith}</p>
                    </div>
                  </div>
                </motion.div>

                <motion.div className="tw-cart-controls" {...lineAnim(0.48)}>
                  {qtyInCart > 0 && (
                    <div className="tw-stepper" aria-label="Quantity selector">
                      <button
                        type="button"
                        onClick={handleDecrementDish}
                        aria-label={`Remove one ${activeDish?.name}`}
                      >
                        <Minus size={14} strokeWidth={2.4} />
                      </button>
                      <motion.span
                        key={qtyInCart}
                        initial={{ scale: 0.65, opacity: 0.5 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                      >
                        {qtyInCart}
                      </motion.span>
                      <button
                        type="button"
                        onClick={handleAddDish}
                        aria-label={`Add one more ${activeDish?.name}`}
                      >
                        <Plus size={14} strokeWidth={2.4} />
                      </button>
                    </div>
                  )}

                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.95 }}
                    className={`tw-btn-cream ${qtyInCart > 0 || isJustAdded ? 'is-added' : ''}`}
                    onClick={handleAddDish}
                  >
                    {qtyInCart > 0 || isJustAdded ? (
                      <>
                        <span>Added to Cart</span>
                        <Check size={15} strokeWidth={2.6} />
                      </>
                    ) : (
                      <>
                        <ShoppingBag size={14} strokeWidth={2.2} />
                        <span>Add to Cart · {formatINR(activeDish?.price)}</span>
                      </>
                    )}
                  </motion.button>
                </motion.div>

                {qtyInCart > 0 && (
                  <button
                    type="button"
                    className="tw-quick-cart-link"
                    onClick={() => navigate('/cart')}
                  >
                    <span>Proceed to Cart &amp; Checkout</span>
                    <ArrowRight size={12} strokeWidth={2.4} />
                  </button>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* ── RIGHT VISUAL STAGE ── */}
        <div className="tw-visual-col">
          <motion.div
            className="tw-ambient-glow"
            animate={
              prefersReducedMotion
                ? undefined
                : { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }
            }
            transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
            aria-hidden="true"
          />

          <AnimatePresence mode="wait">
            {viewMode === 'wheel' ? (
              <motion.div
                key="tw-wheel-view"
                ref={wheelRef}
                className="tw-wheel-wrapper"
                initial={{ opacity: 0, scale: 0.72, x: '-34vw' }}
                animate={{
                  opacity: 1,
                  scale: heroStage === 'center' && !isMobile ? 0.86 : 1,
                  x: heroStage === 'center' && !isMobile ? '-34vw' : 0,
                }}
                exit={{ opacity: 0, scale: 1.14, x: 40 }}
                transition={{ type: 'spring', stiffness: 85, damping: 19, mass: 1.05 }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                role="region"
                aria-label="Interactive rotating dish wheel. Hover any dish for details or click to inspect."
              >
                <motion.div
                  className="tw-turntable-surface"
                  style={{ rotate: wheelAngle }}
                >
                  <div className="tw-turntable-center-ring" aria-hidden="true" />

                  {dishes.map((dish, idx) => (
                    <DishPlateItem
                      key={dish._id || dish.id}
                      dish={dish}
                      index={idx}
                      count={count}
                      wheelAngle={wheelAngle}
                      isActive={idx === displayedIndex}
                      isHovered={idx === hoveredIndex}
                      ringColor={RING_COLORS[idx % RING_COLORS.length]}
                      quarterTable={!isMobile}
                      onHoverStart={(i) => setHoveredIndex(i)}
                      onHoverEnd={() => setHoveredIndex(null)}
                      onSelect={handlePlateSelect}
                    />
                  ))}
                </motion.div>

                {/* 3 Orbiting Key Ingredients fanning cleanly around the highlighted active dish */}
                {!isMobile && heroStage === 'docked' && meta.callouts?.length > 0 && (() => {
                  const orbitSpots = [
                    { x: 17.5, y: -11.5 }, // upper-right
                    { x: 20.5, y: 0 },     // dead right
                    { x: 17.5, y: 11.5 },  // lower-right
                  ];
                  const topIngredients = meta.callouts.slice(0, 3);
                  return (
                    <div
                      className="tw-wheel-orbit-ing"
                      aria-label={`Key ingredients for ${activeDish?.name}`}
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <AnimatePresence mode="wait">
                        <motion.div
                          key={`wheel-ing-${activeId}`}
                          className="tw-wheel-orbit-stage"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.2 }}
                        >
                          {/* Delicate dashed leader lines from the active dish rim to each of the 3 pills */}
                          <svg
                            className="tw-wheel-ing-svg"
                            viewBox="-50 -50 100 100"
                            aria-hidden="true"
                          >
                            {topIngredients.map((c, idx) => {
                              const spot = orbitSpots[idx] || orbitSpots[1];
                              const len = Math.hypot(spot.x, spot.y) || 1;
                              const startX = (spot.x / len) * 13.6;
                              const startY = (spot.y / len) * 13.6;
                              return (
                                <motion.line
                                  key={c.name}
                                  x1={startX}
                                  y1={startY}
                                  x2={spot.x}
                                  y2={spot.y}
                                  stroke="rgba(194, 29, 45, 0.48)"
                                  strokeWidth="0.26"
                                  strokeDasharray="0.9 0.9"
                                  initial={{ pathLength: 0, opacity: 0 }}
                                  animate={{ pathLength: 1, opacity: 1 }}
                                  transition={{ duration: 0.34, delay: idx * 0.06, ease: LINE_EASE }}
                                />
                              );
                            })}
                          </svg>

                          {topIngredients.map((c, idx) => {
                            const spot = orbitSpots[idx] || orbitSpots[1];
                            return (
                              <motion.div
                                key={c.name}
                                className="tw-wheel-orbit-chip"
                                style={{
                                  left: `calc(${spot.x}%)`,
                                  top: `calc(${spot.y}%)`,
                                }}
                                initial={{ opacity: 0, scale: 0.72, x: -10 }}
                                animate={{ opacity: 1, scale: 1, x: 0 }}
                                transition={{
                                  type: 'spring',
                                  stiffness: 260,
                                  damping: 22,
                                  delay: 0.08 + idx * 0.065,
                                }}
                              >
                                <span
                                  className="tw-wheel-ing-orb"
                                  style={{ background: c.tint }}
                                  aria-hidden="true"
                                >
                                  {c.icon}
                                </span>
                                <div className="tw-wheel-ing-copy">
                                  <strong>{c.name}</strong>
                                  <small>{c.note}</small>
                                </div>
                              </motion.div>
                            );
                          })}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  );
                })()}
              </motion.div>
            ) : (
              <motion.div
                key={`tw-detail-view-${activeId}`}
                className="tw-detail-stage"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35 }}
              >
                <motion.div
                  className="tw-detail-platter"
                  initial={{ scale: 0.72, x: 90, opacity: 0.4 }}
                  animate={{ scale: 1, x: 0, opacity: 1 }}
                  exit={{ scale: 0.78, x: 80, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 115, damping: 20 }}
                  aria-hidden="true"
                >
                  <div className="tw-detail-platter-ring" />
                </motion.div>

                <span className="tw-detail-watermark" aria-hidden="true">
                  DUM &amp; FIRE
                </span>

                <svg className="tw-callouts-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {meta.callouts.map((c, idx) => (
                    <motion.line
                      key={c.name}
                      x1="48"
                      y1="51"
                      x2={c.x}
                      y2={c.y}
                      stroke="rgba(112, 74, 42, 0.36)"
                      strokeWidth="0.3"
                      strokeDasharray="1.2 1.2"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 1 }}
                      transition={{
                        duration: 0.55,
                        delay: prefersReducedMotion ? 0 : 0.25 + idx * 0.08,
                        ease: [0.22, 1, 0.36, 1],
                      }}
                    />
                  ))}
                </svg>

                <motion.div
                  className="tw-hero-bowl-wrap"
                  initial={{ scale: 0.52, rotate: -26, opacity: 0 }}
                  animate={{ scale: 1, rotate: 0, opacity: 1 }}
                  exit={{ scale: 0.65, rotate: 18, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 145, damping: 19 }}
                >
                  <motion.div
                    className="tw-hero-bowl-halo"
                    animate={prefersReducedMotion ? undefined : { rotate: 360 }}
                    transition={{ duration: 48, repeat: Infinity, ease: 'linear' }}
                    aria-hidden="true"
                  />
                  <div className="tw-hero-bowl-rim">
                    <div className="tw-hero-bowl-inner">
                      <img
                        src={resolveMenuImage(activeDish, { preferLocal: true })}
                        alt={activeDish?.name}
                        onError={(e) => {
                          const fallback = getLocalMenuImage(activeDish);
                          if (!e.currentTarget.dataset.localTried) {
                            e.currentTarget.dataset.localTried = '1';
                            e.currentTarget.src = fallback;
                          } else {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = HERO_FALLBACK_FRAME;
                          }
                        }}
                      />
                    </div>
                  </div>
                </motion.div>

                {meta.callouts.map((c, idx) => (
                  <motion.div
                    key={c.name}
                    className={`tw-callout-chip ${c.align === 'right' ? 'is-align-right' : ''}`}
                    style={{ left: `${c.x}%`, top: `${c.y}%` }}
                    initial={{ scale: 0.5, opacity: 0, y: 12 }}
                    animate={
                      prefersReducedMotion
                        ? { scale: 1, opacity: 1, y: 0 }
                        : { scale: 1, opacity: 1, y: [0, idx % 2 === 0 ? -5 : 5, 0] }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0.25 }
                        : {
                            scale: { type: 'spring', stiffness: 260, damping: 20, delay: 0.22 + idx * 0.08 },
                            opacity: { duration: 0.35, delay: 0.22 + idx * 0.08 },
                            y: {
                              duration: 4 + idx * 0.4,
                              repeat: Infinity,
                              ease: 'easeInOut',
                              delay: 0.6 + idx * 0.15,
                            },
                          }
                    }
                  >
                    <span className="tw-callout-orb" style={{ background: c.tint }} aria-hidden="true">
                      {c.icon}
                    </span>
                    <div className="tw-callout-card">
                      <span className="tw-callout-title">{c.name}</span>
                      <span className="tw-callout-sub">{c.note}</span>
                    </div>
                  </motion.div>
                ))}

                <div className="tw-mobile-callouts">
                  {meta.callouts.map((c, idx) => (
                    <motion.div
                      key={c.name}
                      className="tw-mobile-callout-pill"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.2 + idx * 0.06, duration: 0.3 }}
                    >
                      <span
                        className="tw-mobile-callout-dot"
                        style={{ background: c.tint }}
                        aria-hidden="true"
                      >
                        {c.icon}
                      </span>
                      <span>{c.name}</span>
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Live Open Status Badge */}
      <div className="tw-status-badge" role="status" aria-live="polite">
        <span className={`tw-status-dot ${kitchenStatus.isOpen ? '' : 'is-closed'}`} aria-hidden="true" />
        <span>{kitchenStatus.label}</span>
      </div>

      {/* Seamless Bottom Red Marquee Ticker */}
      <div className="tw-marquee" aria-label="Restaurant highlights">
        <div className="tw-marquee-track">
          {marqueeList.map((msg, i) => (
            <span key={`${msg}-${i}`} className="tw-marquee-item">
              <span>{msg}</span>
              <span className="tw-marquee-dot" aria-hidden="true" />
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
