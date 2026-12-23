import React from 'react';
import { useNavigate } from 'react-router-dom';
import { openConsentSettings } from '../../utils/consent';

export default function LandingFooter({ onScrollToSection }) {
  const navigate = useNavigate();

  const handleSection = (e, sectionId) => {
    e.preventDefault();
    if (onScrollToSection) {
      onScrollToSection(sectionId);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <footer className="bb-footer">
      <div className="bb-container">
        <div className="bb-footer-inner">
          <div className="bb-footer-brand">
            <span className="bb-brand-mark" aria-hidden="true" />
            <span className="bb-brand-text">BIRYANI BOX</span>
          </div>

          <p className="bb-footer-tagline">
            Flavour you can see. Craft you can feel. Biryani, revealed.
          </p>

          <div className="bb-footer-links">
            <a href="#menu" onClick={(e) => handleSection(e, 'menu')}>
              Menu
            </a>
            <a href="#ingredients" onClick={(e) => handleSection(e, 'ingredients')}>
              Ingredients
            </a>
            <a href="#craft" onClick={(e) => handleSection(e, 'craft')}>
              Our Craft
            </a>
            <button type="button" onClick={() => navigate('/reservations')}>
              Reservations
            </button>
            <button type="button" onClick={() => navigate('/gift-cards')}>
              Gift Cards
            </button>
            <button type="button" onClick={() => navigate('/catering')}>
              Catering
            </button>
            <a href="#qr-access" onClick={(e) => handleSection(e, 'qr-access')}>
              Scan QR
            </a>
            <a href="#contact" onClick={(e) => handleSection(e, 'contact')}>
              Contact
            </a>
            <button type="button" onClick={() => navigate('/terms')}>
              Terms &amp; Conditions
            </button>
            <button type="button" onClick={() => navigate('/privacy-policy')}>
              Privacy Policy
            </button>
            <button type="button" onClick={() => navigate('/cookie-policy')}>
              Cookie Policy
            </button>
            <button type="button" onClick={() => openConsentSettings()}>
              Cookie Preferences
            </button>
          </div>
        </div>

        <div className="bb-footer-bottom">
          <span>© 2026 Biryani Box · A South Indian Authentic Kitchen</span>
          <span>2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada · +91 80199 52233</span>
        </div>
      </div>
    </footer>
  );
}
