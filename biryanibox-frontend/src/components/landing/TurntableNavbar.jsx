import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, LayoutDashboard, LogOut, Menu, ShoppingBag, User, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useCart } from '../../context/useContextHooks';
import { assetUrl } from '../../config/siteConfig';

const NAV_ITEMS = [
  { id: 'top', label: 'Home' },
  { id: 'menu', label: 'Menu' },
  { id: 'catering', label: 'Catering' },
  { id: 'craft', label: 'Kitchen' },
];

export default function TurntableNavbar({ onScrollToSection, onReserveClick }) {
  const [scrolled, setScrolled] = useState(false);
  const [activeId, setActiveId] = useState('top');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [logoError, setLogoError] = useState(false);

  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { cart } = useCart();

  const totalItems = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const isStaff = user?.role && ['owner', 'manager', 'waiter', 'chef'].includes(user.role);
  const isRider = user?.role && ['delivery', 'rider'].includes(user.role);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
      const scrollPos = window.scrollY + 180;
      const order = ['contact', 'craft', 'catering', 'reservations', 'menu', 'top'];
      for (const id of order) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollPos) {
          if (id === 'contact' || id === 'reservations') setActiveId('top');
          else setActiveId(id);
          break;
        }
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 860) setMobileOpen(false);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleNav = (id) => {
    setMobileOpen(false);
    setActiveId(id);
    if (id === 'menu') {
      window.dispatchEvent(new CustomEvent('bb_menu_reset'));
    }
    if (onScrollToSection) {
      onScrollToSection(id);
    } else if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleReserve = () => {
    setMobileOpen(false);
    if (onReserveClick) {
      onReserveClick();
    } else {
      handleNav('reservations');
    }
  };

  const handleOrder = () => {
    setMobileOpen(false);
    if (totalItems > 0) {
      navigate('/cart');
    } else {
      handleNav('menu');
    }
  };

  const handleLogout = () => {
    logout();
    setMobileOpen(false);
    navigate('/');
  };

  return (
    <>
      <motion.header
        initial={{ y: -24, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        className={`tw-nav ${scrolled ? 'is-scrolled' : ''}`}
      >
        <div className="tw-nav-inner">
          <button type="button" className="tw-brand" onClick={() => handleNav('top')}>
            {!logoError ? (
              <img
                src={assetUrl('image.png')}
                alt="AOTMS ERP Logo"
                className="tw-brand-logo"
                onError={() => setLogoError(true)}
              />
            ) : (
              <span className="tw-brand-fallback" aria-hidden="true">
                BB
              </span>
            )}
            <span className="tw-brand-text-wrap">
              <span className="tw-brand-name">AOTMS ERP</span>
              <span className="tw-brand-sub">Royal Dum Kitchen</span>
            </span>
          </button>

          <nav className="tw-nav-pill-group" aria-label="Primary Navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = activeId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`tw-nav-pill ${isActive ? 'is-active' : ''}`}
                  onClick={() => handleNav(item.id)}
                >
                  {isActive && (
                    <motion.span
                      layoutId="twNavActivePill"
                      className="tw-nav-pill-bg"
                      transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                    />
                  )}
                  <span style={{ position: 'relative', zIndex: 1 }}>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="tw-nav-actions">
            <button
              type="button"
              className="tw-nav-account-btn"
              onClick={() => navigate(user ? '/profile' : '/auth')}
              title={user ? user.name || 'Profile' : 'Sign In'}
              aria-label={user ? 'Open profile' : 'Sign in'}
            >
              <User size={15} strokeWidth={1.9} />
            </button>

            <button
              type="button"
              className="tw-btn-outline-pill"
              onClick={handleReserve}
            >
              <span>Reserve Table</span>
            </button>

            <button
              type="button"
              className="tw-btn-gold-pill"
              onClick={handleOrder}
            >
              {totalItems > 0 ? (
                <>
                  <ShoppingBag size={13} strokeWidth={2.2} />
                  <span>Cart</span>
                  <motion.span
                    key={totalItems}
                    initial={{ scale: 0.6 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 20 }}
                    className="tw-nav-cart-badge"
                  >
                    {totalItems}
                  </motion.span>
                </>
              ) : (
                <>
                  <span>Order Now</span>
                  <ArrowRight size={13} strokeWidth={2.4} />
                </>
              )}
            </button>

            <button
              type="button"
              className="tw-mobile-icon-btn"
              aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? <X size={18} strokeWidth={2} /> : <Menu size={18} strokeWidth={2} />}
            </button>
          </div>
        </div>
      </motion.header>

      <AnimatePresence>
        {mobileOpen && (
          <motion.nav
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="tw-mobile-drawer"
            aria-label="Mobile Navigation"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={activeId === item.id ? 'is-active' : ''}
                onClick={() => handleNav(item.id)}
              >
                {item.label}
              </button>
            ))}
            <button type="button" onClick={handleReserve}>
              Reserve Table
            </button>
            <button type="button" onClick={() => handleNav('gift-cards')}>
              Gift Cards
            </button>
            <button type="button" onClick={() => handleNav('games')}>
              Games
            </button>
            <button type="button" onClick={() => handleNav('contact')}>
              Contact Us
            </button>

            <div className="tw-mobile-drawer-divider" />

            {user ? (
              <>
                <button type="button" onClick={() => { setMobileOpen(false); navigate('/profile'); }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <User size={14} /> Profile Hub
                  </span>
                </button>
                {isStaff && (
                  <button type="button" onClick={() => { setMobileOpen(false); navigate('/dashboard'); }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <LayoutDashboard size={14} /> Staff Dashboard
                    </span>
                  </button>
                )}
                {isRider && (
                  <button type="button" onClick={() => { setMobileOpen(false); navigate('/rider'); }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <LayoutDashboard size={14} /> Rider Portal
                    </span>
                  </button>
                )}
                <button type="button" onClick={handleLogout}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <LogOut size={14} /> Sign Out
                  </span>
                </button>
              </>
            ) : (
              <button type="button" onClick={() => { setMobileOpen(false); navigate('/auth'); }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  <User size={14} /> Sign In
                </span>
              </button>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
    </>
  );
}
