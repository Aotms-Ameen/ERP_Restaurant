import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/useContextHooks';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { deliveryAPI, notificationsAPI, ordersAPI, usersAPI } from '../services/api';
import {
  Package, MapPin, Clock, CheckCircle, XCircle, LogOut, Bell, RefreshCw,
  Truck, DollarSign, TrendingUp, Loader, Navigation, Phone, User,
  Activity, CheckSquare, ArrowRight, Info, SkipForward, History,
  Award, Zap, Shield, Star, ChevronRight, AlertTriangle, Map,
} from 'lucide-react';
import '../styles/admin-theme.css';
import '../styles/glass-system.css';

const useAutoRefresh = (cb, ms = 5000) => {
  const ref = useRef(cb);
  useEffect(() => { ref.current = cb; }, [cb]);
  useEffect(() => {
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
};

// Fires callback immediately whenever the browser tab becomes visible again
// (rider switches back from another app / screen)
const useVisibilityRefresh = (cb) => {
  const ref = useRef(cb);
  useEffect(() => { ref.current = cb; }, [cb]);
  useEffect(() => {
    const h = () => { if (document.visibilityState === 'visible') ref.current(); };
    document.addEventListener('visibilitychange', h);
    return () => document.removeEventListener('visibilitychange', h);
  }, []);
};

// Haversine distance (km) between two lat/lng pairs
const haversine = (lat1, lon1, lat2, lon2) => {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
};

// Fee based on distance tiers
const calcFee = (km) => {
  if (!km || km <= 0) return 40;
  if (km <= 2)  return 40;
  if (km <= 5)  return 60;
  if (km <= 10) return 80;
  if (km <= 15) return 100;
  return Math.round(100 + (km - 15) * 8);
};

const STATUS_CONFIG = {
  pending:    { label: 'Available',  color: 'text-amber-700',   bg: 'bg-amber-50 border-amber-200' },
  assigned:   { label: 'Accepted',   color: 'text-blue-700',    bg: 'bg-blue-50 border-blue-200' },
  picked_up:  { label: 'Picked Up',  color: 'text-orange-700',  bg: 'bg-orange-50 border-orange-200' },
  in_transit: { label: 'On the Way', color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
  delivered:  { label: 'Delivered',  color: 'text-green-700',   bg: 'bg-green-50 border-green-200' },
  failed:     { label: 'Failed',     color: 'text-red-700',     bg: 'bg-red-50 border-red-200' },
  paid:       { label: 'Paid',       color: 'text-yellow-700',  bg: 'bg-yellow-50 border-yellow-200' },
};

// ── Mini Map Component ────────────────────────────────────────────────────
// window.L (Leaflet) is loaded via index.html — no dynamic injection needed
const DeliveryMap = ({ address, label = 'Delivery Location', onDistanceCalc }) => {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!address || !mapRef.current) return;
    if (!window.L) { setError('Map library not loaded'); setLoading(false); return; }
    let cancelled = false;

    const init = async () => {
      setLoading(true); setError('');
      try {
        const L = window.L;

        // Geocode via backend proxy — avoids Nominatim blocking localhost/browser requests
        const geoRes = await deliveryAPI.geocode(address);
        if (cancelled) return;

        const geoData = geoRes.data || [];
        if (!geoData[0]) {
          setError('Address not found on map');
          setLoading(false);
          return;
        }
        const latNum = parseFloat(geoData[0].lat);
        const lonNum = parseFloat(geoData[0].lon);

        // Destroy any existing map instance before creating a new one
        if (mapInstance.current) { mapInstance.current.remove(); mapInstance.current = null; }
        if (!mapRef.current || cancelled) return;

        mapInstance.current = L.map(mapRef.current, { zoomControl: false }).setView([latNum, lonNum], 14);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap contributors',
          maxZoom: 19,
        }).addTo(mapInstance.current);
        L.control.zoom({ position: 'bottomright' }).addTo(mapInstance.current);
        // Recalculate tile layout after container dimensions settle
        requestAnimationFrame(() => { if (mapInstance.current) mapInstance.current.invalidateSize(); });

        // Destination pin
        const destIcon = L.divIcon({
          html: `<div style="background:#ef4444;color:white;border-radius:50% 50% 50% 0;width:32px;height:32px;display:flex;align-items:center;justify-content:center;font-size:16px;transform:rotate(-45deg);border:3px solid white;box-shadow:0 3px 10px rgba(0,0,0,0.5)"><span style="transform:rotate(45deg)">📍</span></div>`,
          className: '', iconSize: [32, 32], iconAnchor: [16, 32],
        });
        L.marker([latNum, lonNum], { icon: destIcon })
          .addTo(mapInstance.current)
          .bindPopup(`<b>${label}</b><br>${address}`).openPopup();

        // Rider's current GPS position — distance calculation + route line
        if (navigator.geolocation && onDistanceCalc) {
          navigator.geolocation.getCurrentPosition((pos) => {
            if (cancelled || !mapInstance.current) return;
            const userLat = pos.coords.latitude;
            const userLon = pos.coords.longitude;
            onDistanceCalc(haversine(userLat, userLon, latNum, lonNum));
            const userIcon = L.divIcon({
              html: `<div style="background:#3b82f6;color:white;border-radius:50%;width:24px;height:24px;display:flex;align-items:center;justify-content:center;font-size:12px;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.4)">🏍️</div>`,
              className: '', iconSize: [24, 24], iconAnchor: [12, 12],
            });
            L.marker([userLat, userLon], { icon: userIcon }).addTo(mapInstance.current).bindPopup('You (Rider)');
            L.polyline([[userLat, userLon], [latNum, lonNum]], { color: '#f97316', weight: 3, dashArray: '8,6' }).addTo(mapInstance.current);
            mapInstance.current.fitBounds([[userLat, userLon], [latNum, lonNum]], { padding: [30, 30] });
          }, () => {}); // geolocation denied → skip rider marker, still show destination
        }
        setLoading(false);
      } catch (e) {
        if (!cancelled) { setError('Map unavailable — ' + (e.message || 'check connection')); setLoading(false); }
      }
    };

    init();
    return () => {
      cancelled = true;
      if (mapInstance.current) { mapInstance.current.remove(); mapInstance.current = null; }
    };
  }, [address]);

  return (
    <div className="rounded-2xl overflow-hidden border border-slate-200 relative bg-slate-50" style={{ height: 220 }}>
      {loading && (
        <div className="absolute inset-0 bg-white/90 flex items-center justify-center z-10">
          <Loader size={20} className="animate-spin text-orange-500" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 bg-slate-50 flex flex-col items-center justify-center z-10">
          <Map size={28} className="text-slate-300 mb-2" />
          <p className="text-slate-400 text-xs">{error}</p>
        </div>
      )}
      <div ref={mapRef} style={{ height: '100%', width: '100%' }} />
    </div>
  );
};

// ── Notification Bell ──────────────────────────────────────────────────────
const NotifBell = ({ onOpen }) => {
  const [open, setOpen] = useState(false);
  const [notifs, setNotifs] = useState([]);
  const [unread, setUnread] = useState(0);
  // Delivery alerts (order placed / prepared at counter / dispatched) also pop
  // up as a card once per notification per session, like the staff dashboard.
  const [popupQueue, setPopupQueue] = useState([]);
  const seenPopupIds = useRef(new Set());
  const ref = useRef(null);
  const load = useCallback(async () => {
    try {
      const r = await notificationsAPI.getAll();
      const items = r.data || [];
      setNotifs(items);
      setUnread(r.unreadCount || 0);
      const fresh = items
        .filter(n => n && !n.is_read && n.type === 'delivery' && !seenPopupIds.current.has(n._id))
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
      if (fresh.length) {
        fresh.forEach(n => seenPopupIds.current.add(n._id));
        setPopupQueue(q => [...q, ...fresh]);
      }
    } catch {}
  }, []);
  useEffect(() => { load(); }, [load]);
  useAutoRefresh(load, 5000);
  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const markAllRead = async () => {
    try {
      await notificationsAPI.markAllRead();
      setUnread(0);
      setNotifs(prev => prev.map(n => ({ ...n, is_read: true })));
      setPopupQueue([]);
    } catch {}
  };
  const clearAll = async () => {
    try {
      await notificationsAPI.clearAll();
    } catch {
      try {
        await Promise.all(notifs.map(n => notificationsAPI.delete(n._id)));
      } catch {}
    }
    setNotifs([]);
    setUnread(0);
    seenPopupIds.current.clear();
    setPopupQueue([]);
  };
  const deleteOne = async (e, n) => {
    e?.stopPropagation?.();
    try {
      await notificationsAPI.delete(n._id);
    } catch {
      return;
    }
    setNotifs(prev => prev.filter(x => x._id !== n._id));
    if (!n.is_read) setUnread(p => Math.max(0, p - 1));
    setPopupQueue(q => q.filter(x => x._id !== n._id));
  };
  const popup = popupQueue[0] || null;
  const dismissPopup = () => setPopupQueue(q => q.slice(1));
  const openAlertFromPopup = async () => {
    const target = popup;
    if (!target) return;
    try {
      await notificationsAPI.markRead(target._id);
      setNotifs(prev => prev.map(n => n._id === target._id ? { ...n, is_read: true } : n));
      setUnread(p => Math.max(0, p - 1));
    } catch {}
    setPopupQueue([]);
    onOpen?.();
  };
  return (
    <>
    <div className="relative" ref={ref}>
      <button onClick={() => { setOpen(o => !o); load(); }}
        className="relative w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-amber-600 hover:border-amber-300 shadow-sm transition-all">
        <Bell size={16} />
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 w-5 h-5 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center border-2 border-white admin-on-solid">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 8, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.97 }}
            className="absolute right-0 top-full mt-3 w-72 sm:w-80 bg-white border border-slate-200 rounded-2xl shadow-xl z-[9999] overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-100 bg-slate-50/70">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">Notifications</span>
              <div className="flex items-center gap-3">
                {unread > 0 && <button onClick={markAllRead} className="text-[11px] text-amber-600 hover:text-amber-700 hover:underline font-bold">Mark all read</button>}
                {notifs.length > 0 && <button onClick={clearAll} className="text-[11px] text-rose-500 hover:text-rose-600 hover:underline font-bold">Clear all</button>}
              </div>
            </div>
            <div className="max-h-80 overflow-y-auto">
              {notifs.length === 0 ? <div className="py-10 text-center text-slate-400 text-xs font-semibold">No notifications</div> :
                notifs.slice(0, 20).map(n => (
                  <div key={n._id} className={`flex items-start gap-3 px-4 py-3 border-b border-slate-100 cursor-pointer hover:bg-slate-50 transition-all ${!n.is_read ? 'bg-amber-50/50' : ''}`}>
                    <span className="text-base mt-0.5 flex-shrink-0">{({ delivery: '🛵', new_order: '🛒', order_ready: '✅' }[n.type]) || '🔔'}</span>
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-bold ${!n.is_read ? 'text-slate-900' : 'text-slate-600'}`}>{n.title}</p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">{n.message}</p>
                      <p className="text-[10px] text-slate-400 mt-1">{new Date(n.created_at).toLocaleString()}</p>
                    </div>
                    {!n.is_read && <span className="w-2 h-2 bg-amber-500 rounded-full flex-shrink-0 mt-1.5" />}
                    <button type="button" onClick={(e) => deleteOne(e, n)}
                      aria-label="Delete notification" title="Remove notification"
                      className="w-6 h-6 -mr-1 rounded-lg text-slate-300 hover:text-rose-500 hover:bg-rose-50 flex items-center justify-center flex-shrink-0 transition-all">
                      <XCircle size={13} />
                    </button>
                  </div>
                ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
    {/* Delivery alert popup — order placed, prepared at counter or dispatched.
        Stays until opened or dismissed; the notification remains in the bell. */}
    <AnimatePresence>
      {popup && (
        <motion.div key={popup._id}
          initial={{ opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -12, scale: 0.96 }}
          role="alert"
          className="fixed right-4 top-20 sm:right-6 sm:top-24 w-[calc(100vw-2rem)] max-w-sm bg-white border-2 border-orange-300 rounded-3xl shadow-2xl z-[10000] overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-orange-500 via-amber-500 to-orange-500" />
          <div className="p-5">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl border bg-orange-50 border-orange-200 flex items-center justify-center text-xl shrink-0">🛵</div>
              <div className="flex-1 min-w-0">
                <p className="text-[10px] font-black uppercase tracking-widest text-orange-600">Delivery Alert</p>
                <p className="text-sm font-black text-slate-900 mt-0.5">{popup.title}</p>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">{popup.message}</p>
                <p className="text-[10px] text-slate-400 mt-1.5">{new Date(popup.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
              </div>
              <button onClick={dismissPopup} aria-label="Dismiss notification"
                className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center shrink-0">
                <XCircle size={14} />
              </button>
            </div>
            <div className="flex items-center gap-2 mt-4">
              <button onClick={openAlertFromPopup}
                className="flex-1 h-10 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md shadow-orange-500/25 hover:from-orange-600 hover:to-amber-700 transition-all">
                <Bell size={15} /> View Orders
              </button>
              <button onClick={dismissPopup}
                className="h-10 px-4 rounded-xl bg-slate-100 text-slate-600 text-xs font-bold hover:bg-slate-200 transition-all">
                Later
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
};

// ── Stat Card ──────────────────────────────────────────────────────────────
const StatCard = ({ icon: Icon, label, value, tone = 'amber' }) => {
  const tones = {
    amber:  'bg-amber-50 text-amber-600 border-amber-200',
    green:  'bg-emerald-50 text-emerald-600 border-emerald-200',
    orange: 'bg-orange-50 text-orange-600 border-orange-200',
    blue:   'bg-blue-50 text-blue-600 border-blue-200',
    red:    'bg-rose-50 text-rose-600 border-rose-200',
  };
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 flex items-center gap-3 shadow-sm">
      <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${tones[tone] || tones.amber}`}><Icon size={18} /></div>
      <div className="min-w-0">
        <p className="text-xl font-black leading-tight text-slate-900">{value}</p>
        <p className="text-[11px] text-slate-500 font-semibold leading-tight mt-0.5">{label}</p>
      </div>
    </div>
  );
};

// ── Delivery Card ──────────────────────────────────────────────────────────
const DeliveryCard = ({ delivery, onAccept, onSkip, onPickup, onTransit, onDeliver, onPaid, onRefresh, actLoading }) => {
  const order = delivery.order_id || {};
  const cfg = STATUS_CONFIG[delivery.status] || STATUS_CONFIG.pending;
  const canAccept  = delivery.status === 'pending';
  const canPickup  = delivery.status === 'assigned';
  const dispatched = !!delivery.waiter_dispatched;
  const canTransit = delivery.status === 'picked_up';
  const canDeliver = delivery.status === 'in_transit';
  const [distKm, setDistKm] = useState(delivery.distance_km || 0);
  const [showMap, setShowMap] = useState(true);
  const payMethod = String(delivery.order_id?.payment_method || '').toLowerCase();
  const isPrepaidOrder = !!payMethod && payMethod !== 'cash';

  const fee = delivery.delivery_fee || calcFee(distKm);

  const handleDistanceCalc = useCallback((km) => {
    setDistKm(parseFloat(km.toFixed(1)));
  }, []);

  const STEPS = [
    { status: 'assigned',   label: 'Accepted',  icon: '✅' },
    { status: 'picked_up',  label: 'Picked Up', icon: '📦' },
    { status: 'in_transit', label: 'On the Way',icon: '🛵' },
    { status: 'delivered',  label: 'Delivered', icon: '🏠' },
  ];
  const STEP_ORDER = ['assigned','picked_up','in_transit','delivered'];
  const curIdx = STEP_ORDER.indexOf(delivery.status) === -1
    ? (delivery.status === 'paid' ? STEP_ORDER.length - 1 : 0)
    : STEP_ORDER.indexOf(delivery.status);

  return (
    <motion.div layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
      className={`rounded-3xl overflow-hidden border-2 shadow-sm ${
        delivery.status === 'pending'    ? 'border-amber-200 bg-gradient-to-b from-amber-50/80 to-white' :
        delivery.status === 'assigned'   ? 'border-blue-200 bg-gradient-to-b from-blue-50/80 to-white' :
        delivery.status === 'picked_up'  ? 'border-orange-200 bg-gradient-to-b from-orange-50/80 to-white' :
        delivery.status === 'in_transit' ? 'border-emerald-200 bg-gradient-to-b from-emerald-50/80 to-white' :
        delivery.status === 'delivered'  ? 'border-yellow-300 bg-gradient-to-b from-yellow-50/80 to-white' :
        'border-slate-200 bg-white'
      }`}>

      {/* Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl border flex items-center justify-center text-xl ${
            delivery.status === 'pending' ? 'bg-amber-50 border-amber-200' :
            delivery.status === 'assigned' ? 'bg-blue-50 border-blue-200' :
            delivery.status === 'picked_up' ? 'bg-orange-50 border-orange-200' :
            'bg-emerald-50 border-emerald-200'
          }`}>
            {delivery.status === 'pending' ? '📦' : delivery.status === 'assigned' ? '🏍️' : delivery.status === 'picked_up' ? '🚀' : '🛵'}
          </div>
          <div>
            <p className="text-slate-900 font-black text-sm">Order #{order.order_number || '—'}</p>
            <p className="text-slate-400 text-[10px] font-bold">{new Date(delivery.order_placed_at || delivery.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
          </div>
        </div>
        <span className={`px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${cfg.bg} ${cfg.color}`}>{cfg.label}</span>
      </div>

      {/* Body */}
      <div className="px-5 py-4 space-y-3">
        {/* Address */}
        <div className="flex items-start gap-2.5 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
          <MapPin size={14} className="text-orange-500 mt-0.5 flex-shrink-0" />
          <span className="text-slate-700 text-sm leading-relaxed">{delivery.delivery_address || order.delivery_address || '—'}</span>
        </div>

        {/* Arrival Preference — critical info for rider */}
        {(() => {
          const doNotDisturb = delivery.knock_bell === false || order.knock_bell === false;
          return (
            <div className={`flex items-start gap-2.5 rounded-xl px-3 py-2.5 border ${
              doNotDisturb
                ? 'bg-purple-50 border-purple-200'
                : 'bg-blue-50 border-blue-200'
            }`}>
              <span className="text-lg leading-none">{doNotDisturb ? '🤫' : '🔔'}</span>
              <div>
                <p className={`text-xs font-black uppercase tracking-widest ${doNotDisturb ? 'text-purple-700' : 'text-blue-700'}`}>
                  {doNotDisturb ? 'Do Not Disturb' : 'Ring Bell / Knock'}
                </p>
                <p className={`text-[10px] mt-0.5 leading-relaxed ${doNotDisturb ? 'text-purple-600' : 'text-blue-600'}`}>
                  {doNotDisturb
                    ? 'Customer requested no doorbell or knocking. Leave food at door quietly.'
                    : 'Customer requested you ring the bell or knock on arrival.'}
                </p>
              </div>
            </div>
          );
        })()}

        {/* Delivery notes if any */}
        {(delivery.delivery_notes || order.delivery_notes) && (
          <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
            <span className="text-amber-600 text-sm">📝</span>
            <div>
              <p className="text-[10px] text-amber-700 font-black uppercase tracking-widest mb-0.5">Delivery Note</p>
              <p className="text-xs text-slate-700">{delivery.delivery_notes || order.delivery_notes}</p>
            </div>
          </div>
        )}

        {/* Customer + Fee row */}
        <div className="flex items-center gap-3 flex-wrap">
          {delivery.customer_name && (
            <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
              <User size={11} className="text-slate-400" />
              <span className="text-slate-700 text-xs font-bold">{delivery.customer_name}</span>
              {delivery.phone && (
                <a href={`tel:${delivery.phone}`} className="flex items-center gap-1 text-blue-600 text-[10px] font-bold hover:underline ml-1">
                  <Phone size={9} />{delivery.phone}
                </a>
              )}
            </div>
          )}
          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5">
            <DollarSign size={12} className="text-emerald-600" />
            <span className="text-emerald-700 font-black text-sm">₹{fee}</span>
            {distKm > 0 && <span className="text-emerald-600/70 text-[10px] font-semibold">· {distKm}km</span>}
          </div>
          {distKm > 0 && (
            <div className="flex items-center gap-1.5 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
              <Navigation size={11} className="text-blue-600" />
              <span className="text-blue-700 text-[10px] font-bold">~{Math.round(distKm / 20 * 60)} min</span>
            </div>
          )}
        </div>

        {/* ── Payment Status Banner — shown as soon as rider accepts ── */}
        {['assigned','picked_up','in_transit','delivered'].includes(delivery.status) && (() => {
          const pm = delivery.order_id?.payment_method;
          const orderTotal = delivery.order_id?.total || 0;
          const isPrepaid = pm && pm !== 'cash';
          if (!pm) return null;
          return (
            <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${
              isPrepaid
                ? 'bg-emerald-50 border-emerald-200'
                : 'bg-amber-50 border-amber-200'
            }`}>
              <span className="text-xl leading-none flex-shrink-0">{isPrepaid ? '✅' : '💵'}</span>
              <div>
                <p className={`text-xs font-black uppercase tracking-widest ${isPrepaid ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isPrepaid ? 'Prepaid Order' : 'Cash on Delivery'}
                </p>
                <p className={`text-[10px] mt-0.5 leading-relaxed ${isPrepaid ? 'text-emerald-700' : 'text-amber-700'}`}>
                  {isPrepaid
                    ? `Payment done via ${pm.toUpperCase()} — no cash collection needed.`
                    : `Collect ₹${orderTotal.toFixed(2)} cash from customer on delivery.`}
                </p>
              </div>
            </div>
          );
        })()}

        {/* Items */}
        {order.items?.length > 0 && (
          <div className="bg-slate-50 border border-slate-100 rounded-xl px-3 py-2.5">
            <p className="text-[10px] text-slate-400 font-black uppercase mb-1">Order Items</p>
            <p className="text-xs text-slate-700">{order.items.slice(0,3).map(i=>`${i.name} ×${i.quantity}`).join(' · ')}{order.items.length>3?` +${order.items.length-3} more`:''}</p>
          </div>
        )}

        {/* Counter handover status alert */}
        {canPickup && !dispatched && (
          <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
            <AlertTriangle size={13} className="text-amber-500 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs text-amber-800 font-bold">Waiting for Counter Dispatch</p>
              <p className="text-[10px] text-amber-700 mt-0.5 leading-relaxed">The counter has not dispatched this order yet. Once the packed order is dispatched to riders, collect it at the counter with the 4-digit pickup OTP.</p>
            </div>
          </div>
        )}
        {canPickup && dispatched && (
          <div className="flex items-start gap-2 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
            <CheckCircle size={13} className="text-emerald-600 mt-0.5 flex-shrink-0" />
            <div>
              <p className="text-xs text-emerald-800 font-bold">Dispatched! Collect from the counter 🏍️</p>
              <p className="text-[10px] text-emerald-700 mt-0.5 leading-relaxed">Ask counter staff for the 4-digit pickup OTP, tap Mark Picked Up and enter it. The customer will then get the "order started" WhatsApp with your live map link.</p>
            </div>
          </div>
        )}

        {/* Map & Directions buttons */}
        {(delivery.delivery_address || order.delivery_address) && (
          <div className="flex gap-2">
            <button onClick={() => setShowMap(m => !m)}
              className="flex-1 flex items-center justify-center gap-2 py-2 bg-white border border-slate-200 rounded-xl text-[11px] font-black text-slate-600 hover:text-slate-900 hover:bg-slate-50 shadow-sm transition-all uppercase tracking-widest">
              <Map size={12} /> {showMap ? 'Hide Map' : 'Show Map'}
            </button>
            <button
              onClick={() => {
                const addr = encodeURIComponent(delivery.delivery_address || order.delivery_address || '');
                if (navigator.geolocation) {
                  navigator.geolocation.getCurrentPosition(
                    (pos) => {
                      const url = `https://www.google.com/maps/dir/${pos.coords.latitude},${pos.coords.longitude}/${addr}`;
                      window.open(url, '_blank');
                    },
                    () => {
                      window.open(`https://www.google.com/maps/dir//${addr}`, '_blank');
                    }
                  );
                } else {
                  window.open(`https://www.google.com/maps/dir//${addr}`, '_blank');
                }
              }}
              className="flex-1 flex items-center justify-center gap-2 py-2 bg-blue-50 border border-blue-200 rounded-xl text-[11px] font-black text-blue-700 hover:bg-blue-100 hover:border-blue-300 transition-all uppercase tracking-widest">
              🗺️ Directions
            </button>
          </div>
        )}
        <AnimatePresence initial={false}>
          {showMap && (
            <motion.div
              key="delivery-map"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              style={{ overflow: 'hidden' }}
            >
              <DeliveryMap
                address={delivery.delivery_address || order.delivery_address}
                label="Delivery Destination"
                onDistanceCalc={handleDistanceCalc}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Step Progress Tracker */}
      <div className="px-5 pb-3">
        <div className="flex items-center">
          {STEPS.map((step, i) => {
            const stepIdx = STEP_ORDER.indexOf(step.status);
            const done   = curIdx > stepIdx;
            const active = curIdx === stepIdx;
            return (
              <div key={step.status} className="flex items-center flex-1">
                <div className="flex flex-col items-center gap-1">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] border-2 transition-all ${
                    done   ? 'bg-emerald-500 border-emerald-500 text-white shadow-md shadow-emerald-500/30 admin-on-solid' :
                    active ? 'bg-orange-500 border-orange-500 text-white shadow-md shadow-orange-500/30 animate-pulse admin-on-solid' :
                    'bg-slate-100 border-slate-200 text-slate-400'
                  }`}>{done ? '✓' : step.icon}</div>
                  <span className={`text-[8px] font-black uppercase tracking-wider ${active ? 'text-orange-600' : done ? 'text-emerald-600' : 'text-slate-400'}`}>{step.label}</span>
                </div>
                {i < STEPS.length - 1 && (
                  <div className={`flex-1 h-0.5 mb-4 mx-1 transition-all ${done ? 'bg-emerald-500' : 'bg-slate-200'}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Action Buttons */}
      <div className="px-5 pb-5 flex flex-wrap gap-2">
        {canAccept && (
          <>
            <button onClick={() => onAccept(delivery._id)} disabled={actLoading} aria-busy={actLoading}
              className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs font-black py-3 px-4 rounded-xl transition-all disabled:opacity-50 shadow-lg shadow-orange-500/30">
              <CheckSquare size={14} /> Accept Delivery
            </button>
            <button onClick={() => onSkip(delivery._id)} disabled={actLoading}
              className="px-4 py-3 bg-white border border-slate-200 text-slate-600 text-xs font-black rounded-xl hover:bg-rose-50 hover:border-rose-200 hover:text-rose-600 shadow-sm transition-all flex items-center gap-1.5">
              <SkipForward size={12} /> Skip
            </button>
          </>
        )}
        {canPickup && !dispatched && (
          <button
            onClick={() => onRefresh && onRefresh()}
            className="flex-1 flex items-center justify-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-black py-3 px-4 rounded-xl hover:bg-amber-100 transition-all">
            <RefreshCw size={13} className="animate-spin" style={{ animationDuration: '3s' }} />
            🔒 Waiting for Counter Handover — Tap to Check
          </button>
        )}
        {canPickup && dispatched && (
          <button onClick={() => onPickup(delivery._id)} disabled={actLoading} aria-busy={actLoading}
            className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-600 hover:to-indigo-600 text-white text-xs font-black py-3 px-4 rounded-xl transition-all disabled:opacity-50 shadow-lg shadow-blue-500/25">
            <Package size={14} /> 📦 Mark Picked Up
          </button>
        )}
        {canTransit && (
          <button onClick={() => onTransit(delivery._id)} disabled={actLoading} aria-busy={actLoading}
            className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs font-black py-3 px-4 rounded-xl transition-all disabled:opacity-50 shadow-lg shadow-orange-500/25">
            <Navigation size={14} /> 🛵 I'm On the Way
          </button>
        )}
        {canDeliver && (
          <button onClick={() => onDeliver(delivery._id)} disabled={actLoading} aria-busy={actLoading}
            className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 text-white text-xs font-black py-3 px-4 rounded-xl transition-all disabled:opacity-50 shadow-lg shadow-emerald-500/25">
            <CheckCircle size={14} /> 🏠 Mark Delivered!
          </button>
        )}
        {/* After delivery: show payment collection + paid button */}
        {delivery.status === 'delivered' && (
          <div className="w-full space-y-3">
            {(() => {
              const pm = delivery.order_id?.payment_method;
              const orderTotal = delivery.order_id?.total || 0;
              const isPrepaid = pm && pm !== 'cash';
              return (
                <div className={`flex items-start gap-3 rounded-xl px-4 py-3 border ${isPrepaid ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'}`}>
                  <span className="text-2xl leading-none flex-shrink-0">{isPrepaid ? '✅' : '💰'}</span>
                  <div>
                    <p className={`font-black text-sm ${isPrepaid ? 'text-emerald-800' : 'text-amber-800'}`}>
                      {isPrepaid ? 'Order Delivered — Prepaid!' : 'Order Delivered — Collect Payment!'}
                    </p>
                    <p className={`text-[10px] mt-0.5 leading-relaxed ${isPrepaid ? 'text-emerald-700' : 'text-amber-700'}`}>
                      {isPrepaid
                        ? `Payment was via ${(pm || '').toUpperCase()} — no cash needed. Customer got a thank-you & review request on WhatsApp. Tap below to finish.`
                        : `Please collect ₹${orderTotal.toFixed(2)} cash from the customer, then tap Paid.`}
                    </p>
                  </div>
                </div>
              );
            })()}
            <button onClick={() => onPaid(delivery._id)} disabled={actLoading} aria-busy={actLoading}
              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-xs font-black py-3.5 px-4 rounded-xl transition-all disabled:opacity-50 shadow-lg shadow-amber-500/25">
              <DollarSign size={14} /> {isPrepaidOrder ? '✅ Complete Delivery' : '💰 Payment Collected — Mark as Paid'}
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
};

// ── Skipped History Card ───────────────────────────────────────────────────
const SkippedCard = ({ delivery }) => {
  const order = delivery.order_id || {};
  return (
    <div className="bg-white border border-rose-200 rounded-2xl p-4 flex items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 bg-rose-50 border border-rose-100 rounded-xl flex items-center justify-center text-lg flex-shrink-0">⏭️</div>
        <div>
          <div className="flex items-center gap-2">
            <p className="text-slate-900 font-bold text-sm">Order #{order.order_number || '—'}</p>
            <span className="text-[9px] px-2 py-0.5 bg-rose-50 text-rose-600 border border-rose-200 rounded-full font-black uppercase">Skipped</span>
          </div>
          <p className="text-slate-400 text-[10px] mt-0.5 truncate max-w-[180px]">{(delivery.delivery_address || '—').slice(0,40)}</p>
        </div>
      </div>
      <div className="text-right shrink-0">
        <p className="text-rose-400 text-xs font-bold">—</p>
        <p className="text-slate-400 text-[10px]">Skipped</p>
      </div>
    </div>
  );
};

// ── Main Component ─────────────────────────────────────────────────────────
export default function DeliveryDashboard() {
  const { user, logout, updateUser } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [tab, setTabState] = useState(searchParams.get('tab') || 'available');

  const setTab = useCallback((t) => {
    setTabState(t);
    setSearchParams({ tab: t }, { replace: false });
  }, [setSearchParams]);

  const urlTab = searchParams.get('tab');
  useEffect(() => { if (urlTab && urlTab !== tab) setTabState(urlTab); }, [urlTab]);

  const [available, setAvailable] = useState([]);
  const [myActive,  setMyActive]  = useState(null);
  const [myPaid,    setMyPaid]    = useState([]);
  const [completed, setCompleted] = useState([]);
  const [skipped,   setSkipped]   = useState([]);
  const [stats,     setStats]     = useState({});
  const [actLoading, setActLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [flash, setFlash] = useState({ text: '', type: '' });
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneSaving, setPhoneSaving] = useState(false);
  const autoAcceptRef = useRef('');
  const autoRejectRef = useRef('');
  const acceptParam = searchParams.get('accept');
  const rejectParam = searchParams.get('reject');

  const showFlash = (text, type = 'success') => {
    setFlash({ text, type });
    setTimeout(() => setFlash({ text: '', type: '' }), 4000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [avail, active, done, st, skip] = await Promise.allSettled([
        deliveryAPI.getAvailable(),
        deliveryAPI.getMyActive(),
        deliveryAPI.getCompleted(),
        deliveryAPI.getStats(),
        deliveryAPI.getMySkipped(),
      ]);
      if (avail.status === 'fulfilled')  setAvailable(avail.value.data || []);
      if (done.status === 'fulfilled') {
        const allDone = done.value.data || [];
        setMyPaid(allDone.filter(d => d.status === 'paid'));
        setCompleted(allDone); // All completed (including paid) go to history
      }
      if (st.status === 'fulfilled')     setStats(st.value.data || {});
      if (skip.status === 'fulfilled')   setSkipped(skip.value.data || []);
      // Active delivery logic:
      // - 'delivered' → stay on active tab so rider can tap 'Mark as Paid'
      // - 'paid' / 'failed' / 'cancelled' → clear active, auto-navigate to done tab
      if (active.status === 'fulfilled') {
        const activeData = active.value.data;
        if (activeData && ['paid', 'failed', 'cancelled'].includes(activeData.status)) {
          setMyActive(null);
          // Auto-switch to history so rider sees completed order without manual tab switch
          setTabState(t => (t === 'active' ? 'done' : t));
        } else {
          setMyActive(activeData || null);
        }
      }
    } catch {}
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);
  useAutoRefresh(loadAll, 5000);        // poll every 5 s for fast pickup button enable
  useVisibilityRefresh(loadAll);        // immediate refresh when rider switches back to app

  // Poll notifications every 4 s — when a 'ready at counter' or 'dispatched'
  // notification arrives, call loadAll() immediately so the rider sees the new
  // order / Pickup button without waiting for the next poll.
  useEffect(() => {
    let lastNotifId = null;
    const checkDispatch = async () => {
      try {
        const r = await notificationsAPI.getAll();
        const notifs = r.data || [];
        const dispatchNotif = notifs.find(n =>
          n.type === 'delivery' &&
          /dispatch|counter|ready/i.test(n.title || '') &&
          !n.is_read
        );
        if (dispatchNotif && dispatchNotif._id !== lastNotifId) {
          lastNotifId = dispatchNotif._id;
          loadAll(); // immediately refresh delivery data
        }
      } catch {}
    };
    const id = setInterval(checkDispatch, 4000);
    return () => clearInterval(id);
  }, [loadAll]);

  // ── Live location while carrying an order ────────────────────────────────
  // Pushed to the backend so the customer's WhatsApp tracking link and the
  // manager's live map follow the rider. Throttled to one update per ~10 s.
  useEffect(() => {
    const activeId = myActive?._id;
    if (!activeId || !['picked_up', 'in_transit'].includes(myActive?.status)) return undefined;
    if (!navigator.geolocation) return undefined;
    let cancelled = false;
    let lastSent = 0;
    const sendPosition = (pos) => {
      if (cancelled) return;
      const now = Date.now();
      if (now - lastSent < 10000) return;
      const lat = pos?.coords?.latitude;
      const lng = pos?.coords?.longitude;
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      lastSent = now;
      deliveryAPI.updateLocation(activeId, lat, lng).catch(() => {});
    };
    navigator.geolocation.getCurrentPosition(sendPosition, () => {}, {
      enableHighAccuracy: true, maximumAge: 5000, timeout: 10000,
    });
    const watchId = navigator.geolocation.watchPosition(sendPosition, () => {}, {
      enableHighAccuracy: true, maximumAge: 5000, timeout: 15000,
    });
    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [myActive?._id, myActive?.status]);

  // One immediate GPS fix before pickup so the "order started" WhatsApp already
  // carries the rider's live location link.
  const pushCurrentLocation = (id) => new Promise((resolve) => {
    if (!id || !navigator.geolocation) { resolve(); return; }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords || {};
          if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
            await deliveryAPI.updateLocation(id, latitude, longitude);
          }
        } catch { /* location is best-effort */ }
        resolve();
      },
      () => resolve(),
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 8000 },
    );
  });

  const refresh = async () => { setRefreshing(true); await loadAll(); setRefreshing(false); };

  const handleAccept = async (id) => {
    setActLoading(true);
    try {
      await deliveryAPI.accept(id);
      showFlash('✅ Accepted! You will be notified when the counter hands over the packed order.', 'success');
      await loadAll(); setTab('active');
    } catch (e) { showFlash(e.message || 'Failed to accept', 'error'); }
    finally { setActLoading(false); }
  };

  // Deep link from the chef-accepted WhatsApp: /rider?tab=available&accept=<id>
  // claims that delivery automatically when it is in the rider's Available list.
  useEffect(() => {
    if (!acceptParam || !user || !['delivery', 'rider'].includes(user.role)) return;
    if (autoAcceptRef.current === acceptParam) return;
    const target = available.find((d) => (d._id || d.id) === acceptParam);
    if (!target) return;
    autoAcceptRef.current = acceptParam;
    handleAccept(acceptParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [acceptParam, available, user]);

  const handleSavePhone = async () => {
    const digits = String(phoneInput || '').replace(/\D/g, '');
    if (digits.length < 10) { showFlash('Enter a valid 10-digit WhatsApp number', 'error'); return; }
    setPhoneSaving(true);
    try {
      await usersAPI.updateMe({ phone: digits });
      updateUser?.({ phone: digits });
      setPhoneInput('');
      showFlash('✅ WhatsApp number saved — order alerts will come to this number.', 'success');
    } catch (e) { showFlash(e.message || 'Could not save the phone number', 'error'); }
    finally { setPhoneSaving(false); }
  };

  const handleSkip = async (id, reason = '') => {
    try {
      await deliveryAPI.skip(id, reason);
      showFlash('⏭️ Order skipped. Owner & manager notified.', 'info');
      await loadAll();
    } catch (e) { showFlash(e.message || 'Error', 'error'); }
  };

  // Deep link from the chef-accepted WhatsApp: /rider?tab=available&reject=<id>
  // skips that delivery automatically when it is in the rider's Available list.
  useEffect(() => {
    if (!rejectParam || !user || !['delivery', 'rider'].includes(user.role)) return;
    if (autoRejectRef.current === rejectParam) return;
    const target = available.find((d) => (d._id || d.id) === rejectParam);
    if (!target) return;
    autoRejectRef.current = rejectParam;
    handleSkip(rejectParam, 'Rejected from WhatsApp alert');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rejectParam, available, user]);

  const handlePickup = async (id) => {
    // Counter staff show a 4-digit pickup OTP on the counter screen — the rider
    // must enter it here so the backend verifies the counter handover.
    const otp = (window.prompt('Enter the 4-digit pickup OTP shown by counter staff') || '').trim();
    if (!otp) return;
    setActLoading(true);
    try {
      // Push the current GPS fix first so the customer's "order started"
      // WhatsApp already includes the rider's live location.
      await pushCurrentLocation(id);
      await deliveryAPI.updateStatus(id, 'picked_up', '', { pickup_otp: otp });
      showFlash('📦 Pickup OTP verified — picked up! Customer got a WhatsApp with your live location.', 'success');
      await loadAll();
    } catch (e) { showFlash(e.message || 'Cannot pick up yet — check the pickup OTP with counter staff.', 'error'); }
    finally { setActLoading(false); }
  };

  const handleTransit = async (id) => {
    setActLoading(true);
    try {
      await deliveryAPI.updateStatus(id, 'in_transit');
      showFlash('🛵 You\'re on the way! Ride safe.', 'success');
      await loadAll();
    } catch (e) { showFlash(e.message || 'Failed', 'error'); }
    finally { setActLoading(false); }
  };

  const handleDeliver = async (id) => {
    // Riders must enter the customer's delivery OTP (sent on WhatsApp) before
    // the backend accepts the delivery as completed.
    const otp = (window.prompt('Enter the delivery OTP sent to the customer on WhatsApp') || '').trim();
    if (!otp) return;
    setActLoading(true);
    try {
      await deliveryAPI.updateStatus(id, 'delivered', '', { delivery_otp: otp });
      // Correct customer OTP completes the whole delivery — close the trip as paid too.
      try {
        await deliveryAPI.updateStatus(id, 'paid');
        showFlash('🎉 Delivery OTP verified — delivery completed! Thank-you & review request sent to the customer.', 'success');
        await loadAll();
        setTab('done');
        return;
      } catch {
        // Payment closing failed — fall back to the Paid button on the card.
      }
      showFlash('🎉 Delivered! Thank-you & review request sent to the customer on WhatsApp.', 'success');
      await loadAll();
      setTab('active'); // Stay on active tab so rider can see the Paid button
    } catch (e) { showFlash(e.message || 'Failed', 'error'); }
    finally { setActLoading(false); }
  };

  // Rider marks the order as paid (collection done after delivery)
  const handlePaid = async (id) => {
    setActLoading(true);
    try {
      await deliveryAPI.updateStatus(id, 'paid');
      showFlash('💰 Payment collected! Order complete. Great job!', 'success');
      await loadAll();
      setTab('done');
    } catch (e) { showFlash(e.message || 'Failed to mark as paid', 'error'); }
    finally { setActLoading(false); }
  };

  const TABS = [
    { id: 'available', label: 'Available', icon: '📦', count: available.length },
    { id: 'active',    label: 'Active',    icon: '🛵', count: myActive ? 1 : 0 },
    { id: 'done',      label: 'History',   icon: '✅', count: null },
    { id: 'skipped',   label: 'Skipped',   icon: '⏭️', count: skipped.length > 0 ? skipped.length : null },
    { id: 'stats',     label: 'Stats',     icon: '📊', count: null },
  ];

  const tierInfo = (() => {
    const e = stats.total_earnings || 0;
    if (e >= 500) return { label: 'Gold Rider', color: 'text-amber-700', bg: 'bg-amber-50 border-amber-200', icon: '🥇' };
    if (e >= 200) return { label: 'Silver Rider', color: 'text-slate-600', bg: 'bg-slate-100 border-slate-200', icon: '🥈' };
    return { label: 'Bronze Rider', color: 'text-orange-700', bg: 'bg-orange-50 border-orange-200', icon: '🥉' };
  })();

  // Keep page body in crisp light slate while Rider Hub is open
  useEffect(() => {
    document.documentElement.classList.add('admin-light-body');
    document.body.classList.add('admin-light-body');
    return () => {
      document.documentElement.classList.remove('admin-light-body');
      document.body.classList.remove('admin-light-body');
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 admin-shell">

      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-sm">
        <div className="max-w-2xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl flex items-center justify-center text-xl shadow-md shadow-orange-500/25" style={{ background: 'linear-gradient(135deg,#f97316,#f59e0b)' }}>🛵</div>
            <div>
              <p className="text-slate-900 font-black text-sm leading-none">Rider Hub</p>
              <p className="text-[10px] font-bold uppercase tracking-widest text-orange-600 mt-1">{user?.name || 'Rider'} · {tierInfo.icon} {tierInfo.label}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={refresh} disabled={refreshing} aria-busy={refreshing}
              className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-600 hover:text-amber-600 hover:border-amber-300 shadow-sm transition-all">
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <NotifBell onOpen={loadAll} />
            <button onClick={() => { logout(); navigate('/'); }}
              className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 hover:bg-rose-100 transition-all">
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-4 pb-12">

        {/* Flash Message */}
        <AnimatePresence>
          {flash.text && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}
              className={`mt-4 rounded-2xl px-4 py-3 text-sm font-bold flex items-center gap-2 border shadow-sm ${
                flash.type === 'error' ? 'bg-rose-50 border-rose-200 text-rose-700' :
                flash.type === 'info'  ? 'bg-blue-50 border-blue-200 text-blue-700' :
                'bg-emerald-50 border-emerald-200 text-emerald-700'
              }`}>
              {flash.type === 'error' ? <XCircle size={15} /> : flash.type === 'info' ? <Info size={15} /> : <CheckCircle size={15} />}
              {flash.text}
            </motion.div>
          )}
        </AnimatePresence>

        {/* WhatsApp number — rider alerts are skipped without a phone on file */}
        {user && !user.phone && (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 shadow-sm">
            <p className="text-[11px] font-black uppercase tracking-widest text-amber-800">Add your WhatsApp number</p>
            <p className="text-[11px] text-amber-700 mt-1 leading-relaxed">New delivery alerts and counter-handover notifications are sent on WhatsApp. Save your number once to receive them.</p>
            <div className="mt-3 flex gap-2">
              <input
                type="tel"
                inputMode="numeric"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="10-digit mobile number"
                className="flex-1 min-w-0 rounded-xl border border-amber-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-amber-500"
              />
              <button
                onClick={handleSavePhone}
                disabled={phoneSaving}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-white hover:bg-amber-600 disabled:opacity-50 transition-all">
                {phoneSaving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-2 gap-3 mt-5">
          <StatCard icon={DollarSign} label="Today's Earnings" value={`₹${(stats.today_earnings||0).toFixed(2)}`} tone="green" />
          <StatCard icon={Truck} label="Today's Trips" value={stats.today_deliveries||0} tone="orange" />
        </div>

        {/* Active delivery banner */}
        {myActive && (
          <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={() => setTab('active')}
            className="mt-3 w-full flex items-center justify-between bg-orange-50 border border-orange-200 rounded-2xl px-4 py-3 hover:bg-orange-100 transition-all shadow-sm">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 bg-orange-500 rounded-full animate-pulse" />
              <span className="text-sm font-bold text-orange-800">Active delivery in progress</span>
              <span className="text-[10px] font-semibold text-orange-600">#{myActive.order_id?.order_number || '—'}</span>
            </div>
            <div className="flex items-center gap-1 text-orange-600">
              <span className="text-xs font-black">View</span>
              <ArrowRight size={13} />
            </div>
          </motion.button>
        )}

        {/* Tab Bar */}
        <div className="flex gap-1 mt-4 p-1.5 bg-white rounded-2xl border border-slate-200 shadow-sm">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2 rounded-xl text-[10px] font-black uppercase tracking-wide transition-all ${
                tab === t.id
                  ? 'micro-tab-active bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25'
                  : 'text-slate-500 hover:text-slate-800 hover:bg-slate-50'
              }`}>
              <span className="text-base leading-none">{t.icon}</span>
              <span>{t.label}</span>
              {t.count !== null && t.count > 0 && (
                <span className={`text-[8px] px-1.5 py-0.5 rounded-full font-black leading-none admin-on-solid ${tab === t.id ? 'bg-white/20 text-white' : 'bg-orange-500 text-white'}`}>{t.count}</span>
              )}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <div className="mt-4 space-y-4">

          {/* AVAILABLE */}
          {tab === 'available' && (
            <AnimatePresence mode="popLayout">
              {available.length === 0 ? (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-24">
                  <div className="w-20 h-20 bg-white border border-slate-200 shadow-sm rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">📭</div>
                  <p className="text-slate-600 font-bold text-sm">No available deliveries</p>
                  <p className="text-slate-400 text-xs mt-1">New delivery orders appear here as soon as they are placed — accept to reserve one</p>
                </motion.div>
              ) : available.map(d => (
                <DeliveryCard key={d._id} delivery={d} onAccept={handleAccept} onSkip={handleSkip}
                  onPickup={handlePickup} onTransit={handleTransit} onDeliver={handleDeliver} onPaid={handlePaid} onRefresh={refresh} actLoading={actLoading} />
              ))}
            </AnimatePresence>
          )}

          {/* ACTIVE */}
          {tab === 'active' && (
            <AnimatePresence mode="popLayout">
              {!myActive ? (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-24">
                  <div className="w-20 h-20 bg-white border border-slate-200 shadow-sm rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">🏍️</div>
                  <p className="text-slate-600 font-bold text-sm">No active delivery</p>
                  <p className="text-slate-400 text-xs mt-1">Accept an order from the Available tab</p>
                  <button onClick={() => setTab('available')} className="mt-4 px-5 py-2 bg-gradient-to-r from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/25 rounded-xl text-xs font-black uppercase tracking-widest hover:from-orange-600 hover:to-amber-600 transition-all">
                    Browse Available
                  </button>
                </motion.div>
              ) : (
                <DeliveryCard key={myActive._id} delivery={myActive} onAccept={handleAccept} onSkip={handleSkip}
                  onPickup={handlePickup} onTransit={handleTransit} onDeliver={handleDeliver} onPaid={handlePaid} onRefresh={refresh} actLoading={actLoading} />
              )}
            </AnimatePresence>
          )}

          {/* HISTORY / DONE */}
          {tab === 'done' && (
            <AnimatePresence mode="popLayout">
              {completed.length === 0 ? (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-24">
                  <div className="w-20 h-20 bg-white border border-slate-200 shadow-sm rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">✅</div>
                  <p className="text-slate-600 font-bold text-sm">No completed deliveries yet</p>
                </motion.div>
              ) : completed.map(d => {
                const o = d.order_id || {};
                const isPaidOrder = d.status === 'paid' || o.status === 'paid';
                return (
                  <motion.div key={d._id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className={`border rounded-2xl p-4 flex items-center justify-between shadow-sm ${
                      isPaidOrder
                        ? 'bg-white border-amber-200'
                        : 'bg-white border-emerald-200'
                    }`}>
                    <div className="flex items-center gap-3">
                      <div className={`w-11 h-11 rounded-xl border flex items-center justify-center text-xl flex-shrink-0 ${isPaidOrder ? 'bg-amber-50 border-amber-100' : 'bg-emerald-50 border-emerald-100'}`}>
                        {isPaidOrder ? '💰' : '✅'}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-slate-900 font-bold text-sm">Order #{o.order_number || '—'}</p>
                          {isPaidOrder && <span className="text-[8px] px-1.5 py-0.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full font-black uppercase">Paid ✓</span>}
                        </div>
                        <p className="text-slate-500 text-[10px] mt-0.5">{(d.delivery_address || o.delivery_address || '').slice(0, 40)}</p>
                        {d.delivered_at && <p className="text-slate-400 text-[10px]">{new Date(d.delivered_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={`font-black text-base ${isPaidOrder ? 'text-amber-600' : 'text-emerald-600'}`}>+₹{d.delivery_fee || 0}</p>
                      <p className="text-slate-400 text-[10px]">{isPaidOrder ? 'Collected' : 'Earned'}</p>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}

          {/* SKIPPED */}
          {tab === 'skipped' && (
            <AnimatePresence mode="popLayout">
              {skipped.length === 0 ? (
                <motion.div key="empty" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-24">
                  <div className="w-20 h-20 bg-white border border-slate-200 shadow-sm rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">⏭️</div>
                  <p className="text-slate-600 font-bold text-sm">No skipped orders</p>
                  <p className="text-slate-400 text-xs mt-1">Orders you skip will appear here</p>
                </motion.div>
              ) : (
                <>
                  <div className="flex items-center gap-2 px-4 py-3 bg-rose-50 border border-rose-200 rounded-2xl">
                    <AlertTriangle size={14} className="text-rose-600" />
                    <p className="text-rose-700 text-xs font-bold">{skipped.length} skipped order{skipped.length !== 1 ? 's' : ''} — managers have been notified</p>
                  </div>
                  {skipped.map(d => <SkippedCard key={d._id} delivery={d} />)}
                </>
              )}
            </AnimatePresence>
          )}

          {/* STATS */}
          {tab === 'stats' && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
              {/* Tier card */}
              <div className={`${tierInfo.bg} border rounded-3xl p-6 text-center relative overflow-hidden shadow-sm`}>
                <div className="absolute inset-0 opacity-10" style={{ background: 'radial-gradient(circle at center, #f97316, transparent 70%)' }} />
                <p className="text-5xl mb-3 relative z-10">{tierInfo.icon}</p>
                <p className={`text-2xl font-black ${tierInfo.color} relative z-10`}>{tierInfo.label}</p>
                <p className="text-slate-500 text-xs mt-1 relative z-10">Based on total earnings</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <StatCard icon={Truck}      label="Total Deliveries" value={stats.total_deliveries||0}                     tone="orange" />
                <StatCard icon={DollarSign} label="Total Earned"     value={`₹${(stats.total_earnings||0).toFixed(2)}`}    tone="green" />
                <StatCard icon={Activity}   label="Today's Trips"    value={stats.today_deliveries||0}                     tone="blue" />
                <StatCard icon={SkipForward}label="Skipped Orders"   value={stats.total_skipped||0}                        tone="red" />
              </div>

              {/* Delivery fee guide */}
              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
                <p className="text-xs font-black uppercase tracking-widest text-slate-500 mb-4 flex items-center gap-2"><DollarSign size={12} /> Distance-Based Delivery Fees</p>
                <div className="space-y-2">
                  {[
                    ['0–2 km',  '₹40',  'bg-blue-50 text-blue-700 border border-blue-200'],
                    ['2–5 km',  '₹60',  'bg-emerald-50 text-emerald-700 border border-emerald-200'],
                    ['5–10 km', '₹80',  'bg-amber-50 text-amber-700 border border-amber-200'],
                    ['10–15 km','₹100', 'bg-orange-50 text-orange-700 border border-orange-200'],
                    ['15+ km',  '₹100 + ₹8/km', 'bg-rose-50 text-rose-700 border border-rose-200'],
                  ].map(([range, fee, cls]) => (
                    <div key={range} className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Navigation size={11} className="text-slate-400" />
                        <span className="text-slate-700 text-sm">{range}</span>
                      </div>
                      <span className={`text-[11px] font-black px-2.5 py-1 rounded-full ${cls}`}>{fee}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* How it works */}
              <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
                <p className="text-xs font-black uppercase tracking-widest text-slate-500 mb-4">How Delivery Works</p>
                <div className="space-y-3">
                  {[
                    { icon: '👨‍🍳', step: 'Chef accepts & cooks the order', desc: 'Kitchen prepares your order — riders are alerted only when the counter dispatches' },
                    { icon: '🏪', step: 'Counter marks AT Counter & dispatches', desc: 'Order appears in Available — accept it to reserve it for yourself' },
                    { icon: '🔐', step: 'Pickup from counter with OTP',      desc: 'Mark Picked Up and enter the 4-digit pickup OTP shown by counter staff' },
                    { icon: '🗺️', step: 'Navigate to the customer',         desc: 'Tap Directions for maps — customer gets the "order started" WhatsApp with live tracking' },
                    { icon: '🛵', step: 'Mark "On the Way"',             desc: 'Your GPS keeps updating for the customer & manager' },
                    { icon: '🏠', step: 'Customer OTP completes the delivery', desc: 'Enter the OTP the customer received on WhatsApp — correct OTP completes the delivery' },
                  ].map((s, i) => (
                    <div key={i} className="flex items-start gap-3">
                      <div className="w-8 h-8 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-center text-base flex-shrink-0">{s.icon}</div>
                      <div>
                        <p className="text-slate-900 text-sm font-bold">{s.step}</p>
                        <p className="text-slate-500 text-xs">{s.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}