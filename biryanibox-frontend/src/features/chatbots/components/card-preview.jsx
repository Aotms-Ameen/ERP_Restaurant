// The card as the customer's phone will show it.
//
// A preview is the only way an owner can see the renderer's ladder without
// sending themselves a message: WhatsApp decides between buttons, a list and
// numbered text by how many options a card has, and this shows the same
// decision. The chrome — the green app bar, the wallpaper, the outbound bubble
// with its blue ticks — is WhatsApp's own, not the dashboard's: the point is to
// look like the app on the other end, not like this ERP.
//
// `TextBubble` and `CardBubble` carry no phone frame of their own, so the
// conversation tester beside this screen draws the same messages when an owner
// types as a customer instead of reading a static card.
import { ChevronLeft, FileText, Film, MessageSquare, MoreVertical } from 'lucide-react';

import { cardLabel, shapeNote, shownButtons, usesList, MAX_BUTTONS, MAX_LIST_ROWS } from '../model';

// Hard-coded on purpose: these are the colours of the app the customer holds,
// and the dashboard's own theme paints around them.
const WA = {
  bar: '#008069',
  canvas: '#efeae2',
  bubble: '#ffffff',
  ink: '#111b21',
  muted: '#667781',
  tick: '#53bdeb',
  outline: 'rgba(17,27,33,0.45)',
  line: 'rgba(17,27,33,0.10)',
  dateChip: 'rgba(255,255,255,0.9)',
  mine: '#d9fdd3',
};

/** An outbound bubble: white, right-aligned, with WhatsApp's cut corner. */
const BUBBLE = {
  marginLeft: 'auto',
  maxWidth: 300,
  minWidth: 0,
  overflow: 'hidden',
  background: WA.bubble,
  borderRadius: '10px 2px 10px 10px',
  boxShadow: '0 1px 1px rgba(11,20,26,0.13)',
};

/**
 * Which side a bubble sits on.
 *
 * A business message is outbound from the customer's phone (right, white). What
 * the customer asked is their own message, so it is green and left of nothing —
 * the tester passes `in` for both, because there the owner is the customer.
 */
const align = (side) => (side === 'in'
  ? {
    ...BUBBLE,
    marginLeft: 0,
    marginRight: 'auto',
    background: WA.bubble,
    borderRadius: '2px 10px 10px 10px',
  }
  : BUBBLE);

const pill = (extra) => ({
  minWidth: 0,
  borderRadius: 999,
  border: `1px solid ${WA.outline}`,
  padding: '5px 8px',
  textAlign: 'center',
  fontSize: 12,
  lineHeight: 1.25,
  color: WA.ink,
  wordBreak: 'break-word',
  ...extra,
});

/** A pill that can be tapped in the tester; drawn-only in the static preview. */
const tappable = {
  background: 'transparent',
  font: 'inherit',
  cursor: 'pointer',
};

/** The time and the ticks every WhatsApp message carries. */
function Stamp() {
  return (
    <p style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 3, margin: '4px 0 0', fontSize: 10, color: WA.muted }}>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>now</span>
      <span aria-hidden="true" style={{ color: WA.tick, letterSpacing: '-1px' }}>✓✓</span>
    </p>
  );
}

/** One file as WhatsApp draws it: its own bubble, with its name and kind. */
function FileBubble({ file, side = 'out' }) {
  const Icon = file.kind === 'video' ? Film : FileText;

  return (
    <div style={{ ...align(side), display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px' }}>
      <span
        aria-hidden="true"
        style={{
          display: 'grid', placeItems: 'center', width: 30, height: 30, flexShrink: 0,
          borderRadius: 6, background: 'rgba(17,27,33,0.05)',
        }}
      >
        <Icon size={15} style={{ color: '#54656f' }} />
      </span>
      <span style={{ minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 12.5, fontWeight: 600, color: WA.ink, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {file.name.trim() || 'File'}
        </span>
        <span style={{ display: 'block', fontSize: 10.5, color: WA.muted }}>
          {file.kind === 'video' ? 'Video' : 'Document'}
        </span>
      </span>
    </div>
  );
}

/** One plain text message, as either side sends it. */
export function TextBubble({ text, side = 'out', mine = false }) {
  return (
    <div style={{ ...align(side), ...(mine ? { background: WA.mine, borderRadius: '10px 2px 10px 10px' } : null), padding: '7px 9px 6px' }}>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.45, color: WA.ink, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
        {text}
      </p>
      <Stamp />
    </div>
  );
}

/**
 * One card, as WhatsApp sends it: the same ladder the renderer walks.
 *
 * `onTap` turns the options into taps for the tester — reply pills, list rows,
 * and the numbered text's numbers are matched by the tester's input instead.
 */
export function CardBubble({ card, side = 'out', onTap }) {
  const buttons = shownButtons(card);
  const pictures = card.imageUrls.filter(Boolean);
  const photo = pictures[0] || '';
  const listShape = usesList(card);
  const numberedShape = buttons.length > MAX_LIST_ROWS;
  const bulletedShape = Boolean(card.bulletChoices) && buttons.length > MAX_BUTTONS;
  const replyButtons = !bulletedShape && !numberedShape && buttons.length > 0 && buttons.length <= MAX_BUTTONS;
  const title = card.title.trim();
  const info = card.info.trim();
  const nothing = !title && !info && buttons.length === 0 && !photo && card.files.length === 0;
  const Option = onTap ? 'button' : 'div';
  const tapProps = (button) => (onTap
    ? { type: 'button', onClick: () => onTap(button) }
    : {});

  if (nothing) {
    return (
      <div style={{ ...align(side), padding: '8px 10px' }}>
        <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5, color: WA.muted }}>
          Your card appears here as you type.
        </p>
      </div>
    );
  }

  // Eleven or more options fall back to plain text; the numbers are the
  // routing key, so they are drawn as the customer reads them.
  if (numberedShape) {
    return (
      <TextBubble
        side={side}
        text={[
          info,
          buttons.map((button, at) => `${at + 1}) ${button.label}`).join('\n'),
          'Reply with a number.',
        ].filter((part) => part.trim().length > 0).join('\n\n')}
      />
    );
  }

  return (
    <>
      {/* One message, one card: the picture is the header inside the bubble,
          and the choices sit at its foot as outlined pills — exactly how
          WhatsApp draws an interactive message. */}
      <div style={align(side)}>
        {photo ? (
          <div style={{ position: 'relative' }}>
            <img src={photo} alt="" style={{ display: 'block', width: '100%', maxHeight: 180, objectFit: 'cover' }} />
            {pictures.length > 1 ? (
              // WhatsApp has no album: the rest arrive as their own messages,
              // so the count is what says so.
              <span
                style={{
                  position: 'absolute', right: 6, bottom: 6, padding: '1px 6px', borderRadius: 999,
                  background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: 10, fontWeight: 600,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                +{pictures.length - 1}
              </span>
            ) : null}
          </div>
        ) : null}

        <div style={{ padding: '7px 9px 6px' }}>
          {title ? (
            <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.3, color: WA.ink, wordBreak: 'break-word' }}>{title}</p>
          ) : null}

          {/* Meta rejects a blank body, so a card with no information is sent
              with its title as the body — which is what this shows. */}
          <p
            style={{
              margin: title ? '3px 0 0' : 0, fontSize: 13, lineHeight: 1.45,
              color: WA.ink, whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            }}
          >
            {info || title || 'Menu'}
          </p>

          {bulletedShape ? (
            <div style={{ marginTop: 6 }}>
              {buttons.map((button) => (
                <p key={button.id} style={{ margin: 0, fontSize: 12.5, lineHeight: 1.4, color: WA.ink }}>• {button.label}</p>
              ))}
            </div>
          ) : null}

          <Stamp />
        </div>

        {replyButtons ? (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, padding: 6, borderTop: `1px solid ${WA.line}` }}>
            {buttons.map((button) => (
              <Option key={button.id} {...tapProps(button)} style={pill({ flex: '1 1 calc(50% - 5px)', ...(onTap ? tappable : null) })}>
                {button.label}
              </Option>
            ))}
          </div>
        ) : null}

        {listShape ? (
          <div style={{ padding: 6, borderTop: `1px solid ${WA.line}` }}>
            <div style={pill()}>{card.openLabel?.trim() || 'More Options'}</div>
            {/* In the tester the rows are opened for tapping: a tester cannot
                press a native WhatsApp list sheet, and a card with four options
                would otherwise be a dead end. */}
            {onTap ? (
              <div style={{ display: 'grid', gap: 4, marginTop: 4 }}>
                {buttons.map((button) => (
                  <button
                    key={button.id}
                    type="button"
                    onClick={() => onTap(button)}
                    style={pill({ textAlign: 'left', borderRadius: 8, ...tappable, background: '#f1f6ee' })}
                  >
                    {button.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {listShape ? (
        <p style={{ margin: '2px 4px 0', fontSize: 10.5, lineHeight: 1.5, color: '#4a5b63' }}>
          Behind the opener: {buttons.map((button) => button.label).join(' · ')}
        </p>
      ) : null}
    </>
  );
}

export function CardPreview({ card, businessName = 'Biryani Box', greeting }) {
  const opener = typeof greeting === 'string' ? greeting.trim() : '';

  if (!card) {
    return (
      <div className="gl-panel" style={{ padding: 20, textAlign: 'center' }}>
        <MessageSquare size={22} style={{ color: 'var(--gl-ink-faint)', margin: '0 auto 8px' }} />
        <p className="gl-muted" style={{ fontSize: 12.5 }}>Pick a card to see what the customer receives.</p>
      </div>
    );
  }

  const initial = businessName.trim().charAt(0).toUpperCase() || 'B';

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div style={{ minWidth: 0 }}>
          <span className="gl-eyebrow">Preview</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>{cardLabel(card)}</h4>
        </div>
      </div>

      <div style={{ overflow: 'hidden', borderRadius: 20, border: '1px solid var(--gl-line)', boxShadow: '0 12px 28px rgba(11,20,26,0.14)' }}>
        {/* The app bar: who is messaging, and that they are online. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', background: WA.bar, color: '#fff' }}>
          <ChevronLeft aria-hidden="true" size={16} strokeWidth={2.4} style={{ flexShrink: 0 }} />
          <span
            aria-hidden="true"
            style={{
              display: 'grid', placeItems: 'center', width: 26, height: 26, flexShrink: 0,
              borderRadius: '50%', background: 'rgba(255,255,255,0.25)', fontSize: 11, fontWeight: 600,
            }}
          >
            {initial}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {businessName}
            </p>
            <p style={{ margin: 0, fontSize: 10.5, color: 'rgba(255,255,255,0.75)' }}>online</p>
          </div>
          <MoreVertical aria-hidden="true" size={15} strokeWidth={2.4} style={{ flexShrink: 0 }} />
        </div>

        {/* The wallpaper, and the conversation inside it. */}
        <div style={{ display: 'grid', gap: 7, padding: '12px 10px 16px', background: WA.canvas, maxHeight: 430, overflowY: 'auto' }}>
          <p
            style={{
              width: 'fit-content', margin: '0 auto', padding: '3px 8px', borderRadius: 6,
              background: WA.dateChip, fontSize: 10.5, color: WA.muted, boxShadow: '0 1px 1px rgba(11,20,26,0.08)',
            }}
          >
            Today
          </p>

          {/* The greeting leaves as its own text message, before the card. */}
          {opener ? <TextBubble text={opener} /> : null}

          {/* Files leave as their own messages, before the card. */}
          {card.files.map((file) => <FileBubble file={file} key={file.url} />)}

          <CardBubble card={card} />
        </div>
      </div>

      <p className="gl-help" style={{ marginTop: 10 }}>{shapeNote(card)}</p>
    </div>
  );
}

/** Everything the phone frame needs to draw a card as a customer meets it. */
export { WA, FileBubble };
