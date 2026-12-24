import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, LayoutDashboard, LogOut, Menu, ShoppingBag, User, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth, useCart } from '../../context/useContextHooks';

export default function LandingNavbar({ onScrollToSection, forceVisible = false, onCartClick }) {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);

  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { cart, tableNumber } = useCart();

  const totalItems = cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
  const homeHref = String(tableNumber || '').trim()
    ? `/?table=${encodeURIComponent(String(tableNumber).trim())}`
    : '/';

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth >= 1280) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const handleSection = (e, sectionId) => {
    if (e) e.preventDefault();
    setMobileMenuOpen(false);
    setProfileOpen(false);
    if (sectionId === 'menu') {
      window.dispatchEvent(new CustomEvent('bb_menu_reset'));
    }
    if (onScrollToSection) {
      onScrollToSection(sectionId);
    } else if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRoute = (path) => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
    navigate(path);
  };

  // The top-right cart button lets the host page ask for the order preference
  // before the cart opens; without a handler it just navigates.
  const handleCartClick = () => {
    setMobileMenuOpen(false);
    setProfileOpen(false);
    if (onCartClick) onCartClick();
    else navigate('/cart');
  };

  const handleLogout = () => {
    logout();
    setProfileOpen(false);
    setMobileMenuOpen(false);
    navigate('/');
  };

  const isStaff = user?.role && ['owner', 'manager', 'waiter', 'chef'].includes(user.role);
  const isRider = user?.role && ['delivery', 'rider'].includes(user.role);

  return (
    <header
      className={`bb-nav ${
        scrolled || forceVisible || mobileMenuOpen || profileOpen ? 'is-visible' : 'is-dormant'
      }`}
    >
      <div className="bb-nav-inner">
        <a
          href="#top"
          className="bb-brand"
          onClick={(e) => {
            e.preventDefault();
            setMobileMenuOpen(false);
            if (window.location.pathname !== '/') {
              navigate(homeHref);
            } else {
              handleSection(e, 'top');
            }
          }}
        >
          <span className="bb-brand-mark" aria-hidden="true" />
          <span className="bb-brand-text">AOTMS ERP</span>
        </a>

        <nav className="bb-nav-links" aria-label="Primary Navigation">
          <a href="#top" onClick={(e) => handleSection(e, 'top')}>
            Home
          </a>
          <span className="bb-nav-dot" aria-hidden="true">·</span>
          <a href="#menu" onClick={(e) => handleSection(e, 'menu')}>
            Menu
          </a>
          <span className="bb-nav-dot" aria-hidden="true">·</span>
          <a href="#reviews" onClick={(e) => handleSection(e, 'reviews')}>
            Reviews
          </a>
          <span className="bb-nav-dot" aria-hidden="true">·</span>
          <a href="#reservations" onClick={(e) => handleSection(e, 'reservations')}>
            Reservations
          </a>
          <span className="bb-nav-dot" aria-hidden="true">·</span>
          <a href="#catering" onClick={(e) => handleSection(e, 'catering')}>
            Catering
          </a>
          <span className="bb-nav-dot" aria-hidden="true">·</span>
          <a href="#contact" onClick={(e) => handleSection(e, 'contact')}>
            Contact Us
          </a>
        </nav>

        <div className="bb-nav-actions">
          <button
            type="button"
            className="bb-bag-pill"
            onClick={handleCartClick}
            aria-label={`View cart with ${totalItems} items`}
          >
            <ShoppingBag size={14} strokeWidth={1.75} />
            <span key={totalItems} className="micro-num">{totalItems}</span>
          </button>

          {user ? (
            <div className="bb-profile-wrap" ref={profileRef}>
              <button
                type="button"
                className="bb-bag-pill"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
              >
                <User size={13} strokeWidth={1.75} />
                <span>{user.name?.split(' ')[0] || 'Account'}</span>
                <ChevronDown
                  size={13}
                  strokeWidth={1.75}
                  style={{
                    transform: profileOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </button>

              <AnimatePresence>
                {profileOpen && (
                  <motion.div
                    className="bb-profile-dropdown"
                    role="menu"
                    initial={{ opacity: 0, y: -6, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    style={{ transformOrigin: 'top right' }}
                  >
                    <button type="button" onClick={() => handleRoute('/profile')}>
                      <User size={14} />
                      <span>Profile Hub</span>
                    </button>
                    {isStaff && (
                      <button type="button" onClick={() => handleRoute('/dashboard')}>
                        <LayoutDashboard size={14} />
                        <span>Staff Dashboard</span>
                      </button>
                    )}
                    {isRider && (
                      <button type="button" onClick={() => handleRoute('/rider')}>
                        <LayoutDashboard size={14} />
                        <span>Rider Portal</span>
                      </button>
                    )}
                    <button type="button" className="is-danger" onClick={handleLogout}>
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <button
              type="button"
              className="bb-bag-pill"
              onClick={() => handleRoute('/auth')}
            >
              <User size={13} strokeWidth={1.75} />
              <span>Sign In</span>
            </button>
          )}

          <button
            type="button"
            className="bb-nav-order"
            onClick={() => {
              setMobileMenuOpen(false);
              if (totalItems > 0) {
                navigate('/cart');
              } else {
                handleSection(null, 'menu');
              }
            }}
          >
            Order Now
          </button>

          <button
            type="button"
            className="bb-mobile-toggle"
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
          >
            <span key={mobileMenuOpen ? 'close' : 'open'} className="micro-icon-pop" style={{ display: 'inline-flex' }}>
              {mobileMenuOpen ? <X size={18} strokeWidth={1.8} /> : <Menu size={18} strokeWidth={1.8} />}
            </span>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.nav
            className="bb-mobile-drawer"
            aria-label="Mobile Navigation"
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <a href="#top" onClick={(e) => handleSection(e, 'top')}>
              Home
            </a>
            <a href="#menu" onClick={(e) => handleSection(e, 'menu')}>
              Menu
            </a>
            <a href="#reviews" onClick={(e) => handleSection(e, 'reviews')}>
              Reviews
            </a>
            <a href="#reservations" onClick={(e) => handleSection(e, 'reservations')}>
              Reservations
            </a>
            <a href="#catering" onClick={(e) => handleSection(e, 'catering')}>
              Catering
            </a>
            <a href="#contact" onClick={(e) => handleSection(e, 'contact')}>
              Contact Us
            </a>
            {user ? (
              <>
                <button type="button" onClick={() => handleRoute('/profile')}>
                  Profile Hub
                </button>
                {isStaff && (
                  <button type="button" onClick={() => handleRoute('/dashboard')}>
                    Staff Dashboard
                  </button>
                )}
                {isRider && (
                  <button type="button" onClick={() => handleRoute('/rider')}>
                    Rider Portal
                  </button>
                )}
                <button type="button" className="is-danger" onClick={handleLogout}>
                  Sign Out
                </button>
              </>
            ) : (
              <button type="button" onClick={() => handleRoute('/auth')}>
                Sign In
              </button>
            )}
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
