import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  Gift,
  MoveHorizontal,
  Plus,
  Utensils,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CRAFT_PILLARS, INGREDIENT_LAYERS } from '../../data/landingData';
import { useCart, useOrders } from '../../context/useContextHooks';
import { MOCK_MENU } from '../../context/menuData';
import { HERO_FALLBACK_FRAME, getLocalMenuImage, resolveMenuImage } from '../../utils/menuImage';
import { assetUrl } from '../../config/siteConfig';

const formatINR = (amount) => {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(0)}`;
};

const MARQUEE_DEFAULT = [
  'DUM BIRYANI',
  'HANDI CRAFT',
  'SAFFRON BASMATI',
  'VIJAYAWADA',
  'SLOW COOKED',
  'HEIRLOOM SPICES',
];

const DELICIOUS_WORDS = ['DANGEROUSLY', 'MUCH TOO', 'WILDLY', 'SERIOUSLY'];

/* ── Animated numeric counter (e.g., 18h, 24m, 55m) ── */
function AnimatedMetric({ value }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.5 });
  const prefersReducedMotion = useReducedMotion();
  const match = String(value || '').match(/^(\d+)(.*)$/);
  const targetNum = match ? Number(match[1]) : 0;
  const suffix = match ? match[2] : value;
  const [display, setDisplay] = useState(prefersReducedMotion ? targetNum : 0);

  useEffect(() => {
    if (!inView || !match) return undefined;
    if (prefersReducedMotion) {
      setDisplay(targetNum);
      return undefined;
    }
    const start = performance.now();
    const duration = 900;
    let rafId;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(targetNum * eased));
      if (t < 1) rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, targetNum, match, prefersReducedMotion]);

  return (
    <span ref={ref} className="rl-pillar-num">
      {match ? `${display}${suffix}` : value}
    </span>
  );
}

/* ── Scroll-linked Marquee Band (matches reel's shifting giant outlined bands) ── */
export function ReelMarqueeBand({
  items = MARQUEE_DEFAULT,
  variant = 'outline',
}) {
  const bandRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: bandRef,
    offset: ['start end', 'end start'],
  });
  const scrollShift = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReducedMotion ? [0, 0] : variant === 'outline' ? [60, -140] : [-40, 80]
  );

  const repeated = [...items, ...items, ...items];
  return (
    <div
      ref={bandRef}
      className={`rl-marquee-band ${variant === 'solid' ? 'is-solid' : 'is-outline'}`}
      aria-hidden="true"
    >
      <motion.div className="rl-marquee-scroll-wrap" style={{ x: scrollShift }}>
        <div className="rl-marquee-track">
          {repeated.map((text, idx) => (
            <span key={`${text}-${idx}`} className="rl-marquee-word">
              <span>{text}</span>
              <span className="rl-marquee-star">•</span>
            </span>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

/* ── Dark Craft Banner with scroll parallax & animated counters ── */
export function ReelCraftBanner({ onOrderNow }) {
  const sectionRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });
  const bgY = useTransform(scrollYProgress, [0, 1], prefersReducedMotion ? [0, 0] : [-30, 40]);

  return (
    <section ref={sectionRef} id="craft" className="rl-craft-section" aria-label="Our Craft">
      <div className="rl-container">
        <motion.div
          className="rl-craft-banner"
          initial={{ opacity: 0, y: 28, scale: 0.98 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="rl-craft-banner-glow" aria-hidden="true" />
          <motion.img
            style={{ y: bgY }}
            src={assetUrl('frames/desktop/frame_000.webp')}
            alt=""
            className="rl-craft-bg-img"
            aria-hidden="true"
            onError={(e) => { e.currentTarget.style.display = 'none'; }}
          />
          <div className="rl-craft-banner-inner">
            <span className="rl-craft-eyebrow">OUR CRAFT · DUM PUKHT</span>
            <h2 className="rl-craft-headline">
              CLEAN FLAVOURS.
              <span> FIERCE FIRE.</span>
              <br />
              HONEST INGREDIENTS.
            </h2>
            <p className="rl-craft-quote">
              “Flavour you can see. Craft you can feel. Biryani, revealed.”
            </p>
            <motion.button
              type="button"
              whileHover={{ scale: 1.04 }}
              whileTap={{ scale: 0.96 }}
              className="rl-btn-gold"
              onClick={onOrderNow}
            >
              <span>Reserve a Freshly Sealed Handi</span>
              <ArrowRight size={14} strokeWidth={2.4} />
            </motion.button>
          </div>

          <div className="rl-craft-pillars-grid">
            {CRAFT_PILLARS.map((pillar, idx) => (
              <motion.div
                key={pillar.title}
                className="rl-craft-pillar"
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                whileHover={{ y: -5, borderColor: 'rgba(242,196,56,0.52)' }}
                transition={{ duration: 0.45, delay: idx * 0.1 }}
              >
                <AnimatedMetric value={pillar.number} />
                <h3>{pillar.title}</h3>
                <p>{pillar.body}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/* ── 3D Opening & Page-Turning Menu Flipbook (Signature reel animation 00:40–00:48!) ── */
export function ReelMenuFlipbook() {
  const { menu } = useOrders();
  const { addToCart } = useCart();
  const prefersReducedMotion = useReducedMotion();
  const sourceMenu = menu && menu.length > 0 ? menu : MOCK_MENU;

  const bookRef = useRef(null);
  const inView = useInView(bookRef, { once: true, amount: 0.35 });

  // Group real menu items by category so each spread showcases 2 categories
  const pages = useMemo(() => {
    const map = new Map();
    for (const item of sourceMenu) {
      if (!item) continue;
      const cat = String(item.category || 'Specials').trim();
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat).push(item);
    }
    return Array.from(map.entries()).map(([category, items]) => ({
      category,
      items: items.slice(0, 6),
    }));
  }, [sourceMenu]);

  const spreads = useMemo(() => {
    const list = [];
    for (let i = 0; i < pages.length; i += 2) {
      list.push({
        left: pages[i],
        right: pages[i + 1] || null,
      });
    }
    return list;
  }, [pages]);

  const [isOpen, setIsOpen] = useState(false);
  const [spreadIdx, setSpreadIdx] = useState(0);
  const [direction, setDirection] = useState(1);

  // Auto-open the hardcover menu book in 3D when scrolled into view (like the reel!)
  useEffect(() => {
    if (!inView || isOpen) return undefined;
    const t = setTimeout(() => setIsOpen(true), prefersReducedMotion ? 50 : 520);
    return () => clearTimeout(t);
  }, [inView, isOpen, prefersReducedMotion]);

  const activeSpread = spreads[spreadIdx] || spreads[0];

  const turnSpread = (delta) => {
    if (!spreads.length) return;
    setDirection(delta >= 0 ? 1 : -1);
    setSpreadIdx((prev) => (prev + delta + spreads.length) % spreads.length);
  };

  const renderPage = (page, side) => {
    if (!page) {
      return (
        <div className={`rl-book-page is-${side} is-blank`}>
          <div className="rl-book-ornament">
            <span>AOTMS ERP</span>
            <small>Freshly Sealed Daily</small>
            <p>
              2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada
            </p>
          </div>
        </div>
      );
    }
    return (
      <div className={`rl-book-page is-${side}`}>
        <div className="rl-book-page-head">
          <span className="rl-book-chapter">{page.category}</span>
          <span className="rl-book-seal">AOTMS</span>
        </div>
        <ul className="rl-book-items">
          {page.items.map((item) => {
            const id = item._id || item.id;
            return (
              <li key={id} className="rl-book-item-row">
                <div className="rl-book-item-info">
                  <strong>{item.name}</strong>
                  <span>{item.description || item.desc || 'Heirloom spices & fresh craft'}</span>
                </div>
                <div className="rl-book-item-right">
                  <em>{formatINR(item.price)}</em>
                  <button
                    type="button"
                    aria-label={`Add ${item.name} to cart`}
                    onClick={() =>
                      addToCart({
                        id,
                        _id: id,
                        name: item.name,
                        category: item.category,
                        price: Number(item.price || 0),
                        image: item.image,
                        image_url: item.image_url,
                      })
                    }
                  >
                    <Plus size={11} strokeWidth={2.8} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
        <span className="rl-book-page-foot">{side === 'left' ? `CH. ${spreadIdx * 2 + 1}` : `CH. ${spreadIdx * 2 + 2}`}</span>
      </div>
    );
  };

  return (
    <section ref={bookRef} className="rl-book-section" aria-label="Interactive 3D Menu Book">
      <div className="rl-book-backdrop-text" aria-hidden="true">
        <span>THE MENU</span>
        <span>•</span>
        <span>ROYAL DUM</span>
      </div>

      <div className="rl-container rl-book-wrap">
        <div className="rl-book-header">
          <span className="rl-eyebrow-crimson">
            <BookOpen size={12} style={{ display: 'inline', marginRight: 6 }} />
            INTERACTIVE MENU BOOK
          </span>
          <h2>
            FLIP THROUGH THE <span>MENU</span>
          </h2>
        </div>

        <div className="rl-book-stage">
          <AnimatePresence mode="wait">
            {!isOpen ? (
              <motion.button
                key="closed-cover"
                type="button"
                className="rl-book-cover"
                onClick={() => setIsOpen(true)}
                initial={{ rotateY: -22, scale: 0.9, opacity: 0 }}
                animate={{ rotateY: 0, scale: 1, opacity: 1 }}
                exit={{ rotateY: -115, opacity: 0, scale: 0.94 }}
                transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ rotateY: -10, scale: 1.03 }}
              >
                <span className="rl-cover-border" />
                <img
                  src={assetUrl('image.png')}
                  alt=""
                  className="rl-cover-logo"
                  onError={(e) => { e.currentTarget.style.display = 'none'; }}
                />
                <strong>AOTMS ERP</strong>
                <span className="rl-cover-sub">THE MENU</span>
                <small>Tap to open book</small>
              </motion.button>
            ) : (
              <motion.div
                key="open-book"
                className="rl-book-open"
                initial={{ rotateX: 12, scale: 0.86, opacity: 0 }}
                animate={{ rotateX: 0, scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 120, damping: 18 }}
              >
                <div className="rl-book-spine" aria-hidden="true" />
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={`spread-${spreadIdx}`}
                    className="rl-book-spread"
                    custom={direction}
                    initial={{
                      opacity: 0,
                      rotateY: direction > 0 ? 18 : -18,
                      x: direction > 0 ? 24 : -24,
                    }}
                    animate={{ opacity: 1, rotateY: 0, x: 0 }}
                    exit={{
                      opacity: 0,
                      rotateY: direction > 0 ? -24 : 24,
                      x: direction > 0 ? -24 : 24,
                    }}
                    transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {renderPage(activeSpread?.left, 'left')}
                    {renderPage(activeSpread?.right, 'right')}
                  </motion.div>
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="rl-book-controls">
          <button type="button" onClick={() => setIsOpen((v) => !v)} className="rl-book-toggle-btn">
            {isOpen ? 'Close Cover' : 'Open Book'}
          </button>
          {isOpen && spreads.length > 1 && (
            <div className="rl-book-pager">
              <button type="button" onClick={() => turnSpread(-1)} aria-label="Previous spread">
                <ChevronLeft size={16} />
              </button>
              <span>
                {spreadIdx + 1} / {spreads.length}
              </span>
              <button type="button" onClick={() => turnSpread(1)} aria-label="Next spread">
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

/* ── Cycling "DANGEROUSLY / WILDLY / SERIOUSLY DELICIOUS." + Tilted Card Fan (00:54–01:05!) ── */
export function ReelDeliciousFanCarousel() {
  const { menu } = useOrders();
  const prefersReducedMotion = useReducedMotion();
  const [wordIdx, setWordIdx] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion) return undefined;
    const t = setInterval(() => {
      setWordIdx((prev) => (prev + 1) % DELICIOUS_WORDS.length);
    }, 2200);
    return () => clearInterval(t);
  }, [prefersReducedMotion]);

  const fanCards = useMemo(() => {
    const src = menu && menu.length > 0 ? menu : MOCK_MENU;
    return src.slice(0, 8);
  }, [menu]);

  const doubled = [...fanCards, ...fanCards];
  const tilts = [-3.5, 2.5, -2, 3.2, -2.8, 2.2, -3.1, 2.6];

  return (
    <section className="rl-delicious-section" aria-label="Signature Dishes Showcase">
      <div className="rl-container">
        <div className="rl-delicious-head">
          <div className="rl-delicious-swap-wrap">
            <AnimatePresence mode="wait">
              <motion.span
                key={DELICIOUS_WORDS[wordIdx]}
                className="rl-delicious-word"
                initial={{ y: '100%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                exit={{ y: '-100%', opacity: 0 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              >
                {DELICIOUS_WORDS[wordIdx]}
              </motion.span>
            </AnimatePresence>
          </div>
          <h2 className="rl-delicious-static">DELICIOUS.</h2>
        </div>
      </div>

      <div className="rl-fan-viewport">
        <div className="rl-fan-track">
          {doubled.map((dish, idx) => (
            <motion.article
              key={`${dish._id || dish.id}-${idx}`}
              className="rl-fan-card"
              style={{ rotate: tilts[idx % tilts.length] }}
              whileHover={{ rotate: 0, y: -14, scale: 1.06, zIndex: 10 }}
              transition={{ type: 'spring', stiffness: 280, damping: 20 }}
            >
              <div className="rl-fan-img-wrap">
                <img
                  src={resolveMenuImage(dish)}
                  alt={dish.name}
                  loading="lazy"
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
                <span className="rl-fan-num">{String((idx % fanCards.length) + 1).padStart(2, '0')}</span>
              </div>
              <div className="rl-fan-caption">
                <strong>{dish.name}</strong>
                <span>{formatINR(dish.price)}</span>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ── Animated Crimson Featured Special Banner (01:06–01:08!) ── */
export function ReelFeaturedSpecialCard() {
  const { menu } = useOrders();
  const { addToCart } = useCart();
  const prefersReducedMotion = useReducedMotion();

  const specials = useMemo(() => {
    const src = menu && menu.length > 0 ? menu : MOCK_MENU;
    const combos = src.filter((i) => /combo|feast|pack|mutton.*biryani/i.test(`${i.name} ${i.category}`));
    return (combos.length >= 2 ? combos : src).slice(0, 4);
  }, [menu]);

  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (prefersReducedMotion || specials.length <= 1) return undefined;
    const t = setInterval(() => {
      setIdx((p) => (p + 1) % specials.length);
    }, 3600);
    return () => clearInterval(t);
  }, [prefersReducedMotion, specials.length]);

  const item = specials[idx] || specials[0];
  if (!item) return null;
  const id = item._id || item.id;

  return (
    <section className="rl-special-section" aria-label="Featured House Special">
      <div className="rl-container">
        <div className="rl-special-card">
          <div className="rl-special-glow" aria-hidden="true" />
          <div className="rl-special-left">
            <span className="rl-special-eyebrow">CHEF&apos;S SPOTLIGHT</span>
            <AnimatePresence mode="wait">
              <motion.div
                key={`spec-txt-${id}`}
                initial={{ opacity: 0, x: -24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 24 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
              >
                <h2 className="rl-special-title">{item.name}</h2>
                <p className="rl-special-desc">
                  {item.description || item.desc || 'Slow-cooked in small batches with heritage spices.'}
                </p>
                <div className="rl-special-actions">
                  <strong>{formatINR(item.price)}</strong>
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    className="rl-btn-gold"
                    onClick={() =>
                      addToCart({
                        id,
                        _id: id,
                        name: item.name,
                        category: item.category,
                        price: Number(item.price || 0),
                        image: item.image,
                        image_url: item.image_url,
                      })
                    }
                  >
                    <Plus size={14} strokeWidth={2.5} />
                    <span>Add Special</span>
                  </motion.button>
                </div>
              </motion.div>
            </AnimatePresence>

            <div className="rl-special-dots">
              {specials.map((s, i) => (
                <button
                  key={s._id || s.id}
                  type="button"
                  aria-label={`Show ${s.name}`}
                  className={i === idx ? 'is-active' : ''}
                  onClick={() => setIdx(i)}
                />
              ))}
            </div>
          </div>

          <div className="rl-special-right">
            <AnimatePresence mode="wait">
              <motion.div
                key={`spec-img-${id}`}
                className="rl-special-plate"
                initial={{ scale: 0.65, rotate: -35, x: 60, opacity: 0 }}
                animate={{ scale: 1, rotate: 0, x: 0, opacity: 1 }}
                exit={{ scale: 0.72, rotate: 28, x: -50, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 130, damping: 18 }}
              >
                <img
                  src={resolveMenuImage(item)}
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
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Editorial 9-Layer Anatomy Section (preserves all INGREDIENT_LAYERS data) ── */
export function ReelIngredientsEditorial() {
  return (
    <section id="ingredients" className="rl-editorial-section" aria-label="Anatomy of the Handi">
      <div className="rl-container">
        <motion.div
          className="rl-editorial-head"
          initial={{ opacity: 0, y: 22 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.55 }}
        >
          <span className="rl-eyebrow-crimson">ANATOMY OF THE HANDI</span>
          <h2 className="rl-editorial-title">
            NINE DELIBERATE
            <span> LAYERS.</span>
          </h2>
          <p className="rl-editorial-sub">
            From the porcelain steam seal to the final touch of hand-churned raita, every component
            earns its place along the central axis.
          </p>
        </motion.div>

        <div className="rl-layers-grid">
          {INGREDIENT_LAYERS.map((layer, idx) => (
            <motion.article
              key={layer.order}
              className={`rl-layer-card is-${layer.accent}`}
              initial={{ opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.42, delay: (idx % 3) * 0.08 }}
              whileHover={{ y: -7, scale: 1.015 }}
            >
              <div className="rl-layer-top">
                <span className="rl-layer-num">{layer.order}</span>
                <span className="rl-layer-origin">{layer.origin}</span>
              </div>
              <h3>{layer.name}</h3>
              <p>{layer.description}</p>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
}

const EXPERIENCE_CARDS = [
  {
    id: 'reservations',
    tag: 'DINE-IN EXPERIENCE',
    title: 'RESERVE A TABLE',
    desc: 'Book intimate dinners, family feasts, and royal handi tastings.',
    icon: Calendar,
    image: 'images/menu/royal-mutton-biryani.webp',
  },
  {
    id: 'gift-cards',
    tag: 'SHARE THE FEAST',
    title: 'GIFT CARDS',
    desc: 'Send digital biryani gift cards for birthdays, teams, and celebrations.',
    icon: Gift,
    image: 'images/menu/rasmalai.webp',
  },
  {
    id: 'games',
    tag: 'WAIT-TIME FUN',
    title: 'PARTY GAMES',
    desc: 'Play quick interactive table games while your sealed handi steams.',
    icon: Gamepad2,
    image: 'images/menu/chicken-lollipop.webp',
  },
  {
    id: 'catering',
    tag: '25+ GUESTS',
    title: 'CEREMONIAL CATERING',
    desc: 'Live dum biryani spreads across Vijayawada and Guntur events.',
    icon: Utensils,
    image: 'images/menu/family-biryani-feast.webp',
  },
];

export function ReelExperiencesStrip({ onJump }) {
  return (
    <section className="rl-mood-section" aria-label="Dining Experiences">
      <div className="rl-container">
        <div className="rl-mood-panel">
          <div className="rl-mood-head">
            <span className="rl-mood-eyebrow">AOTMS ERP EXPERIENCES</span>
            <h2 className="rl-mood-title">EVERY NIGHT HAS A MOOD.</h2>
          </div>

          <div className="rl-mood-grid">
            {EXPERIENCE_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <motion.button
                  key={card.id}
                  type="button"
                  className="rl-mood-card"
                  initial={{ opacity: 0, y: 26, rotate: idx % 2 === 0 ? -2 : 2 }}
                  whileInView={{ opacity: 1, y: 0, rotate: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ type: 'spring', stiffness: 180, damping: 18, delay: idx * 0.08 }}
                  whileHover={{ y: -8, scale: 1.03 }}
                  onClick={() => onJump?.(card.id)}
                >
                  <img
                    src={assetUrl(card.image)}
                    alt={card.title}
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = HERO_FALLBACK_FRAME;
                    }}
                  />
                  <div className="rl-mood-card-overlay" />
                  <div className="rl-mood-card-body">
                    <span className="rl-mood-tag">
                      <Icon size={11} strokeWidth={2.4} />
                      <span>{card.tag}</span>
                    </span>
                    <h3>{card.title}</h3>
                    <p>{card.desc}</p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Split Comparison Slider with Auto-Sweep Preview & Dish Pair Switcher (01:20–01:30!) ── */
export function ReelSplitSlider() {
  const { menu } = useOrders();
  const prefersReducedMotion = useReducedMotion();
  const [splitPct, setSplitPct] = useState(50);
  const [pairIdx, setPairIdx] = useState(0);
  const [userInteracted, setUserInteracted] = useState(false);
  const frameRef = useRef(null);
  const inView = useInView(frameRef, { once: true, amount: 0.4 });
  const draggingRef = useRef(false);

  const sourceMenu = menu && menu.length > 0 ? menu : MOCK_MENU;

  const pairs = useMemo(() => {
    const fires = sourceMenu.filter((i) => /65|tikka|lollipop|rogan|apollo/i.test(i.name || ''));
    const dums = sourceMenu.filter((i) => /biryani/i.test(i.name || ''));
    const list = [];
    const maxPairs = Math.min(3, Math.max(1, Math.min(fires.length || 1, dums.length || 1)));
    for (let i = 0; i < maxPairs; i += 1) {
      list.push({
        fire: fires[i] || sourceMenu[1] || sourceMenu[0],
        dum: dums[i] || sourceMenu[0],
      });
    }
    return list;
  }, [sourceMenu]);

  // Smooth inviting left→right→center demo sweep when entering viewport
  useEffect(() => {
    if (!inView || userInteracted || prefersReducedMotion) return undefined;
    let rafId;
    const start = performance.now();
    const duration = 2200;
    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      if (t < 1 && !draggingRef.current) {
        const wave = 50 + Math.sin(t * Math.PI * 2) * 26 * (1 - t * 0.4);
        setSplitPct(wave);
        rafId = requestAnimationFrame(tick);
      } else {
        setSplitPct(50);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [inView, userInteracted, prefersReducedMotion]);

  const activePair = pairs[pairIdx] || pairs[0];

  const updateFromClientX = (clientX) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(8, Math.min(92, pct)));
  };

  return (
    <section className="rl-split-section" aria-label="Two Stations One Kitchen">
      <div className="rl-container">
        <div className="rl-split-head">
          <span className="rl-split-eyebrow">TWO STATIONS. ONE KITCHEN.</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {pairs.length > 1 && (
              <button
                type="button"
                className="rl-split-switch-btn"
                onClick={() => setPairIdx((p) => (p + 1) % pairs.length)}
              >
                Next Pair ({pairIdx + 1}/{pairs.length})
              </button>
            )}
            <span className="rl-split-pill">Drag to compare</span>
          </div>
        </div>

        <div
          ref={frameRef}
          className="rl-split-frame"
          role="slider"
          aria-label="Compare Fire station and Dum station dishes"
          aria-valuemin={8}
          aria-valuemax={92}
          aria-valuenow={Math.round(splitPct)}
          tabIndex={0}
          onKeyDown={(e) => {
            setUserInteracted(true);
            if (e.key === 'ArrowLeft') setSplitPct((p) => Math.max(8, p - 4));
            if (e.key === 'ArrowRight') setSplitPct((p) => Math.min(92, p + 4));
          }}
          onPointerDown={(e) => {
            setUserInteracted(true);
            draggingRef.current = true;
            e.currentTarget.setPointerCapture?.(e.pointerId);
            updateFromClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromClientX(e.clientX);
          }}
          onPointerUp={() => { draggingRef.current = false; }}
          onPointerCancel={() => { draggingRef.current = false; }}
        >
          {/* RIGHT BASE LAYER: DUM */}
          <div className="rl-split-layer is-right">
            <img
              src={resolveMenuImage(activePair?.dum)}
              alt={activePair?.dum?.name || 'Royal Dum Biryani'}
              draggable={false}
              onError={(e) => {
                const fallback = getLocalMenuImage(activePair?.dum);
                if (!e.currentTarget.dataset.localTried) {
                  e.currentTarget.dataset.localTried = '1';
                  e.currentTarget.src = fallback;
                } else {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = HERO_FALLBACK_FRAME;
                }
              }}
            />
            <div className="rl-split-shade is-right" />
            <div className="rl-split-label is-right">
              <span>DUM</span>
              <small>{activePair?.dum?.name}</small>
            </div>
          </div>

          {/* LEFT CLIPPED LAYER: FIRE */}
          <div
            className="rl-split-layer is-left"
            style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
          >
            <img
              src={resolveMenuImage(activePair?.fire)}
              alt={activePair?.fire?.name || 'Charred Tandoor Starter'}
              draggable={false}
              onError={(e) => {
                const fallback = getLocalMenuImage(activePair?.fire);
                if (!e.currentTarget.dataset.localTried) {
                  e.currentTarget.dataset.localTried = '1';
                  e.currentTarget.src = fallback;
                } else {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = HERO_FALLBACK_FRAME;
                }
              }}
            />
            <div className="rl-split-shade is-left" />
            <div className="rl-split-label is-left">
              <span>FIRE</span>
              <small>{activePair?.fire?.name}</small>
            </div>
          </div>

          <div className="rl-split-divider" style={{ left: `${splitPct}%` }}>
            <motion.div
              className="rl-split-handle"
              animate={userInteracted || prefersReducedMotion ? undefined : { scale: [1, 1.12, 1] }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              <MoveHorizontal size={18} strokeWidth={2.2} />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function ReelFooter({ onScrollToSection }) {
  const navigate = useNavigate();

  const handleJump = (e, sectionId) => {
    e.preventDefault();
    if (onScrollToSection) {
      onScrollToSection(sectionId);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <footer className="rl-footer">
      <div className="rl-container">
        <div className="rl-footer-top">
          <div className="rl-footer-hero-col">
            <span className="rl-footer-eyebrow">AOTMS ERP · VIJAYAWADA</span>
            <h2 className="rl-footer-headline">
              Flavour you can see.
              <br />
              <span>Craft you can feel.</span>
            </h2>
            <p className="rl-footer-tagline">
              Biryani, revealed. A South Indian Authentic Kitchen — available daily for sealed
              handi dispatch, dine-in gatherings, and ceremonial catering.
            </p>
          </div>

          <div className="rl-footer-brand-badge">
            <img
              src={assetUrl('image.png')}
              alt="AOTMS ERP"
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <div>
              <strong>AOTMS ERP</strong>
              <span>Royal Dum Kitchen</span>
            </div>
          </div>
        </div>

        <div className="rl-footer-links-grid">
          <div>
            <h4>EXPLORE</h4>
            <ul>
              <li><a href="#top" onClick={(e) => handleJump(e, 'top')}>Home</a></li>
              <li><a href="#menu" onClick={(e) => handleJump(e, 'menu')}>Menu</a></li>
              <li><a href="#craft" onClick={(e) => handleJump(e, 'craft')}>Our Craft</a></li>
              <li><a href="#ingredients" onClick={(e) => handleJump(e, 'ingredients')}>Ingredients</a></li>
            </ul>
          </div>
          <div>
            <h4>EXPERIENCES</h4>
            <ul>
              <li><a href="#reservations" onClick={(e) => handleJump(e, 'reservations')}>Reservations</a></li>
              <li><a href="#gift-cards" onClick={(e) => handleJump(e, 'gift-cards')}>Gift Cards</a></li>
              <li><a href="#games" onClick={(e) => handleJump(e, 'games')}>Games</a></li>
              <li><a href="#catering" onClick={(e) => handleJump(e, 'catering')}>Catering</a></li>
            </ul>
          </div>
          <div>
            <h4>VISIT &amp; ACCESS</h4>
            <ul>
              <li><a href="#qr-access" onClick={(e) => handleJump(e, 'qr-access')}>Scan QR</a></li>
              <li><a href="#contact" onClick={(e) => handleJump(e, 'contact')}>Contact Us</a></li>
              <li>
                <button type="button" onClick={() => navigate('/privacy-policy')}>
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => navigate('/cart')}>
                  Your Cart
                </button>
              </li>
            </ul>
          </div>
        </div>

        <div className="rl-footer-bottom">
          <span>© 2026 AOTMS ERP · A South Indian Authentic Kitchen</span>
          <span>
            2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada · +91 80199 52233
          </span>
        </div>
      </div>
    </footer>
  );
}
