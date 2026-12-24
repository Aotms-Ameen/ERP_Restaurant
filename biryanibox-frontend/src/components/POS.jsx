import React, { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
const MotionDiv = motion.div;
import { useOrders } from '../context/useContextHooks';
import { tablesAPI, deliveryPricingAPI } from '../services/api';
import {
  ShoppingCart, Plus, Minus, CheckCircle, Bell, X,
  Package, User, Clock, IndianRupee, MapPin, Truck, Star,
  AlertCircle, Navigation, ArrowLeft, Phone, Mail,
  CreditCard, Banknote, Smartphone, RefreshCw, Flame,
} from 'lucide-react';

import { SpicePicker, SpiceMeter } from './SpiceMeter';

import { resolveMenuImage, getLocalMenuImage } from '../utils/menuImage';

/* ─── Customer Notification Toast ────────────────────────────────────────── */
const CustomerNotificationToast = ({ notification, onDismiss }) => {
  if (!notification) return null;
  const totalItems = notification.items.reduce((s, i) => s + i.quantity, 0);
  return (
    <AnimatePresence>
      <MotionDiv
        key="customer-notif"
        initial={{ opacity: 0, y: -80, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -80, scale: 0.95 }}
        transition={{ type: 'spring', stiffness: 300, damping: 28 }}
        className="fixed top-5 right-5 z-[9999] overflow-hidden"
        style={{
          width: 'min(420px, calc(100vw - 2.5rem))',
          background: 'var(--gl-surface)',
          border: '1px solid var(--gl-line-strong)',
          borderRadius: 'var(--gl-r-lg)',
          boxShadow: 'var(--gl-shadow-3)',
        }}
      >
        <div style={{ height: 4, background: 'linear-gradient(90deg, var(--gl-accent), #f59e0b)' }} />
        <div style={{ padding: 20 }}>
          <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap', marginBottom: 14 }}>
            <div className="gl-row" style={{ gap: 10, flexWrap: 'nowrap', minWidth: 0 }}>
              <span style={{ width: 38, height: 38, borderRadius: 'var(--gl-r-md)', flexShrink: 0, display: 'grid', placeItems: 'center', background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', color: 'var(--gl-accent-hover)' }}>
                <Bell size={18} />
              </span>
              <div style={{ minWidth: 0 }}>
                <span className="gl-eyebrow">Order confirmed</span>
                <h3 className="gl-h3" style={{ marginTop: 2 }}>Your order is placed</h3>
              </div>
            </div>
            <button onClick={onDismiss} aria-label="Dismiss notification" className="gl-btn gl-btn-sm gl-btn-ghost" style={{ flexShrink: 0 }}>
              <X size={14} />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2" style={{ marginBottom: 12 }}>
            {[
              { icon: Package, label: 'Order ID', value: `#${notification.orderId.slice(-6).toUpperCase()}` },
              { icon: User,    label: 'Waiter',   value: notification.waiter },
              { icon: Clock,   label: 'Table',    value: notification.table },
            ].map(({ icon: Icon, label, value }) => (
              <div key={label} className="gl-card gl-card--flat" style={{ padding: '9px 11px', borderRadius: 'var(--gl-r-sm)' }}>
                <Icon size={12} style={{ color: 'var(--gl-accent)', marginBottom: 3 }} />
                <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>{label}</p>
                <p style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</p>
              </div>
            ))}
          </div>

          <div style={{ border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', marginBottom: 12, maxHeight: 160, overflowY: 'auto' }}>
            {notification.items.map((item, idx) => (
              <div key={idx} style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 12px',
                borderBottom: idx === notification.items.length - 1 ? 'none' : '1px solid var(--gl-line)',
              }}>
                <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
                  <span style={{ width: 20, height: 20, borderRadius: 'var(--gl-r-pill)', flexShrink: 0, display: 'grid', placeItems: 'center', fontSize: 10, fontWeight: 800, background: 'var(--gl-accent-soft)', color: 'var(--gl-accent-hover)' }}>
                    {item.quantity}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--gl-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                </div>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                  ₹{(item.price * item.quantity).toFixed(2)}
                </span>
              </div>
            ))}
          </div>

          <div className="gl-row" style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'nowrap', background: 'var(--gl-accent-soft)', border: '1px solid var(--gl-accent-line)', borderRadius: 'var(--gl-r-sm)', padding: '10px 14px' }}>
            <span className="gl-row" style={{ gap: 6, flexWrap: 'nowrap', fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gl-ink-muted)' }}>
              <IndianRupee size={13} style={{ color: 'var(--gl-accent)' }} />
              Total · {totalItems} item{totalItems > 1 ? 's' : ''}
            </span>
            <span style={{ fontSize: 19, fontWeight: 800, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>
              ₹{notification.total.toFixed(2)}
            </span>
          </div>

          <p className="gl-muted" style={{ fontSize: 10, textAlign: 'center', marginTop: 10, textTransform: 'uppercase', letterSpacing: '0.12em' }}>
            Sent to owner &amp; manager dashboards
          </p>
        </div>
      </MotionDiv>
    </AnimatePresence>
  );
};

/* ─── POS Component ────────────────────────────────────────────────────────── */
const POS = ({ user, onBack }) => {
  const { menu, createOrder, customerNotification, dismissCustomerNotification } = useOrders();

  const [cart,                  setCart]                = useState([]);
  const [orderMode,             setOrderMode]           = useState('dinein'); // 'dinein' | 'pickup' | 'delivery'
  const [selectedTable,         setSelectedTable]       = useState('');
  const [availableTables,       setAvailableTables]     = useState([]);
  const [loadingTables,         setLoadingTables]       = useState(false);
  const [showSuccess,           setShowSuccess]         = useState(false);
  const [showPlaceOrderConfirm, setShowPlaceOrderConfirm] = useState(false);
  const [activeTab,             setActiveTab]           = useState('ALL');
  const [paymentMethod,         setPaymentMethod]       = useState(''); // mandatory — 'cash'|'card'|'upi'

  // Delivery arrival preference
  const [knockBell,             setKnockBell]           = useState(true); // true = ring bell, false = do not disturb

  // Pickup extra items
  const [pickupExtraItems,      setPickupExtraItems]    = useState(''); // comma-separated extras
  const PICKUP_EXTRAS = ['Spoons', 'Sambar', 'Chutney', 'Extra Raita', 'Curry', 'Napkins'];

  // Kitchen preferences captured at the counter and shown to the chef
  const [spiceLevel,        setSpiceLevel]        = useState(2); // 0–3
  const [orderInstructions, setOrderInstructions] = useState('');

  // Delivery fields
  const [customerName,    setCustomerName]    = useState('');
  const [customerEmail,   setCustomerEmail]   = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerPhone,   setCustomerPhone]   = useState('');
  const [deliveryNotes,   setDeliveryNotes]   = useState('');
  const [deliveryError,   setDeliveryError]   = useState('');

  const isDeliveryOrder = orderMode === 'delivery';
  const isPickupOrder   = orderMode === 'pickup';

  // ── Dynamic delivery pricing (replaces hardcoded RATE_PER_MILE / haversine) ─
  const [pricingData,    setPricingData]    = useState(null);
  const [geoLoading,     setGeoLoading]     = useState(false);
  const [geoError,       setGeoError]       = useState('');
  const geocodeTimer = React.useRef(null);

  const dist        = pricingData?.distanceKm || 0;
  const deliveryFee = pricingData?.deliveryFee || 0;

  // Auto-fetch delivery pricing from backend when address is typed (debounced 900 ms)
  const autoCalcDistance = React.useCallback((address) => {
    if (!address || address.trim().length < 10) { setGeoError(''); setPricingData(null); return; }
    clearTimeout(geocodeTimer.current);
    geocodeTimer.current = setTimeout(async () => {
      setGeoLoading(true); setGeoError('');
      try {
        const rawTotal = cart.reduce((s, i) => s + i.price * i.quantity, 0);
        const res = await deliveryPricingAPI.calculate(address.trim(), rawTotal);
        setPricingData(res.data);
        setGeoError('');
      } catch (err) {
        setGeoError(err.message || 'Could not calculate delivery fee.');
        setPricingData(null);
      } finally { setGeoLoading(false); }
    }, 900);
  }, [cart]);

  // Load available tables from API
  const loadTables = async () => {
    setLoadingTables(true);
    try {
      const res = await tablesAPI.getAvailable();
      const tables = res.data || [];
      setAvailableTables(tables);
      if (tables.length > 0 && !selectedTable) setSelectedTable(tables[0].label);
    } catch { setAvailableTables([]); }
    finally { setLoadingTables(false); }
  };

  useEffect(() => { loadTables(); }, []);

  const categories = useMemo(() => {
    const cats = [...new Set(menu.map(i => i.category).filter(Boolean))];
    return cats;
  }, [menu]);

  // Reset delivery fields when mode changes
  useEffect(() => {
    setPickupExtraItems('');
    if (!isDeliveryOrder) {
      setKnockBell(true);
      setDeliveryAddress('');
      setDeliveryNotes('');
      setPricingData(null);
      setGeoError('');
      setDeliveryError('');
      setCustomerEmail('');
      setCustomerPhone('');
      setCustomerName('');
    }
  }, [orderMode]);

  const getCategoryImage = (item) => resolveMenuImage(item);

  // ALL tab shows entire menu; otherwise filter by category
  const filteredMenu = activeTab === 'ALL'
    ? menu
    : menu.filter(i => (i.category || '').toLowerCase() === activeTab.toLowerCase());

  const isItemAvailable = (item) =>
    (item.is_available ?? item.available ?? true) && (item.stock == null || item.stock > 0);

  // Functional updates: a fast double-click on a dish (or on the quantity
  // stepper) used to read the same stale `cart` closure and silently drop the
  // first click.
  const addToCart = (item) => {
    if (!isItemAvailable(item)) return;
    setCart(prev => {
      const existing = prev.find(i => i.id === item.id);
      return existing
        ? prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i)
        : [...prev, { ...item, quantity: 1 }];
    });
  };

  const removeFromCart = (itemId) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === itemId);
      if (!existing) return prev;
      return existing.quantity > 1
        ? prev.map(i => i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i)
        : prev.filter(i => i.id !== itemId);
    });
  };

  const rawTotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const total    = rawTotal + deliveryFee;

  // ── Validation + open confirm modal ─────────────────────────────────────────
  const handlePlaceOrder = () => {
    if (cart.length === 0) return;
    setDeliveryError('');

    // Payment method mandatory
    if (!paymentMethod) {
      setDeliveryError('Please select a payment method before placing the order.');
      return;
    }

    // Delivery-specific validation
    if (isDeliveryOrder) {
      if (!customerName.trim()) { setDeliveryError('Customer name is required for delivery.'); return; }
      if (!customerEmail.trim() || !/\S+@\S+\.\S+/.test(customerEmail)) { setDeliveryError('Valid email is required for delivery.'); return; }
      if (!deliveryAddress.trim()) { setDeliveryError('Delivery address is required.'); return; }
      if (!customerPhone.trim()) { setDeliveryError('Phone number is required for delivery.'); return; }
      if (geoLoading) { setDeliveryError('Please wait while delivery fee is being calculated.'); return; }
      if (!pricingData) { setDeliveryError('Could not calculate delivery fee. Please check the address and try again.'); return; }
    }

    setShowPlaceOrderConfirm(true);
  };

  const confirmPlaceOrder = async () => {
    setShowPlaceOrderConfirm(false);
    const tableForOrder = (isPickupOrder || isDeliveryOrder) ? 'Takeaway' : selectedTable;

    // ── FIX: include order_type inside deliveryParams so OrderContext picks it up ──
    const deliveryParams = {
      order_type:       isDeliveryOrder ? 'delivery' : isPickupOrder ? 'pickup' : 'dine-in',
      payment_method:   paymentMethod,
      // Kitchen preferences — valid for every order type
      spiceness:        spiceLevel,
      special_instructions: orderInstructions.trim() || undefined,
      ...(isDeliveryOrder ? {
        delivery_address: deliveryAddress.trim(),
        delivery_notes:   deliveryNotes.trim(),
        distance_km:      dist,                  // already in km from pricingData
        customer_email:   customerEmail.trim(),
        customer_phone:   customerPhone.trim(),
        customer_name:    customerName.trim(),
        knock_bell:       knockBell,
      } : {}),
      ...(isPickupOrder ? {
        pickup_extra_items: pickupExtraItems.trim() || undefined,
      } : {}),
    };

    const result = await createOrder(cart, tableForOrder, user.name, null, deliveryParams);
    if (!result || result.error) {
      setDeliveryError(result?.error || 'Failed to place order');
      return;
    }
    setCart([]);
    setPaymentMethod('');
    setDeliveryAddress('');
    setDeliveryNotes('');
    setPricingData(null);
    setCustomerEmail('');
    setCustomerPhone('');
    setCustomerName('');
    setKnockBell(true);
    setPickupExtraItems('');
    setSpiceLevel(2);
    setOrderInstructions('');
    setShowSuccess(true);
    setTimeout(() => setShowSuccess(false), 3000);
  };

  // One palette per order type drives the confirm modal, the pickup banner and
  // the mode chips — the three can never disagree about what "delivery" looks like.
  const modeMeta = isDeliveryOrder
    ? { label: 'Delivery', ink: '#1d4ed8', soft: 'var(--gl-info-soft)',    line: 'rgba(37, 99, 235, 0.24)', Icon: Truck }
    : isPickupOrder
    ? { label: 'Pickup',   ink: '#b45309', soft: 'var(--gl-warning-soft)', line: 'rgba(217, 119, 6, 0.26)', Icon: Package }
    : { label: 'Dine-In',  ink: 'var(--gl-accent-hover)', soft: 'var(--gl-accent-soft)', line: 'var(--gl-accent-line)', Icon: ShoppingCart };

  const ModeIcon = modeMeta.Icon;

  // Table labels from the API already read "Table 1"; only add the noun when
  // a bare number or name comes through.
  const tableLabel = /^table\b/i.test(selectedTable || '') ? selectedTable : `Table ${selectedTable}`;

  const paymentMethods = [
    { id: 'cash', label: 'Cash', icon: Banknote },
    { id: 'card', label: 'Card', icon: CreditCard },
    { id: 'upi',  label: 'UPI',  icon: Smartphone },
  ];

  // ── Workspace height ────────────────────────────────────────────────────────
  // <main> in the dashboard shell grows with its content and owns the scroll,
  // so no CSS calc can know how much room is left under the module header
  // (which also shifts when the kitchen-flow bar appears). Measure the gap once
  // on desktop instead of guessing with a fixed 100vh offset.
  const workspaceRef = React.useRef(null);
  const [workspaceH, setWorkspaceH] = React.useState(null);

  React.useLayoutEffect(() => {
    const el = workspaceRef.current;
    if (!el) return undefined;
    const measure = () => {
      if (!window.matchMedia('(min-width: 1024px)').matches) { setWorkspaceH(null); return; }
      const top = el.getBoundingClientRect().top + window.scrollY;
      setWorkspaceH(Math.max(420, Math.round(window.innerHeight - top - 24)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(document.body);
    window.addEventListener('resize', measure);
    return () => { observer.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  return (
    <>
      <CustomerNotificationToast notification={customerNotification} onDismiss={dismissCustomerNotification} />

      {/* ── Confirm Modal ── */}
      <AnimatePresence>
        {showPlaceOrderConfirm && (
          <MotionDiv
            key="confirm-modal"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="gl-modal-backdrop"
            style={{ zIndex: 9998 }}
            onClick={() => setShowPlaceOrderConfirm(false)}
          >
            <MotionDiv
              initial={{ scale: 0.9, y: 20 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }}
              onClick={e => e.stopPropagation()}
              className="gl-modal"
              style={{ maxWidth: 440, maxHeight: '90vh', overflowY: 'auto', background: 'var(--gl-surface)' }}
            >
              {/* Colored top strip */}
              <div style={{ height: 4, borderRadius: 'var(--gl-r-pill)', marginBottom: 18, background: modeMeta.ink }} />

              {/* Header */}
              <div className="gl-row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap', marginBottom: 10 }}>
                <span style={{ width: 44, height: 44, borderRadius: 'var(--gl-r-md)', flexShrink: 0, display: 'grid', placeItems: 'center', background: modeMeta.soft, border: `1px solid ${modeMeta.line}`, color: modeMeta.ink }}>
                  <ModeIcon size={22} />
                </span>
                <div style={{ minWidth: 0 }}>
                  <span className="gl-eyebrow" style={{ color: modeMeta.ink }}>Confirm {modeMeta.label}</span>
                  <h3 className="gl-h3" style={{ marginTop: 2 }}>Place this order?</h3>
                  <span className="gl-badge" style={{ marginTop: 6, background: modeMeta.soft, color: modeMeta.ink, borderColor: modeMeta.line }}>
                    {isDeliveryOrder
                      ? `${pricingData ? pricingData.distance : '—'} · ₹${deliveryFee} delivery`
                      : isPickupOrder ? 'Counter pickup' : tableLabel}
                  </span>
                </div>
              </div>

              <p className="gl-muted" style={{ marginBottom: 16 }}>
                {isPickupOrder
                  ? 'Are you sure to confirm this pickup order? Customer will collect from counter.'
                  : isDeliveryOrder
                  ? `Are you sure to confirm this delivery order to ${deliveryAddress.slice(0, 40)}…?`
                  : `Are you sure to confirm this dine-in order for ${tableLabel}?`}
              </p>

              {/* Items */}
              <div style={{ border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', marginBottom: 14, maxHeight: 176, overflowY: 'auto' }}>
                {cart.map((item, idx) => (
                  <div key={idx} style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '9px 12px',
                    borderBottom: idx === cart.length - 1 ? 'none' : '1px solid var(--gl-line)',
                  }}>
                    <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap', minWidth: 0 }}>
                      <span style={{ width: 22, height: 22, borderRadius: 'var(--gl-r-pill)', flexShrink: 0, display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 800, background: modeMeta.soft, color: modeMeta.ink }}>
                        {item.quantity}
                      </span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--gl-ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</span>
                    </div>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}>
                      ₹{(item.price * item.quantity).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>

              {/* Delivery info + knock bell */}
              {isDeliveryOrder && (
                <div style={{ background: 'var(--gl-info-soft)', border: '1px solid rgba(37, 99, 235, 0.24)', borderRadius: 'var(--gl-r-sm)', padding: 14, marginBottom: 14 }}>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" style={{ fontSize: 12 }}>
                    {[
                      ['Name', customerName], ['Phone', customerPhone], ['Email', customerEmail],
                    ].map(([label, value]) => (
                      <div key={label} className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                        <span className="gl-muted" style={{ fontSize: 12 }}>{label}:</span>
                        <span style={{ fontWeight: 700, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
                      </div>
                    ))}
                    <div className="gl-row" style={{ gap: 6, alignItems: 'flex-start', flexWrap: 'nowrap', gridColumn: '1 / -1' }}>
                      <MapPin size={12} style={{ color: '#1d4ed8', marginTop: 2, flexShrink: 0 }} />
                      <span style={{ color: 'var(--gl-ink)' }}>{deliveryAddress}</span>
                    </div>
                    <div className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      <span className="gl-muted" style={{ fontSize: 12 }}>Distance:</span>
                      <span style={{ fontWeight: 700, color: '#1d4ed8' }}>{pricingData ? pricingData.distance : '—'}</span>
                    </div>
                    <div className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                      <span className="gl-muted" style={{ fontSize: 12 }}>Delivery fee:</span>
                      <span style={{ fontWeight: 700, color: '#1d4ed8' }}>₹{deliveryFee}</span>
                    </div>
                  </div>

                  {/* Arrival preference radio */}
                  <div style={{ borderTop: '1px solid rgba(37, 99, 235, 0.2)', marginTop: 12, paddingTop: 12 }}>
                    <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)', marginBottom: 8 }}>Arrival preference</p>
                    <div className="grid grid-cols-2 gap-2">
                      {[
                        { on: true,  label: 'Ring bell / knock' },
                        { on: false, label: 'Do not disturb' },
                      ].map(({ on, label }) => {
                        const active = knockBell === on;
                        return (
                          <label key={label} className="gl-row" htmlFor={`pos-knock-${on}`}
                            style={{
                              gap: 8, padding: '9px 11px', cursor: 'pointer', flexWrap: 'nowrap',
                              borderRadius: 'var(--gl-r-sm)',
                              border: `1px solid ${active ? 'rgba(37, 99, 235, 0.35)' : 'var(--gl-line)'}`,
                              background: active ? 'var(--gl-surface)' : 'transparent',
                              color: active ? 'var(--gl-ink-strong)' : 'var(--gl-ink-faint)',
                            }}>
                            <input id={`pos-knock-${on}`} type="radio" name="pos_knockBell" checked={active}
                              onChange={() => setKnockBell(on)} className="shrink-0" style={{ accentColor: '#1d4ed8' }} />
                            <span style={{ fontSize: 12, fontWeight: 700 }}>{label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Pickup extra items */}
              {isPickupOrder && (
                <div style={{ background: 'var(--gl-warning-soft)', border: '1px solid rgba(217, 119, 6, 0.26)', borderRadius: 'var(--gl-r-sm)', padding: 14, marginBottom: 14 }}>
                  <div className="gl-row" style={{ gap: 6, flexWrap: 'nowrap', fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#b45309' }}>
                    <Package size={12} /> Extra items for pickup
                  </div>
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 4 }}>Does the customer need anything extra?</p>
                  <div className="gl-row" style={{ gap: 6, marginTop: 10 }}>
                    {PICKUP_EXTRAS.map(item => {
                      const selected = pickupExtraItems.split(',').map(s => s.trim()).filter(Boolean).includes(item);
                      return (
                        <button key={item} type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            const current = pickupExtraItems.split(',').map(s => s.trim()).filter(Boolean);
                            const updated = selected ? current.filter(i => i !== item) : [...current, item];
                            setPickupExtraItems(updated.join(', '));
                          }}
                          className={`gl-chip gl-chip--interactive ${selected ? 'is-active' : ''}`}>
                          {item}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    id="pos-pickup-extras"
                    value={pickupExtraItems}
                    onChange={e => setPickupExtraItems(e.target.value)}
                    placeholder="Type custom extras…"
                    className="gl-input"
                    style={{ marginTop: 10 }}
                  />
                </div>
              )}

              {/* Kitchen preferences — stored on the order and shown to the chef */}
              <div style={{ border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: 14, marginBottom: 14 }}>
                <div className="gl-row" style={{ gap: 6, flexWrap: 'nowrap', fontSize: 10, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gl-ink-faint)' }}>
                  <Flame size={12} /> Spice level
                </div>
                <div style={{ marginTop: 10 }}>
                  <SpicePicker value={spiceLevel} onChange={setSpiceLevel} compact />
                </div>
                <label className="gl-label" htmlFor="pos-instructions" style={{ marginTop: 12 }}>Kitchen instructions</label>
                <textarea
                  id="pos-instructions"
                  value={orderInstructions}
                  onChange={e => setOrderInstructions(e.target.value)}
                  rows={2}
                  maxLength={500}
                  placeholder="Allergies, no onions, extra rawa…"
                  className="gl-textarea"
                  style={{ minHeight: 64 }}
                />
              </div>

              {/* Payment method badge */}
              <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap', background: 'var(--gl-surface-subtle)', border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', padding: '10px 14px', marginBottom: 14 }}>
                <CreditCard size={14} style={{ color: '#15803d' }} />
                <span className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Payment</span>
                <span style={{ fontSize: 12, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--gl-ink-strong)' }}>{paymentMethod}</span>
              </div>

              {/* Total */}
              <div className="gl-row" style={{ justifyContent: 'space-between', gap: 10, flexWrap: 'nowrap', padding: '10px 14px', background: modeMeta.soft, border: `1px solid ${modeMeta.line}`, borderRadius: 'var(--gl-r-sm)', marginBottom: 18 }}>
                <span className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Grand total</span>
                <span style={{ fontSize: 22, fontWeight: 800, color: modeMeta.ink, fontVariantNumeric: 'tabular-nums' }}>₹{total.toFixed(2)}</span>
              </div>

              <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <button onClick={() => setShowPlaceOrderConfirm(false)} className="gl-btn gl-btn-secondary" style={{ flex: 1 }}>
                  Cancel
                </button>
                <button onClick={confirmPlaceOrder} className="gl-btn gl-btn-primary" style={{ flex: 1 }}>
                  <CheckCircle size={15} /> Confirm order
                </button>
              </div>
            </MotionDiv>
          </MotionDiv>
        )}
      </AnimatePresence>

      {/* Fixed-width basket rail: a 1/4 share of the grid left the cart at
          ~160px on 1024px screens, clipping the total and the primary action. */}
      <div ref={workspaceRef} className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_280px] xl:grid-cols-[minmax(0,1fr)_320px]" style={{ height: workspaceH || undefined }}>
        {/* ── Menu Area ── */}
        <div className="space-y-4 lg:overflow-y-auto lg:pr-2">

          {/* Header with back button */}
          <div className="gl-section-head" style={{ marginBottom: 0 }}>
            <div className="gl-row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              {onBack && (
                <button onClick={onBack} className="gl-btn gl-btn-sm gl-btn-ghost" style={{ flexShrink: 0 }}>
                  <ArrowLeft size={14} /> Back
                </button>
              )}
              <div style={{ minWidth: 0 }}>
                <span className="gl-eyebrow">Point of sale</span>
                <h2 className="gl-h2" style={{ marginTop: 2 }}>Gourmet Selection</h2>
                <p className="gl-muted">Add premium boxes to the active booking.</p>
              </div>
            </div>
          </div>

          {/* Category chips — their own row so a long category name can never be
              clipped by the header, and they wrap instead of scrolling sideways. */}
          <div className="gl-row" style={{ gap: 6 }}>
            <span className="gl-eyebrow" style={{ minWidth: 64 }}>Category</span>
            {['ALL', ...categories].map(cat => (
              <button key={cat} onClick={() => setActiveTab(cat)}
                aria-pressed={activeTab === cat}
                className={`gl-chip gl-chip--interactive ${activeTab === cat ? 'is-active' : ''}`}
                style={{ height: 30, padding: '0 14px' }}>
                {cat === 'ALL' ? 'All' : cat}
              </button>
            ))}
          </div>

          {/* Order Mode toggle */}
          <div className="space-y-3">
            <div className="gl-row" style={{ gap: 8 }}>
              <span className="gl-eyebrow" style={{ minWidth: 64 }}>Order type</span>
              <div className="gl-row" style={{ gap: 6 }}>
                {[
                  { mode: 'dinein',   label: 'Dine-In',  icon: ShoppingCart },
                  { mode: 'pickup',   label: 'Pickup',   icon: Package      },
                  { mode: 'delivery', label: 'Delivery', icon: Truck        },
                ].map(({ mode, label, icon: Icon }) => (
                  <button key={mode}
                    onClick={() => { setOrderMode(mode); setDeliveryError(''); if (mode !== 'dinein') setSelectedTable('Takeaway'); }}
                    aria-pressed={orderMode === mode}
                    className={`gl-chip gl-chip--interactive ${orderMode === mode ? 'is-active' : ''}`}
                    style={{ height: 30, padding: '0 14px' }}>
                    <Icon size={12} /> {label}
                  </button>
                ))}
              </div>
              {orderMode === 'dinein' && (
                <button onClick={loadTables} className="gl-btn gl-btn-sm gl-btn-ghost" aria-label="Refresh tables" title="Refresh tables">
                  <RefreshCw size={13} />
                </button>
              )}
            </div>

            {/* Pickup banner */}
            {isPickupOrder && (
              <div className="gl-card gl-card--flat" style={{ padding: 14, background: 'var(--gl-warning-soft)', borderColor: 'rgba(217, 119, 6, 0.26)' }}>
                <div className="gl-row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
                  <Package size={16} style={{ color: '#b45309', flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <p style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#b45309' }}>Pickup order</p>
                    <p className="gl-muted" style={{ fontSize: 12, marginTop: 2 }}>Customer will collect from restaurant counter. No address needed.</p>
                  </div>
                </div>
              </div>
            )}

            {/* Table selector — Dine-In only */}
            {orderMode === 'dinein' && (
              <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
                <div className="gl-row" style={{ gap: 10, alignItems: 'flex-start' }}>
                  <span className="gl-eyebrow" style={{ minWidth: 64, paddingTop: 7 }}>Table</span>
                  {loadingTables ? (
                    <span className="gl-muted" style={{ fontSize: 12 }}>Loading tables…</span>
                  ) : availableTables.length === 0 ? (
                    <span className="gl-badge gl-badge--error">No tables available</span>
                  ) : (
                    <div className="gl-row" style={{ gap: 6, flex: '1 1 auto', minWidth: 0 }}>
                      {availableTables.map(t => {
                        const active = selectedTable === t.label;
                        return (
                          <button key={t._id} onClick={() => setSelectedTable(t.label)}
                            aria-pressed={active}
                            className={`gl-chip gl-chip--interactive ${active ? 'is-active' : ''}`}
                            style={{ height: 30, padding: '0 12px' }}>
                            {t.type === 'vip' && <Star size={10} style={{ color: '#b45309' }} />}
                            {t.label}
                            {t.waiter_id && (
                              <span style={{ fontSize: 10, color: 'var(--gl-ink-faint)', fontWeight: 600 }}>
                                {t.waiter_id.name?.split(' ')[0]}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* ── Delivery Form ── */}
          <AnimatePresence>
            {isDeliveryOrder && (
              <MotionDiv
                key="delivery-panel"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="gl-panel">
                  <div className="gl-panel-head" style={{ marginBottom: 14 }}>
                    <div>
                      <span className="gl-eyebrow">Delivery</span>
                      <h3 className="gl-h3" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 7 }}>
                        <Truck size={16} style={{ color: '#1d4ed8' }} /> Delivery details
                      </h3>
                    </div>
                    <span className="gl-badge gl-badge--error">All fields required</span>
                  </div>

                  {/* Error */}
                  {deliveryError && (
                    <div className="gl-row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap', background: 'var(--gl-error-soft)', border: '1px solid rgba(220, 38, 38, 0.24)', borderRadius: 'var(--gl-r-sm)', padding: '10px 12px', marginBottom: 14 }}>
                      <AlertCircle size={15} style={{ color: 'var(--gl-error)', flexShrink: 0, marginTop: 1 }} />
                      <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-error)' }}>{deliveryError}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="gl-field">
                      <label className="gl-label" htmlFor="pos-name" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <User size={10} /> Customer name <span style={{ color: 'var(--gl-error)' }}>*</span>
                      </label>
                      <input id="pos-name" name="customer_name" autoComplete="name"
                        value={customerName}
                        onChange={e => { setCustomerName(e.target.value); setDeliveryError(''); }}
                        placeholder="Full name…"
                        className={`gl-input ${!customerName && deliveryError ? 'is-invalid' : ''}`}
                      />
                    </div>
                    <div className="gl-field">
                      <label className="gl-label" htmlFor="pos-email" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Mail size={10} /> Email <span style={{ color: 'var(--gl-error)' }}>*</span>
                      </label>
                      <input id="pos-email" name="customer_email" type="email" autoComplete="email"
                        value={customerEmail}
                        onChange={e => { setCustomerEmail(e.target.value); setDeliveryError(''); }}
                        placeholder="customer@email.com"
                        className={`gl-input ${!customerEmail && deliveryError ? 'is-invalid' : ''}`}
                      />
                    </div>

                    <div className="gl-field" style={{ gridColumn: '1 / -1' }}>
                      <label className="gl-label" htmlFor="pos-address" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <MapPin size={10} /> Delivery address <span style={{ color: 'var(--gl-error)' }}>*</span>
                      </label>
                      <textarea id="pos-address" name="delivery_address"
                        value={deliveryAddress}
                        onChange={e => { setDeliveryAddress(e.target.value); setDeliveryError(''); autoCalcDistance(e.target.value); }}
                        placeholder="House No., Street, Area, Landmark, City…"
                        rows={2}
                        className={`gl-textarea ${!deliveryAddress && deliveryError ? 'is-invalid' : ''}`}
                        style={{ minHeight: 70 }}
                      />
                    </div>

                    <div className="gl-field">
                      <label className="gl-label" htmlFor="pos-phone" style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                        <Phone size={10} /> Phone number <span style={{ color: 'var(--gl-error)' }}>*</span>
                      </label>
                      <input id="pos-phone" name="customer_phone" type="tel" autoComplete="tel"
                        value={customerPhone}
                        onChange={e => { setCustomerPhone(e.target.value); setDeliveryError(''); }}
                        placeholder="+91 98765 43210"
                        className={`gl-input ${!customerPhone && deliveryError ? 'is-invalid' : ''}`}
                      />
                    </div>

                    <div className="gl-field">
                      <span className="gl-label" style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        Delivery distance
                        {geoLoading && <span style={{ fontSize: 10, fontWeight: 700, color: '#1d4ed8' }}>Calculating…</span>}
                        {!geoLoading && pricingData && !geoError && <span style={{ fontSize: 10, fontWeight: 700, color: '#15803d' }}>Auto-calculated</span>}
                        {geoError && <span style={{ fontSize: 10, fontWeight: 700, color: 'var(--gl-error)' }}>{geoError}</span>}
                      </span>
                      <div className="gl-input" style={{ display: 'flex', alignItems: 'center', minHeight: 40, color: pricingData ? 'var(--gl-ink-strong)' : 'var(--gl-ink-faint)', background: pricingData ? 'var(--gl-surface)' : 'var(--gl-surface-subtle)', borderColor: pricingData ? 'rgba(22, 163, 74, 0.35)' : 'var(--gl-line-strong)' }}>
                        {pricingData ? `${pricingData.distance} · ${pricingData.duration}` : 'Auto-calculated from the address above'}
                      </div>
                    </div>

                    <div className="gl-field" style={{ gridColumn: '1 / -1' }}>
                      <label className="gl-label" htmlFor="pos-notes">Notes (optional)</label>
                      <input id="pos-notes" name="delivery_notes"
                        value={deliveryNotes}
                        onChange={e => setDeliveryNotes(e.target.value)}
                        placeholder="Gate code, flat number, landmark…"
                        className="gl-input"
                      />
                    </div>
                  </div>

                  {/* Dynamic delivery pricing breakdown */}
                  {(geoLoading || pricingData || geoError) && (
                    <div style={{ marginTop: 14, border: '1px solid rgba(37, 99, 235, 0.24)', borderRadius: 'var(--gl-r-sm)', overflow: 'hidden' }}>
                      {geoLoading && (
                        <div className="gl-row" style={{ gap: 8, flexWrap: 'nowrap', padding: '10px 12px', background: 'var(--gl-info-soft)', color: '#1d4ed8', fontSize: 12 }}>
                          <Navigation size={12} />
                          <span>Calculating delivery fee via Google Maps…</span>
                        </div>
                      )}
                      {geoError && !geoLoading && (
                        <div style={{ padding: '10px 12px', background: 'var(--gl-error-soft)', color: 'var(--gl-error)', fontSize: 12 }}>{geoError}</div>
                      )}
                      {pricingData && !geoLoading && (
                        <div style={{ padding: 12, background: 'var(--gl-info-soft)' }}>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="gl-card gl-card--flat" style={{ padding: '8px 10px' }}>
                              <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Distance</p>
                              <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{pricingData.distance}</p>
                            </div>
                            <div className="gl-card gl-card--flat" style={{ padding: '8px 10px' }}>
                              <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Est. time</p>
                              <p style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{pricingData.duration}</p>
                            </div>
                          </div>
                          {pricingData.freeDelivery ? (
                            <p style={{ marginTop: 10, fontSize: 12, fontWeight: 700, textAlign: 'center', color: '#15803d' }}>
                              Free delivery on this order
                            </p>
                          ) : (
                            <div style={{ marginTop: 10, display: 'grid', gap: 4, fontSize: 12 }}>
                              <div className="gl-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                                <span className="gl-muted" style={{ fontSize: 12 }}>Base charge</span>
                                <span style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>₹{pricingData.breakdown?.base}</span>
                              </div>
                              {(pricingData.breakdown?.distanceCharge || 0) > 0 && (
                                <div className="gl-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                                  <span className="gl-muted" style={{ fontSize: 12 }}>Distance charge</span>
                                  <span style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>₹{pricingData.breakdown.distanceCharge}</span>
                                </div>
                              )}
                              {(pricingData.breakdown?.timeCharge || 0) > 0 && (
                                <div className="gl-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                                  <span className="gl-muted" style={{ fontSize: 12 }}>{pricingData.breakdown.timeLabel}</span>
                                  <span style={{ fontWeight: 700, color: '#b45309' }}>₹{pricingData.breakdown.timeCharge}</span>
                                </div>
                              )}
                              <div className="gl-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap', borderTop: '1px solid rgba(37, 99, 235, 0.24)', paddingTop: 6, marginTop: 2 }}>
                                <span style={{ fontWeight: 800, color: '#1d4ed8' }}>Delivery fee</span>
                                <span style={{ fontWeight: 800, color: '#1d4ed8' }}>₹{pricingData.deliveryFee}</span>
                              </div>
                            </div>
                          )}
                          {pricingData.source === 'estimated' && (
                            <p className="gl-muted" style={{ fontSize: 10, fontStyle: 'italic', marginTop: 8 }}>
                              * Estimated — add GOOGLE_MAPS_API_KEY for exact routing
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </MotionDiv>
            )}
          </AnimatePresence>

          {/* Menu grid — sync mode: the grid animates many siblings at once and
              framer-motion warns (90x) when mode="wait" sees multiple children. */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            <AnimatePresence>
              {filteredMenu.map(item => {
                const available = isItemAvailable(item);
                return (
                  <MotionDiv
                    key={item.id}
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    whileHover={available ? { y: -4 } : {}}
                    onClick={() => available && addToCart(item)}
                    className={`gl-card ${available ? 'is-hoverable' : ''}`}
                    style={{
                      padding: 14, display: 'flex', flexDirection: 'column', gap: 12, overflow: 'hidden',
                      cursor: available ? 'pointer' : 'not-allowed', opacity: available ? 1 : 0.68,
                    }}
                  >
                    <div style={{ position: 'relative', aspectRatio: '16 / 10', borderRadius: 'var(--gl-r-md)', overflow: 'hidden', background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)' }}>
                      <img
                        src={getCategoryImage(item)} alt={item.name} loading="lazy" decoding="async"
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = getLocalMenuImage(item); }}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', filter: available ? 'none' : 'grayscale(0.85)' }}
                      />
                      {/* Solid pills: the soft tints are unreadable on a photo. */}
                      <span className="gl-badge" style={{ position: 'absolute', bottom: 8, right: 8, background: 'rgba(255, 255, 255, 0.94)', color: 'var(--gl-accent-hover)', borderColor: 'var(--gl-accent-line)', boxShadow: 'var(--gl-shadow-1)' }}>{item.category}</span>
                      {!available && (
                        <span style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }}>
                          <span className="gl-badge gl-badge--error" style={{ transform: 'rotate(-8deg)', padding: '5px 12px', background: 'rgba(255, 255, 255, 0.96)', boxShadow: 'var(--gl-shadow-1)' }}>Unavailable</span>
                        </span>
                      )}
                    </div>

                    <div style={{ flex: 1 }}>
                      <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, flexWrap: 'nowrap' }}>
                        <h3 style={{ fontSize: 15, fontWeight: 700, lineHeight: 1.3, color: available ? 'var(--gl-ink-strong)' : 'var(--gl-ink-faint)' }}>{item.name}</h3>
                        <p style={{ fontSize: 15, fontWeight: 800, color: 'var(--gl-ink-strong)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>₹{Number(item.price || 0).toFixed(2)}</p>
                      </div>
                      <div style={{ marginTop: 4 }}>
                        <SpiceMeter level={item.spice_level ?? 1} size={12} showLabel />
                      </div>
                      <p className="gl-muted" style={{
                        fontSize: 12, marginTop: 6, display: '-webkit-box', WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical', overflow: 'hidden',
                      }}>
                        {item.description || 'No description yet.'}
                      </p>
                    </div>

                    <button disabled={!available}
                      className={`gl-btn gl-btn-sm gl-btn-block ${available ? 'gl-btn-secondary' : 'gl-btn-ghost'}`}>
                      {available ? <><Plus size={14} /> Add to box</> : 'Currently unavailable'}
                    </button>
                  </MotionDiv>
                );
              })}
            </AnimatePresence>
          </div>
        </div>

        {/* ── Cart Sidebar ── */}
        <div style={{ minHeight: 0 }}>
          <div className="gl-panel" style={{ padding: 18, height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', position: 'relative' }}>
            <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'nowrap', marginBottom: 14 }}>
              <div style={{ minWidth: 0 }}>
                <span className="gl-eyebrow">Current order</span>
                <h3 className="gl-h3" style={{ marginTop: 2 }}>Cart summary</h3>
                <p className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>{modeMeta.label} order</p>
              </div>
              <span style={{
                position: 'relative', width: 40, height: 40, flexShrink: 0, display: 'grid', placeItems: 'center',
                borderRadius: 'var(--gl-r-md)', background: 'var(--gl-accent-soft)',
                border: '1px solid var(--gl-accent-line)', color: 'var(--gl-accent-hover)',
              }}>
                <ShoppingCart size={19} />
                {cart.length > 0 && (
                  <span style={{
                    position: 'absolute', top: -6, right: -6, minWidth: 20, height: 20, padding: '0 5px',
                    display: 'grid', placeItems: 'center', borderRadius: 'var(--gl-r-pill)',
                    background: 'var(--gl-accent)', color: '#ffffff', fontSize: 10, fontWeight: 800,
                  }}>
                    {cart.reduce((s, i) => s + i.quantity, 0)}
                  </span>
                )}
              </span>
            </div>

            {/* Cart items */}
            <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
              {cart.length === 0 ? (
                <div className="gl-empty" style={{ flex: 1, padding: '26px 12px', background: 'transparent', borderStyle: 'dashed' }}>
                  <Plus size={24} style={{ color: 'var(--gl-ink-faint)' }} />
                  <p className="gl-empty__title">The box is empty</p>
                  <p className="gl-muted" style={{ fontSize: 12 }}>Tap any dish to add it.</p>
                </div>
              ) : (
                cart.map(item => (
                  <MotionDiv key={item.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }}
                    className="gl-card gl-card--flat" style={{ padding: 9, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div style={{ width: 38, height: 38, flexShrink: 0, borderRadius: 'var(--gl-r-sm)', overflow: 'hidden', border: '1px solid var(--gl-line)', background: 'var(--gl-surface-sunken)' }}>
                      <img src={getCategoryImage(item)} loading="lazy" decoding="async"
                        onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = getLocalMenuImage(item); }}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }} alt={item.name} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--gl-ink-strong)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</h4>
                      <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>
                        ₹{(item.price * item.quantity).toFixed(2)}
                      </p>
                    </div>
                    <div className="gl-row" style={{ gap: 4, flexWrap: 'nowrap', padding: 2, borderRadius: 'var(--gl-r-pill)', border: '1px solid var(--gl-line)', background: 'var(--gl-surface)' }}>
                      <button onClick={e => { e.stopPropagation(); removeFromCart(item.id); }}
                        aria-label={`Remove one ${item.name}`}
                        className="micro-qty-btn"
                        style={{ width: 24, height: 24, display: 'grid', placeItems: 'center', borderRadius: 'var(--gl-r-pill)', color: 'var(--gl-ink-muted)' }}>
                        <Minus size={11} />
                      </button>
                      <span key={item.quantity} className="micro-num" style={{ minWidth: 14, textAlign: 'center', fontSize: 12, fontWeight: 800, color: 'var(--gl-ink-strong)', fontVariantNumeric: 'tabular-nums' }}>
                        {item.quantity}
                      </span>
                      <button onClick={e => { e.stopPropagation(); addToCart(item); }}
                        aria-label={`Add one ${item.name}`}
                        className="micro-qty-btn"
                        style={{ width: 24, height: 24, display: 'grid', placeItems: 'center', borderRadius: 'var(--gl-r-pill)', color: 'var(--gl-ink-muted)' }}>
                        <Plus size={11} />
                      </button>
                    </div>
                  </MotionDiv>
                ))
              )}
            </div>

            {/* ── Mandatory Payment Method ── */}
            {cart.length > 0 && (
              <div style={{ marginBottom: 12 }}>
                <p className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)', display: 'flex', alignItems: 'center', gap: 5, marginBottom: 6 }}>
                  <CreditCard size={10} /> Payment method <span style={{ color: 'var(--gl-error)' }}>*</span>
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {paymentMethods.map(({ id, label, icon: Icon }) => {
                    const active = paymentMethod === id;
                    return (
                      <button key={id} onClick={() => setPaymentMethod(id)}
                        aria-pressed={active}
                        className={`micro-choice ${active ? 'micro-choice-active' : ''}`}
                        style={{
                          display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
                          padding: '9px 4px', borderRadius: 'var(--gl-r-sm)',
                          fontSize: 10, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em',
                          border: `1px solid ${active ? 'var(--gl-accent-line)' : 'var(--gl-line)'}`,
                          background: active ? 'var(--gl-accent-soft)' : 'var(--gl-surface)',
                          color: active ? 'var(--gl-accent-hover)' : 'var(--gl-ink-muted)',
                        }}>
                        <Icon size={14} />
                        {label}
                      </button>
                    );
                  })}
                </div>
                {!paymentMethod && deliveryError?.includes('payment') && (
                  <p className="gl-row" style={{ gap: 4, flexWrap: 'nowrap', marginTop: 6, fontSize: 10, fontWeight: 700, color: 'var(--gl-error)' }}>
                    <AlertCircle size={10} /> Select a payment method
                  </p>
                )}
              </div>
            )}

            {/* Totals */}
            <div style={{ borderTop: '1px solid var(--gl-line)', paddingTop: 12, display: 'grid', gap: 10 }}>
              <div style={{ display: 'grid', gap: 6 }}>
                <div className="gl-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                  <span className="gl-eyebrow" style={{ color: 'var(--gl-ink-faint)' }}>Table / type</span>
                  <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                    {isDeliveryOrder ? 'Delivery' : isPickupOrder ? 'Pickup' : selectedTable}
                  </span>
                </div>
                {isDeliveryOrder && deliveryFee > 0 && (
                  <div className="gl-row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
                    <span className="gl-row" style={{ gap: 4, flexWrap: 'nowrap', fontSize: 12, fontWeight: 700, color: '#1d4ed8' }}>
                      <Truck size={10} /> Delivery {pricingData ? `(${pricingData.distance})` : ''}
                    </span>
                    <span style={{ fontSize: 12, fontWeight: 700, color: '#1d4ed8' }}>+₹{deliveryFee}</span>
                  </div>
                )}
                <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'nowrap' }}>
                  <span className="gl-h3">Settlement</span>
                  <span style={{ fontSize: 23, fontWeight: 800, color: 'var(--gl-accent-hover)', fontVariantNumeric: 'tabular-nums' }}>
                    ₹{total.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Error (non-delivery) */}
              {deliveryError && !isDeliveryOrder && (
                <div className="gl-row" style={{ gap: 8, alignItems: 'flex-start', flexWrap: 'nowrap', background: 'var(--gl-error-soft)', border: '1px solid rgba(220, 38, 38, 0.24)', borderRadius: 'var(--gl-r-sm)', padding: '8px 10px' }}>
                  <AlertCircle size={12} style={{ color: 'var(--gl-error)', flexShrink: 0, marginTop: 1 }} />
                  <p style={{ fontSize: 11, fontWeight: 700, color: 'var(--gl-error)' }}>{deliveryError}</p>
                </div>
              )}

              <button
                onClick={handlePlaceOrder}
                disabled={cart.length === 0 || (isDeliveryOrder && geoLoading)}
                className="gl-btn gl-btn-primary gl-btn-lg gl-btn-block">
                {isDeliveryOrder ? <Truck size={18} /> : isPickupOrder ? <Package size={18} /> : <CheckCircle size={18} />}
                {isDeliveryOrder ? 'Place delivery order' : isPickupOrder ? 'Place pickup order' : 'Place an order'}
              </button>
            </div>

            {/* Success toast */}
            <AnimatePresence>
              {showSuccess && (
                <MotionDiv
                  initial={{ opacity: 0, y: 40, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 40, scale: 0.94 }}
                  style={{
                    position: 'absolute', left: 12, right: 12, bottom: 12, zIndex: 50, overflow: 'hidden',
                    display: 'flex', alignItems: 'center', gap: 10, padding: 14,
                    borderRadius: 'var(--gl-r-md)', background: '#15803d', color: '#ffffff',
                    boxShadow: 'var(--gl-shadow-3)',
                  }}>
                  <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, background: 'rgba(255,255,255,0.5)' }} />
                  <span style={{ width: 34, height: 34, flexShrink: 0, borderRadius: 'var(--gl-r-pill)', display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,0.2)' }}>
                    <CheckCircle size={20} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: 13, fontWeight: 800 }}>
                      {isDeliveryOrder ? 'Delivery order placed' : isPickupOrder ? 'Pickup order placed' : 'Order placed'}
                    </p>
                    <p style={{ fontSize: 10, fontWeight: 600, opacity: 0.9, textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                      {isDeliveryOrder ? 'Rider notified when owner marks paid' : isPickupOrder ? 'Ready at counter when prepared' : 'Sent to owner & manager dashboards'}
                    </p>
                  </div>
                </MotionDiv>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </>
  );
};

export default POS;
