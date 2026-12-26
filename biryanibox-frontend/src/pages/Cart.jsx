import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCart, useAuth } from '../context/useContextHooks';
import { ordersAPI, giftCardsAPI, loyaltyAPI, deliveryPricingAPI, deliveryAPI, paymentsAPI, tablesAPI } from '../services/api';
import { useNavigate } from 'react-router-dom';
import {
  ShoppingBag, Plus, Minus, ArrowRight, ChevronLeft,
  Tag, CheckCircle, XCircle, Gift, Copy, TrendingUp, Loader, Package,
  MapPin, RefreshCw, Clock, ChefHat, Star, Utensils, CheckSquare, CreditCard,
  UtensilsCrossed, Truck, ChevronsDown, ChevronDown, ChevronUp,
  User, Phone, Mail, X, FileText, Check, Send, Gamepad2,
} from 'lucide-react';

import { resolveMenuImage, getLocalMenuImage } from '../utils/menuImage';
import OrderCountdown from '../components/OrderCountdown';
import CancelWindow from '../components/CancelWindow';
import { openRazorpayCheckout } from '../utils/razorpay';
import { rupees } from '../utils/orderBooking';
import SuccessCheck from '../components/micro/SuccessCheck';
import {
  PAYMENT_LABELS,
  getSavedLandingTable,
  getSavedOrderMode,
  getSavedPaymentMethod,
  normalizeOrderMode,
  setSavedLandingTable,
  setSavedOrderMode,
  setSavedPaymentMethod,
} from '../utils/orderPreference';
import '../styles/cart-light.css';

const getItemImage = (item) => resolveMenuImage(item);

// Order-type selector — icon + label kept on one line inside the cart summary.
const ORDER_MODE_OPTIONS = [
  { id: 'dinein',   label: 'Dine-in',  Icon: UtensilsCrossed },
  { id: 'pickup',   label: 'Take Away', Icon: Package },
  { id: 'delivery', label: 'Delivery', Icon: Truck },
];

const KEY_ACTIVE_ORDER = 'bb_active_order';
const saveActiveOrder = (data) => localStorage.setItem(KEY_ACTIVE_ORDER, JSON.stringify(data));
const loadActiveOrder = () => { try { const d = localStorage.getItem(KEY_ACTIVE_ORDER); return d ? JSON.parse(d) : null; } catch { return null; } };
const clearActiveOrder = () => localStorage.removeItem(KEY_ACTIVE_ORDER);

// Opened from WhatsApp's "Add Items" button: the lines picked now merge into
// this table's existing order. A short expiry keeps an old link from hijacking
// a later visit.
const KEY_ADD_TO_ORDER = 'bb_add_to_order';
const ADD_TO_ORDER_TTL = 3 * 60 * 60 * 1000;
const loadAddToOrder = () => {
  try {
    const raw = localStorage.getItem(KEY_ADD_TO_ORDER);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.orderId) return null;
    if (data.savedAt && Date.now() - Number(data.savedAt) > ADD_TO_ORDER_TTL) {
      localStorage.removeItem(KEY_ADD_TO_ORDER);
      return null;
    }
    return data;
  } catch { return null; }
};
const clearAddToOrder = () => { try { localStorage.removeItem(KEY_ADD_TO_ORDER); } catch { /* ignore */ } };

const REWARD_MILESTONE = 1000;
const REWARD_AMOUNT    = 200;

// Default wallet shape until GET /loyalty/rewards answers.
const EMPTY_REWARDS = {
  total_spent: 0, milestone: REWARD_MILESTONE, reward_amount: REWARD_AMOUNT,
  milestones_earned: 0, next_milestone: REWARD_MILESTONE, spend_to_next: REWARD_MILESTONE,
  progress_pct: 0, coupons: [], used_coupons: [], recent_spend: [],
};

// Mirrors the server's reward-code calculation so the cart preview matches the
// amount the order API will price from the code itself.
const couponValueFor = (coupon, base) => {
  if (!coupon) return 0;
  const subtotal = Math.max(0, Number(base) || 0);
  const minOrder = Number(coupon.min_order) || 0;
  if (subtotal <= 0 || subtotal < minOrder) return 0;
  let discount = Number(coupon.amount) || 0;
  const percent = Number(coupon.percent) || 0;
  if (percent > 0) discount = Math.max(discount, (subtotal * percent) / 100);
  if (coupon.max_discount != null) discount = Math.min(discount, Number(coupon.max_discount));
  return Math.round(Math.min(discount, subtotal) * 100) / 100;
};

// ── Order steps — differ by order type ────────────────────────────────────────
// Orders go straight to the kitchen: there is no confirmation hop before cooking.
const DINEIN_STEPS = [
  { key: 'pending',              label: 'Placed',     icon: Package    },
  { key: 'start_cooking',        label: 'Preparing',  icon: ChefHat    },
  { key: 'completed_cooking',    label: 'Ready',      icon: Utensils   },
  { key: 'served',               label: 'Served',     icon: Star       },
  { key: 'paid',                 label: 'Done',       icon: CreditCard },
];
const DELIVERY_STEPS = [
  { key: 'pending',           label: 'Placed',    icon: Package    },
  { key: 'start_cooking',     label: 'Preparing', icon: ChefHat    },
  { key: 'completed_cooking', label: 'Ready',     icon: Utensils   },
  { key: 'dispatched',        label: 'Dispatched',icon: Truck      },
  { key: 'delivered',         label: 'Delivered', icon: MapPin     },
  { key: 'paid',              label: 'Paid',      icon: CreditCard },
];
const PICKUP_STEPS = [
  { key: 'pending',           label: 'Order Placed',   icon: Package    },
  { key: 'start_cooking',     label: 'Preparing',      icon: ChefHat    },
  { key: 'completed_cooking', label: 'Ready to Pickup', icon: Utensils  },
  { key: 'dispatched',        label: 'At Counter',     icon: MapPin     },
  { key: 'paid',              label: 'Collected',      icon: CheckCircle},
];
const DINEIN_STATUS_STEP   = { pending_confirmation:0, pending:0, start_cooking:1, completed_cooking:2, served:3, paid:4 };
const DELIVERY_STATUS_STEP = { pending:0, start_cooking:1, completed_cooking:2, at_counter:2, dispatched:3, delivered:4, paid:5 };
const PICKUP_STATUS_STEP   = { pending:0, start_cooking:1, completed_cooking:2, dispatched:3, paid:4 };
const ORDER_STEPS    = DINEIN_STEPS;   // default fallback
const STATUS_TO_STEP = DINEIN_STATUS_STEP;

// ── Order Bill modal — opened from the tracker's View Bill button ────────────
const OrderBillModal = ({ order, fallbackOrderNumber, fallbackTotal, onClose }) => {
  if (!order) return null;
  const items = order.items || [];
  const money = (n) => `₹${(Number(n) || 0).toFixed(2)}`;
  const qtyOf = (it) => Number(it.quantity) || 1;
  const priceOf = (it) => Number(it.unit_price ?? it.price ?? 0) || 0;
  const itemsSubtotal = items.reduce((sum, it) => sum + priceOf(it) * qtyOf(it), 0);
  const subtotal = Number(order.subtotal) > 0 ? Number(order.subtotal) : itemsSubtotal;
  const coupon = Number(order.coupon_discount) || 0;
  const giftCard = Number(order.gift_card_discount) || 0;
  const tier = Number(order.tier_discount) || 0;
  const deliveryFee = Number(order.delivery_fee) || 0;
  const total = order.total != null ? Number(order.total) : (Number(fallbackTotal) || 0);
  const orderNo = order.order_number || fallbackOrderNumber || '';
  const paymentDone = order.payment_status === 'paid' || order.payment_status === 'refunded' || order.status === 'paid';
  const methodRaw = String(order.payment_method || '').toLowerCase();
  const methodLabel = PAYMENT_LABELS[methodRaw] || (methodRaw === 'mixed' ? 'Mixed' : (methodRaw ? methodRaw.replace(/_/g, ' ').toUpperCase() : '—'));
  const TYPE_LABELS = { 'dine-in': 'Dine-In', dinein: 'Dine-In', pickup: 'Take Away / Pickup', takeaway: 'Take Away / Pickup', delivery: 'Delivery' };
  const typeLabel = TYPE_LABELS[order.order_type] || 'Order';
  const formatWhen = (d) => (d ? new Date(d).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');

  return (
    <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto"
      onClick={onClose} role="dialog" aria-modal="true" aria-label="Order bill">
      <motion.div initial={{ scale: 0.95, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#1a1a1a] border border-white/10 rounded-3xl p-6 my-auto space-y-5 shadow-3xl">

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-primary">AOTMS ERP</p>
            <h3 className="text-xl font-black text-white mt-1">Order Bill</h3>
            <p className="text-xs text-text-muted mt-1">
              {orderNo ? `#${orderNo}` : ''}{order.created_at ? ` · ${formatWhen(order.created_at)}` : ''}
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close bill"
            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-all shrink-0">
            <X size={15} />
          </button>
        </div>

        {/* Order meta */}
        <div className="flex flex-wrap gap-2">
          <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-white/10 bg-white/5 text-white/70">{typeLabel}</span>
          {order.table_number && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-white/10 bg-white/5 text-white/70">Table {order.table_number}</span>
          )}
          {order.customer_name && (
            <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-white/10 bg-white/5 text-white/70">{order.customer_name}</span>
          )}
        </div>

        {/* Items */}
        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 space-y-2">
          {items.length === 0 && <p className="text-xs text-text-muted">No items recorded</p>}
          {items.map((it, i) => {
            const q = qtyOf(it);
            const p = priceOf(it);
            const added = Math.min(q, Math.max(0, Number(it.added_quantity) || 0));
            return (
              <div key={i} className="flex items-start justify-between gap-3 text-xs">
                <span className="min-w-0 text-white/80">
                  <span className="block truncate font-bold">
                    {it.name || 'Item'}{added > 0 ? ` (+${added} added later)` : ''}
                  </span>
                  <span className="block text-[10px] text-text-muted">{q} × {money(p)}</span>
                </span>
                <span className="shrink-0 font-black text-white">{money(p * q)}</span>
              </div>
            );
          })}
        </div>

        {/* Totals */}
        <div className="space-y-1.5 text-xs">
          <div className="flex justify-between text-text-muted">
            <span>Subtotal</span>
            <span className="text-white/80 font-bold">{money(subtotal)}</span>
          </div>
          {coupon > 0 && (
            <div className="flex justify-between text-green-400">
              <span>Coupon discount{order.coupon_code ? ` (${order.coupon_code})` : ''}</span>
              <span className="font-bold">−{money(coupon)}</span>
            </div>
          )}
          {giftCard > 0 && (
            <div className="flex justify-between text-green-400">
              <span>Gift card discount{order.gift_card_code ? ` (${order.gift_card_code})` : ''}</span>
              <span className="font-bold">−{money(giftCard)}</span>
            </div>
          )}
          {tier > 0 && (
            <div className="flex justify-between text-green-400">
              <span>Loyalty discount</span>
              <span className="font-bold">−{money(tier)}</span>
            </div>
          )}
          {deliveryFee > 0 && (
            <div className="flex justify-between text-text-muted">
              <span>Delivery fee</span>
              <span className="text-white/80 font-bold">{money(deliveryFee)}</span>
            </div>
          )}
          <div className="flex justify-between items-center border-t border-white/10 pt-2 mt-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-text-muted">Total</span>
            <span className="text-lg font-black text-primary">{money(total)}</span>
          </div>
        </div>

        {/* Payment */}
        <div className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 ${paymentDone ? 'border-green-500/30 bg-green-500/10' : 'border-yellow-500/30 bg-yellow-500/10'}`}>
          <span className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-text-muted">
            <CreditCard size={13} className={paymentDone ? 'text-green-400' : 'text-yellow-400'} />
            Payment · {methodLabel}
          </span>
          <span className={`text-[10px] font-black uppercase tracking-widest ${paymentDone ? 'text-green-400' : 'text-yellow-400'}`}>
            {paymentDone ? 'Completed' : 'Pending'}
          </span>
        </div>
        {paymentDone && order.paid_at && (
          <p className="-mt-2 text-[10px] font-bold text-text-muted">Paid on {formatWhen(order.paid_at)}</p>
        )}

        <button type="button" onClick={onClose}
          className="w-full py-3 rounded-xl bg-primary text-white text-[10px] font-black uppercase tracking-widest hover:bg-primary/80 transition-all">
          Close
        </button>
      </motion.div>
    </div>
  );
};

// ── Live Order Tracker ─────────────────────────────────────────────────────────
// inline=true → compact banner inside cart page; inline=false → full-page view
const LiveOrderTracker = ({ orderId, orderNumber, placedItems, grandTotal, newCoupon, orderType, knockBell = true, inline = false, onGoToBooking, onAddItems, guest = false, onOrderChanged, initialOrder = null }) => {
  const navigate  = useNavigate();
  const { tableNumber, endTableSession } = useCart();
  // Keep a scanned table session alive so "Back to Menu" returns to /?table=N
  const menuHref = String(tableNumber || '').trim()
    ? `/?table=${encodeURIComponent(String(tableNumber).trim())}`
    : '/';
  const [order,      setOrder]      = useState(initialOrder);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh,setLastRefresh]= useState(new Date());
  const [collapsed,  setCollapsed]  = useState(false);
  const [showBill,   setShowBill]   = useState(false);
  const [paying,     setPaying]     = useState(false);
  const [payError,   setPayError]   = useState('');

  // Pick correct step config based on order type
  const ot = order?.order_type || orderType || 'dine-in';
  const steps    = ot === 'delivery' ? DELIVERY_STEPS : ot === 'pickup' ? PICKUP_STEPS : DINEIN_STEPS;
  const stepMap  = ot === 'delivery' ? DELIVERY_STATUS_STEP : ot === 'pickup' ? PICKUP_STATUS_STEP : DINEIN_STATUS_STEP;
  const currentStep = order ? (stepMap[order.status] ?? 0) : 0;
  const isDone      = order?.status === 'paid' || order?.status === 'served' || order?.status === 'delivered';
  // A cancelled order is finished too — stop polling and stop advertising it.
  const isCancelled = order?.status === 'cancelled';
  const isTerminal  = isDone || isCancelled;
  // Payment is settled either via Razorpay (payment_status) or when staff / the
  // rider close the order as paid at the counter or on delivery.
  // Dine-in is settled at the table — its tracker does not show payment status.
  const paymentMethodRaw = String(order?.payment_method || '').toLowerCase();
  const trackPayment = ot !== 'dine-in' && (paymentMethodRaw === 'card' || paymentMethodRaw === 'upi');
  const paymentDone = order?.payment_status === 'paid' || order?.payment_status === 'refunded' || order?.status === 'paid';
  // Dine-in settles when the waiter / the WhatsApp bill marks the order paid.
  const isPaid      = order?.status === 'paid' || order?.payment_status === 'paid' || order?.payment_status === 'refunded';
  const paymentMethodLabel = (() => {
    const pm = String(order?.payment_method || '').toLowerCase();
    if (PAYMENT_LABELS[pm]) return PAYMENT_LABELS[pm];
    if (pm === 'mixed') return 'Mixed';
    return pm ? pm.replace(/_/g, ' ').toUpperCase() : '';
  })();

  const fetchOrder = useCallback(async (manual = false) => {
    if (!orderId) return;
    if (manual) setRefreshing(true);
    try {
      // Guests have no token — use the public tracker endpoint
      const res = guest ? await ordersAPI.track(orderId) : await ordersAPI.getOne(orderId);
      if (res?.data) setOrder(res.data);
      setLastRefresh(new Date());
    } catch {}
    finally { if (manual) setRefreshing(false); }
  }, [orderId, guest]);

  // Keep polling until the order is settled. Dine-in shows "done" at served for
  // the progress bar, but the bill is only settled at paid — keep watching so
  // the table session is released the moment payment lands (even via WhatsApp).
  useEffect(() => {
    fetchOrder();
    const keepWatching = !isCancelled && !isPaid && (ot === 'dine-in' || !isDone || !paymentDone);
    const id = setInterval(() => { if (keepWatching) fetchOrder(); }, 12000);
    return () => clearInterval(id);
  }, [fetchOrder, isCancelled, isDone, paymentDone, isPaid, ot]);

  // A dine-in table keeps its active order on the device until the bill is paid;
  // only then (or on cancel) is it cleared.
  const shouldClearActive = isCancelled || isPaid || (ot !== 'dine-in' && isDone);
  useEffect(() => { if (shouldClearActive) clearActiveOrder(); }, [shouldClearActive]);

  // Bill paid → end the scanned table QR session so the device returns to free mode.
  useEffect(() => {
    if (isPaid && String(tableNumber || '').trim()) endTableSession();
  }, [isPaid, tableNumber, endTableSession]);

  const displayItems   = (order?.items?.length ? order.items : placedItems) || [];
  // Pickup-specific status message (delivery style)
  const pickupStatusMsg = {
    pending:           '⏳ Order received — kitchen will start shortly',
    start_cooking:     '🔥 Chef is preparing your order',
    completed_cooking: '✅ Your order is ready at the counter!',
    at_counter:        '🏪 Your order is packed and at the counter!',
    dispatched:        '📦 Order is packed and waiting at the counter',
    paid:              '🎉 Picked up! Thank you for choosing AOTMS ERP',
  };
  const displayTotal   = order?.total ?? grandTotal;
  const displayOrderNum = order?.order_number || orderNumber;

  // Flip the tracker to its cancelled state immediately — the next poll would
  // say the same thing, a minute later than the customer deserves.
  const handleCancelDone = (mode, data) => {
    if (mode === 'change') { onOrderChanged?.(mode, data); return; }
    setOrder(prev => ({
      ...(prev || {}),
      status: 'cancelled',
      can_cancel: false,
      cancel_seconds_left: 0,
    }));
  };

  // "Go to Payment": open Razorpay for this same order and verify it, then
  // refresh so the tracker flips to Payment Status: Completed + View Bill.
  const handlePayNow = async () => {
    if (!orderId || paying) return;
    setPaying(true);
    setPayError('');
    try {
      const { data: session } = await paymentsAPI.create(orderId);
      const gateway = await openRazorpayCheckout({
        session,
        customer: {
          name:  order?.customer_name  || '',
          email: order?.customer_email || '',
          phone: order?.customer_phone || '',
        },
        description: `Order ${order?.order_number || orderNumber || ''}`.trim(),
      });
      if (gateway?.dismissed) {
        setPayError('Payment was not completed. Tap “Proceed to Payment” to try again.');
        return;
      }
      await paymentsAPI.verify({
        order_id:            orderId,
        razorpay_order_id:   gateway.razorpay_order_id,
        razorpay_payment_id: gateway.razorpay_payment_id,
        razorpay_signature:  gateway.razorpay_signature,
      });
      await fetchOrder(true);
    } catch (err) {
      setPayError(err?.message || 'Payment could not be completed. Please try again.');
    } finally {
      setPaying(false);
    }
  };

  // ── INLINE mode: compact tracker banner shown inside the cart page ──────────
  if (inline) {
    return (
      <div className="bg-secondary/40 border border-primary/30 rounded-3xl overflow-hidden">
        {/* Header row */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-primary/20 flex items-center justify-center">
              <MapPin size={14} className="text-primary" />
            </div>
            <div>
              <p className="text-[10px] font-black uppercase tracking-widest text-primary">Live Order Tracking</p>
              <p className="text-xs text-white/60 font-bold">{displayOrderNum ? `#${displayOrderNum}` : 'Processing…'}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => fetchOrder(true)} disabled={refreshing}
              className="text-primary/60 hover:text-primary transition-colors">
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
            </button>
            <button onClick={() => setCollapsed(c => !c)}
              className="text-white/30 hover:text-white transition-colors">
              {collapsed ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {!collapsed && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="overflow-hidden"
            >
              <div className="p-5 space-y-4">
                {/* Progress bar */}
                <div className="flex items-center justify-between relative">
                  <div className="absolute top-4 left-0 right-0 h-0.5 bg-white/10 z-0" />
                  <motion.div className="absolute top-4 left-0 h-0.5 bg-primary z-0"
                    initial={{ width: '0%' }}
                    animate={{ width: `${(currentStep / (steps.length - 1)) * 100}%` }}
                    transition={{ duration: 0.8 }} />
                  {steps.map((step, idx) => {
                    const Icon = step.icon;
                    const done   = idx < currentStep;
                    const active = idx === currentStep;
                    return (
                      <div key={idx} className="flex flex-col items-center gap-1.5 z-10">
                        <motion.div animate={active ? { scale: [1, 1.15, 1] } : {}} transition={{ repeat: Infinity, duration: 2 }}
                          className={`relative w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all micro-step-circle ${done ? 'bg-primary border-primary' : active ? 'bg-primary border-primary shadow-lg shadow-primary/40 micro-step-active-ring' : 'bg-secondary border-white/20'}`}>
                          <Icon size={13} className={done || active ? 'text-white' : 'text-text-muted'} />
                          {done && (
                            <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-primary flex items-center justify-center micro-step-done-icon" aria-hidden="true">
                              <Check size={8} strokeWidth={3} className="text-white" />
                            </span>
                          )}
                        </motion.div>
                        <span className={`hidden text-center text-[8px] font-black uppercase tracking-wider sm:block micro-step-label ${active ? 'text-primary' : done ? 'text-white/50' : 'text-text-muted'}`}>
                          {step.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Six labels never fit on a phone — name the current step instead */}
                <p key={steps[currentStep]?.label} className="micro-fade-up -mt-2 text-center text-[9px] font-black uppercase tracking-widest text-primary sm:hidden">
                  {steps[currentStep]?.label}
                </p>

                {/* Live minute/second counter */}
                <OrderCountdown order={order} />

                {/* Two-minute cancel / change window */}
                {order && <CancelWindow order={order} onDone={handleCancelDone} className="mt-2" />}

                {/* Items summary */}
                <div className="bg-white/5 rounded-2xl p-3 space-y-1.5">
                  {displayItems.slice(0, 3).map((item, i) => {
                    const qty = item.quantity || 1;
                    const added = Math.min(qty, Math.max(0, Number(item.added_quantity) || 0));
                    return (
                      <div key={i} className="flex justify-between items-center gap-2 text-xs">
                        <span className="text-white/70 truncate flex items-center gap-1.5 min-w-0">
                          <span className="truncate">{item.name || 'Item'}</span>
                          {added > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40 shrink-0">
                              +{added} added later
                            </span>
                          )}
                        </span>
                        <span className="text-text-muted font-bold shrink-0">×{qty}</span>
                      </div>
                    );
                  })}
                  {displayItems.length > 3 && (
                    <p className="text-[10px] text-text-muted">+{displayItems.length - 3} more items</p>
                  )}
                  {(order?.removed_items || []).length > 0 && (
                    <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-2.5 py-2 space-y-1">
                      <p className="text-[8px] font-black uppercase tracking-widest text-red-300">Removed — not available</p>
                      {(order.removed_items || []).map((r, i) => (
                        <div key={r.id || i} className="flex justify-between gap-2 text-[11px] text-red-200/80">
                          <span className="line-through truncate">{r.name || 'Item'}</span>
                          <span className="font-bold shrink-0">×{r.quantity || 1}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="border-t border-white/10 pt-1.5 flex justify-between font-black text-xs">
                    <span className="text-white/50">Total</span>
                    <span className="text-primary">₹{typeof displayTotal === 'number' ? displayTotal.toFixed(2) : '—'}</span>
                  </div>
                </div>

                {/* Pickup/Delivery status message */}
                {order && ot === 'pickup' && order.status && pickupStatusMsg[order.status] && (
                  <div key={order.status} className="micro-fade-up bg-primary/10 border border-primary/20 rounded-xl p-3 text-xs text-primary font-bold text-center">
                    {pickupStatusMsg[order.status]}
                  </div>
                )}

                {/* Order type color badge */}
                {(() => {
                  const ts = { 'dine-in': { label: '🍽 Dine-In', cls: 'bg-purple-500/20 border-purple-500/40 text-purple-300' }, pickup: { label: '📦 Pickup', cls: 'bg-amber-500/20 border-amber-500/40 text-amber-300' }, delivery: { label: '🚗 Delivery', cls: 'bg-blue-500/20 border-blue-500/40 text-blue-300' } };
                  const style = ts[ot] || ts['dine-in'];
                  return (
                    <div className="flex justify-center">
                      <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${style.cls}`}>{style.label}</span>
                    </div>
                  );
                })()}

                {/* Payment status — completed opens the bill, pending goes to payment (not for dine-in) */}
                {order && !isCancelled && trackPayment && (
                  <div key={paymentDone ? 'paid' : 'pending'} className={`micro-fade-up rounded-xl border px-3 py-2.5 space-y-2 ${paymentDone ? 'bg-green-500/10 border-green-500/30' : 'bg-yellow-500/10 border-yellow-500/30'}`}>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className={`flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest ${paymentDone ? 'text-green-400' : 'text-yellow-400'}`}>
                        <CreditCard size={12} className={paymentDone ? 'micro-icon-pop' : ''} /> Payment Status: {paymentDone ? 'Completed' : 'Incomplete'}
                      </span>
                      {paymentDone ? (
                        <button onClick={() => setShowBill(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/15 px-2.5 py-1.5 text-[9px] font-black uppercase tracking-widest text-primary hover:bg-primary/25 transition-all">
                          <FileText size={11} /> View Bill
                        </button>
                      ) : (
                        <button onClick={handlePayNow} disabled={paying}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-[9px] font-black uppercase tracking-widest text-white hover:bg-primary/80 transition-all disabled:opacity-60">
                          <CreditCard size={11} /> {paying ? 'Opening…' : 'Proceed to Payment'}
                        </button>
                      )}
                    </div>
                    {payError && <p className="text-[10px] font-bold text-red-400 micro-shake">{payError}</p>}
                  </div>
                )}

                {/* Delivery door instruction */}
                {ot === 'delivery' && (
                  <div className={`rounded-xl px-3 py-2 border text-[11px] font-bold text-center ${knockBell ? 'bg-blue-500/10 border-blue-500/30 text-blue-300' : 'bg-white/5 border-white/20 text-white/60'}`}>
                    {knockBell ? '🔔 Rider will ring bell / knock on door' : '🤫 Rider will leave at door — Do Not Disturb'}
                  </div>
                )}

                {/* Pending confirmation banner */}
                {order?.status === 'pending_confirmation' && (
                  <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-3 text-xs text-yellow-400 font-bold text-center animate-pulse">
                    ⏰ Waiting for restaurant confirmation — up to 10 minutes. Please hold on!
                  </div>
                )}

                {isCancelled ? (
                  <div className="flex items-center gap-2 text-red-500 text-xs font-black">
                    <XCircle size={14} /> This order was cancelled — please order again or talk to our staff.
                  </div>
                ) : isDone && (
                  <div className="flex items-center gap-2 text-green-400 text-xs font-black">
                    <CheckCircle size={14} /> Order Complete! Thank you 🙏
                  </div>
                )}

                {/* Actions */}
                <div className="flex gap-2">
                  {onGoToBooking && (
                    <button onClick={onGoToBooking}
                      className="flex-1 py-3 bg-primary text-white rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-1.5 hover:bg-primary/80 transition-all">
                      <ChevronsDown size={13} /> Go to Booking
                    </button>
                  )}
                  {/* <button onClick={() => navigate('/menu/')}
                    className="flex-1 py-3 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-white/60 hover:text-white hover:bg-white/10 transition-all flex items-center justify-center gap-1.5">
                    + Add Items <ArrowRight size={12} />
                  </button> */}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {showBill && order && (
          <OrderBillModal order={order} fallbackOrderNumber={displayOrderNum} fallbackTotal={grandTotal} onClose={() => setShowBill(false)} />
        )}
      </div>
    );
  }

  // ── FULL PAGE mode (when cart is empty and only tracking is shown) ──────────
  return (
    <div className="cart-page min-h-screen pt-28 px-6 pb-12 md:px-12">
      <div className="max-w-2xl mx-auto space-y-8">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <MapPin size={18} className="text-primary" />
            <span className="text-xs font-black uppercase tracking-widest text-white">Order Tracking</span>
          </div>
          <button onClick={() => fetchOrder(true)} disabled={refreshing}
            className="flex items-center gap-2 text-primary text-xs font-black uppercase tracking-widest hover:opacity-80 transition-opacity">
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>

        {/* Progress */}
        <div className="bg-secondary/40 border border-white/5 rounded-3xl p-6">
          <div className="flex items-center justify-between relative">
            <div className="absolute top-5 left-0 right-0 h-0.5 bg-white/10 z-0" />
            <motion.div className="absolute top-5 left-0 h-0.5 bg-primary z-0"
              initial={{ width: '0%' }}
              animate={{ width: `${(currentStep / (steps.length - 1)) * 100}%` }}
              transition={{ duration: 0.8 }} />
            {steps.map((step, idx) => {
              const Icon = step.icon;
              const done    = idx < currentStep;
              const active  = idx === currentStep;
              return (
                <div key={idx} className="flex flex-col items-center gap-2 z-10">
                  <motion.div animate={active ? { scale: [1, 1.15, 1] } : {}} transition={{ repeat: Infinity, duration: 2 }}
                    className={`relative w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all micro-step-circle ${done ? 'bg-primary border-primary' : active ? 'bg-primary border-primary shadow-lg shadow-primary/40 micro-step-active-ring' : 'bg-secondary border-white/20'}`}>
                    <Icon size={16} className={done || active ? 'text-white' : 'text-text-muted'} />
                    {done && (
                      <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-primary flex items-center justify-center micro-step-done-icon" aria-hidden="true">
                        <Check size={9} strokeWidth={3} className="text-white" />
                      </span>
                    )}
                  </motion.div>
                  <span className={`hidden text-center text-[9px] font-black uppercase tracking-widest sm:block micro-step-label ${active ? 'text-primary' : done ? 'text-white/60' : 'text-text-muted'}`}>
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Six labels never fit on a phone — name the current step instead */}
          <p key={steps[currentStep]?.label} className="micro-fade-up mt-3 text-center text-[10px] font-black uppercase tracking-widest text-primary sm:hidden">
            {steps[currentStep]?.label}
          </p>
        </div>

        {/* Live minute/second counter */}
        <OrderCountdown order={order} />

        {/* Two-minute cancel / change window */}
        {order && <CancelWindow order={order} onDone={handleCancelDone} className="mt-2" />}

        {/* Pickup status message (full page) */}
        {order && ot === 'pickup' && order.status && pickupStatusMsg[order.status] && (
          <div key={order.status} className="micro-fade-up bg-primary/10 border border-primary/30 rounded-2xl p-4 text-sm text-primary font-black text-center">
            {pickupStatusMsg[order.status]}
          </div>
        )}

        {/* Order type color badge (full page) */}
        {(() => {
          const ts = { 'dine-in': { label: '🍽 Dine-In', cls: 'bg-purple-500/20 border-purple-500/40 text-purple-300' }, pickup: { label: '📦 Pickup', cls: 'bg-amber-500/20 border-amber-500/40 text-amber-300' }, delivery: { label: '🚗 Delivery', cls: 'bg-blue-500/20 border-blue-500/40 text-blue-300' } };
          const style = ts[ot] || ts['dine-in'];
          return (
            <div className="flex justify-center">
              <span className={`px-5 py-2 rounded-full text-xs font-black uppercase tracking-widest border ${style.cls}`}>{style.label}</span>
            </div>
          );
        })()}

        {/* Delivery door instruction (full page) */}
        {ot === 'delivery' && (
          <div className={`rounded-2xl px-5 py-3 border text-sm font-bold text-center ${knockBell ? 'bg-blue-500/10 border-blue-500/30 text-blue-300' : 'bg-white/5 border-white/20 text-white/60'}`}>
            {knockBell ? '🔔 Rider will ring bell / knock on door' : '🤫 Rider will leave at door — Do Not Disturb'}
          </div>
        )}

        {/* Order card */}
        <div className="bg-secondary/40 border border-white/10 rounded-3xl p-6 space-y-4">
          <div className="flex items-start justify-between">
            <p className="text-primary font-black text-sm tracking-widest">{displayOrderNum ? `ORD_${displayOrderNum}` : 'Processing...'}</p>
            <div className="flex items-center gap-1.5 text-text-muted text-xs">
              <Clock size={12} />
              <span>{lastRefresh.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
          </div>
          <div className="space-y-2">
            {displayItems.map((item, i) => {
              const qty = item.quantity || 1;
              const added = Math.min(qty, Math.max(0, Number(item.added_quantity) || 0));
              return (
                <div key={i} className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-white/80 truncate flex items-center gap-1.5 min-w-0">
                    <span className="truncate">{item.name || item.menu_item_id?.name || 'Item'}</span>
                    {added > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[8px] font-black uppercase tracking-wider bg-blue-500/20 text-blue-300 border border-blue-500/40 shrink-0">
                        +{added} added later
                      </span>
                    )}
                  </span>
                  <span className="text-text-muted font-bold shrink-0">×{qty}</span>
                </div>
              );
            })}
          </div>
          {(order?.removed_items || []).length > 0 && (
            <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-3.5 space-y-1.5">
              <p className="text-[9px] font-black uppercase tracking-widest text-red-300">Removed — not available</p>
              {(order.removed_items || []).map((r, i) => (
                <div key={r.id || i} className="flex items-center justify-between gap-2 text-xs text-red-200/80">
                  <span className="line-through truncate">{r.name || 'Item'}</span>
                  <span className="font-bold shrink-0">×{r.quantity || 1}</span>
                </div>
              ))}
            </div>
          )}
          <div className="border-t border-white/10 pt-4 flex items-center justify-between">
            <span className="text-white/60 font-bold text-sm">Total</span>
            <span className="text-primary font-black text-lg">₹{typeof displayTotal === 'number' ? displayTotal.toFixed(2) : '—'}</span>
          </div>
        </div>

        <AnimatePresence>
          {newCoupon && (
            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
              className="bg-gradient-to-br from-primary/20 to-yellow-500/10 border border-primary/40 rounded-3xl p-6 space-y-4">
              <div className="text-3xl text-center">🎉</div>
              <h3 className="text-xl font-black text-white text-center">₹200 Reward Unlocked!</h3>
              <p className="text-text-muted text-sm text-center">You crossed <span className="text-primary font-bold">₹{REWARD_MILESTONE}</span> in orders!</p>
              <div className="bg-bg-main/70 border border-primary/30 rounded-2xl p-4 text-center">
                <p className="text-primary font-black text-lg tracking-widest">{newCoupon.code}</p>
                <p className="text-text-muted text-xs mt-1">Saves up to ₹{REWARD_AMOUNT} · One-time use</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {isCancelled ? (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6 space-y-2">
            <XCircle size={40} className="mx-auto text-red-500" />
            <p className="font-black text-white text-lg">Order Cancelled</p>
            <p className="text-text-muted text-sm">This order was cancelled. Please place a new one or talk to our staff.</p>
          </motion.div>
        ) : isDone && (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="text-center py-6 space-y-2">
            <CheckCircle size={40} className="mx-auto text-green-400" />
            <p className="font-black text-white text-lg">Order Complete!</p>
            <p className="text-text-muted text-sm">Thank you for dining with us 🙏</p>
          </motion.div>
        )}

        {/* Payment status — completed opens the bill, pending goes to payment (not for dine-in) */}
        {order && !isCancelled && trackPayment && (
          <div key={paymentDone ? 'paid' : 'pending'} className={`micro-fade-up rounded-3xl border p-5 space-y-3 ${paymentDone ? 'bg-green-500/10 border-green-500/30' : 'bg-yellow-500/10 border-yellow-500/30'}`}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${paymentDone ? 'bg-green-500/20' : 'bg-yellow-500/20'}`}>
                  <CreditCard size={16} className={paymentDone ? 'text-green-400 micro-icon-pop' : 'text-yellow-400'} />
                </div>
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Payment Status</p>
                  <p className={`text-base font-black ${paymentDone ? 'text-green-400' : 'text-yellow-400'}`}>
                    {paymentDone ? 'Completed' : 'Incomplete'}
                  </p>
                </div>
              </div>
              {paymentMethodLabel && (
                <span className="px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border border-white/10 bg-white/5 text-white/70">
                  {paymentMethodLabel}
                </span>
              )}
            </div>

            {payError && (
              <p className="micro-shake rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-[11px] font-bold text-red-400">{payError}</p>
            )}

            {paymentDone ? (
              <button onClick={() => setShowBill(true)}
                className="w-full py-3.5 rounded-2xl border border-primary/40 bg-primary/15 text-primary text-xs font-black uppercase tracking-widest hover:bg-primary/25 transition-all flex items-center justify-center gap-2">
                <FileText size={14} /> View Bill
              </button>
            ) : (
              <button onClick={handlePayNow} disabled={paying}
                className="w-full py-3.5 rounded-2xl bg-primary text-white text-xs font-black uppercase tracking-widest hover:bg-primary/80 transition-all disabled:opacity-60 flex items-center justify-center gap-2">
                <CreditCard size={14} /> {paying ? 'Opening payment…' : 'Proceed to Payment'}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-3">
          {onAddItems && !isTerminal && (ot === 'pickup' || ot === 'delivery') && (
            <button onClick={onAddItems} className="flex-1 whitespace-nowrap py-4 bg-white/5 border border-white/10 rounded-2xl text-xs font-black uppercase tracking-widest text-white hover:bg-white/10 transition-all flex items-center justify-center gap-2">
              <Plus size={14} /> Add Items
            </button>
          )}
          {!isCancelled && !isDone && (
            <button
              onClick={() => navigate('/games', { state: { returnTo: orderId ? `/track/${orderId}` : '/cart' } })}
              className="flex-1 whitespace-nowrap py-4 bg-white/5 border border-primary/40 rounded-2xl text-xs font-black uppercase tracking-widest text-primary hover:bg-primary/10 transition-all flex items-center justify-center gap-2"
            >
              <Gamepad2 size={14} /> Games
            </button>
          )}
          <button onClick={() => navigate(menuHref)} className="flex-1 whitespace-nowrap py-4 btn-primary rounded-2xl text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2">
            Back to Menu <ArrowRight size={14} />
          </button>
        </div>

        {showBill && order && (
          <OrderBillModal order={order} fallbackOrderNumber={displayOrderNum} fallbackTotal={grandTotal} onClose={() => setShowBill(false)} />
        )}
      </div>
    </div>
  );
};

// ── Order Success Banner ───────────────────────────────────────────────────────
const ORDER_TYPE_STYLES = {
  dinein:   { label: '🍽 Dine-In',   bg: 'bg-purple-500/20', border: 'border-purple-500/40', text: 'text-purple-300' },
  pickup:   { label: '📦 Pickup',    bg: 'bg-amber-500/20',  border: 'border-amber-500/40',  text: 'text-amber-300'  },
  delivery: { label: '🚗 Delivery',  bg: 'bg-blue-500/20',   border: 'border-blue-500/40',   text: 'text-blue-300'   },
};

const OrderSuccessBanner = ({ orderNum, orderType = 'dinein', knockBell = true, order, onTrack, onAddItems, onGames, payment, paying, onPay, onOrderChanged, awaitingPayment = false }) => {
  const typeStyle = ORDER_TYPE_STYLES[orderType] || ORDER_TYPE_STYLES.dinein;
  return (
  <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }}
    className={`rounded-3xl p-8 text-center space-y-4 border ${awaitingPayment ? 'bg-amber-500/10 border-amber-500/30' : 'bg-green-500/10 border-green-500/30'}`}>
    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }}>
      {payment?.status === 'failed'
        ? <SuccessCheck size={56} variant="fail" label="Payment failed" />
        : awaitingPayment
          ? <CreditCard size={56} className="mx-auto text-amber-400" />
          : <SuccessCheck size={56} variant="success" label="Order placed successfully" />}
    </motion.div>
    {awaitingPayment ? (
      <>
        <h2 className="text-2xl font-black text-white">Complete Payment to Place Your Order</h2>
        <p className="text-white/60">Your {orderType === 'delivery' ? 'delivery' : 'take away'} order <span className="text-primary font-black">#{orderNum}</span> is reserved. It will be sent to the kitchen only after your payment is confirmed.</p>
      </>
    ) : (
      <>
        <h2 className="text-2xl font-black text-white">Order Placed Successfully!</h2>
        <p className="text-white/60">Your order <span className="text-primary font-black">#{orderNum}</span> is confirmed and is being processed.</p>
      </>
    )}

    {/* Order type color badge */}
    <div className="flex justify-center">
      <span className={`px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-widest border ${typeStyle.bg} ${typeStyle.border} ${typeStyle.text}`}>
        {typeStyle.label}
      </span>
    </div>

    {/* Delivery: show door instruction */}
    {orderType === 'delivery' && (
      <div className={`rounded-xl px-4 py-3 border text-xs font-bold text-center ${knockBell ? 'bg-blue-500/10 border-blue-500/30 text-blue-300' : 'bg-white/5 border-white/20 text-white/60'}`}>
        {knockBell ? '🔔 Rider will ring bell / knock on door' : '🤫 Rider will leave at door — Do Not Disturb'}
      </div>
    )}

    {/* No ETA clock on the just-placed banner — the live countdown lives on the
        tracker. Here only the 2-minute change / cancel window is shown. */}
    {order && !awaitingPayment && <CancelWindow order={order} onDone={onOrderChanged} className="text-left" />}

    {/* Online payment — the order is already with the kitchen, so this panel
        stays useful whether the modal was completed or dismissed. */}
    {payment && (payment.status === 'paid' ? (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-xs font-black text-green-400 micro-fade-up">
        <CheckCircle size={15} className="micro-icon-pop" />
        Paid ₹{Number(payment.amount || 0).toFixed(2)}{payment.method ? ` · ${String(payment.method).toUpperCase()}` : ''}
      </div>
    ) : (
      <div className={`rounded-2xl border p-4 text-left space-y-2.5 ${payment.status === 'failed' ? 'border-red-500/30 bg-red-500/10 micro-shake' : 'border-yellow-500/30 bg-yellow-500/10'}`}>
        <p className={`flex items-center gap-2 text-[10px] font-black uppercase tracking-widest ${payment.status === 'failed' ? 'text-red-400' : 'text-yellow-400'}`}>
          <CreditCard size={14} /> Payment pending{payment.amount ? ` · ₹${Number(payment.amount).toFixed(2)}` : ''}
          {payment.mode === 'test' && (
            <span className="ml-auto shrink-0 whitespace-nowrap rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2 py-0.5 text-[9px] tracking-widest">Test mode</span>
          )}
        </p>
        <p className="text-[11px] font-medium text-white/60 leading-relaxed">
          {payment.message || 'Complete the payment to place this order.'}
        </p>
        <button onClick={onPay} disabled={paying}
          className="w-full py-2.5 rounded-xl bg-primary text-white text-[10px] font-black uppercase tracking-widest hover:bg-primary-hover transition-all disabled:opacity-60">
          {paying ? 'Opening payment…' : 'Pay now'}
        </button>
      </div>
    ))}

    {/* Next steps: add more items, track order, or play games while waiting.
        Hidden while a prepaid payment is pending — the order is not placed yet. */}
    {!awaitingPayment && (
      <div className="flex gap-3 justify-center mt-4 flex-wrap">
        <button onClick={onAddItems} className="px-6 py-3 whitespace-nowrap bg-white/5 border border-white/10 text-white font-black text-xs uppercase tracking-widest rounded-full hover:bg-white/10 transition-all flex items-center gap-1.5">
          <Plus size={14} /> Add Items
        </button>
        <button onClick={onTrack} className="px-7 py-3 whitespace-nowrap bg-primary text-white font-black text-xs uppercase tracking-widest rounded-full hover:bg-primary-hover transition-all">
          Track Order
        </button>
        {onGames && (
          <button onClick={onGames} className="px-6 py-3 whitespace-nowrap bg-white/5 border border-primary/40 text-primary font-black text-xs uppercase tracking-widest rounded-full hover:bg-primary/10 transition-all flex items-center gap-1.5">
            <Gamepad2 size={14} /> Games
          </button>
        )}
      </div>
    )}
  </motion.div>
  );
};

// ── Main Cart ─────────────────────────────────────────────────────────────────
const Cart = () => {
  const { cart, addToCart, removeFromCart, removeLines, clearCart, total, tableNumber, tableToken, releaseTableSession } = useCart();
  const { user }  = useAuth();
  const navigate  = useNavigate();
  const userId    = user?._id || user?.id || user?.email || null;
  const bookingRef = useRef(null);

  // "Back to menu" after scanning a table QR must return to that table's menu,
  // never to the marketing landing page.
  const menuHref = String(tableNumber || '').trim()
    ? `/?table=${encodeURIComponent(String(tableNumber).trim())}`
    : '/';

  const [rewards,       setRewards]       = useState(EMPTY_REWARDS);
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponInput,   setCouponInput]   = useState('');
  const [couponError,   setCouponError]   = useState('');
  const [placing,       setPlacing]       = useState(false);
    // Place-order micro-interaction: idle -> launching (plane) -> placed (check)
    const [orderFx,       setOrderFx]       = useState('idle');
    const fxTimersRef = useRef([]);
    useEffect(() => () => {
      fxTimersRef.current.forEach((t) => window.clearTimeout(t));
    }, []);
  const [newCoupon,     setNewCoupon]     = useState(null);
  // A scanned table QR pins the order to dine-in; a plain visit uses the choice
  // made when entering the menu (Take away by default).
  const [orderMode,     setOrderMode]     = useState(() => (
    String(tableNumber || '').trim() ? 'dinein' : (getSavedOrderMode() || 'pickup')
  )); // 'dinein' | 'pickup' | 'delivery'
  const [selectedTable, setSelectedTable] = useState(() => getSavedLandingTable() || '');
  // Add-on from WhatsApp: { orderId, table, savedAt } while a table bill is being topped up
  const [addToOrder, setAddToOrder] = useState(() => loadAddToOrder());
  const [deliveryAddr,  setDeliveryAddr]  = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  // "Current Location" delivery picker — GPS address fetched from coordinates (no map shown)
  const [locating,      setLocating]      = useState(false);
  const [locationError, setLocationError] = useState('');
  const [locCoords,     setLocCoords]     = useState(null); // { lat, lng } | null
  // Dine-in from the website (no table QR) is accepted only near the restaurant:
  // the device location is captured before placing and checked on the server.
  const [dineInCoords,  setDineInCoords]  = useState(null); // { lat, lng } | null
  const [dineInLocating, setDineInLocating] = useState(false);

  // Contact form shown before the order is sent to the kitchen
  const [showContact,   setShowContact]   = useState(false);
  const [contactName,   setContactName]   = useState('');
  const [contactPhone,  setContactPhone]  = useState('');
  const [contactEmail,  setContactEmail]  = useState('');
  const [contactError,  setContactError]  = useState('');

  // Guests order without an account — the table session is enough for dine-in,
  // and their name/phone are captured on the order itself for take away and
  // delivery too.
  const tableSession = String(tableNumber || '').trim();
  // A table binding means this device came from a table QR — dine-in only.
  const qrSession    = !!tableSession;
  const isGuest       = !user;
  // Dine-in is settled at the table, so only take away and delivery ask for a method.
  const needsPayment  = orderMode !== 'dinein';

  // The add-on link only applies to the order type (and table, for dine-in) it was sent for.
  const activeAddToOrder = (() => {
    if (!addToOrder?.orderId) return null;
    const wantMode = normalizeOrderMode(addToOrder.mode) || 'dinein';
    if (orderMode !== wantMode) return null;
    if (wantMode === 'dinein') {
      const wantTable = String(addToOrder.table || '').match(/\d+/)?.[0] || '';
      const haveTable = String(tableSession || '').match(/\d+/)?.[0] || '';
      if (wantTable && haveTable && wantTable !== haveTable) return null;
    }
    return addToOrder;
  })();

  // The contact form can be dismissed with Escape as well as Cancel / ✕
  useEffect(() => {
    if (!showContact) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !placing) { setShowContact(false); setContactError(''); }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showContact, placing]);

  const [knockBell,     setKnockBell]     = useState(true);  // true = ring bell, false = do not disturb
  const [orderError,    setOrderError]    = useState('');
  const [pickupExtraItems, setPickupExtraItems] = useState(''); // extra items for pickup confirmation
  const [paymentMethod, setPaymentMethod] = useState(() => getSavedPaymentMethod() || '');   // 'cash' | 'card' | 'upi'

  // Tables for dine-in picked without a QR scan (landing-page Dine-in)
  const [floorTables,    setFloorTables]    = useState([]);
  const [tablesLoading,  setTablesLoading]  = useState(false);
  const [tablesError,    setTablesError]    = useState('');
  const [tablesReloadKey, setTablesReloadKey] = useState(0);

  // ── Delivery pricing (dynamic) ────────────────────────────────────────────
  const [pricingData,    setPricingData]    = useState(null);
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError,   setPricingError]   = useState('');
  const [pricingRetryKey, setPricingRetryKey] = useState(0);
  const pricingTimerRef = useRef(null);

  // Gift card state
  const [giftInput,      setGiftInput]      = useState('');
  const [giftError,      setGiftError]      = useState('');
  const [appliedGift,    setAppliedGift]    = useState(null); // { code, balance, applied }
  const [giftLoading,    setGiftLoading]    = useState(false);
  const [giftAmountInput,setGiftAmountInput]= useState(''); // partial amount user wants to use

  // Loyalty tier discount
  const [loyaltyTier,   setLoyaltyTier]   = useState(null); // 'Bronze'|'Silver'|'Gold'
  const [tierPct,       setTierPct]       = useState(0);

  // Success state
  const [showSuccess,      setShowSuccess]      = useState(false);
  const [placedOrderId,    setPlacedOrderId]    = useState(() => { const s = loadActiveOrder(); return s?.orderId  || null; });
  const [placedOrderNum,   setPlacedOrderNum]   = useState(() => { const s = loadActiveOrder(); return s?.orderNum || ''; });
  const [placedItemsSnap,  setPlacedItemsSnap]  = useState(() => { const s = loadActiveOrder(); return s?.items   || []; });
  const [placedTotal,      setPlacedTotal]      = useState(() => { const s = loadActiveOrder(); return s?.total   || 0; });
  // showTracker always starts false — user must explicitly click "Track Order" on the success banner
  // This prevents auto-redirecting to tracker when user just navigates to /cart
  const [showTracker, setShowTracker] = useState(false);
  const [placedOrderType,  setPlacedOrderType]  = useState(() => {
    const s = loadActiveOrder();
    const saved = String(s?.orderType || '').trim();
    return saved || 'dinein';
  });
  const [placedKnockBell,  setPlacedKnockBell]  = useState(true);
  const [placedCreatedAt,  setPlacedCreatedAt]  = useState(null);
  const [placedEtaMinutes, setPlacedEtaMinutes] = useState(null);
  const [placedDistanceKm, setPlacedDistanceKm] = useState(null);
  // Online payment state for the just-placed order (card / UPI only)
  const [paying,           setPaying]           = useState(false);
  const [placedPayment,    setPlacedPayment]    = useState(null); // { status, method, amount, message }
  const [placedPaymentMethod, setPlacedPaymentMethod] = useState(''); // 'cash' | 'card' | 'upi'
  // True when the server parked the order in awaiting_payment (prepaid order).
  const [placedAwaitingPayment, setPlacedAwaitingPayment] = useState(false);
  // Cancelled order handed straight to the tracker so it opens in its cancelled
  // state instead of flashing the pending steps while the first poll answers.
  const [cancelledSeed,    setCancelledSeed]    = useState(null);
  // Set after "Change order" puts the cancelled order's lines back in the cart.
  const [changeNotice,     setChangeNotice]     = useState('');

  const loadRewards = useCallback(async () => {
    if (!user) { setRewards(EMPTY_REWARDS); return EMPTY_REWARDS; }
    try {
      const r = await loyaltyAPI.rewards();
      const data = r?.data;
      if (data) { setRewards(data); return data; }
    } catch { /* keep the last snapshot — the order API re-validates every code */ }
    return null;
  }, [user]);

  useEffect(() => {
    if (userId) loadRewards();
    else setRewards(EMPTY_REWARDS);
    setAppliedCoupon(null); setCouponInput(''); setCouponError('');
  }, [userId, loadRewards]);

  // Load loyalty tier for discount
  useEffect(() => {
    if (!user) return;
    const uid = user._id || user.id;
    loyaltyAPI.get(uid).then(r => {
      const tier = r?.current_tier?.name || (r?.points >= 3000 ? 'Gold' : r?.points >= 1000 ? 'Silver' : 'Bronze');
      setLoyaltyTier(tier);
      const pct = tier === 'Gold' ? 15 : tier === 'Silver' ? 10 : 5;
      setTierPct(pct);
    }).catch(() => { setLoyaltyTier(null); setTierPct(0); });
  }, [user]);

  // ── Auto-calculate delivery fee when address changes (debounced 800ms) ─────
  useEffect(() => {
    if (orderMode !== 'delivery') {
      setPricingData(null); setPricingError(''); setPricingLoading(false);
      return undefined;
    }
    const address = deliveryAddr.trim();
    // A GPS pin gives exact coordinates; otherwise any typed address (3+ chars)
    // is sent to the server, which geocodes it when needed.
    if (!locCoords && address.length < 3) {
      setPricingData(null); setPricingError(''); setPricingLoading(false);
      return undefined;
    }

    // A newer keystroke/cart change makes this run stale — ignore its answer so
    // an older, slower response can never overwrite the latest fee.
    let cancelled = false;
    clearTimeout(pricingTimerRef.current);
    pricingTimerRef.current = setTimeout(async () => {
      if (cancelled) return;
      setPricingLoading(true); setPricingError('');
      try {
        const destination = locCoords ? { lat: locCoords.lat, lng: locCoords.lng } : address;
        const res = await deliveryPricingAPI.calculate(destination, total);
        if (cancelled) return;
        if (!res?.data) throw new Error('Empty pricing response');
        setPricingData(res.data);
      } catch (err) {
        if (cancelled) return;
        console.warn('[Cart] Delivery pricing failed:', err?.message);
        // A 422 carries the actionable reason (e.g. "beyond 15 km"); anything
        // else (network / timeout / server) gets a plain retryable message.
        setPricingError(err?.status === 422 && err?.message
          ? err.message
          : 'Could not calculate the delivery fee right now. Please try again.');
        setPricingData(null);
      } finally {
        if (!cancelled) setPricingLoading(false);
      }
    }, 800);
    return () => { cancelled = true; clearTimeout(pricingTimerRef.current); };
  }, [deliveryAddr, locCoords, orderMode, total, pricingRetryKey]);

  // Reset pricing when switching away from delivery mode
  useEffect(() => {
    if (orderMode !== 'delivery') { setPricingData(null); setPricingError(''); setLocationError(''); setLocCoords(null); }
  }, [orderMode]);

  // ── "Current Location": pin the customer's GPS position and fill the address ──
  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationError('Location is not supported on this device. Please type your address.');
      return;
    }
    setLocating(true);
    setLocationError('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = +pos.coords.latitude.toFixed(6);
        const lng = +pos.coords.longitude.toFixed(6);
        setLocCoords({ lat, lng });
        try {
          const res = await deliveryAPI.reverseGeocode(lat, lng);
          const address = res?.data?.address || '';
          if (address) {
            setDeliveryAddr(address);
          } else {
            setDeliveryAddr(`${lat}, ${lng}`);
            setLocationError('Could not read the street address — GPS coordinates were filled instead. Please add house / landmark details.');
          }
        } catch {
          setDeliveryAddr(`${lat}, ${lng}`);
          setLocationError('Could not read the street address — GPS coordinates were filled instead. Please add house / landmark details.');
        } finally {
          setLocating(false);
        }
      },
      (err) => {
        setLocating(false);
        if (err?.code === 1) setLocationError('Location permission denied. Allow location access in your browser and try again.');
        else if (err?.code === 3) setLocationError('Location request timed out. Please try again.');
        else setLocationError('Could not detect your current location. Please try again.');
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 }
    );
  };

  // A scanned table QR fixes the table for the whole session — the floor-plan
  // list is never fetched, so the guest cannot land on someone else's table.
  useEffect(() => {
    if (qrSession) {
      setSelectedTable(/^\d+$/.test(tableSession) ? `Table ${tableSession}` : tableSession);
    } else {
      setSelectedTable(getSavedLandingTable() || '');
    }
  }, [qrSession, tableSession]);

  // Non-QR dine-in: fetch the tables so the guest can pick one.
  useEffect(() => {
    if (qrSession || orderMode !== 'dinein') return undefined;
    let cancelled = false;
    setTablesLoading(true);
    setTablesError('');
    tablesAPI.getAll()
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        const options = rows
          .filter((t) => t && (t.table_number != null || t.label))
          .map((t) => ({ value: String(t.label || `Table ${t.table_number}`).trim(), number: t.table_number }));
        setFloorTables(options);
        const saved = getSavedLandingTable();
        if (saved && !options.some((o) => o.value === saved)) {
          setSelectedTable('');
          setSavedLandingTable('');
        }
      })
      .catch((err) => {
        if (!cancelled) setTablesError(err?.message || 'Could not load the tables.');
      })
      .finally(() => { if (!cancelled) setTablesLoading(false); });
    return () => { cancelled = true; };
  }, [qrSession, orderMode, tablesReloadKey]);

  const changeOrderMode = (mode) => {
    const next = normalizeOrderMode(mode) || 'pickup';
    setOrderMode(next);
    setSavedOrderMode(next);
    setOrderError('');
    setDineInCoords(null);
    if (next === 'dinein' && !selectedTable) {
      const savedTable = getSavedLandingTable();
      if (savedTable) setSelectedTable(savedTable);
    }
  };

  // Leave the scanned-table session from the cart itself (e.g. the guest has
  // finished their meal and left, or simply wants takeaway / delivery): the
  // picked lines move into the regular cart and the device is freed from the
  // table so the order type buttons become available.
  const handleLeaveTableSession = () => {
    releaseTableSession();
    clearAddToOrder();
    setAddToOrder(null);
    setOrderMode('pickup');
    setSavedOrderMode('pickup');
    setOrderError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // The scanned-table session ended while this cart was open (bill paid,
  // expiry, or manual release): unpin the dining mode so takeaway / delivery
  // can be chosen instead of staying stuck on dine-in.
  const wasQrSessionRef = useRef(qrSession);
  useEffect(() => {
    if (wasQrSessionRef.current && !qrSession) {
      const next = normalizeOrderMode(getSavedOrderMode()) || 'pickup';
      setOrderMode(next);
      setOrderError('');
    }
    wasQrSessionRef.current = qrSession;
  }, [qrSession]);

  const selectTable = (value) => {
    setSelectedTable(value);
    setSavedLandingTable(value);
    setOrderError('');
  };

  const choosePaymentMethod = (id) => {
    setPaymentMethod(id);
    setSavedPaymentMethod(id);
    setOrderError('');
  };

  // How many plates the cart holds — the booking note and the contact form's
  // "saved with this order" line both read it.
  const itemCount       = cart.reduce((sum, line) => sum + (Number(line.quantity) || 0), 0);
  // Reward wallet comes from the server (GET /loyalty/rewards); the cart only
  // previews the next milestone and the discount of the code being applied.
  const rewardsTotal    = Number(rewards.total_spent) || 0;
  const runningTotal    = parseFloat((rewardsTotal + total).toFixed(2));
  const nextMilestone   = Number(rewards.next_milestone) || REWARD_MILESTONE;
  const remainingToNext = Math.max(nextMilestone - runningTotal, 0);
  const isUnlocked      = runningTotal >= nextMilestone;
  const activeCoupon    = rewards.coupons?.find(c => c.status === 'active') || null;
  const couponDiscAmt   = appliedCoupon ? couponValueFor(appliedCoupon, total) : 0;
  const giftDiscAmt     = appliedGift   ? Math.min(appliedGift.applied, parseFloat(Math.max(0, total - couponDiscAmt).toFixed(2))) : 0;
  const tierDiscAmt     = tierPct > 0   ? parseFloat(((total - couponDiscAmt - giftDiscAmt) * tierPct / 100).toFixed(2)) : 0;
  const discountAmt     = couponDiscAmt; // keep for legacy coupon display
  const deliveryFee     = (orderMode === 'delivery' && pricingData) ? (pricingData.deliveryFee || 0) : 0;
  const grandTotal      = parseFloat((total + deliveryFee - couponDiscAmt - giftDiscAmt - tierDiscAmt).toFixed(2));

  // Recent spend arrives newest-first; walk it backwards so each row carries the
  // running total as of that order and the list reads oldest → newest.
  const spendRows = (() => {
    const recent = Array.isArray(rewards.recent_spend) ? rewards.recent_spend : [];
    let running = rewardsTotal;
    return recent.map(entry => {
      const amount = Number(entry.amount) || 0;
      const row = {
        id: entry.id || entry.order_id,
        date: entry.date ? new Date(entry.date).toLocaleDateString() : '',
        amount,
        runningAfter: running,
      };
      running = Math.max(0, running - amount);
      return row;
    }).reverse();
  })();

  const handleCopy = (code) => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCouponInput(code);
  };

  const applyRewardCode = async (rawCode) => {
    setCouponError('');
    const input = String(rawCode ?? couponInput).trim().toUpperCase();
    if (!input) { setCouponError('Please enter your reward code.'); return; }
    if (!userId) { setCouponError('Please sign in to use rewards.'); return; }
    const findCode = (list) => (list || []).find(c => String(c.code || '').toUpperCase() === input);
    let coupon = findCode(rewards.coupons);
    if (!coupon) {
      // The wallet may be stale (a reward issued on another device): refresh once.
      const fresh = await loadRewards();
      coupon = findCode(fresh?.coupons) || findCode(rewards.coupons);
    }
    if (!coupon) { setCouponError('Invalid reward code — check your Rewards Tracker.'); return; }
    if (coupon.min_order && total < Number(coupon.min_order)) {
      setCouponError(`This reward code needs a minimum order of ₹${coupon.min_order}.`);
      return;
    }
    setAppliedCoupon(coupon);
    setCouponInput('');
  };

  const handleApplyCoupon = () => applyRewardCode();

  const handleApplyGift = async () => {
    setGiftError(''); setGiftLoading(true);
    const code = giftInput.trim().toUpperCase();
    if (!code) { setGiftError('Enter a gift card code.'); setGiftLoading(false); return; }
    try {
      const r = await giftCardsAPI.validate(code);
      const balance = r?.balance || r?.data?.balance || 0;
      if (balance <= 0) { setGiftError('Gift card has no balance or is invalid.'); setGiftLoading(false); return; }
      // Default amount = min(balance, grandTotal) — user can change it
      const suggested = parseFloat(Math.min(balance, grandTotal).toFixed(2));
      setAppliedGift({ code, balance, applied: suggested });
      setGiftAmountInput(suggested.toFixed(2));
      setGiftInput('');
    } catch {
      setGiftError('Invalid or expired gift card.');
    } finally { setGiftLoading(false); }
  };

  // Update the applied gift amount when user changes the amount input
  const handleGiftAmountChange = (val) => {
    setGiftAmountInput(val);
    const amt = parseFloat(val);
    if (!isNaN(amt) && amt > 0 && appliedGift) {
      const clamped = parseFloat(Math.min(amt, appliedGift.balance).toFixed(2));
      setAppliedGift(prev => ({ ...prev, applied: clamped }));
    }
  };

  // Asks the browser for the device location. Only used for dine-in ordered
  // from the website menu — a scanned table QR never needs it.
  const requestDineInLocation = () => new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Location is not available in this browser. Please scan the QR code on your table to order.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) => {
        const message = err?.code === 1
          ? 'Location access is required to place a dine-in order from the website. Please allow location access and try again, or scan the QR code on your table to order.'
          : 'Could not determine your location. Please try again, or scan the QR code on your table to order.';
        reject(new Error(message));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });

  // ── Contact details — name + phone required, email optional ────────────────
  // Shown right before the order is sent to the kitchen and saved with it.
  const openContactForm = async () => {
    if (cart.length === 0) return;
    setOrderError('');

    // Guests can order without an account — table dine-in, take away and
    // delivery alike; name and phone are captured on the order itself.

    // A table QR fixes the table; otherwise the guest picks one.
    if (orderMode === 'dinein' && !selectedTable) { setOrderError('Please select your table to continue.'); return; }

    // Dine-in from the website (no table QR) is only for guests at the
    // restaurant — capture the device location so the server can verify it.
    // A scanned table QR skips this check.
    if (orderMode === 'dinein' && !qrSession && !activeAddToOrder) {
      setDineInLocating(true);
      try {
        const coords = await requestDineInLocation();
        setDineInCoords(coords);
      } catch (err) {
        setDineInCoords(null);
        setOrderError(err?.message || 'Dine-in from the website is only available when you are at the restaurant. Please scan the QR code on your table to order.');
        return;
      } finally {
        setDineInLocating(false);
      }
    }

    // Validate address for delivery (an add-on reuses the existing order's address)
    if (orderMode === 'delivery' && !deliveryAddr.trim() && !activeAddToOrder) { setOrderError('Delivery address is required for home delivery.'); return; }

    // Prefill: account details win, then whatever was used on the last order
    let remembered = {};
    try {
      const key = user ? `bb_contact_${user._id || user.id || 'member'}` : 'bb_guest_contact';
      remembered = JSON.parse(localStorage.getItem(key) || '{}') || {};
    } catch { remembered = {}; }
    const prefill = {
      name: user?.name || remembered.name || '',
      phone: user?.phone || remembered.phone || '',
      email: user?.email || remembered.email || '',
    };

    // Adding items to an order that already exists (from the WhatsApp "Add Items"
    // button or the success banner): the customer already gave their details on
    // the first order, so merge straight into that order's bill — no form again.
    if (activeAddToOrder) {
      setContactName(prefill.name);
      setContactPhone(prefill.phone);
      setContactEmail(prefill.email);
      setContactError('');
      await placeOrder(prefill);
      return;
    }

    // A fresh order always asks to confirm the details before placing: they are
    // prefilled from the account or the last order, so the customer just confirms.
    setContactName(prefill.name);
    setContactPhone(prefill.phone);
    setContactEmail(prefill.email);
    setContactError('');
    setShowContact(true);
  };

  const handleContactSubmit = async (e) => {
    e.preventDefault();
    const name  = contactName.trim();
    const phone = contactPhone.trim();
    const email = contactEmail.trim();
    if (!name)  { setContactError('Please enter your full name.'); return; }
    if (!phone) { setContactError('Please enter your phone number.'); return; }
    if (phone.replace(/\D/g, '').length < 7) { setContactError('Please enter a valid phone number.'); return; }
    if (email && !/^\S+@\S+\.\S+$/.test(email)) { setContactError('Please enter a valid email address.'); return; }
    if (needsPayment && !paymentMethod && !activeAddToOrder) {
      setContactError('Please select a payment method to continue.');
      return;
    }

    setContactError('');
    setShowContact(false);
    // Remember the details so the next order is quicker to place — members get
    // their own slot, guests share the table-session one.
    try {
      const key = user ? `bb_contact_${user._id || user.id || 'member'}` : 'bb_guest_contact';
      localStorage.setItem(key, JSON.stringify({ name, phone, email }));
    } catch {}
    // The backend records the lead and sends the customer their WhatsApp copy
    // the moment the order row exists — nothing to call from here.
    await placeOrder({ name, phone, email });
  };

  // Card / UPI is collected AFTER the order row exists, so closing the Razorpay
  // modal never loses the order — the banner keeps a retry until it is paid.
  // For take away and delivery a card/UPI payment is mandatory: the order sits
  // in awaiting_payment and only reaches the kitchen once payment is confirmed.
  const runPayment = async (orderId, { orderNumber, contact, method: methodOverride } = {}) => {
    if (!orderId) return;
    const mandatoryPrepay = ['delivery', 'pickup'].includes(orderMode) || ['delivery', 'pickup'].includes(placedOrderType);
    const method = methodOverride || placedPaymentMethod || paymentMethod || 'card';
    let chargeAmount = null; // rupees — always the server's amount, never a client estimate
    let payMode = null;      // 'test' | 'live' — surfaced so a test charge is never a surprise
    setPaying(true);
    setPlacedPayment({ status: 'pending', method, amount: null, message: '' });
    try {
      const { data: session } = await paymentsAPI.create(orderId);
      chargeAmount = (session.amount || 0) / 100;
      payMode = session.mode || null;
      setPlacedPayment({ status: 'pending', method, amount: chargeAmount, message: '', mode: payMode });
      const gateway = await openRazorpayCheckout({
        session,
        customer: {
          name:  contact?.name  || contactName  || user?.name,
          email: contact?.email || contactEmail || user?.email,
          phone: contact?.phone || contactPhone || user?.phone,
        },
        description: `Order ${session?.order?.number || orderNumber || ''}`.trim(),
      });

      if (gateway?.dismissed) {
        setPlacedPayment({
          status: 'pending',
          method,
          amount: chargeAmount,
          mode: payMode,
          message: mandatoryPrepay
            ? 'Payment was not completed. Your order is not placed yet — complete payment to send it to the kitchen.'
            : 'Payment was not completed. You can pay now, or settle at the counter.',
        });
        return;
      }

      const { data: verified } = await paymentsAPI.verify({
        order_id:            orderId,
        razorpay_order_id:   gateway.razorpay_order_id,
        razorpay_payment_id: gateway.razorpay_payment_id,
        razorpay_signature:  gateway.razorpay_signature,
      });

      setPlacedPayment({
        status: 'paid',
        method: verified?.method || method,
        amount: Number(verified?.amount ?? session.amount ?? 0) / 100,
        mode: payMode,
      });
    } catch (err) {
      setPlacedPayment({
        status: 'failed',
        method,
        amount: chargeAmount,
        mode: payMode,
        message: err?.message || (mandatoryPrepay
          ? 'Payment could not be completed. Your order is not placed yet — please try again.'
          : 'Payment could not be completed. Please try again.'),
      });
    } finally {
      setPaying(false);
    }
  };

  const placeOrder = async (contact = {}) => {
    setPlacing(true);
    setPlacedPayment(null);
    setPlacedAwaitingPayment(false);
    const wasAddOn = !!activeAddToOrder;
    try {
      const snapshot = cart.map(i => ({ name: i.name, quantity: i.quantity, unit_price: i.price }));
      // The order row stores a short numeric table (VarChar(10)); a label such
      // as "Table 4" resolves to "4" here and is checked against the table row.
      const tableForOrder = (() => {
        if (orderMode !== 'dinein') return undefined;
        const raw = String(selectedTable || '').trim();
        const digits = raw.match(/\d+/);
        return digits ? digits[0] : (raw || undefined);
      })();
      const payload = {
        items: cart.map(i => ({ menu_item_id: i._id || i.id, quantity: i.quantity })),
        order_type:      orderMode === 'dinein' ? 'dine-in' : orderMode,
        table_number:    tableForOrder,
        // Checked server-side against qr_token; a stale card is refused there.
        table_token:     orderMode === 'dinein' ? (tableToken || undefined) : undefined,
        // Dine-in from the website (no table QR): the server checks this
        // location against the restaurant radius before accepting the order.
        ...(orderMode === 'dinein' && !qrSession && !activeAddToOrder && dineInCoords ? {
          customer_lat: dineInCoords.lat,
          customer_lng: dineInCoords.lng,
        } : {}),
        // Add-on from WhatsApp: the server merges these lines into the existing order.
        ...(activeAddToOrder ? { add_to_order: activeAddToOrder.orderId } : {}),
        customer_id:     isGuest ? undefined : (user?._id || user?.id),
        // Contact details captured in the form before placing the order
        customer_name:   contact.name  || undefined,
        customer_phone:  contact.phone || undefined,
        customer_email:  contact.email || undefined,
        // Dine-in is paid at the table, so no method is collected up front.
        // Take away and delivery accept Cash on Delivery, Card or UPI.
        payment_method:  needsPayment ? (paymentMethod || undefined) : undefined,
        // The server prices reward codes and gift cards from the database —
        // only the codes (and how much of the card to use) are sent, never an amount.
        ...(appliedCoupon && couponDiscAmt > 0 && !activeAddToOrder ? { coupon_code: appliedCoupon.code } : {}),
        ...(appliedGift && giftDiscAmt > 0 && !activeAddToOrder ? { gift_card_code: appliedGift.code, gift_card_amount: appliedGift.applied } : {}),
        ...(orderMode === 'delivery' ? {
          delivery_address: deliveryAddr.trim(),
          delivery_notes:   deliveryNotes.trim() || undefined,
          knock_bell:       knockBell,
          distance_km:      pricingData?.distanceKm || undefined,
        } : {}),
        ...(orderMode === 'pickup' ? {
          delivery_notes: deliveryNotes.trim() || undefined,
          pickup_extra_items: pickupExtraItems.trim() || undefined,
        } : {}),
      };

      const res = isGuest ? await ordersAPI.createGuest(payload) : await ordersAPI.create(payload);
      const orderId  = res.data?._id || res.data?.order?._id;
      const orderNum = res.data?.order_number || res.data?.order?.order_number || ('BOX-' + Date.now().toString().slice(-5));
      const createdIso = res.data?.created_at || new Date().toISOString();
      const etaFromApi = Number(res.data?.estimated_cooking_minutes);

      // The order API already claimed the reward code and debited the gift card
      // inside its transaction — nothing left to redeem from the browser. Refresh
      // the wallet so a reward earned by this order shows up on the success banner.
      const beforeCouponIds = new Set((rewards.coupons || []).map(c => c.id));
      setAppliedCoupon(null); setCouponInput(''); setCouponError('');
      if (appliedGift) { setAppliedGift(null); setGiftAmountInput(''); }
      let unlocked = null;
      if (!isGuest) {
        const fresh = await loadRewards();
        unlocked = (fresh?.coupons || []).find(c => !beforeCouponIds.has(c.id) && c.status === 'active') || null;
      }
      const serverTotal = res.data?.total;
      const placedTotalNow = serverTotal !== undefined && serverTotal !== null && Number.isFinite(Number(serverTotal))
        ? Number(serverTotal)
        : grandTotal;
      setNewCoupon(unlocked);
      setPlacedItemsSnap(snapshot);
      setPlacedTotal(placedTotalNow);
      setPlacedOrderNum(orderNum);
      setPlacedOrderId(orderId);
      setPlacedOrderType(orderMode);
      setPlacedPaymentMethod(paymentMethod || '');
      setPlacedAwaitingPayment(Boolean(res.data?.awaiting_payment));
      setPlacedKnockBell(knockBell);
      setPlacedCreatedAt(createdIso);
      setPlacedEtaMinutes(Number.isFinite(etaFromApi) && etaFromApi > 0 ? etaFromApi : null);
      // Kept for the countdown: a delivery's ETA includes the ride (3 min/km).
      setPlacedDistanceKm(Number.isFinite(Number(pricingData?.distanceKm)) && Number(pricingData.distanceKm) > 0
        ? Number(pricingData.distanceKm)
        : null);
      saveActiveOrder({
        orderId,
        orderNum,
        items: snapshot,
        total: placedTotalNow,
        orderType: orderMode,
        table: orderMode === 'dinein' ? String(tableNumber || tableSession || '').trim() : '',
        placedAt: Date.now(),
      });
      setCancelledSeed(null);

      // Backend confirmed the order. Play the paper-plane launch on the Place
      // Order button, then swap to the success banner — the cart is only
      // cleared once the banner takes over so the button stays on screen.
      setOrderFx('launching');
      fxTimersRef.current.push(window.setTimeout(() => setOrderFx('placed'), 620));
      const fxDone = new Promise((resolve) => {
        fxTimersRef.current.push(window.setTimeout(resolve, 980));
      });

      // Card / UPI opens the gateway right away. Cash (at the counter or on
      // delivery) has nothing to collect online. A takeaway or delivery order
      // paid by Card/UPI stays awaiting_payment until the gateway confirms,
      // and only then does it reach the kitchen — if the payment is not
      // completed, the order is not placed. An add-on rides on the existing
      // order's bill, so nothing is charged here.
      const payPromise = (orderId && needsPayment && !wasAddOn && paymentMethod && paymentMethod !== 'cash')
        ? runPayment(orderId, { orderNumber: orderNum, contact, method: paymentMethod })
        : null;

      await fxDone;
      clearCart();
      // The add-on is done — stop merging future carts into that same bill.
      if (activeAddToOrder) { clearAddToOrder(); setAddToOrder(null); }
      // The table session survives the order — the guest stays seated at the same
      // table, and only that table's cart was cleared.
      setShowSuccess(true);
      if (payPromise) await payPromise;
    } catch (err) {
      setOrderFx('idle');
      // The menu changed underneath a persisted cart. Drop the dead lines and ask
      // the customer to confirm, rather than failing identically on every retry.
      const staleIds = err?.data?.stale_item_ids;
      if (err?.code === 'MENU_ITEM_NOT_FOUND' && Array.isArray(staleIds) && staleIds.length) {
        await removeLines(staleIds);
        const n = staleIds.length;
        setOrderError(
          `${n} item${n === 1 ? '' : 's'} in your cart ${n === 1 ? 'is' : 'are'} no longer on the menu `
          + `and ${n === 1 ? 'was' : 'were'} removed. Please review your cart and place the order again.`
        );
      } else if (err?.code === 'TABLE_ORDER_IN_PROGRESS') {
        // The table already has an open, unpaid bill (e.g. it was placed from
        // another phone): no second order is allowed until that bill is paid.
        setOrderError(
          err.message
          || 'This table already has an order in progress. Please complete the current bill before placing a new order.'
        );
      } else if (err?.code === 'DINE_IN_LOCATION_REQUIRED' || err?.code === 'DINE_IN_OUTSIDE_LOCATION') {
        // Website dine-in is only accepted at the restaurant — a table QR skips this.
        setDineInCoords(null);
        setOrderError(err.message || 'Dine-in from the website is only available when you are at the restaurant. Please scan the QR code on your table to order.');
      } else if (err?.code && (err.code.startsWith('COUPON_') || err.code.startsWith('GIFT_CARD_') || err.code.startsWith('DISCOUNT_'))) {
        // The server rejected the code (expired, already used, wrong amount…):
        // say why and drop the stale code so the next attempt is clean.
        setOrderError(err.message || 'That discount could not be applied — please check your code and try again.');
        if (err.code.startsWith('COUPON_')) { setAppliedCoupon(null); setCouponInput(''); }
        if (err.code.startsWith('GIFT_CARD_') || err.code === 'DISCOUNT_NOTHING_TO_APPLY') {
          setAppliedGift(null); setGiftAmountInput('');
        }
        if (!isGuest) loadRewards();
      } else {
        setOrderError('Failed to place order: ' + (err.message || 'Please try again.'));
      }
    } finally {
      setPlacing(false);
    }
  };

  const handleNewOrder = () => {
    clearActiveOrder();
    setPlacedOrderId(null); setPlacedOrderNum(''); setPlacedItemsSnap([]); setPlacedTotal(0);
    setNewCoupon(null); setShowTracker(false); setShowSuccess(false); setOrderFx('idle');
    setPlacedOrderType('dinein'); setPlacedKnockBell(true); setPickupExtraItems('');
    setPlacedPaymentMethod(''); setPlacedAwaitingPayment(false);
    setPlacedCreatedAt(null); setPlacedEtaMinutes(null); setPlacedDistanceKm(null);
    setPlacedPayment(null); setPaying(false);
    setDineInCoords(null);
    setCancelledSeed(null);
    setChangeNotice('');
  };

  // "Add Items" on the success banner: reopen this order's menu with the just
  // placed order as the add-on target, so the next checkout merges into the
  // same order and bill — for dine-in, pickup and delivery alike.
  const handleAddItems = () => {
    const tableKey = String(tableNumber || tableSession || '').trim();
    const addMode = placedOrderType || orderMode;
    const adding = !!placedOrderId;
    if (adding) {
      const marker = {
        orderId: String(placedOrderId),
        mode: addMode,
        table: addMode === 'dinein' ? tableKey : '',
        savedAt: Date.now(),
      };
      try { localStorage.setItem(KEY_ADD_TO_ORDER, JSON.stringify(marker)); } catch { /* ignore */ }
      setAddToOrder(marker);
    }
    setShowSuccess(false);
    // Carry table / qr / add / mode in the URL so the menu itself shows it is in
    // add-on mode and re-stamps the marker even after a refresh.
    const params = new URLSearchParams();
    if (addMode === 'dinein' && tableKey) params.set('table', tableKey);
    if (addMode === 'dinein' && tableToken) params.set('qr', String(tableToken));
    if (adding) {
      params.set('add', String(placedOrderId));
      if (addMode !== 'dinein') params.set('mode', addMode);
    }
    const qs = params.toString();
    navigate(qs ? `/?${qs}` : menuHref);
  };

  // "Change order" cancels inside the window and refills this table's cart, so
  // the guest edits the same lines instead of retyping them. "Cancel order"
  // falls through to the tracker, which renders the cancelled state.
  const handleOrderChanged = async (mode, data) => {
    if (mode !== 'change') {
      // Hand the cancelled order to the tracker right away so the customer sees
      // "cancelled" on the first frame, not the pending steps.
      const seed = data && (data._id || data.order_number)
        ? { ...data, status: 'cancelled', can_cancel: false }
        : {
            _id: placedOrderId,
            order_number: placedOrderNum,
            status: 'cancelled',
            order_type: placedOrderType === 'dinein' ? 'dine-in' : placedOrderType,
            total: placedTotal,
            items: placedItemsSnap,
            created_at: placedCreatedAt,
            can_cancel: false,
          };
      setCancelledSeed(seed);
      setShowSuccess(false);
      setShowTracker(true);
      return;
    }
    const lines = Array.isArray(data?.restore_items) ? data.restore_items : [];
    for (const line of lines) {
      if (!line.menu_item_id || line.available === false) continue;
      const entry = {
        _id: line.menu_item_id,
        id: line.menu_item_id,
        name: line.name,
        price: line.price,
        image_url: line.image_url || '',
        category: line.category || '',
      };
      for (let n = 0; n < (line.quantity || 1); n += 1) await addToCart(entry);
    }
    const dropped = lines.filter(l => l.available === false).length;
    handleNewOrder();
    setChangeNotice(
      dropped
        ? `${dropped} item${dropped === 1 ? ' is' : 's are'} no longer on the menu and could not be re-added — adjust the rest and place the order again.`
        : 'Order is being changed — your items are back in the cart. Adjust them and place the order again.'
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToBooking = () => {
    bookingRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Full-page tracker: ONLY show when user explicitly clicked "Track Order"
  // (showTracker starts false; it's set true only when user clicks the Track button on success banner)
  // This prevents the tracker from hijacking the cart page when the user just wants to add items.
  if (placedOrderId && showTracker && cart.length === 0) {
    return (
      <LiveOrderTracker orderId={placedOrderId} orderNumber={placedOrderNum}
        placedItems={placedItemsSnap} grandTotal={placedTotal}
        newCoupon={newCoupon}
        orderType={placedOrderType} knockBell={placedKnockBell} guest={isGuest}
        onAddItems={handleAddItems}
        onOrderChanged={handleOrderChanged} initialOrder={cancelledSeed} />
    );
  }

  // Show success banner immediately after placing order. For take away and
  // delivery paid by Card/UPI the order is only reserved until the prepaid
  // Razorpay payment succeeds, so the banner waits for payment before calling
  // it placed — if the payment is not completed, the order is not placed. Cash
  // (at the counter / on delivery) has nothing to pay online — it is placed
  // straight away.
  if (showSuccess && placedOrderNum) {
    const prepayType = placedOrderType === 'delivery' || placedOrderType === 'pickup';
    const awaitingPrepay = prepayType
      && placedPaymentMethod !== 'cash'
      && placedPayment?.status !== 'paid'
      && (placedAwaitingPayment || placedPaymentMethod === 'card' || placedPaymentMethod === 'upi');
    return (
      <div className="cart-page min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <OrderSuccessBanner
            orderNum={placedOrderNum}
            orderType={placedOrderType}
            knockBell={placedKnockBell}
            awaitingPayment={awaitingPrepay}
            order={{
              _id: placedOrderId,
              order_number: placedOrderNum,
              created_at: placedCreatedAt,
              order_type: placedOrderType === 'dinein' ? 'dine-in' : placedOrderType,
              estimated_cooking_minutes: placedEtaMinutes,
              distance_km: placedDistanceKm,
              status: awaitingPrepay ? 'awaiting_payment' : 'pending',
              payment_status: placedPayment?.status === 'paid' ? 'paid' : (placedPayment ? 'unpaid' : 'cod'),
            }}
            onTrack={() => { setShowSuccess(false); setShowTracker(true); }}
            onAddItems={handleAddItems}
            onGames={placedOrderId ? () => navigate('/games', { state: { returnTo: `/track/${placedOrderId}` } }) : () => navigate('/games')}
            onOrderChanged={handleOrderChanged}
            payment={placedPayment || (awaitingPrepay ? {
              status: 'pending',
              method: ['card', 'upi'].includes(placedPaymentMethod || paymentMethod) ? (placedPaymentMethod || paymentMethod) : 'card',
              amount: placedTotal,
              message: 'Complete the payment to place your order and send it to the kitchen.',
            } : null)}
            paying={paying}
            onPay={() => runPayment(placedOrderId, { orderNumber: placedOrderNum, method: placedPaymentMethod || paymentMethod || 'card' })}
          />
        </div>
      </div>
    );
  }

  // ── Cart view ────────────────────────────────────────────────────────────────
  return (
    <div className="cart-page min-h-screen pt-28 px-6 pb-12 md:px-12">
      <div className="container max-w-4xl mx-auto">

        {/* Top navigation row */}
        <div className="flex items-center justify-between mb-10">
          <button onClick={() => navigate(menuHref)} className="flex items-center gap-2 text-text-muted hover:text-primary transition-colors group">
            <ChevronLeft size={20} className="group-hover:-translate-x-1 transition-transform" /> Back to Menu
          </button>
         
        </div>

        <div className="flex flex-col lg:flex-row gap-12">

          {/* ── Left: Cart items + tracker ── */}
          <div className="flex-1 space-y-8">
            <h1 className="text-4xl font-bold font-heading">Your Flavor Box</h1>

            {changeNotice && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-300" role="status">
                <CheckCircle size={15} className="mt-px shrink-0" /> {changeNotice}
              </div>
            )}

            {activeAddToOrder && cart.length > 0 && (
              <div className="flex items-start gap-2.5 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-xs font-bold text-amber-200" role="status">
                <Plus size={15} className="mt-px shrink-0" />
                <span>
                  Adding to your existing order{orderMode === 'dinein' ? (selectedTable ? ` at ${selectedTable}` : (tableSession ? ` at Table ${tableSession}` : '')) : ` (${orderMode === 'delivery' ? 'Delivery' : 'Take away'})`} — these items go to the same order and same bill. Your details from the first order are reused, so there is nothing to fill in again.
                </span>
              </div>
            )}

            {/* ── Active order strip: keeps the live timer one tap away while shopping ── */}
            {placedOrderId && !showTracker && cart.length > 0 && (
              <button onClick={() => setShowTracker(true)}
                className="w-full flex items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary/5 px-5 py-3.5 text-left hover:bg-primary/10 transition-all">
                <span className="flex min-w-0 items-center gap-2.5">
                  <ChefHat size={15} className="text-primary shrink-0" />
                  <span className="min-w-0">
                    <span className="block text-[10px] font-black uppercase tracking-widest text-primary">Order in progress</span>
                    <span className="block truncate text-xs font-bold text-white/60">
                      #{placedOrderNum || '—'}<span className="hidden sm:inline"> — tap for the live timer</span>
                    </span>
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-1 text-[10px] font-black uppercase tracking-widest text-primary">
                  Track <ArrowRight size={13} />
                </span>
              </button>
            )}

            {/* ── Inline Live Tracker: shown when cart has items + active order ── */}
            {placedOrderId && showTracker && cart.length > 0 && (
              <LiveOrderTracker
                inline
                orderId={placedOrderId}
                orderNumber={placedOrderNum}
                placedItems={placedItemsSnap}
                grandTotal={placedTotal}
                newCoupon={newCoupon}
                onGoToBooking={handleGoToBooking}
                guest={isGuest}
                onOrderChanged={handleOrderChanged}
                initialOrder={cancelledSeed}
              />
            )}

            {/* Rewards Tracker */}
            {userId && (
              <div className="bg-secondary/30 border border-white/10 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-text-muted">
                    <TrendingUp size={14} className="text-primary" />
                    Rewards Tracker — ₹200 at ₹{REWARD_MILESTONE}
                  </div>
                  <span className="text-xs font-black text-primary">₹{rewardsTotal.toFixed(2)} spent</span>
                </div>

                {(spendRows.length > 0 || total > 0) && (
                  <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                    <div className="grid grid-cols-3 text-[10px] font-black text-text-muted uppercase tracking-widest pb-1 border-b border-white/5">
                      <span>Date</span><span className="text-center">Amount</span><span className="text-right">Running Total</span>
                    </div>
                    {spendRows.map((e) => (
                      <div key={i} className="grid grid-cols-3 text-[11px]">
                        <span className="text-text-muted">{e.date}</span>
                        <span className="text-center text-white font-bold">+₹{e.amount.toFixed(2)}</span>
                        <span className="text-right text-primary font-bold">₹{e.runningAfter.toFixed(2)}</span>
                      </div>
                    ))}
                    {total > 0 && (
                      <div className="grid grid-cols-3 text-[11px] border-t border-white/5 pt-2">
                        <span className="text-green-400 font-bold">Now</span>
                        <span className="text-center text-green-400 font-bold">+₹{total.toFixed(2)}</span>
                        <span className="text-right text-green-400 font-bold">₹{runningTotal.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-text-muted font-bold">
                    <span>Next reward at ₹{nextMilestone}</span>
                    <span>₹{remainingToNext.toFixed(2)} to go</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <motion.div className="h-full bg-primary rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, (runningTotal / nextMilestone) * 100)}%` }}
                      transition={{ duration: 0.8 }} />
                  </div>
                </div>
                
                {isUnlocked && activeCoupon && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                    className="bg-gradient-to-r from-primary/20 to-yellow-500/10 border border-primary/30 rounded-2xl p-4 space-y-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-primary">🎉 ₹200 Reward Unlocked!</p>
                    <div className="flex items-center justify-between">
                      <span className="text-primary font-black tracking-widest">{activeCoupon.code}</span>
                      <button onClick={() => handleCopy(activeCoupon.code)} className="text-[10px] font-black text-white/60 hover:text-primary transition-colors flex items-center gap-1">
                        <Copy size={12} /> Copy
                      </button>
                    </div>
                    <p className="text-[10px] text-text-muted">Apply this at checkout</p>
                  </motion.div>
                )}
              </div>
            )}
           <button
            onClick={() => {
              navigate(menuHref);
              setTimeout(() => {
                document.getElementById('menu')?.scrollIntoView({ behavior: 'smooth' });
              }, 100);
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-primary/10 border border-primary/30 text-primary rounded-xl text-xs font-black uppercase tracking-widest hover:bg-primary hover:text-white transition-all group"
          >
            <Plus size={14} className="group-hover:rotate-90 transition-transform" />
            Add Items
            <ArrowRight size={13} className="group-hover:translate-x-0.5 transition-transform" />
          </button>
            {/* Cart items */}
            {cart.length === 0 ? (
              <div className="py-20 text-center space-y-6 bg-white/5 rounded-3xl border border-dashed border-white/10">
                <ShoppingBag size={56} className="mx-auto text-text-muted opacity-30" />
                <div>
                  <p className="text-lg font-bold">Your cart is empty</p>
                  <p className="text-text-muted text-sm mt-1">Add some flavors to get started</p>
                </div>
                <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button onClick={() => navigate(menuHref)} className="btn-primary px-10 py-4 rounded-full text-xs font-black uppercase tracking-widest inline-flex items-center gap-2">
                    Browse Menu <ArrowRight size={14} />
                  </button>
                  {/* A table guest who reopens the cart keeps access to the order they just placed */}
                  {placedOrderId && (
                    <button onClick={() => setShowTracker(true)} className="px-8 py-4 rounded-full bg-white/5 border border-white/10 text-white/70 hover:text-white hover:bg-white/10 text-xs font-black uppercase tracking-widest inline-flex items-center gap-2 transition-all">
                      <MapPin size={14} /> Track #{placedOrderNum}
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <AnimatePresence>
                  {cart.map(item => (
                    <motion.div key={item._id || item.id} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                      className="flex flex-wrap items-center gap-4 sm:gap-5 bg-secondary/30 border border-white/5 rounded-2xl p-4 sm:p-5 hover:border-white/10 transition-all">
                      <img src={getItemImage(item)} alt={item.name} loading="lazy" decoding="async" className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0" onError={e => { e.currentTarget.onerror = null; e.currentTarget.src = getLocalMenuImage(item); }} />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-black text-white text-base truncate">{item.name}</h3>
                        <p className="text-text-muted text-xs font-bold uppercase tracking-widest">{item.category}</p>
                        <p className="text-text-muted text-xs mt-1">₹{Number(item.price || 0).toFixed(2)} each</p>
                      </div>
                      <div className="flex items-center justify-between gap-3 w-full sm:w-auto sm:shrink-0">
                        <div className="text-right mr-2">
                          <p className="text-primary font-black">₹{(item.price * item.quantity).toFixed(2)}</p>
                        </div>
                        <div className="flex items-center gap-2 bg-white/5 border border-white/10 rounded-xl p-1">
                          <button onClick={() => removeFromCart(item._id || item.id)} className="micro-qty-btn w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center transition-all text-text-muted hover:text-white">
                            <Minus size={14} />
                          </button>
                          <span key={item.quantity} className="micro-num w-6 text-center font-black text-sm">{item.quantity}</span>
                          <button onClick={() => addToCart(item)} className="micro-qty-btn w-8 h-8 rounded-lg hover:bg-primary/20 flex items-center justify-center transition-all text-text-muted hover:text-primary">
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>

          {/* ── Right: Order summary ── */}
          {cart.length > 0 && (
            <div ref={bookingRef} className="lg:w-[360px] space-y-5 shrink-0">
              <h2 className="text-xl font-black">Order Summary</h2>

              <div className="bg-secondary/30 border border-white/10 rounded-2xl p-5 space-y-3">
                <div className="flex justify-between text-sm"><span className="text-text-muted">Subtotal</span><span className="font-bold">₹{total.toFixed(2)}</span></div>
                {orderMode === 'delivery' && (
                  <div className="flex justify-between text-sm text-primary">
                    <span className="flex items-center gap-1"><Truck size={12} /> Delivery Fee{pricingData ? ` · ${pricingData.distance}` : ''}</span>
                    <span className="font-bold">
                      {pricingLoading ? '…' : pricingData ? (pricingData.freeDelivery ? '₹0 🎉' : `+₹${pricingData.deliveryFee}`) : '—'}
                    </span>
                  </div>
                )}
                {appliedCoupon && <div className="flex justify-between text-sm text-green-400"><span>🎟 Reward Code ({appliedCoupon.code.slice(-8)})</span><span>-₹{couponDiscAmt.toFixed(2)}</span></div>}
                {appliedGift && <div className="flex justify-between text-sm text-blue-400"><span>🎁 Gift Card ({appliedGift.code}) — using ₹{appliedGift.applied.toFixed(2)}</span><span>-₹{giftDiscAmt.toFixed(2)}</span></div>}
                {tierDiscAmt > 0 && <div className="flex justify-between text-sm text-amber-400"><span>⭐ {loyaltyTier} Discount ({tierPct}%)</span><span>-₹{tierDiscAmt.toFixed(2)}</span></div>}
                <div className="border-t border-white/10 pt-3 flex justify-between font-black text-lg">
                  <span>Total</span><span className="text-primary">₹{grandTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* ── Rewards Code ── */}
              {userId && (
                <div className="bg-secondary/20 border border-white/5 rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-text-muted">
                      <TrendingUp size={14} className="text-primary" /> Rewards Progress
                    </div>
                    <span className="text-[10px] font-black text-primary">₹{runningTotal.toFixed(2)} / ₹{nextMilestone}</span>
                  </div>
                  <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
                    <motion.div className="h-full bg-primary rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.min(100, (runningTotal / nextMilestone) * 100)}%` }}
                      transition={{ duration: 0.8 }} />
                  </div>
                  <p className="text-[10px] text-text-muted">₹{remainingToNext.toFixed(2)} more to unlock ₹200 reward</p>

                  {/* Reward code input */}
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between bg-green-500/10 border border-green-500/20 rounded-xl px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <CheckCircle size={14} className="text-green-400" />
                        <span className="text-green-400 text-xs font-black">{appliedCoupon.code}</span>
                        <span className="text-green-300 text-xs">-₹{couponDiscAmt.toFixed(2)}</span>
                      </div>
                      <button onClick={() => { setAppliedCoupon(null); setCouponInput(''); setCouponError(''); }} className="text-text-muted hover:text-white"><XCircle size={14} /></button>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Apply Reward Code</p>
                      <div className="flex gap-2">
                        <input type="text" id="cart-coupon" name="coupon_code" autoComplete="off" aria-label="Reward code" value={couponInput}
                          onChange={e => { setCouponInput(e.target.value.toUpperCase()); setCouponError(''); }}
                          onKeyDown={e => e.key === 'Enter' && handleApplyCoupon()}
                          placeholder="e.g. BB-RW-XXXX-XXXX"
                          className="flex-1 bg-bg-main border border-white/10 px-3 py-2.5 rounded-xl text-white text-xs focus:outline-none focus:border-primary transition-all tracking-widest placeholder:tracking-normal placeholder:text-text-muted/40" />
                        <button onClick={handleApplyCoupon}
                          className="px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-primary/80 transition-all">
                          Apply
                        </button>
                      </div>
                      {couponError && <p className="text-red-400 text-[11px] font-bold flex items-center gap-1"><XCircle size={12} /> {couponError}</p>}
                      {/* Quick-apply if unlocked */}
                      {activeCoupon && !appliedCoupon && (
                        <div className="flex items-center justify-between bg-primary/10 border border-primary/20 rounded-xl px-3 py-2">
                          <span className="text-primary text-[10px] font-black">🎉 {activeCoupon.code}</span>
                          <button onClick={() => applyRewardCode(activeCoupon.code)}
                            className="text-[10px] font-black text-white bg-primary px-3 py-1 rounded-lg hover:bg-primary/80 transition-all">
                            Use Now
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* ── Gift Card (members only — guests pay at the table) ── */}
              {userId && (
              <div className="bg-secondary/30 border border-white/10 rounded-2xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-widest text-text-muted">
                  <Gift size={14} /> Gift Card
                </div>
                {appliedGift ? (
                  <div className="space-y-3">
                    {/* Applied card info */}
                    <div className="flex items-center justify-between bg-blue-500/10 border border-blue-500/20 rounded-xl px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <Gift size={14} className="text-blue-400" />
                        <span className="text-blue-400 text-xs font-black">{appliedGift.code}</span>
                        <span className="text-white/40 text-xs">Balance: ₹{appliedGift.balance.toFixed(2)}</span>
                      </div>
                      <button onClick={() => { setAppliedGift(null); setGiftAmountInput(''); }} className="text-text-muted hover:text-white"><XCircle size={14} /></button>
                    </div>

                    {/* Partial amount selector */}
                    <div className="bg-white/5 border border-white/10 rounded-xl p-3 space-y-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">How much to use this order?</p>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          id="cart-gift-amount"
                          name="gift_amount"
                          aria-label="Gift card amount to use this order"
                          min="1"
                          max={appliedGift.balance}
                          step="0.01"
                          value={giftAmountInput}
                          onChange={e => handleGiftAmountChange(e.target.value)}
                          className="flex-1 bg-bg-main border border-white/10 px-3 py-2 rounded-xl text-white text-xs focus:outline-none focus:border-primary transition-all"
                        />
                        <span className="text-xs text-text-muted self-center font-bold">INR</span>
                      </div>
                      {/* Quick-pick buttons */}
                      <div className="flex flex-wrap gap-1.5">
                        {[25, 50, 100, 200].filter(v => v <= appliedGift.balance).map(v => (
                          <button key={v} onClick={() => handleGiftAmountChange(String(v))}
                            className={`px-3 py-1 rounded-lg text-[10px] font-black border transition-all ${appliedGift.applied === v ? 'bg-primary border-primary text-white' : 'bg-white/5 border-white/10 text-text-muted hover:text-white hover:border-white/30'}`}>
                            ₹{v}
                          </button>
                        ))}
                        <button onClick={() => handleGiftAmountChange(String(appliedGift.balance))}
                          className={`px-3 py-1 rounded-lg text-[10px] font-black border transition-all ${appliedGift.applied === appliedGift.balance ? 'bg-primary border-primary text-white' : 'bg-white/5 border-white/10 text-text-muted hover:text-white hover:border-white/30'}`}>
                          Full (₹{appliedGift.balance})
                        </button>
                      </div>
                      <div className="flex justify-between text-[11px] pt-1 border-t border-white/5">
                        <span className="text-text-muted">Using this order:</span>
                        <span className="text-blue-400 font-black">-₹{appliedGift.applied.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-[11px]">
                        <span className="text-text-muted">Remaining on card:</span>
                        <span className="text-white/60 font-bold">₹{(appliedGift.balance - appliedGift.applied).toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex gap-2">
                    <input type="text" id="cart-gift-code" name="gift_code" autoComplete="off" aria-label="Gift card code" value={giftInput}
                      onChange={e => { setGiftInput(e.target.value.toUpperCase()); setGiftError(''); }}
                      onKeyDown={e => e.key === 'Enter' && handleApplyGift()}
                      placeholder="Gift card code..."
                      className="flex-1 bg-bg-main border border-white/10 px-4 py-3 rounded-xl text-white text-xs focus:outline-none focus:border-primary transition-all tracking-widest placeholder:tracking-normal placeholder:text-text-muted/50" />
                    <button onClick={handleApplyGift} disabled={giftLoading}
                      className="px-4 py-3 bg-blue-600 text-white rounded-xl text-xs font-black uppercase tracking-widest hover:bg-blue-500 transition-all disabled:opacity-50">
                      {giftLoading ? '...' : 'Apply'}
                    </button>
                  </div>
                )}
                {giftError && <p className="text-red-400 text-[11px] font-bold flex items-center gap-1"><XCircle size={12} /> {giftError}</p>}
                {!appliedGift && (
                  <p className="text-[10px] text-text-muted">💡 Use any amount — remaining balance stays on your card</p>
                )}
              </div>
              )}

              {/* Loyalty Tier Discount */}
              {loyaltyTier && userId && (
                <div className="bg-secondary/30 border border-white/10 rounded-2xl p-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Star size={14} className="text-primary" />
                      <span className="text-xs font-black uppercase tracking-widest text-text-muted">Loyalty Discount</span>
                    </div>
                    <span className="text-xs font-black text-primary">{loyaltyTier} · {tierPct}% OFF</span>
                  </div>
                  {tierDiscAmt > 0 && (
                    <p className="text-xs text-green-400 font-bold mt-2">✓ -₹{tierDiscAmt.toFixed(2)} auto-applied</p>
                  )}
                </div>
              )}

              {/* Order mode — a scanned table QR is dine-in only, with the table fixed */}
              <div className="bg-secondary/30 border border-white/10 rounded-2xl p-4 space-y-4">
                {qrSession ? (
                  <>
                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Your Table</p>
                    <div className="flex items-center gap-2 bg-secondary border border-white/15 rounded-xl px-3 py-2.5">
                      <UtensilsCrossed size={13} className="text-primary shrink-0" />
                      <span className="text-xs font-black uppercase tracking-widest text-white">
                        Dine-In · {selectedTable || tableSession}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-text-muted">
                      You scanned this table&rsquo;s QR code, so the order is served here — only dine-in is available.
                      Payment is settled at the table after your meal, so no payment method is needed now.
                    </p>
                    <button type="button" onClick={handleLeaveTableSession}
                      className="w-full py-2.5 rounded-xl bg-white/5 border border-white/10 text-[10px] font-black uppercase tracking-widest text-text-muted hover:text-white hover:bg-white/10 hover:border-white/25 transition-all">
                      Order takeaway or delivery instead
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Order Type</p>
                    <div className="grid grid-cols-3 gap-1 bg-secondary/60 p-1 rounded-xl border border-white/10" role="group" aria-label="Order type">
                      {ORDER_MODE_OPTIONS.map(({ id, label, Icon }) => {
                        const active = orderMode === id;
                        return (
                          <button key={id} type="button" onClick={() => changeOrderMode(id)}
                            aria-pressed={active}
                            className={'flex items-center justify-center gap-1 h-8 min-w-0 px-1 rounded-lg text-[10px] font-bold leading-none whitespace-nowrap overflow-hidden transition-all ' + (active ? 'bg-primary text-white shadow-[0_2px_8px_rgba(217,164,65,0.35)]' : 'text-text-muted hover:text-white hover:bg-primary/10')}>
                            <Icon size={11} strokeWidth={2.25} className="shrink-0" />
                            <span className="truncate">{label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {/* Dine-in without a scanned QR — pick the table */}
                {!qrSession && orderMode === 'dinein' && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed size={14} className="text-primary" />
                      <p className="text-xs font-black text-primary uppercase tracking-widest">Select Your Table</p>
                    </div>
                    {tablesLoading ? (
                      <p className="text-xs text-text-muted animate-pulse">Loading tables…</p>
                    ) : tablesError ? (
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-red-400 font-bold">{tablesError}</p>
                        <button type="button" onClick={() => setTablesReloadKey((k) => k + 1)}
                          className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 text-white text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                          Retry
                        </button>
                      </div>
                    ) : floorTables.length === 0 ? (
                      <p className="text-xs text-yellow-400 font-bold">No tables are available right now — please ask our staff.</p>
                    ) : (
                      <div className="grid grid-cols-3 gap-2">
                        {floorTables.map((t) => (
                          <button key={t.value} type="button" onClick={() => selectTable(t.value)}
                            className={`py-2.5 rounded-lg border text-xs font-black uppercase tracking-widest transition-all ${selectedTable === t.value ? 'bg-primary/15 border-primary text-primary' : 'bg-white/5 border-white/10 text-text-muted hover:text-white hover:border-white/30'}`}>
                            {t.value}
                          </button>
                        ))}
                      </div>
                    )}
                    {!tablesLoading && !tablesError && floorTables.length > 0 && !selectedTable && (
                      <p className="text-[10px] text-yellow-400 font-bold">⚠ Select your table to continue</p>
                    )}
                    <p className="text-[10px] text-text-muted">Dine-in from the website is available only when you are at the restaurant — we check your location when you place the order. Otherwise scan the QR code on your table to order. Your order is served at the table — pay after your meal.</p>
                  </div>
                )}

                {/* Pickup — no address needed */}
                {orderMode === 'pickup' && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-4">
                    <div className="flex items-center gap-2 mb-1">
                      <Package size={14} className="text-primary" />
                      <p className="text-xs font-black text-primary uppercase tracking-widest">Take Away</p>
                    </div>
                    <p className="text-xs text-text-muted">Your order will be ready at the counter. Show this order number when you arrive. Card/UPI orders are prepaid online and placed only after payment is confirmed — cash orders are paid at the counter.</p>
                    <input id="cart-pickup-notes" name="pickup_notes" aria-label="Pickup instructions" value={deliveryNotes} onChange={e => setDeliveryNotes(e.target.value)}
                      placeholder="Do you want any extra spoons or extra raita?"
                      className="w-full mt-3 bg-bg-main border border-white/10 px-3 py-2 rounded-xl text-white text-xs focus:outline-none focus:border-primary transition-all placeholder:text-text-muted/50" />
                    {/* Extra items for pickup */}
                    <div className="mt-3 space-y-1.5">
                      <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Need Extra Items?</p>
                      <div className="flex flex-wrap gap-2">
                        {['Spoons', 'Sambar', 'Chutney', 'Extra Raita', 'Curry', 'Napkins'].map(item => {
                          const selected = pickupExtraItems.split(',').map(s => s.trim()).filter(Boolean).includes(item);
                          return (
                            <button key={item} type="button"
                              onClick={() => {
                                const current = pickupExtraItems.split(',').map(s => s.trim()).filter(Boolean);
                                const updated = selected ? current.filter(i => i !== item) : [...current, item];
                                setPickupExtraItems(updated.join(', '));
                              }}
                              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${selected ? 'bg-amber-500/20 border-amber-500/50 text-amber-400' : 'bg-white/5 border-white/10 text-text-muted hover:text-white hover:border-white/20'}`}>
                              {item}
                            </button>
                          );
                        })}
                      </div>
                      <input id="cart-pickup-extras" name="pickup_extras" aria-label="Custom extra items" value={pickupExtraItems} onChange={e => setPickupExtraItems(e.target.value)}
                        placeholder="Or type custom extras (e.g. extra spoons, sambar)..."
                        className="w-full bg-bg-main border border-white/10 px-3 py-2 rounded-xl text-white text-xs focus:outline-none focus:border-amber-500/50 transition-all placeholder:text-text-muted/50" />
                    </div>
                  </div>
                )}

                {/* Delivery — address mandatory */}
                {orderMode === 'delivery' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Delivery Address *</p>
                      <button type="button" onClick={handleUseCurrentLocation} disabled={locating}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-primary/10 border border-primary/30 text-primary text-[10px] font-black uppercase tracking-wide hover:bg-primary hover:text-white transition-all disabled:opacity-60 disabled:cursor-wait">
                        {locating ? <Loader size={11} className="animate-spin" /> : <MapPin size={11} />}
                        {locating ? 'Locating…' : 'Current Location'}
                      </button>
                    </div>
                    <textarea id="cart-delivery-address" name="delivery_address" autoComplete="street-address" aria-label="Delivery address" value={deliveryAddr}
                      onChange={e => { setDeliveryAddr(e.target.value); if (locCoords) setLocCoords(null); if (locationError) setLocationError(''); }} rows={2}
                      placeholder="Enter your full delivery address..."
                      className="w-full bg-bg-main border border-white/10 px-4 py-3 rounded-xl text-white text-xs focus:outline-none focus:border-primary transition-all resize-none placeholder:text-text-muted/50" />
                    {locationError && (
                      <p className="text-[10px] text-red-400 font-bold flex items-start gap-1.5">
                        <XCircle size={12} className="mt-px shrink-0" /> {locationError}
                      </p>
                    )}
                    <input id="cart-delivery-landmark" name="delivery_landmark" autoComplete="off" aria-label="Delivery landmark" value={deliveryNotes} onChange={e => setDeliveryNotes(e.target.value)}
                      placeholder="Landmark, floor, gate number... (optional)"
                      className="w-full bg-bg-main border border-white/10 px-4 py-2.5 rounded-xl text-white text-xs focus:outline-none focus:border-primary transition-all placeholder:text-text-muted/50" />
                    {/* Knock bell preference */}
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-black uppercase tracking-widest text-text-muted">Arrival Preference</p>
                      <div className="flex gap-2">
                        <label className={`flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border cursor-pointer transition-all ${knockBell ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-white/5 border-white/10 text-white/40'}`}>
                          <input type="radio" id="cart-knock-bell" name="knockBell" checked={knockBell} onChange={() => setKnockBell(true)} className="accent-orange-500 shrink-0" />
                          <span className="text-xs font-bold">🔔 Ring Bell / Knock</span>
                        </label>
                        <label className={`flex-1 flex items-center gap-2 px-3 py-2.5 rounded-xl border cursor-pointer transition-all ${!knockBell ? 'bg-secondary border-white/30 text-white' : 'bg-white/5 border-white/10 text-white/40'}`}>
                          <input type="radio" id="cart-dnd" name="knockBell" checked={!knockBell} onChange={() => setKnockBell(false)} className="accent-orange-500 shrink-0" />
                          <span className="text-xs font-bold">🤫 Do Not Disturb</span>
                        </label>
                      </div>
                    </div>
                    {/* ── Live Delivery Pricing Breakdown ─────────────────── */}
                    <div className="rounded-xl border border-primary/20 overflow-hidden">
                      {pricingLoading && (
                        <div className="flex items-center gap-2 p-3 bg-primary/5 text-text-muted text-xs animate-pulse">
                          <Truck size={13} className="text-primary shrink-0" />
                          Calculating delivery fee…
                        </div>
                      )}
                      {pricingError && !pricingLoading && (
                        <div className="p-3 bg-red-500/10 text-red-400 text-xs font-bold flex items-start justify-between gap-2">
                          <span>{pricingError}</span>
                          <button
                            type="button"
                            onClick={() => setPricingRetryKey(k => k + 1)}
                            className="shrink-0 px-2 py-1 rounded-md border border-red-400/40 text-[10px] font-black uppercase tracking-wide hover:bg-red-400/20 transition-all"
                          >
                            Retry
                          </button>
                        </div>
                      )}
                      {pricingData && !pricingLoading && (
                        <div className="bg-primary/5 p-3 space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-widest text-primary flex items-center gap-1.5">
                            <Truck size={11} /> Delivery Details
                          </p>
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <div className="bg-black/20 rounded-lg p-2">
                              <p className="text-text-muted text-[10px]">Distance</p>
                              <p className="text-white font-bold">{pricingData.distance}</p>
                            </div>
                            <div className="bg-black/20 rounded-lg p-2">
                              <p className="text-text-muted text-[10px]">Est. Time</p>
                              <p className="text-white font-bold">{pricingData.duration}</p>
                            </div>
                          </div>
                          {pricingData.freeDelivery ? (
                            <p className="text-green-400 text-xs font-bold text-center">🎉 Free delivery — ₹0 on this order!</p>
                          ) : (
                            <div className="space-y-1 text-xs text-text-muted">
                              <div className="flex justify-between">
                                <span>Base (first {pricingData.breakdown?.baseKm ?? 3} km)</span>
                                <span className="text-white">₹{pricingData.breakdown?.base}</span>
                              </div>
                              {(pricingData.breakdown?.distanceCharge || 0) > 0 && (
                                <div className="flex justify-between">
                                  <span>Distance charge</span>
                                  <span className="text-white">₹{pricingData.breakdown.distanceCharge}</span>
                                </div>
                              )}
                              {(pricingData.breakdown?.timeCharge || 0) > 0 && (
                                <div className="flex justify-between">
                                  <span>{pricingData.breakdown.timeLabel}</span>
                                  <span className="text-yellow-400">₹{pricingData.breakdown.timeCharge}</span>
                                </div>
                              )}
                              {(pricingData.breakdown?.smallOrderFee || 0) > 0 && (
                                <div className="flex justify-between">
                                  <span>Small order fee</span>
                                  <span className="text-orange-400">₹{pricingData.breakdown.smallOrderFee}</span>
                                </div>
                              )}
                              <div className="flex justify-between border-t border-white/10 pt-1 font-bold text-primary">
                                <span>Delivery Fee</span>
                                <span>₹{pricingData.deliveryFee}</span>
                              </div>
                            </div>
                          )}
                          {pricingData.source === 'estimated' && (
                            <p className="text-[9px] text-text-muted italic">* Estimated from the delivery address — final fee may vary slightly</p>
                          )}
                        </div>
                      )}
                      {!pricingData && !pricingLoading && !pricingError && (
                        <div className="flex items-center gap-2 p-3 bg-primary/5 text-text-muted text-xs">
                          <Truck size={13} className="text-primary shrink-0" />
                          Enter your address above to see delivery fee
                        </div>
                      )}
                    </div>

                    {!deliveryAddr.trim() && (
                      <p className="text-[10px] text-yellow-400 font-bold">⚠ Delivery address is required</p>
                    )}
                  </div>
                )}
              </div>

              {/* Error */}
              {orderError && (
                <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-4 py-3 text-red-400 text-xs font-bold flex items-center gap-2">
                  <XCircle size={14} /> {orderError}
                </div>
              )}

              {/* Place order button */}
              <button
                onClick={openContactForm}
                disabled={placing || dineInLocating || cart.length === 0 || (orderMode === 'dinein' && !selectedTable) || (orderMode === 'delivery' && !deliveryAddr.trim())}
                aria-live="polite"
                className={`relative w-full py-5 rounded-2xl font-black text-sm uppercase tracking-widest micro-order-btn group disabled:opacity-60 disabled:cursor-not-allowed transition-all${orderFx === 'placed' ? ' is-placed' : ''}`}
                style={{ background: 'linear-gradient(135deg, #f59e0b 0%, #d97706 100%)', boxShadow: '0 4px 24px rgba(245,158,11,0.35)' }}
              >
                {/* Shine effect */}
                <span className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-300"
                  style={{ background: 'linear-gradient(135deg, rgba(255,255,255,0.15) 0%, transparent 60%)' }} />
                <span className="relative flex items-center justify-center gap-3 text-white">
                  {orderFx === 'placed' ? (
                    <>
                      <SuccessCheck size={24} variant="success" ring={false} strokeWidth={5.2} label="Order placed successfully" />
                      <span>Order Placed</span>
                    </>
                  ) : orderFx === 'launching' ? (
                    <>
                      <Loader size={18} className="animate-spin" />
                      <span>Placing Order...</span>
                    </>
                  ) : placing || dineInLocating ? (
                    <>
                      <Loader size={18} className="animate-spin" />
                      <span>{dineInLocating ? 'Checking your location...' : 'Placing Order...'}</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag size={18} />
                      <span>Place Order</span>
                      <span className="flex items-center justify-center w-7 h-7 bg-white/20 rounded-full group-hover:translate-x-1 transition-transform">
                        <ArrowRight size={14} />
                      </span>
                    </>
                  )}
                </span>
                {orderFx !== 'idle' && (
                  <span className="micro-plane-wrap text-white" aria-hidden="true">
                    <Send size={16} />
                    <span className="micro-trail" />
                    <span className="micro-trail" />
                    <span className="micro-trail" />
                  </span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Contact details form — required before the order goes to the kitchen ── */}
      {/* No AnimatePresence here: an interrupted exit animation can leave an
          invisible full-screen overlay behind that blocks every click. */}
      {showContact && (
        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 overflow-y-auto"
          onClick={() => { if (!placing) { setShowContact(false); setContactError(''); } }}
        >
          <motion.form
            initial={{ scale: 0.95, opacity: 0, y: 20 }} animate={{ scale: 1, opacity: 1, y: 0 }}
            onClick={e => e.stopPropagation()}
            onSubmit={handleContactSubmit}
            noValidate
              className="w-full max-w-md bg-[#1a1a1a] border border-white/10 rounded-3xl p-6 my-auto space-y-5 shadow-3xl"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-primary">Almost there</p>
                  <h3 className="text-xl font-black text-white mt-1">Confirm your order</h3>
                  <p className="text-xs text-text-muted mt-1">Name and phone are required for your WhatsApp order updates — email is optional.</p>
                </div>
                <button type="button" onClick={() => { setShowContact(false); setContactError(''); }}
                  className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-white/60 hover:text-white flex items-center justify-center transition-all shrink-0">
                  <X size={15} />
                </button>
              </div>

              <div className="space-y-3">
                <label className="block space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted">Full Name *</span>
                  <div className="relative">
                    <User size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                    <input id="cart-contact-name" name="contact_name" autoComplete="name" value={contactName} onChange={e => setContactName(e.target.value)} placeholder="e.g. Rahul Sharma" autoFocus
                      className="w-full bg-[#252525] border border-white/10 pl-10 pr-3 py-3 rounded-xl text-white text-sm focus:border-primary outline-none transition-all" />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted">Phone Number *</span>
                  <div className="relative">
                    <Phone size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                    <input id="cart-contact-phone" name="contact_phone" autoComplete="tel" value={contactPhone} onChange={e => setContactPhone(e.target.value)} type="tel" inputMode="tel" placeholder="e.g. 98765 43210"
                      className="w-full bg-[#252525] border border-white/10 pl-10 pr-3 py-3 rounded-xl text-white text-sm focus:border-primary outline-none transition-all" />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-[10px] font-black uppercase tracking-widest text-text-muted">Email <span className="text-text-muted/60 normal-case tracking-normal">(optional)</span></span>
                  <div className="relative">
                    <Mail size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/30" />
                    <input id="cart-contact-email" name="contact_email" autoComplete="email" value={contactEmail} onChange={e => setContactEmail(e.target.value)} type="email" placeholder="you@example.com"
                      className="w-full bg-[#252525] border border-white/10 pl-10 pr-3 py-3 rounded-xl text-white text-sm focus:border-primary outline-none transition-all" />
                  </div>
                </label>
              </div>

              {/* Payment — take away and delivery only. Cash is paid at the
                  counter (take away) or to the rider (delivery). Card/UPI opens
                  Razorpay right away and the order is placed only after the
                  payment is confirmed. */}
              {needsPayment && !activeAddToOrder && (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-3.5 space-y-3">
                  <p className="text-[10px] font-black uppercase tracking-widest text-text-muted flex items-center gap-2">
                    <CreditCard size={13} className="text-primary" /> Payment Method <span className="text-red-400">*</span>
                  </p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'cash', label: 'Cash', emoji: '💵' },
                      { id: 'card', label: 'Card',  emoji: '💳' },
                      { id: 'upi',  label: 'UPI',   emoji: '📱' },
                    ].map(({ id, label, emoji }) => (
                      <button key={id} type="button"
                        onClick={() => choosePaymentMethod(id)}
                        className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border font-black text-xs uppercase tracking-widest transition-all ${
                          paymentMethod === id
                            ? 'bg-primary/15 border-primary text-primary'
                            : 'bg-white/5 border-white/10 text-text-muted hover:border-white/30 hover:text-white'
                        }`}>
                        <span className="text-lg">{emoji}</span>
                        {label}
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] leading-relaxed text-white/60">
                    {paymentMethod === 'cash'
                      ? (orderMode === 'delivery'
                          ? `Pay cash on delivery when your order arrives — our rider will collect ₹${grandTotal.toFixed(2)} at your door.`
                          : `Pay in cash at the counter when you collect your order — nothing to pay online — ₹${grandTotal.toFixed(2)}.`)
                      : paymentMethod === 'card' || paymentMethod === 'upi'
                        ? `You will be taken to the secure Razorpay page to pay ₹${grandTotal.toFixed(2)} by ${PAYMENT_LABELS[paymentMethod] || paymentMethod}. Your order is placed only after the payment is confirmed — if you do not complete the payment, the order is not placed.`
                        : 'Choose how you want to pay, then continue to payment.'}
                  </p>
                  {!paymentMethod && (
                    <p className="text-[10px] text-yellow-400 font-bold">⚠ Select a payment method to continue</p>
                  )}
                </div>
              )}

              {activeAddToOrder && (
                <div className="rounded-2xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-3">
                  <p className="text-[11px] leading-relaxed text-amber-200">
                    These items will be added to your existing order — payment stays on that same bill, nothing is charged now.
                  </p>
                </div>
              )}

              {/* Where the details go: a lead the restaurant can message later,
                  the chatbot's own note of this order, and a WhatsApp
                  confirmation sent to the number given. */}
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
                <p className="text-[9px] font-black uppercase tracking-widest text-text-muted">Saved with this order</p>
                <p className="text-[11px] leading-relaxed text-white/60 mt-1">
                  Your name, phone and email join the restaurant&rsquo;s leads list, and this order — {itemCount} item{itemCount === 1 ? '' : 's'} · {rupees(grandTotal)}, with names and prices — is saved to the restaurant&rsquo;s chat assistant. Once the kitchen accepts the order, the order details, bill total and status are sent to your WhatsApp number.
                </p>
              </div>

              {contactError && (
                <p className="text-[11px] font-bold text-red-400 bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2">{contactError}</p>
              )}

              <div className="flex items-end justify-between gap-3 border-t border-white/10 pt-4">
                <div>
                  <p className="text-[9px] font-black uppercase tracking-widest text-text-muted">Amount Payable</p>
                  <p className="text-xl font-black text-primary">₹{grandTotal.toFixed(2)}</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => { setShowContact(false); setContactError(''); }}
                    className="px-4 py-3 rounded-xl bg-white/5 border border-white/10 text-white text-[10px] font-black uppercase tracking-widest hover:bg-white/10 transition-all">
                    Cancel
                  </button>
                  <button type="submit"
                    className="px-5 py-3 rounded-xl bg-primary hover:bg-primary-hover text-white text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-all">
                    {needsPayment && !activeAddToOrder && (paymentMethod === 'card' || paymentMethod === 'upi')
                      ? <><CreditCard size={13} /> Proceed to Payment</>
                      : <><ShoppingBag size={13} /> Place Order</>}
                  </button>
                </div>
              </div>
          </motion.form>
        </motion.div>
      )}
    </div>
  );
};

export default Cart;