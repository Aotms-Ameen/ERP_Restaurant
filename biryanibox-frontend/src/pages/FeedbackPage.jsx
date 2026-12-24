import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Star, CheckCircle2, AlertCircle, Loader, ArrowLeft, Heart } from 'lucide-react';
import { reviewManagementAPI } from '../services/api';
import '../styles/landing.css';

const ORDER_TYPE_LABEL = {
  'dine-in': 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Home delivery',
  general: 'General feedback',
};

function useLandingBodyClass() {
  useEffect(() => {
    document.documentElement.classList.add('bb-landing-body');
    document.body.classList.add('bb-landing-body');
    return () => {
      document.documentElement.classList.remove('bb-landing-body');
      document.body.classList.remove('bb-landing-body');
    };
  }, []);
}

const BURST_ANGLES = [-90, -45, 0, 45, 90, 135, 180, 225];

const StarsPicker = ({ value, onChange, disabled }) => {
  const [hover, setHover] = useState(0);
  const [sinking, setSinking] = useState(0);
  const [burstAt, setBurstAt] = useState(0);
  const [burstKey, setBurstKey] = useState(0);
  const sinkTimer = useRef(0);
  const burstTimer = useRef(0);
  const shown = hover || value;
  const labels = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

  useEffect(() => () => {
    window.clearTimeout(sinkTimer.current);
    window.clearTimeout(burstTimer.current);
  }, []);

  const pick = (n) => {
    onChange(n);
    setSinking(n);
    setBurstAt(n);
    setBurstKey((k) => k + 1);
    window.clearTimeout(sinkTimer.current);
    window.clearTimeout(burstTimer.current);
    sinkTimer.current = window.setTimeout(() => setSinking((cur) => (cur === n ? 0 : cur)), 480);
    burstTimer.current = window.setTimeout(() => setBurstAt((cur) => (cur === n ? 0 : cur)), 560);
  };

  return (
    <div className="bb-feedback-stars-wrap">
      <div className="bb-feedback-stars" role="radiogroup" aria-label="Star rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n} star${n === 1 ? '' : 's'} — ${labels[n]}`}
            className={`bb-star-btn${n <= shown ? ' is-on' : ''}${sinking === n ? ' is-sinking' : ''}`}
            disabled={disabled}
            onClick={() => pick(n)}
            onMouseEnter={() => setHover(n)}
            onMouseLeave={() => setHover(0)}
            onFocus={() => setHover(n)}
            onBlur={() => setHover(0)}
          >
            {burstAt === n && (
              <React.Fragment key={burstKey}>
                {BURST_ANGLES.map((deg, i) => {
                  const rad = (deg * Math.PI) / 180;
                  const dist = i % 2 === 0 ? 17 : 13;
                  return (
                    <span
                      key={deg}
                      className={`bb-star-burst${i === 0 ? ' is-core' : ''}`}
                      style={{
                        '--micro-dx': `${Math.cos(rad) * dist}px`,
                        '--micro-dy': `${Math.sin(rad) * dist}px`,
                        animationDelay: `${i * 14}ms`,
                      }}
                      aria-hidden="true"
                    />
                  );
                })}
              </React.Fragment>
            )}
            <span className="bb-star-glyph">
              <Star size={30} strokeWidth={1.5} fill={n <= shown ? 'currentColor' : 'none'} aria-hidden="true" />
            </span>
          </button>
        ))}
      </div>
      <span className="bb-feedback-rating-hint">
        {shown ? `${shown} / 5 — ${labels[shown]}` : 'Tap a star to rate your experience'}
      </span>
    </div>
  );
};

const StarSummary = ({ rating }) => (
  <span className="bb-review-stars" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        size={18}
        strokeWidth={1.6}
        fill={n <= rating ? 'currentColor' : 'none'}
        className={n <= rating ? 'is-on' : 'is-off'}
        aria-hidden="true"
      />
    ))}
  </span>
);

export default function FeedbackPage() {
  useLandingBodyClass();
  const { token } = useParams();
  const hasToken = Boolean(token);

  const [phase, setPhase] = useState(hasToken ? 'loading' : 'form'); // loading | form | success | already | invalid | error
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState('');
  const [name, setName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(null);

  useEffect(() => {
    if (!hasToken) return undefined;
    let cancelled = false;
    setPhase('loading');
    setLoadError('');
    reviewManagementAPI.publicRequest(token)
      .then((res) => {
        if (cancelled) return;
        const data = res?.data || {};
        setInfo(data);
        setName(data.customer_name || '');
        if (data.submitted) {
          setSubmitted({ rating: data.rating, submitted_at: data.submitted_at });
          setPhase('already');
        } else {
          setPhase('form');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const invalid = err?.status === 400 || err?.status === 404 || err?.code === 'INVALID_TOKEN';
        setLoadError(err?.message || 'This feedback link could not be opened.');
        setPhase(invalid ? 'invalid' : 'error');
      });
    return () => { cancelled = true; };
  }, [token, hasToken]);

  const orderTypeLabel = ORDER_TYPE_LABEL[info?.order_type] || (hasToken ? 'Order' : 'General feedback');
  const displayName = (hasToken ? (info?.customer_name || name) : name).trim();
  const firstName = displayName.split(/\s+/)[0] || 'Guest';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (!rating) {
      setSubmitError('Please choose a star rating before submitting.');
      return;
    }
    if (!hasToken && !name.trim()) {
      setSubmitError('Please share your name so we know who to thank.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        rating,
        ...(feedback.trim() ? { feedback_text: feedback.trim() } : {}),
      };
      if (hasToken) {
        payload.token = token;
        if (!info?.customer_name && name.trim()) payload.customer_name = name.trim();
      } else {
        payload.customer_name = name.trim();
      }
      const res = await reviewManagementAPI.submitFeedback(payload);
      setSubmitted({ rating, submitted_at: res?.data?.submitted_at || new Date().toISOString() });
      setPhase('success');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      if (err?.code === 'ALREADY_SUBMITTED') {
        setSubmitted({ rating: null, submitted_at: null });
        setPhase('already');
      } else if (err?.code === 'INVALID_TOKEN') {
        setLoadError(err.message || 'This feedback link is invalid or has expired.');
        setPhase('invalid');
      } else {
        setSubmitError(err?.message || 'Your feedback could not be submitted. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const retryLoad = () => {
    if (!hasToken) return;
    setPhase('loading');
    setLoadError('');
    reviewManagementAPI.publicRequest(token)
      .then((res) => {
        const data = res?.data || {};
        setInfo(data);
        setName(data.customer_name || '');
        if (data.submitted) {
          setSubmitted({ rating: data.rating, submitted_at: data.submitted_at });
          setPhase('already');
        } else {
          setPhase('form');
        }
      })
      .catch((err) => {
        const invalid = err?.status === 400 || err?.status === 404 || err?.code === 'INVALID_TOKEN';
        setLoadError(err?.message || 'This feedback link could not be opened.');
        setPhase(invalid ? 'invalid' : 'error');
      });
  };

  return (
    <div className="bb-app bb-feedback-page">
      <header className="bb-feedback-top">
        <Link to="/" className="bb-feedback-brand">
          AOTMS <span>ERP</span>
        </Link>
        <Link to="/" className="bb-btn-secondary bb-feedback-back">
          <ArrowLeft size={14} strokeWidth={1.75} />
          <span>Back to home</span>
        </Link>
      </header>

      <main className="bb-feedback-main">
        <div className="bb-feedback-shell">
          {phase === 'loading' && (
            <div className="bb-feedback-card bb-feedback-center" role="status" aria-live="polite">
              <Loader size={22} className="bb-spin" aria-hidden="true" />
              <p className="bb-feedback-muted">Opening your feedback link…</p>
            </div>
          )}

          {(phase === 'invalid' || phase === 'error') && (
            <div className="bb-feedback-card bb-feedback-center" role="alert">
              <span className="bb-feedback-state-icon is-bad" aria-hidden="true">
                <AlertCircle size={22} strokeWidth={1.8} />
              </span>
              <h1>{phase === 'invalid' ? 'This feedback link is not valid' : 'We could not load this page'}</h1>
              <p className="bb-feedback-muted">
                {loadError || 'The link may have expired or been mistyped. You can still share your experience using our general feedback form.'}
              </p>
              <div className="bb-feedback-actions">
                {phase === 'error' && (
                  <button type="button" className="bb-btn-secondary" onClick={retryLoad}>Try again</button>
                )}
                <Link to="/feedback" className="bb-btn-primary">Share general feedback</Link>
                <Link to="/" className="bb-btn-secondary">Back to home</Link>
              </div>
            </div>
          )}

          {(phase === 'success' || phase === 'already') && (
            <div className="bb-feedback-card bb-feedback-center bb-feedback-done">
              <span className="bb-feedback-state-icon micro-icon-pop" aria-hidden="true">
                {phase === 'success' ? <CheckCircle2 size={24} strokeWidth={1.8} /> : <Heart size={22} strokeWidth={1.8} />}
              </span>
              <span className="bb-eyebrow">{phase === 'success' ? 'FEEDBACK RECEIVED' : 'ALREADY RECEIVED'}</span>
              <h1>
                {phase === 'success'
                  ? `Thank you, ${firstName}!`
                  : `We already have your feedback${firstName ? `, ${firstName}` : ''}.`}
              </h1>
              {phase === 'success' ? (
                <p className="bb-feedback-muted">
                  Your kind words have been shared with our kitchen and owners. We read every note
                  and use it to make your next biryani even better.
                </p>
              ) : (
                <p className="bb-feedback-muted">
                  This feedback link has already been used and each order accepts one response.
                  If you need to speak with us about that order, our team is happy to help.
                </p>
              )}
              {submitted?.rating ? (
                <div className="bb-feedback-rating-echo">
                  <StarSummary rating={submitted.rating} />
                  <span>{submitted.rating} out of 5</span>
                </div>
              ) : null}
              {hasToken && info?.order_number && (
                <p className="bb-feedback-order-ref">
                  Order <strong>#{info.order_number}</strong> · {orderTypeLabel}
                </p>
              )}
              <div className="bb-feedback-actions">
                <Link to="/" className="bb-btn-primary">Back to home</Link>
              </div>
            </div>
          )}

          {phase === 'form' && (
            <div className="bb-feedback-card">
              <div className="bb-feedback-head">
                <span className="bb-eyebrow">{hasToken ? 'SHARE YOUR EXPERIENCE' : 'WRITE A REVIEW'}</span>
                <h1>
                  {displayName ? `${firstName}, how was ` : 'How was '}
                  <span className="bb-serif-italic">your experience?</span>
                </h1>
                <p className="bb-feedback-muted">
                  Every rating reaches our owners directly. It takes less than a minute and helps our
                  team cook better, serve warmer and learn faster.
                </p>
              </div>

              {hasToken && (
                <div className="bb-feedback-order">
                  <div>
                    <span className="bb-feedback-order-label">Customer</span>
                    <strong>{info?.customer_name || 'Guest'}</strong>
                  </div>
                  <div>
                    <span className="bb-feedback-order-label">Order ID</span>
                    <strong>#{info?.order_number || '—'}</strong>
                  </div>
                  <div>
                    <span className="bb-feedback-order-label">Order type</span>
                    <strong>{orderTypeLabel}</strong>
                  </div>
                </div>
              )}

              <form className="bb-feedback-form" onSubmit={handleSubmit} noValidate>
                {!hasToken && (
                  <label className="bb-feedback-field">
                    <span>Your name</span>
                    <input
                      type="text"
                      name="customer_name"
                      autoComplete="name"
                      required
                      maxLength={120}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Priya Sharma"
                      disabled={submitting}
                    />
                  </label>
                )}

                <div className="bb-feedback-field">
                  <span>Your rating <span className="bb-feedback-optional">(required)</span></span>
                  <StarsPicker value={rating} onChange={setRating} disabled={submitting} />
                </div>

                <label className="bb-feedback-field">
                  <span>
                    Your feedback <span className="bb-feedback-optional">(optional)</span>
                  </span>
                  <textarea
                    name="feedback_text"
                    rows={5}
                    maxLength={2000}
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder={hasToken
                      ? 'Optional — tell us what you loved, or what we could do better…'
                      : 'Optional — share a few words about your meal and experience…'}
                    disabled={submitting}
                  />
                  <small className="bb-feedback-count">{feedback.length}/2000</small>
                </label>

                {submitError && (
                  <p className="bb-feedback-error" role="alert">{submitError}</p>
                )}

                <button type="submit" className="bb-btn-primary bb-feedback-submit" disabled={submitting}>
                  {submitting ? (
                    <>
                      <Loader size={15} className="bb-spin" aria-hidden="true" />
                      <span>Submitting…</span>
                    </>
                  ) : (
                    <span>Submit Feedback</span>
                  )}
                </button>
                <p className="bb-feedback-fineprint">
                  {hasToken
                    ? 'This link is unique to your order and accepts one response.'
                    : 'General reviews are first read by our team and shown on the landing page only with approval.'}
                </p>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
