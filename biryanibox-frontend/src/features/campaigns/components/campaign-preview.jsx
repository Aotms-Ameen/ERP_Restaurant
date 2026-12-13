import { fillTemplate } from '../../templates/components-shape';

/**
 * What one recipient will read.
 *
 * Static bindings show their text. Contact bindings show the sample the form
 * has (a real name and number from the audience) or, when it has none, the
 * fallback the sender would use — never a `{{token}}`, which would be a
 * preview of the form instead of the message.
 *
 * There is no phone chrome here: the Templates module already owns that
 * mockup, and this one is judged for its words and its buttons.
 */
export function CampaignPreview({ shape, bindings, buttonUrls, sample }) {
  const values = previewValues(shape, bindings, sample);
  const header = shape.header ? fillTemplate(shape.header, values).trim() : '';
  const body = fillTemplate(shape.body, values).trim();
  const footer = shape.footer ? fillTemplate(shape.footer, values).trim() : '';

  return (
    <div
      style={{
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface-sunken)',
        padding: 12,
      }}
    >
      <div
        style={{
          marginLeft: 'auto',
          maxWidth: '92%',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          borderRadius: 'var(--gl-r-md)',
          borderTopRightRadius: 4,
          background: 'var(--gl-surface)',
          padding: '8px 12px',
          boxShadow: 'var(--gl-shadow-1)',
        }}
      >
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

      {shape.urlButtons.map((button) => {
        // A URL button with a variable sends the whole address the campaign
        // stored; only a fixed one is known from the template alone.
        const address = buttonUrls[String(button.index)]?.trim() || fillTemplate(button.url, values);

        return (
          <div
            key={`${button.index}-${button.url}`}
            style={{
              marginTop: 8,
              marginLeft: 'auto',
              maxWidth: '92%',
              borderRadius: 'var(--gl-r-md)',
              background: 'var(--gl-surface)',
              padding: '8px 12px',
              boxShadow: 'var(--gl-shadow-1)',
            }}
          >
            <p style={{ margin: 0, textAlign: 'center', fontSize: 13, fontWeight: 600, color: 'var(--gl-accent)' }}>
              {button.text ?? 'Open link'}
            </p>
            <p
              style={{
                margin: '2px 0 0',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                textAlign: 'center',
                fontSize: 10.5,
                color: 'var(--gl-ink-muted)',
              }}
            >
              {address}
            </p>
          </div>
        );
      })}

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
