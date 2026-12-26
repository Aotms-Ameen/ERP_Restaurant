const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const errorHandler = require('./middleware/errorHandler');
const { securityHeaders } = require('./middleware/securityHeaders');
const { rateLimit } = require('./middleware/rateLimit');
const { initErrorMonitoring, attachExpressErrorHandler } = require('./services/monitoring');

dotenv.config();

// Optional: activates only when SENTRY_DSN is set in the environment.
initErrorMonitoring();

// Postgres (Supabase) via Prisma is the only datastore since Phase 6.5 — the
// MongoDB connection and every Mongoose model are gone.
const prisma = require('./config/prisma');

const app = express();

// User-supplied strings embedded in HTML emails must be escaped so a customer
// cannot inject markup into staff inboxes.
const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

app.disable('x-powered-by');
// Cloudflare, Coolify and the nginx load balancer proxy the app: without
// trusting the right number of hops every request could share the proxy's
// address and a single rate-limit bucket. TRUST_PROXY_HOPS defaults to 1.
app.set('trust proxy', Math.max(1, parseInt(process.env.TRUST_PROXY_HOPS || '1', 10) || 1));
app.use(securityHeaders);

// ── CORS ──────────────────────────────────────────────────────────────────────
// Every deployed frontend origin must be listed here (no trailing slash).
// CLIENT_URL can hold one or several comma-separated origins.
const ALLOWED_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:3000',
  'https://biryani-box.vercel.app',
  'https://biryani-box-ck8d.vercel.app',
  'https://biryanibox-inky.vercel.app',
  'https://www.biriyani-box.com',
  'https://biriyani-box.com',
  'https://erp.aotms.com',
  ...String(process.env.CLIENT_URL || '').split(','),
].map(o => o.trim().replace(/\/+$/, '')).filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    // No Origin header → curl, Postman or server-to-server call: allow it.
    if (!origin) return callback(null, true);
    const clean = origin.replace(/\/+$/, '');
    if (ALLOWED_ORIGINS.includes(clean)) return callback(null, true);
    // Preview URLs are opt-in: trusting every *.vercel.app origin widens the
    // credentialed boundary to any Vercel-hosted site (audit A-03). Set
    // ALLOW_VERCEL_PREVIEWS=true to re-enable them for a preview deploy.
    if (process.env.ALLOW_VERCEL_PREVIEWS === 'true' && /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(clean)) {
      return callback(null, true);
    }
    console.warn(`[CORS] Blocked origin: ${origin}`);
    return callback(null, false); // no CORS headers → the browser blocks the call
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// Razorpay signs the exact request bytes, so the webhook body must stay raw.
// express.json skips a body that is already parsed (req._body), so this runs
// first and every other route still gets parsed JSON.
app.use('/api/payments/webhook', express.raw({ type: 'application/json', limit: '1mb' }));

// Meta signs the webhook delivery with HMAC over the exact bytes too, so this
// route keeps its raw body for the same reason.
app.use('/api/whatsapp-automation/webhook', express.raw({ type: 'application/json', limit: '5mb' }));

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ── Rate limits (audit A-02) ──────────────────────────────────────────────────
// Only mutating requests are counted, so reads (health, menu, polling) are
// never throttled. The Razorpay/Meta webhooks are mounted as raw routes ahead
// of this block and stay unlimited — provider retries must always land.
const AUTH_WINDOW = 15 * 60 * 1000;
app.use('/api/auth',          rateLimit({ name: 'auth',        windowMs: AUTH_WINDOW, max: 60 }));
app.use('/api/orders/guest',  rateLimit({ name: 'guest-order', windowMs: 60 * 1000,  max: 60 }));
app.use('/api/payments/create', rateLimit({ name: 'pay-create', windowMs: AUTH_WINDOW, max: 40 }));
app.use('/api/payments/verify', rateLimit({ name: 'pay-verify', windowMs: AUTH_WINDOW, max: 60 }));
app.use('/api/contact',       rateLimit({ name: 'contact',     windowMs: AUTH_WINDOW, max: 20 }));
app.use('/api/feedback',      rateLimit({ name: 'feedback',    windowMs: AUTH_WINDOW, max: 20 }));
app.use('/api/support',       rateLimit({ name: 'support',     windowMs: AUTH_WINDOW, max: 20 }));
app.use('/api/leads',         rateLimit({ name: 'leads',       windowMs: AUTH_WINDOW, max: 30 }));
app.use('/api/reviews',       rateLimit({ name: 'reviews',     windowMs: AUTH_WINDOW, max: 20 }));
app.use('/api/review-management', rateLimit({ name: 'review-management', windowMs: AUTH_WINDOW, max: 120 }));
app.use('/api/catering',      rateLimit({ name: 'catering',    windowMs: AUTH_WINDOW, max: 30 }));
app.use('/api/reservations',  rateLimit({ name: 'reservations', windowMs: AUTH_WINDOW, max: 60 }));
app.use('/api/gift-cards',    rateLimit({ name: 'gift-cards',  windowMs: AUTH_WINDOW, max: 120 }));
app.use('/api/loyalty',       rateLimit({ name: 'loyalty',     windowMs: AUTH_WINDOW, max: 120 }));
app.use('/api/riders',        rateLimit({ name: 'riders',      windowMs: AUTH_WINDOW, max: 60 }));
app.use('/api/users',         rateLimit({ name: 'users',       windowMs: AUTH_WINDOW, max: 120 }));

// Routes
app.use('/api/auth',          require('./routes/auth'));
app.use('/api/users',         require('./routes/users'));
app.use('/api/menu',          require('./routes/menu'));
app.use('/api/ingredients',   require('./routes/ingredients'));
app.use('/api/recipes',       require('./routes/recipes'));
app.use('/api/orders',        require('./routes/orders'));
app.use('/api/cart',          require('./routes/cart'));
app.use('/api/checkout',      require('./routes/checkout'));
app.use('/api/leads',         require('./routes/leads'));
app.use('/api/reservations',  require('./routes/reservations'));
app.use('/api/catering',      require('./routes/catering'));
app.use('/api/gift-cards',    require('./routes/giftCards'));
app.use('/api/deliveries',    require('./routes/deliveries'));
app.use('/api/support',       require('./routes/support'));
app.use('/api/reconciliation', require('./routes/reconciliation'));
app.use('/api/riders',        require('./routes/riders'));
app.use('/api/addresses',     require('./routes/addresses'));
app.use('/api/tables',        require('./routes/tables'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/chefs',         require('./routes/chefs'));
app.use('/api/kitchen',       require('./routes/kitchen'));
app.use('/api/loyalty',       require('./routes/loyalty'));
app.use('/api/reviews',       require('./routes/reviews'));
app.use('/api/review-management', require('./routes/reviewManagement'));
app.use('/api/contact',       require('./routes/contact'));
app.use('/api/dashboard',     require('./routes/dashboard'));
app.use('/api/shifts',        require('./routes/shifts'));
app.use('/api/announcements', require('./routes/Announcements'));
app.use('/api/feedback',      require('./routes/Feedback'));
app.use('/api/leaves',        require('./routes/leaves'));
app.use('/api/budget',        require('./routes/Budget'));
app.use('/api/waste',         require('./routes/Waste'));
app.use('/api/delivery-pricing', require('./routes/deliveryPricing'));
app.use('/api/payments',        require('./routes/payments'));
app.use('/api/whatsapp-automation', require('./routes/whatsappAutomation'));

app.get('/', (req, res) => res.json({ message: 'AOTMS ERP API Running', status: 'ok' }));

// Render injects the revision it deployed. From outside, a stale instance and a
// successful deploy look identical, so this is the one field that tells them
// apart — on an endpoint that needs no credentials.
const build = {
  commit: (process.env.RENDER_GIT_COMMIT || '').slice(0, 7) || 'unknown',
  branch: process.env.RENDER_GIT_BRANCH || 'unknown',
};

// Liveness that actually touches the database: a platform check must not report
// "healthy" while Prisma is disconnected (audit A-11).
app.get('/api/health', async (req, res) => {
  const startedAt = Date.now();
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      success: true,
      status: 'ok',
      database: 'up',
      latency_ms: Date.now() - startedAt,
      uptime_s: Math.round(process.uptime()),
      build,
    });
  } catch (err) {
    console.error('[Health] Database check failed:', err.message);
    res.status(503).json({
      success: false,
      status: 'degraded',
      database: 'down',
      message: 'Database unreachable',
      build,
    });
  }
});

// Unknown API paths answer JSON, so the frontend never has to parse an HTML
// 404 page (which surfaced as "Invalid response from server").
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, message: `Endpoint not found: ${req.method} ${req.originalUrl}` });
});

attachExpressErrorHandler(app);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);

  // Payment mode is read from the key prefix, so this line is the cheapest way
  // to notice that a live deploy is still holding a test key (or has no
  // webhook secret, which leaves payments unreconcilable if the browser dies).
  const razorpay = require('./services/razorpayService');
  const payMode = razorpay.mode();
  console.log(`[Payments] Razorpay mode: ${payMode}${payMode === 'test' ? ' — test keys charge no money' : ''}`);
  if (!razorpay.isWebhookConfigured()) {
    console.warn('[Payments] RAZORPAY_WEBHOOK_SECRET is not set — /api/payments/webhook answers 503 and captures are only confirmed by the browser');
  }
  if (process.env.NODE_ENV === 'production' && payMode === 'test') {
    console.warn('[Payments] NODE_ENV=production but the key is a TEST key — no customer will actually be charged');
  }

  // The Meta App Secret is stored per account, sealed with this key. Without it
  // the WhatsApp screen cannot save one and the webhook rejects every delivery,
  // so the gap is reported here rather than discovered from a 403.
  const secretBox = require('./utils/secretBox');
  if (!secretBox.isConfigured()) {
    console.warn('[WhatsApp] WHATSAPP_ENCRYPTION_KEY is not set — the app secret cannot be stored and /api/whatsapp-automation/webhook rejects every delivery');
  }

  // Rider app push is optional: without a Firebase service account every push
  // is skipped and the in-app notification row still reaches the phone's inbox.
  const push = require('./services/push');
  console.log(`[Push] FCM mode: ${push.isConfigured() ? 'configured' : 'not configured'}`);
  if (!push.isConfigured()) {
    console.warn('[Push] Firebase service account missing — rider push disabled (set FIREBASE_SERVICE_ACCOUNT, FIREBASE_SERVICE_ACCOUNT_PATH or place mobile app/firebase-service-account.json)');
  }

  // Background schedulers run only on the designated worker when launched
  // through cluster.js (the other workers get RUN_BACKGROUND_JOBS=false), so
  // reminder jobs and WhatsApp campaign ticks are not duplicated per process.
  if (process.env.RUN_BACKGROUND_JOBS !== 'false') {
    // Start reservation auto-reserve background job
    startReservationJob();
    // Start catering 24-hour reminder job
    startCateringReminderJob();
    // Start the WhatsApp delivery-receipt repair sweep
    startWhatsAppReceiptJob();
    // Start the review-request retry sweep (WhatsApp thank-you + feedback link)
    startReviewRetryJob();
    // Start the campaign runner: resumes interrupted sends and drains scheduled
    // campaigns. Nothing waits on it — the send route answers 202.
    require('./services/whatsappCampaignRunner').start();
  } else {
    console.log('[Jobs] Background schedulers disabled on this worker');
  }
});

// ── Background job: review-request retries ────────────────────────────────────
// Failed WhatsApp review sends (Meta refusal, API blip) are retried with
// exponential backoff; the service itself enforces idempotency and the attempt
// budget, so running the sweep every couple of minutes is safe.
function startReviewRetryJob() {
  const reviewAutomation = require('./services/reviewAutomation');

  const tick = async () => {
    try {
      const results = await reviewAutomation.retryPendingReviewRequests();
      if (results.length > 0) {
        const sent = results.filter((r) => r.sent).length;
        console.log(`[ReviewJob] retried ${results.length} review request(s), sent ${sent}`);
      }
    } catch (err) {
      console.error('[ReviewJob] Error:', err.message);
    }
  };

  setInterval(tick, 2 * 60 * 1000);
  // Run once shortly after startup so a restart picks up pending sends.
  setTimeout(tick, 20000);
  console.log('[ReviewJob] review-request retry sweep started (runs every 2 min)');
}

// ── Background job: WhatsApp delivery receipts ────────────────────────────────
// Meta sends each status callback once and never replays it, so a message that
// never heard back would otherwise sit at "sent" for good. The sweep marks it
// as unconfirmed (visible as "no receipt") and repairs a lapsed app
// subscription, which is the only cause of missing receipts that can be fixed
// from here.
function startWhatsAppReceiptJob() {
  const receipts = require('./services/whatsappReceipts');

  const tick = async () => {
    try {
      await receipts.run();
    } catch (err) {
      console.error('[WhatsAppReceiptJob] Error:', err.message);
    }
  };

  // Every ten minutes: quick enough to matter, slow enough to stay quiet.
  setInterval(tick, 10 * 60 * 1000);
  // Also run once at startup, after the DB connection has settled.
  setTimeout(tick, 15000);
  console.log('[WhatsAppReceiptJob] delivery-receipt repair started (runs every 10 min)');
}

// ── Background job: 24-hour catering event reminder ───────────────────────────
function startCateringReminderJob() {
  // Phase 6.4: catering_orders is a Postgres table, so the hourly sweep is Prisma.
  // users already was — querying the Mongo copy meant staff hired after the
  // migration never received a reminder.
  const prisma        = require('./config/prisma');
  const { notifyMany } = require('./utils/notify');
  const { Resend }    = require('resend');

  const resend = new Resend(process.env.RESEND_API_KEY || 're_key_not_configured');

  const sendEmail = async ({ to, subject, html }) => {
    if (!process.env.RESEND_API_KEY) { console.log(`[CateringReminder] ${subject} → ${to}`); return; }
    try { await resend.emails.send({ from: process.env.RESEND_FROM || 'AOTMS ERP <no-reply@biryanibox.com>', to, subject, html }); }
    catch (err) { console.error('[CateringReminder Email]', err.message); }
  };

  async function checkCateringReminders() {
    try {
      // Build tomorrow's date range (midnight to midnight)
      const now       = new Date();
      const tomorrow  = new Date(now);
      tomorrow.setDate(now.getDate() + 1);
      const tomorrowStart = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 0, 0, 0);
      const tomorrowEnd   = new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), 23, 59, 59);

      // $gte/$lte/$in/$ne map straight onto Prisma's gte/lte/in/not; the flag
      // columns are non-nullable, so `not: true` matches Mongo's $ne: true.
      const events = await prisma.cateringOrder.findMany({
        where: {
          event_date: { gte: tomorrowStart, lte: tomorrowEnd },
          status: { in: ['pending', 'confirmed'] },
          reminder_24h_sent: { not: true }, // guard: don't send twice
        },
      });

      if (events.length === 0) return;

      const dateLabel = tomorrowStart.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

      for (const event of events) {
        const guestCount  = event.guest_count || '—';
        const eventType   = event.event_type  || 'Catering';
        const clientName  = event.customer_name || '—';
        const clientEmail = event.email || '—';
        const clientPhone = event.phone || '—';
        const venue       = event.venue || '—';
        const menuItems   = (event.menu_items || []).join(', ') || '—';
        // HTML-escaped copies for the staff alert email; the raw values stay in
        // plain-text notifications and the email subject.
        const safe = {
          eventType:   escapeHtml(eventType),
          guestCount:  escapeHtml(guestCount),
          clientName:  escapeHtml(clientName),
          clientEmail: escapeHtml(clientEmail),
          clientPhone: escapeHtml(clientPhone),
          venue:       escapeHtml(venue),
          menuItems:   escapeHtml(menuItems),
          status:      escapeHtml(String(event.status || '').toUpperCase()),
        };

        const staffHtml = `
          <div style="font-family:sans-serif;max-width:520px;margin:auto;background:#111;padding:36px;border-radius:20px;color:#fff;">
            <h1 style="color:#f97316;margin:0 0 4px;">AOTMS ERP 🍛</h1>
            <p style="color:#888;font-size:13px;margin-bottom:24px;">24-Hour Catering Alert</p>
            <div style="background:#1a1200;border:2px solid #f97316;border-radius:14px;padding:16px;margin-bottom:20px;text-align:center;">
              <p style="color:#f97316;font-size:18px;font-weight:900;margin:0;">⚠️ Catering Event Tomorrow!</p>
              <p style="color:#aaa;font-size:13px;margin:6px 0 0;">${dateLabel}</p>
            </div>
            <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin-bottom:16px;">
              <p style="color:#888;font-size:11px;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.1em;">Event Details</p>
              <table style="width:100%;font-size:14px;">
                <tr><td style="color:#888;padding:4px 0;">Event Type</td><td style="text-align:right;color:#fff;">${safe.eventType}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Date</td><td style="text-align:right;color:#f97316;font-weight:bold;">${dateLabel}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Guests</td><td style="text-align:right;color:#fff;font-weight:bold;">${safe.guestCount}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Venue</td><td style="text-align:right;color:#fff;">${safe.venue}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Status</td><td style="text-align:right;color:#22c55e;font-weight:bold;">${safe.status}</td></tr>
              </table>
            </div>
            <div style="background:#1a1a1a;border-radius:14px;padding:20px;margin-bottom:16px;">
              <p style="color:#888;font-size:11px;margin:0 0 12px;text-transform:uppercase;letter-spacing:0.1em;">Client Contact</p>
              <table style="width:100%;font-size:14px;">
                <tr><td style="color:#888;padding:4px 0;">Name</td><td style="text-align:right;color:#fff;">${safe.clientName}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Email</td><td style="text-align:right;color:#fff;">${safe.clientEmail}</td></tr>
                <tr><td style="color:#888;padding:4px 0;">Phone</td><td style="text-align:right;color:#fff;">${safe.clientPhone}</td></tr>
              </table>
            </div>
            ${menuItems !== '—' ? `
            <div style="background:#1a1a1a;border-radius:14px;padding:16px;margin-bottom:16px;">
              <p style="color:#888;font-size:11px;margin:0 0 8px;text-transform:uppercase;letter-spacing:0.1em;">Menu Items</p>
              <p style="color:#ccc;font-size:13px;line-height:1.6;margin:0;">${safe.menuItems}</p>
            </div>` : ''}
            <p style="color:#444;font-size:12px;margin-top:20px;">Please ensure all preparations are complete.<br/><strong style="color:#f97316;">AOTMS ERP System</strong></p>
          </div>
        `;

        // Notify owners, managers and chefs via in-app notification
        const staff = await prisma.user.findMany({
          where: { role: { in: ['owner', 'manager', 'chef'] }, is_active: true },
          select: { id: true },
        });
        if (staff.length > 0) {
          await notifyMany(staff.map(u => ({
            user_id: u.id,
            type: 'catering_reminder',
            title: `⚠️ Catering Tomorrow — ${eventType} (${guestCount} guests)`,
            message: `Catering event for ${clientName} is scheduled for tomorrow (${dateLabel}). ${guestCount} guests. Venue: ${venue}. Please ensure all preparations are in order.`,
          })));
        }

        // Email owners + managers
        const managers = await prisma.user.findMany({
          where: { role: { in: ['owner', 'manager'] }, is_active: true, email: { not: null, notIn: [''] } },
          select: { email: true },
        });
        for (const mgr of managers) {
          await sendEmail({ to: mgr.email, subject: `⚠️ Catering Tomorrow: ${eventType} for ${guestCount} Guests — AOTMS ERP`, html: staffHtml });
        }

        // Email chefs
        const chefs = await prisma.user.findMany({
          where: { role: 'chef', is_active: true, email: { not: null, notIn: [''] } },
          select: { email: true },
        });
        for (const chef of chefs) {
          await sendEmail({ to: chef.email, subject: `👨‍🍳 Prep Alert: Catering Tomorrow — ${eventType} (${guestCount} guests)`, html: staffHtml });
        }

        // Mark reminder sent so it doesn't re-fire. updateMany keeps
        // findByIdAndUpdate()'s silent no-op if the row vanished mid-loop.
        await prisma.cateringOrder.updateMany({
          where: { id: event.id },
          data: { reminder_24h_sent: true },
        });
        console.log(`[CateringReminder] Sent 24h alert for event ${event.id} (${eventType}, ${dateLabel})`);
      }
    } catch (err) {
      console.error('[CateringReminderJob] Error:', err.message);
    }
  }

  // Run every hour — the guard flag (reminder_24h_sent) prevents duplicate sends
  setInterval(checkCateringReminders, 60 * 60 * 1000);
  // Also run once at startup (after 10s to let DB connect)
  setTimeout(checkCateringReminders, 10000);
  console.log('[CateringReminderJob] 24-hour catering reminder scheduler started (runs every hour)');
}

function startReservationJob() {
  // Phase 6.4: reservations + restaurant_tables are Postgres tables now, so the
  // 5-minute sweep and its table/waiter lookups are Prisma queries.
  const { notify, notifyMany } = require('./utils/notify');
  const prisma          = require('./config/prisma');

  const THIRTY_MIN = 30 * 60 * 1000;

  async function checkReservations() {
    try {
      const now = new Date();
      const windowEnd = new Date(now.getTime() + THIRTY_MIN); // 30 min from now

      // Find confirmed reservations NOT yet table-reserved, within the 30-min window
      // table_reserved is non-nullable (default false), so `not: true` is enough.
      const upcoming = await prisma.reservation.findMany({
        where: {
          status: 'confirmed',
          table_reserved: { not: true }, // custom flag to avoid re-processing
        },
      });

      for (const res of upcoming) {
        if (!res.date || !res.time) continue;

        // Build reservation datetime from date + time string
        const resDate = new Date(res.date);
        const timeParts = res.time.match(/(\d+):(\d+)\s*(AM|PM)?/i);
        if (!timeParts) continue;

        let hours = parseInt(timeParts[1]);
        const mins = parseInt(timeParts[2]);
        const ampm = timeParts[3]?.toUpperCase();
        if (ampm === 'PM' && hours < 12) hours += 12;
        if (ampm === 'AM' && hours === 12) hours = 0;

        resDate.setHours(hours, mins, 0, 0);

        // Check if reservation is within the next 30 minutes
        if (resDate >= now && resDate <= windowEnd) {
          // Mark table as reserved
          if (res.table_assigned) {
            const tNum = parseInt(res.table_assigned);
            if (!isNaN(tNum)) {
              // updateMany mirrors findOneAndUpdate(): no row, no error.
              await prisma.restaurantTable.updateMany({
                where: { table_number: tNum },
                data: { status: 'reserved' },
              });

              // Find the waiter for this table and notify
              const tableRec = await prisma.restaurantTable.findFirst({
                where: { table_number: tNum },
                include: { waiter: { select: { id: true } } },
              });
              if (tableRec?.waiter?.id) {
                await notify({
                  user_id: tableRec.waiter.id,
                  type: 'reservation',
                  title: '⏰ Table Reserved in 30 Minutes',
                  message: `Table ${res.table_assigned} is reserved for ${res.customer_name} at ${res.time} (${res.guests} guests). Please prepare the table.`,
                });
              }
              // Also notify managers/owner
              const managers = await prisma.user.findMany({
                where: { role: { in: ['owner', 'manager'] }, is_active: true },
                select: { id: true },
              });
              await notifyMany(managers.map(u => ({
                user_id: u.id,
                type: 'reservation',
                title: '📅 Upcoming Reservation',
                message: `Table ${res.table_assigned} reserved for ${res.customer_name} at ${res.time} — 30 min alert.`,
              })));
            }
          }

          // Mark as processed so we don't re-fire (same silent no-op as before).
          await prisma.reservation.updateMany({
            where: { id: res.id },
            data: { table_reserved: true },
          });
        }
      }
    } catch (err) {
      console.error('[ReservationJob] Error:', err.message);
    }
  }

  // Run every 5 minutes
  setInterval(checkReservations, 5 * 60 * 1000);
  // Also run once at startup
  setTimeout(checkReservations, 5000);
  console.log('[ReservationJob] Auto-reserve scheduler started (runs every 5 min)');
}