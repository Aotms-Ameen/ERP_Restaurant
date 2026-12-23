// Restaurant pickup details and delivery-request timing shared by the rider
// endpoints. Coordinates default to the same anchor the delivery pricing
// service uses (Trenset Mall, Benz Circle, Vijayawada) so both agree.

const parseCoord = (value, fallback) => {
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
};

const restaurant = {
  name: String(process.env.RESTAURANT_NAME || process.env.BILL_RESTAURANT_NAME || 'AOTMS ERP').trim(),
  address: String(process.env.RESTAURANT_ADDRESS || '2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada').trim(),
  phone: String(process.env.RESTAURANT_PHONE || '').trim(),
  lat: parseCoord(process.env.RESTAURANT_LAT, 16.5077),
  lng: parseCoord(process.env.RESTAURANT_LNG, 80.6356),
};

// Dine-in ordered from the website (no table QR) is accepted only when the
// customer's device location is within this radius of the restaurant.
const DINE_IN_RADIUS_KM = (() => {
  const num = Number(process.env.DINE_IN_RADIUS_KM);
  return Number.isFinite(num) && num > 0 ? num : 0.25;
})();

// How long a delivery request stays open to riders before it auto-expires.
const REQUEST_TTL_SECONDS = (() => {
  const num = Number(process.env.DELIVERY_REQUEST_TTL_SECONDS);
  return Number.isFinite(num) && num > 0 ? Math.round(num) : 180;
})();

// Deadline for a request that opens now (or from an explicit base time).
const requestExpiry = (from = new Date()) => new Date(from.getTime() + REQUEST_TTL_SECONDS * 1000);

// Straight-line distance between two coordinate pairs in kilometres.
const haversineKm = (lat1, lng1, lat2, lng2) => {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180)
    * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};

// One decimal place, rounded the same way everywhere distances are returned.
const round1 = (value) => Math.round(Number(value) * 10) / 10;

// Payment summary carried on every rider request card.
const paymentSummary = (order) => {
  const method = String(order?.payment_method || '').toLowerCase();
  const status = String(order?.payment_status || '').toLowerCase();
  const isPrepaid = ['paid', 'refunded'].includes(status)
    || ['online', 'razorpay', 'upi', 'prepaid', 'card'].includes(method);
  const isCod = !isPrepaid && (method === 'cash' || method === 'cod' || status === 'cod' || method === '');
  return {
    method: method || 'cash',
    status: status || 'pending',
    is_cod: isCod,
    is_prepaid: isPrepaid,
    amount: Number(order?.total) || 0,
  };
};

module.exports = {
  restaurant,
  DINE_IN_RADIUS_KM,
  REQUEST_TTL_SECONDS,
  requestExpiry,
  haversineKm,
  round1,
  paymentSummary,
  parseCoord,
};
