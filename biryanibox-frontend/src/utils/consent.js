// Cookie / browser-storage consent preferences.
//
// Biryani Box does not set cookies and runs no advertising or analytics
// trackers. The only optional browser feature is error diagnostics (Sentry),
// which is loaded only after the visitor opts in. Essential storage (sign-in
// token, cart, table selection) is required for the ordering flow and is
// always active.
//
// The stored record is versioned so that a change to the categories can ask
// visitors to review their choice again.

const STORAGE_KEY = 'bb_cookie_consent';
const CONSENT_VERSION = 1;

export const CONSENT_EVENTS = {
  changed: 'bb:consent-changed',
  open: 'bb:consent-open',
};

export const CONSENT_CATEGORIES = {
  essential: {
    id: 'essential',
    label: 'Essential',
    description: 'Sign-in, shopping cart, table selection and your consent choice. Always on because the ordering flow needs them.',
    required: true,
  },
  diagnostics: {
    id: 'diagnostics',
    label: 'Error diagnostics',
    description: 'Optional. Sends anonymous crash and error reports to Sentry so we can fix problems. Never loaded without your permission.',
    required: false,
  },
};

export function readConsent() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!raw || raw.version !== CONSENT_VERSION) return null;
    return {
      essential: true,
      diagnostics: Boolean(raw.diagnostics),
      updatedAt: raw.updatedAt || null,
    };
  } catch {
    return null;
  }
}

export function saveConsent(categories = {}) {
  const record = {
    version: CONSENT_VERSION,
    essential: true,
    diagnostics: Boolean(categories.diagnostics),
    updatedAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage may be unavailable (private mode). The in-memory event still
    // applies for this page view.
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENTS.changed, { detail: record }));
  }
  return record;
}

export function hasConsent(category) {
  if (category === 'essential') return true;
  const stored = readConsent();
  return Boolean(stored && stored[category]);
}

/** Re-open the consent banner so the visitor can change preferences later. */
export function openConsentSettings() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CONSENT_EVENTS.open));
  }
}
