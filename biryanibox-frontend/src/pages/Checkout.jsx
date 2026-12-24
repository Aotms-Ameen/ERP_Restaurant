import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
const MotionDiv = motion.div;
import { useCart, useAuth } from '../context/useContextHooks';
import { useNavigate } from 'react-router-dom';
import { checkoutAPI, loyaltyAPI, deliveryPricingAPI, paymentsAPI } from '../services/api';
import { getOrderType } from '../components/Navbar';
import {
  CreditCard, MapPin, CheckCircle, ChevronLeft,
  Home, ShieldCheck, Printer, Truck, Ticket, Tag, X, Flame, MessageSquare, Send,
} from 'lucide-react';
import { SPICE_LEVELS, SpiceMeter } from '../components/SpiceMeter';
import { openRazorpayCheckout } from '../utils/razorpay';
import SuccessCheck from '../components/micro/SuccessCheck';
import '../styles/cart-light.css';

// The navbar toggle emits 'dinein' | 'delivery', but the order record (and every
// downstream screen) uses 'dine-in'. Normalise once so we never store 'dinein'.
const toOrderType = (mode) => (mode === 'dinein' ? 'dine-in' : mode);

// Website dine-in is accepted only at the restaurant: ask the browser for the
// device location and let the server verify it against the restaurant radius.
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

// Mirrors the server's reward-code calculation so the preview matches what the
// order API will price from the code itself.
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

const Checkout = () => {
  const { cart, total, clearCart } = useCart();
  const { user }    = useAuth();
  const navigate    = useNavigate();

  const [step,            setStep]            = useState(1);
  const [orderType,       setOrderType]       = useState(() => toOrderType(getOrderType()));
  const [paymentMethod,   setPaymentMethod]   = useState('card');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes,   setDeliveryNotes]   = useState('');

  const [knockBell,       setKnockBell]       = useState(true); // true = ring bell, false = do not disturb
  // Kitchen preferences travel with the order so the kitchen and the waiter see
  // exactly what the customer asked for.
  const [spiceLevel,      setSpiceLevel]      = useState(2);
  const [instructions,    setInstructions]    = useState('');
  const [loading,         setLoading]         = useState(false);
  const [error,           setError]           = useState('');
  const [orderNumber,     setOrderNumber]     = useState('');
  const [earnedPoints,    setEarnedPoints]    = useState(0);
  // Place-order micro-interaction: idle -> launching (plane) -> placed (check)
  const [orderFx,         setOrderFx]         = useState('idle');
  const fxTimersRef = useRef([]);

  useEffect(() => () => {
    fxTimersRef.current.forEach((t) => window.clearTimeout(t));
  }, []);

  // Online payment — settled after the order row exists
  const [orderId,         setOrderId]         = useState(null);
  const [paying,          setPaying]          = useState(false);
  const [payment,         setPayment]         = useState(null); // { status, method, amount, message }

  // Reward coupons
  const [availableCoupons, setAvailableCoupons] = useState([]);
  const [appliedCoupon,    setAppliedCoupon]    = useState(null);
  const [couponLoading,    setCouponLoading]    = useState(false);

  // ── Delivery pricing (dynamic) ───────────────────────────────────────────
  const [pricingData,    setPricingData]    = useState(null);  // full API result
  const [pricingLoading, setPricingLoading] = useState(false);
  const [pricingError,   setPricingError]   = useState('');
  const pricingTimer = React.useRef(null);

  const subtotal       = total;
  const couponDiscount = appliedCoupon ? couponValueFor(appliedCoupon, subtotal) : 0;
  const dynamicFee     = pricingData?.deliveryFee ?? 0;
  const grandTotal     = Math.max(0, subtotal + (orderType === 'delivery' ? dynamicFee : 0) - couponDiscount);

  // Load the user's active reward codes from the server wallet
  useEffect(() => {
    if (!user?._id && !user?.id) return;
    loyaltyAPI.rewards()
      .then(res => {
        const coupons = (res.data?.coupons || []).filter(c => c.status === 'active');
        setAvailableCoupons(coupons);
      })
      .catch(() => {});
  }, [user]);

  // Stay in sync if user flips the navbar toggle while checkout is open
  useEffect(() => {
    const handler = (e) => setOrderType(toOrderType(e.detail));
    window.addEventListener('bb_order_mode_change', handler);
    return () => window.removeEventListener('bb_order_mode_change', handler);
  }, []);

  // ── Auto-calculate delivery fee when address changes ─────────────────────
  useEffect(() => {
    if (orderType !== 'delivery') { setPricingData(null); setPricingError(''); return; }
    if (!deliveryAddress || deliveryAddress.trim().length < 10) { setPricingData(null); setPricingError(''); return; }

    clearTimeout(pricingTimer.current);
    pricingTimer.current = setTimeout(async () => {
      setPricingLoading(true); setPricingError('');
      try {
        const res = await deliveryPricingAPI.calculate(deliveryAddress.trim(), subtotal);
        setPricingData(res.data);
      } catch (err) {
        console.error('[Checkout] delivery pricing failed:', err.message);
        setPricingError('Delivery fee could not be calculated — the kitchen will confirm it with your order.');
        setPricingData(null);
      } finally { setPricingLoading(false); }
    }, 800);

    return () => clearTimeout(pricingTimer.current);
  }, [deliveryAddress, orderType, subtotal]);

  const applyCoupon = async (coupon) => {
    setCouponLoading(true);
    setError('');
    if (coupon.min_order && subtotal < Number(coupon.min_order)) {
      setError(`This reward code needs a minimum order of ₹${coupon.min_order}.`);
      setCouponLoading(false);
      return;
    }
    setAppliedCoupon(coupon);
    setCouponLoading(false);
  };

  const removeCoupon = () => setAppliedCoupon(null);

  // Card / UPI runs once the order is confirmed. Closing the modal leaves the
  // order intact and the success screen offers a retry, so nothing is lost.
  // For take away and delivery a card/UPI payment is mandatory: the order sits
  // in awaiting_payment and only reaches the kitchen once payment is confirmed.
  const payForOrder = async ({ orderId: id, orderNumber: num }) => {
    if (!id) return;
    const mandatoryPrepay = orderType === 'delivery' || orderType === 'pickup';
    let chargeAmount = null; // rupees — the server decides the amount
    let payMode = null;      // 'test' | 'live' — surfaced so a test charge is never a surprise
    setPaying(true);
    setPayment({ status: 'pending', method: paymentMethod, amount: null, message: '' });
    try {
      const { data: session } = await paymentsAPI.create(id);
      chargeAmount = (session.amount || 0) / 100;
      payMode = session.mode || null;
      setPayment({ status: 'pending', method: paymentMethod, amount: chargeAmount, message: '', mode: payMode });
      const gateway = await openRazorpayCheckout({
        session,
        customer: { name: user?.name, email: user?.email, phone: user?.phone },
        description: `Order ${session?.order?.number || num || ''}`.trim(),
      });

      if (gateway?.dismissed) {
        setPayment({
          status: 'pending',
          method: paymentMethod,
          amount: chargeAmount,
          mode: payMode,
          message: mandatoryPrepay
            ? 'Payment was not completed. Your order is not placed yet — complete payment to send it to the kitchen.'
            : 'Payment was not completed. You can pay now, or settle at the counter.',
        });
        return;
      }

      const { data: verified } = await paymentsAPI.verify({
        order_id:            id,
        razorpay_order_id:   gateway.razorpay_order_id,
        razorpay_payment_id: gateway.razorpay_payment_id,
        razorpay_signature:  gateway.razorpay_signature,
      });

      setPayment({
        status: 'paid',
        method: verified?.method || paymentMethod,
        amount: Number(verified?.amount ?? session.amount ?? 0) / 100,
        mode: payMode,
      });
    } catch (err) {
      setPayment({
        status: 'failed',
        method: paymentMethod,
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

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (orderType === 'delivery' && !deliveryAddress.trim()) {
      setError('Please enter your delivery address.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      // Dine-in from the website (no table QR) is only for guests at the
      // restaurant — attach the device location for the server to verify.
      let dineInCoords = null;
      if (orderType === 'dine-in') {
        dineInCoords = await requestDineInLocation();
      }
      const payload = {
        payment_method:   paymentMethod,
        order_type:       orderType,
        delivery_address: deliveryAddress.trim() || undefined,
        delivery_notes:   deliveryNotes.trim()   || undefined,
        knock_bell:       knockBell,
        spiceness:        spiceLevel,                              // 0–3 heat preference
        special_instructions: instructions.trim() || undefined,    // free-text request
        // The order API prices the reward code from the database — the browser
        // sends the code only, never a discount amount.
        coupon_code:      appliedCoupon?.code      || undefined,
        ...(dineInCoords ? { customer_lat: dineInCoords.lat, customer_lng: dineInCoords.lng } : {}),
      };
      const res = await checkoutAPI.process(payload);
      const created    = res.data?.order;
      const createdId  = created?.id || created?._id || null;
      const createdNum = created?.order_number || `BOX-${Math.floor(Math.random() * 90000 + 10000)}`;
      setOrderNumber(createdNum);
      setOrderId(createdId);
      setEarnedPoints(res.data?.loyalty_points_earned || 0);

      // Backend confirmed the order — play the launch animation on the button
      // before swapping to the success screen.
      setOrderFx('launching');
      fxTimersRef.current.push(window.setTimeout(() => setOrderFx('placed'), 620));
      const fxDone = new Promise((resolve) => {
        fxTimersRef.current.push(window.setTimeout(resolve, 980));
      });

      if (paymentMethod === 'cash') {
        // Nothing to collect online — cash is settled at the counter or on delivery.
        await fxDone;
        setStep(2);
        clearCart();
        setTimeout(() => navigate('/'), 5000);
      } else if (orderType === 'delivery' || orderType === 'pickup') {
        // Take away / delivery paid by Card/UPI is only placed after payment
        // succeeds — start the gateway right away and swap screens once the
        // place-order animation has played, so a dismissed payment can be
        // retried from the success screen.
        const payPromise = payForOrder({ orderId: createdId, orderNumber: createdNum });
        await fxDone;
        setStep(2);
        clearCart();
        await payPromise;
      } else {
        // The order is already confirmed; the gateway payment happens on top of it.
        const payPromise = payForOrder({ orderId: createdId, orderNumber: createdNum });
        await fxDone;
        setStep(2);
        clearCart();
        await payPromise;
        setTimeout(() => navigate('/'), 5000);
      }
    } catch (err) {
      setOrderFx('idle');
      if (err?.code && String(err.code).startsWith('COUPON_')) setAppliedCoupon(null);
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Take away / delivery paid by Card/UPI is parked in awaiting_payment until
  // the gateway confirms — it is not placed before then.
  const prepayOrder = orderType === 'delivery' || orderType === 'pickup';
  const awaitingPrepay = prepayOrder && paymentMethod !== 'cash' && payment?.status !== 'paid';

  if (cart.length === 0 && step === 1) { navigate('/cart'); return null; }

  return (
    <div className="light-page min-h-screen p-6 md:p-12 relative overflow-hidden">
      <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-primary/5 blur-[120px] rounded-full -translate-y-1/2 translate-x-1/2 pointer-events-none" />

      <div className="container max-w-4xl mx-auto relative z-10">
        <button onClick={() => navigate('/cart')}
          className="flex items-center gap-2 text-text-muted hover:text-white transition-colors mb-10 group">
          <ChevronLeft size={20} className="group-hover:-translate-x-1 transition-transform" />
          Back to Cart
        </button>

        <AnimatePresence mode="wait">
          {step === 1 ? (
            <MotionDiv key="details" initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, scale: 0.95 }}
              className="grid lg:grid-cols-3 gap-12">
              <div className="lg:col-span-2 space-y-10">
                <div>
                  <h1 className="text-4xl font-bold font-heading">Secure Checkout</h1>
                  <div className={`inline-flex items-center gap-2 mt-3 px-4 py-2 rounded-full text-xs font-bold uppercase tracking-widest border ${orderType === 'delivery' ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-white/5 border-white/10 text-white/50'}`}>
                    {orderType === 'delivery' ? <><Truck size={13} /> Delivery Order</> : orderType === 'pickup' ? <><MapPin size={13} /> Pickup Order</> : <><MapPin size={13} /> Dine-In Order</>}
                  </div>
                </div>

                {error && <div className="px-4 py-3 bg-red-500/10 border border-red-500/30 rounded-xl text-red-400 text-sm">{error}</div>}

                <form onSubmit={handleCheckout} className="space-y-8">
                  {/* Delivery address */}
                  {orderType === 'delivery' && (
                    <div className="bg-secondary/40 p-8 rounded-3xl border border-primary/20 space-y-5">
                      <div className="flex items-center gap-4 text-primary font-bold uppercase tracking-widest text-xs">
                        <Truck size={18} /> Delivery Address
                      </div>
                      <div className="space-y-4">
                        <textarea required id="delivery-address" name="delivery_address" autoComplete="street-address" aria-label="Delivery address"
                          value={deliveryAddress} onChange={e => setDeliveryAddress(e.target.value)}
                          className="w-full bg-bg-main border border-white/10 p-4 rounded-xl text-sm focus:border-primary outline-none transition-colors resize-none"
                          placeholder="House No., Street, Area, City, ZIP code…" rows={3} />
                        <textarea id="delivery-notes" name="delivery_notes" autoComplete="off" aria-label="Delivery instructions"
                          value={deliveryNotes} onChange={e => setDeliveryNotes(e.target.value)}
                          className="w-full bg-bg-main border border-white/10 p-4 rounded-xl text-sm focus:border-primary outline-none transition-colors resize-none"
                          placeholder="Delivery instructions (Gate code, landmark…)" rows={2} />
                        {/* Knock Bell / Do Not Disturb */}
                        <div className="space-y-2">
                          <p className="text-[10px] font-black uppercase tracking-widest text-white/40">Arrival Preference</p>
                          <div className="flex gap-3">
                            <label className={`flex-1 flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${knockBell ? 'bg-primary/10 border-primary/40 text-primary' : 'bg-white/5 border-white/10 text-white/50'}`}>
                              <input type="radio" id="checkout-knock-bell" name="knockBell" checked={knockBell} onChange={() => setKnockBell(true)} className="accent-orange-500" />
                              <span className="text-xs font-bold">🔔 Ring Doorbell / Knock</span>
                            </label>
                            <label className={`flex-1 flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-all ${!knockBell ? 'bg-secondary/60 border-white/30 text-white' : 'bg-white/5 border-white/10 text-white/50'}`}>
                              <input type="radio" id="checkout-dnd" name="knockBell" checked={!knockBell} onChange={() => setKnockBell(false)} className="accent-orange-500" />
                              <span className="text-xs font-bold">🤫 Do Not Disturb</span>
                            </label>
                          </div>
                        </div>
                        {/* Dynamic Delivery Pricing Panel */}
                        <div className="rounded-xl border border-primary/20 overflow-hidden">
                          {pricingLoading && (
                            <div className="flex items-center gap-3 p-3 bg-primary/5">
                              <Truck size={14} className="text-primary shrink-0 animate-pulse" />
                              <p className="text-xs text-text-muted animate-pulse">Calculating delivery fee…</p>
                            </div>
                          )}
                          {pricingError && !pricingLoading && (
                            <div className="flex items-center gap-2 p-3 bg-red-500/10">
                              <p className="text-xs text-red-400">{pricingError}</p>
                            </div>
                          )}
                          {pricingData && !pricingLoading && (
                            <div className="bg-primary/5 p-3 space-y-2">
                              <div className="flex items-center gap-2 text-primary font-bold text-xs uppercase tracking-widest">
                                <Truck size={13} /> Delivery Details
                              </div>
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="bg-black/20 rounded-lg p-2">
                                  <p className="text-text-muted">Distance</p>
                                  <p className="text-white font-bold">{pricingData.distance}</p>
                                </div>
                                <div className="bg-black/20 rounded-lg p-2">
                                  <p className="text-text-muted">Est. Time</p>
                                  <p className="text-white font-bold">{pricingData.duration}</p>
                                </div>
                              </div>
                              {pricingData.freeDelivery ? (
                                <p className="text-green-400 text-xs font-bold text-center">🎉 Free delivery on this order!</p>
                              ) : (
                                <div className="space-y-1 text-xs text-text-muted">
                                  <div className="flex justify-between"><span>Base ({pricingData.breakdown?.base !== undefined ? `first ${3} km` : ''})</span><span className="text-white">₹{pricingData.breakdown?.base}</span></div>
                                  {(pricingData.breakdown?.distanceCharge || 0) > 0 && (
                                    <div className="flex justify-between"><span>Distance charge</span><span className="text-white">₹{pricingData.breakdown.distanceCharge}</span></div>
                                  )}
                                  {(pricingData.breakdown?.timeCharge || 0) > 0 && (
                                    <div className="flex justify-between"><span>{pricingData.breakdown.timeLabel}</span><span className="text-yellow-400">₹{pricingData.breakdown.timeCharge}</span></div>
                                  )}
                                  {(pricingData.breakdown?.smallOrderFee || 0) > 0 && (
                                    <div className="flex justify-between"><span>Small order fee</span><span className="text-orange-400">₹{pricingData.breakdown.smallOrderFee}</span></div>
                                  )}
                                  <div className="flex justify-between border-t border-white/10 pt-1 font-bold text-primary">
                                    <span>Delivery Fee</span><span>₹{pricingData.deliveryFee}</span>
                                  </div>
                                  {pricingData.source === 'estimated' && (
                                    <p className="text-[10px] text-text-muted italic">* Estimated — add Google Maps API key for exact routing</p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}
                          {!pricingData && !pricingLoading && !pricingError && (
                            <div className="flex items-center gap-3 p-3 bg-primary/5">
                              <Truck size={14} className="text-primary shrink-0" />
                              <p className="text-xs text-text-muted">Enter your address above to see the delivery fee.</p>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Pickup / dine-in info */}
                  {orderType !== 'delivery' && (
                    <div className="bg-secondary/40 p-8 rounded-3xl border border-white/5 space-y-4">
                      <div className="flex items-center gap-4 text-primary font-bold uppercase tracking-widest text-xs">
                        <MapPin size={18} /> {orderType === 'pickup' ? 'Pickup Location' : 'Table Service'}
                      </div>
                      <div className="flex items-start gap-4 p-4 bg-white/5 rounded-xl border border-white/10">
                        <Home size={20} className="text-primary mt-1 shrink-0" />
                        <div>
                          <p className="text-sm font-bold text-white">AOTMS ERP — Main Kitchen</p>
                          <p className="text-xs text-text-muted mt-1">
                            {orderType === 'pickup'
                              ? 'Ready in 15–20 minutes after order confirmation'
                              : 'Goes straight to the kitchen — served at your table in 15–20 minutes. Dine-in from the website is available only when you are at the restaurant (your location is checked when you place the order).'}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Spice preference + kitchen instructions — stored on the order */}
                  <div className="bg-secondary/40 p-8 rounded-3xl border border-white/5 space-y-6">
                    <div className="flex items-center gap-4 text-primary font-bold uppercase tracking-widest text-xs">
                      <Flame size={18} /> Spice Level
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3" role="radiogroup" aria-label="Spice level">
                      {SPICE_LEVELS.map(opt => {
                        const active = spiceLevel === opt.value;
                        return (
                          <button key={opt.value} type="button" role="radio" aria-checked={active}
                            aria-label={`${opt.label} spice level`}
                            onClick={() => setSpiceLevel(opt.value)}
                            className={`flex flex-col items-center gap-2 py-4 rounded-2xl border transition-all ${active ? 'bg-primary/10 border-primary' : 'bg-white/5 border-white/5 hover:border-white/20'}`}>
                            <SpiceMeter level={opt.value} size={15}
                              emptyColor={active ? 'rgba(42,31,20,0.30)' : 'rgba(42,31,20,0.16)'} />
                            <span className={`text-[11px] font-black uppercase tracking-widest ${active ? 'text-primary' : 'text-white/50'}`}>
                              {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="space-y-2">
                      <label htmlFor="checkout-instructions" className="flex items-center gap-2 text-[10px] font-black uppercase tracking-widest text-white/40">
                        <MessageSquare size={12} /> Special instructions
                      </label>
                      <textarea id="checkout-instructions" name="special_instructions" value={instructions} onChange={e => setInstructions(e.target.value)}
                        maxLength={500} rows={3}
                        className="w-full bg-bg-main border border-white/10 p-4 rounded-xl text-sm focus:border-primary outline-none transition-colors resize-none"
                        placeholder="Allergies, no onions, extra raita, cutlery…" />
                      <p className="text-[10px] text-text-muted text-right">{instructions.length}/500</p>
                    </div>
                  </div>

                  {/* Reward Coupons */}
                  {availableCoupons.length > 0 && (
                    <div className="bg-secondary/40 p-6 rounded-3xl border border-yellow-500/20 space-y-4">
                      <div className="flex items-center gap-2 text-yellow-400 font-bold uppercase tracking-widest text-xs">
                        <Ticket size={16} /> Your Reward Coupons
                      </div>
                      {appliedCoupon ? (
                        <div className="flex items-center justify-between p-3 bg-green-500/10 border border-green-500/30 rounded-xl">
                          <div className="flex items-center gap-2 text-green-400 font-black text-sm">
                            <Tag size={14} /> ₹{appliedCoupon.amount} coupon applied — {appliedCoupon.code}
                          </div>
                          <button type="button" onClick={removeCoupon}
                            className="text-text-muted hover:text-red-400 transition-colors p-1">
                            <X size={14} />
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <p className="text-xs text-text-muted">Click a coupon to apply it at checkout:</p>
                          <div className="flex flex-wrap gap-2">
                            {availableCoupons.map(c => (
                              <button key={c.code} type="button"
                                onClick={() => applyCoupon(c)}
                                disabled={couponLoading}
                                className="flex items-center gap-2 px-4 py-2.5 bg-yellow-500/10 border border-yellow-500/30 text-yellow-400 rounded-xl text-sm font-black hover:bg-yellow-500/20 transition-all">
                                <Ticket size={13} /> ₹{c.amount} off · {c.code}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Payment: take away and delivery both accept Cash (at the counter /
                      on delivery), Card or UPI. Card/UPI orders are placed only after
                      payment is confirmed. */}
                  <div className="bg-secondary/40 p-8 rounded-3xl border border-white/5 space-y-6">
                    <div className="flex items-center gap-4 text-primary font-bold uppercase tracking-widest text-xs">
                      <CreditCard size={18} /> Payment Method
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      {['cash', 'card', 'upi'].map(p => (
                        <button key={p} type="button" onClick={() => setPaymentMethod(p)}
                          className={`py-6 rounded-2xl border transition-all flex flex-col items-center gap-3 ${paymentMethod === p ? 'bg-primary/10 border-primary text-primary' : 'bg-white/5 border-white/5 text-text-muted hover:border-white/20'}`}>
                          <div className="text-xs font-bold uppercase tracking-widest">{p === 'upi' ? 'UPI' : p === 'card' ? 'Card' : 'Cash'}</div>
                          <ShieldCheck size={20} className={paymentMethod === p ? 'opacity-100' : 'opacity-20'} />
                        </button>
                      ))}
                    </div>
                    <div className="bg-black/20 p-4 rounded-2xl border border-white/5 border-dashed">
                      <p className="text-[10px] text-text-muted font-bold uppercase tracking-widest text-center">
                        {orderType === 'delivery' && paymentMethod === 'cash'
                          ? 'Pay cash when your order is delivered — no online payment needed'
                          : orderType === 'pickup' && paymentMethod === 'cash'
                            ? 'Pay cash at the counter when you collect your order — no online payment needed'
                            : orderType !== 'dine-in' && (paymentMethod === 'card' || paymentMethod === 'upi')
                              ? 'Card/UPI is prepaid — your order is placed only after payment is confirmed'
                              : 'Secured by Razorpay · PCI-DSS compliant'}
                      </p>
                    </div>
                  </div>

                  <button type="submit" id="checkoutSubmit" className="hidden" />
                </form>
              </div>

              {/* Order Summary sidebar */}
              <div className="lg:col-span-1 space-y-8 h-fit lg:sticky lg:top-12">
                <div className="bg-secondary p-8 rounded-3xl border border-white/10 shadow-2xl">
                  <h2 className="text-xl font-bold font-heading mb-6">Order Summary</h2>
                  <div className="space-y-3 mb-6 max-h-52 overflow-y-auto">
                    {cart.map((item, i) => (
                      <div key={i} className="flex justify-between text-sm text-text-muted">
                        <span className="truncate mr-2">{item.name} ×{item.quantity}</span>
                        <span className="shrink-0">₹{((item.price || item.unit_price || 0) * item.quantity).toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                  <div className="space-y-2 mb-4 text-sm text-text-muted border-t border-white/10 pt-4">
                    <div className="flex justify-between"><span>Subtotal</span><span>₹{subtotal.toFixed(2)}</span></div>
                    {orderType === 'delivery' && (
                      <div className="flex justify-between text-primary">
                        <span className="flex items-center gap-1"><Truck size={12} /> Delivery fee</span>
                        <span>{pricingLoading ? '…' : pricingData ? `+₹${dynamicFee}` : '—'}</span>
                      </div>
                    )}
                    {appliedCoupon && (
                      <div className="flex justify-between text-green-400 font-bold">
                        <span className="flex items-center gap-1"><Tag size={12} /> Reward Coupon</span>
                        <span>-₹{couponDiscount.toFixed(2)}</span>
                      </div>
                    )}
                  </div>
                  <div className="pt-4 border-t border-white/10 flex justify-between items-center text-xl font-bold mb-6">
                    <span>Total</span>
                    <span className="text-primary">₹{grandTotal.toFixed(2)}</span>
                  </div>
                  <button
                    onClick={() => document.getElementById('checkoutSubmit').click()}
                    disabled={loading}
                    aria-live="polite"
                    className={`btn-primary micro-order-btn w-full py-5 flex items-center justify-center gap-3 text-[13px] shadow-xl shadow-primary/20 disabled:opacity-60${orderFx === 'placed' ? ' is-placed' : ''}`}>
                    {orderFx === 'placed' ? (
                      <>
                        <span>Order Placed</span>
                        <SuccessCheck
                          size={22}
                          variant="success"
                          ring={false}
                          strokeWidth={5.2}
                          className="micro-order-check-abs"
                          label="Order placed successfully"
                        />
                      </>
                    ) : loading
                      ? 'Processing…'
                      : (orderType !== 'dine-in' && (paymentMethod === 'card' || paymentMethod === 'upi')
                          ? 'Proceed to Payment'
                          : 'Place Order')}
                    {orderFx !== 'idle' && (
                      <span className="micro-plane-wrap" aria-hidden="true">
                        <Send size={16} />
                        <span className="micro-trail" />
                        <span className="micro-trail" />
                        <span className="micro-trail" />
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </MotionDiv>
          ) : (
            <MotionDiv key="success" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
              className="py-28 text-center space-y-8">
              <div className="relative inline-block">
                {payment?.status === 'paid' ? (
                  <SuccessCheck
                    size={96}
                    variant="success"
                    className="mx-auto relative z-10"
                    label="Payment successful"
                  />
                ) : payment?.status === 'failed' ? (
                  <SuccessCheck
                    size={96}
                    variant="fail"
                    className="mx-auto relative z-10"
                    label="Payment failed"
                  />
                ) : (
                  <CheckCircle size={96} className="text-primary mx-auto relative z-10" />
                )}
                <div className="absolute inset-x-0 bottom-0 top-0 bg-primary/20 blur-[60px] rounded-full animate-pulse" />
              </div>
              <div>
                <h2 className="text-4xl font-bold font-heading mb-3">
                  {awaitingPrepay
                    ? 'Complete Payment to Place Your Order'
                    : 'Order Confirmed!'}
                </h2>
                <p className="text-text-muted text-sm font-medium">
                  {orderType === 'delivery'
                    ? paymentMethod === 'cash'
                      ? '🚚 Your order is with the kitchen — pay cash when it is delivered.'
                      : (payment?.status === 'paid'
                          ? '🚴 Payment received — your order is with the kitchen.'
                          : '💳 Your delivery order is reserved — it goes to the kitchen only after payment is confirmed.')
                    : orderType === 'pickup'
                      ? paymentMethod === 'cash'
                        ? '📦 Your order is with the kitchen — pay cash at the counter when you collect it.'
                        : (payment?.status === 'paid'
                            ? '✅ Payment received — your order is with the kitchen, ready for pickup in ~15 min.'
                            : '💳 Your take away order is reserved — it goes to the kitchen only after payment is confirmed.')
                      : '🍽 Your order is with the kitchen — it will be served at your table.'}
                </p>
              </div>
              <div className="flex flex-col items-center gap-4">
                <div className="flex items-center gap-3 bg-white/5 py-2.5 px-6 rounded-full border border-white/10">
                  <ShieldCheck size={18} className="text-primary" />
                  <span className="text-[10px] font-bold uppercase tracking-widest">Order #{orderNumber} {awaitingPrepay ? 'Reserved' : 'Confirmed'}</span>
                </div>

                {/* Online payment — a prepaid take away / delivery order is only
                    placed once this succeeds; the banner allows a retry. */}
                {payment && (payment.status === 'paid' ? (
                  <div className="flex items-center gap-2 rounded-xl border border-green-500/30 bg-green-500/10 px-5 py-3 text-xs font-black text-green-400 micro-fade-up">
                    <CheckCircle size={15} className="micro-icon-pop" />
                    Paid ₹{Number(payment.amount || 0).toFixed(2)}{payment.method ? ` · ${String(payment.method).toUpperCase()}` : ''}
                  </div>
                ) : (
                  <div className={`w-full max-w-sm rounded-2xl border p-4 text-left space-y-2.5 ${payment.status === 'failed' ? 'border-red-500/30 bg-red-500/10 micro-shake' : 'border-yellow-500/30 bg-yellow-500/10'}`}>
                    <p className={`flex items-center gap-2 text-[10px] font-black uppercase tracking-widest ${payment.status === 'failed' ? 'text-red-400' : 'text-yellow-400'}`}>
                      <CreditCard size={14} /> Payment pending{payment.amount ? ` · ₹${Number(payment.amount).toFixed(2)}` : ''}
                      {payment.mode === 'test' && (
                        <span className="ml-auto shrink-0 whitespace-nowrap rounded-full border border-yellow-500/30 bg-yellow-500/10 px-2 py-0.5 text-[9px] tracking-widest">Test mode</span>
                      )}
                    </p>
                    <p className="text-[11px] font-medium text-white/60 leading-relaxed">
                      {payment.message || (prepayOrder
                        ? 'Complete the payment to place your order and send it to the kitchen.'
                        : 'Complete the payment to settle this order, or pay at the counter.')}
                    </p>
                    <button onClick={() => payForOrder({ orderId, orderNumber })}
                      disabled={paying}
                      className="w-full py-2.5 rounded-xl bg-primary text-white text-[10px] font-black uppercase tracking-widest hover:bg-primary-hover transition-all disabled:opacity-60">
                      {paying ? 'Opening payment…' : 'Pay now'}
                    </button>
                  </div>
                ))}
                {earnedPoints > 0 && (
                  <div className="flex items-center gap-2 text-xs text-primary font-bold bg-primary/10 px-4 py-2 rounded-full border border-primary/20">
                    🎉 +{earnedPoints} loyalty points earned!
                  </div>
                )}
                {appliedCoupon && (
                  <div className="flex items-center gap-2 text-xs text-green-400 font-bold bg-green-500/10 px-4 py-2 rounded-full border border-green-500/20">
                    <Ticket size={13} /> ₹{couponDiscount} reward coupon redeemed!
                  </div>
                )}
                <div className="flex gap-4 mt-2">
                  <button onClick={() => window.print()}
                    className="flex items-center gap-2 px-6 py-3 bg-white/5 border border-white/10 rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-white/10 transition-all">
                    <Printer size={14} /> Print Invoice
                  </button>
                  <button onClick={() => navigate('/')}
                    className="flex items-center gap-2 px-6 py-3 bg-primary text-white rounded-xl text-[10px] font-bold uppercase tracking-widest hover:bg-primary-hover transition-all">
                    Back to Home
                  </button>
                </div>
                {(paymentMethod === 'cash' || orderType === 'dine-in') ? (
                  <p className="text-[10px] text-text-muted italic">Returning to home in 5 seconds…</p>
                ) : null}
              </div>
            </MotionDiv>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default Checkout;