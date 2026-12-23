import React, { useState } from 'react';
import { Check, Clock, MapPin, Phone } from 'lucide-react';
import { contactAPI } from '../../services/api';

const OCCASION_GUEST_MAP = {
  'Private Table (4–8 guests)': 6,
  'Royal Handi Tasting (10–24 guests)': 16,
  'Ceremonial Bespoke Catering (25+ guests)': 40,
};

export default function ContactSection() {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [dateRequested, setDateRequested] = useState('');
  const [occasion, setOccasion] = useState('Private Table (4–8 guests)');
  const [message, setMessage] = useState('');

  const handleInquiry = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await contactAPI.send({
        name: name.trim(),
        email: email.trim(),
        date_requested: dateRequested ? new Date(dateRequested) : undefined,
        guest_count: OCCASION_GUEST_MAP[occasion] || 6,
        message: message.trim()
          ? `${occasion} — ${message.trim()}`
          : `Inquiry regarding ${occasion}`,
      });
      setSubmitted(true);
    } catch (err) {
      setError(err?.message || 'Could not send your inquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section id="contact" className="bb-section bb-contact">
      <div className="bb-container">
        <div className="bb-contact-grid">
          <div className="bb-contact-details">
            <span className="bb-eyebrow">PRIVATE DINING & ATELIER</span>
            <h2 className="bb-section-title">
              Visit the
              <span className="bb-serif-italic"> Biryani Box Kitchen.</span>
            </h2>
            <p className="bb-section-lead">
              A South Indian Authentic Kitchen — available daily for sealed handi dispatch,
              dine-in gatherings, and bespoke ceremonial catering across Vijayawada and Guntur.
            </p>

            <div className="bb-contact-meta">
              <div className="bb-meta-item">
                <MapPin size={16} strokeWidth={1.6} />
                <div>
                  <strong>Flagship Kitchen</strong>
                  <span>2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada</span>
                </div>
              </div>
              <div className="bb-meta-item">
                <Clock size={16} strokeWidth={1.6} />
                <div>
                  <strong>Dum Service Hours</strong>
                  <span>Mon – Sat · 11:30 AM – 10:00 PM · Sun · 12:00 PM – 9:00 PM</span>
                </div>
              </div>
              <div className="bb-meta-item">
                <Phone size={16} strokeWidth={1.6} />
                <div>
                  <strong>Concierge Desk</strong>
                  <span>+91 80199 52233 · ameen@aotms.com · www.biryani-box.com</span>
                </div>
              </div>
            </div>
          </div>

          <div className="bb-contact-card">
            {submitted ? (
              <div className="bb-inquiry-done">
                <div className="bb-inquiry-badge">
                  <Check size={18} strokeWidth={2} />
                </div>
                <h3>Concierge Request Received</h3>
                <p>
                  Thank you, {name || 'Guest'}. Our hospitality team will respond to{' '}
                  <strong>{email}</strong> shortly regarding your {occasion.toLowerCase()}.
                </p>
                <button
                  type="button"
                  className="bb-btn-secondary"
                  onClick={() => {
                    setSubmitted(false);
                    setName('');
                    setEmail('');
                    setDateRequested('');
                    setMessage('');
                  }}
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form className="bb-inquiry-form" onSubmit={handleInquiry}>
                <h3>Private Table &amp; Catering Inquiry</h3>
                <label>
                  <span>Name</span>
                  <input
                    id="inquiry-name"
                    name="name"
                    type="text"
                    autoComplete="name"
                    required
                    placeholder="Your full name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <label>
                  <span>Email</span>
                  <input
                    id="inquiry-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    required
                    placeholder="you@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </label>
                <div className="bb-inquiry-row">
                  <label>
                    <span>Occasion</span>
                    <select
                      id="inquiry-occasion"
                      name="occasion"
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value)}
                    >
                      <option>Private Table (4–8 guests)</option>
                      <option>Royal Handi Tasting (10–24 guests)</option>
                      <option>Ceremonial Bespoke Catering (25+ guests)</option>
                    </select>
                  </label>
                  <label>
                    <span>Preferred Date</span>
                    <input
                      id="inquiry-date"
                      name="date_requested"
                      type="date"
                      value={dateRequested}
                      onChange={(e) => setDateRequested(e.target.value)}
                    />
                  </label>
                </div>
                <label>
                  <span>Notes (Optional)</span>
                  <textarea
                    id="inquiry-notes"
                    name="message"
                    rows={2}
                    placeholder="Dietary requests, seating preferences, or event details..."
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </label>
                {error && <p className="bb-inquiry-error">{error}</p>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="bb-btn-primary bb-btn-full"
                >
                  {submitting ? 'Sending Inquiry...' : 'Request Concierge Callback'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
