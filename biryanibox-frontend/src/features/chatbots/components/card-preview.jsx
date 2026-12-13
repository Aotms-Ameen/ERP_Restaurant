// The card as the customer's phone will show it.
//
// A preview is the only way an owner can see the renderer's ladder without
// sending themselves a message: WhatsApp decides between buttons, a list and
// numbered text by how many options a card has, and this shows the same
// decision. The colours are WhatsApp's own, not the dashboard's — the point is
// to look like the app on the other end, not like this ERP.
import { MessageSquare } from 'lucide-react';

import { cardLabel, shapeNote, shownButtons, usesList, MAX_BUTTONS, MAX_LIST_ROWS } from '../model';

const WA = {
  canvas: '#e6dfd6',
  bubble: '#ffffff',
  ink: '#111b21',
  muted: '#667781',
  line: '#e9edef',
  buttonText: '#00a5f4',
};

const BubbleButton = ({ children }) => (
  <div
    style={{
      borderTop: `1px solid ${WA.line}`,
      padding: '9px 12px',
      textAlign: 'center',
      fontSize: 12.5,
      fontWeight: 600,
      color: WA.buttonText,
    }}
  >
    {children}
  </div>
);

export function CardPreview({ card }) {
  if (!card) {
    return (
      <div className="gl-panel" style={{ padding: 20, textAlign: 'center' }}>
        <MessageSquare size={22} style={{ color: 'var(--gl-ink-faint)', margin: '0 auto 8px' }} />
        <p className="gl-muted" style={{ fontSize: 12.5 }}>Pick a card to see what the customer receives.</p>
      </div>
    );
  }

  const buttons = shownButtons(card);
  const photo = card.imageUrls.find(Boolean);
  const files = card.files.length;
  const listShape = usesList(card);
  const numberedShape = buttons.length > MAX_LIST_ROWS;
  const bulletedShape = card.bulletChoices && buttons.length > MAX_BUTTONS;

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div style={{ minWidth: 0 }}>
          <span className="gl-eyebrow">Preview</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>{cardLabel(card)}</h4>
        </div>
      </div>

      {/* Messages that travel before the card itself. */}
      {(files > 0 || card.imageUrls.length > 1) && (
        <p className="gl-help" style={{ marginTop: 0 }}>
          First: {files > 0 ? `${files} file${files === 1 ? '' : 's'}` : ''}
          {files > 0 && card.imageUrls.length > 1 && ' · '}
          {card.imageUrls.length > 1 ? `${card.imageUrls.length} pictures` : ''}
        </p>
      )}

      <div style={{ background: WA.canvas, borderRadius: 'var(--gl-r-md)', padding: 14 }}>
        <div
          style={{
            background: WA.bubble,
            borderRadius: 10,
            overflow: 'hidden',
            maxWidth: 330,
            marginLeft: 'auto',
            boxShadow: '0 1px 1px rgba(11, 20, 26, 0.13)',
          }}
        >
          {photo && (
            <img
              src={photo}
              alt=""
              style={{ display: 'block', width: '100%', maxHeight: 180, objectFit: 'cover' }}
            />
          )}

          <div style={{ padding: '9px 12px 6px' }}>
            {card.title.trim() && (
              <p style={{ fontWeight: 700, fontSize: 13, color: WA.ink }}>{card.title}</p>
            )}
            {card.info.trim() && (
              <p style={{ fontSize: 12.5, color: WA.ink, whiteSpace: 'pre-wrap', marginTop: 4 }}>
                {card.info}
              </p>
            )}

            {bulletedShape && (
              <div style={{ marginTop: 6 }}>
                {buttons.map((button) => (
                  <p key={button.id} style={{ fontSize: 12.5, color: WA.ink }}>• {button.label}</p>
                ))}
              </div>
            )}

            {numberedShape && (
              <div style={{ marginTop: 6 }}>
                {buttons.map((button, index) => (
                  <p key={button.id} style={{ fontSize: 12.5, color: WA.ink }}>{index + 1}) {button.label}</p>
                ))}
                <p style={{ fontSize: 11.5, color: WA.muted, marginTop: 4 }}>Reply with a number.</p>
              </div>
            )}

            <p style={{ fontSize: 10.5, color: WA.muted, textAlign: 'right', marginTop: 6 }}>
              {files > 0 ? `${files} attachment${files === 1 ? '' : 's'} above · ` : ''}12:30 ✓✓
            </p>
          </div>

          {/* The menu itself: three reply buttons, or the list's opener. */}
          {!bulletedShape && !numberedShape && buttons.length > 0 && buttons.length <= MAX_BUTTONS && (
            <div>
              {buttons.map((button) => <BubbleButton key={button.id}>{button.label}</BubbleButton>)}
            </div>
          )}

          {listShape && (
            <BubbleButton>☰ {card.openLabel?.trim() || 'More Options'}</BubbleButton>
          )}
        </div>

        {listShape && (
          <p style={{ fontSize: 11, color: '#4a5b63', marginTop: 8, lineHeight: 1.5 }}>
            Behind the opener: {buttons.map((button) => button.label).join(' · ')}
          </p>
        )}
      </div>

      <p className="gl-help" style={{ marginTop: 10 }}>{shapeNote(card)}</p>
    </div>
  );
}
