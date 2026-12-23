import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { OrderProvider } from './context/OrderContext.jsx';
import { CartProvider } from './context/CartContext.jsx';
import { DemoDataProvider } from './context/DemoDataContext.jsx';
import { installPressFeedback } from './utils/pressFeedback';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { syncMonitoringConsent } from './services/monitoring.js';

// One delegated listener gives every button the same tactile press-twist.
installPressFeedback();
// Optional: downloads/initializes Sentry only when VITE_SENTRY_DSN is set AND
// the visitor has consented to optional error diagnostics.
syncMonitoringConsent();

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