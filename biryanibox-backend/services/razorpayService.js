// Razorpay integration without the SDK: Node 18+ ships fetch and crypto, so the
// two calls we need (create order, fetch payment) are a Basic-auth fetch, and
// both signatures are HMAC-SHA256. Fewer dependencies to audit, same wire format.
const crypto = require('crypto');

const API_BASE = 'https://api.razorpay.com/v1';

const keyId     = () => String(process.env.RAZORPAY_KEY_ID || '').trim();
const keySecret = () => String(process.env.RAZORPAY_KEY_SECRET || '').trim();
const hookSecret = () => String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

const isConfigured = () => Boolean(keyId() && keySecret());
const isWebhookConfigured = () => Boolean(hookSecret());

// Razorpay stamps the environment into the key itself (rzp_test_… / rzp_live_…),
// so the mode is read from the key we are actually holding instead of a second
// setting that could drift out of sync and make a live key look like a test one.
const mode = () => {
  const id = keyId();
  if (!id) return 'unconfigured';
  if (id.startsWith('rzp_live_')) return 'live';
  if (id.startsWith('rzp_test_')) return 'test';
  return 'unknown';
};

// Razorpay rejects anything below ₹1, and the error it returns for that is an
// opaque provider message — so the floor is checked here where it can be named.
const MIN_AMOUNT_PAISE = 100;

/** Constant-time comparison that tolerates different lengths. */
const safeEqualHex = (expected, received) => {
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(String(received || ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const authHeader = () =>
  `Basic ${Buffer.from(`${keyId()}:${keySecret()}`).toString('base64')}`;

/**
 * Small wrapper around the REST API. Razorpay puts the useful message in
 * error.description, so surface that instead of a bare status code.
 */
const call = async (path, { method = 'GET', body } = {}) => {
  if (!isConfigured()) {
    const err = new Error('Razorpay is not configured');
    err.statusCode = 503;
    err.code = 'PAYMENTS_NOT_CONFIGURED';
    throw err;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: authHeader(),
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
  } catch (networkErr) {
    const err = new Error('Could not reach Razorpay. Check the connection and try again.');
    err.statusCode = 502;
    err.code = 'PAYMENT_PROVIDER_UNREACHABLE';
    throw err;
  }

  let data = {};
  try { data = await res.json(); } catch { data = {}; }

  if (!res.ok) {
    // A live key can also be refused because this server's outbound IP is not on
    // the key's IP allowlist, and Razorpay's own description names neither the
    // key nor the IP — so both possibilities are spelled out here.
    const isAuth = res.status === 401 || res.status === 403;
    const base = data?.error?.description
      || (isAuth ? 'Razorpay refused the request' : `Razorpay returned ${res.status}`);
    const err = new Error(
      isAuth
        ? `${base.replace(/\.\s*$/, '')} — check that the API key is active and that this server's outbound (NAT) IP is on the key's allowlist, if one is set.`
        : base,
    );
    err.statusCode = res.status >= 500 ? 502 : 400;
    err.code = isAuth ? 'PAYMENT_PROVIDER_UNAUTHORIZED' : 'PAYMENT_PROVIDER_ERROR';
    err.provider = data?.error || null;
    throw err;
  }
  return data;
};

/** Create a provider order. `amount` is in paise. */
const createOrder = ({ amount, currency = 'INR', receipt, notes }) =>
  call('/orders', {
    method: 'POST',
    body: { amount, currency, receipt, notes, payment_capture: 1 },
  });

/** Read a payment so the amount and captured state are confirmed server-side. */
const fetchPayment = (paymentId) => call(`/payments/${encodeURIComponent(paymentId)}`);

/**
 * Checkout hands back three values; the signature proves Razorpay produced them
 * for OUR key pair, so a client cannot invent a successful payment.
 */
const verifyCheckoutSignature = ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
  if (!isConfigured()) return false;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return false;
  const expected = crypto
    .createHmac('sha256', keySecret())
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  return safeEqualHex(expected, razorpay_signature);
};

/** Webhooks sign the raw request body with a separate secret. */
const verifyWebhookSignature = (rawBody, signature) => {
  if (!isWebhookConfigured() || !signature || !rawBody) return false;
  const expected = crypto
    .createHmac('sha256', hookSecret())
    .update(rawBody)
    .digest('hex');
  return safeEqualHex(expected, signature);
};

module.exports = {
  isConfigured,
  isWebhookConfigured,
  keyId,
  mode,
  MIN_AMOUNT_PAISE,
  createOrder,
  fetchPayment,
  verifyCheckoutSignature,
  verifyWebhookSignature,
};
