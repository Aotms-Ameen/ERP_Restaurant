import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  TERMS_TITLE,
  TERMS_COMPANY,
  TERMS_UPDATED,
  TERMS_SECTIONS,
} from '../data/termsAndConditions';

// Full Terms & Conditions viewer opened from the "Terms & Conditions" link on
// the Create Account screen. Scrollable so the customer can read every clause.
const TermsModal = ({ open, onClose }) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="terms-modal-title"
      onClick={(e) => { if (e.target === e.currentTarget) onClose?.(); }}
    >
      <div className="w-full max-w-2xl max-h-[85vh] bg-white rounded-3xl shadow-xl flex flex-col overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-gray-200">
          <div>
            <h2 id="terms-modal-title" className="text-lg font-black tracking-tight text-gray-900">
              {TERMS_TITLE}
            </h2>
            <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
              {TERMS_COMPANY} · {TERMS_UPDATED}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms & Conditions"
            className="shrink-0 p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm text-gray-700 leading-relaxed">
          {TERMS_SECTIONS.map((section) => (
            <section key={section.number}>
              <h3 className="text-sm font-extrabold text-gray-900 mb-2">
                {section.number}. {section.heading}
              </h3>
              <div className="space-y-2">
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

        <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-extrabold uppercase tracking-wider text-xs rounded-2xl transition-all shadow-sm"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};

export default TermsModal;
