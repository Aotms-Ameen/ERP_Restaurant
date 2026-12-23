# Monitoring Readiness: Sentry + Uptime Checks

Status: code integration is in place and **disabled until env vars are set**.
Nothing in `.env` files was modified. Add the variables in the Render and
Vercel dashboards when you are ready to turn monitoring on.

## 1. Readiness review (before this change)

| Area | Finding |
|---|---|
| Backend request errors | `middleware/errorHandler.js` logs all 5xx errors with `console.error` and returns a neutral message. No external tracker. |
| Backend process errors | No `unhandledRejection` / `uncaughtException` logging or crash reporter. |
| Frontend render errors | No React error boundary — a render crash showed a blank page. |
| Frontend JS errors | No global error/rejection capture and no external tracker. |
| Uptime | `GET /api/health` exists and checks the DB (`SELECT 1`), returns 503 when the DB is down, and reports `build.commit`. No external uptime monitor was configured. |
| Log retention | Render/Vercel log retention only; no alerting. |

## 2. What is now integrated

### Backend (`biryanibox-backend`)

- `services/monitoring.js` — lazy wrapper around `@sentry/node@11`:
  - `initErrorMonitoring()` runs at server start (after `dotenv.config()`).
    If `SENTRY_DSN` is empty, it returns immediately and the SDK is never
    loaded.
  - `attachExpressErrorHandler(app)` registers Sentry's Express error handler
    after all routes and before `errorHandler`.
  - `captureError(err, context)` forwards 5xx errors from
    `middleware/errorHandler.js` with `{ method, path, status }`.
- Release is tagged with `RENDER_GIT_COMMIT` when present, so issues map to the
  deployed commit reported by `/api/health`.
- `sendDefaultPii: false`, traces sampling defaults to `0`.

Environment variables to set on Render (dashboard only):

| Variable | Required | Purpose |
|---|---|---|
| `SENTRY_DSN` | yes (to enable) | Backend Sentry project DSN |
| `SENTRY_ENVIRONMENT` | no | e.g. `production` (defaults to `NODE_ENV` / `production`) |
| `SENTRY_TRACES_SAMPLE_RATE` | no | `0` default; e.g. `0.1` for 10% performance traces |

### Frontend (`biryanibox-frontend`)

- `services/monitoring.js` — dynamic `import('@sentry/react')` only when
  `VITE_SENTRY_DSN` is set; the SDK lives in its own `vendor-monitoring` chunk
  (Vite `manualChunks`) and is not downloaded when the DSN is empty.
- `components/ErrorBoundary.jsx` — wraps `<App />` in `main.jsx`, reports render
  errors to `reportError()`, and shows a branded reload screen instead of a
  blank page.
- `sendDefaultPii: false`, session/error replay sampling `0`.

Environment variables to set on Vercel (build-time):

| Variable | Required | Purpose |
|---|---|---|
| `VITE_SENTRY_DSN` | yes (to enable) | Frontend Sentry project DSN |
| `VITE_SENTRY_ENVIRONMENT` | no | defaults to Vite `MODE` |
| `VITE_APP_RELEASE` | no | release/version label |
| `VITE_SENTRY_TRACES_SAMPLE_RATE` | no | `0` default |

> DSNs are write-only ingestion keys and are safe to ship to browsers, but keep
> them in dashboard env vars rather than hardcoding them in source.

### Uptime monitoring (ready to configure)

The health endpoint is already monitor-friendly:

- `GET https://restaurent.aotms.com/api/health`
  - `200` with JSON containing `"status":"ok"` and `"database":"up"` when healthy
  - `503` with `"database":"down"` when Postgres is unreachable
  - includes `build.commit`, `uptime_s`, `latency_ms`
- `GET https://restaurent.aotms.com/` → `{"message":"Biryani Box API Running","status":"ok"}`
- `GET https://erp.aotms.com/` → frontend HTML (200)

Recommended setup (UptimeRobot / Better Stack / Render health check):

1. **API health** — URL above, interval 1–5 min, timeout 10 s, alert if HTTP is
   not 200 **or** response body does not contain `"status":"ok"`. Keyword
   monitoring prevents Cloudflare/error pages that return 200 from counting as
   healthy.
2. **API root** — `GET https://restaurent.aotms.com/`, interval 5 min.
3. **Frontend** — `GET https://erp.aotms.com/`, interval 5 min, alert on non-200.
4. Add at least two alert contacts (owner + manager/ops) and enable SSL expiry
   alerts (TLS is terminated at Cloudflare/Vercel).
5. Optional: Render dashboard health check path `/api/health` on the web
   service.

Manual check commands:

```powershell
curl.exe -s https://restaurent.aotms.com/api/health
curl.exe -s -o NUL -w "%{http_code}" https://erp.aotms.com/
```

## 3. Verification performed

- Backend: `node --check server.js`, `node --check middleware/errorHandler.js`,
  `node --check services/monitoring.js`; required module loads with DSN unset
  (no-op path) and `@sentry/node@11.29.0` exports `init`, `captureException`,
  `setupExpressErrorHandler`.
- Frontend: `vite build` succeeds; `@sentry/*` is emitted as a separate
  `vendor-monitoring` chunk and `services/monitoring` only imports it when
  `VITE_SENTRY_DSN` is present.
- Not verified: an actual event delivery to Sentry (no DSN was configured, and
  no secrets were added).
