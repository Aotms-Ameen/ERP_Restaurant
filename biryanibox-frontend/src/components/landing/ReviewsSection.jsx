import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Star, PenLine, MessageSquareQuote, RefreshCw } from 'lucide-react';
import { reviewManagementAPI } from '../../services/api';

const ORDER_TYPE_LABEL = {
  'dine-in': 'Dine-in',
  takeaway: 'Takeaway',
  delivery: 'Delivery',
  general: 'Guest review',
};

const formatDate = (value) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
};

const StarRow = ({ rating, size = 14 }) => (
  <span className="bb-review-stars" aria-label={`${rating} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((n) => (
      <Star
        key={n}
        size={size}
        strokeWidth={1.6}
        fill={n <= rating ? 'currentColor' : 'none'}
        className={n <= rating ? 'is-on' : 'is-off'}
        aria-hidden="true"
      />
    ))}
  </span>
);

export default function ReviewsSection() {
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });

  const load = async () => {
    setState((prev) => ({ ...prev, status: 'loading', error: '' }));
    try {
      const res = await reviewManagementAPI.publicSummary();
      setState({ status: 'ready', data: res?.data || { reviews: [], total_reviews: 0, average_rating: 0 }, error: '' });
    } catch (err) {
      setState({ status: 'error', data: null, error: err?.message || 'Customer reviews could not be loaded right now.' });
    }
  };

  useEffect(() => {
    let cancelled = false;
    reviewManagementAPI.publicSummary()
      .then((res) => {
        if (cancelled) return;
        setState({ status: 'ready', data: res?.data || { reviews: [], total_reviews: 0, average_rating: 0 }, error: '' });
      })
      .catch((err) => {
        if (cancelled) return;
        setState({ status: 'error', data: null, error: err?.message || 'Customer reviews could not be loaded right now.' });
      });
    return () => { cancelled = true; };
  }, []);

  const data = state.data;
  const reviews = data?.reviews || [];
  const total = data?.total_reviews || 0;
  const average = Number(data?.average_rating || 0);

  return (
    <section id="reviews" className="bb-section bb-reviews">
      <div className="bb-container">
        <div className="bb-reviews-head">
          <div className="bb-section-head" style={{ marginBottom: 0 }}>
            <span className="bb-eyebrow">GUEST EXPERIENCES</span>
            <h2 className="bb-section-title">
              Praised around the table,
              <span className="bb-serif-italic"> remembered long after.</span>
            </h2>
            <p className="bb-section-lead">
              Honest words from guests who dined in, took away or had a handi delivered — shared
              with their permission and shown exactly as they wrote it.
            </p>
          </div>

          <div className="bb-reviews-summary">
            <div className="bb-reviews-average">
              <strong>{total > 0 ? average.toFixed(1) : '—'}</strong>
              <div>
                <StarRow rating={Math.round(average)} size={16} />
                <span className="bb-reviews-count">
                  {total > 0
                    ? `Based on ${total} approved guest review${total === 1 ? '' : 's'}`
                    : 'Awaiting our first guest review'}
                </span>
              </div>
            </div>
            <button type="button" className="bb-btn-primary" onClick={() => navigate('/feedback')}>
              <PenLine size={15} strokeWidth={1.75} />
              <span>Write a Review</span>
            </button>
          </div>
        </div>

        {state.status === 'loading' && (
          <div className="bb-reviews-grid" aria-busy="true" aria-label="Loading customer reviews">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bb-review-card is-skeleton" aria-hidden="true">
                <span className="bb-review-skel bb-review-skel--stars" />
                <span className="bb-review-skel" />
                <span className="bb-review-skel" />
                <span className="bb-review-skel bb-review-skel--short" />
              </div>
            ))}
          </div>
        )}

        {state.status === 'error' && (
          <div className="bb-reviews-state" role="alert">
            <p>{state.error}</p>
            <button type="button" className="bb-btn-secondary" onClick={load}>
              <RefreshCw size={14} strokeWidth={1.75} />
              <span>Try again</span>
            </button>
          </div>
        )}

        {state.status === 'ready' && reviews.length === 0 && (
          <div className="bb-reviews-state">
            <span className="bb-reviews-state-icon" aria-hidden="true">
              <MessageSquareQuote size={20} strokeWidth={1.6} />
            </span>
            <h3>No guest stories published yet.</h3>
            <p>Enjoyed your meal? Share your experience and help us keep improving every handi.</p>
            <button type="button" className="bb-btn-primary" onClick={() => navigate('/feedback')}>
              <PenLine size={15} strokeWidth={1.75} />
              <span>Write a Review</span>
            </button>
          </div>
        )}

        {state.status === 'ready' && reviews.length > 0 && (
          <div className="bb-reviews-grid">
            {reviews.map((review) => (
              <article key={review.id} className="bb-review-card">
                <div className="bb-review-top">
                  <StarRow rating={review.rating} />
                  <span className="bb-review-type">
                    {ORDER_TYPE_LABEL[review.order_type] || 'Guest review'}
                  </span>
                </div>
                <p className="bb-review-text">
                  {review.feedback_text
                    ? `“${review.feedback_text}”`
                    : 'Rated their experience without leaving written notes.'}
                </p>
                <footer className="bb-review-footer">
                  <span className="bb-review-avatar" aria-hidden="true">
                    {(review.customer_name || 'G').trim().charAt(0).toUpperCase()}
                  </span>
                  <div>
                    <strong>{review.customer_name || 'Guest'}</strong>
                    <span>{formatDate(review.submitted_at)}</span>
                  </div>
                </footer>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
