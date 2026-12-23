import React, { useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import LandingNavbar from '../components/landing/LandingNavbar';
import LandingFooter from '../components/landing/LandingFooter';
import '../styles/landing.css';

const LAST_UPDATED = 'December 16, 2026';
const CONTACT_EMAIL = 'ameen@aotms.com';

const SECTIONS = [
  { id: 'introduction', title: 'Introduction' },
  { id: 'who-we-are', title: 'Who we are' },
  { id: 'information-we-collect', title: 'Information we collect' },
  { id: 'how-we-use', title: 'How we use information' },
  { id: 'consent', title: 'Consent and legal bases' },
  { id: 'cookies', title: 'Cookies and local storage' },
  { id: 'sharing', title: 'Sharing and third-party services' },
  { id: 'payments', title: 'Payments' },
  { id: 'retention', title: 'Data retention' },
  { id: 'security', title: 'Data security' },
  { id: 'your-rights', title: 'Your privacy rights' },
  { id: 'children', title: "Children's privacy" },
  { id: 'international', title: 'International data processing' },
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

export default function PrivacyPolicy() {
  useLandingBodyClass();
  const navigate = useNavigate();

  // The navbar and footer link to landing sections (#menu, #craft, …). From
  // this route those elements do not exist, so hand the target back to Home,
  // which scrolls to it once mounted.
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
            <span className="bb-eyebrow">LEGAL · PRIVACY</span>
            <h1 className="bb-legal-title">
              Privacy
              <span className="bb-serif-italic"> Policy.</span>
            </h1>
            <p className="bb-section-lead">
              How Biryani Box collects, uses, stores and protects your personal information when
              you visit our website, order at a table, get a delivery, book an event or message us
              on WhatsApp.
            </p>
            <div className="bb-legal-meta">
              <span>Last updated: {LAST_UPDATED}</span>
              <span className="bb-legal-meta-dot" aria-hidden="true">·</span>
              <span>Applies to www.biryani-box.com and the Biryani Box ordering services</span>
            </div>
            <button type="button" className="bb-btn-secondary bb-legal-back" onClick={() => navigate('/')}>
              <ArrowLeft size={15} strokeWidth={1.75} />
              <span>Back to home</span>
            </button>
          </header>

          <div className="bb-legal-layout">
            <aside className="bb-legal-toc" aria-label="On this page">
              <span className="bb-legal-toc-title">On this page</span>
              <nav>
                {SECTIONS.map((s) => (
                  <a key={s.id} href={`#${s.id}`}>
                    {s.title}
                  </a>
                ))}
              </nav>
              <div className="bb-legal-toc-note">
                <ShieldCheck size={15} strokeWidth={1.75} />
                <span>We never sell your personal information.</span>
              </div>
            </aside>

            <article className="bb-legal-content">
              <PolicySection id="introduction" number={1} title="Introduction">
                <p>
                  Biryani Box (“Biryani Box”, “we”, “our” or “us”) respects your privacy and is
                  committed to handling personal information responsibly. This Privacy Policy
                  explains what we collect, why we collect it, who we share it with and the choices
                  you have when you use our website, table-QR ordering, reservations, catering, gift
                  cards, deliveries, loyalty programme and WhatsApp communications.
                </p>
                <p>
                  By using our services you agree to the practices described in this policy. If you
                  do not agree, please do not use the services or provide us with personal
                  information.
                </p>
              </PolicySection>

              <PolicySection id="who-we-are" number={2} title="Who we are">
                <p>
                  Biryani Box — A South Indian Authentic Kitchen, with our flagship kitchen at
                  2nd Floor, Pothuri Towers, Opposite DV Manor, MG Road, Vijayawada, Andhra Pradesh 520010, India.
                </p>
                <p>
                  For privacy questions or requests, contact us at{' '}
                  <a className="bb-legal-link" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>{' '}
                  or on +91 80199 52233.
                </p>
              </PolicySection>

              <PolicySection id="information-we-collect" number={3} title="Information we collect">
                <p>Depending on how you interact with us, we may collect the following:</p>

                <h3>Account and sign-in information</h3>
                <PolicyList
                  items={[
                    'Name, email address and mobile number.',
                    'Password — stored only as a secure hash, never in plain text.',
                    'If you sign in with Google: your verified email address, name and profile picture supplied by Google.',
                    'One-time verification codes (OTPs) and password-reset tokens, which expire after use.',
                    'Account role, verification status and preferences you save on your profile.',
                  ]}
                />

                <h3>Orders, payments and loyalty</h3>
                <PolicyList
                  items={[
                    'Items ordered, quantities, amounts, order type (dine-in, takeaway/pickup or delivery), table number and spice preference.',
                    'Special instructions or dietary requests you type at checkout.',
                    'Contact details you provide for an order — name, phone number and email address (including guest orders placed at a table without an account).',
                    'Order status and preparation timestamps, ratings and feedback on orders.',
                    'Loyalty points, reward coupons, order count and total amount spent.',
                    'Online payment records: the payment reference, amount, currency, status, method (card, UPI, netbanking or wallet) and verification signature. Full card and UPI credentials are handled by our payment gateway and are never stored by us.',
                  ]}
                />

                <h3>Delivery information</h3>
                <PolicyList
                  items={[
                    'Saved addresses: label, street address, city, state, pincode and address type.',
                    'Delivery contact name, email, phone, delivery address, delivery notes and “knock the bell” preference.',
                    'For active deliveries only: rider location coordinates (latitude and longitude) and timestamps, used to track your order and dispatch deliveries.',
                  ]}
                />

                <h3>Reservations, catering and enquiries</h3>
                <PolicyList
                  items={[
                    'Reservations: name, email, phone number, date, time, number of guests and notes.',
                    'Catering requests: name, email, phone, event type, event date, guest count, venue, menu selection and notes.',
                    'Contact or concierge enquiries: name, email, preferred date, guest count and message.',
                  ]}
                />

                <h3>Gift cards</h3>
                <PolicyList
                  items={[
                    'Sender and recipient names and email addresses.',
                    'Gift card code, denomination, balance, delivery method and redemption history.',
                  ]}
                />

                <h3>Reviews, ratings and feedback</h3>
                <PolicyList
                  items={[
                    'Star rating, review text, display name and the dish or order being reviewed.',
                    'Feedback name, email, mobile number, category, message and any replies exchanged with you.',
                  ]}
                />

                <h3>WhatsApp and messaging</h3>
                <PolicyList
                  items={[
                    'Your WhatsApp phone number, name and email address.',
                    'Conversation history with our team, including message content, timestamps, delivery and read status, and reactions.',
                    'Attachments you send us on WhatsApp (such as images, documents or videos), which are stored in a private bucket and served only through short-lived links to authorised staff.',
                    'Order confirmations, booking notes, message templates and campaign delivery records.',
                    'Customer lists with contact details and tags that our team imports to send service updates or, where you have opted in, marketing messages.',
                  ]}
                />

                <h3>AI assistant</h3>
                <PolicyList
                  items={[
                    'Questions and messages sent to our automated WhatsApp assistant, along with the replies generated and the sources they referenced.',
                    'Knowledge material our team uploads so the assistant can answer accurately (such as menus, price lists and policies).',
                  ]}
                />

                <h3>Staff and team information</h3>
                <PolicyList
                  items={[
                    'For staff and delivery partners: personal details such as date of birth, gender, address, emergency contact, identity proof type and number, bank account and IFSC code, and salary, where required for employment administration.',
                    'Shift check-in/check-out records, attendance, leave requests and reasons, and delivery/vehicle details.',
                  ]}
                />

                <h3>Technical and device information</h3>
                <PolicyList
                  items={[
                    'Request and security logs such as IP address, browser type and basic usage information needed to operate and protect the service.',
                    'Information you choose to save in your browser, such as your sign-in session, cart, order preferences and recently used contact details.',
                  ]}
                />
              </PolicySection>

              <PolicySection id="how-we-use" number={4} title="How we use information">
                <p>We use personal information to:</p>
                <PolicyList
                  items={[
                    'Create and manage your account and verify your email or mobile number.',
                    'Prepare, process and serve your dine-in, takeaway, pickup and delivery orders.',
                    'Calculate delivery fees and distances, assign riders and let you track your delivery.',
                    'Process online payments, prevent fraud and reconcile refunds and disputes.',
                    'Manage table reservations and catering bookings, including reminders before the event.',
                    'Issue, deliver and redeem gift cards, and administer loyalty points and reward coupons.',
                    'Respond to contact enquiries, complaints, reviews and feedback, including replying to feedback by email.',
                    'Send transactional emails and messages — OTPs, password resets, order confirmations, invoices, gift card emails and event reminders.',
                    'Operate our WhatsApp shared inbox, chat bots, templates, campaigns and AI-assisted replies so we can answer customers promptly.',
                    'Run our internal staff tools — kitchen display, shift management, inventory and sales reporting.',
                    'Maintain the security and integrity of our services, investigate misuse and meet legal obligations.',
                  ]}
                />
              </PolicySection>

              <PolicySection id="consent" number={5} title="Consent and legal bases">
                <p>
                  We process personal information on the basis of your consent, to perform a
                  contract with you (for example, to fulfil an order), to comply with legal
                  obligations, and for other purposes permitted under applicable law, including the
                  Digital Personal Data Protection Act, 2023 (India).
                </p>
                <p>
                  We send promotional messages on WhatsApp or email only where you have opted in or
                  otherwise as permitted by law. You can opt out of marketing communications at any
                  time by telling us on WhatsApp, using any opt-out option in the message, or
                  emailing{' '}
                  <a className="bb-legal-link" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Opting out of marketing does
                  not stop transactional messages about your orders, payments, reservations or
                  deliveries.
                </p>
              </PolicySection>

              <PolicySection id="cookies" number={6} title="Cookies and local storage">
                <p>
                  We do not run third-party advertising trackers on this website. We use browser
                  local storage to keep you signed in, remember your cart, order type and table
                  selection, and pre-fill your contact details on your next order. Clearing your
                  browser storage will remove these settings and sign you out.
                </p>
                <p>
                  Some features load resources from third-party providers — for example Google
                  Fonts, Leaflet map tiles, Google Sign-In and the Razorpay checkout. These
                  providers receive standard technical information such as your IP address and
                  browser details when their resources load, and operate under their own privacy
                  policies.
                </p>
                <p>
                  Optional error diagnostics (Sentry) are loaded only after you opt in through
                  the cookie consent banner. See our{' '}
                  <Link className="bb-legal-link" to="/cookie-policy">Cookie Policy</Link> for the
                  storage keys we use and to change your preferences at any time.
                </p>
              </PolicySection>

              <PolicySection id="sharing" number={7} title="Sharing and third-party services">
                <p>
                  We do not sell your personal information. We share it only with service providers
                  who help us run Biryani Box, and only as needed for the services they provide:
                </p>
                <PolicyList
                  items={[
                    'Supabase — hosted PostgreSQL database and file storage for menu images, WhatsApp attachments and assistant documents.',
                    'Render and Vercel — cloud hosting for our API and website; Cloudflare — network and edge delivery.',
                    'Razorpay — payment processing for online payments. Razorpay receives the payment details you enter on its checkout and shares the payment status with us.',
                    'Resend and Gmail/SMTP email providers — delivery of OTPs, password resets, order confirmations, gift cards, reminders and feedback replies.',
                    'Google — Google Sign-In for authentication, Google Maps distance calculation for delivery fees where enabled, and Google Fonts.',
                    'Meta WhatsApp Business Platform (WhatsApp Cloud API) — sending and receiving WhatsApp messages, templates and delivery receipts.',
                    'OpenAI or OpenRouter — if the WhatsApp AI assistant is enabled, customer messages and relevant knowledge material may be processed by the configured AI provider to generate a reply.',
                    'Leaflet / OpenStreetMap — map tiles and geocoding shown in delivery and address screens.',
                  ]}
                />
                <p>
                  We may also disclose information if required by law, court order or a lawful
                  request from authorities, or to protect the rights, safety and security of Biryani
                  Box, our customers and our staff. Our service providers are permitted to process
                  information only to provide their services to us.
                </p>
              </PolicySection>

              <PolicySection id="payments" number={8} title="Payments">
                <p>
                  Online payments are processed by Razorpay, a PCI-DSS compliant payment gateway.
                  When you choose to pay online you complete the payment on Razorpay’s checkout;
                  we receive only confirmation details needed to verify and record the payment
                  against your order. Cash payments are recorded against your order by our staff.
                </p>
              </PolicySection>

              <PolicySection id="retention" number={9} title="Data retention">
                <p>
                  We keep personal information only for as long as needed for the purposes described
                  in this policy. Order, payment and invoice records are retained for the period
                  required by applicable tax and accounting laws. Account, loyalty and feedback data
                  are kept while your account is active or until you ask us to delete them.
                </p>
                <p>
                  WhatsApp conversations and attachments are kept while they are needed to serve you
                  and our team, and can be removed on request. Backup and security records may
                  persist for a limited period before they are overwritten or deleted.
                </p>
              </PolicySection>

              <PolicySection id="security" number={10} title="Data security">
                <p>
                  We use reasonable technical and organisational safeguards designed to protect your
                  information, including HTTPS/TLS encryption in transit, hashed passwords, signed
                  session tokens, role-based access controls for staff, encrypted storage of
                  WhatsApp credentials, and a private storage bucket for customer attachments served
                  only through short-lived links to authorised staff.
                </p>
                <p>
                  No method of transmission or storage over the internet is completely secure, so
                  we cannot guarantee absolute security. Please keep your account password and
                  device secure and tell us promptly if you suspect unauthorised access.
                </p>
              </PolicySection>

              <PolicySection id="your-rights" number={11} title="Your privacy rights">
                <p>Subject to applicable law, you may:</p>
                <PolicyList
                  items={[
                    'Request access to the personal information we hold about you.',
                    'Request correction of personal information that is inaccurate or incomplete.',
                    'Request deletion of your personal information, including your account.',
                    'Withdraw consent to marketing communications or to processing based on consent.',
                    'Raise a question or complaint about how we handle your information.',
                  ]}
                />
                <p>
                  To exercise these rights, email us at{' '}
                  <a className="bb-legal-link" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> or
                  contact our team on WhatsApp or at +91 80199 52233. Please include enough
                  information for us to identify your account or orders. We may need to verify your
                  identity before acting on a request, and we will respond within a reasonable time
                  as required by applicable law. Some records may need to be retained for legal,
                  tax or accounting reasons.
                </p>
              </PolicySection>

              <PolicySection id="children" number={12} title="Children's privacy">
                <p>
                  Biryani Box is a restaurant service not directed at children. We do not knowingly
                  collect personal information from children under 18 without the involvement of a
                  parent or guardian. If you believe a child has provided us personal information,
                  contact us and we will take appropriate steps to remove it.
                </p>
              </PolicySection>

              <PolicySection id="international" number={13} title="International data processing">
                <p>
                  Some of our hosting, payment, messaging and AI service providers may process
                  information in countries other than India. Where information is transferred
                  across borders, we take steps designed to ensure it is handled in accordance with
                  this policy and applicable data protection laws.
                </p>
              </PolicySection>

              <PolicySection id="changes" number={14} title="Changes to this policy">
                <p>
                  We may update this Privacy Policy as our services, technology or legal
                  obligations change. The revised policy will be published on this page with an
                  updated “Last updated” date. If a change is significant, we will make reasonable
                  efforts to bring it to your attention.
                </p>
              </PolicySection>

              <PolicySection id="contact" number={15} title="Contact us">
                <p>For questions, privacy requests or complaints, reach out to:</p>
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
