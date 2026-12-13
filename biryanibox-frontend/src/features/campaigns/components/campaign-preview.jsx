import { ImageIcon } from 'lucide-react';

import { fillTemplate } from '../../templates/components-shape';

/**
 * What one recipient will read.
 *
 * Static bindings show their text. Contact bindings show the sample the form
 * has (a real name and number from the audience) or, when it has none, the
 * fallback the sender would use — never a `{{token}}`, which would be a
 * preview of the form instead of the message.
 *
 * The whole message is ONE bubble: the picture, the words, the footer and the
 * buttons, exactly as WhatsApp draws a template. The buttons are not separate
 * cards underneath — they sit inside the bubble behind a divider, because that
 * is the only way to see whether a long button label wraps under a long body.
 *
 * The frame is phone-narrow on purpose. A bubble stretched across a form panel
 * shows line breaks the customer will never see, which is the one thing this
 * preview exists to get right.
 */
const FRAME_WIDTH = 320;

export function CampaignPreview({ shape, bindings, buttonUrls, sample }) {
  const values = previewValues(shape, bindings, sample);
  const header = shape.header ? fillTemplate(shape.header, values).trim() : '';
  const body = fillTemplate(shape.body, values).trim();
  const footer = shape.footer ? fillTemplate(shape.footer, values).trim() : '';
  const imageHeader = String(shape.headerFormat || '').toUpperCase() === 'IMAGE';

  // A URL button with a variable sends the whole address the campaign stored;
  // only a fixed one is known from the template alone.
  const buttons = shape.urlButtons.map((button) => ({
    ...button,
    label: button.text ?? 'Open link',
    address: buttonUrls[String(button.index)]?.trim() || fillTemplate(button.url, values),
  }));

  return (
    <div style={{ maxWidth: FRAME_WIDTH }}>
      <div
        style={{
          borderRadius: 'var(--gl-r-lg)',
          border: '1px solid var(--gl-line)',
          background: 'var(--gl-surface-sunken)',
          padding: 10,
        }}
      >
        <div
          style={{
            marginLeft: 'auto',
            maxWidth: '100%',
            overflow: 'hidden',
            borderRadius: 'var(--gl-r-md)',
            borderTopRightRadius: 4,
            background: 'var(--gl-surface)',
            boxShadow: 'var(--gl-shadow-1)',
          }}
        >
          {imageHeader ? (
            <div
              style={{
                display: 'grid',
                placeItems: 'center',
                gap: 4,
                aspectRatio: '1.91 / 1',
                background: 'var(--gl-surface-sunken)',
                borderBottom: '1px solid var(--gl-line)',
                color: 'var(--gl-ink-faint)',
              }}
            >
              <ImageIcon size={18} />
              <span style={{ fontSize: 10 }}>Image header</span>
            </div>
          ) : null}

          <div style={{ padding: '8px 12px', display: 'flex', flexDirection: 'column', gap: 4 }}>
            {header ? (
              <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.35, fontWeight: 700, whiteSpace: 'pre-wrap', color: 'var(--gl-ink-strong)' }}>
                {header}
              </p>
            ) : null}

            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.45, whiteSpace: 'pre-wrap', color: 'var(--gl-ink)' }}>
              {body}
            </p>

            {footer ? (
              <p style={{ margin: 0, fontSize: 11.5, lineHeight: 1.35, whiteSpace: 'pre-wrap', color: 'var(--gl-ink-muted)' }}>
                {footer}
              </p>
            ) : null}

            <p style={{ margin: 0, paddingTop: 2, textAlign: 'right', fontSize: 10, color: 'var(--gl-ink-faint)' }}>
              now
            </p>
          </div>

          {/* The buttons belong to the message, so they are drawn inside its
              bubble behind a divider — the negative margins cancel the padding
              so the line reaches both edges, the way WhatsApp draws it. */}
          {buttons.length > 0 ? (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                margin: '0 -1px -1px',
                padding: 8,
                borderTop: '1px solid var(--gl-line)',
              }}
            >
              {buttons.map((button) => (
                <div
                  key={`${button.index}-${button.url}`}
                  style={{
                    minWidth: 0,
                    borderRadius: 999,
                    border: '1px solid var(--gl-accent-line)',
                    padding: '6px 10px',
                    textAlign: 'center',
                    fontSize: 12.5,
                    fontWeight: 600,
                    lineHeight: 1.25,
                    color: 'var(--gl-accent)',
                  }}
                >
                  <span style={{ display: 'block', overflowWrap: 'break-word' }}>{button.label}</span>
                  <span
                    style={{
                      display: 'block',
                      marginTop: 1,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      fontSize: 10,
                      fontWeight: 500,
                      color: 'var(--gl-ink-muted)',
                    }}
                    title={button.address}
                  >
                    {button.address}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <p style={{ margin: '8px 0 0', fontSize: 11.5, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
        {sample
          ? `Shown with a real recipient: ${nameOf(sample)} · ${sample.waId}`
          : 'The name and number are examples until the audience is chosen.'}
      </p>
    </div>
  );
}

/** The values a send would use, for a recipient we can only sample. */
function previewValues(shape, bindings, sample) {
  const values = {};

  for (const token of shape.tokens) {
    const binding = bindings[token];

    if (!binding) continue;

    if (binding.kind === 'static') {
      values[token] = binding.value;
    } else if (binding.field === 'name') {
      values[token] = sample?.name ?? binding.fallback ?? '';
    } else {
      values[token] = sample?.waId ?? '919876543210';
    }
  }

  return values;
}

function nameOf(sample) {
  return sample.name?.trim() || 'No saved name';
}
