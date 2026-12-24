import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ClipboardList, Copy, ExternalLink, Eye,
  Loader, MessageSquare, Phone, RefreshCw, Send, Star, X,
} from 'lucide-react';
import { reviewManagementAPI } from '../services/api';
import { useDownloadFX, DownloadStatusIcon, downloadStatusLabel } from './micro/useDownloadFX';

const ORDER_TYPE_LABEL = {
  'dine-in': 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  general: 'General',
};

const FEEDBACK_STATUSES = ['new', 'reviewed', 'resolved', 'closed'];
const RESOLUTION_STATUSES = ['none', 'open', 'in_progress', 'resolved'];

const EMPTY_REVIEW_FILTERS = {
  date_from: '', date_to: '', rating: '', customer_name: '', order_id: '', order_type: '', status: '',
};
const EMPTY_AUTO_FILTERS = {
  date_from: '', date_to: '', order_type: '', sending_status: '', delivery_status: '',
};

const FEEDBACK_STATUS_TONE = { new: 'info', reviewed: 'success', resolved: 'success', closed: 'neutral' };
const SENDING_TONE = { pending: 'warning', sending: 'info', sent: 'success', failed: 'error' };
const DELIVERY_TONE = { pending: 'neutral', sent: 'info', delivered: 'success', read: 'success', failed: 'error' };
const RESOLUTION_LABEL = { none: 'No follow-up', open: 'Open', in_progress: 'In progress', resolved: 'Resolved' };

const formatDateTime = (value) => {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

const Stars = ({ rating = 0, size = 13 }) => (
  <span style={{ display: 'inline-flex', gap: 1, color: '#f59e0b' }} aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star key={n} size={size} strokeWidth={1.8} fill={n <= rating ? 'currentColor' : 'none'}
        style={{ color: n <= rating ? '#f59e0b' : '#cbd5e1' }} aria-hidden="true" />
    ))}
  </span>
);

const Badge = ({ tone = 'neutral', children, title }) => (
  <span className={`gl-badge gl-badge--${tone}`} title={title}>{children}</span>
);

const Kpi = ({ label, value, hint }) => (
  <div className="gl-kpi">
    <span className="gl-kpi__label">{label}</span>
    <span className="gl-kpi__value">{value}</span>
    {hint ? <span className="gl-muted" style={{ fontSize: 11 }}>{hint}</span> : null}
  </div>
);

const Analytics = ({ stats, loading }) => {
  if (!stats && loading) {
    return (
      <div className="gl-panel" style={{ padding: 20 }}>
        <div className="gl-row"><Loader size={16} className="animate-spin" /><span className="gl-muted">Loading review analytics…</span></div>
      </div>
    );
  }
  if (!stats) return null;

  const ratingCounts = stats.rating_counts || {};
  const orderTypes = stats.order_types || {};
  const automation = stats.automation || {};
  const total = stats.total || 0;
  const maxBar = Math.max(1, ...FEEDBACK_STATUSES.map(() => 0), ...[5, 4, 3, 2, 1].map((r) => ratingCounts[r] || 0));

  return (
    <div className="gl-stack" style={{ gap: 16 }}>
      <div className="gl-grid">
        <Kpi label="Total feedback" value={total} hint="All submissions" />
        <Kpi label="Average rating" value={total ? Number(stats.average_rating || 0).toFixed(2) : '—'} hint="Out of 5 stars" />
        <Kpi label="Positive (4–5★)" value={stats.positive || 0} hint="Delighted guests" />
        <Kpi label="Needs attention (1–3★)" value={stats.attention || 0} hint={`${stats.open_followups || 0} open follow-up${(stats.open_followups || 0) === 1 ? '' : 's'}`} />
        <Kpi label="Dine-in reviews" value={orderTypes['dine-in'] || 0} />
        <Kpi label="Takeaway reviews" value={orderTypes.takeaway || 0} />
        <Kpi label="Delivery reviews" value={orderTypes.delivery || 0} />
        <Kpi label="Public testimonials" value={stats.public_testimonials || 0} hint="Approved for landing page" />
      </div>

      <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        <div className="gl-card">
          <div className="gl-section-head">
            <div>
              <span className="gl-eyebrow">RATING DISTRIBUTION</span>
              <h3 className="gl-h3" style={{ marginTop: 4 }}>How guests rated us</h3>
            </div>
          </div>
          <div className="gl-stack" style={{ gap: 10 }}>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = ratingCounts[star] || 0;
              const pct = total ? Math.round((count / total) * 100) : 0;
              return (
                <div key={star} className="gl-row" style={{ gap: 10, flexWrap: 'nowrap' }}>
                  <span className="gl-mono" style={{ width: 42, fontSize: 12, color: 'var(--gl-ink)' }}>{star}★</span>
                  <div style={{ flex: 1, height: 8, borderRadius: 999, background: 'var(--gl-surface-sunken)', overflow: 'hidden' }}>
                    <div style={{ width: `${total ? Math.max(2, (count / maxBar) * 100) : 0}%`, height: '100%', borderRadius: 999, background: star >= 4 ? 'var(--gl-success)' : star === 3 ? 'var(--gl-warning)' : 'var(--gl-error)', opacity: count ? 1 : 0 }} />
                  </div>
                  <span className="gl-mono" style={{ width: 70, textAlign: 'right', fontSize: 11, color: 'var(--gl-ink-muted)' }}>{count} · {pct}%</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="gl-card">
          <div className="gl-section-head">
            <div>
              <span className="gl-eyebrow">WHATSAPP AUTOMATION</span>
              <h3 className="gl-h3" style={{ marginTop: 4 }}>Review request delivery</h3>
            </div>
            <span className="gl-badge gl-badge--info">{automation.total || 0} requests</span>
          </div>
          <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10 }}>
            <Kpi label="Sent" value={automation.sent || 0} />
            <Kpi label="Delivered" value={automation.delivered || 0} />
            <Kpi label="Pending" value={automation.pending || 0} />
            <Kpi label="Failed" value={automation.failed || 0} />
            <Kpi label="Feedback received" value={automation.feedback_received || 0} />
          </div>
        </div>
      </div>
    </div>
  );
};

const FilterField = ({ label, children }) => (
  <label className="gl-field">
    <span className="gl-label" style={{ marginBottom: 0 }}>{label}</span>
    {children}
  </label>
);

const FeedbackFilters = ({ draft, onChange, onApply, onReset, loading }) => (
  <div className="gl-panel" style={{ padding: 16 }}>
    <div className="gl-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
      <span className="gl-eyebrow">FILTER FEEDBACK</span>
      {(draft.customer_name || draft.order_id || draft.rating || draft.order_type || draft.status || draft.date_from || draft.date_to) && (
        <span className="gl-muted" style={{ fontSize: 11 }}>Filters will apply when you press Apply</span>
      )}
    </div>
    <form
      onSubmit={(e) => { e.preventDefault(); onApply(); }}
      style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end' }}
    >
      <FilterField label="From date">
        <input className="gl-input" type="date" value={draft.date_from} onChange={(e) => onChange('date_from', e.target.value)} />
      </FilterField>
      <FilterField label="To date">
        <input className="gl-input" type="date" value={draft.date_to} onChange={(e) => onChange('date_to', e.target.value)} />
      </FilterField>
      <FilterField label="Star rating">
        <select className="gl-select" value={draft.rating} onChange={(e) => onChange('rating', e.target.value)}>
          <option value="">All ratings</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} star{n === 1 ? '' : 's'}</option>)}
        </select>
      </FilterField>
      <FilterField label="Customer name">
        <input className="gl-input" type="text" placeholder="Search name" value={draft.customer_name} onChange={(e) => onChange('customer_name', e.target.value)} />
      </FilterField>
      <FilterField label="Order ID / number">
        <input className="gl-input" type="text" placeholder="e.g. 1042" value={draft.order_id} onChange={(e) => onChange('order_id', e.target.value)} />
      </FilterField>
      <FilterField label="Order type">
        <select className="gl-select" value={draft.order_type} onChange={(e) => onChange('order_type', e.target.value)}>
          <option value="">All order types</option>
          <option value="dine-in">Dine-in</option>
          <option value="takeaway">Takeaway</option>
          <option value="delivery">Delivery</option>
          <option value="general">General</option>
        </select>
      </FilterField>
      <FilterField label="Feedback status">
        <select className="gl-select" value={draft.status} onChange={(e) => onChange('status', e.target.value)}>
          <option value="">All statuses</option>
          {FEEDBACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </FilterField>
      <div className="gl-row" style={{ gap: 8 }}>
        <button type="submit" className="gl-btn gl-btn-primary gl-btn-sm" disabled={loading}>
          {loading ? <Loader size={12} className="animate-spin" /> : null} Apply
        </button>
        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onReset}>Reset</button>
      </div>
    </form>
  </div>
);

const AutomationFilters = ({ draft, onChange, onApply, onReset, loading }) => (
  <div className="gl-panel" style={{ padding: 16 }}>
    <span className="gl-eyebrow">FILTER WHATSAPP REQUESTS</span>
    <form
      onSubmit={(e) => { e.preventDefault(); onApply(); }}
      style={{ display: 'grid', gap: 12, gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', alignItems: 'end', marginTop: 10 }}
    >
      <FilterField label="From date">
        <input className="gl-input" type="date" value={draft.date_from} onChange={(e) => onChange('date_from', e.target.value)} />
      </FilterField>
      <FilterField label="To date">
        <input className="gl-input" type="date" value={draft.date_to} onChange={(e) => onChange('date_to', e.target.value)} />
      </FilterField>
      <FilterField label="Order type">
        <select className="gl-select" value={draft.order_type} onChange={(e) => onChange('order_type', e.target.value)}>
          <option value="">All order types</option>
          <option value="dine-in">Dine-in</option>
          <option value="takeaway">Takeaway</option>
          <option value="delivery">Delivery</option>
        </select>
      </FilterField>
      <FilterField label="Sending status">
        <select className="gl-select" value={draft.sending_status} onChange={(e) => onChange('sending_status', e.target.value)}>
          <option value="">All</option>
          {['pending', 'sending', 'sent', 'failed'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </FilterField>
      <FilterField label="Delivery status">
        <select className="gl-select" value={draft.delivery_status} onChange={(e) => onChange('delivery_status', e.target.value)}>
          <option value="">All</option>
          {['pending', 'sent', 'delivered', 'read', 'failed'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </FilterField>
      <div className="gl-row" style={{ gap: 8 }}>
        <button type="submit" className="gl-btn gl-btn-primary gl-btn-sm" disabled={loading}>
          {loading ? <Loader size={12} className="animate-spin" /> : null} Apply
        </button>
        <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={onReset}>Reset</button>
      </div>
    </form>
  </div>
);

const FeedbackText = ({ text }) => (
  <p style={{
    marginTop: 10, padding: '10px 12px', fontSize: 13, lineHeight: 1.65,
    color: 'var(--gl-ink)', background: 'var(--gl-surface-subtle)',
    border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-sm)', whiteSpace: 'pre-wrap',
  }}>
    {text || 'No written comments — rating only.'}
  </p>
);

const ReviewDetailSheet = ({ review, staff, busyKey, onClose, onAction }) => {
  const [draft, setDraft] = useState({
    feedback_status: review.feedback_status || 'new',
    staff_id: review.assigned_staff_id || review.assignedStaff?.id || '',
    internal_notes: review.internal_notes || '',
    resolution_status: review.resolution_status || 'none',
    resolution_notes: review.resolution_notes || '',
  });

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const busy = (key) => busyKey === `${key}:${review.id}`;
  const req = review.request || null;
  const phone = review.whatsapp_number || req?.whatsapp_number || '';
  const orderType = ORDER_TYPE_LABEL[review.order_type] || review.order_type || 'General';

  return (
    <div className="gl-sheet-backdrop" onClick={onClose}>
      <aside
        className="gl-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={`Feedback from ${review.customer_name || 'Guest'}`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gl-sheet__head">
          <div style={{ minWidth: 0 }}>
            <span className="gl-eyebrow">FEEDBACK DETAILS</span>
            <h3 className="gl-h3" style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {review.customer_name || 'Guest'} <Stars rating={review.rating} size={15} />
            </h3>
            <p className="gl-muted" style={{ fontSize: 12, marginTop: 3 }}>
              Order #{review.order_number || review.order_id || '—'} · {orderType} · {formatDateTime(review.submitted_at)}
            </p>
          </div>
          <button type="button" className="gl-btn gl-btn-sm gl-btn-ghost" onClick={onClose} aria-label="Close feedback details">
            <X size={14} />
          </button>
        </div>

        <div className="gl-sheet__body gl-stack" style={{ gap: 16 }}>
          <div className="gl-row" style={{ gap: 6 }}>
            <Badge tone={review.rating >= 4 ? 'success' : 'warning'}>
              {review.rating >= 4 ? 'Positive feedback' : 'Needs attention'}
            </Badge>
            <Badge tone={FEEDBACK_STATUS_TONE[review.feedback_status] || 'neutral'}>{review.feedback_status}</Badge>
            {review.follow_up_required && (
              <Badge tone={review.resolution_status === 'resolved' ? 'success' : 'error'}>
                Follow-up: {RESOLUTION_LABEL[review.resolution_status] || review.resolution_status}
              </Badge>
            )}
            {review.public_display ? <Badge tone="success">Landing page approved</Badge> : <Badge tone="neutral">Not public</Badge>}
          </div>

          {review.follow_up_required && review.resolution_status !== 'resolved' && (
            <div style={{ padding: '10px 12px', borderRadius: 'var(--gl-r-sm)', background: 'var(--gl-warning-soft)', border: '1px solid rgba(217, 119, 6, 0.28)', display: 'flex', gap: 8 }}>
              <AlertTriangle size={15} style={{ color: 'var(--gl-warning)', flexShrink: 0, marginTop: 2 }} />
              <div style={{ fontSize: 12.5, color: 'var(--gl-ink)', lineHeight: 1.55 }}>
                <strong>Complaint follow-up required.</strong> Contact the guest
                {phone ? <> at <span className="gl-mono">{phone}</span></> : null}, assign a staff member and record the resolution below.
              </div>
            </div>
          )}

          <div>
            <span className="gl-label">Customer feedback</span>
            <FeedbackText text={review.feedback_text} />
          </div>

          <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
            <span className="gl-eyebrow">ORDER & CUSTOMER</span>
            <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', marginTop: 8, fontSize: 12.5 }}>
              <div><span className="gl-muted">Order number</span><div className="gl-mono">#{review.order_number || review.order_id || '—'}</div></div>
              <div><span className="gl-muted">Order type</span><div>{orderType}</div></div>
              <div><span className="gl-muted">WhatsApp number</span><div className="gl-mono">{phone || 'Not provided'}</div></div>
              <div><span className="gl-muted">Submitted</span><div>{formatDateTime(review.submitted_at)}</div></div>
              <div><span className="gl-muted">Assigned staff</span><div>{review.assignedStaff?.name || 'Unassigned'}</div></div>
              <div><span className="gl-muted">Approved on</span><div>{review.public_display ? formatDateTime(review.approved_at) : '—'}</div></div>
            </div>
          </div>

          <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
            <span className="gl-eyebrow">REVIEW WORKFLOW</span>
            <div className="gl-row" style={{ gap: 8, marginTop: 10 }}>
              <select
                className="gl-select" style={{ maxWidth: 200 }}
                value={draft.feedback_status}
                onChange={(e) => setDraft((p) => ({ ...p, feedback_status: e.target.value }))}
                aria-label="Feedback status"
              >
                {FEEDBACK_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <button
                type="button" className="gl-btn gl-btn-primary gl-btn-sm"
                disabled={busy('status')}
                onClick={() => onAction(review, 'status', { feedback_status: draft.feedback_status })}
              >
                {busy('status') ? <Loader size={12} className="animate-spin" /> : <CheckCircle2 size={12} />}
                Update status
              </button>
            </div>
          </div>

          <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
            <span className="gl-eyebrow">ASSIGN COMPLAINT</span>
            <div className="gl-row" style={{ gap: 8, marginTop: 10 }}>
              <select
                className="gl-select" style={{ maxWidth: 260 }}
                value={draft.staff_id}
                onChange={(e) => setDraft((p) => ({ ...p, staff_id: e.target.value }))}
                aria-label="Assign staff"
              >
                <option value="">Unassigned</option>
                {(staff || []).map((member) => (
                  <option key={member.id} value={member.id}>{member.name} ({member.role})</option>
                ))}
              </select>
              <button
                type="button" className="gl-btn gl-btn-primary gl-btn-sm"
                disabled={busy('assign')}
                onClick={() => onAction(review, 'assign', { staff_id: draft.staff_id || null })}
              >
                {busy('assign') ? <Loader size={12} className="animate-spin" /> : null} Assign
              </button>
            </div>
          </div>

          <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
            <span className="gl-eyebrow">COMPLAINT RESOLUTION</span>
            <div className="gl-stack" style={{ gap: 8, marginTop: 10 }}>
              <select
                className="gl-select"
                value={draft.resolution_status}
                onChange={(e) => setDraft((p) => ({ ...p, resolution_status: e.target.value }))}
                aria-label="Resolution status"
              >
                {RESOLUTION_STATUSES.map((s) => <option key={s} value={s}>{RESOLUTION_LABEL[s]}</option>)}
              </select>
              <textarea
                className="gl-textarea" rows={3}
                placeholder="Resolution notes — what was done for the guest…"
                value={draft.resolution_notes}
                onChange={(e) => setDraft((p) => ({ ...p, resolution_notes: e.target.value }))}
                aria-label="Resolution notes"
              />
              <div className="gl-row" style={{ gap: 8 }}>
                <button
                  type="button" className="gl-btn gl-btn-primary gl-btn-sm"
                  disabled={busy('resolution')}
                  onClick={() => onAction(review, 'resolution', {
                    resolution_status: draft.resolution_status,
                    resolution_notes: draft.resolution_notes,
                  })}
                >
                  {busy('resolution') ? <Loader size={12} className="animate-spin" /> : null} Save resolution
                </button>
                {review.resolved_at && <span className="gl-muted" style={{ fontSize: 11 }}>Resolved {formatDateTime(review.resolved_at)}</span>}
              </div>
            </div>
          </div>

          <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
            <span className="gl-eyebrow">INTERNAL NOTES (STAFF ONLY)</span>
            <textarea
              className="gl-textarea" rows={3} style={{ marginTop: 8 }}
              placeholder="Private notes for the team — never shown to customers or on the landing page."
              value={draft.internal_notes}
              onChange={(e) => setDraft((p) => ({ ...p, internal_notes: e.target.value }))}
              aria-label="Internal notes"
            />
            <div className="gl-row" style={{ gap: 8, marginTop: 8 }}>
              <button
                type="button" className="gl-btn gl-btn-primary gl-btn-sm"
                disabled={busy('notes')}
                onClick={() => onAction(review, 'notes', { internal_notes: draft.internal_notes })}
              >
                {busy('notes') ? <Loader size={12} className="animate-spin" /> : null} Save notes
              </button>
            </div>
          </div>

          <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
            <span className="gl-eyebrow">LANDING PAGE TESTIMONIAL</span>
            <p className="gl-muted" style={{ fontSize: 12, marginTop: 6, lineHeight: 1.55 }}>
              Only approved testimonials appear publicly. Internal feedback, phone numbers and notes stay private.
            </p>
            <div className="gl-row" style={{ gap: 8, marginTop: 10 }}>
              <button
                type="button"
                className={`gl-btn gl-btn-sm ${review.public_display ? 'gl-btn-ghost' : 'gl-btn-primary'}`}
                disabled={busy('public')}
                onClick={() => onAction(review, 'public', { approved: !review.public_display })}
              >
                {busy('public') ? <Loader size={12} className="animate-spin" /> : null}
                {review.public_display ? 'Remove from landing page' : 'Approve for landing page'}
              </button>
            </div>
          </div>

          {req && (
            <div className="gl-card gl-card--flat" style={{ padding: 14 }}>
              <span className="gl-eyebrow">WHATSAPP REVIEW REQUEST</span>
              <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', marginTop: 8, fontSize: 12.5 }}>
                <div><span className="gl-muted">Sending</span><div><Badge tone={SENDING_TONE[req.sending_status] || 'neutral'}>{req.sending_status}</Badge></div></div>
                <div><span className="gl-muted">Delivery</span><div><Badge tone={DELIVERY_TONE[req.delivery_status] || 'neutral'}>{req.delivery_status}</Badge></div></div>
                <div><span className="gl-muted">Sent at</span><div>{formatDateTime(req.sent_at)}</div></div>
                <div><span className="gl-muted">Delivered at</span><div>{formatDateTime(req.delivered_at)}</div></div>
              </div>
              {req.feedback_url && (
                <p style={{ marginTop: 8, fontSize: 11.5, overflowWrap: 'anywhere' }} className="gl-mono">
                  <a href={req.feedback_url} target="_blank" rel="noreferrer" style={{ color: 'var(--gl-info)', textDecoration: 'underline' }}>
                    {req.feedback_url}
                  </a>
                </p>
              )}
              {req.error_details && <p className="gl-error-text" style={{ marginTop: 6 }}>{req.error_details}</p>}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
};

export default function ReviewManagement() {
  const [tab, setTab] = useState('feedback');
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(true);
  const [reviews, setReviews] = useState([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [listError, setListError] = useState('');
  const [automation, setAutomation] = useState([]);
  const [loadingAutomation, setLoadingAutomation] = useState(false);
  const [autoError, setAutoError] = useState('');
  const [staff, setStaff] = useState([]);
  const [draftFilters, setDraftFilters] = useState(EMPTY_REVIEW_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(EMPTY_REVIEW_FILTERS);
  const [draftAuto, setDraftAuto] = useState(EMPTY_AUTO_FILTERS);
  const [appliedAuto, setAppliedAuto] = useState(EMPTY_AUTO_FILTERS);
  const [selectedReview, setSelectedReview] = useState(null);
  const [busyKey, setBusyKey] = useState('');
  const csvDl = useDownloadFX();
  const [toast, setToast] = useState(null);

  const notify = useCallback((text, type = 'success') => {
    setToast({ text, type });
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 4200);
    return () => clearTimeout(timer);
  }, [toast]);

  const loadStats = useCallback(async () => {
    try {
      const res = await reviewManagementAPI.stats();
      setStats(res?.data || null);
    } catch {
      /* analytics are best-effort; the list below reports its own error */
    } finally {
      setLoadingStats(false);
    }
  }, []);

  const loadReviews = useCallback(async (params, silent = false) => {
    if (!silent) setLoadingReviews(true);
    setListError('');
    try {
      const res = await reviewManagementAPI.reviews(params);
      setReviews(res?.data || []);
    } catch (err) {
      setListError(err?.message || 'Feedback could not be loaded.');
    } finally {
      if (!silent) setLoadingReviews(false);
    }
  }, []);

  const loadAutomation = useCallback(async (params, silent = false) => {
    if (!silent) setLoadingAutomation(true);
    setAutoError('');
    try {
      const res = await reviewManagementAPI.automation(params);
      setAutomation(res?.data || []);
    } catch (err) {
      setAutoError(err?.message || 'WhatsApp automation records could not be loaded.');
    } finally {
      if (!silent) setLoadingAutomation(false);
    }
  }, []);

  const loadStaff = useCallback(async () => {
    try {
      const res = await reviewManagementAPI.staff();
      setStaff(res?.data || []);
    } catch { setStaff([]); }
  }, []);

  useEffect(() => {
    loadStats();
    loadStaff();
  }, [loadStats, loadStaff]);

  useEffect(() => { loadReviews(appliedFilters); }, [appliedFilters, loadReviews]);

  useEffect(() => {
    if (tab === 'automation') loadAutomation(appliedAuto);
  }, [tab, appliedAuto, loadAutomation]);

  // Quiet background refresh so new feedback and receipts show up without a reload.
  useEffect(() => {
    const id = setInterval(() => {
      loadStats();
      if (tab === 'feedback') loadReviews(appliedFilters, true);
      else loadAutomation(appliedAuto, true);
    }, 45000);
    return () => clearInterval(id);
  }, [tab, appliedFilters, appliedAuto, loadStats, loadReviews, loadAutomation]);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      loadStats(),
      loadReviews(appliedFilters, true),
      tab === 'automation' ? loadAutomation(appliedAuto, true) : Promise.resolve(),
    ]);
  }, [loadStats, loadReviews, loadAutomation, tab, appliedFilters, appliedAuto]);

  const applyReviewUpdate = useCallback((updated) => {
    if (!updated) return;
    setSelectedReview((prev) => (prev && prev.id === updated.id ? { ...prev, ...updated } : prev));
    setReviews((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
    loadStats();
  }, [loadStats]);

  const runReviewAction = useCallback(async (review, action, payload) => {
    setBusyKey(`${action}:${review.id}`);
    try {
      let res;
      if (action === 'status') res = await reviewManagementAPI.setStatus(review.id, payload.feedback_status);
      else if (action === 'assign') res = await reviewManagementAPI.assign(review.id, payload.staff_id || null);
      else if (action === 'notes') res = await reviewManagementAPI.notes(review.id, payload.internal_notes);
      else if (action === 'resolution') res = await reviewManagementAPI.resolution(review.id, payload.resolution_status, payload.resolution_notes);
      else if (action === 'public') res = await reviewManagementAPI.approvePublic(review.id, payload.approved);
      else return;

      applyReviewUpdate(res?.data);
      if (action === 'status') notify(`Feedback marked as ${payload.feedback_status}.`);
      else if (action === 'assign') notify(payload.staff_id ? 'Complaint assigned.' : 'Assignment cleared.');
      else if (action === 'notes') notify('Internal notes saved.');
      else if (action === 'resolution') notify('Resolution saved.');
      else if (action === 'public') notify(payload.approved ? 'Testimonial approved for the landing page.' : 'Testimonial removed from the landing page.');
    } catch (err) {
      notify(err?.message || 'Could not save this change.', 'error');
    } finally {
      setBusyKey('');
    }
  }, [applyReviewUpdate, notify]);

  const handleRetry = useCallback(async (request) => {
    setBusyKey(`retry:${request.id}`);
    try {
      const res = await reviewManagementAPI.retryRequest(request.id);
      const result = res?.data?.result;
      if (result?.sent) notify('Review request sent on WhatsApp.');
      else notify(`Retry not sent: ${result?.error || result?.reason || 'unknown reason'}`, 'error');
      await Promise.all([loadAutomation(appliedAuto, true), loadStats()]);
    } catch (err) {
      notify(err?.message || 'Retry failed.', 'error');
    } finally {
      setBusyKey('');
    }
  }, [appliedAuto, loadAutomation, loadStats, notify]);

  const handleCopyLink = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      notify('Review link copied.');
    } catch {
      notify('Could not copy the link — select and copy it manually.', 'error');
    }
  };

  const handleExport = async () => {
    try {
      await csvDl.run(async () => {
        const blob = await reviewManagementAPI.exportBlob(appliedFilters);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `customer-feedback-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        return true;
      });
      notify('Feedback exported as CSV.');
    } catch (err) {
      notify(err?.message || 'Export failed.', 'error');
    }
  };

  const activeFilterCount = useMemo(
    () => Object.values(appliedFilters).filter((v) => String(v || '').trim()).length,
    [appliedFilters],
  );

  return (
    <div className="gl-stack" style={{ gap: 18 }}>
      {toast && (
        <div
          role="status"
          style={{
            position: 'sticky', top: 8, zIndex: 30, padding: '10px 14px', borderRadius: 'var(--gl-r-sm)',
            border: `1px solid ${toast.type === 'error' ? 'rgba(220, 38, 38, 0.3)' : 'rgba(22, 163, 74, 0.3)'}`,
            background: toast.type === 'error' ? 'var(--gl-error-soft)' : 'var(--gl-success-soft)',
            color: toast.type === 'error' ? '#b91c1c' : '#15803d', fontSize: 13, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 8, boxShadow: 'var(--gl-shadow-2)',
          }}
        >
          {toast.type === 'error' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
          {toast.text}
        </div>
      )}

      <div className="gl-panel" style={{ padding: 20 }}>
        <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 14 }}>
          <div style={{ minWidth: 0 }}>
            <span className="gl-eyebrow">REVIEW MANAGEMENT</span>
            <h2 className="gl-h2" style={{ marginTop: 4 }}>Customer Feedback &amp; Review Automation</h2>
            <p className="gl-muted" style={{ fontSize: 13, marginTop: 4, maxWidth: 640, lineHeight: 1.55 }}>
              Every completed order asks for feedback on WhatsApp. Track responses, resolve complaints
              and curate the testimonials shown on the landing page.
            </p>
          </div>
          <div className="gl-row" style={{ gap: 8 }}>
            <button type="button" className={`gl-chip gl-chip--interactive${tab === 'feedback' ? ' is-active' : ''}`} onClick={() => setTab('feedback')}>
              <MessageSquare size={12} /> Feedback
            </button>
            <button type="button" className={`gl-chip gl-chip--interactive${tab === 'automation' ? ' is-active' : ''}`} onClick={() => setTab('automation')}>
              <Send size={12} /> WhatsApp Tracking
            </button>
            {tab === 'feedback' && (
              <button type="button" className="gl-btn gl-btn-sm" onClick={handleExport} disabled={csvDl.status === 'busy'} aria-live="polite">
                <DownloadStatusIcon status={csvDl.status} size={12} /> {downloadStatusLabel(csvDl.status, 'Export CSV')}
              </button>
            )}
            <button type="button" className="gl-btn gl-btn-sm gl-btn-ghost" onClick={refreshAll}>
              <RefreshCw size={12} /> Refresh
            </button>
          </div>
        </div>
      </div>

      <Analytics stats={stats} loading={loadingStats} />

      {tab === 'feedback' && (
        <>
          <FeedbackFilters
            draft={draftFilters}
            onChange={(key, value) => setDraftFilters((p) => ({ ...p, [key]: value }))}
            onApply={() => setAppliedFilters({ ...draftFilters })}
            onReset={() => { setDraftFilters(EMPTY_REVIEW_FILTERS); setAppliedFilters(EMPTY_REVIEW_FILTERS); }}
            loading={loadingReviews}
          />

          {loadingReviews && reviews.length === 0 && (
            <div className="gl-panel gl-empty">
              <Loader size={18} className="animate-spin" />
              <p className="gl-muted">Loading customer feedback…</p>
            </div>
          )}

          {listError && (
            <div className="gl-panel gl-empty" role="alert">
              <AlertTriangle size={18} style={{ color: 'var(--gl-error)' }} />
              <p className="gl-empty__title">Could not load feedback</p>
              <p className="gl-muted">{listError}</p>
              <button type="button" className="gl-btn gl-btn-sm" onClick={() => loadReviews(appliedFilters)}>Try again</button>
            </div>
          )}

          {!listError && !loadingReviews && reviews.length === 0 && (
            <div className="gl-panel gl-empty">
              <ClipboardList size={20} style={{ color: 'var(--gl-ink-faint)' }} />
              <p className="gl-empty__title">No feedback found</p>
              <p className="gl-muted">
                {activeFilterCount > 0
                  ? 'No submissions match these filters. Try widening the date range or clearing filters.'
                  : 'Completed orders will start collecting feedback here once customers respond.'}
              </p>
            </div>
          )}

          {!listError && reviews.length > 0 && (
            <div className="gl-stack" style={{ gap: 10 }}>
              {reviews.map((review) => {
                const busyPublic = busyKey === `public:${review.id}`;
                const busyStatus = busyKey === `status:${review.id}`;
                const orderType = ORDER_TYPE_LABEL[review.order_type] || review.order_type || 'General';
                return (
                  <div key={review.id} className="gl-card" style={{ padding: 16 }}>
                    <div className="gl-row" style={{ justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                      <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                        <div className="gl-row" style={{ gap: 8 }}>
                          <strong style={{ fontSize: 14, color: 'var(--gl-ink-strong)' }}>{review.customer_name || 'Guest'}</strong>
                          <Stars rating={review.rating} />
                          <Badge tone={review.rating >= 4 ? 'success' : 'warning'}>
                            {review.rating >= 4 ? 'Positive' : 'Needs attention'}
                          </Badge>
                          <Badge tone={FEEDBACK_STATUS_TONE[review.feedback_status] || 'neutral'}>{review.feedback_status}</Badge>
                          {review.follow_up_required && review.resolution_status !== 'resolved' && (
                            <Badge tone="error">Follow-up: {RESOLUTION_LABEL[review.resolution_status] || review.resolution_status}</Badge>
                          )}
                          {review.public_display && <Badge tone="success">Landing page</Badge>}
                        </div>
                        <p className="gl-muted" style={{ fontSize: 12, marginTop: 4 }}>
                          Order #{review.order_number || review.order_id || '—'} · {orderType} · {formatDateTime(review.submitted_at)}
                          {review.assignedStaff?.name ? ` · Assigned to ${review.assignedStaff.name}` : ''}
                        </p>
                      </div>
                      <div className="gl-row" style={{ gap: 6 }}>
                        <button type="button" className="gl-btn gl-btn-sm" onClick={() => setSelectedReview(review)}>
                          <Eye size={12} /> View
                        </button>
                        {review.feedback_status === 'new' && (
                          <button
                            type="button" className="gl-btn gl-btn-sm"
                            disabled={busyStatus}
                            onClick={() => runReviewAction(review, 'status', { feedback_status: 'reviewed' })}
                          >
                            {busyStatus ? <Loader size={12} className="animate-spin" /> : <CheckCircle2 size={12} />} Mark reviewed
                          </button>
                        )}
                        <button
                          type="button" className="gl-btn gl-btn-sm"
                          disabled={busyPublic}
                          onClick={() => runReviewAction(review, 'public', { approved: !review.public_display })}
                        >
                          {busyPublic ? <Loader size={12} className="animate-spin" /> : null}
                          {review.public_display ? 'Unpublish' : 'Approve public'}
                        </button>
                      </div>
                    </div>
                    <FeedbackText text={review.feedback_text} />
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {tab === 'automation' && (
        <>
          <AutomationFilters
            draft={draftAuto}
            onChange={(key, value) => setDraftAuto((p) => ({ ...p, [key]: value }))}
            onApply={() => setAppliedAuto({ ...draftAuto })}
            onReset={() => { setDraftAuto(EMPTY_AUTO_FILTERS); setAppliedAuto(EMPTY_AUTO_FILTERS); }}
            loading={loadingAutomation}
          />

          {loadingAutomation && automation.length === 0 && (
            <div className="gl-panel gl-empty">
              <Loader size={18} className="animate-spin" />
              <p className="gl-muted">Loading WhatsApp review-request tracking…</p>
            </div>
          )}

          {autoError && (
            <div className="gl-panel gl-empty" role="alert">
              <AlertTriangle size={18} style={{ color: 'var(--gl-error)' }} />
              <p className="gl-empty__title">Could not load WhatsApp tracking</p>
              <p className="gl-muted">{autoError}</p>
              <button type="button" className="gl-btn gl-btn-sm" onClick={() => loadAutomation(appliedAuto)}>Try again</button>
            </div>
          )}

          {!autoError && !loadingAutomation && automation.length === 0 && (
            <div className="gl-panel gl-empty">
              <Send size={20} style={{ color: 'var(--gl-ink-faint)' }} />
              <p className="gl-empty__title">No review requests yet</p>
              <p className="gl-muted">When an order is paid (dine-in / takeaway) or delivered, its WhatsApp review request appears here.</p>
            </div>
          )}

          {!autoError && automation.length > 0 && (
            <div className="gl-table-wrap">
              <table className="gl-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Type</th>
                    <th>WhatsApp number</th>
                    <th>Review link</th>
                    <th>Sending</th>
                    <th>Delivery</th>
                    <th>Feedback</th>
                    <th>Sent at</th>
                    <th>Attempts</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {automation.map((row) => {
                    const retrying = busyKey === `retry:${row.id}`;
                    const canRetry = !['sent', 'sending'].includes(row.sending_status);
                    return (
                      <tr key={row.id}>
                        <td>
                          <strong className="gl-mono">#{row.order_number || row.order_id}</strong>
                        </td>
                        <td>{row.customer_name || 'Guest'}</td>
                        <td>{ORDER_TYPE_LABEL[row.order_type] || row.order_type || '—'}</td>
                        <td className="gl-mono" style={{ whiteSpace: 'nowrap' }}>{row.whatsapp_number || <span style={{ color: 'var(--gl-error)' }}>Missing</span>}</td>
                        <td style={{ maxWidth: 220 }}>
                          {row.feedback_url ? (
                            <div className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                              <a href={row.feedback_url} target="_blank" rel="noreferrer" title={row.feedback_url}
                                style={{ color: 'var(--gl-info)', textDecoration: 'underline', fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                                <ExternalLink size={11} /> Open
                              </a>
                              <button type="button" className="gl-btn gl-btn-sm gl-btn-ghost" style={{ padding: '2px 6px' }}
                                onClick={() => handleCopyLink(row.feedback_url)} aria-label="Copy review link">
                                <Copy size={11} />
                              </button>
                            </div>
                          ) : '—'}
                        </td>
                        <td>
                          <Badge tone={SENDING_TONE[row.sending_status] || 'neutral'}>{row.sending_status}</Badge>
                          {row.error_details && row.sending_status !== 'sent' && (
                            <p style={{ fontSize: 10.5, color: 'var(--gl-error)', marginTop: 4, maxWidth: 180, lineHeight: 1.4 }} title={row.error_details}>
                              {row.error_details}
                            </p>
                          )}
                        </td>
                        <td><Badge tone={DELIVERY_TONE[row.delivery_status] || 'neutral'}>{row.delivery_status}</Badge></td>
                        <td>
                          {row.feedback_received ? (
                            <span className="gl-row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                              <Badge tone="success">Received</Badge>
                              {row.rating ? <span className="gl-mono" style={{ fontSize: 11 }}>{row.rating}★</span> : null}
                            </span>
                          ) : <Badge tone="neutral">Pending</Badge>}
                        </td>
                        <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{formatDateTime(row.sent_at)}</td>
                        <td className="gl-mono" style={{ fontSize: 12 }}>{row.attempt_count || 0}/{row.max_attempts || 3}</td>
                        <td>
                          {canRetry ? (
                            <button
                              type="button" className="gl-btn gl-btn-sm"
                              disabled={retrying}
                              onClick={() => handleRetry(row)}
                            >
                              {retrying ? <Loader size={12} className="animate-spin" /> : <RefreshCw size={12} />} Retry
                            </button>
                          ) : (
                            <span className="gl-muted" style={{ fontSize: 11 }}>{row.sending_status === 'sent' ? 'Sent' : 'Sending…'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {selectedReview && (
        <ReviewDetailSheet
          key={selectedReview.id}
          review={selectedReview}
          staff={staff}
          busyKey={busyKey}
          onClose={() => setSelectedReview(null)}
          onAction={runReviewAction}
        />
      )}
    </div>
  );
}
