// The cards, as a list.
//
// Order matters to the owner reading it, not to WhatsApp — a card is found by
// following a button — so the list is freely reorderable, and dragging is only
// a convenience on top of the buttons: a phone cannot drag, and a keyboard
// cannot either.
import { useState } from 'react';
import { ChevronDown, ChevronUp, GripVertical, Plus, Trash2 } from 'lucide-react';

import { cardLabel, shownButtons } from '../model';

export function CardsPanel({ flow, selectedId, onSelect, onAdd, onDelete, onMove }) {
  const [dragging, setDragging] = useState(null);

  const drop = (index) => {
    if (dragging === null || dragging === index) return;
    onMove(dragging, index);
    setDragging(null);
  };

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div>
          <span className="gl-eyebrow">The menu</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>Cards ({flow.cards.length})</h4>
        </div>
        <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={onAdd}>
          <Plus size={14} /> Add card
        </button>
      </div>

      {/* The order is the owner's reading order, not WhatsApp's: the entry card
          is found by its badge, wherever it sits. */}
      {flow.cards.length > 1 && (
        <p className="gl-help" style={{ marginTop: 0 }}>
          Drag a card to move it up or down, or use the arrows. The entry card is where the bot
          starts, wherever it sits.
        </p>
      )}

      {flow.cards.length === 0 ? (
        <p className="gl-help" style={{ margin: 0 }}>
          No cards yet. A card is one screen of the menu: a heading, a message and up to ten options.
        </p>
      ) : (
        <div className="gl-stack" style={{ gap: 6 }}>
          {flow.cards.map((card, index) => {
            const active = card.id === selectedId;
            const buttons = shownButtons(card);

            return (
              <div
                key={card.id}
                draggable
                onDragStart={() => setDragging(index)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => drop(index)}
                onDragEnd={() => setDragging(null)}
                onClick={() => onSelect(card.id)}
                className="gl-row"
                style={{
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 'var(--gl-r-md)',
                  border: `1px solid ${active ? 'var(--gl-accent)' : 'var(--gl-line)'}`,
                  background: active ? 'var(--gl-accent-soft)' : 'var(--gl-surface)',
                  cursor: 'pointer',
                  opacity: dragging === index ? 0.6 : 1,
                }}
              >
                <GripVertical size={14} style={{ color: 'var(--gl-ink-faint)', flexShrink: 0 }} />

                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: 13, color: 'var(--gl-ink-strong)' }}>
                      {cardLabel(card)}
                    </span>
                    {flow.rootCardId === card.id && <span className="gl-badge gl-badge--accent">Entry</span>}
                    {flow.returnCardId === card.id && <span className="gl-badge gl-badge--info">Returning</span>}
                  </div>
                  <p className="gl-muted" style={{ fontSize: 11, marginTop: 2 }}>
                    {buttons.length === 0
                      ? 'one text message'
                      : `${buttons.length} option${buttons.length === 1 ? '' : 's'}`}
                    {card.imageUrls.length > 0 ? ` · ${card.imageUrls.length} picture${card.imageUrls.length === 1 ? '' : 's'}` : ''}
                    {card.files.length > 0 ? ` · ${card.files.length} file${card.files.length === 1 ? '' : 's'}` : ''}
                  </p>
                </div>

                <div className="gl-row" style={{ gap: 2, flexShrink: 0 }} onClick={(event) => event.stopPropagation()}>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    disabled={index === 0}
                    onClick={() => onMove(index, index - 1)}
                    aria-label={`Move ${cardLabel(card)} up`}
                  >
                    <ChevronUp size={13} />
                  </button>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    disabled={index === flow.cards.length - 1}
                    onClick={() => onMove(index, index + 1)}
                    aria-label={`Move ${cardLabel(card)} down`}
                  >
                    <ChevronDown size={13} />
                  </button>
                  <button
                    type="button"
                    className="gl-btn gl-btn-ghost gl-btn-sm"
                    onClick={() => onDelete(card.id)}
                    aria-label={`Delete ${cardLabel(card)}`}
                  >
                    <Trash2 size={13} style={{ color: 'var(--gl-error)' }} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
