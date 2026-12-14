// Meta's language codes, as a searchable picker.
//
// A native select with 111 entries is a scroll, not a choice, and the codes
// alone (`es_ES`, `es_UY`) are not readable. The panel filters on both the name
// and the code, so "brazil" and "pt_BR" both land on the same row.
import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

import { TEMPLATE_LANGUAGES, languageLabel } from '../languages';

export function LanguageSelect({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const root = useRef(null);
  const search = useRef(null);

  useEffect(() => {
    if (!open) return undefined;

    // A click anywhere else closes the panel; Escape closes it and returns
    // focus to the trigger, so the picker is usable from the keyboard alone.
    function away(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }

    function escape(event) {
      if (event.key !== 'Escape') return;
      setOpen(false);
      root.current?.querySelector('button')?.focus();
    }

    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', escape);
    search.current?.focus();

    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const needle = query.trim().toLowerCase();
  const matches = needle
    ? TEMPLATE_LANGUAGES.filter(
        (language) =>
          language.label.toLowerCase().includes(needle) || language.code.toLowerCase().includes(needle),
      )
    : TEMPLATE_LANGUAGES;

  return (
    <div style={{ position: 'relative' }} ref={root}>
      <button
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={`Template language: ${languageLabel(value)}`}
        className="gl-input"
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setOpen((current) => !current);
        }}
        style={{
          marginTop: 6,
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          height: 44,
          textAlign: 'left',
          cursor: disabled ? 'not-allowed' : 'pointer',
          opacity: disabled ? 0.6 : 1,
        }}
        type="button"
      >
        <span style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {languageLabel(value)}
        </span>
        <span className="gl-mono" style={{ fontSize: 12.5, color: 'var(--gl-ink-muted)' }}>
          {value}
        </span>
        <ChevronDown size={16} aria-hidden="true" style={{ color: 'var(--gl-ink-muted)', flexShrink: 0 }} />
      </button>

      {open ? (
        // The panel is absolutely placed inside the field's own box, so it
        // lines up with the trigger at every width without measuring anything.
        <div
          style={{
            position: 'absolute',
            zIndex: 20,
            marginTop: 6,
            width: '100%',
            overflow: 'hidden',
            borderRadius: 'var(--gl-r-md)',
            border: '1px solid var(--gl-line)',
            background: 'var(--gl-surface)',
            boxShadow: 'var(--gl-shadow-3)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              borderBottom: '1px solid var(--gl-line)',
              padding: '0 12px',
            }}
          >
            <Search size={16} aria-hidden="true" style={{ color: 'var(--gl-ink-muted)', flexShrink: 0 }} />
            <input
              aria-label="Search languages"
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a language or a code…"
              ref={search}
              spellCheck={false}
              value={query}
              style={{
                height: 40,
                width: '100%',
                border: 'none',
                outline: 'none',
                background: 'transparent',
                fontSize: 14,
                color: 'var(--gl-ink)',
                fontFamily: 'inherit',
              }}
            />
          </div>

          <div aria-label="Template language" role="listbox" style={{ maxHeight: 256, overflowY: 'auto', padding: '4px 0' }}>
            {matches.map((language) => {
              const selected = language.code === value;

              return (
                <button
                  aria-selected={selected}
                  key={language.code}
                  onClick={() => {
                    onChange(language.code);
                    setOpen(false);
                  }}
                  role="option"
                  type="button"
                  style={{
                    display: 'flex',
                    width: '100%',
                    alignItems: 'center',
                    gap: 8,
                    padding: '8px 12px',
                    border: 'none',
                    background: selected ? 'var(--gl-accent-soft)' : 'transparent',
                    textAlign: 'left',
                    fontSize: 13.5,
                    fontFamily: 'inherit',
                    color: selected ? 'var(--gl-ink-strong)' : 'var(--gl-ink)',
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ minWidth: 0, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {language.label}
                  </span>
                  <span className="gl-mono" style={{ fontSize: 12, color: 'var(--gl-ink-muted)' }}>
                    {language.code}
                  </span>
                  {selected ? (
                    <Check size={14} aria-hidden="true" style={{ color: 'var(--gl-accent)', flexShrink: 0 }} />
                  ) : (
                    <span aria-hidden="true" style={{ width: 14, flexShrink: 0 }} />
                  )}
                </button>
              );
            })}

            {matches.length === 0 ? (
              <p style={{ margin: 0, padding: '12px', fontSize: 13, color: 'var(--gl-ink-muted)' }}>
                No language matches “{query.trim()}”.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
