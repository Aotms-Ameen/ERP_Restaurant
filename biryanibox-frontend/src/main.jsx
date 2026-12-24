import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './styles/micro.css';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { OrderProvider } from './context/OrderContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { DemoDataProvider } from './context/DemoDataContext.jsx';
import { installPressFeedback } from './utils/pressFeedback';
import { installMotionFX } from './utils/motionFX';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { initMonitoring } from './services/monitoring.js';

// One delegated listener gives every button the same tactile press-twist.
installPressFeedback();
// Ripples, refresh spins, copy confirmations and error shakes across all pages.
installMotionFX();
// Optional: downloads/initializes Sentry only when VITE_SENTRY_DSN is set.
initMonitoring();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <OrderProvider>
        <CartProvider>
          <DemoDataProvider>
            <ErrorBoundary>
              <App />
            </ErrorBoundary>
          </DemoDataProvider>
        </CartProvider>
      </OrderProvider>
    </AuthProvider>
  </StrictMode>
);