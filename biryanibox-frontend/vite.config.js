import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // The party games (party-games/, Next.js) are served on this origin at
    // /party. Locally that means proxying to the Next dev server; in production
    // the host rewrites /party/* to that deployment (see party-games/README).
    proxy: {
      '/party': { target: 'http://127.0.0.1:3000', changeOrigin: false, ws: true },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: (id) => {
          // React core — must ALL be together to avoid createContext undefined error
          if (
            id.includes('node_modules/react/') ||
            id.includes('node_modules/react-dom/') ||
            id.includes('node_modules/react-router') ||
            id.includes('node_modules/scheduler/')
          ) {
            return 'vendor-react';
          }

          // Heavy UI libraries in their own chunk
          if (
            id.includes('node_modules/framer-motion') ||
            id.includes('node_modules/lucide-react')
          ) {
            return 'vendor-ui';
          }

          // Error monitoring stays in its own chunk and is only requested when
          // VITE_SENTRY_DSN is configured (dynamic import in services/monitoring).
          if (id.includes('node_modules/@sentry/')) {
            return 'vendor-monitoring';
          }

          // All other node_modules
          if (id.includes('node_modules/')) {
            return 'vendor';
          }

          // App-level code splitting
          if (id.includes('src/pages/Dashboard')) return 'dashboard';
          if (id.includes('src/components/POS'))  return 'pos';
          if (id.includes('src/pages/Home'))       return 'home';
          if (
            id.includes('src/pages/Login') ||
            id.includes('src/pages/CustomerAuth')
          ) return 'auth';
        }
      }
    },
    chunkSizeWarningLimit: 700,
  }
});