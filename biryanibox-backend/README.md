# Biryani Box — Backend API

Complete Express.js + PostgreSQL backend for Biryani Box restaurant management system.

## Tech Stack
- Node.js + Express.js
- PostgreSQL (Supabase) via Prisma
- JWT Authentication
- bcryptjs for password hashing

## Setup

### 1. Install dependencies
```bash
cd biryanibox-backend
npm install
```

### 2. Environment is already configured in `.env`
```
PORT=5000
DATABASE_URL=postgresql://...   # Supabase pooler connection used by Prisma
DIRECT_URL=postgresql://...     # direct connection used by migrations
JWT_SECRET=biryanibox_super_secret_jwt_2026
CLIENT_URL=http://localhost:5173
```

### 3. Seed the database
```bash
# The seed truncates the demo tables, so it needs an explicit opt-in.
# PowerShell: $env:SEED_ALLOW_DESTRUCTIVE='1'; node utils/seed.js
SEED_ALLOW_DESTRUCTIVE=1 node utils/seed.js
```

### 4. Start the server
```bash
# Development
npm run dev

# Production
npm start
```

Server runs on http://localhost:5000

---

## Payments — switching from test to live

The mode is derived from the key itself, so there is no separate flag to flip.
`GET /api/payments/config` reports it without exposing any secret:

```json
{ "configured": true, "webhook_configured": false, "mode": "test", "currency": "INR", "min_amount_paise": 100 }
```

To go live:

1. Razorpay Dashboard → **Account & Settings → API Keys → Generate Live Key**, then replace
   `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in `.env` with the `rzp_live_…` pair. The form
   also asks for **Server IP addresses** — see the IP allowlist note below before filling it.
2. Razorpay Dashboard → **Webhooks** → add `<public backend URL>/api/payments/webhook`
   with the events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`,
   and put the signing secret in `RAZORPAY_WEBHOOK_SECRET`. Without it the webhook answers
   `503` and a charge captured after the browser dies is not reconciled automatically.
3. Restart the API. Startup logs `[Payments] Razorpay mode: live`; if `NODE_ENV=production`
   still holds a `rzp_test_` key it warns loudly instead of failing silently.
4. Set `NODE_ENV=production` and serve the frontend over HTTPS. The browser never holds a
   key of its own — `POST /api/payments/create` returns the key that matches the server.

Razorpay refuses anything below ₹1.00, so `POST /api/payments/create` rejects smaller
orders with `400 AMOUNT_TOO_SMALL` instead of passing the provider's opaque error through.
The cart shows a **Test mode** badge whenever the session came back as `mode: "test"`.

### IP allowlist on the live key

The `Server IP addresses` field on the live-key form restricts which machines may call the
Razorpay **REST API with the secret** — that is this Express server's outbound (NAT) IPv4, and
nothing else. The customer's browser in `Checkout.jsx` only ever receives `key_id`, and the
webhook is inbound (Razorpay → us), so neither is affected by this list.

- Leave the field **empty** while the API runs on a laptop or any host with a dynamic IP; the
  restriction only applies once the list has entries.
- Once the API is on a server with a fixed public IP (droplet, Elastic IP, static-egress
  add-on, NAT gateway), add that egress IP. Multiple servers or regions → one entry each, up
  to 15. A local egress IP is not necessarily the host's public IP, so read it from the server
  itself: `curl -4 https://api.ipify.org`.
- Serverless frontends (Vercel) and serverless backends share an egress pool that changes per
  invocation; an allowlist cannot be satisfied there without a static-egress product.
- A blocked IP surfaces as a 401 from the provider. `services/razorpayService.js` rewrites that
  as `PAYMENT_PROVIDER_UNAUTHORIZED` with a message naming both the key and the allowlist, and
  the order stays unpaid — no money moves. Fix the list in the dashboard (or regenerate the
  key) rather than changing code.

### ₹1 prices for a live smoke test

`scripts/menu-prices.js` snapshots the menu, sets every item to ₹1.00, and can restore it:

```bash
node scripts/menu-prices.js test      # snapshot (first run only) + set every item to ₹1.00
node scripts/menu-prices.js restore   # put the snapshot back, item by item
node scripts/menu-prices.js show      # current price spread
```

The snapshot is written to `.price-backup.json` (gitignored) and is never overwritten, so
running `test` twice cannot destroy the real prices. Restore before going to real customers.

---

## Login Credentials (after seed)

| Role     | Email                        | Password     |
|----------|------------------------------|--------------|
| Owner    | owner@biryanibox.com         | owner123     |
| Manager  | manager@biryanibox.com       | manager123   |
| Waiter  | waiter@biryanibox.com       | waiter123   |
| Delivery | delivery@biryanibox.com      | delivery123  |
| Customer | customer@biryanibox.com      | customer123  |

---

## AI Assistant Limits and Cost Monitoring

Provider keys (`OPENAI_API_KEY` or `OPENROUTER_API_KEY`) are read only on the server and are
never sent to the browser or written to logs. Every model call is throttled and bounded by the
optional environment variables below (defaults shown):

| Variable | Default | Meaning |
|----------|---------|---------|
| `AI_MAX_REQUESTS_PER_USER` | `40` | Model calls per user key per UTC day |
| `AI_MAX_REQUESTS_PER_SESSION` | `12` | Model calls per conversation/session per UTC day |
| `AI_MAX_REQUESTS_PER_MINUTE` | `10` | Per-user key throttle window |
| `AI_MAX_INPUT_TOKENS` | `4000` | Prompt messages are trimmed to this estimated budget |
| `AI_MAX_OUTPUT_TOKENS` | `500` | `max_tokens` ceiling per completion |
| `AI_DAILY_REQUEST_LIMIT` | `500` | Global model calls per UTC day |
| `AI_MONTHLY_BUDGET_USD` | `0` | Estimated monthly spend cap (`0` disables) |
| `AI_REQUEST_TIMEOUT_MS` | `12000` | Per-attempt timeout (1000–60000) |
| `AI_MAX_RETRIES` | `1` | Retries for transient errors (`0`–`3`) |
| `AI_PRICE_INPUT_PER_1M_USD` | `0` | Provider's published input token rate |
| `AI_PRICE_OUTPUT_PER_1M_USD` | `0` | Provider's published output token rate |

Cost estimates stay at `0` until the two price variables are set from the provider's published
rates. Counters are in memory on the API process and reset on restart; use
`GET /api/whatsapp-automation/ai/usage` (owner/manager) for the current report. When a limit is
reached or the provider fails, the assistant falls back to the stored knowledge base / extractive
answer instead of failing the customer conversation. Suspicious prompt-injection or
exfiltration attempts (including in replayed history) skip the model and are logged as
`[Security]` events with only the category and channel.

---

## Frontend Integration

Add this to your frontend `.env`:
```
VITE_API_URL=http://localhost:5000/api
```

### Authentication Header
Every protected request needs:
```
Authorization: Bearer <token>
```

### Example API calls from frontend:

```javascript
// Login
const res = await fetch('http://localhost:5000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});
const { token, user } = await res.json();
localStorage.setItem('bb_token', token);
localStorage.setItem('bb_user', JSON.stringify(user));

// Authenticated request
const token = localStorage.getItem('bb_token');
const menu = await fetch('http://localhost:5000/api/menu', {
  headers: { Authorization: `Bearer ${token}` }
});
```

---

## API Summary — 151 Endpoints across 23 modules

| Module          | Base Path              | Endpoints |
|-----------------|------------------------|-----------|
| Auth            | /api/auth              | 7         |
| Users           | /api/users             | 10        |
| Menu            | /api/menu              | 9         |
| Ingredients     | /api/ingredients       | 9         |
| Recipes         | /api/recipes           | 5         |
| Orders          | /api/orders            | 11        |
| Cart            | /api/cart              | 5         |
| Checkout        | /api/checkout          | 3         |
| Reservations    | /api/reservations      | 9         |
| Catering        | /api/catering          | 8         |
| Gift Cards      | /api/gift-cards        | 6         |
| Deliveries      | /api/deliveries        | 8         |
| Addresses       | /api/addresses         | 5         |
| Tables          | /api/tables            | 4         |
| Notifications   | /api/notifications     | 4         |
| Chefs           | /api/chefs             | 10        |
| Kitchen         | /api/kitchen           | 16        |
| Loyalty         | /api/loyalty           | 6         |
| Reviews         | /api/reviews           | 4         |
| Contact         | /api/contact           | 4         |
| Dashboard       | /api/dashboard         | 6         |

---

## Project Structure

```
biryanibox-backend/
├── server.js              # Entry point
├── .env                   # Environment variables
├── package.json
├── prisma/
│   ├── schema.prisma      # 30 models — the only data layer since Phase 6.5
│   └── migrations/        # SQL migrations (init_p1 ... phase6_remaining_domains)
├── middleware/
│   ├── auth.js            # JWT protect + authorize
│   └── errorHandler.js    # Global error handler
├── routes/                # 27 route files
│   ├── auth.js
│   ├── users.js
│   ├── menu.js
│   ├── ingredients.js
│   ├── recipes.js
│   ├── orders.js
│   ├── cart.js
│   ├── checkout.js
│   ├── reservations.js
│   ├── catering.js
│   ├── giftCards.js
│   ├── deliveries.js
│   ├── addresses.js
│   ├── tables.js
│   ├── notifications.js
│   ├── chefs.js
│   ├── kitchen.js
│   ├── loyalty.js
│   ├── reviews.js
│   ├── contact.js
│   └── dashboard.js
└── utils/
    ├── seed.js            # Postgres seeder (SEED_ALLOW_DESTRUCTIVE=1)
    ├── serialize.js       # withId / withIds / foldRelations _id contract
    └── notify.js
```
