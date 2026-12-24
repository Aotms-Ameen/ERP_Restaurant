import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Heart, Minus, Plus, Search, ShoppingBag } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCart, useOrders } from '../../context/useContextHooks';
import {
  HERO_FALLBACK_FRAME,
  getLocalMenuImage,
  resolveMenuImage,
} from '../../utils/menuImage';
import { flyToCart } from '../micro/flyToCart';
import useFavorite from '../micro/useFavorite';

const formatINR = (amount) => {
  const num = Number(amount || 0);
  return `₹${Number.isInteger(num) ? num : num.toFixed(2)}`;
};

function FavoriteHeart({ id, name }) {
  const [fav, toggle] = useFavorite(id);
  const [unfaving, setUnfaving] = useState(false);

  return (
    <button
      type="button"
      className={`bb-fav-btn${fav ? ' is-fav' : ''}${unfaving ? ' is-unfav' : ''}`}
      aria-label={fav ? `Remove ${name} from favourites` : `Add ${name} to favourites`}
      aria-pressed={fav}
      onClick={(e) => {
        e.stopPropagation();
        if (fav) {
          toggle(e);
          setUnfaving(true);
          window.setTimeout(() => setUnfaving(false), 300);
        } else {
          toggle(e);
        }
      }}
    >
      <Heart size={16} strokeWidth={1.8} fill={fav ? 'currentColor' : 'none'} aria-hidden="true" />
    </button>
  );
}

export default function MenuSection({ orderSummary, onChangeOrderMode } = {}) {
  const { menu } = useOrders();
  const { cart, addToCart, removeFromCart, total } = useCart();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Cart entry points (View Cart, Checkout) go straight to the cart page.
  const openCart = () => navigate('/cart');

  const [searchQuery, setSearchQuery] = useState('');
  const [dietFilter, setDietFilter] = useState('all'); // 'all' | 'veg' | 'non-veg'
  const [recentlyAdded, setRecentlyAdded] = useState(null);
  const addLocksRef = useRef({});
  const addedTimersRef = useRef({});
  const gridRef = useRef(null);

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

  useEffect(() => {
    const cat = searchParams.get('category');
    if (cat) {
      const timer = setTimeout(() => {
        document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 250);
      return () => clearTimeout(timer);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menu.map((item) => item.category).filter(Boolean)));
    return ['All', ...unique];
  }, [menu]);

  const categoryCounts = useMemo(() => {
    const counts = { All: menu.length };
    for (const item of menu) {
      const cat = item.category || 'Other';
      counts[cat] = (counts[cat] || 0) + 1;
    }
    return counts;
  }, [menu]);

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

  const handleAdd = (item, sourceEl) => {
    const id = item._id || item.id;
    // Guard against rapid double-clicks adding the same line twice.
    const now = Date.now();
    if (now - (addLocksRef.current[id] || 0) < 320) return;
    addLocksRef.current[id] = now;
    const prevQty = cartQtyMap[id] || 0;

    addToCart({
      id,
      _id: id,
      name: item.name,
      category: item.category,
      price: Number(item.price || 0),
      image: item.image,
      image_url: item.image_url,
    });

    // Fly the dish towards the navbar cart pill; falls back to a badge bump.
    flyToCart(sourceEl || null, null, { image: resolveMenuImage(item) });

    setRecentlyAdded({ id, fromZero: prevQty === 0 });
    window.clearTimeout(addedTimersRef.current[id]);
    addedTimersRef.current[id] = window.setTimeout(() => {
      setRecentlyAdded((prev) => (prev && prev.id === id ? null : prev));
    }, 1100);
  };

  useEffect(() => () => {
    Object.values(addedTimersRef.current).forEach((t) => window.clearTimeout(t));
  }, []);

  // Replay a soft fade whenever the active category, diet filter or search
  // changes so results feel like they transition in instead of snapping.
  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return undefined;
    grid.classList.remove('is-refiltering');
    void grid.offsetWidth;
    grid.classList.add('is-refiltering');
    const timer = window.setTimeout(() => grid.classList.remove('is-refiltering'), 360);
    return () => window.clearTimeout(timer);
  }, [activeCategory, dietFilter, searchQuery]);

  return (
    <section id="menu" className="bb-section bb-menu">
      <div className="bb-container">
        <div className="bb-menu-header">
          <div>
            <span className="bb-eyebrow">
              AOTMS ERP CULINARY COLLECTION · {menu.length} CREATIONS
            </span>
            <h2 className="bb-section-title">
              The Royal Menu,
              <span className="bb-serif-italic"> crafted to order.</span>
            </h2>
          </div>

          <div className="bb-menu-header-actions">
            {orderSummary && (
              <div className="bb-order-pill">
                <span className="bb-order-pill-main">{orderSummary.label}</span>
                {orderSummary.detail && (
                  <span className="bb-order-pill-sub">{orderSummary.detail}</span>
                )}
                {onChangeOrderMode && (
                  <button type="button" className="bb-order-pill-change" onClick={onChangeOrderMode}>
                    Change
                  </button>
                )}
              </div>
            )}

            {cartCount > 0 && (
              <button type="button" className="bb-btn-primary" onClick={openCart}>
                <ShoppingBag size={15} strokeWidth={1.75} />
                <span>
                  View Cart ({cartCount}) · {formatINR(total)}
                </span>
                <ArrowRight size={15} strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>

        <div className="bb-menu-toolbar">
          <div className="bb-menu-search">
            <Search size={15} className="bb-menu-search-icon" aria-hidden="true" />
            <input
              id="menu-search"
              name="menu_search"
              type="text"
              placeholder="Search biryani, curries, starters..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search menu items"
            />
          </div>

          <div className="bb-diet-switch" role="group" aria-label="Filter by diet">
            {[
              { value: 'all', label: 'All' },
              { value: 'veg', label: 'Veg' },
              { value: 'non-veg', label: 'Non-Veg' },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                className={dietFilter === option.value ? 'is-active' : ''}
                onClick={() => setDietFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <div className="bb-menu-filters" role="tablist" aria-label="Menu Categories">
          {categories.map((category) => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={activeCategory === category}
              className={`bb-filter-tab ${activeCategory === category ? 'is-active' : ''}`}
              onClick={() => setActiveCategory(category)}
            >
              <span>{category}</span>
              <span className="bb-filter-count">{categoryCounts[category] || 0}</span>
            </button>
          ))}
        </div>

        <div className="bb-menu-grid" ref={gridRef}>
          {visibleItems.length > 0 ? (
            visibleItems.map((item) => {
              const id = item._id || item.id;
              const qtyInCart = cartQtyMap[id] || 0;
              // First add from zero shows a brief green "Added ✓" confirmation,
              // then falls through to the regular quantity stepper.
              const showAddedConfirm = recentlyAdded?.id === id && recentlyAdded?.fromZero && qtyInCart > 0;
              const isVeg = Boolean(item.is_veg ?? item.isVeg ?? false);
              const isAvailable =
                (item.is_available ?? item.available ?? true) &&
                (item.stock == null || item.stock > 0);
              const desc =
                item.description ||
                item.desc ||
                'Slow-crafted with heirloom spices and fragrant basmati.';

              return (
                <article key={id} className="bb-menu-card">
                  <div className="bb-menu-thumb">
                    <img
                      src={resolveMenuImage(item)}
                      alt={item.name}
                      loading="lazy"
                      decoding="async"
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
                      className={`bb-diet-badge ${isVeg ? 'is-veg' : 'is-non-veg'}`}
                      title={isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
                    >
                      <span className="bb-diet-dot" />
                    </span>
                    <FavoriteHeart id={id} name={item.name} />
                  </div>

                  <div className="bb-menu-body">
                    <div className="bb-menu-card-top">
                      <span className="bb-menu-tag">{item.category}</span>
                      <span className="bb-menu-price">{formatINR(item.price)}</span>
                    </div>

                    <h3 className="bb-menu-name">{item.name}</h3>
                    <p className="bb-menu-desc">{desc}</p>

                    <div className="bb-menu-footer">
                      {qtyInCart > 0 && !showAddedConfirm ? (
                        <div className="bb-card-qty-bar">
                          <div className="bb-card-stepper">
                            <button
                              type="button"
                              onClick={() => removeFromCart(id)}
                              aria-label={`Remove one ${item.name}`}
                            >
                              <Minus size={14} />
                            </button>
                            <span key={qtyInCart} className="micro-num">{qtyInCart}</span>
                            <button
                              type="button"
                              disabled={!isAvailable}
                              onClick={(e) => handleAdd(item, e.currentTarget)}
                              aria-label={`Add one more ${item.name}`}
                            >
                              <Plus size={14} />
                            </button>
                          </div>
                          <button
                            type="button"
                            className="bb-btn-instant"
                            onClick={() => navigate('/cart')}
                          >
                            Checkout
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={!isAvailable}
                          aria-live={showAddedConfirm ? 'polite' : undefined}
                          className={`bb-btn-add-cart ${showAddedConfirm ? 'is-added' : ''}`}
                          onClick={(e) => { if (showAddedConfirm) return; handleAdd(item, e.currentTarget); }}
                        >
                          {!isAvailable ? (
                            <span>{item.stock <= 0 ? 'Out of Stock' : 'Unavailable'}</span>
                          ) : showAddedConfirm ? (
                            <span>Added ✓</span>
                          ) : (
                            <>
                              <Plus size={14} strokeWidth={2} />
                              <span>Add to Cart</span>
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
            <div className="bb-menu-empty">
              No dishes match your current filters. Try another category or clear the search.
            </div>
          )}
        </div>

        {cartCount > 0 && (
          <div className="bb-mobile-cart-bar">
            <button
              type="button"
              className="bb-btn-primary bb-btn-full"
              onClick={openCart}
            >
              <ShoppingBag size={15} strokeWidth={1.75} />
              <span>
                View Cart ({cartCount}) · {formatINR(total)}
              </span>
              <ArrowRight size={15} strokeWidth={1.75} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
