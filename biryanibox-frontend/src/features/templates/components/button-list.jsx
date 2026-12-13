// The button editor: add by type, then edit the fields that type needs.
//
// Which fields exist is decided by the type, because Meta's payload for a URL
// button and a copy-code button have nothing in common beyond `type`. Caps are
// shown on the add tiles and enforced there, so the tenth button cannot be
// added by accident and then explained by an error.
import { Copy, Link2, MessageCircle, Phone, Plus, Trash2, TriangleAlert } from 'lucide-react';

import { variablesOf } from '../format';
import { LIMITS } from '../rules';

const TYPES = [
  {
    type: 'QUICK_REPLY',
    label: 'Quick reply',
    hint: 'The tap sends this text back to you.',
    icon: MessageCircle,
    cap: LIMITS.quickReplyMax,
  },
  {
    type: 'URL',
    label: 'Link',
    hint: 'Opens a page; may end in {{1}}.',
    icon: Link2,
    cap: LIMITS.urlMax,
  },
  {
    type: 'PHONE_NUMBER',
    label: 'Call',
    hint: 'Starts a call to one number.',
    icon: Phone,
    cap: LIMITS.phoneMax,
  },
  {
    type: 'COPY_CODE',
    label: 'Copy code',
    hint: 'Puts a code on the clipboard.',
    icon: Copy,
    cap: LIMITS.copyCodeMax,
  },
];

const LABELS = {
  QUICK_REPLY: 'Quick reply',
  URL: 'Link',
  PHONE_NUMBER: 'Call',
  COPY_CODE: 'Copy code',
};

const SMALL_INPUT = {
  marginTop: 4,
  height: 36,
  width: '100%',
  borderRadius: 'var(--gl-r-md)',
  border: '1px solid var(--gl-line-strong)',
  background: 'var(--gl-surface)',
  padding: '0 10px',
  fontSize: 13,
  fontFamily: 'inherit',
  color: 'var(--gl-ink)',
  outline: 'none',
};

let counter = 0;

function nextKey() {
  counter += 1;

  return `button-${counter}`;
}

export function ButtonList({ buttons, onChange }) {
  function add(type) {
    onChange([...buttons, { key: nextKey(), type }]);
  }

  function patch(key, changes) {
    onChange(buttons.map((button) => (button.key === key ? { ...button, ...changes } : button)));
  }

  function remove(key) {
    onChange(buttons.filter((button) => button.key !== key));
  }

  const atTotal = buttons.length >= LIMITS.buttonsMax;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {buttons.length === 0 ? (
        <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--gl-ink-muted)' }}>
          No buttons. A message can end with up to {LIMITS.buttonsMax}, in any mix of the four kinds below.
        </p>
      ) : (
        <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 12 }}>
          {buttons.map((button, index) => (
            <li
              key={button.key}
              style={{
                borderRadius: 'var(--gl-r-lg)',
                border: '1px solid var(--gl-line)',
                background: 'var(--gl-surface)',
                padding: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <p
                  style={{
                    margin: 0,
                    fontSize: 11.5,
                    fontWeight: 600,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                    color: 'var(--gl-ink-muted)',
                  }}
                >
                  Button {index + 1} · {LABELS[button.type]}
                </p>
                <button
                  aria-label={`Remove button ${index + 1}`}
                  onClick={() => remove(button.key)}
                  type="button"
                  style={{
                    display: 'grid',
                    placeItems: 'center',
                    width: 28,
                    height: 28,
                    borderRadius: 'var(--gl-r-sm)',
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--gl-ink-muted)',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>

              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
                {button.type === 'COPY_CODE' ? (
                  <Field
                    hint="Up to 20 characters. WhatsApp labels the button “Copy code” itself."
                    id={`${button.key}-code`}
                    label="Code to copy"
                    max={LIMITS.copyCodeExampleMax}
                    mono
                    onChange={(value) => patch(button.key, { codeExample: value })}
                    placeholder="SAVE20"
                    value={button.codeExample ?? ''}
                  />
                ) : (
                  <Field
                    id={`${button.key}-text`}
                    label="Label"
                    max={LIMITS.buttonTextMax}
                    onChange={(value) => patch(button.key, { text: value })}
                    placeholder={
                      button.type === 'QUICK_REPLY'
                        ? 'Yes, please'
                        : button.type === 'URL'
                          ? 'View order'
                          : 'Call support'
                    }
                    value={button.text ?? ''}
                  />
                )}

                {button.type === 'URL' ? (
                  <>
                    <Field
                      id={`${button.key}-url`}
                      label="Address"
                      mono
                      onChange={(value) => patch(button.key, { url: value })}
                      placeholder="https://shop.example/orders/{{1}}"
                      value={button.url ?? ''}
                    />
                    <Field
                      hint="Meta checks a real address, so it needs the variable filled in."
                      id={`${button.key}-example`}
                      label="Example address"
                      mono
                      onChange={(value) => patch(button.key, { urlExample: value })}
                      placeholder="https://shop.example/orders/1041"
                      value={button.urlExample ?? ''}
                    />
                    <UrlNote url={button.url ?? ''} />
                  </>
                ) : null}

                {button.type === 'PHONE_NUMBER' ? (
                  <Field
                    hint="Digits with the country code, no spaces or dashes."
                    id={`${button.key}-phone`}
                    label="Number to dial"
                    mono
                    onChange={(value) => patch(button.key, { phoneNumber: value })}
                    placeholder="+14155550123"
                    value={button.phoneNumber ?? ''}
                  />
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}

      <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        {TYPES.map((entry) => {
          const Icon = entry.icon;
          const used = buttons.filter((button) => button.type === entry.type).length;
          const blocked = atTotal || used >= entry.cap;

          return (
            <button
              disabled={blocked}
              key={entry.type}
              onClick={() => add(entry.type)}
              type="button"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 10,
                borderRadius: 'var(--gl-r-md)',
                border: '1px dashed var(--gl-line-strong)',
                background: 'var(--gl-surface)',
                padding: '10px 12px',
                textAlign: 'left',
                fontFamily: 'inherit',
                cursor: blocked ? 'not-allowed' : 'pointer',
                opacity: blocked ? 0.55 : 1,
              }}
            >
              <span
                style={{
                  display: 'grid',
                  placeItems: 'center',
                  width: 28,
                  height: 28,
                  flexShrink: 0,
                  borderRadius: 'var(--gl-r-sm)',
                  background: 'var(--gl-surface-sunken)',
                  color: 'var(--gl-ink-muted)',
                }}
              >
                <Icon size={14} aria-hidden="true" />
              </span>
              <span style={{ minWidth: 0, flex: 1 }}>
                <span
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    color: 'var(--gl-ink)',
                  }}
                >
                  Add {entry.label.toLowerCase()}
                  <span
                    style={{
                      fontSize: 11.5,
                      fontWeight: 400,
                      fontVariantNumeric: 'tabular-nums',
                      color: 'var(--gl-ink-muted)',
                    }}
                  >
                    {used}/{entry.cap}
                  </span>
                </span>
                <span
                  style={{
                    marginTop: 2,
                    display: 'block',
                    fontSize: 11.5,
                    lineHeight: 1.4,
                    color: 'var(--gl-ink-muted)',
                  }}
                >
                  {entry.hint}
                </span>
              </span>
              <Plus
                size={16}
                aria-hidden="true"
                style={{ marginTop: 4, flexShrink: 0, color: 'var(--gl-ink-muted)' }}
              />
            </button>
          );
        })}
      </div>

      {atTotal ? (
        <p style={{ margin: 0, fontSize: 12.5, color: 'var(--gl-ink-muted)' }}>
          That is all {LIMITS.buttonsMax} buttons Meta allows on one template.
        </p>
      ) : null}
    </div>
  );
}

/** The one rule the URL field cannot express by a character count. */
function UrlNote({ url }) {
  const variables = variablesOf(url);

  if (variables.length === 0) return null;

  const wrong = variables.some((token) => token !== '1');
  const many = variables.length > 1;

  if (!wrong && !many) return null;

  return (
    <p
      style={{
        margin: 0,
        display: 'flex',
        alignItems: 'flex-start',
        gap: 6,
        fontSize: 12,
        lineHeight: 1.4,
        color: 'var(--gl-error)',
      }}
    >
      <TriangleAlert size={14} aria-hidden="true" style={{ marginTop: 1, flexShrink: 0 }} />
      A link button takes one variable, and it is {'{{1}}'}.
    </p>
  );
}

function Field({ id, label, value, onChange, placeholder, max, hint, mono }) {
  const over = max !== undefined && value.length > max;

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <label htmlFor={id} style={{ fontSize: 12.5, color: 'var(--gl-ink-muted)' }}>
          {label}
        </label>
        {max !== undefined ? (
          <span
            style={{
              fontSize: 11.5,
              fontVariantNumeric: 'tabular-nums',
              fontWeight: over ? 600 : 400,
              color: over ? 'var(--gl-error)' : 'var(--gl-ink-faint)',
            }}
          >
            {value.length}/{max}
          </span>
        ) : null}
      </div>
      <input
        aria-invalid={over ? true : undefined}
        autoCapitalize="off"
        autoComplete="off"
        id={id}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        spellCheck={false}
        type="text"
        value={value}
        style={{
          ...SMALL_INPUT,
          borderColor: over ? 'var(--gl-error)' : 'var(--gl-line-strong)',
          fontFamily: mono ? 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' : 'inherit',
        }}
      />
      {hint ? (
        <p style={{ margin: '4px 0 0', fontSize: 11.5, lineHeight: 1.4, color: 'var(--gl-ink-muted)' }}>{hint}</p>
      ) : null}
    </div>
  );
}
