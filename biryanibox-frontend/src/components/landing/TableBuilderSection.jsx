import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCart, useOrders } from '../../context/useContextHooks';
import {
  HERO_FALLBACK_FRAME,
  getLocalMenuImage,
  resolveMenuImage,
} from '../../utils/menuImage';

const formatINR = (amount) => {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(0)}`;
};

function getTrayPositions(count) {
  if (count <= 0) return [];
  if (count === 1) return [{ left: '50%', top: '50%', size: '54%' }];
  if (count === 2) {
    return [
      { left: '34%', top: '50%', size: '42%' },
      { left: '66%', top: '50%', size: '42%' },
    ];
  }
  const shown = Math.min(count, 6);
  const radius = shown <= 3 ? 25 : 29;
  const size = shown <= 3 ? '36%' : shown === 4 ? '33%' : '29%';
  return Array.from({ length: shown }, (_, i) => {
    const angle = ((360 / shown) * i - 90) * (Math.PI / 180);
    return {
      left: `${50 + radius * Math.cos(angle)}%`,
      top: `${50 + radius * Math.sin(angle)}%`,
      size,
    };
  });
}

export default function TableBuilderSection({ orderSummary, onChangeOrderMode } = {}) {
  const { menu } = useOrders();
  const { cart, addToCart, removeFromCart, total } = useCart();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState('all');
  const [recentlyAdded, setRecentlyAdded] = useState(null);

  const activeCategory = searchParams.get('category') || 'All';

  const setActiveCategory = useCallback(
    (cat) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (cat === 'All') next.delete('category');
          else next.set('category', cat);
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  useEffect(() => {
    const handleReset = () => {
      setActiveCategory('All');
      setSearchQuery('');
      setDietFilter('all');
    };
    window.addEventListener('bb_menu_reset', handleReset);
    return () => window.removeEventListener('bb_menu_reset', handleReset);
  }, [setActiveCategory]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menu.map((item) => item.category).filter(Boolean)));
    return ['All', ...unique];
  }, [menu]);

  const categoryThumbs = useMemo(() => {
    return categories.map((cat) => {
      const sample =
        cat === 'All'
          ? menu.find((i) => /chicken.*biryani/i.test(i.name || '')) || menu[0]
          : menu.find((i) => i.category === cat);
      const count = cat === 'All' ? menu.length : menu.filter((i) => i.category === cat).length;
      return { cat, sample, count };
    });
  }, [categories, menu]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      if (activeCategory !== 'All' && item.category !== activeCategory) return false;
      const isVeg = Boolean(item.is_veg ?? item.isVeg ?? false);
      if (dietFilter === 'veg' && !isVeg) return false;
      if (dietFilter === 'non-veg' && isVeg) return false;
      if (q) {
        const nameMatch = (item.name || '').toLowerCase().includes(q);
        const descMatch = (item.description || item.desc || '').toLowerCase().includes(q);
        const catMatch = (item.category || '').toLowerCase().includes(q);
        if (!nameMatch && !descMatch && !catMatch) return false;
      }
      return true;
    });
  }, [menu, activeCategory, dietFilter, searchQuery]);

  const cartQtyMap = useMemo(() => {
    const map = {};
    for (const entry of cart) {
      const id = entry._id || entry.id;
      map[id] = (map[id] || 0) + (entry.quantity || 1);
    }
    return map;
  }, [cart]);

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + (entry.quantity || 1), 0),
    [cart]
  );

  const trayItems = useMemo(() => {
    if (cart.length > 0) return cart.slice(0, 6);
    // Gentle curated visual preview when cart is empty (non-billable, dimmed)
    return [];
  }, [cart]);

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

  const handleAdd = (item) => {
    const id = item._id || item.id;
    addToCart({
      id,
      _id: id,
      name: item.name,
      category: item.category,
      price: Number(item.price || 0),
      image: item.image,
      image_url: item.image_url,
    });
    setRecentlyAdded(id);
    setTimeout(() => {
      setRecentlyAdded((prev) => (prev === id ? null : prev));
    }, 1000);
  };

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

          {orderSummary && (
            <div className="rl-order-chip">
              <strong>{orderSummary.label}</strong>
              {orderSummary.detail && <span>· {orderSummary.detail}</span>}
              {onChangeOrderMode && (
                <button type="button" onClick={onChangeOrderMode}>
                  Change
                </button>
              )}
            </div>
          )}
        </motion.div>

        {/* 3-Column Platter Builder (Desktop) / Stacked (Mobile) */}
        <div className="rl-builder-grid">
          {/* LEFT: Circular Wooden/Ceramic Serving Tray */}
          <div className="rl-tray-col">
            <div className="rl-tray-outer">
              <div className="rl-tray-inner">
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
                    Tap <strong>+ ADD</strong> to fill your tray
                  </div>
                )}
              </div>
            </div>
            <p className="rl-tray-caption">
              {cartCount > 0
                ? `${cartCount} ${cartCount === 1 ? 'dish' : 'dishes'} plated on your table`
                : 'Preview platter · Add dishes to build your order'}
            </p>
          </div>

          {/* CENTER: Scrollable Menu List */}
          <div className="rl-menu-col">
            <div className="rl-menu-controls">
              <div className="rl-search-box">
                <Search size={14} aria-hidden="true" />
                <input
                  id="rl-menu-search"
                  type="text"
                  placeholder="Search biryani, curries, starters..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search menu items"
                />
              </div>

              <div className="rl-diet-pills" role="group" aria-label="Filter by diet">
                {[
                  { value: 'all', label: 'All' },
                  { value: 'veg', label: 'Veg' },
                  { value: 'non-veg', label: 'Non-Veg' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={dietFilter === opt.value ? 'is-active' : ''}
                    onClick={() => setDietFilter(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rl-dish-list">
              {visibleItems.length > 0 ? (
                visibleItems.map((item) => {
                  const id = item._id || item.id;
                  const qty = cartQtyMap[id] || 0;
                  const isJustAdded = recentlyAdded === id;
                  const isVeg = Boolean(item.is_veg ?? item.isVeg ?? false);
                  const isAvailable =
                    (item.is_available ?? item.available ?? true) &&
                    (item.stock == null || item.stock > 0);
                  const desc =
                    item.description ||
                    item.desc ||
                    'Slow-crafted with heirloom spices and fragrant basmati.';

                  return (
                    <article
                      key={id}
                      className={`rl-dish-row ${qty > 0 ? 'is-in-cart' : ''}`}
                    >
                      <div className="rl-dish-thumb-wrap">
                        <img
                          src={resolveMenuImage(item)}
                          alt={item.name}
                          loading="lazy"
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
                        <span
                          className={`rl-diet-mark ${isVeg ? 'is-veg' : 'is-non-veg'}`}
                          title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                        >
                          <span />
                        </span>
                      </div>

                      <div className="rl-dish-meta">
                        <div className="rl-dish-meta-top">
                          <h3>{item.name}</h3>
                          <span className="rl-dish-price">{formatINR(item.price)}</span>
                        </div>
                        <p>{desc}</p>
                        <div className="rl-dish-meta-foot">
                          <span className="rl-dish-cat-tag">{item.category}</span>

                          {qty > 0 ? (
                            <div className="rl-row-stepper">
                              <button
                                type="button"
                                onClick={() => removeFromCart(id)}
                                aria-label={`Remove one ${item.name}`}
                              >
                                <Minus size={12} strokeWidth={2.5} />
                              </button>
                              <span>{qty}</span>
                              <button
                                type="button"
                                disabled={!isAvailable}
                                onClick={() => handleAdd(item)}
                                aria-label={`Add one more ${item.name}`}
                              >
                                <Plus size={12} strokeWidth={2.5} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={!isAvailable}
                              className={`rl-row-add ${isJustAdded ? 'is-added' : ''}`}
                              onClick={() => handleAdd(item)}
                            >
                              {!isAvailable ? (
                                <span>{item.stock <= 0 ? 'Out' : 'N/A'}</span>
                              ) : isJustAdded ? (
                                <>
                                  <Check size={12} strokeWidth={2.5} />
                                  <span>Added</span>
                                </>
                              ) : (
                                <>
                                  <Plus size={12} strokeWidth={2.5} />
                                  <span>Add</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })
              ) : (
                <div className="rl-dish-empty">
                  No dishes match your filter. Try another category or clear search.
                </div>
              )}
            </div>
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

        {/* Bottom Horizontal Circular Category Strip */}
        <div className="rl-cat-strip-wrap">
          <p className="rl-cat-strip-label">WHAT ARE YOU CRAVING?</p>
          <div className="rl-cat-strip" role="tablist" aria-label="Dish categories">
            {categoryThumbs.map(({ cat, sample, count }) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  className={`rl-cat-chip ${isActive ? 'is-active' : ''}`}
                  onClick={() => setActiveCategory(cat)}
                >
                  <span className="rl-cat-avatar">
                    <img
                      src={sample ? resolveMenuImage(sample) : HERO_FALLBACK_FRAME}
                      alt={cat}
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = HERO_FALLBACK_FRAME;
                      }}
                    />
                  </span>
                  <span className="rl-cat-name">{cat}</span>
                  <span className="rl-cat-count">{count}</span>
                </button>
              );
            })}
          </div>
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
    </section>
  );
}
