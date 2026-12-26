import React, { useMemo } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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

export default function TableBuilderSection() {
  const { menu } = useOrders();
  const { cart, removeFromCart, total } = useCart();
  const navigate = useNavigate();

  const cartCount = useMemo(
    () => cart.reduce((sum, entry) => sum + (entry.quantity || 1), 0),
    [cart]
  );

  const trayItems = useMemo(() => {
    if (cart.length > 0) return cart.slice(0, 6);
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
                    Open menu &amp; tap <strong>+ ADD</strong>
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

          {/* CENTER: 3D Interactive Menu Book */}
          <div className="rl-menu-col rl-menu-col-book">
            <ReelMenuFlipbook embedded />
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
    </section>
  );
}
