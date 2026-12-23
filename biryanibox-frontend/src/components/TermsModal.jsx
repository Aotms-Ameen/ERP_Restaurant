import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import {
  TERMS_TITLE,
  TERMS_COMPANY,
  TERMS_UPDATED,
  TERMS_SECTIONS,
} from '../data/termsAndConditions';

// Full Terms & Conditions viewer opened from the "Terms & Conditions" link on
// the Sign In and Create Account screens. Scrollable so the customer can read
// every clause; "I agree" ticks the consent checkbox on the form behind it.
const TermsModal = ({ open, onClose, onAgree }) => {
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  const jumpTo = (number) => {
    bodyRef.current?.querySelector(`#terms-section-${number}`)?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="w-full max-w-2xl max-h-[90vh] bg-white text-gray-900 rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-4 px-6 sm:px-8 pt-6 sm:pt-7 pb-5 border-b border-gray-200">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-gray-500">
              <ShieldCheck size={14} className="text-amber-500" />
              {TERMS_COMPANY}
            </p>
            <h2
              id="terms-modal-title"
              className="mt-2 font-serif text-3xl sm:text-4xl font-medium tracking-tight text-gray-900"
            >
              {TERMS_TITLE}
            </h2>
            <p className="mt-2 text-xs font-medium text-gray-500">
              {TERMS_UPDATED}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms & Conditions"
            className="shrink-0 w-10 h-10 grid place-items-center rounded-xl bg-gray-100 text-gray-500 hover:text-gray-800 hover:bg-gray-200 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable body */}
        <div ref={bodyRef} className="flex-1 min-h-0 overflow-y-auto px-6 sm:px-8 py-6">
          <nav aria-label="Terms sections" className="flex flex-wrap gap-2">
            {TERMS_SECTIONS.map((section) => (
              <button
                key={section.number}
                type="button"
                onClick={() => jumpTo(section.number)}
                className="rounded-full bg-gray-100 px-3 py-1.5 text-[11px] font-semibold text-gray-600 hover:bg-gray-200 hover:text-gray-900 transition-colors"
              >
                {section.number}. {section.heading}
              </button>
            ))}
          </nav>

          <div className="mt-7 space-y-8">
            {TERMS_SECTIONS.map((section) => (
              <section key={section.number} id={`terms-section-${section.number}`}>
                <h3 className="scroll-mt-2 font-serif text-xl font-medium tracking-tight text-gray-900 mb-3">
                  {section.number}. {section.heading}
                </h3>
                <div className="space-y-2.5 text-[13px] leading-relaxed text-gray-600">
                  {section.blocks.map((block, i) => (
                    <React.Fragment key={i}>
                      <p>{block.text}</p>
                      {block.bullets?.length > 0 && (
                        <ul className="list-disc pl-5 space-y-1.5">
                          {block.bullets.map((item, j) => (
                            <li key={j}>{item}</li>
                          ))}
                        </ul>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-6 sm:px-8 py-4 border-t border-gray-200 bg-white">
          <Link
            to="/terms"
            onClick={onClose}
            className="text-xs font-bold text-amber-600 hover:text-amber-700 underline underline-offset-4"
          >
            Open full page
          </Link>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-full border border-gray-200 bg-white text-gray-800 text-xs font-bold hover:bg-gray-50 transition-colors"
            >
              Close
            </button>
            {onAgree && (
              <button
                type="button"
                onClick={onAgree}
                className="px-6 py-2.5 rounded-full bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition-colors"
              >
                I agree
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TermsModal;
