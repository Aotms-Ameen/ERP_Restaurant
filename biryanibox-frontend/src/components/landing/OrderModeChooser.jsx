import React, { useEffect, useState } from 'react';
import { CreditCard, Package, Truck, UtensilsCrossed, X } from 'lucide-react';
import { tablesAPI } from '../../services/api';
import '../../styles/landing.css';
import {
  ORDER_MODE_LABELS,
  PAYMENT_LABELS,
  normalizeOrderMode,
  normalizePaymentMethod,
} from '../../utils/orderPreference';

const MODES = [
  {
    id: 'dinein',
    label: ORDER_MODE_LABELS.dinein,
    hint: 'Eat at the table',
    Icon: UtensilsCrossed,
  },
  {
    id: 'pickup',
    label: ORDER_MODE_LABELS.pickup,
    hint: 'Collect at the counter',
    Icon: Package,
  },
  {
    id: 'delivery',
    label: ORDER_MODE_LABELS.delivery,
    hint: 'Delivered to your door',
    Icon: Truck,
  },
];

const PAYMENT_OPTIONS = [
  { id: 'cash', emoji: '💵' },
  { id: 'card', emoji: '💳' },
  { id: 'upi',  emoji: '📱' },
];

/**
 * Shown once the customer has picked their items and heads to the cart:
 * pick Dine-in (with a table), Take away or Delivery — the latter two
 * require the payment method up front.
 */
export default function OrderModeChooser({
  open,
  initial = {},
  onConfirm,
  onClose,
  confirmLabel = 'Continue',
}) {
  const [mode, setMode] = useState('');
  const [payment, setPayment] = useState('');
  const [table, setTable] = useState('');
  const [tables, setTables] = useState([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [tablesError, setTablesError] = useState('');
  const [tablesReloadKey, setTablesReloadKey] = useState(0);
  const [error, setError] = useState('');

  // Reset to the saved choice each time the modal opens.
  useEffect(() => {
    if (!open) return;
    setMode(normalizeOrderMode(initial?.mode));
    setPayment(normalizePaymentMethod(initial?.payment));
    setTable(String(initial?.table || '').trim());
    setError('');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Table list is public; only needed for dine-in.
  useEffect(() => {
    if (!open || mode !== 'dinein') return undefined;
    let cancelled = false;
    setTablesLoading(true);
    setTablesError('');
    tablesAPI.getAll()
      .then((res) => {
        if (cancelled) return;
        const rows = Array.isArray(res?.data) ? res.data : [];
        const options = rows
          .filter((t) => t && (t.table_number != null || t.label))
          .map((t) => {
            const label = String(t.label || `Table ${t.table_number}`).trim();
            return { value: label, number: t.table_number };
          });
        setTables(options);
        setTable((prev) => (options.some((o) => o.value === prev) ? prev : ''));
      })
      .catch((err) => {
        if (!cancelled) setTablesError(err?.message || 'Could not load the tables.');
      })
      .finally(() => { if (!cancelled) setTablesLoading(false); });
    return () => { cancelled = true; };
  }, [open, mode, tablesReloadKey]);

  // Escape closes the picker without changing anything.
  useEffect(() => {
    if (!open || !onClose) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const needsPayment = mode === 'pickup' || mode === 'delivery';
  const canConfirm = !!mode && (mode === 'dinein' ? !!table : !!payment);

  const handleConfirm = () => {
    if (!mode) { setError('Please choose how you would like to order.'); return; }
    if (mode === 'dinein' && !table) { setError('Please select your table.'); return; }
    if (needsPayment && !payment) { setError('Please select a payment method.'); return; }
    setError('');
    onConfirm({
      mode,
      payment: needsPayment ? payment : '',
      table: mode === 'dinein' ? table : '',
    });
  };

  return (
    <div
      className="bb-order-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bb-order-modal-title"
      onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}
    >
      <div className="bb-order-modal">
        <div className="bb-order-modal-head">
          <div>
            <span className="bb-eyebrow" style={{ marginBottom: 6 }}>ORDER PREFERENCE</span>
            <h3 id="bb-order-modal-title" className="bb-order-modal-title">
              How would you like your order?
            </h3>
          </div>
          {onClose && (
            <button type="button" className="bb-order-close" onClick={onClose} aria-label="Close">
              <X size={16} />
            </button>
          )}
        </div>

        <div className="bb-order-modes" role="group" aria-label="Order type">
          {MODES.map(({ id, label, hint, Icon }) => (
            <button
              key={id}
              type="button"
              title={hint}
              className={`bb-order-mode${mode === id ? ' is-active' : ''}`}
              aria-pressed={mode === id}
              onClick={() => { setMode(id); setError(''); }}
            >
              <Icon size={12} strokeWidth={2} aria-hidden="true" />
              <span className="bb-order-mode-label">{label}</span>
            </button>
          ))}
        </div>

        {mode === 'dinein' && (
          <div className="bb-order-section">
            <p className="bb-order-section-label">Select your table</p>
            {tablesLoading ? (
              <p className="bb-order-note">Loading tables…</p>
            ) : tablesError ? (
              <div className="bb-order-error-row">
                <span className="bb-order-error">{tablesError}</span>
                <button
                  type="button"
                  className="bb-order-retry"
                  onClick={() => setTablesReloadKey((k) => k + 1)}
                >
                  Retry
                </button>
              </div>
            ) : tables.length === 0 ? (
              <p className="bb-order-note">No tables are available right now — please ask our staff.</p>
            ) : (
              <div className="bb-order-tables" role="group" aria-label="Choose a table">
                {tables.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    className={`bb-order-table${table === t.value ? ' is-active' : ''}`}
                    aria-pressed={table === t.value}
                    onClick={() => { setTable(t.value); setError(''); }}
                  >
                    {t.value}
                  </button>
                ))}
              </div>
            )}
            <p className="bb-order-note bb-order-note--muted">
              Dine-in from the website is only available when you are at the restaurant — otherwise scan the QR code on your table to order. Pay at the table after your meal — no payment needed now.
            </p>
          </div>
        )}

        {needsPayment && (
          <div className="bb-order-section">
            <p className="bb-order-section-label">
              <CreditCard size={13} strokeWidth={1.75} />
              Payment method
            </p>
            <div className="bb-order-payments" role="group" aria-label="Payment method">
              {PAYMENT_OPTIONS.map(({ id, emoji }) => (
                <button
                  key={id}
                  type="button"
                  className={`bb-order-payment${payment === id ? ' is-active' : ''}`}
                  aria-pressed={payment === id}
                  onClick={() => { setPayment(id); setError(''); }}
                >
                  <span aria-hidden="true">{emoji}</span>
                  <span>{PAYMENT_LABELS[id]}</span>
                </button>
              ))}
            </div>
            <p className="bb-order-note bb-order-note--muted">
              {payment === 'cash'
                ? (mode === 'delivery'
                    ? 'Pay cash on delivery when your order arrives.'
                    : 'Pay cash at the counter when you collect your order.')
                : 'Card and UPI open the secure Razorpay payment window when you place the order. The order is placed only after the payment is confirmed — if you do not pay, the order is not placed.'}
            </p>
          </div>
        )}

        {error && <p className="bb-order-error">{error}</p>}

        <div className="bb-order-actions">
          {onClose && (
            <button type="button" className="bb-btn-secondary" onClick={onClose}>
              Cancel
            </button>
          )}
          <button
            type="button"
            className="bb-btn-primary"
            disabled={!canConfirm}
            onClick={handleConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
