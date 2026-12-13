// One template, as one row of the catalogue.
//
// The row carries what identifies the template — its name, review state and the
// facts that place it — and nothing else. Its numbers live on its own screen,
// because a list of figures that Meta withholds half the time reads as a list
// of dashes. The whole row is the target; there is no button inside it to
// swallow a click.
import { ChevronRight, CircleAlert } from 'lucide-react';

import {
  categoryLabel,
  STATUS_TONE_CLASS,
  STATUS_TONE_DOT,
  statusLabel,
  statusTone,
  updatedLabel,
} from '../format';
import { languageLabel } from '../languages';

const QUALITY = {
  GREEN: { label: 'High quality', color: 'var(--gl-success)' },
  YELLOW: { label: 'Medium quality', color: 'var(--gl-warning)' },
  RED: { label: 'Low quality', color: 'var(--gl-error)' },
};

export function TemplateRow({ row, onOpen, last }) {
  const tone = statusTone(row.status);
  const quality = row.qualityScore ? QUALITY[row.qualityScore.toUpperCase()] : undefined;

  return (
    <li style={{ borderBottom: last ? 'none' : '1px solid var(--gl-line)' }}>
      <button
        onClick={() => onOpen?.(row)}
        type="button"
        style={{
          display: 'flex',
          width: '100%',
          alignItems: 'center',
          gap: 12,
          border: 'none',
          background: 'transparent',
          padding: '12px 16px',
          textAlign: 'left',
          fontFamily: 'inherit',
          cursor: onOpen ? 'pointer' : 'default',
        }}
      >
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span
              className="gl-mono"
              style={{
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
                fontSize: 13,
                fontWeight: 500,
                color: 'var(--gl-ink-strong)',
              }}
            >
              {row.name}
            </span>
            <span
              className={STATUS_TONE_CLASS[tone]}
              style={{ flexShrink: 0, gap: 6, whiteSpace: 'nowrap', fontSize: 11, fontWeight: 500 }}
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

          <div
            style={{
              marginTop: 2,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              columnGap: 8,
              rowGap: 2,
              fontSize: 11.5,
              color: 'var(--gl-ink-muted)',
            }}
          >
            <span>{categoryLabel(row.category)}</span>
            <Separator>
              <span>{languageLabel(row.language)}</span>
            </Separator>
            {quality ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <span
                  aria-hidden="true"
                  style={{ width: 6, height: 6, borderRadius: '50%', background: quality.color, display: 'inline-block' }}
                />
                {quality.label}
              </span>
            ) : null}
            <Separator>
              <span style={{ fontVariantNumeric: 'tabular-nums' }}>Updated {updatedLabel(row.updatedAt)}</span>
            </Separator>
          </div>

          {row.rejectedReason ? (
            <p
              style={{
                margin: '4px 0 0',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 6,
                fontSize: 11.5,
                lineHeight: 1.4,
                color: 'var(--gl-error)',
              }}
            >
              <CircleAlert size={14} aria-hidden="true" style={{ marginTop: 1, flexShrink: 0 }} />
              {row.rejectedReason}
            </p>
          ) : null}
        </div>

        <ChevronRight size={16} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--gl-ink-faint)' }} />
      </button>
    </li>
  );
}

/**
 * A middot bound to the item that follows it, so a wrapped line never ends on
 * a separator with nothing after it. The quality score needs no separator: its
 * coloured dot divides it from whatever precedes.
 */
function Separator({ children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
      <span aria-hidden="true" style={{ color: 'var(--gl-ink-faint)' }}>
        ·
      </span>
      {children}
    </span>
  );
}
