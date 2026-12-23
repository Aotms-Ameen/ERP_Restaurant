import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import LandingNavbar from '../components/landing/LandingNavbar';
import LandingFooter from '../components/landing/LandingFooter';
import {
  TERMS_COMPANY,
  TERMS_UPDATED,
  TERMS_SECTIONS,
} from '../data/termsAndConditions';
import '../styles/landing.css';

const sectionId = (heading) =>
  String(heading || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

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

function TermSection({ section }) {
  return (
    <section id={sectionId(section.heading)} className="bb-legal-section">
      <h2>
        <span className="bb-legal-num">{String(section.number).padStart(2, '0')}</span>
        {section.heading}
      </h2>
      <div className="bb-legal-section-body">
        {section.blocks.map((block, index) => (
          <React.Fragment key={index}>
            <p>{block.text}</p>
            {block.bullets?.length > 0 && (
              <ul className="bb-legal-list">
                {block.bullets.map((item, bulletIndex) => (
                  <li key={bulletIndex}>{item}</li>
                ))}
              </ul>
            )}
          </React.Fragment>
        ))}
      </div>
    </section>
  );
}

export default function Terms() {
  useLandingBodyClass();
  const navigate = useNavigate();

  const scrollToSection = (id) => {
    if (id === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navigate('/', { state: { scrollTo: id } });
  };

  return (
    <div className="bb-app bb-legal-page">
      <LandingNavbar forceVisible onScrollToSection={scrollToSection} />

      <main className="bb-legal">
        <div className="bb-container">
          <header className="bb-legal-hero">
            <span className="bb-eyebrow">LEGAL · TERMS</span>
            <h1 className="bb-legal-title">
              Terms
              <span className="bb-serif-italic"> &amp; Conditions.</span>
            </h1>
            <p className="bb-section-lead">
              The agreement between you and {TERMS_COMPANY} for access to and use of the
              Biryani Box ordering services, staff tools and related messaging features.
            </p>
            <div className="bb-legal-meta">
              <span>{TERMS_UPDATED}</span>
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
                {TERMS_SECTIONS.map((section) => (
                  <a key={section.number} href={`#${sectionId(section.heading)}`}>
                    {section.heading}
                  </a>
                ))}
              </nav>
              <div className="bb-legal-toc-note">
                <ShieldCheck size={15} strokeWidth={1.75} />
                <span>Governing law: India · Courts at Vijayawada, Andhra Pradesh.</span>
              </div>
            </aside>

            <article className="bb-legal-content">
              {TERMS_SECTIONS.map((section) => (
                <TermSection key={section.number} section={section} />
              ))}
            </article>
          </div>
        </div>
      </main>

      <LandingFooter onScrollToSection={scrollToSection} />
    </div>
  );
}
