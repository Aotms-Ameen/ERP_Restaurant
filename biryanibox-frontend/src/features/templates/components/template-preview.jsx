// A note budget, a body and a stack of buttons — the shape WhatsApp renders
// for a template, at phone scale.
//
// Variables are replaced with the examples the user typed, because a preview
// showing `{{1}}` is a preview of the form, not of the message. Anything still
// unfilled stays visible, which is the honest signal that a field is missing.
//
// The bubble itself lives in `./template-bubble` because the catalogue draws
// the same one: one component, so the two screens cannot disagree about what a
// template looks like.
import { ImageIcon } from 'lucide-react';

import { buttonLabel } from '../components-shape';
import { fillVariables } from '../format';
import { TemplateBubble } from './template-bubble';

export function TemplatePreview({ header, headerFormat, imageUrl, body, footer, buttons, examples }) {
  // `IMAGE` is the only header that arrives as a picture; every other piece of
  // chrome is the bubble's business, not this screen's.
  const image = headerFormat === 'IMAGE';

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 600, color: 'var(--gl-ink-strong)' }}>Preview</h2>
        <p style={{ margin: 0, fontSize: 12, color: 'var(--gl-ink-muted)' }}>Examples filled in</p>
      </div>

      <div style={{ marginTop: 12 }}>
        <TemplateBubble
          body={body.trim() ? fillVariables(body.trim(), examples) : ''}
          buttons={buttons.map(buttonLabel)}
          footer={footer.trim() ? fillVariables(footer.trim(), examples) : null}
          header={!image && header.trim() ? fillVariables(header.trim(), examples) : null}
          media={
            image ? (
              imageUrl ? (
                <img
                  alt="The template's header image"
                  src={imageUrl}
                  style={{
                    marginBottom: 4,
                    aspectRatio: '1.91 / 1',
                    width: '100%',
                    borderRadius: 6,
                    objectFit: 'cover',
                    display: 'block',
                  }}
                />
              ) : (
                <div
                  style={{
                    marginBottom: 4,
                    display: 'grid',
                    placeItems: 'center',
                    aspectRatio: '1.91 / 1',
                    borderRadius: 6,
                    background: '#d1d7db',
                  }}
                >
                  <ImageIcon size={20} aria-hidden="true" style={{ color: '#5b6b73' }} />
                </div>
              )
            ) : null
          }
        />
      </div>

      {buttons.length > 3 ? (
        <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
          More than three buttons: WhatsApp shows the first two and puts the rest behind “See all options”.
        </p>
      ) : null}

      <p style={{ margin: '10px 0 0', fontSize: 12, lineHeight: 1.55, color: 'var(--gl-ink-muted)' }}>
        The green bar and bubble are WhatsApp's own chrome, shown so the message is judged at the size it
        arrives.
      </p>
    </div>
  );
}
