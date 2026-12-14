// A template as WhatsApp draws it: the app bar, the chat wallpaper, the
// outbound bubble and its buttons.
//
// One component for both screens — the builder's live preview and the detail
// screen — so the two cannot drift into two different bubbles. Every string
// arrives already filled, because the callers resolve variables from different
// maps: examples in the builder, stored samples in the catalogue.
//
// Nothing here caps its own height. A body of ten lines and four buttons is
// meant to be read in full; the surface that owns the height scrolls.

const S = {
  wrap: {
    width: '100%',
    overflow: 'hidden',
    borderRadius: 'var(--gl-r-lg)',
    border: '1px solid var(--gl-line)',
    boxShadow: 'var(--gl-shadow-1)',
    background: '#ffffff',
  },
  bar: {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    background: '#008069',
    padding: '9px 12px',
    color: '#ffffff',
  },
  back: { fontSize: 18, lineHeight: 1 },
  avatar: {
    width: 28,
    height: 28,
    borderRadius: '50%',
    background: 'rgba(255,255,255,0.25)',
    display: 'grid',
    placeItems: 'center',
    fontSize: 11,
    fontWeight: 700,
    flexShrink: 0,
  },
  name: { fontSize: 13, fontWeight: 600, margin: 0, lineHeight: 1.25 },
  online: { fontSize: 10.5, color: 'rgba(255,255,255,0.75)', margin: 0, lineHeight: 1.3 },
  menu: { fontSize: 16, lineHeight: 1 },
  wallpaper: {
    display: 'flex',
    flexDirection: 'column',
    gap: 8,
    background: '#efeae2',
    padding: '20px 12px',
  },
  day: {
    margin: '0 auto',
    width: 'fit-content',
    borderRadius: 6,
    background: 'rgba(255,255,255,0.85)',
    padding: '4px 8px',
    fontSize: 10.5,
    color: '#667781',
    boxShadow: '0 1px 1px rgba(15,23,42,0.08)',
  },
  empty: {
    borderRadius: 8,
    background: '#ffffff',
    padding: '10px 12px',
    fontSize: 13,
    lineHeight: 1.5,
    color: '#667781',
    boxShadow: '0 1px 1px rgba(15,23,42,0.08)',
  },
  bubble: {
    marginLeft: 'auto',
    maxWidth: '92%',
    minWidth: 0,
    overflow: 'hidden',
    borderRadius: 8,
    borderTopRightRadius: 0,
    background: '#ffffff',
    padding: '8px 10px',
    boxShadow: '0 1px 1px rgba(15,23,42,0.08)',
  },
  header: {
    margin: 0,
    fontSize: 13.5,
    lineHeight: 1.35,
    fontWeight: 700,
    color: '#111b21',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  },
  body: {
    margin: 0,
    fontSize: 13.5,
    lineHeight: 1.45,
    color: '#111b21',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  },
  footer: {
    margin: '6px 0 0',
    fontSize: 11.5,
    lineHeight: 1.35,
    color: '#667781',
    whiteSpace: 'pre-wrap',
    overflowWrap: 'break-word',
  },
  meta: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
    margin: '4px 0 0',
    fontSize: 10,
    color: '#667781',
  },
  ticks: { color: '#53bdeb', fontSize: 10 },
  choices: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: 6,
    margin: '4px -10px -8px',
    padding: 8,
    borderTop: '1px solid rgba(0,0,0,0.1)',
  },
  choice: {
    flexGrow: 1,
    flexBasis: 'calc(50% - 3px)',
    minWidth: 0,
    borderRadius: 999,
    border: '1px solid rgba(17,27,33,0.45)',
    padding: '6px 10px',
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 1.25,
    overflowWrap: 'break-word',
    color: '#111b21',
  },
  seeAll: {
    width: '100%',
    borderRadius: 999,
    border: '1px solid rgba(17,27,33,0.45)',
    padding: '6px 10px',
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 1.25,
    fontWeight: 500,
    color: '#111b21',
  },
};

export function TemplateBubble({
  header,
  media,
  body,
  footer,
  buttons,
  empty = 'Your message appears here as you type.',
}) {
  // WhatsApp collapses more than three buttons: two stay visible and the rest
  // move behind "See all options".
  const collapsed = buttons.length > 3;
  const shown = collapsed ? buttons.slice(0, 2) : buttons;
  const nothing = !header && !media && !body.trim() && !footer && buttons.length === 0;

  return (
    <div style={S.wrap}>
      {/* WhatsApp's own chrome, drawn with hard-coded app colours rather than
          role tokens on purpose: this bar has to look the same everywhere. */}
      <div style={S.bar}>
        <span aria-hidden="true" style={S.back}>‹</span>
        <span aria-hidden="true" style={S.avatar}>B</span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <p style={S.name}>Your business</p>
          <p style={S.online}>online</p>
        </div>
        <span aria-hidden="true" style={S.menu}>⋮</span>
      </div>

      <div style={S.wallpaper}>
        <p style={S.day}>Today</p>

        {nothing ? (
          <p style={S.empty}>{empty}</p>
        ) : (
          // Hugs the sender's edge with a squarer top-right corner, the way an
          // outbound bubble sits in the app.
          <div style={S.bubble}>
            {media}

            {header ? <p style={S.header}>{header}</p> : null}

            {body.trim() ? (
              <p style={{ ...S.body, marginTop: header || media ? 4 : 0 }}>{body}</p>
            ) : null}

            {footer ? <p style={S.footer}>{footer}</p> : null}

            <p style={S.meta}>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>now</span>
              <span aria-hidden="true" style={S.ticks}>✓✓</span>
            </p>

            {/* The choices belong to the message, so they are drawn inside its
                bubble — the same shape the chatbot card uses, with the
                negative margins cancelling the bubble's padding so the divider
                reaches its edges. */}
            {shown.length > 0 ? (
              <div style={S.choices}>
                {shown.map((label, index) => (
                  <div style={S.choice} key={`${label}-${index}`}>
                    {label}
                  </div>
                ))}

                {collapsed ? <div style={S.seeAll}>See all options</div> : null}
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
