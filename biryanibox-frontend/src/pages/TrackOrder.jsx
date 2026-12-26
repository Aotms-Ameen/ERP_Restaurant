import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Package, ChefHat, Utensils, Truck, Home, MapPin, Phone,
  RefreshCw, Clock, CreditCard, CheckCircle, AlertCircle, Navigation, Check, Gamepad2,
} from 'lucide-react';
import { ordersAPI } from '../services/api';
import '../styles/cart-light.css';

const STEPS = [
  { key: 'placed',    label: 'Placed',    icon: Package  },
  { key: 'preparing', label: 'Preparing', icon: ChefHat  },
  { key: 'ready',     label: 'Ready',     icon: Utensils },
  { key: 'on_the_way', label: 'On the Way', icon: Truck  },
  { key: 'delivered', label: 'Delivered', icon: Home     },
];

// 0 Placed · 1 Preparing · 2 Ready/packed · 3 Rider picked up · 4 Delivered
const stepOf = (order) => {
  if (!order) return 0;
  const d = order.delivery || {};
  const ds = String(d.status || '');
  const os = String(order.status || '');
  if (os === 'paid' || os === 'delivered' || ds === 'delivered' || ds === 'paid') return 4;
  if (ds === 'picked_up' || ds === 'in_transit') return 3;
  if (os === 'completed_cooking' || os === 'at_counter' || os === 'dispatched' || d.waiter_dispatched) return 2;
  if (os === 'start_cooking') return 1;
  return 0;
};

const statusCopy = (order) => {
  if (!order) return '';
  if (order.status === 'cancelled') return 'This order was cancelled.';
  const ds = String(order.delivery?.status || '');
  if (ds === 'delivered' || ds === 'paid' || ['delivered', 'paid'].includes(order.status)) {
    return 'Delivered — enjoy your meal!';
  }
  if (ds === 'picked_up' || ds === 'in_transit') {
    return 'Your order has started — it is on the way to you!';
  }
  if (order.status === 'dispatched') return 'Your order is dispatched — our rider is picking it up from the counter.';
  if (order.status === 'at_counter') return 'Your order is packed and at the counter — our rider will pick it up shortly.';
  if (order.status === 'completed_cooking') return 'Your order is packed — our rider will pick it up shortly.';
  if (order.status === 'start_cooking') return 'Chef is preparing your order.';
  return 'Order received — the kitchen will start shortly.';
};

/**
 * Live rider map backed by the globally loaded Leaflet (index.html).
 * Re-renders the marker whenever the rider's coordinates move.
 */
const LiveMap = ({ lat, lng, label }) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || !window.L || mapRef.current) return undefined;
    const L = window.L;
    mapRef.current = L.map(containerRef.current, { zoomControl: true }).setView([lat, lng], 16);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap',
      maxZoom: 19,
    }).addTo(mapRef.current);
    setTimeout(() => { try { mapRef.current?.invalidateSize(); } catch { /* unmounted */ } }, 120);
    return () => {
      if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
      markerRef.current = null;
    };
    // Map is created once; later coordinate changes are handled below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    const L = window.L;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (!markerRef.current) {
      const icon = L.divIcon({
        html: '<div style="background:#f59e0b;color:#fff;border-radius:50%;width:38px;height:38px;display:flex;align-items:center;justify-content:center;font-size:18px;border:3px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.45)">🛵</div>',
        className: '', iconSize: [38, 38], iconAnchor: [19, 19],
      });
      markerRef.current = L.marker([lat, lng], { icon })
        .addTo(mapRef.current)
        .bindPopup(label || 'Your rider');
    } else {
      markerRef.current.setLatLng([lat, lng]);
      if (label) markerRef.current.bindPopup(label);
    }
    mapRef.current.setView([lat, lng], 16, { animate: true });
  }, [lat, lng, label]);

  return <div ref={containerRef} className="h-64 sm:h-72 w-full rounded-2xl overflow-hidden border border-white/10" />;
};

const TrackOrder = () => {
  const { orderId } = useParams();
  const [order, setOrder] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const fetchOrder = useCallback(async (manual = false) => {
    if (!orderId) return;
    if (manual) setRefreshing(true);
    try {
      const res = await ordersAPI.track(orderId);
      if (res?.data) {
        setOrder(res.data);
        setError('');
      }
      setLastUpdated(new Date());
    } catch (err) {
      setError((prev) => prev || err?.message || 'Order not found');
    } finally {
      setLoading(false);
      if (manual) setRefreshing(false);
    }
  }, [orderId]);

  useEffect(() => { fetchOrder(); }, [fetchOrder]);

  const isDone = Boolean(order && (
    ['delivered', 'paid', 'cancelled'].includes(order.status)
    || ['delivered', 'paid', 'failed'].includes(String(order.delivery?.status || ''))
  ));

  useEffect(() => {
    if (isDone) return undefined;
    const id = setInterval(() => fetchOrder(), 10000);
    return () => clearInterval(id);
  }, [fetchOrder, isDone]);

  const stepIdx = stepOf(order);
  const delivery = order?.delivery || {};
  const riderLat = Number(delivery.rider_lat);
  const riderLng = Number(delivery.rider_lng);
  const hasRiderCoords = Number.isFinite(riderLat) && Number.isFinite(riderLng);
  const mapLink = hasRiderCoords ? `https://www.google.com/maps?q=${riderLat},${riderLng}` : '';
  const riderName = delivery.rider_name || '';
  const riderPhone = delivery.rider_phone || '';

  const method = String(order?.payment_method || '').toLowerCase();
  const pStatus = String(order?.payment_status || '').toLowerCase();
  const paymentDone = pStatus === 'paid' || pStatus === 'refunded' || order?.status === 'paid';
  // Payment status is shown only for online payments (Card / UPI). Cash orders
  // settle in person, so no payment status row is shown for them.
  const isOnlinePayment = method === 'card' || method === 'upi';
  const total = Number(order?.total) || 0;
  const items = order?.items || [];

  return (
    <div className="light-page min-h-screen bg-bg-main px-4 py-8 sm:py-12">
      <div className="max-w-xl mx-auto space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <Link to="/" className="text-left">
            <p className="text-[10px] font-black uppercase tracking-[0.25em] text-primary">AOTMS ERP</p>
            <h1 className="text-2xl font-serif font-bold text-white">Live Order Tracking</h1>
          </Link>
          <button
            type="button"
            onClick={() => fetchOrder(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-secondary/40 px-3 py-2 text-[10px] font-black uppercase tracking-widest text-primary hover:bg-primary/10 transition-all disabled:opacity-60"
          >
            <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        {loading && !order ? (
          <div className="bg-secondary/40 rounded-3xl border border-white/5 p-10 text-center text-text-muted text-sm">
            Loading your order…
          </div>
        ) : error && !order ? (
          <div className="bg-secondary/40 rounded-3xl border border-red-500/30 p-10 text-center space-y-3">
            <AlertCircle size={30} className="mx-auto text-red-400" />
            <p className="text-sm font-bold text-red-400">{error}</p>
            <Link to="/" className="inline-block rounded-xl bg-primary px-4 py-2 text-[10px] font-black uppercase tracking-widest text-white">
              Back to Menu
            </Link>
          </div>
        ) : order ? (
          <>
            {/* Status headline */}
            <div className="bg-secondary/40 rounded-3xl border border-primary/20 overflow-hidden">
              <div className="bg-black/20 border-b border-white/5 px-5 py-4 flex items-center justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Order</p>
                  <p className="text-sm font-black text-white">#{order.order_number || order._id}</p>
                </div>
                {lastUpdated && (
                  <span className="text-[10px] text-text-muted flex items-center gap-1">
                    <Clock size={10} /> Updated {lastUpdated.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                )}
              </div>

              {order.status === 'cancelled' ? (
                <div className="px-5 py-8 text-center">
                  <AlertCircle size={30} className="mx-auto mb-2 text-red-400" />
                  <p className="text-sm font-black text-red-400">Order Cancelled</p>
                </div>
              ) : (
                <>
                  <div className="px-4 sm:px-6 pt-6 pb-3">
                    <div className="flex items-center">
                      {STEPS.map((step, i) => {
                        const done = i < stepIdx;
                        const active = i === stepIdx;
                        const Icon = step.icon;
                        return (
                          <React.Fragment key={step.key}>
                            <div className="flex min-w-0 flex-col items-center gap-2">
                              <div className={`relative w-9 h-9 rounded-full border-2 flex items-center justify-center transition-all micro-step-circle
                                ${active ? 'bg-primary border-primary shadow-lg shadow-primary/30 micro-step-active-ring'
                                  : done ? 'bg-primary/20 border-primary/50' : 'bg-white/5 border-white/10'}`}>
                                <Icon size={14} className={active ? 'text-white' : done ? 'text-primary' : 'text-white/25'} />
                                {done && (
                                  <span
                                    className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-primary flex items-center justify-center micro-step-done-icon"
                                    aria-hidden="true"
                                  >
                                    <Check size={9} strokeWidth={3} className="text-white" />
                                  </span>
                                )}
                              </div>
                              <span className={`text-[8px] font-black uppercase tracking-wide text-center leading-tight micro-step-label
                                ${active ? 'text-primary' : done ? 'text-white/60' : 'text-white/25'}`}>
                                {step.label}
                              </span>
                            </div>
                            {i < STEPS.length - 1 && (
                              <div className={`relative flex-1 h-0.5 mb-5 mx-1 overflow-hidden rounded-full ${done ? 'bg-primary/15' : 'bg-white/10'}`}>
                                <span
                                  className={`micro-timeline-fill absolute inset-0 bg-primary/50 ${done ? 'scale-x-100' : 'scale-x-0'}`}
                                  aria-hidden="true"
                                />
                              </div>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  </div>

                  <div className="px-5 pb-5">
                    <div
                      key={`${order.status}-${stepIdx}`}
                      className={`micro-fade-up rounded-2xl border px-4 py-3 text-center text-sm font-bold
                      ${stepIdx >= 4 ? 'bg-green-500/10 border-green-500/30 text-green-500'
                        : 'bg-primary/10 border-primary/25 text-primary'}`}
                    >
                      {statusCopy(order)}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Live map — delivery only */}
            {order.order_type === 'delivery' && order.status !== 'cancelled' && (
              <div className="bg-secondary/40 rounded-3xl border border-white/5 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1.5">
                    <Navigation size={12} /> Live Map
                  </p>
                  {mapLink && (
                    <a href={mapLink} target="_blank" rel="noreferrer"
                      className="text-[10px] font-black uppercase tracking-widest text-primary hover:underline">
                      Open in Maps
                    </a>
                  )}
                </div>

                {hasRiderCoords ? (
                  <LiveMap
                    lat={riderLat}
                    lng={riderLng}
                    label={riderName ? `${riderName}${riderPhone ? ` · ${riderPhone}` : ''}` : 'Your rider'}
                  />
                ) : (
                  <div className="rounded-2xl border border-dashed border-white/15 px-4 py-8 text-center">
                    <MapPin size={22} className="mx-auto mb-2 text-primary/60" />
                    <p className="text-xs font-bold text-text-muted">
                      {stepIdx >= 3
                        ? 'Rider has started the delivery — live location will appear here shortly.'
                        : 'Live rider location appears here once the rider picks up your order.'}
                    </p>
                  </div>
                )}

                {(riderName || riderPhone) && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-3">
                    <div>
                      <p className="text-[9px] font-black uppercase tracking-widest text-text-muted">Your Rider</p>
                      <p className="text-sm font-bold text-white">{riderName || 'Delivery Rider'}</p>
                    </div>
                    {riderPhone && (
                      <a href={`tel:${riderPhone}`}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-[10px] font-black uppercase tracking-widest text-white hover:bg-primary/80 transition-all">
                        <Phone size={12} /> Call
                      </a>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Delivery address */}
            {order.order_type === 'delivery' && order.delivery_address && (
              <div className="bg-secondary/40 rounded-3xl border border-white/5 p-5">
                <p className="text-[10px] font-black uppercase tracking-widest text-text-muted mb-1">Delivering To</p>
                <p className="text-sm text-white/80 font-medium">{order.delivery_address}</p>
              </div>
            )}

            {/* Items + total + payment */}
            <div className="bg-secondary/40 rounded-3xl border border-white/5 p-5 space-y-3">
              <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Your Order</p>
              <div className="space-y-2">
                {items.map((item, i) => (
                  <div key={i} className="flex justify-between items-center gap-2 text-sm">
                    <span className="text-white/80 truncate">{item.name || 'Item'}</span>
                    <span className="text-text-muted shrink-0 font-bold">×{Math.max(1, Number(item.quantity) || 1)}</span>
                  </div>
                ))}
                {items.length === 0 && (
                  <p className="text-xs text-text-muted">No item details available.</p>
                )}
              </div>
              <div className="border-t border-white/10 pt-3 flex justify-between items-center">
                <span className="text-xs font-black uppercase tracking-widest text-text-muted">Total</span>
                <span className="text-lg font-black text-primary">₹{total.toFixed(2)}</span>
              </div>
              {isOnlinePayment && (
                <div className={`rounded-xl border px-3 py-2.5 flex items-center gap-2 text-xs font-bold
                  ${paymentDone ? 'bg-green-500/10 border-green-500/30 text-green-500'
                    : 'bg-yellow-500/10 border-yellow-500/30 text-yellow-600'}`}>
                  {paymentDone ? <CheckCircle size={14} /> : <CreditCard size={14} />}
                  <span>
                    {paymentDone ? 'Payment completed' : 'Payment status: Incomplete'}
                  </span>
                </div>
              )}
            </div>

            {order.status !== 'cancelled' && stepOf(order) < 4 && (
              <Link
                to="/games"
                state={{ returnTo: `/track/${orderId}` }}
                className="w-full py-3.5 rounded-2xl border border-primary/40 bg-primary/10 text-primary text-xs font-black uppercase tracking-widest hover:bg-primary/20 transition-all flex items-center justify-center gap-2"
              >
                <Gamepad2 size={15} /> Play Games While You Wait
              </Link>
            )}

            <div className="text-center">
              <Link to="/" className="text-xs font-bold text-primary hover:underline">← Back to AOTMS ERP</Link>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};

export default TrackOrder;
