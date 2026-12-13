// Razorpay's checkout is a single global script — there is no npm package we
// need. It is fetched lazily, only when a customer actually pays, and cached so
// a second payment (or React StrictMode's double effect) never injects it twice.
const SCRIPT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

let loader = null;

export const loadRazorpay = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Payment window is only available in the browser.'));
  }
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (loader) return loader;

  loader = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${SCRIPT_SRC}"]`);
    const script = existing || document.createElement('script');

    const onLoad = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else { loader = null; reject(new Error('Payment window did not load. Please try again.')); }
    };

    if (existing?.dataset.loaded === 'true' && !window.Razorpay) {
      // A previous attempt finished but the global vanished (hard reload race).
      existing.remove();
      loader = null;
      loadRazorpay().then(resolve, reject);
      return;
    }

    script.addEventListener('load', onLoad);
    script.addEventListener('error', () => {
      loader = null;
      reject(new Error('Could not load the payment window. Check your connection and try again.'));
    });

    if (!existing) {
      script.src = SCRIPT_SRC;
      script.async = true;
      script.dataset.loaded = 'false';
      script.addEventListener('load', () => { script.dataset.loaded = 'true'; });
      document.body.appendChild(script);
    }
  });

  return loader;
};

/**
 * Opens the Razorpay modal for a server-created payment session.
 *
 * Resolves with the signed payload ({ razorpay_order_id, razorpay_payment_id,
 * razorpay_signature }) — the caller must still POST it to /payments/verify,
 * because only the server can prove the signature is genuine.
 * Resolves with { dismissed: true } when the customer closes the modal, and
 * rejects when the gateway reports a failed payment.
 */
export const openRazorpayCheckout = async ({ session, customer = {}, description }) => {
  const Razorpay = await loadRazorpay();

  return new Promise((resolve, reject) => {
    let settled = false;
    const settle = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const rzp = new Razorpay({
      key: session.key_id,
      amount: session.amount,
      currency: session.currency || 'INR',
      order_id: session.razorpay_order_id,
      name: 'Biryani Box',
      description: description || `Order ${session.order?.number || ''}`.trim(),
      image: '/favicon.svg',
      prefill: {
        name:    customer.name    || undefined,
        email:   customer.email   || undefined,
        contact: customer.phone   || undefined,
      },
      notes: { order_id: session.order?.id || '' },
      theme: { color: '#f59e0b' },
      handler: (response) => settle(resolve, response),
      modal: {
        ondismiss: () => settle(resolve, { dismissed: true }),
        escape: false,
      },
    });

    rzp.on('payment.failed', (response) => {
      const err = new Error(response?.error?.description || 'The payment did not go through. Please try another method.');
      err.code = response?.error?.code;
      settle(reject, err);
    });

    rzp.open();
  });
};
