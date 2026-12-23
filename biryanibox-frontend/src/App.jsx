import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/useContextHooks';
import Home              from './pages/Home';
import CustomerAuth      from './pages/CustomerAuth';
import Cart              from './pages/Cart';
import Checkout          from './pages/Checkout';
import OrderHistory      from './pages/OrderHistory';
import GiftCards         from './pages/GiftCards';
import Catering          from './pages/Catering';
import Reservations      from './pages/Reservations';
import Contact           from './pages/Contact';
import PrivacyPolicy     from './pages/PrivacyPolicy';
import CookiePolicy      from './pages/CookiePolicy';
import Terms             from './pages/Terms';
import NotFound          from './pages/NotFound';
import ProtectedRoute    from './components/ProtectedRoute';
import CookieConsent     from './components/CookieConsent';

// Staff screens, the profile hub, the games and the design reference are
// downloaded only when their route is opened — a customer should not pay for
// the ~395 kB dashboard before the menu paints (audit A-05).
const TrackOrder        = lazy(() => import('./pages/TrackOrder'));
const Dashboard         = lazy(() => import('./pages/Dashboard'));
const DeliveryDashboard = lazy(() => import('./pages/DeliveryDashboard'));
const ProfileHub        = lazy(() => import('./pages/ProfileHub'));
const Games             = lazy(() => import('./pages/Games'));
const DesignSystem      = lazy(() => import('./pages/DesignSystem'));

const RouteFallback = () => (
  <div className="route-fallback" role="status" aria-live="polite">
    <span className="route-fallback__ring" aria-hidden="true" />
    <p className="route-fallback__label">Plating the page…</p>
  </div>
);

// Redirect already-logged-in users away from /login to their dashboard
const LoginGuard = ({ children }) => {
  const { user, authReady } = useAuth();

  // Still verifying token — show the login form optimistically (avoids blank flash)
  // Once verified, if already logged in, redirect to the right place
  if (!authReady) return children;

  if (user) {
    // Already logged in — send to the right place
    if (['delivery', 'rider'].includes(user.role)) return <Navigate to="/rider"     replace />;
    if (['owner','manager','waiter','chef'].includes(user.role))
                                   return <Navigate to="/dashboard" replace />;
    // Customer logged in — send to profile
    return <Navigate to="/profile" replace />;
  }

  return children;
};

function App() {
  return (
    <Router future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <Suspense fallback={<RouteFallback />}>
        <Routes>
          {/* ── Public customer routes ── */}
          <Route path="/"             element={<Home />} />
          <Route path="/cart"         element={<Cart />} />
          <Route path="/checkout"     element={<Checkout />} />
          <Route path="/auth"         element={<CustomerAuth />} />
          <Route path="/history"      element={<OrderHistory />} />
          <Route path="/track/:orderId" element={<TrackOrder />} />
          <Route path="/gift-cards"   element={<GiftCards />} />
          <Route path="/catering"     element={<Catering />} />
          <Route path="/reservations" element={<Reservations />} />
          <Route path="/contact"      element={<Contact />} />
          <Route path="/privacy-policy" element={<PrivacyPolicy />} />
          <Route path="/privacy"      element={<Navigate to="/privacy-policy" replace />} />
          <Route path="/cookie-policy" element={<CookiePolicy />} />
          <Route path="/cookies"       element={<Navigate to="/cookie-policy" replace />} />
          <Route path="/terms"        element={<Terms />} />
          <Route path="/profile"      element={<ProfileHub />} />
          <Route path="/games"        element={<Games />} />

          {/* ── Design system reference (static, no auth) ── */}
          <Route path="/design-system" element={<DesignSystem />} />

          {/* ── Staff login — hidden from already-logged-in users ── */}
          <Route path="/customerAuth" element={<LoginGuard><CustomerAuth /></LoginGuard>} />

          {/* ── Rider portal ── */}
          <Route
            path="/rider"
            element={
              <ProtectedRoute allowedRoles={['delivery', 'rider']}>
                <DeliveryDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="/delivery/hub" element={<Navigate to="/rider" replace />} />

          {/* ── Staff dashboard ── */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute allowedRoles={['owner', 'manager', 'waiter', 'chef']}>
                <Dashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/*"
            element={
              <ProtectedRoute allowedRoles={['owner', 'manager', 'waiter', 'chef']}>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <CookieConsent />
    </Router>
  );
}

export default App;
