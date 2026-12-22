/**
 * deliveryPricingService.js
 * ─────────────────────────
 * Core engine for dynamic delivery fee calculation.
 * Uses Google Distance Matrix API when GOOGLE_MAPS_API_KEY is set;
 * otherwise geocodes the address with OpenStreetMap Nominatim and falls back
 * to Haversine straight-line + 25 % road factor.
 *
 * Exports:
 *   calculateDeliveryPrice(destination, orderValue, timeOverride?) → PricingResult
 *   getPricingConfig() → DeliveryPricing row (Postgres)
 */

const https           = require('https');
// Phase 6.3 Batch C: the config row lives in Postgres now, so the engine reads it
// through Prisma. checkout.js depends on this module, so it converted with the route.
const prisma          = require('../config/prisma');

// ── Restaurant anchor (Trenset Mall, Benz Circle, Vijayawada) ────────────────
const RESTAURANT_LAT = parseFloat(process.env.RESTAURANT_LAT || '16.5077');
const RESTAURANT_LNG = parseFloat(process.env.RESTAURANT_LNG || '80.6356');

// ── Haversine straight-line distance (km) ────────────────────────────────────
function haversineKm(lat1, lon1, lat2, lon2) {
  const R    = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a    = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180)
    * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Coordinate parsing ───────────────────────────────────────────────────────
// Accepts {lat,lng} objects and strings such as "16.5077, 80.6356" (the raw
// coordinates the cart fills when reverse geocoding is unavailable).
function parseLatLng(value) {
  if (!value) return null;
  let lat, lng;
  if (typeof value === 'object') {
    lat = Number(value.lat);
    lng = Number(value.lng);
  } else {
    const m = String(value).trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (!m) return null;
    lat = Number(m[1]);
    lng = Number(m[2]);
  }
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

// ── Nominatim geocoding (no API key needed) ──────────────────────────────────
// Small in-memory cache + in-flight dedupe: Nominatim asks for at most one
// request per second, and the cart re-calculates whenever the cart value changes.
const GEOCODE_TTL_MS = 15 * 60 * 1000;
const GEOCODE_MAX    = 200;
const geocodeCache    = new Map(); // lowercased address → { latlng, at }
const geocodeInFlight = new Map(); // lowercased address → Promise<latlng|null>

async function geocodeAddress(address) {
  const query = String(address || '').trim();
  if (!query) return null;
  const key = query.toLowerCase();
  const cached = geocodeCache.get(key);
  if (cached && Date.now() - cached.at < GEOCODE_TTL_MS) return cached.latlng;
  if (geocodeInFlight.has(key)) return geocodeInFlight.get(key);

  const task = (async () => {
    try {
      // Bias the search box around the restaurant so "Benz Circle" resolves in
      // Vijayawada instead of a same-named place elsewhere.
      const d = 0.6;
      const viewbox = [
        (RESTAURANT_LNG - d).toFixed(4), (RESTAURANT_LAT + d).toFixed(4),
        (RESTAURANT_LNG + d).toFixed(4), (RESTAURANT_LAT - d).toFixed(4),
      ].join(',');
      const url = 'https://nominatim.openstreetmap.org/search'
        + `?q=${encodeURIComponent(query)}&format=json&limit=1&addressdetails=0&viewbox=${viewbox}`;
      const response = await fetch(url, {
        headers: {
          'User-Agent': 'BiryaniBox/1.0 (restaurant-delivery-management)',
          'Accept-Language': 'en',
          'Accept': 'application/json',
        },
        signal: AbortSignal.timeout(6000),
      });
      if (!response.ok) return null;
      const data = await response.json();
      const first = Array.isArray(data) ? data[0] : null;
      const latlng = first ? parseLatLng({ lat: Number(first.lat), lng: Number(first.lon) }) : null;
      if (latlng) {
        if (geocodeCache.size >= GEOCODE_MAX) geocodeCache.delete(geocodeCache.keys().next().value);
        geocodeCache.set(key, { latlng, at: Date.now() });
      }
      return latlng;
    } catch (err) {
      console.warn('[DeliveryPricing] Geocode error:', err.message);
      return null;
    }
  })();

  geocodeInFlight.set(key, task);
  try { return await task; } finally { geocodeInFlight.delete(key); }
}

// ── Restaurant local hour ─────────────────────────────────────────────────────
// Peak-hour / late-night windows are written in restaurant local time. Servers
// commonly run in UTC, so read the hour in IST instead of the host clock.
const RESTAURANT_TZ = process.env.RESTAURANT_TZ || 'Asia/Kolkata';
function restaurantHour(date) {
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      timeZone: RESTAURANT_TZ, hour: 'numeric', hourCycle: 'h23',
    }).format(date);
    const hour = Number(formatted);
    if (Number.isFinite(hour)) return hour % 24;
  } catch (_) { /* invalid TZ → fall back to host clock */ }
  return date.getHours();
}

// ── Tiny promise-based https GET ─────────────────────────────────────────────
function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, (res) => {
      let body = '';
      res.on('data', chunk => (body += chunk));
      res.on('end', () => {
        try { resolve(JSON.parse(body)); }
        catch (e) { reject(new Error('JSON parse error')); }
      });
    }).on('error', reject)
      .setTimeout(6000, function () { this.abort(); reject(new Error('Google API timeout')); });
  });
}

// ── Google Distance Matrix API call ──────────────────────────────────────────
async function getDistanceFromGoogle(destStr) {
  const apiKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return null;

  const origin = `${RESTAURANT_LAT},${RESTAURANT_LNG}`;
  const url    = `https://maps.googleapis.com/maps/api/distancematrix/json`
    + `?origins=${encodeURIComponent(origin)}`
    + `&destinations=${encodeURIComponent(destStr)}`
    + `&mode=driving&units=metric&key=${apiKey}`;

  try {
    const data    = await httpsGet(url);
    const element = data?.rows?.[0]?.elements?.[0];
    if (element?.status === 'OK') {
      return {
        distanceKm:   element.distance.value / 1000,
        durationMins: Math.ceil(element.duration.value / 60),
        distanceText: element.distance.text,
        durationText: element.duration.text,
      };
    }
    console.warn('[DeliveryPricing] Google returned status:', element?.status);
  } catch (e) {
    console.warn('[DeliveryPricing] Google API error:', e.message);
  }
  return null;
}

// ── Load (or seed) pricing config ────────────────────────────────────────────
async function getPricingConfig() {
  // findOne({is_active:true}) had no sort in Mongo either; findFirst keeps that.
  let config = await prisma.deliveryPricing.findFirst({ where: { is_active: true } });
  if (!config) {
    console.log('[DeliveryPricing] Seeding default pricing config...');
    try {
      config = await prisma.deliveryPricing.create({ data: { name: 'default' } });
    } catch (err) {
      // name is unique: a racing request (or an inactive 'default' row) already owns
      // that key, so reactivate it rather than failing the caller's checkout.
      if (err?.code !== 'P2002') throw err;
      config = await prisma.deliveryPricing.update({
        where: { name: 'default' },
        data: { is_active: true },
      });
    }
  }
  return config;
}

// ── Time-condition helpers ────────────────────────────────────────────────────
function isPeakHour(config, hour) {
  // peak_hours is a jsonb column, so guard against a hand-edited non-array value.
  const windows = Array.isArray(config.peak_hours) ? config.peak_hours : [];
  return windows.some(p => hour >= p.start && hour < p.end);
}

function isLateNight(config, hour) {
  const s = config.late_night_start ?? 22;
  const e = config.late_night_end   ??  6;
  return s > e
    ? (hour >= s || hour < e)  // crosses midnight (22-06)
    : (hour >= s && hour < e);
}

// ── Main exported function ────────────────────────────────────────────────────
/**
 * @param {string|{lat:number,lng:number}} destination  Address string or lat/lng object
 * @param {number}  orderValue   Cart subtotal in ₹ (used for small-order / free-delivery logic)
 * @param {Date|string|null} timeOverride  Override current time (useful for testing)
 *
 * @returns {object} PricingResult
 *   { distance, distanceKm, duration, durationMins,
 *     deliveryFee, freeDelivery, source, breakdown }
 *   OR
 *   { error, distanceKm } — when distance exceeds max
 */
async function calculateDeliveryPrice(destination, orderValue = 0, timeOverride = null) {
  const config = await getPricingConfig();

  // ── Build destination string ────────────────────────────────────────────────
  let destLatLng = parseLatLng(destination);
  const destStr = destLatLng
    ? `${destLatLng.lat},${destLatLng.lng}`
    : String(destination || '').trim();

  if (!destStr) {
    return { error: 'Destination is required.' };
  }

  // ── Distance resolution ─────────────────────────────────────────────────────
  let distanceKm, durationMins, distanceText, durationText, source;

  const googleResult = await getDistanceFromGoogle(destStr);
  if (googleResult) {
    ({ distanceKm, durationMins, distanceText, durationText } = googleResult);
    source = 'google';
  } else {
    // No Google key (or the API call failed): resolve coordinates ourselves —
    // supplied directly, or geocoded from the typed address — then estimate
    // the road distance from Haversine + 25 % road factor.
    if (!destLatLng) destLatLng = await geocodeAddress(destStr);
    if (destLatLng) {
      const straight = haversineKm(RESTAURANT_LAT, RESTAURANT_LNG, destLatLng.lat, destLatLng.lng);
      distanceKm   = +(straight * 1.25).toFixed(2);
      durationMins = Math.ceil(distanceKm * 3 + 8); // ~3 min/km + 8 min prep
      distanceText = `${distanceKm.toFixed(1)} km`;
      durationText = `${durationMins} mins`;
      source = 'estimated';
    } else {
      // Could not resolve the address at all — conservative default
      distanceKm   = 5;
      durationMins = 25;
      distanceText = '~5 km (estimated)';
      durationText = '~25 mins (estimated)';
      source = 'estimated';
    }
  }

  // ── Hard distance cap ───────────────────────────────────────────────────────
  if (distanceKm > config.max_delivery_km) {
    return {
      error: `Delivery not available beyond ${config.max_delivery_km} km. Your location is ${distanceText} away.`,
      distanceKm: +distanceKm.toFixed(2),
    };
  }

  // ── Base + distance charge ──────────────────────────────────────────────────
  const base           = config.base_price;
  const distanceCharge = distanceKm > config.base_km
    ? Math.ceil((distanceKm - config.base_km) * config.per_km_rate)
    : 0;

  // ── Time charge ─────────────────────────────────────────────────────────────
  const now    = timeOverride ? new Date(timeOverride) : new Date();
  const hour   = restaurantHour(now);
  let timeCharge = 0;
  let timeLabel  = null;

  if (isPeakHour(config, hour)) {
    timeCharge = config.peak_hour_charge;
    timeLabel  = 'Peak hour surcharge';
  } else if (isLateNight(config, hour)) {
    timeCharge = config.late_night_charge;
    timeLabel  = 'Late night surcharge';
  }

  // ── Surge multiplier ────────────────────────────────────────────────────────
  let rawFee = base + distanceCharge + timeCharge;
  const surgeActive = config.surge_active && config.surge_multiplier > 1;
  if (surgeActive) {
    rawFee = Math.ceil(rawFee * config.surge_multiplier);
  }

  // ── Small-order fee ─────────────────────────────────────────────────────────
  const orderVal     = parseFloat(orderValue) || 0;
  const smallOrderFee = (orderVal > 0 && orderVal < config.small_order_threshold)
    ? config.small_order_fee
    : 0;

  // ── Free delivery check ─────────────────────────────────────────────────────
  const freeDelivery = orderVal >= config.free_delivery_threshold;
  const deliveryFee  = freeDelivery ? 0 : Math.round(rawFee + smallOrderFee);

  return {
    distance:    distanceText,
    distanceKm:  +distanceKm.toFixed(2),
    duration:    durationText,
    durationMins,
    deliveryFee,
    freeDelivery,
    source,        // 'google' | 'estimated'
    breakdown: {
      base,
      baseKm: config.base_km,
      distanceCharge,
      timeCharge,
      timeLabel,
      smallOrderFee,
      surgeActive,
      surgeMultiplier: surgeActive ? config.surge_multiplier : 1,
    },
  };
}

module.exports = { calculateDeliveryPrice, getPricingConfig };