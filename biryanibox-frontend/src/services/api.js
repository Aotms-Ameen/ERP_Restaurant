// VITE_API_URL is typed by hand in each hosting dashboard, and it arrives with a
// trailing slash, without one, or with the /api segment missing entirely. Normalise
// every shape to one canonical base, then join with exactly one slash: a doubled or
// truncated prefix matches no Express route, so the request 404s and the login page
// reports it as "invalid credentials".
const configuredBase = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').trim().replace(/\/+$/, '');
const BASE = /\/api(\/|$)/.test(configuredBase) ? configuredBase : `${configuredBase}/api`;
const joinUrl = (path) => `${BASE}/${String(path || '').replace(/^\/+/, '')}`;

// Safe localStorage helpers — never throw when browser tracking prevention blocks storage
const safeLS = {
  get:    (k)      => { try { return localStorage.getItem(k); }      catch { return null; } },
  set:    (k, v)   => { try { localStorage.setItem(k, v); }          catch {} },
  remove: (k)      => { try { localStorage.removeItem(k); }          catch {} },
};

const getToken = () => safeLS.get('bb_token');

// Endpoints that rotate the session (password change, MFA disable) bump the
// account's token version and answer with a fresh JWT; persist it so the caller
// is not signed out by the revocation.
const persistToken = (res) => {
  if (res && typeof res.token === 'string' && res.token) safeLS.set('bb_token', res.token);
  return res;
};

const headers = (extra = {}, isFormData = false) => ({
  // For FormData the browser must own Content-Type so it can append the multipart
  // boundary — setting it by hand makes the upload unparseable.
  ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
  ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}),
  ...extra,
});

// Global 401 interceptor — clears stale/expired token immediately
const clearAuthOnUnauthorized = () => {
  safeLS.remove('bb_token');
  safeLS.remove('bb_user');
  window.dispatchEvent(new Event('bb:unauthorized'));
};

/**
 * A request that never answers is the one failure the UI cannot get out of: the
 * caller holds its busy flag until the promise settles, so a dead connection
 * used to wedge a composer indefinitely. Every call therefore carries a
 * deadline — generous enough for a 16 MB upload, short enough that a broken
 * link is noticed while the operator is still looking at it.
 */
const REQUEST_TIMEOUT_MS = 120000;

const request = async (path, options = {}) => {
  const { timeout = REQUEST_TIMEOUT_MS, ...rest } = options;
  // AbortSignal.timeout() exists in every browser this dashboard supports; the
  // guard keeps the helper usable where it does not.
  const deadline = typeof AbortSignal !== 'undefined' && AbortSignal.timeout
    ? AbortSignal.timeout(timeout)
    : undefined;

  let res;
  try {
    res = await fetch(joinUrl(path), {
      ...rest,
      signal: rest.signal || deadline,
      headers: headers(rest.headers, rest.body instanceof FormData),
    });
  } catch (networkErr) {
    if (networkErr?.name === 'TimeoutError' || networkErr?.name === 'AbortError') {
      throw new Error('The server took too long to answer — check the connection and try again.');
    }
    throw new Error('Network error — is the server running?');
  }

  // 401 = token expired or invalid — clear it to stop cascade errors
  if (res.status === 401) {
    // Pre-auth endpoints (login / Google / two-step login) carry their own error
    // message and must not wipe an unrelated session.
    const preAuth = path.includes('/auth/login') || path.includes('/auth/staff-login') || path.includes('/auth/google')
      || path.includes('/auth/mfa/verify') || path.includes('/auth/mfa/challenge')
      || path.includes('/auth/mfa/setup') || path.includes('/auth/mfa/setup-verify');
    if (preAuth) {
      let errData;
      try { errData = await res.json(); } catch { errData = {}; }
      const err = new Error(errData.message || 'Invalid credentials. Please check your email and password.');
      err.code = errData.code;
      err.status = 401;
      throw err;
    }
    if (!path.includes('/auth/register')) {
      clearAuthOnUnauthorized();
    }
    throw new Error('401');
  }

  // 404 on cart endpoints — silently return empty data instead of crashing
  if (res.status === 404 && path.startsWith('/cart')) {
    return { success: false, data: [], message: 'Not found' };
  }

  let data;
  try {
    const text = await res.text();
    data = text ? JSON.parse(text) : {};
  } catch {
    // A proxy/host error page (HTML) instead of our JSON envelope — report the
    // status so a stale backend or gateway failure is visible, not cryptic.
    throw new Error(res.ok
      ? 'Invalid response from server'
      : `Server error (HTTP ${res.status}). Please try again in a moment.`);
  }

  if (!res.ok) {
    const err = new Error(data.message || 'Request failed');
    // Carry the machine-readable code through so callers can react to a specific
    // failure (e.g. a cart line that is no longer on the menu) without matching
    // on message text.
    err.code = data.code;
    err.data = data;
    err.status = res.status;
    throw err;
  }
  return data;
};

/**
 * A file rather than an envelope. The campaign report downloads as CSV, so it
 * cannot go through `request()`, which always parses JSON.
 */
const requestBlob = async (path) => {
  const res = await fetch(joinUrl(path), { headers: headers() });

  if (res.status === 401) {
    clearAuthOnUnauthorized();
    throw new Error('401');
  }

  if (!res.ok) throw new Error('The file could not be downloaded');

  return res.blob();
};

// ── AUTH ──────────────────────────────────────────────────────────
export const authAPI = {
  login:          (body)         => request('/auth/login',          { method: 'POST', body: JSON.stringify(body) }),
  // Google Identity Services posts its signed ID token here; the server verifies
  // it with Google and answers with the same { token, user } shape as login.
  googleLogin:    (body)         => request('/auth/google',         { method: 'POST', body: JSON.stringify(body) }),
  register:       (body)         => request('/auth/register',       { method: 'POST', body: JSON.stringify(body) }),
  // "Create Account" on the sign-in portal — stores a pending account and
  // alerts the owner, who must grant access before it can sign in.
  registerRequest:(body)         => request('/auth/register-request', { method: 'POST', body: JSON.stringify(body) }),
  // "Create Account" with email OTP: step 1 emails the code, step 2 verifies
  // it and forwards the request to the owner for approval.
  registerRequestOTP:       (body) => request('/auth/register-request/send-otp',   { method: 'POST', body: JSON.stringify(body) }),
  registerRequestVerifyOTP: (body) => request('/auth/register-request/verify-otp', { method: 'POST', body: JSON.stringify(body) }),
  sendOTP:        (email, name)  => request('/auth/send-otp',       { method: 'POST', body: JSON.stringify({ email, name }) }),
  verifyOTP:      (body)         => request('/auth/verify-otp',     { method: 'POST', body: JSON.stringify(body) }),
  // Two-step registration: step 1 emails the code, step 2 verifies and signs in
  sendRegisterOTP:   (body)      => request('/auth/send-otp',       { method: 'POST', body: JSON.stringify(body) }),
  verifyRegisterOTP: (body)      => request('/auth/verify-otp',     { method: 'POST', body: JSON.stringify(body) }),
  me:             ()             => request('/auth/me'),
  logout:         ()             => request('/auth/logout',         { method: 'POST' }),
  forgotPassword:    (email)         => request('/auth/forgot-password',     { method: 'POST', body: JSON.stringify({ email }) }),
  // OTP-based forgot password (used in Edit Profile)
  forgotPasswordOTP: (email)         => request('/auth/forgot-password-otp',  { method: 'POST', body: JSON.stringify({ email }) }),
  resetPasswordOTP:  (body)          => request('/auth/reset-password-otp',   { method: 'POST', body: JSON.stringify(body) }),
  // Two-step login (authenticator app TOTP)
  mfaVerify:         (body)          => request('/auth/mfa/verify',          { method: 'POST', body: JSON.stringify(body) }),
  mfaChallenge:      (body)          => request('/auth/mfa/challenge',       { method: 'POST', body: JSON.stringify(body) }),
  // `token` overrides the Authorization header during the forced-setup flow
  // (a short-lived mfa_setup token is not stored in localStorage).
  mfaSetup:          (token)         => request('/auth/mfa/setup',           {
    method: 'POST',
    body: JSON.stringify({}),
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  }),
  mfaSetupVerify:    (body, token)   => request('/auth/mfa/setup-verify',    {
    method: 'POST',
    body: JSON.stringify(body),
    ...(token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  }),
  mfaStatus:         ()              => request('/auth/mfa/status'),
  mfaDisable:        (body = {})     => request('/auth/mfa/disable',         { method: 'POST', body: JSON.stringify(body) }).then(persistToken),
};

// ── MENU ──────────────────────────────────────────────────────────
export const menuAPI = {
  getAll:             (params = '') => request(`/menu${params}`),
  getOne:             (id)         => request(`/menu/${id}`),
  create:             (body)       => request('/menu',              { method: 'POST',  body: JSON.stringify(body) }),
  update:             (id, body)   => request(`/menu/${id}`,        { method: 'PUT',   body: JSON.stringify(body) }),
  toggleAvailability: (id)         => request(`/menu/${id}/availability`, { method: 'PATCH' }),
  updateStock:        (id, stock)  => request(`/menu/${id}/stock`,  { method: 'PATCH', body: JSON.stringify({ stock }) }),
  delete:             (id)         => request(`/menu/${id}`,        { method: 'DELETE' }),
  // Multipart upload → Supabase Storage; resolves to { url, path }.
  uploadImage:        (file)       => {
    const body = new FormData();
    body.append('image', file);
    return request('/menu/upload-image', { method: 'POST', body });
  },
};

// ── INGREDIENTS ───────────────────────────────────────────────────
export const ingredientsAPI = {
  getAll:          (params = '') => request(`/ingredients${params}`),
  create:          (body)        => request('/ingredients',              { method: 'POST', body: JSON.stringify(body) }),
  update:          (id, body)    => request(`/ingredients/${id}`,        { method: 'PUT',  body: JSON.stringify(body) }),
  updateStock:     (id, stock)   => request(`/ingredients/${id}/stock`,  { method: 'PATCH', body: JSON.stringify({ stock }) }),
  delete:          (id)          => request(`/ingredients/${id}`,        { method: 'DELETE' }),
  reorderForecast: ()            => request('/ingredients/reorder-forecast'),
  exportCSV:       ()            => joinUrl('/ingredients/export'),
};

// ── ORDERS ────────────────────────────────────────────────────────
export const ordersAPI = {
  liveOrder:     (customerId)        => request(`/orders/live/${customerId}`),
  getAll:        (params = '')       => request(`/orders${params}`),
  getOne:        (id)                => request(`/orders/${id}`),
  create:        (body)              => request('/orders',               { method: 'POST',  body: JSON.stringify(body) }),
  // Table-QR ordering without an account (guest check-in)
  createGuest:   (body)              => request('/orders/guest',         { method: 'POST',  body: JSON.stringify(body) }),
  // Public tracker used by guest orders (no token required)
  track:         (id)                => request(`/orders/track/${id}`),
  // Customer self-service: cancels inside the 2-minute window. The response
  // carries restore_items so the UI can put the lines back in the cart.
  cancel:        (id, body = {})     => request(`/orders/${id}/cancel`,  { method: 'POST',  body: JSON.stringify(body) }),
  // `extra` carries the kitchen confirm step: { estimated_minutes, unavailable_item_ids }
  updateStatus:  (id, status, extra = null) => request(`/orders/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status, ...(extra && typeof extra === 'object' ? extra : {}) }),
  }),
  // Chef prep-time nudge while cooking — body: { delta: -10|10 } or { minutes }
  setEstimate:   (id, body)          => request(`/orders/${id}/estimate`, { method: 'PATCH', body: JSON.stringify(body) }),
  // After serving: send the itemised bill on WhatsApp with CASH / UPI ID / QR buttons
  generateBill:  (id)                => request(`/orders/${id}/bill`,     { method: 'POST' }),
  confirmOrder:  (id, action)        => request(`/orders/${id}/confirm`, { method: 'PATCH', body: JSON.stringify({ action }) }),
  rate:          (id, body)          => request(`/orders/${id}/rating`,  { method: 'PATCH', body: JSON.stringify(body) }),
  delete:        (id)                => request(`/orders/${id}`,         { method: 'DELETE' }),
  financials:    ()                  => request('/orders/financials'),
  history:       (customerId)        => request(`/orders/history/${customerId}`),
  waiterOrders: (waiterId, period) => request(`/orders/my-waiter-orders/${waiterId}?period=${period}`),
  chefOrders:    (chefId, period)    => request(`/orders/my-chef-orders/${chefId}?period=${period}`),
  getByCustomer: (customerId, params = '') => request(`/orders?customer_id=${customerId}${params}`),
};

// ── LEADS (public) ────────────────────────────────────────────────
// A booking's name / phone / email become a lead, and the lines it carries
// become the chatbot session's own note. Public on purpose: a table guest has
// no account. The route stores both and sends nothing — no WhatsApp message
// leaves the server for this call.
export const leadsAPI = {
  recordBooking: (body) => request('/leads/order-booking', {
    method: 'POST',
    body: JSON.stringify(body),
    // The order may render its success banner — or the guest may close the
    // tab — before this settles; keepalive lets the record finish anyway.
    keepalive: true,
  }),
};

// ── USERS / STAFF / CUSTOMERS ─────────────────────────────────────
export const usersAPI = {
  getAll:          (params = '') => request(`/users${params}`),
  getPending:      ()            => request('/users/pending'),
  decideApproval:  (id, body)    => request(`/users/${id}/approval`, { method: 'PATCH', body: JSON.stringify(body) }),
  getOne:          (id)          => request(`/users/${id}`),
  create:          (body)        => request('/users',              { method: 'POST',  body: JSON.stringify(body) }),
  update:          (id, body)    => request(`/users/${id}`,        { method: 'PUT',   body: JSON.stringify(body) }),
  updateMe:        (body)        => request('/users/me',           { method: 'PATCH', body: JSON.stringify(body) }),
  changeMyPassword:(body)        => request('/users/me/password',  { method: 'PATCH', body: JSON.stringify(body) }).then(persistToken),
  toggleStatus:    (id, is_active, disabled_reason) =>
    request(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ is_active, disabled_reason }) }),
  delete:          (id)          => request(`/users/${id}`,        { method: 'DELETE' }),
  changePassword:  (id, body)    => request(`/users/${id}/password`,  { method: 'PATCH', body: JSON.stringify(body) }).then(persistToken),
  getLoyalty:      (id)          => request(`/users/${id}/loyalty`),
  updateLoyalty:   (id, body)    => request(`/users/${id}/loyalty`,   { method: 'PATCH', body: JSON.stringify(body) }),
  getCustomers:    (params = '') => request(`/users?role=customer${params}`),
  addRewardCoupon: (id, body)    => request(`/users/${id}/reward-coupon`, { method: 'POST', body: JSON.stringify(body) }),
  useRewardCoupon: (id, code)    => request(`/users/${id}/use-coupon`,    { method: 'POST', body: JSON.stringify({ code }) }),
  resetMfa:        (id)          => request(`/users/${id}/mfa-reset`,    { method: 'POST', body: JSON.stringify({}) }),
};

// ── CART ──────────────────────────────────────────────────────────
export const cartAPI = {
  get:    ()                          => request('/cart'),
  add:    (menu_item_id, quantity = 1) => request('/cart/items',             { method: 'POST',   body: JSON.stringify({ menu_item_id, quantity }) }),
  update: (menuItemId, quantity)      => request(`/cart/items/${menuItemId}`, { method: 'PUT',    body: JSON.stringify({ quantity }) }),
  remove: (menuItemId)                => request(`/cart/items/${menuItemId}`, { method: 'DELETE' }),
  clear:  ()                          => request('/cart',                     { method: 'DELETE' }),
};

// ── CHECKOUT ──────────────────────────────────────────────────────
export const checkoutAPI = {
  validate: ()        => request('/checkout/validate', { method: 'POST' }),
  process:  (body)    => request('/checkout',          { method: 'POST', body: JSON.stringify(body) }),
  invoice:  (orderId) => request(`/checkout/invoice/${orderId}`),
};

// ── PAYMENTS ──────────────────────────────────────────────────────────
// The order row is created first; these calls then hand it to Razorpay. The
// amount is always read from the order server-side, never sent from here.
export const paymentsAPI = {
  create:  (orderId)     => request('/payments/create', { method: 'POST', body: JSON.stringify({ order_id: orderId }) }),
  verify:  (body)        => request('/payments/verify', { method: 'POST', body: JSON.stringify(body) }),
  status:  (orderId)     => request(`/payments/order/${orderId}`),
};

// ── RESERVATIONS ──────────────────────────────────────────────────
export const reservationsAPI = {
  getAll:       (params = '') => request(`/reservations${params}`),
  checkConflict: (table, date, time, excludeId = '') =>
    request(`/reservations/check-conflict?table_assigned=${encodeURIComponent(table)}&date=${encodeURIComponent(date)}&time=${encodeURIComponent(time)}&exclude_id=${excludeId}`),
  publicSearch: (name, phone, email) =>
    request(`/reservations/public/search?name=${encodeURIComponent(name || '')}&phone=${encodeURIComponent(phone || '')}&email=${encodeURIComponent(email || '')}`),
  getOne:       (id)         => request(`/reservations/${id}`),
  create:       (body)       => request('/reservations',              { method: 'POST',  body: JSON.stringify(body) }),
  update:       (id, body)   => request(`/reservations/${id}`,        { method: 'PUT',   body: JSON.stringify(body) }),
  patch:        (id, body)   => request(`/reservations/${id}`,        { method: 'PATCH', body: JSON.stringify(body) }),
  confirm:      (id, body)   => request(`/reservations/${id}/confirm`,{ method: 'PATCH', body: JSON.stringify(body) }),
  updateStatus: (id, status) => request(`/reservations/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  delete:       (id)         => request(`/reservations/${id}`,        { method: 'DELETE' }),
};

// ── TABLES ────────────────────────────────────────────────────────
export const tablesAPI = {
  getAll:              ()                       => request('/tables'),
  getAvailable:        ()                       => request('/tables/available'),
  getMyTables:         ()                       => request('/tables/my-tables'),
  getOne:              (id)                     => request(`/tables/${id}`),
  create:              (body)                   => request('/tables',                        { method: 'POST',  body: JSON.stringify(body) }),
  update:              (id, body)               => request(`/tables/${id}`,                  { method: 'PUT',   body: JSON.stringify(body) }),
  setStatus:           (id, status)             => request(`/tables/${id}/status`,           { method: 'PATCH', body: JSON.stringify({ status }) }),
  assignWaiter:       (id, waiter_id)         => request(`/tables/${id}/assign-waiter`,   { method: 'PATCH', body: JSON.stringify({ waiter_id }) }),
  assignBulk:          (assignments)            => request('/tables/assign-waiters-bulk',   { method: 'POST',  body: JSON.stringify({ assignments }) }),
  assignWaiterTables: (table_ids, waiter_id)  => request('/tables/assign-waiter-tables',  { method: 'PATCH', body: JSON.stringify({ table_ids, waiter_id }) }),
  // Table QR tokens — minted by staff, checked publicly by a scanning guest
  qrTokens:            ()                      => request('/tables/qr-tokens'),
  // addOrderId lets the WhatsApp "Add Items" link through while the table is
  // mid-order (it merges into that same bill); any other scan is refused.
  validateQrToken:     (token, addOrderId = '') => request(`/tables/qr/${encodeURIComponent(token)}${addOrderId ? `?add_order_id=${encodeURIComponent(addOrderId)}` : ''}`),
  // Plain /?table=N visits: does this table already have an open, unpaid bill?
  occupancy:           (table, addOrderId = '') => request(`/tables/occupancy/${encodeURIComponent(table)}${addOrderId ? `?add_order_id=${encodeURIComponent(addOrderId)}` : ''}`),
  mintQrToken:         (id, body = {})         => request(`/tables/${id}/qr-token`,           { method: 'POST',   body: JSON.stringify(body) }),
  revokeQrToken:       (id)                    => request(`/tables/${id}/qr-token`,           { method: 'DELETE' }),
  delete:              (id)                     => request(`/tables/${id}`,                  { method: 'DELETE' }),
};

// ── SHIFTS ────────────────────────────────────────────────────────
export const shiftsAPI = {
  getAll:      (params = '') => request(`/shifts${params}`),
  getActive:   ()            => request('/shifts/active'),
  getMyActive: ()            => request('/shifts/my-active'),
  checkIn:     (notes = '')  => request('/shifts/checkin',        { method: 'POST',  body: JSON.stringify({ notes }) }),
  checkOut:    (id, notes='')=> request(`/shifts/${id}/checkout`, { method: 'PATCH', body: JSON.stringify({ notes }) }),
  create:      (body)        => request('/shifts',                 { method: 'POST',  body: JSON.stringify(body) }),
  delete:      (id)          => request(`/shifts/${id}`,           { method: 'DELETE' }),
};

// ── ANNOUNCEMENTS ─────────────────────────────────────────────────
export const announcementsAPI = {
  getAll:     ()         => request('/announcements'),
  getPublic:  ()         => request('/announcements'),
  getAllAdmin: ()         => request('/announcements/all'),
  create:     (body)     => request('/announcements',       { method: 'POST',   body: JSON.stringify(body) }),
  update:     (id, body) => request(`/announcements/${id}`, { method: 'PUT',    body: JSON.stringify(body) }),
  delete:     (id)       => request(`/announcements/${id}`, { method: 'DELETE' }),
};

// ── FEEDBACK ──────────────────────────────────────────────────────
export const feedbackAPI = {
  getAll:      (params = '') => request(`/feedback${params}`),
  create:      (body)        => request('/feedback',               { method: 'POST',  body: JSON.stringify(body) }),
  markRead:    (id)          => request(`/feedback/${id}/read`,    { method: 'PATCH' }),
  markAllRead: ()            => request('/feedback/mark-all-read', { method: 'PATCH' }),
  reply:       (id, reply_message, replied_by) => request(`/feedback/${id}/reply`, { method: 'POST', body: JSON.stringify({ reply_message, replied_by }) }),
  delete:      (id)          => request(`/feedback/${id}`,         { method: 'DELETE' }),
};

// ── CONTACT ───────────────────────────────────────────────────────
export const contactAPI = {
  send:      (body)          => request('/contact',                 { method: 'POST',   body: JSON.stringify(body) }),
  getAll:    (params = '')   => request(`/contact${params}`),
  setStatus: (id, status)    => request(`/contact/${id}/status`,     { method: 'PATCH',  body: JSON.stringify({ status }) }),
  delete:    (id)            => request(`/contact/${id}`,            { method: 'DELETE' }),
};

// ── NOTIFICATIONS ─────────────────────────────────────────────────
export const notificationsAPI = {
  getAll:      ()   => request('/notifications'),
  markRead:    (id) => request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllRead: ()   => request('/notifications/read-all',   { method: 'PATCH' }),
  clearAll:    ()   => request('/notifications',            { method: 'DELETE' }),
  delete:      (id) => request(`/notifications/${id}`,      { method: 'DELETE' }),
};

// ── CATERING ──────────────────────────────────────────────────────
// Single export — includes both admin ops and the 1-day reminder trigger
export const cateringAPI = {
  getAll:        ()          => request('/catering'),
  getOne:        (id)        => request(`/catering/${id}`),
  create:        (body)      => request('/catering',         { method: 'POST',  body: JSON.stringify(body) }),
  update:        (id, body)  => request(`/catering/${id}`,   { method: 'PUT',   body: JSON.stringify(body) }),
  delete:        (id)        => request(`/catering/${id}`,   { method: 'DELETE' }),
  updateStatus:  (id, status) => request(`/catering/${id}/status`,           { method: 'PATCH', body: JSON.stringify({ status }) }),
  sendQuotation: (id, body)   => request(`/catering/${id}/send-quotation`,   { method: 'PATCH', body: JSON.stringify(body) }),
  // Sends notifications + emails to owner/manager/customer for events happening tomorrow
  sendReminders: ()           => request('/catering/send-reminders'),
};

// ── GIFT CARDS ────────────────────────────────────────────────────
export const giftCardsAPI = {
  getAll:    ()      => request('/gift-cards'),
  myCards:   ()      => request('/gift-cards/my'),
  sentCards: ()      => request('/gift-cards/sent'),
  validate:  (code)  => request(`/gift-cards/validate/${code}`),
  purchase:  (body)  => request('/gift-cards',        { method: 'POST', body: JSON.stringify(body) }),
  // body: { code, amount_to_use? (partial use — balance carries over), order_id? }
  redeem:    (body)  => request('/gift-cards/redeem', { method: 'POST', body: JSON.stringify(body) }),
  getOne:    (id)    => request(`/gift-cards/${id}`),
};

// ── ADDRESSES ─────────────────────────────────────────────────────
export const addressesAPI = {
  getAll:     ()           => request('/addresses'),
  create:     (body)       => request('/addresses',               { method: 'POST',  body: JSON.stringify(body) }),
  setDefault: (id)         => request(`/addresses/${id}/default`, { method: 'PATCH' }),
  update:     (id, body)   => request(`/addresses/${id}`,         { method: 'PUT',   body: JSON.stringify(body) }),
  delete:     (id)         => request(`/addresses/${id}`,         { method: 'DELETE' }),
};

// ── LOYALTY ───────────────────────────────────────────────────────
export const loyaltyAPI = {
  get:                 (userId) => request(`/loyalty/${userId}`),
  getTransactions:     (userId) => request(`/loyalty/${userId}`),
  transactions:        (userId) => request(`/loyalty/${userId}/transactions`),
  getUserTransactions: (userId) => request(`/loyalty/${userId}/transactions`),
  earn:                (body)   => request('/loyalty/earn',     { method: 'POST', body: JSON.stringify(body) }),
  redeem:              (body)   => request('/loyalty/redeem',   { method: 'POST', body: JSON.stringify(body) }),
  referral:            (body)   => request('/loyalty/referral', { method: 'POST', body: JSON.stringify(body) }),
  rules:               ()       => request('/loyalty/rules'),
  // Server-priced reward wallet: lifetime spend, active/used coupons, recent spend.
  rewards:             ()       => request('/loyalty/rewards'),
};

// ── LEAVES ────────────────────────────────────────────────────────
export const leavesAPI = {
  getAll:       (params = '') => request(`/leaves${params}`),
  apply:        (body)        => request('/leaves',               { method: 'POST',  body: JSON.stringify(body) }),
  updateStatus: (id, body)    => request(`/leaves/${id}/status`,  { method: 'PATCH', body: JSON.stringify(body) }),
  delete:       (id)          => request(`/leaves/${id}`,         { method: 'DELETE' }),
};

// ── BUDGET ────────────────────────────────────────────────────────
export const budgetAPI = {
  getAll:      (params = '') => request(`/budget${params}`),
  getSummary:  (params = '') => request(`/budget/summary${params}`),
  create:      (body)        => request('/budget',        { method: 'POST',   body: JSON.stringify(body) }),
  update:      (id, body)    => request(`/budget/${id}`,  { method: 'PUT',    body: JSON.stringify(body) }),
  delete:      (id)          => request(`/budget/${id}`,  { method: 'DELETE' }),
  bulkImport:  (rows)        => request('/budget/bulk',   { method: 'POST',   body: JSON.stringify({ rows }) }),
};

// ── WASTE LOGS ────────────────────────────────────────────────────
export const wasteAPI = {
  getAll: (params = '') => request(`/waste${params}`),
  create: (body)        => request('/waste',       { method: 'POST',   body: JSON.stringify(body) }),
  delete: (id)          => request(`/waste/${id}`, { method: 'DELETE' }),
};

// ── DELIVERIES ────────────────────────────────────────────────────
export const deliveryAPI = {
  getAll:       (params = '') => request(`/deliveries${params}`),
  getAvailable: ()            => request('/deliveries/available'),
  getMyActive:    ()            => request('/deliveries/my-active'),
  getStats:       ()            => request('/deliveries/stats'),
  getCompleted:   ()            => request('/deliveries/completed'),
  getMySkipped:   ()            => request('/deliveries/my-skipped'),
  getLiveLocations: ()          => request('/deliveries/live-locations'),
  updateLocation: (id, lat, lng, address) => request(`/deliveries/${id}/location`, { method: 'PATCH', body: JSON.stringify({ lat, lng, address }) }),
  getById:      (id)          => request(`/deliveries/${id}`),
  accept:       (id)          => request(`/deliveries/${id}/accept`,   { method: 'POST',  body: '{}' }),
  skip:         (id, reason)  => request(`/deliveries/${id}/skip`,     { method: 'POST',  body: JSON.stringify(reason ? { reason } : {}) }),
  reject:       (id)          => request(`/deliveries/${id}/skip`,     { method: 'POST',  body: '{}' }),
  dispatch:     (id)          => request(`/deliveries/${id}/dispatch`, { method: 'PATCH', body: '{}' }),
  // Counter handover OTP — staff (waiter/manager/owner) read the code and share it with the rider.
  pickupOtp:          (id) => request(`/deliveries/${id}/pickup-otp`),
  regeneratePickupOtp:(id) => request(`/deliveries/${id}/pickup-otp/regenerate`, { method: 'POST', body: '{}' }),
  geocode:      (q)           => request(`/deliveries/geocode?q=${encodeURIComponent(q)}`),
  reverseGeocode: (lat, lng)  => request(`/deliveries/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`),
  updateStatus: (id, status, location = '', extra = {}) =>
    request(`/deliveries/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status, current_location: location, ...extra }) }),
  assign: (id, driver_id) =>
    request(`/deliveries/${id}/assign`, { method: 'PATCH', body: JSON.stringify({ driver_id }) }),
  create: (body) => request('/deliveries', { method: 'POST', body: JSON.stringify(body) }),
};


// ── DASHBOARD (Command Hub) ───────────────────────────────────────────────
export const dashboardAPI = {
  // Main command-hub endpoint: period = day|week|month|year|custom
  // Optionally: from=YYYY-MM-DD&to=YYYY-MM-DD for custom, calendar_date=YYYY-MM-DD
  commandHub:       (params = '') => request(`/dashboard/command-hub${params}`),
  overview:         ()            => request('/dashboard/overview'),
  financials:       ()            => request('/dashboard/financials'),
  revenue:          (period)      => request(`/dashboard/revenue?period=${period}`),
  topItems:         ()            => request('/dashboard/top-items'),
  staffPerformance: ()            => request('/dashboard/staff-performance'),
  inventoryAlerts:  ()            => request('/dashboard/inventory-alerts'),
};

// ── NORMALIZE HELPERS ─────────────────────────────────────────────
const normalizeOrderItem = (item) => ({
  _id:          item._id || item.id,
  menu_item_id: item.menu_item_id?._id || item.menu_item_id,
  name:         item.name || item.menu_item_id?.name || 'Unknown Item',
  category:     item.category || item.menu_item_id?.category || '',
  image_url:    item.image_url || item.menu_item_id?.image_url || '',
  quantity:     item.quantity,
  // Units that arrived via a later add-on (WhatsApp "Add Items")
  added_quantity: Number(item.added_quantity) || 0,
  unit_price:   item.unit_price,
  price:        item.price || item.unit_price,
});

export const normalizeOrder = (order) => ({
  id:                        order._id,
  _id:                       order._id,
  order_number:              order.order_number,
  items:                     (order.items || []).map(normalizeOrderItem),
  // Lines the kitchen took off as not available (kept on the order as history)
  removed_items:             Array.isArray(order.removed_items) ? order.removed_items : [],
  // Cancellation audit — who called the order off, why and when
  cancelled_at:              order.cancelled_at || null,
  cancelled_by:              order.cancelled_by || '',
  cancel_reason:             order.cancel_reason || '',
  total:                     order.total,
  table:                     order.table_number,
  table_number:              order.table_number,
  order_type:                order.order_type || 'dine_in',
  waiter:                   order.waiter_id?.name || order.waiter_id || '',
  waiter_id:                order.waiter_id,
  chef:                      order.chef_id?.name || order.chef_id || '',
  chef_id:                   order.chef_id,
  // Track who served/dispatched — set on 'served' (dine-in) and 'dispatched' (pickup/delivery)
  served_by:                 order.served_by || null,
  customerName:              order.customer_id?.name || 'Walk-in Guest',
  // Guest contact captured by the checkout contact form (used by the order detail card)
  customer_name:             order.customer_name || order.customer_id?.name || '',
  customer_phone:            order.customer_phone || order.customer_id?.phone || '',
  customer_email:            order.customer_email || order.customer_id?.email || '',
  status:                    order.status,
  spiceness:                 order.spiceness || 'medium',
  timestamp:                 order.created_at,
  created_at:                order.created_at,
  updated_at:                order.updated_at || order.created_at,
  cooking_started_at:        order.cooking_started_at,
  cooking_completed_at:      order.cooking_completed_at,
  cooking_duration_minutes:  order.cooking_duration_minutes,
  estimated_cooking_minutes: order.estimated_cooking_minutes || 20,
  served_at:                 order.served_at,
  paid_at:                   order.paid_at,
  bill_sent_at:              order.bill_sent_at || null,
  rating:                    order.rating || 0,
  feedback:                  order.feedback || '',
  // Money breakdown for the order detail card
  subtotal:                  order.subtotal || 0,
  coupon_discount:           order.coupon_discount || 0,
  gift_card_discount:        order.gift_card_discount || 0,
  tier_discount:             order.tier_discount || 0,
  delivery_fee:              order.delivery_fee || 0,
  // Delivery / pickup customer requirements
  delivery_address:          order.delivery_address || '',
  delivery_notes:            order.delivery_notes   || '',
  knock_bell:                order.knock_bell,
  pickup_extra_items:        order.pickup_extra_items || '',
  // Free-text kitchen request typed by the customer (or the waiter at the POS)
  special_instructions:      order.special_instructions || '',
  // Delivery record (attached by orders list route for delivery/pickup/takeaway orders)
  delivery:                  order.delivery || null,
  isNew:                     false,
});

export const normalizeIngredient = (ing) => ({
  id:          ing._id,
  _id:         ing._id,
  name:        ing.name,
  unit:        ing.unit,
  stock:       ing.stock,
  minStock:    ing.min_stock,
  min_stock:   ing.min_stock,
  unitCost:    ing.unit_cost,
  unit_cost:   ing.unit_cost,
  category:    ing.category || 'other',
  date_added:  ing.date_added,
  needsReorder: ing.stock < ing.min_stock,
});

// ── SHIFTS extended helpers ───────────────────────────────────────
export const shiftsAPI_ext = {
  checkin:       () => request('/shifts/checkin',       { method: 'POST', body: '{}' }),
  checkout:      () => request('/shifts/checkout',      { method: 'POST', body: '{}' }),
  checkinStatus: () => request('/shifts/checkin-status'),
};

// ── DELIVERY PRICING ──────────────────────────────────────────────
export const deliveryPricingAPI = {
  /**
   * Calculate delivery fee for a given destination + cart value.
   * @param {string|{lat:number,lng:number}} destination  Address or coordinates
   * @param {number} orderValue  Current cart subtotal (₹)
   * @returns Promise<{distance, distanceKm, duration, deliveryFee, freeDelivery, breakdown}>
   */
  calculate: (destination, orderValue = 0) =>
    request('/delivery-pricing/calculate', {
      method: 'POST',
      // Geocoding can take a few seconds on a cold address; fail fast enough
      // that the cart can show its retryable error instead of spinning forever.
      timeout: 20000,
      body: JSON.stringify({ destination, orderValue }),
    }),

  /** Get current pricing config (base_price, per_km_rate, etc.) */
  getConfig: () => request('/delivery-pricing/config'),

  /** Update pricing config — owner/manager only */
  updateConfig: (body) =>
    request('/delivery-pricing/config', { method: 'PUT', body: JSON.stringify(body) }),
};

// ── WHATSAPP AUTOMATION ───────────────────────────────────────────
// Owner/manager only. The Meta webhook is server-side; nothing here calls Meta
// directly — a send the server could not deliver comes back as `delivered:false`
// with `error` set instead of throwing.
const WA = '/whatsapp-automation';
const waPost = (path, body) => request(`${WA}${path}`, { method: 'POST', body: JSON.stringify(body || {}) });
const waPut  = (path, body) => request(`${WA}${path}`, { method: 'PUT',  body: JSON.stringify(body || {}) });
const waPatch = (path, body) => request(`${WA}${path}`, { method: 'PATCH', body: JSON.stringify(body || {}) });
const waDel  = (path) => request(`${WA}${path}`, { method: 'DELETE' });

export const whatsappAutomationAPI = {
  overview:        () => request(`${WA}/overview`),

  // Connection
  //
  // `connect` is the only writer of credentials: it proves each field against
  // Meta and stores nothing unless every check passes. It resolves with
  // `{ ok, summary, checks, account }` whether or not the checks passed — a
  // failed verdict also arrives as a thrown error (code `CHECKS_FAILED` or
  // `INVALID_INPUT`) carrying `checks`/`errors` in `err.data`.
  connection:      () => request(`${WA}/connection`),
  connect:         (body) => waPost('/account/connect', body),
  getAccount:      () => request(`${WA}/account`),
  updateAccount:   (body) => waPut('/account', body),
  verifyAccount:   () => waPost('/account/verify'),
  disconnect:      () => waPost('/account/disconnect'),
  rotateVerifyToken: () => waPost('/verify-token/rotate'),
  subscribe:       () => waPost('/account/subscribe'),
  status:          () => request(`${WA}/status`),
  check:           () => waPost('/check'),
  // Repeats Meta's handshake from the server and reports what came back, so a
  // failed "couldn't be validated" has a cause instead of a guess.
  checkWebhook:    () => waPost('/check/webhook'),

  // Business profile
  getProfile:      () => request(`${WA}/profile`),
  updateProfile:   (body) => waPut('/profile', body),

  // Assistant settings
  getSettings:     () => request(`${WA}/settings`),
  updateSettings:  (body) => waPut('/settings', body),
  getAi:           () => request(`${WA}/ai`),
  testAi:          (question) => waPost('/ai/test', { question }),

  // Templates
  //
  // Meta is the source of truth: `list(true)` forces the round trip behind the
  // Refresh button, while a plain read answers from the cache for a minute.
  // A refused draft carries `errors` (one line per field) in `err.data`; a
  // refusal from Meta carries Meta's own sentence in `err.message`.
  templates: {
    list:   (refresh = false) => request(`${WA}/templates${refresh ? '?refresh=1' : ''}`),
    get:    (id) => request(`${WA}/templates/${id}`),
    create: (body) => waPost('/templates', body),
    // Name and language are fixed at Meta, so an edit sends content only.
    update: (id, body) => waPatch(`/templates/${id}`, body),
    // Leaves a local tombstone; campaigns still point at it.
    remove: (id) => waDel(`/templates/${id}`),
    analytics: (id, days = 30) => request(`${WA}/templates/${id}/analytics?days=${days}`),
    // Delivered count and spend for every template, in one read per ten.
    performance: (days = 30) => request(`${WA}/templates/performance?days=${days}`),
    // Turns Meta's per-template insights on for the whole account. One-way.
    insights: () => waPost('/templates/insights'),
    media:  (id) => request(`${WA}/templates/${id}/media`),
    // A header sample goes to our own bucket first; Meta receives a copy only
    // when the template is submitted. The browser owns the multipart boundary.
    uploadMedia: (file, name) => {
      const form = new FormData();
      form.append('file', file, file.name);
      if (name?.trim()) form.append('name', name.trim());
      return request(`${WA}/templates/media`, { method: 'POST', body: form });
    },
  },

  // Campaigns
  //
  // The AOTMS module's contract: one audience — a list of numbers or the
  // contacts carrying tags — per-token bindings, and a lifecycle of
  // start/pause/resume/cancel. `start` answers once the audience is queued; the
  // Graph calls happen in the server's runner afterwards, and `get` is what the
  // progress view polls.
  campaigns: {
    options:  () => request(`${WA}/campaigns/options`),
    audience: (tags = []) => request(
      `${WA}/campaigns/audience${tags.length ? `?tags=${encodeURIComponent(tags.join(','))}` : ''}`,
    ),
    list:     (status = '') => request(`${WA}/campaigns${status ? `?status=${encodeURIComponent(status)}` : ''}`),
    get:      (id, cursor = '') => request(`${WA}/campaigns/${id}${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`),
    create:   (body) => waPost('/campaigns', body),
    update:   (id, body) => waPatch(`/campaigns/${id}`, body),
    remove:   (id) => waDel(`/campaigns/${id}`),
    addRecipients:   (id, recipients) => waPost(`/campaigns/${id}/recipients`, { recipients }),
    removeRecipient: (id, recipientId) => waDel(`/campaigns/${id}/recipients/${recipientId}`),
    start:    (id) => waPost(`/campaigns/${id}/start`),
    pause:    (id) => waPost(`/campaigns/${id}/pause`),
    resume:   (id) => waPost(`/campaigns/${id}/resume`),
    cancel:   (id) => waPost(`/campaigns/${id}/cancel`),
    test:     (id, to) => waPost(`/campaigns/${id}/test`, { to }),
    // The report the PRD asks for, in the shape a spreadsheet opens.
    recipientsCsv: (id) => requestBlob(`${WA}/campaigns/${id}/recipients.csv`),
  },

  // Chat bots
  //
  // `flow` is the whole authored bot — cards, rules and its settings — saved in
  // one document. The keyword rows under it are the shape the module shipped
  // with: they are read once to seed the first draft, and answer only until
  // that draft is saved.
  bots: {
    list:   () => request(`${WA}/bots`),
    create: (body) => waPost('/bots', body),
    update: (id, body) => waPut(`/bots/${id}`, body),
    remove: (id) => waDel(`/bots/${id}`),
    flow:   () => request(`${WA}/bots/flow`),
    saveFlow: (flow) => waPut('/bots/flow', { flow }),
    // Card pictures and files live in their own public bucket: Meta fetches the
    // link when it delivers the card, so it cannot be private.
    media: {
      list:   () => request(`${WA}/bots/flow/media`),
      upload: (file) => {
        const form = new FormData();
        form.append('file', file, file.name);
        return request(`${WA}/bots/flow/media`, { method: 'POST', body: form });
      },
      // A key contains slashes, so it rides as a query parameter.
      remove: (path) => waDel(`/bots/flow/media?path=${encodeURIComponent(path)}`),
    },
  },

  // AI assistant
  //
  // One assistant per number, and the number is the account. `state` is the
  // whole screen in one read; every write answers with that same shape, so a
  // save never leaves a stale panel behind. `ask` answers from the indexed
  // material without sending anything to a customer.
  //
  // Indexing here is synchronous: a source is READY or FAILED before the
  // response returns, so the screen does not poll for it.
  ai: {
    state:      () => request(`${WA}/ai`),
    // Name, description, instructions, reply ceiling and escalation words in
    // one body — a partial send would make "unchanged" and "cleared" alike.
    save:       (body) => waPut('/ai/assistant', body),
    activate:   () => waPost('/ai/assistant/activate'),
    deactivate: () => waPost('/ai/assistant/deactivate'),
    replyMode:  (body) => waPut('/ai/reply-mode', body),
    note:       (body) => waPost('/ai/sources/text', body),
    // The browser owns the multipart boundary; the file is the only field.
    upload: (file) => {
      const form = new FormData();
      form.append('file', file, file.name);
      return request(`${WA}/ai/sources/file`, { method: 'POST', body: form });
    },
    // A new version of one file; the older row answers until this one is READY.
    replace: (id, file) => {
      const form = new FormData();
      form.append('file', file, file.name);
      return request(`${WA}/ai/sources/${id}/file`, { method: 'PUT', body: form });
    },
    remove:     (id) => waDel(`/ai/sources/${id}`),
    retry:      (id) => waPost(`/ai/sources/${id}/retry`),
    download:   (id) => request(`${WA}/ai/sources/${id}/download`),
    ask:        (question) => waPost('/ai/ask', { question }),
    // `kind`/`status` filters and the `cursor` are the endpoint's own paging.
    runs:       (query = '') => request(`${WA}/ai/runs${query ? `?${query}` : ''}`),
  },

  // Contacts
  contacts: {
    list:   (search = '') => request(`${WA}/contacts${search ? `?search=${encodeURIComponent(search)}` : ''}`),
    create: (body) => waPost('/contacts', body),
    update: (id, body) => waPut(`/contacts/${id}`, body),
    remove: (id) => waDel(`/contacts/${id}`),
    // The sheet upload: one request, one report — not a loop of creates.
    import: (contacts) => waPost('/contacts/import', { contacts }),
  },

  // Inbox
  inbox: {
    // One page of conversations, newest activity first. `before` walks back in
    // time, so a busy account is never silently truncated at a fixed cap.
    list: (options = {}) => {
      const { status = '', limit = 50, before = '' } = typeof options === 'string' ? { status: options } : options;
      const params = new URLSearchParams();
      if (status) params.set('status', status);
      if (before) params.set('before', before);
      if (limit) params.set('limit', String(limit));
      const query = params.toString();
      return request(`${WA}/inbox${query ? `?${query}` : ''}`);
    },
    // One page of a thread. `before` walks back in time (a created_at cursor),
    // so history is never silently truncated the way a fixed cap would.
    get:      (id, before = '') => request(`${WA}/inbox/${id}${before ? `?before=${encodeURIComponent(before)}` : ''}`),
    reply:    (id, text, quotedId = '') => waPost(`/inbox/${id}/reply`, { text, quoted_id: quotedId || undefined }),
    // A file leaves as multipart so the browser owns the boundary; whatever is
    // typed becomes the caption WhatsApp shows underneath it.
    sendMedia: (id, file, caption = '', quotedId = '') => {
      const form = new FormData();
      // Fields first: a server that streams the upload needs them before the
      // file arrives, and memory storage keeps the order harmless.
      if (quotedId) form.append('quoted_id', quotedId);
      form.append('file', file, file.name);
      if (caption.trim()) form.append('caption', caption.trim());
      return request(`${WA}/inbox/${id}/media`, { method: 'POST', body: form });
    },
    // A note is internal: it lands in the thread and never reaches Meta.
    note:     (id, text, quotedId = '') => waPost(`/inbox/${id}/notes`, { text, quoted_id: quotedId || undefined }),
    // A note can be corrected or withdrawn by its author; neither reaches the
    // customer, because a note never left this database.
    updateNote: (id, noteId, text) => waPatch(`/inbox/${id}/notes/${noteId}`, { text }),
    removeNote: (id, noteId) => waDel(`/inbox/${id}/notes/${noteId}`),
    // The only thing that can reopen a closed 24-hour window. A link button
    // whose address ends in a variable opens the address typed for it.
    sendTemplate: (id, templateId, variables = [], buttonUrls = {}) => waPost(`/inbox/${id}/templates`, { template_id: templateId, variables, button_urls: buttonUrls }),
    // An operator's own reaction, addressed to Meta by the wamid of the message
    // being reacted to; an empty emoji takes it back.
    react:    (id, messageId, emoji) => waPost(`/inbox/${id}/react`, { message_id: messageId, emoji }),
    aiReply:  (id) => waPost(`/inbox/${id}/ai-reply`),
    markRead: (id) => waPost(`/inbox/${id}/read`),
    // One attachment, opened in the thread. The answer carries a signed URL that
    // lives for minutes, so it is never cached by the caller.
    media:    (messageId) => request(`${WA}/inbox/messages/${messageId}/media`),
    // "typing…" in the customer's chat; throttled by the caller.
    typing:   (id) => waPost(`/inbox/${id}/typing`),
    update:   (id, body) => waPatch(`/inbox/${id}`, body),
  },

  analytics: (days = 30) => request(`${WA}/analytics?days=${days}`),

  /**
   * The live change feed for the inbox.
   *
   * EventSource cannot send an Authorization header, so the token travels in the
   * query string for this one endpoint. `null` means there is no token to send,
   * which is the caller's cue not to open a stream at all.
   */
  inboxStream: () => {
    const token = getToken();
    if (!token) return null;
    return `${joinUrl('whatsapp-automation/inbox/stream')}?token=${encodeURIComponent(token)}`;
  },

  // Team & permissions
  team: {
    list:       () => request(`${WA}/team`),
    candidates: () => request(`${WA}/team/candidates`),
    add:        (body) => waPost('/team', body),
    updateRole: (id, role) => waPut(`/team/${id}`, { role }),
    remove:     (id) => waDel(`/team/${id}`),
  },
};

// ── REVIEW MANAGEMENT (public feedback page + owner dashboard) ────
// Query strings are built from defined values only so an empty filter never
// turns into `?rating=` and filters the list to nothing.
const rmQuery = (params = {}) => {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null) return;
    const text = String(value).trim();
    if (text) qs.set(key, text);
  });
  const query = qs.toString();
  return query ? `?${query}` : '';
};

export const reviewManagementAPI = {
  publicSummary: () => request('/review-management/public/summary'),
  publicRequest: (token) => request(`/review-management/public/request/${encodeURIComponent(token)}`),
  submitFeedback: (body) => request('/review-management/public/submit', { method: 'POST', body: JSON.stringify(body) }),
  stats: () => request('/review-management/stats'),
  reviews: (params = {}) => request(`/review-management/reviews${rmQuery(params)}`),
  automation: (params = {}) => request(`/review-management/automation${rmQuery(params)}`),
  staff: () => request('/review-management/staff'),
  setStatus: (id, feedback_status) => request(`/review-management/reviews/${id}/status`, {
    method: 'PATCH', body: JSON.stringify({ feedback_status }),
  }),
  assign: (id, staff_id) => request(`/review-management/reviews/${id}/assign`, {
    method: 'PATCH', body: JSON.stringify({ staff_id }),
  }),
  notes: (id, internal_notes) => request(`/review-management/reviews/${id}/notes`, {
    method: 'PATCH', body: JSON.stringify({ internal_notes }),
  }),
  resolution: (id, resolution_status, resolution_notes) => request(`/review-management/reviews/${id}/resolution`, {
    method: 'PATCH', body: JSON.stringify({ resolution_status, resolution_notes }),
  }),
  approvePublic: (id, approved) => request(`/review-management/reviews/${id}/public`, {
    method: 'PATCH', body: JSON.stringify({ approved }),
  }),
  retryRequest: (id) => request(`/review-management/requests/${id}/retry`, { method: 'POST' }),
  exportBlob: (params = {}) => requestBlob(`/review-management/export${rmQuery(params)}`),
};