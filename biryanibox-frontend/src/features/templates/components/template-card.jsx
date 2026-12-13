// One template, as one card.
//
// The top half is the message at roughly the size it arrives: the same
// WhatsApp chrome the builder uses, shrunk to a card. Tokens stay visible as
// pills — a card is a catalogue entry, not a send — so the shape of the
// personalisation is visible at a glance. The body and footer are shown whole
// rather than clamped: the message is what a template is judged by, and a
// four-line preview hid the part someone had written for. The bottom half is
// the facts a card is judged by: name, review status, category, language,
// last change.
import { CircleAlert, FileText, ImageIcon, Video } from 'lucide-react';

import { buttonLabel, templateParts } from '../components-shape';
import {
  categoryLabel,
  STATUS_TONE_CLASS,
  STATUS_TONE_DOT,
  statusLabel,
  statusTone,
  updatedLabel,
} from '../format';
import { languageLabel } from '../languages';
import { TemplateImage } from './template-image';

const QUALITY = {
  GREEN: { label: 'High quality', color: 'var(--gl-success)' },
  YELLOW: { label: 'Medium quality', color: 'var(--gl-warning)' },
  RED: { label: 'Low quality', color: 'var(--gl-error)' },
};

const MEDIA_HEADERS = {
  IMAGE: { label: 'Image header', icon: ImageIcon },
  VIDEO: { label: 'Video header', icon: Video },
  DOCUMENT: { label: 'Document header', icon: FileText },
};

/** Splits body text on `{{tokens}}` so each one reads as a fill-in slot. */
const TOKEN = /(\{\{\s*[A-Za-z0-9_]+\s*\}\})/g;

export function TemplateCard({ row, onOpen }) {
  const parts = templateParts(row.components);
  // An image header can show the real sample; video and document headers keep
  // the icon, because a still frame of either would be a guess.
  const imageHeader = parts.headerKind === 'IMAGE';
  const media = parts.headerKind && !imageHeader ? MEDIA_HEADERS[parts.headerKind] : undefined;
  const MediaIcon = media ? media.icon : null;

  // WhatsApp collapses more than three buttons: two stay, the rest go behind
  // "See all options" — the same rule the full preview follows.
  const collapsed = parts.buttons.length > 3;
  const shown = collapsed ? parts.buttons.slice(0, 2) : parts.buttons;

  const tone = statusTone(row.status);
  const quality = row.qualityScore ? QUALITY[row.qualityScore.toUpperCase()] : undefined;

  return (
    <li
      style={{
        position: 'relative',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        borderRadius: 'var(--gl-r-lg)',
        border: '1px solid var(--gl-line)',
        background: 'var(--gl-surface)',
        boxShadow: 'var(--gl-shadow-1)',
      }}
    >
      {/* One overlay rather than a wrapper: the card is a list item, and a
          button around it would put an interactive element between `li` and
          `ul`. */}
      {onOpen ? (
        <button
          aria-label={`Open ${row.name}`}
          onClick={() => onOpen(row)}
          type="button"
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 10,
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            borderRadius: 'var(--gl-r-lg)',
          }}
        />
      ) : null}

      <div
        aria-label="Message preview"
        role="group"
        style={{
          display: 'flex',
          flex: 1,
          flexDirection: 'column',
          justifyContent: 'flex-start',
          gap: 6,
          background: '#efeae2',
          padding: '16px 12px 12px',
        }}
      >
        <div style={{ marginLeft: 'auto', width: '100%', maxWidth: '19rem', display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ borderRadius: 8, borderTopRightRadius: 0, background: '#ffffff', boxShadow: '0 1px 1px rgba(15,23,42,0.1)' }}>
            <div style={{ padding: '8px 10px' }}>
              {imageHeader ? (
                <TemplateImage
                  alt={`Sample image for ${row.name}`}
                  hasMedia={row.hasMedia}
                  style={{ marginBottom: 6, aspectRatio: '1.91 / 1', width: '100%', borderRadius: 6 }}
                  templateId={row.id}
                />
              ) : MediaIcon ? (
                <div
                  style={{
                    marginBottom: 6,
                    display: 'grid',
                    placeItems: 'center',
                    height: 64,
                    borderRadius: 6,
                    background: '#d1d7db',
                  }}
                >
                  <MediaIcon size={16} aria-hidden="true" style={{ color: '#5b6b73' }} />
                </div>
              ) : null}

              {parts.header ? (
                <p
                  style={{
                    margin: 0,
                    fontSize: 12.5,
                    lineHeight: 1.35,
                    fontWeight: 600,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'break-word',
                    color: '#111b21',
                  }}
                >
                  {parts.header}
                </p>
              ) : null}

              {parts.body ? (
                <p
                  style={{
                    margin: 0,
                    marginTop: parts.header || imageHeader || MediaIcon ? 4 : 0,
                    fontSize: 12.5,
                    lineHeight: 1.45,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'break-word',
                    color: '#111b21',
                  }}
                >
                  {withTokens(parts.body)}
                </p>
              ) : (
                <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.45, color: '#667781' }}>
                  No body text stored for this template.
                </p>
              )}

              {parts.footer ? (
                <p
                  style={{
                    margin: 0,
                    marginTop: 6,
                    fontSize: 10.5,
                    lineHeight: 1.35,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'break-word',
                    color: '#667781',
                  }}
                >
                  {parts.footer}
                </p>
              ) : null}

              <p
                style={{
                  margin: 0,
                  marginTop: 4,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 4,
                  fontSize: 9.5,
                  color: '#667781',
                }}
              >
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>now</span>
                <span style={{ color: '#53bdeb' }}>✓✓</span>
              </p>
            </div>
          </div>

          {shown.map((button, index) => (
            <div
              key={`${button.type}-${index}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 8,
                background: '#ffffff',
                padding: '6px 12px',
                textAlign: 'center',
                fontSize: 12,
                fontWeight: 500,
                color: '#00a5f4',
                boxShadow: '0 1px 1px rgba(15,23,42,0.1)',
              }}
            >
              {buttonLabel(button)}
            </div>
          ))}

          {collapsed ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: 8,
                background: '#ffffff',
                padding: '6px 12px',
                textAlign: 'center',
                fontSize: 12,
                fontWeight: 500,
                color: '#00a5f4',
                boxShadow: '0 1px 1px rgba(15,23,42,0.1)',
              }}
            >
              See all options
            </div>
          ) : null}
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          borderTop: '1px solid var(--gl-line)',
          padding: '12px 14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
          <p
            className="gl-mono"
            style={{
              margin: 0,
              minWidth: 0,
              flex: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              fontSize: 13,
              fontWeight: 500,
              color: 'var(--gl-ink-strong)',
            }}
          >
            {row.name}
          </p>
          <span
            className={STATUS_TONE_CLASS[tone]}
            style={{ flexShrink: 0, gap: 6, whiteSpace: 'nowrap', fontSize: 11.5, fontWeight: 500 }}
          >
            <span
              aria-hidden="true"
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: STATUS_TONE_DOT[tone],
                display: 'inline-block',
              }}
            />
            {statusLabel(row.status)}
          </span>
        </div>

        {row.rejectedReason ? (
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
            <CircleAlert size={14} aria-hidden="true" style={{ marginTop: 1, flexShrink: 0 }} />
            {row.rejectedReason}
          </p>
        ) : null}

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            columnGap: 8,
            rowGap: 4,
            fontSize: 11.5,
            color: 'var(--gl-ink-muted)',
          }}
        >
          <span
            style={{
              borderRadius: 'var(--gl-r-pill)',
              border: '1px solid var(--gl-line)',
              background: 'var(--gl-surface-subtle)',
              padding: '1px 8px',
            }}
          >
            {categoryLabel(row.category)}
          </span>
          <span
            style={{
              borderRadius: 'var(--gl-r-pill)',
              border: '1px solid var(--gl-line)',
              background: 'var(--gl-surface-subtle)',
              padding: '1px 8px',
            }}
          >
            {languageLabel(row.language)}
          </span>
          {quality ? (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <span
                aria-hidden="true"
                style={{ width: 6, height: 6, borderRadius: '50%', background: quality.color, display: 'inline-block' }}
              />
              {quality.label}
            </span>
          ) : null}
          <span style={{ marginLeft: 'auto', fontVariantNumeric: 'tabular-nums' }}>
            {updatedLabel(row.updatedAt)}
          </span>
        </div>
      </div>
    </li>
  );
}

/** Body text with each `{{token}}` drawn as a slot rather than literal braces. */
function withTokens(text) {
  return text.split(TOKEN).map((piece, index) =>
    index % 2 === 1 ? (
      <span
        key={index}
        style={{
          margin: '0 1px',
          borderRadius: 2,
          background: 'rgba(17,27,33,0.1)',
          padding: '0 4px',
          fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
          fontSize: 10.5,
          color: '#3b4a54',
        }}
      >
        {piece.replace(/[{}]/g, '').trim()}
      </span>
    ) : (
      <span key={index}>{piece}</span>
    ),
  );
}
