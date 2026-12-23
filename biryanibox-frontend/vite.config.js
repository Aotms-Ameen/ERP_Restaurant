import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// The same policy vercel.json sends in production, attached to `vite preview`
// so a local production build can be tested under the real CSP. Dev mode is
// deliberately left without it: HMR injects inline/eval scripts.
const PRODUCTION_CSP = "default-src 'self'; script-src 'self' 'sha256-hd8kJ1N1kmbKi2uy+iMTcP7/csAlVxWOAUjsXhh+Kto=' https://checkout.razorpay.com https://cdnjs.cloudflare.com https://accounts.google.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com; img-src 'self' data: blob: https://api.dicebear.com https://*.tile.openstreetmap.org https://*.supabase.co https://cdnjs.cloudflare.com https://checkout.razorpay.com; font-src 'self' data: https://fonts.gstatic.com; connect-src 'self' https://restaurent.aotms.com https://*.supabase.co https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://accounts.google.com https://www.googleapis.com; frame-src https://api.razorpay.com https://checkout.razorpay.com https://accounts.google.com; worker-src 'self' blob:; media-src 'self' blob: https://*.supabase.co; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'";

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  preview: {
    headers: {
      'Content-Security-Policy': PRODUCTION_CSP,
    },
  },
  server: {
    // The party games (party-games/, Next.js) are served on this origin at
    // /party. Locally that means proxying to the Next dev server; in production
    // the host rewrites /party/* to that deployment (see party-games/README).
    proxy: {
      '/party': { target: 'http://127.0.0.1:3000', changeOrigin: false, ws: true },
    },
  },
  build: {
    // Vite 8 builds with Rolldown; manualChunks' function form is deprecated, so
    // vendor chunks are described with codeSplitting groups (first match wins).
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              // React core — must ALL be together to avoid createContext undefined error
              name: 'vendor-react',
              test: /node_modules[\\/](react[\\/]|react-dom[\\/]|react-router|scheduler[\\/])/,
            },
            {
              // Heavy UI libraries in their own chunk
              name: 'vendor-ui',
              test: /node_modules[\\/](framer-motion|lucide-react)/,
            },
            {
              // Error monitoring stays in its own chunk and is only requested
              // when VITE_SENTRY_DSN is configured (dynamic import in monitoring).
              name: 'vendor-monitoring',
              test: /node_modules[\\/]@sentry[\\/]/,
            },
            {
              // All other node_modules
              name: 'vendor',
              test: /node_modules[\\/]/,
            },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 700,
  }
});