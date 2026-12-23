import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import LandingNavbar from '../components/landing/LandingNavbar';
import LandingFooter from '../components/landing/LandingFooter';
import { openConsentSettings } from '../utils/consent';
import '../styles/landing.css';

const LAST_UPDATED = 'December 23, 2026';
const CONTACT_EMAIL = 'ameen@aotms.com';

const SECTIONS = [
  { id: 'introduction', title: 'Introduction' },
  { id: 'what-are-cookies', title: 'Cookies and local storage' },
  { id: 'essential', title: 'Essential storage we use' },
  { id: 'diagnostics', title: 'Optional error diagnostics' },
  { id: 'no-tracking', title: 'No advertising or analytics' },
  { id: 'third-party', title: 'Third-party resources' },
  { id: 'managing', title: 'Managing your preferences' },
  { id: 'changes', title: 'Changes to this policy' },
  { id: 'contact', title: 'Contact us' },
];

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

function PolicySection({ id, number, title, children }) {
  return (
    <section id={id} className="bb-legal-section">
      <h2>
        <span className="bb-legal-num">{String(number).padStart(2, '0')}</span>
        {title}
      </h2>
      <div className="bb-legal-section-body">{children}</div>
    </section>
  );
}

function PolicyList({ items }) {
  return (
    <ul className="bb-legal-list">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export default function CookiePolicy() {
  useLandingBodyClass();
  const navigate = useNavigate();

  const scrollToSection = (sectionId) => {
    if (sectionId === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate('/', { state: { scrollTo: sectionId } });
  };

  return (
    <div className="bb-app bb-legal-page">
      <LandingNavbar forceVisible onScrollToSection={scrollToSection} />

      <main className="bb-legal">
        <div className="bb-container">
          <header className="bb-legal-hero">
            <span className="bb-eyebrow">LEGAL · COOKIES</span>
            <h1 className="bb-legal-title">
              Cookie
              <span className="bb-serif-italic"> Policy.</span>
            </h1>
            <p className="bb-section-lead">
              How Biryani Box uses cookies and browser storage on our website, what is strictly
              necessary for ordering, and how to control the optional error diagnostics.
            </p>
            <div className="bb-legal-meta">
              <span>Last updated: {LAST_UPDATED}</span>
              <span className="bb-legal-meta-dot" aria-hidden="true">·</span>
              <span>Applies to www.biryani-box.com and the Biryani Box ordering services</span>
            </div>
            <button type="button" className="bb-btn-secondary bb-legal-back" onClick={() => navigate('/')}>
              <ArrowLeft size={15} strokeWidth={1.75} />
              Back to home
            </button>
          </header>

          <div className="bb-legal-layout">
            <aside className="bb-legal-toc" aria-label="On this page">
              <span className="bb-legal-toc-title">
                <ShieldCheck size={14} strokeWidth={1.75} />
                On this page
              </span>
              <ol>
                {SECTIONS.map((s) => (
                  <li key={s.id}>
                    <a href={`#${s.id}`}>{s.title}</a>
                  </li>
                ))}
              </ol>
            </aside>

            <article className="bb-legal-content">
              <PolicySection id="introduction" number={1} title="Introduction">
                <p>
                  This Cookie Policy explains how Biryani Box uses cookies and similar browser
                  technologies, such as local storage, when you use our website and ordering
                  services. It should be read together with our{' '}
                  <a
                    className="bb-legal-link"
                    href="/privacy-policy"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate('/privacy-policy');
                    }}
                  >
                    Privacy Policy
                  </a>
                  .
                </p>
                <p>
                  We keep our use of browser storage deliberately minimal: the site works without
                  advertising cookies or third-party analytics trackers, and optional diagnostics
                  are only loaded after you opt in.
                </p>
              </PolicySection>

              <PolicySection id="what-are-cookies" number={2} title="Cookies and local storage">
                <p>
                  Cookies are small text files stored by your browser. Local storage is a similar
                  browser feature that keeps data on your device until it is cleared. Biryani Box
                  does not set HTTP cookies for tracking or advertising. Instead, we use browser
                  local storage to remember the things that make the ordering flow work, such as
                  your sign-in session and your cart.
                </p>
              </PolicySection>

              <PolicySection id="essential" number={3} title="Essential storage we use">
                <p>
                  Essential storage is required for signing in, ordering and keeping the app
                  usable, so it is always active and cannot be switched off from our banner. It
                  does not track you across other websites. Examples of the keys we store:
                </p>
                <PolicyList
                  items={[
                    'bb_token — your signed-in session token, sent with API requests to authenticate you.',
                    'bb_user — a cached copy of your basic profile (name, role) so pages render without flashing.',
                    'biryani_box_cart, biryani_box_table_carts, bb_order_mode, bb_delivery_type — your cart and dining preferences.',
                    'bb_contact_* / bb_guest_contact — contact details you entered so checkout can be pre-filled.',
                    'bb_active_order, bb_add_to_order — the order you are tracking or adding items to.',
                    'bb_profile_tab, bb_dashboard_tab_<role>, bb_remember_me — UI preferences such as the last open tab.',
                    'bb_cookie_consent — your cookie and storage choices, so we do not ask on every page.',
                  ]}
                />
                <p>
                  Signing out clears your session token and cached profile. You can also clear
                  these items at any time through your browser settings; doing so will sign you
                  out and empty your cart.
                </p>
              </PolicySection>

              <PolicySection id="diagnostics" number={4} title="Optional error diagnostics">
                <p>
                  If our production website is configured with error monitoring, we use Sentry to
                  receive crash and error reports that help us find and fix bugs. Sentry is
                  loaded only after you choose “Accept All” or enable “Error diagnostics” in the
                  consent banner. It is configured not to send default personal information and
                  records no session replays.
                </p>
                <p>
                  If you choose “Reject Non-Essential”, the Sentry SDK is never downloaded, and if
                  you later withdraw consent, any active monitoring client is closed.
                </p>
              </PolicySection>

              <PolicySection id="no-tracking" number={5} title="No advertising or analytics">
                <p>
                  We do not run third-party advertising networks, social media pixels, or
                  behavioural analytics on this website. We do not sell personal information. If
                  we add any non-essential technology in the future, we will update this policy
                  and ask for your consent before it loads.
                </p>
              </PolicySection>

              <PolicySection id="third-party" number={6} title="Third-party resources">
                <p>
                  Some features load resources directly from third-party providers. These
                  providers receive standard technical information such as your IP address and
                  browser details when their resource loads, and process it under their own
                  privacy policies. We load them only where needed:
                </p>
                <PolicyList
                  items={[
                    'Razorpay — the checkout script and payment frames load only when you choose to pay online.',
                    'Google Sign-In — the Google Identity script loads only on the sign-in screen when you choose to continue with Google.',
                    'Google Fonts — web fonts used to render the site.',
                    'Leaflet via cdnjs and OpenStreetMap — map library, tiles and geocoding used in delivery tracking and address screens.',
                    'SheetJS via cdnjs — spreadsheet export, downloaded only when an authorised staff member exports data.',
                  ]}
                />
              </PolicySection>

              <PolicySection id="managing" number={7} title="Managing your preferences">
                <p>
                  You can change your choice at any time using the button below or the “Cookie
                  Preferences” link in the site footer. You can also block or delete storage in
                  your browser settings, or clear site data for this website. Blocking essential
                  storage will prevent sign-in and ordering from working.
                </p>
                <p>
                  <button type="button" className="bb-btn-secondary" onClick={() => openConsentSettings()}>
                    Manage cookie preferences
                  </button>
                </p>
              </PolicySection>

              <PolicySection id="changes" number={8} title="Changes to this policy">
                <p>
                  We may update this Cookie Policy when our website features or legal obligations
                  change. The revised policy will be published on this page with an updated “Last
                  updated” date. If a change affects your choices, the consent banner will ask
                  you to review them again.
                </p>
              </PolicySection>

              <PolicySection id="contact" number={9} title="Contact us">
                <p>For questions about cookies, storage or privacy, reach out to:</p>
                <address className="bb-legal-address">
                  <strong>Biryani Box — A South Indian Authentic Kitchen</strong>
                  <br />
                  2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada, Andhra Pradesh 520010, India
                  <br />
                  Email: <a className="bb-legal-link" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
                  <br />
                  Phone: <a className="bb-legal-link" href="tel:+918019952233">+91 80199 52233</a>
                  <br />
                  Website: <a className="bb-legal-link" href="https://www.biryani-box.com" target="_blank" rel="noopener noreferrer">www.biryani-box.com</a>
                </address>
              </PolicySection>
            </article>
          </div>
        </div>
      </main>

      <LandingFooter onScrollToSection={scrollToSection} />
    </div>
  );
}
