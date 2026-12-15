// Landing-page ordering preferences. A guest picks Dine-in / Take away / Delivery
// (plus a table or a payment method) once when entering the menu; the Cart reads
// the same values so the choice made up front is already applied at checkout.

const MODE_KEY    = 'bb_order_mode';      // 'dinein' | 'pickup' | 'delivery'
const PAYMENT_KEY = 'bb_payment_method';  // 'cash' | 'card' | 'upi'
const TABLE_KEY   = 'bb_landing_table';   // e.g. 'Table 4'

const PAYMENTS = ['cash', 'card', 'upi'];

export const ORDER_MODE_LABELS = {
  dinein: 'Dine-in',
  pickup: 'Take away',
  delivery: 'Delivery',
};

export const PAYMENT_LABELS = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
};

const safeGet = (key) => { try { return localStorage.getItem(key); } catch { return null; } };
const safeSet = (key, value) => { try { localStorage.setItem(key, value); } catch {} };
const safeRemove = (key) => { try { localStorage.removeItem(key); } catch {} };

export const normalizeOrderMode = (value) => {
  const v = String(value || '').trim().toLowerCase();
  if (v === 'dinein' || v === 'dine-in' || v === 'dine_in') return 'dinein';
  if (v === 'pickup' || v === 'takeaway' || v === 'take-away' || v === 'take_away') return 'pickup';
  if (v === 'delivery') return 'delivery';
  return '';
};

export const normalizePaymentMethod = (value) => {
  const v = String(value || '').trim().toLowerCase();
  return PAYMENTS.includes(v) ? v : '';
};

export const getSavedOrderMode = () => normalizeOrderMode(safeGet(MODE_KEY));
export const getSavedPaymentMethod = () => normalizePaymentMethod(safeGet(PAYMENT_KEY));
export const getSavedLandingTable = () => String(safeGet(TABLE_KEY) || '').trim();

export const setSavedOrderMode = (mode) => {
  const next = normalizeOrderMode(mode);
  if (!next) { safeRemove(MODE_KEY); return ''; }
  safeSet(MODE_KEY, next);
  window.dispatchEvent(new CustomEvent('bb_order_mode_change', { detail: next }));
  return next;
};

export const setSavedPaymentMethod = (method) => {
  const next = normalizePaymentMethod(method);
  if (!next) { safeRemove(PAYMENT_KEY); return ''; }
  safeSet(PAYMENT_KEY, next);
  return next;
};

export const setSavedLandingTable = (table) => {
  const next = String(table || '').trim();
  if (!next) { safeRemove(TABLE_KEY); return ''; }
  safeSet(TABLE_KEY, next);
  return next;
};

export const readOrderSetup = () => ({
  mode: getSavedOrderMode(),
  payment: getSavedPaymentMethod(),
  table: getSavedLandingTable(),
});

// True once a usable setup exists: a table mode, or take away / delivery with
// a payment method already chosen.
export const hasOrderSetup = () => {
  const mode = getSavedOrderMode();
  if (!mode) return false;
  if (mode === 'dinein') return true;
  return !!getSavedPaymentMethod();
};
