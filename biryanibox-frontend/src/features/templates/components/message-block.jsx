// One template message, drawn as the single block a customer receives: the
// media header, the words, the footer, the time, and the buttons inside the
// same bubble behind a divider.
//
// The buttons are never separate cards underneath — that is how WhatsApp draws
// a template, and it is the only way to see whether a long label wraps under a
// long body before the message is sent.
//
// Two screens draw it, the campaign preview and the inbox's template picker, so
// it lives here instead of twice. It stays small on purpose: a bubble stretched
// across a form panel shows line breaks the customer will never see, which is
// the one thing a preview exists to get right.
import { FileText, ImageIcon, Video } from 'lucide-react';

const PLATE = {
  display: 'grid',
  placeItems: 'center',
  gap: 3,
  // A fixed, short plate rather than the 1.91:1 a real header keeps: this is a
  // reminder that an image travels with the message, and at phone width the
  // true ratio would push the words and the buttons out of sight.
  height: 86,
  background: 'var(--gl-surface-sunken)',
  borderBottom: '1px solid var(--gl-line)',
  color: 'var(--gl-ink-muted)',
  fontSize: 9.5,
};

const PLATE_LABEL = { IMAGE: 'Image header', VIDEO: 'Video header', DOCUMENT: 'Document header' };

export function MessageBlock({
  header = '',
  body = '',
  footer = '',
  mediaKind = '',
  buttons = [],
  width = 300,
}) {
  const kind = String(mediaKind || '').toUpperCase();
  const Plate = kind === 'VIDEO' ? Video : kind === 'DOCUMENT' ? FileText : ImageIcon;

  const choices = (Array.isArray(buttons) ? buttons : [])
    .map((button) => (typeof button === 'string' ? { label: button } : button))
    .filter((button) => button && button.label);

  return (
    <div style={{ width: '100%', maxWidth: width }}>
      {/* The sunken rail stands in for the chat wallpaper, so the bubble reads
          as a message on a phone rather than a card on a form. */}
      <div
        style={{
          borderRadius: 'var(--gl-r-md)',
          border: '1px solid var(--gl-line)',
          background: 'var(--gl-surface-sunken)',
          padding: 6,
        }}
      >
        <div
          style={{
            marginLeft: 'auto',
            maxWidth: '100%',
            overflow: 'hidden',
            borderRadius: 'var(--gl-r-sm, 8px)',
            borderTopRightRadius: 3,
            background: 'var(--gl-surface)',
            boxShadow: 'var(--gl-shadow-1)',
          }}
        >
          {kind ? (
            <div style={PLATE}>
              <Plate size={14} aria-hidden="true" />
              <span>{PLATE_LABEL[kind] || 'Media header'}</span>
            </div>
          ) : null}

          <div style={{ padding: '7px 9px', display: 'flex', flexDirection: 'column', gap: 3 }}>
            {header ? (
              <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.35, fontWeight: 700, whiteSpace: 'pre-wrap', color: 'var(--gl-ink-strong)' }}>
                {header}
              </p>
            ) : null}

            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, whiteSpace: 'pre-wrap', color: 'var(--gl-ink)' }}>
              {body}
            </p>

            {footer ? (
              <p style={{ margin: 0, fontSize: 10.5, lineHeight: 1.35, whiteSpace: 'pre-wrap', color: 'var(--gl-ink-muted)' }}>
                {footer}
              </p>
            ) : null}

            <p style={{ margin: 0, paddingTop: 1, textAlign: 'right', fontSize: 9.5, color: 'var(--gl-ink-faint)' }}>
              now
            </p>
          </div>

          {/* Negative margins cancel the bubble's padding so the divider reaches
              both edges, the way WhatsApp draws it. */}
          {choices.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                margin: '0 -1px -1px',
                padding: 6,
                borderTop: '1px solid var(--gl-line)',
              }}
            >
              {choices.map((button, index) => (
                <div
                  key={`${button.label}-${index}`}
                  style={{
                    minWidth: 0,
                    borderRadius: 999,
                    border: '1px solid var(--gl-accent-line)',
                    padding: '5px 8px',
                    textAlign: 'center',
                    fontSize: 11.5,
                    fontWeight: 600,
                    lineHeight: 1.25,
                    color: 'var(--gl-accent)',
                  }}
                >
                  <span style={{ display: 'block', overflowWrap: 'break-word' }}>{button.label}</span>
                  {button.detail ? (
                    <span
                      title={button.detail}
                      style={{
                        display: 'block',
                        marginTop: 1,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        fontSize: 9.5,
                        fontWeight: 500,
                        color: 'var(--gl-ink-muted)',
                      }}
                    >
                      {button.detail}
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
