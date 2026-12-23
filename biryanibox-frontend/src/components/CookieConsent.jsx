import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CONSENT_CATEGORIES,
  CONSENT_EVENTS,
  readConsent,
  saveConsent,
} from '../utils/consent';
import { syncMonitoringConsent } from '../services/monitoring';
import '../styles/cookie-consent.css';

// Lightweight, non-blocking consent banner. Essential storage is always on;
// optional error diagnostics (Sentry) stay off until the visitor accepts.
export default function CookieConsent() {
  const [visible, setVisible] = useState(() => readConsent() === null);
  const [customizing, setCustomizing] = useState(false);
  const [diagnostics, setDiagnostics] = useState(() => Boolean(readConsent()?.diagnostics));

  const openSettings = useCallback(() => {
    setDiagnostics(Boolean(readConsent()?.diagnostics));
    setCustomizing(true);
    setVisible(true);
  }, []);

  useEffect(() => {
    const onChanged = () => {
      // Preferences were saved — make sure Sentry follows the new choice.
      syncMonitoringConsent();
    };
    const onOpen = () => openSettings();
    window.addEventListener(CONSENT_EVENTS.changed, onChanged);
    window.addEventListener(CONSENT_EVENTS.open, onOpen);
    return () => {
      window.removeEventListener(CONSENT_EVENTS.changed, onChanged);
      window.removeEventListener(CONSENT_EVENTS.open, onOpen);
    };
  }, [openSettings]);

  const finish = (value) => {
    saveConsent({ diagnostics: value });
    setVisible(false);
    setCustomizing(false);
  };

  if (!visible) return null;

  const { essential, diagnostics: diagnosticsMeta } = CONSENT_CATEGORIES;

  return (
    <div className="bb-consent" role="region" aria-label="Cookie and storage preferences">
      <div className="bb-consent__card" role="dialog" aria-modal="false" aria-labelledby="bb-consent-title">
        {customizing ? (
          <>
            <h2 className="bb-consent__title" id="bb-consent-title">Cookie preferences</h2>
            <p className="bb-consent__text">
              Choose which browser features Biryani Box may use. You can change this at any time
              from the Cookie Policy or the footer.
            </p>

            <label className="bb-consent__row">
              <input type="checkbox" checked disabled aria-describedby="bb-consent-essential-desc" />
              <span>
                <span className="bb-consent__row-label">
                  {essential.label}
                  <span className="bb-consent__tag">Always on</span>
                </span>
                <span className="bb-consent__row-desc" id="bb-consent-essential-desc">{essential.description}</span>
              </span>
            </label>

            <label className="bb-consent__row">
              <input
                type="checkbox"
                checked={diagnostics}
                onChange={(e) => setDiagnostics(e.target.checked)}
                aria-describedby="bb-consent-diag-desc"
              />
              <span>
                <span className="bb-consent__row-label">{diagnosticsMeta.label}</span>
                <span className="bb-consent__row-desc" id="bb-consent-diag-desc">{diagnosticsMeta.description}</span>
              </span>
            </label>

            <div className="bb-consent__actions">
              <button type="button" className="bb-consent__btn bb-consent__btn--primary" onClick={() => finish(diagnostics)}>
                Save preferences
              </button>
              <button type="button" className="bb-consent__btn bb-consent__btn--secondary" onClick={() => setCustomizing(false)}>
                Back
              </button>
            </div>
          </>
        ) : (
          <>
            <h2 className="bb-consent__title" id="bb-consent-title">Your privacy, your choice</h2>
            <p className="bb-consent__text">
              We use essential browser storage to keep you signed in and your cart working. With
              your permission we also load optional error diagnostics to help us fix problems.
              We do not run advertising or analytics trackers.
            </p>
            <p className="bb-consent__links">
              Read our <Link to="/privacy-policy">Privacy Policy</Link> and{' '}
              <Link to="/cookie-policy">Cookie Policy</Link>.
            </p>
            <div className="bb-consent__actions">
              <button type="button" className="bb-consent__btn bb-consent__btn--primary" onClick={() => finish(true)}>
                Accept All
              </button>
              <button type="button" className="bb-consent__btn bb-consent__btn--secondary" onClick={() => finish(false)}>
                Reject Non-Essential
              </button>
              <button type="button" className="bb-consent__btn bb-consent__btn--ghost" onClick={() => { setDiagnostics(Boolean(readConsent()?.diagnostics)); setCustomizing(true); }}>
                Customize
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
