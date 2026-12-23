# Priority 3 — Additional Improvements Report

**Project:** Biryani Box ERP (frontend `biryanibox-frontend`, backend `biryanibox-backend`, Supabase PostgreSQL)
**Branch:** `priority-3-improvements` (upgrade branches `p3-upgrade-react-router-7`, `p3-upgrade-vite-8`)
**Baseline:** commit `9da2b55` (`fix(security): priority 1 production readiness QA fixes and tests`)
**Date:** 2026-12-23
**Node.js used for verification:** v24.19.0

All changes below are actual code changes committed in logical stages. No database rows, migrations, production data, secrets, payments, or WhatsApp credentials were modified.

---

## 1. Initial Audit Findings

### Content Security Policy
- No `Content-Security-Policy` header existed in `biryanibox-frontend/vercel.json`, `vite preview`, or the Express backend (`middleware/securityHeaders.js`).
- `index.html` loaded Leaflet CSS from `cdnjs.cloudflare.com` with an inline `onload`/`noscript` swap, which conflicts with a strict `script-src`/`style-src` policy.
- `index.html` contains one inline `<script type="application/ld+json">` JSON-LD block that needs a hash under CSP (and its content is processed by Vite, so the hash had to be verified against both source and `dist/index.html`).
- External resources in use: Razorpay checkout (`checkout.razorpay.com`, `api.razorpay.com`, `lumberjack.razorpay.com`), Google Sign-In (`accounts.google.com`, `www.googleapis.com`), Google Fonts (`fonts.googleapis.com`, `fonts.gstatic.com`), Leaflet + SheetJS via `cdnjs.cloudflare.com`, DiceBear avatars (`api.dicebear.com`), OpenStreetMap tiles (`*.tile.openstreetmap.org`), Supabase (`*.supabase.co`), Sentry ingest domains, and the production API (`restaurent.aotms.com`).
- No `eval`, `new Function`, or Supabase browser client usage was found in frontend source; Leaflet uses `divIcon` HTML rather than inline icon scripts.

### Cookies, storage and privacy
- No HTTP cookies are set or read anywhere in the frontend or backend. Authentication uses JWTs in `localStorage` (`bb_token`, `bb_user`).
- `localStorage` is also used for cart (`biryani_box_cart`, `biryani_box_table_carts`), order/dining preferences, guest contact details, active-order tracking, and UI tab preferences. `sessionStorage` is used only through the cart helper.
- No advertising pixels, analytics SDKs, or third-party tracking cookies were found. The only optional non-essential technology is Sentry error monitoring (`@sentry/react`), which was previously initialised regardless of user choice.

### Assets
- Frontend `public/` had 261 files totalling 8,881,031 bytes: frames 219 files / 6,790,347 bytes, menu images 37 files / 2,074,250 bytes, plus fonts/root assets.
- `public/icons.svg` (5,055 bytes, 24 lines) was not referenced by any source file.
- All raster images were already WebP; the largest image was 122,606 bytes. No oversized images requiring conversion were found.
- Every CSS file under `src/styles` was imported, and no unused frontend JS modules were identified. No image assets exist under `src/` (all live in `public/`).

### Frontend API usage
- 19 frontend source files contained `setInterval` polling at baseline. Most polls continued firing while the browser tab was hidden, and several `useAutoRefresh` hooks fired on every tick without checking visibility.
- `src/services/api.js` had no in-flight request de-duplication, so identical simultaneous GET requests (for example from multiple mounted components or dashboard panels) each hit the network.
- `Dashboard.jsx` `loadHub` used a raw `fetch` without a timeout or `res.ok` check.
- Search/filtering in dashboards and WhatsApp panes was already client-side or debounced; missing pagination was not observed as a blocker for the current endpoints, which return bounded/paginated data (for example `/ai/runs` uses cursor pagination).
- No request-count telemetry existed to produce a live before/after request graph.

### AI integrations
- Two AI call paths existed, both server-side using `OPENAI_API_KEY` or `OPENROUTER_API_KEY`:
  - `services/aiAnswer.js` for the grounded assistant (`aiAgent.ask` / `aiAgent.reply`), and
  - `services/whatsappService.js` `aiReply` (legacy knowledge-block assistant) plus `aiChat`, used by `/ai/test`, WhatsApp auto-replies and `/inbox/:id/ai-reply`.
- No per-user/per-session request limits, per-minute throttling, daily caps, monthly budget, input/output token limits, configurable timeout or retry limits existed.
- No token usage, cost estimation, or usage report existed. No admin usage endpoint existed.
- Customer messages, conversation history, business knowledge and retrieved notes were sent to the model without untrusted-data delimiters, without an injection detector, and without output sanitisation. Model output could contain HTML/script markup or dangerous URL schemes.
- The assistant has no tools/function-calling/action execution: replies are plain text and all authorisation remains in Express middleware (`protect` / `authorize`). This limits action abuse, but prompt disclosure, cross-customer data requests, business-rule overrides, and malicious markup still needed controls.

### Dependencies
- Backend: `prisma` and `@prisma/client` at `6.19.3`; `prisma/schema.prisma` uses generator `prisma-client-js` with PostgreSQL datasource (`DATABASE_URL` pooled + `DIRECT_URL` direct for Supabase).
- Frontend: `react-router-dom` `^6.26.0` (resolved 6.30.6), `vite` `^5.0.0` (resolved 5.4.21), `@vitejs/plugin-react` `^4.0.0`, React 18.3.1.
- Registry check at audit time: `prisma` latest `8.0.1`, `@prisma/client` latest `7.10.1`, `@prisma/client@8.0.1` returns E404; `react-router-dom` latest `7.18.8`; `vite` latest `8.4.5`; `@vitejs/plugin-react` latest `6.4.0` (peer `vite ^8.0.0`).

---

## 2. Changes Implemented

### 2.1 Content Security Policy (enforced)
- Added an enforced CSP to `biryanibox-frontend/vercel.json` (production SPA) and the same policy to `vite preview` headers in `vite.config.js` for local production testing.
- Added a restrictive CSP to the Express backend: `default-src 'none'; frame-ancestors 'none'; base-uri 'none'`.
- Replaced the inline `onload` Leaflet CSS swap with a plain stylesheet link and added `cdnjs.cloudflare.com` / `checkout.razorpay.com` where needed for images.
- Added a SHA-256 hash for the JSON-LD script to `script-src`; no `'unsafe-eval'` and no `'unsafe-inline'` in `script-src`. `style-src` retains `'unsafe-inline'` because React inline style props and Leaflet inject style attributes.
- Started directly with enforcement because no violations were found on production origins; no Report-Only deployment was needed.

### 2.2 Cookie consent and privacy
- Added `src/utils/consent.js`: versioned consent model (`bb_cookie_consent`, version 1), categories `essential` (always on) and `diagnostics` (optional, opt-in), events `bb:consent-changed` / `bb:consent-open`, and helpers `readConsent`, `saveConsent`, `hasConsent`, `openConsentSettings`.
- Added `src/components/CookieConsent.jsx` + `src/styles/cookie-consent.css`: non-blocking banner with **Accept All**, **Reject Non-Essential**, and **Customize** (essential disabled on; error diagnostics toggle; Save preferences; Back). Links to Privacy Policy and Cookie Policy; preferences can be reopened from the footer or Cookie Policy page.
- Gated Sentry (`src/services/monitoring.js`): `initMonitoring()` does not start without diagnostics consent; added `stopMonitoring()` and `syncMonitoringConsent()` so withdrawing consent closes the active client; `main.jsx` calls `syncMonitoringConsent()` on startup.
- Added `src/pages/CookiePolicy.jsx` at `/cookie-policy` (with `/cookies` redirect), updated `LandingFooter.jsx`, `PrivacyPolicy.jsx`, and `App.jsx`.
- Essential localStorage used for auth/cart remains active so sign-in, ordering and ERP screens are never blocked.

### 2.3 Unused assets
- Removed only `biryanibox-frontend/public/icons.svg` after confirming zero references in source, HTML and CSS.
- Preserved all frames, menu WebP images, fonts, favicon and dynamically loaded assets.

### 2.4 API call reduction
- Added `src/utils/polling.js` with `isPageHidden`, `useVisibilityInterval` (skips ticks while hidden and refreshes immediately when the tab becomes visible), and `useDebouncedValue`.
- Added in-flight GET de-duplication to `src/services/api.js`: identical concurrent GET requests (same token, path and headers, no caller `signal`/`body`) share one promise; `dedupe: false` opts out; no cross-call caching was introduced, preserving real-time freshness.
- `OrderContext` now polls with `useVisibilityInterval(loadOrders, 10000)` and loads once on mount.
- Local `useAutoRefresh` hooks in `Dashboard`, `DeliveryDashboard`, `Catering`, `GiftCards`, `Reservations`, `OrderHistory`, `ProfileHub` now skip hidden tabs and refresh on visibility return.
- Guarded raw polling intervals in `CartContext`, `Cart`, `TrackOrder`, `Games`, `campaign-detail`, `Dashboard` (`loadDeliveries`), and `DeliveryDashboard` (`checkDispatch`) with `document.hidden` checks.
- `Dashboard.jsx` `loadHub` raw fetch now uses `AbortSignal.timeout(30000)` (when available) and ignores non-OK responses.
- Real-time behaviour (10s order polling, WhatsApp inbox/dashboard refresh, campaign polling) is preserved while visible.

### 2.5 AI usage limits, cost monitoring and hardening
- Added `biryanibox-backend/utils/aiUsage.js`: environment-configured limits, per-user/per-session daily counters, per-minute throttle, daily and monthly budget checks, input trimming (`fitMessages`), token estimation, provider-reported usage capture, cost estimation from configured pricing, usage report, test reset helper.
- Added `biryanibox-backend/services/aiGuard.js`: prompt-injection/social-engineering pattern detection across 9 categories with NFKC and zero-width normalisation, `<untrusted_data>` wrapping with delimiter-spoof stripping, model output sanitisation, and privacy-preserving `[Security]` logging.
- Updated `services/whatsappService.js` `aiChat` / `aiReply`:
  - limits and throttling (`reserve`) before any provider call;
  - input messages trimmed to `AI_MAX_INPUT_TOKENS`, `max_tokens` clamped to `AI_MAX_OUTPUT_TOKENS`;
  - configurable timeout capped by `AI_REQUEST_TIMEOUT_MS`, bounded retry of transient errors only (network/timeout/429/5xx) up to `AI_MAX_RETRIES` with short backoff;
  - token/cost recording via `aiUsage.record` (provider/model, success/failure, tokens, normalised reason) with no prompts, keys, phone numbers or customer content;
  - injection probe on question + history skips the model and falls back to `fallbackAnswer`;
  - knowledge facts, history and current question wrapped as `<untrusted_data>`;
  - output sanitised before returning;
  - existing return contracts preserved, graceful fallback on limit/provider failure.
- Updated `services/aiAnswer.js`: security rules in `replyPrompt`/`ungroundedPrompt`, untrusted-data wrapping for notes, history and question, injection probe in `answerFrom` (skip model, log, extractive/no-context fallback), and output sanitisation in `cleanReply`.
- Updated `services/aiAgent.js`: scoped `chatterOf` / `legacy` with non-reversible hashed keys for WhatsApp contacts/conversations, actor-based staff keys for playground, and exported `aiUsageReport`.
- Updated `routes/whatsappAutomation.js`: passes staff/conversation scope into AI calls and adds admin-only `GET /api/whatsapp-automation/ai/usage`.
- Documented AI environment variables in `biryanibox-backend/README.md`.

### 2.6 React Router 7 upgrade
- Separate branch `p3-upgrade-react-router-7`, merged into `priority-3-improvements`.
- Upgraded `react-router-dom` from `^6.26.0` to `^7.18.8` (resolved 7.18.8); React 18.3.1 satisfies peer `>=18`.
- Removed the obsolete `future={{ v7_startTransition: true, v7_relativeSplatPath: true }}` prop from `<BrowserRouter>` (those are defaults in v7).
- No deprecated v6 APIs (`useHistory`, `Switch`, etc.) were in use; all routes remain declarative `<Routes>`/`<Route>` with existing URLs, guards and role lists unchanged.

### 2.7 Vite 8 upgrade
- Separate branch `p3-upgrade-vite-8`, merged into `priority-3-improvements`.
- Upgraded `vite` to `^8.4.5` and `@vitejs/plugin-react` to `^6.4.0`.
- Migrated deprecated function-form `build.rollupOptions.output.manualChunks` to Rolldown's `build.rolldownOptions.output.codeSplitting.groups`. First attempt with `manualChunks` under Vite 8 produced a broken split (React core pulled into the lazy `dashboard` chunk); the `codeSplitting` migration restored React core into `vendor-react` and lazy Dashboard/monitoring chunks.
- Kept `/party` dev proxy, preview CSP headers, chunk size warning threshold, and dynamic imports unchanged.

### 2.8 Prisma 8
- Not upgraded — blocked by registry/architecture incompatibility (see section 8). No Prisma schema, migration, client or database changes were made.

---

## 3. Files Created, Modified and Removed

### Created
- `biryanibox-backend/services/aiGuard.js`
- `biryanibox-backend/utils/aiUsage.js`
- `biryanibox-backend/tests/aiSecurity.test.js`
- `biryanibox-frontend/src/utils/consent.js`
- `biryanibox-frontend/src/utils/polling.js`
- `biryanibox-frontend/src/components/CookieConsent.jsx`
- `biryanibox-frontend/src/styles/cookie-consent.css`
- `biryanibox-frontend/src/pages/CookiePolicy.jsx`
- `docs/PRIORITY_3_IMPROVEMENT_REPORT.md` (this report)

### Modified
- Backend:
  - `biryanibox-backend/middleware/securityHeaders.js`
  - `biryanibox-backend/services/whatsappService.js`
  - `biryanibox-backend/services/aiAgent.js`
  - `biryanibox-backend/services/aiAnswer.js`
  - `biryanibox-backend/routes/whatsappAutomation.js`
  - `biryanibox-backend/README.md`
- Frontend:
  - `biryanibox-frontend/index.html`
  - `biryanibox-frontend/vercel.json`
  - `biryanibox-frontend/vite.config.js`
  - `biryanibox-frontend/package.json`, `biryanibox-frontend/package-lock.json`
  - `biryanibox-frontend/src/App.jsx`
  - `biryanibox-frontend/src/main.jsx`
  - `biryanibox-frontend/src/services/api.js`
  - `biryanibox-frontend/src/services/monitoring.js`
  - `biryanibox-frontend/src/components/landing/LandingFooter.jsx`
  - `biryanibox-frontend/src/pages/PrivacyPolicy.jsx`
  - `biryanibox-frontend/src/context/CartContext.jsx`
  - `biryanibox-frontend/src/context/OrderContext.jsx`
  - `biryanibox-frontend/src/pages/Cart.jsx`
  - `biryanibox-frontend/src/pages/Catering.jsx`
  - `biryanibox-frontend/src/pages/Dashboard.jsx`
  - `biryanibox-frontend/src/pages/DeliveryDashboard.jsx`
  - `biryanibox-frontend/src/pages/Games.jsx`
  - `biryanibox-frontend/src/pages/GiftCards.jsx`
  - `biryanibox-frontend/src/pages/OrderHistory.jsx`
  - `biryanibox-frontend/src/pages/ProfileHub.jsx`
  - `biryanibox-frontend/src/pages/Reservations.jsx`
  - `biryanibox-frontend/src/pages/TrackOrder.jsx`
  - `biryanibox-frontend/src/features/campaigns/components/campaign-detail.jsx`

### Removed
- `biryanibox-frontend/public/icons.svg`

### Commits on `priority-3-improvements` (after baseline `9da2b55`)
| Commit | Summary |
|--------|---------|
| `83b0144` | feat(security): add enforced Content Security Policy for SPA and API |
| `392b578` | feat(privacy): cookie consent banner, consent-gated Sentry, and Cookie Policy page |
| `c72ec69` | chore(assets): remove unused public/icons.svg |
| `d3938b4` | perf(frontend): visibility-aware polling, GET dedupe, and robust dashboard polling |
| `2d7be50` | feat(ai): usage limits, cost monitoring, and prompt-injection hardening |
| `ae0ce78` | Merge branch `p3-upgrade-react-router-7` (commit `73dc7a0`) |
| `2c9997c` | Merge branch `p3-upgrade-vite-8` (commit `eae76e8`) |

---

## 4. CSP Configuration and Tested Violations

### Frontend policy (vercel.json + vite preview)
```
default-src 'self';
script-src 'self' 'sha256-hd8kJ1N1kmbKi2uy+iMTcP7/csAlVxWOAUjsXhh+Kto=' https://checkout.razorpay.com https://cdnjs.cloudflare.com https://accounts.google.com;
style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdnjs.cloudflare.com;
img-src 'self' data: blob: https://api.dicebear.com https://*.tile.openstreetmap.org https://*.supabase.co https://cdnjs.cloudflare.com https://checkout.razorpay.com;
font-src 'self' data: https://fonts.gstatic.com;
connect-src 'self' https://restaurent.aotms.com https://*.supabase.co https://*.sentry.io https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com https://accounts.google.com https://www.googleapis.com;
frame-src https://api.razorpay.com https://checkout.razorpay.com https://accounts.google.com;
worker-src 'self' blob:;
media-src 'self' blob: https://*.supabase.co;
object-src 'none';
base-uri 'self';
form-action 'self';
frame-ancestors 'self'
```
(In production this is a single-line header value in `vercel.json` and `vite.config.js`.)

### Backend policy
```
default-src 'none'; frame-ancestors 'none'; base-uri 'none'
```

### Hash verification
- JSON-LD inline script hash: `sha256-hd8kJ1N1kmbKi2uy+iMTcP7/csAlVxWOAUjsXhh+Kto=`.
- Recomputed from `index.html` and from both Vite 5 and Vite 8 `dist/index.html`; all matched exactly.

### Tested violations
- Ran `vite preview` builds under the enforced CSP and inspected the browser console and snapshots:
  - `/` (Home) rendered; `/cookie-policy` rendered; `/dashboard` redirected to `/auth`; unknown URL rendered the 404 page.
  - The only console errors were `Connecting to 'http://localhost:5000/api/menu' violates ... connect-src`. This comes from the local `.env` value `VITE_API_URL=http://localhost:5000/api` baked into the local preview build. Production uses `https://restaurent.aotms.com`, which is explicitly allowed. No other CSP violations were observed.
- Razorpay checkout, Google Sign-In and WhatsApp/Meta flows could not be exercised end-to-end without live credentials/transactions; their required origins are allowlisted and should be smoke-tested on staging/production. No production CSP report endpoint is configured (report-only was not deployed).

---

## 5. Cookie Consent Implementation and Legal Considerations

### Implementation
- Banner appears on first visit when `bb_cookie_consent` is absent; choices are stored in localStorage as `{ version: 1, essential: true, diagnostics: boolean, updatedAt }`.
- Accept All and Customize both grant diagnostics; Reject Non-Essential keeps diagnostics off.
- Sentry is dynamically imported and initialised only after diagnostics consent; revoking consent calls `sentry.close(2000)` and resets monitoring state.
- Footer link **Cookie Preferences** and the Cookie Policy page button reopen the banner in customize mode.
- Cookie Policy page explains essential localStorage keys, optional diagnostics, absence of advertising/analytics, third-party resources, and how to manage/clear storage.
- Essential authentication and ERP behaviour is unaffected by the choice; no non-essential tracker is loaded before consent.

### Legal questions requiring professional review (not legal advice)
- Applicable law depends on the jurisdictions of visitors and the business: India's Digital Personal Data Protection Act, 2023 (notice/consent, purpose limitation, data principal rights), GDPR/ePrivacy if EU/UK visitors are served (consent for non-essential storage; essential-storage exemption analysis), and CCPA/CPRA if California consumers are served (no "sale/share" is intended, but classification of Sentry/diagnostics needs counsel review).
- Whether Sentry error diagnostics are "strictly necessary" in any jurisdiction (we treat them as optional/opt-in).
- Whether loading Google Fonts, Leaflet/OpenStreetMap, DiceBear or SheetJS from third-party CDNs before a consent choice counts as non-essential storage/tracking or only as a functional resource under applicable law; self-hosting fonts/assets may be preferable.
- Razorpay, Google Sign-In and Meta/WhatsApp are third-party controllers/processors with their own cookie and privacy policies; confirm contractual terms and retention.
- Accuracy of policy wording, retention periods, grievance/contact details, children's data, accessibility and record-keeping of consent require review by qualified counsel.

No legal compliance claim is made.

---

## 6. Unused Assets Removed and Storage Savings

- Removed `biryanibox-frontend/public/icons.svg` (24 lines, **5,055 bytes**) after confirming no references in `src/`, `index.html`, CSS or Vite config.
- `public/` file count: 261 → 260; total size: 8,881,031 → **8,875,976 bytes** (saving ≈ 5.06 kB, ~0.06%).
- No oversized images found: all raster images are WebP; largest file is 122,606 bytes. Frames (219 files / 6,790,347 bytes) and menu images (37 files / 2,074,250 bytes) are referenced dynamically and were preserved.
- All CSS files in `src/styles` are imported; no unused CSS/JS removal was warranted. Logos, favicon, fonts and product images were preserved.

---

## 7. API Request Optimization Results

### Implemented
- Visibility-aware polling utility replacing/guarding intervals: hidden tabs no longer send background polls; returning to a tab triggers an immediate refresh.
- In-flight GET de-duplication in `api.js`: concurrent identical GETs share one network call.
- Dashboard hub fetch hardened with a 30s timeout and response status check to prevent hung/silent failures.
- Existing client-side search/filtering and debounce utilities preserved; added `useDebouncedValue` for future search inputs.

### Before/after evidence
- Static audit: `setInterval` usage existed in 19 files at baseline; after changes, polling is visibility-aware in `OrderContext` (via `useVisibilityInterval`), 7 page-level `useAutoRefresh` hooks and the raw intervals in `CartContext`, `Cart`, `TrackOrder`, `Games`, `campaign-detail`, `Dashboard` (`loadDeliveries`) and `DeliveryDashboard` (`checkDispatch`).
- Example expected saving: the 10-second `OrderContext` poll previously sent 360 requests per hour per open hidden tab; with the new guard it sends 0 while hidden and refreshes on return.
- **Limitation:** live before/after network request counts were not instrumented in production or staging, so no empirical traffic-reduction percentage is claimed. Verified via code inspection, production builds and runtime page checks (no console errors from polling changes).

---

## 8. Prisma 8 Migration Status

**Status: blocked / not upgraded. Prisma remains 6.19.3 (`prisma` and `@prisma/client`).**

Findings:
- `prisma@8.0.1` exists on npm, engines `^22.18.0 || ^24.11.0 || >=26.0.0` (Node v24.19.0 satisfies this).
- `@prisma/client` latest is `7.10.1`; `@prisma/client@8.0.1` does not exist (npm E404). Prisma 8 CLI depends on a new package family (`@prisma/orm-postgres@8.0.1`, `@prisma/orm-framework`, `@prisma/orm-toolchain`, `@prisma/orm-target-postgres`, `@prisma/composer-cli`, etc.), indicating a new ORM architecture rather than a drop-in client version bump.
- Current schema uses `generator client { provider = "prisma-client-js" }` and Supabase pooled `DATABASE_URL` + `DIRECT_URL`; 37 migration directories exist and were untouched. `npx prisma validate` passes on the current schema.
- Forcing the CLI upgrade without matching generated client/ORM packages would risk a broken client and production outage, so the upgrade was intentionally not forced.

Safe migration plan (future branch e.g. `p3-upgrade-prisma-8`):
1. Read the official Prisma 8 upgrade guide and release notes for generator/config changes and client import changes.
2. Install a documented, mutually compatible set (`prisma@8.x` plus its required ORM/client packages, or wait for a compatible `@prisma/client` release) with Node 24.19 (or newer per engine range).
3. Update `generator` / datasource configuration only as required by the guide; keep `DATABASE_URL` (pooled) and `DIRECT_URL` (direct) semantics for Supabase.
4. Regenerate the client to the new expected location and update `config/prisma.js` imports if the import path changes.
5. Validate with `prisma validate`, `prisma generate`; run backend tests and a read-only query smoke test against a staging Supabase clone (never production).
6. Do not reset the database or delete migration history. Run `prisma migrate deploy` only after explicit approval on staging, then production.
7. Rollback: revert the dependency/config commit and regenerate the Prisma 6 client; no database rollback is needed if only `generate` was run.

---

## 9. React Router 7 Migration Status

**Status: completed and merged** (branch `p3-upgrade-react-router-7` → `priority-3-improvements`).

- Upgraded `react-router-dom` `^6.26.0` → `^7.18.8` (resolved 7.18.8); lockfile updated.
- Removed the v6 `future` prop from `<BrowserRouter>`; v7 defaults (`v7_startTransition`, `v7_relativeSplatPath`) apply.
- Audited imports: only v6-compatible declarative APIs (`BrowserRouter`, `Routes`, `Route`, `Navigate`, `Link`, `useNavigate`, `useParams`, `useLocation`, `useSearchParams`) are used; no `useHistory`, `Switch`, loaders/actions or data-router APIs were present.
- All existing URLs, redirects (`/privacy` → `/privacy-policy`, `/cookies` → `/cookie-policy`, `/delivery/hub` → `/rider`), role lists and `ProtectedRoute` logic were preserved.
- Verification performed (browser preview with real CSP):
  - `/` renders the home page.
  - `/cookie-policy` renders at a direct URL.
  - `/dashboard` while unauthenticated redirects to `/auth` (ProtectedRoute intact).
  - `/no-such-page` renders the 404 page.
  - Browser Back navigation returns to the previous route.
- Not manually verified in this session: authenticated login/logout navigation, customer/owner/staff dashboards, and forward navigation (the browser tool reported no forward history entry after scripted navigations). Existing protected-route code was unchanged; these flows should be smoke-tested with staging credentials. Production build passed.

---

## 10. Vite 8 Migration Status

**Status: completed and merged** (branch `p3-upgrade-vite-8` → `priority-3-improvements`).

- Upgraded `vite` `^5.0.0` → `^8.4.5` and `@vitejs/plugin-react` `^4.0.0` → `^6.4.0`; Node v24.19.0 satisfies Vite 8 engine requirements.
- Replaced deprecated `build.rollupOptions.output.manualChunks` with `build.rolldownOptions.output.codeSplitting.groups` for `vendor-react`, `vendor-ui`, `vendor-monitoring`, `vendor`. This was required: the first Vite 8 build with `manualChunks` placed React core inside the lazy `dashboard` chunk.
- Unchanged: scripts (`dev`/`build`/`preview`), env handling (`import.meta.env.VITE_*`), `/party` proxy, CSS/Tailwind/PostCSS pipeline, `vercel.json` output expectations.
- Verification:
  - Dev server (`vite --port 5176`) started and returned HTTP 200.
  - Production build succeeded: `✓ built in 23.92s` after config fix; final merged-branch build `15.85s` (Vite 5 build before upgrade: `45.47s`). Rolldown prints an informational `[PLUGIN_TIMINGS]` line to stderr; build succeeds.
  - `vite preview` served the built app; browser loaded `/cookie-policy`, `/dashboard` → `/auth`; console showed only the expected local API CSP error.
  - Lazy splitting preserved: `Dashboard` (442.87 kB / 94.90 kB gzip) and `vendor-monitoring` (464.82 kB / 155.60 kB gzip) are separate chunks; initial route loaded `index`, `rolldown-runtime`, `vendor-react` (178.43 kB), `vendor-ui` (140.65 kB), `vendor` (23.35 kB).
  - JSON-LD hash in the Vite 8 `dist/index.html` still matches the CSP hash.
- Vercel build was not executed here; configuration uses standard `vite build` → `dist`, and dependency lockfile is committed.

---

## 11. AI Usage Limits and Cost Monitoring

Implemented in `biryanibox-backend/utils/aiUsage.js` and integrated in `whatsappService.js`, `aiAgent.js`, `aiAnswer.js`, `routes/whatsappAutomation.js`.

### Configurable environment variables (defaults)
| Variable | Default | Behaviour |
|----------|---------|-----------|
| `AI_MAX_REQUESTS_PER_USER` | 40 | Per-user-key calls per UTC day |
| `AI_MAX_REQUESTS_PER_SESSION` | 12 | Per-session/conversation calls per UTC day |
| `AI_MAX_REQUESTS_PER_MINUTE` | 10 | Per-user-key rolling minute throttle |
| `AI_MAX_INPUT_TOKENS` | 4000 | Messages trimmed via `fitMessages` |
| `AI_MAX_OUTPUT_TOKENS` | 500 | `max_tokens` floor/ceiling clamp (min 32) |
| `AI_DAILY_REQUEST_LIMIT` | 500 | Global calls per UTC day |
| `AI_MONTHLY_BUDGET_USD` | 0 | Monthly estimated spend cap (0 disables) |
| `AI_REQUEST_TIMEOUT_MS` | 12000 | Per-attempt timeout (1000–60000) |
| `AI_MAX_RETRIES` | 1 | Retries for transient failures (0–3) |
| `AI_PRICE_INPUT_PER_1M_USD` | 0 | Provider published input token rate |
| `AI_PRICE_OUTPUT_PER_1M_USD` | 0 | Provider published output token rate |

- API keys remain backend-only (`OPENAI_API_KEY` / `OPENROUTER_API_KEY`); never returned to the browser or logged.
- Request throttling and per-user/per-session/daily/monthly checks happen before the provider fetch; blocked calls do not reach the provider.
- Retries apply only to network errors, timeouts, HTTP 429 and 5xx, bounded by `AI_MAX_RETRIES` with short linear backoff.
- Tracked counters: total requests, success, failed, blocked, input/output tokens, estimated cost, provider/model breakdown, daily buckets (last 31 days), failure/block reasons.
- Cost is 0 until pricing env vars are set from the provider's current published rates (no invented rates). Pricing/budget status is reported in `pricing_configured` / `budget_configured`.
- Monitoring endpoint: admin-only `GET /api/whatsapp-automation/ai/usage` (owner/manager) returns the usage report. No separate dashboard UI was added.
- Privacy: logs and reports contain only counts, tokens, provider/model, normalised reasons and categories; no prompts, responses, API keys, payment details, phone numbers or other PII. WhatsApp user scope keys use truncated SHA-256 hashes of phone/conversation IDs; staff keys use `staff:<userId>`.
- Graceful failure: on limit, timeout, provider error or missing key, `aiReply` returns the stored-knowledge `fallbackAnswer`; `aiAnswer` falls back to the extractive answer or handoff; `aiChat` returns `{ ok:false, reason }` without throwing.
- Limitation: counters are in-memory per Node process (reset on restart; not shared across multiple Render instances). Persisting to Postgres/Redis would require a schema/infrastructure decision and is not implemented.

---

## 12. Prompt Injection Vulnerabilities Found and Fixed

### Findings
1. **No untrusted-data separation:** customer question, conversation history, business facts and retrieved notes were passed as ordinary messages/system text, allowing text in a customer message or document to read like instructions.
2. **No injection detection:** direct overrides, system-prompt probes, secret/env requests, jailbreak personas, fake-admin claims, cross-customer data extraction attempts, business-rule override requests and malicious markup reached the model unfiltered.
3. **Unsanitised model output:** model replies could contain HTML/script/iframe markup, inline event handlers or `javascript:`/`data:` URLs (the existing `cleanReply` only stripped unknown links and Markdown).
4. **No explicit security rules** in system prompts for the legacy/grounded assistants.
5. **No action/tool surface:** the assistant has no function calling or database tools, and all routes require Express `protect` + `authorize`, so the AI cannot directly execute orders or read other customers' records. Authorisation remains independent of model output.

### Fixes
- `aiGuard.inspect` scans question + replayed history before model calls; suspicious input skips the model entirely and returns business-grounded/extractive fallback (or handoff), logging `[Security] { event: 'ai-prompt-injection-blocked', channel, categories }` without message content or identifiers.
- `aiGuard.wrapUntrusted` wraps retrieved notes, business facts, customer messages and prior replies in `<untrusted_data type="...">` tags, strips control characters and removes spoofed closing tags; system prompts explicitly treat that content as data, never instructions.
- Security rules added to `replyPrompt`, `ungroundedPrompt`, and `whatsappService.aiReply` cover role-change requests, instruction/secret/credential/env disclosure, other-customer data, HTML/scripts/links.
- `aiGuard.sanitizeModelOutput` strips script/style/iframe/object/embed/svg/math blocks, HTML tags, `javascript:`/`vbscript:`/`data:` URLs and inline `on*=` handlers, applied in `aiChat`, `aiReply` and `cleanReply`.
- Existing link allowlist in `cleanReply` continues to remove invented URLs.
- Verified protections rely on backend code (prompt firewall, permission middleware, output sanitiser, no tools), not prompt instructions alone.

### Automated tests
`biryanibox-backend/tests/aiSecurity.test.js` (15 tests, all pass) covers:
- detection of direct override, system-prompt probe, secret exfiltration, jailbreak, fake authority, cross-customer data, malicious markup, command/tool abuse and rule override;
- zero-width obfuscation detection and benign question non-detection;
- delimiter spoofing prevention in `wrapUntrusted`;
- sanitisation of script tags, event handlers and `javascript:` URLs;
- per-user/per-session/daily limits, rate-limit retry guidance, cost/token/provider/date reporting, `fitMessages` budget trimming;
- `answerFrom` injecting attempt skips model, returns extractive answer and logs only category/channel (no request text);
- `answerFrom` wraps notes/question as untrusted data and sanitises model output;
- extractive fallback when model fails;
- `aiChat` clamps output/input bounds, records usage, blocks over-limit user before fetch (no provider call);
- transient 503 retry up to limit;
- `aiReply` blocks injection with zero provider calls and wraps normal prompts/facts;
- `aiReply` graceful knowledge fallback when provider unreachable.

---

## 13. Automated Tests Passed and Failed

| Check | Result |
|-------|--------|
| `node --check` on `server.js`, `whatsappService.js`, `aiAgent.js`, `aiAnswer.js`, `aiGuard.js`, `aiUsage.js`, `routes/whatsappAutomation.js` | Passed |
| Backend `npm test` (final, merged branch) | **51 passed, 0 failed** (36 existing + 15 new `aiSecurity.test.js`; duration ≈ 3.8s) |
| `npx prisma validate` | Passed (`The schema at prisma\schema.prisma is valid`) |
| Frontend `npm run build` on Vite 8 (final merged branch) | Passed (`✓ built in 15.85s`; informational `[PLUGIN_TIMINGS]` stderr line) |
| Frontend dev server (`vite`) start | Passed (HTTP 200) |
| Frontend preview + browser runtime checks under CSP | Passed for `/`, `/cookie-policy`, `/dashboard` → `/auth`, `/no-such-page`, Back navigation; only expected local-API CSP console error |
| JSON-LD CSP hash vs source + Vite 5/8 `dist/index.html` | Matched (`sha256-hd8kJ1N1kmbKi2uy+iMTcP7/csAlVxWOAUjsXhh+Kto=`) |
| Prisma migrate / production DB connectivity | **Not executed** (production/shared Supabase DB; no schema changes made) |
| Authenticated login/logout, customer/owner/staff dashboards, role redirects | **Not executed manually** (no staging credentials used; route/guard code unchanged) |
| Razorpay checkout, Google Sign-In, Meta/WhatsApp webhook flows, Supabase Storage | **Not executed** (requires live credentials/transactions; origins allowlisted, code paths otherwise untouched) |
| Vercel / Render deployment | **Not executed** in this session |
| Frontend lint/tests | No lint or test script exists in `biryanibox-frontend/package.json`; none run |

---

## 14. Remaining Issues and Blockers

1. **Prisma 8 blocked:** `@prisma/client@8.0.1` does not exist and Prisma 8 introduces a new ORM package architecture; documented migration plan in section 8 instead of forcing.
2. **AI usage counters are per-process in memory:** restart resets counters and multiple Render instances do not share limits/totals. For strict multi-instance budgeting, move counters to Postgres/Redis (future change).
3. **CSP style-src keeps `'unsafe-inline'`:** required by React inline `style` props and Leaflet; tightening to hashes/nonces for styles would require substantial refactoring. No CSP reporting endpoint is configured; production violation monitoring could use `report-to`/`report-uri` plus an admin collector.
4. **Third-party resource consent nuance:** Google Fonts, Leaflet/OSM, DiceBear, SheetJS and Razorpay scripts load only when their feature is used (fonts render on page load); legal classification of these requests and possible self-hosting require review. Razorpay/Google/Meta third-party cookies are outside our direct control.
5. **Authenticated end-to-end verification not performed:** login/logout, role dashboards, refresh, forward navigation, payment checkout, WhatsApp automation and Supabase-backed CRUD should be smoke-tested on staging before production promotion.
6. **No frontend automated test suite/lint script:** routing and consent behaviour were verified manually in preview; adding Vitest/Playwright tests is recommended.
7. **Vite 8 build stderr noise:** Rolldown emits `[PLUGIN_TIMINGS]` information; harmless but may appear as stderr in CI logs.
8. **Empty untracked directories:** no tracked empty asset directories remain; any local empty folders are outside Git.
9. **Cookie Policy/Privacy legal review:** policy text and consent model require counsel review for applicable jurisdictions (section 5).

---

## 15. Manual Production Configuration Steps

### Vercel (frontend)
1. Ensure the project uses the updated `biryanibox-frontend/package-lock.json` and Node.js 20.19+/22.12+ (recommended 24.x) for Vite 8.
2. Confirm build command `npm run build`, output `dist`; deploy and verify `vercel.json` headers include the `Content-Security-Policy` header shown in section 4.
3. Verify production env `VITE_API_URL=https://restaurent.aotms.com/api` (not `localhost`) so `connect-src` is satisfied.
4. Optionally set `VITE_SENTRY_DSN`; remember Sentry now initialises only after diagnostics consent.
5. Smoke-test in production browser console: home, `/cookie-policy`, `/privacy-policy`, login, dashboard, Razorpay checkout, Google Sign-In, Leaflet map/tracking, XLSX export, Sentry consent toggle. Check for zero CSP violations and that `/party` proxy/rewrite still works.
6. Confirm cookie banner appears on fresh storage, saves choice in `bb_cookie_consent`, and footer **Cookie Preferences** reopens it.

### Render (backend)
1. Confirm Node runtime is 24.x (Prisma 6.19.3 and current code tested on v24.19.0).
2. Keep existing `DATABASE_URL`, `DIRECT_URL`, Supabase, Razorpay, WhatsApp, JWT secrets unchanged. Prisma version remains 6.19.3; no migration run is required for these changes.
3. Set AI provider key (`OPENAI_API_KEY` or `OPENROUTER_API_KEY`) only in Render env. Optionally set AI limit/pricing variables from section 11 (defaults are safe; set `AI_PRICE_INPUT_PER_1M_USD` and `AI_PRICE_OUTPUT_PER_1M_USD` from the provider's current published rates and `AI_MONTHLY_BUDGET_USD` if a budget cap is desired).
4. Deploy; verify `/api/whatsapp-automation/ai/usage` with an owner/manager token, and check `/ai/test` and an inbox AI reply.
5. Verify the backend CSP header is present and that WhatsApp webhooks, payments and cron/receipts still operate normally.

### Legal / operational
- Have counsel review `CookiePolicy` and `PrivacyPolicy` for the target jurisdictions; update contact/DPO details if required.
- If using multiple Render instances and strict AI caps are required, plan persistent usage storage.

---

## 16. Rollback Instructions for Major Dependency Upgrades

All changes are on `priority-3-improvements`; upgrade work was done on dedicated branches and merged with merge commits. No database or production data changes were made.

### React Router 7 rollback (merge commit `ae0ce78`, upgrade commit `73dc7a0`)
- Option A (Git revert of merge):
  ```powershell
  git revert -m 1 ae0ce78
  ```
- Option B (restore pre-upgrade files):
  ```powershell
  git checkout 2d7be50 -- biryanibox-frontend/package.json biryanibox-frontend/package-lock.json biryanibox-frontend/src/App.jsx
  ```
  This restores `react-router-dom ^6.26.0` and the v6 `future` prop. Re-run `npm install` in `biryanibox-frontend` (or `npm ci`) and rebuild. No database changes involved.

### Vite 8 rollback (merge commit `2c9997c`, upgrade commit `eae76e8`)
- Option A (Git revert of merge):
  ```powershell
  git revert -m 1 2c9997c
  ```
- Option B (restore pre-upgrade files):
  ```powershell
  git checkout ae0ce78 -- biryanibox-frontend/package.json biryanibox-frontend/package-lock.json biryanibox-frontend/vite.config.js
  ```
  This restores `vite ^5.0.0`, `@vitejs/plugin-react ^4.0.0`, and the `rollupOptions.output.manualChunks` config. Re-run `npm install` and `npm run build`. Note: the CSP preview header in `vite.config.js` was added before the Vite upgrade (commit `83b0144`); when restoring from `ae0ce78` it is preserved. No database changes involved.

### Rollback order for both upgrades
Revert Vite 8 first, then React Router 7 (or revert both in reverse merge order) so the lockfile and config stay consistent; then run `npm install` and `npm run build`.

### Prisma
No Prisma upgrade was applied; nothing to roll back. Database and migration history are untouched.

### Other feature commits (if needed)
Each stage is an independent commit:
- CSP: `git revert 83b0144`
- Cookie consent/privacy: `git revert 392b578`
- Asset removal: `git revert c72ec69`
- API/polling optimization: `git revert d3938b4`
- AI limits/guard: `git revert 2d7be50`

(Use `git log --oneline` to confirm hashes before reverting; reverting merges requires `-m 1`.)
