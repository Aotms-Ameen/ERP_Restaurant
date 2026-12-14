// One card, as its owner writes it.
//
// The fields follow the order the customer reads them: heading, pictures, files,
// information, then what can be tapped. The ladder that decides how those
// choices are sent is not shown here — the preview beside this panel says it,
// because an owner adding a fourth option needs to see the buttons turn into a
// list, not read a rule.
import { Plus, Trash2 } from 'lucide-react';

import { Field, INPUT, SELECT, TEXTAREA, Toggle } from '../../../components/whatsapp/ui';
import {
  MAX_BODY_CHARS, MAX_BUTTONS, MAX_CARD_FILES, MAX_CARD_IMAGES, MAX_TAP_CARDS, BUTTON_TITLE,
  actionSummary, cardLabel, newButton, shownButtons, usesList,
} from '../model';
import { MediaField } from './media-field';

const BUTTON_KINDS = [
  { value: 'card', label: 'Open another card' },
  { value: 'cards', label: 'Send several cards' },
  { value: 'link', label: 'Open a link' },
  { value: 'text', label: 'Reply with text' },
  { value: 'handoff', label: 'Hand to a person' },
];

const defaultAction = (kind, flow, cardId) => {
  if (kind === 'card') {
    const target = flow.cards.find((row) => row.id !== cardId);
    return { kind: 'card', cardId: target ? target.id : '' };
  }
  if (kind === 'cards') return { kind: 'cards', cardIds: [] };
  if (kind === 'link') return { kind: 'link', url: '' };
  if (kind === 'handoff') return { kind: 'handoff' };
  return { kind: 'text', body: '' };
};

export function CardEditor({ card, flow, onChange, onDelete, library, onUpload, entryCardId = null, onEntryChange }) {
  if (!card) return null;

  const set = (change) => onChange({ ...card, ...change });
  const setButton = (id, change) => set({
    buttons: card.buttons.map((button) => (button.id === id ? { ...button, ...change } : button)),
  });

  const changeKind = (button, kind) => setButton(button.id, { action: defaultAction(kind, flow, card.id) });

  const others = flow.cards.filter((row) => row.id !== card.id);
  const buttons = shownButtons(card);

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div style={{ minWidth: 0 }}>
          <span className="gl-eyebrow">Card</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>{cardLabel(card)}</h4>
        </div>
        <div className="gl-row" style={{ gap: 10, flexWrap: 'wrap' }}>
          {/* The entry is a fact about this card, so it is set here as well as
              in the settings panel above. */}
          {onEntryChange && (
            <label className="gl-row" style={{ gap: 6, fontSize: 12, cursor: 'pointer' }}>
              <input
                type="radio"
                name="bot-entry"
                checked={Boolean(card.id === entryCardId)}
                onChange={() => onEntryChange(card.id)}
              />
              Where the bot starts
            </label>
          )}
          <button
            type="button"
            className="gl-btn gl-btn-ghost gl-btn-sm"
            onClick={onDelete}
            aria-label={`Delete ${cardLabel(card)}`}
          >
            <Trash2 size={13} style={{ color: 'var(--gl-error)' }} /> Delete
          </button>
        </div>
      </div>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))' }}>
        <Field label="Name" help="What this card is called here. Customers never see it.">
          <input
            className={INPUT}
            value={card.name}
            onChange={(event) => set({ name: event.target.value })}
            placeholder="Drinks menu"
          />
        </Field>
        <Field label="Heading" help={`Shown at the top of the message, up to 60 characters.`}>
          <input
            className={INPUT}
            value={card.title}
            onChange={(event) => set({ title: event.target.value })}
            placeholder="What would you like?"
          />
        </Field>
      </div>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))' }}>
        <MediaField
          mode="images"
          label="Pictures"
          max={MAX_CARD_IMAGES}
          images={card.imageUrls}
          library={library}
          onUpload={onUpload}
          onChange={(imageUrls) => set({ imageUrls })}
          help="The first picture is the card's header; each other one arrives as its own message."
        />
        <MediaField
          mode="files"
          label="Files"
          max={MAX_CARD_FILES}
          files={card.files}
          library={library}
          onUpload={onUpload}
          onChange={(files) => set({ files })}
          help="PDFs and short videos, sent before the card. A button can do this too."
        />
      </div>

      <Field label={`Information (${card.info.length}/${MAX_BODY_CHARS})`} help="The message itself. Line breaks are kept.">
        <textarea
          className={TEXTAREA}
          rows={4}
          maxLength={MAX_BODY_CHARS}
          value={card.info}
          onChange={(event) => set({ info: event.target.value })}
          placeholder="Biryani, kebabs and breads — all cooked to order."
        />
      </Field>

      <div className="gl-stack" style={{ gap: 10 }}>
        <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8 }}>
          <span className="gl-label">Buttons ({buttons.length})</span>
          <button
            type="button"
            className="gl-btn gl-btn-secondary gl-btn-sm"
            onClick={() => set({ buttons: [...card.buttons, newButton()] })}
          >
            <Plus size={14} /> Add button
          </button>
        </div>

        {card.buttons.length === 0 && (
          <p className="gl-help">No buttons — the card is sent as one text message and the customer answers in words.</p>
        )}

        {card.buttons.map((button, index) => (
          <div
            key={button.id}
            style={{
              border: '1px solid var(--gl-line)', borderRadius: 'var(--gl-r-md)',
              padding: 10, background: 'var(--gl-surface)',
            }}
          >
            <div className="gl-row" style={{ gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 180px', minWidth: 0 }}>
                <Field label={`Button ${index + 1} label`} help={button.label.length > BUTTON_TITLE ? `Meta shows the first ${BUTTON_TITLE} characters.` : null}>
                  <input
                    className={INPUT}
                    value={button.label}
                    onChange={(event) => setButton(button.id, { label: event.target.value })}
                    placeholder="See the menu"
                  />
                </Field>
              </div>
              <div style={{ flex: '1 1 170px', minWidth: 0 }}>
                <Field label="When tapped">
                  <select
                    className={SELECT}
                    value={button.action.kind}
                    onChange={(event) => changeKind(button, event.target.value)}
                  >
                    {BUTTON_KINDS.map((kind) => (
                      <option key={kind.value} value={kind.value}>{kind.label}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <button
                type="button"
                className="gl-btn gl-btn-ghost gl-btn-sm"
                onClick={() => set({ buttons: card.buttons.filter((row) => row.id !== button.id) })}
                aria-label={`Remove button ${index + 1}`}
              >
                <Trash2 size={13} style={{ color: 'var(--gl-error)' }} />
              </button>
            </div>

            <ActionFields
              action={button.action}
              flow={flow}
              cardId={card.id}
              others={others}
              onChange={(action) => setButton(button.id, { action })}
            />

            <p className="gl-help">{actionSummary(button.action, flow, card.id)}</p>
          </div>
        ))}
      </div>

      {buttons.length > MAX_BUTTONS && (
        <>
          <Toggle
            checked={Boolean(card.bulletChoices)}
            onChange={(next) => set({ bulletChoices: next })}
            label="Write the buttons into the message"
            help={`WhatsApp hides more than ${MAX_BUTTONS} buttons behind a list. On, they are printed as bullets the customer can read at once.`}
          />
          {usesList(card) && (
            <Field label="Opener label" help="The button that opens the list, up to 20 characters.">
              <input
                className={INPUT}
                value={card.openLabel || ''}
                onChange={(event) => set({ openLabel: event.target.value })}
                placeholder="More Options"
              />
            </Field>
          )}
        </>
      )}

    </div>
  );
}

/** The fields an action's kind needs; the summary line above explains the rest. */
function ActionFields({ action, flow, cardId, others, onChange }) {
  if (action.kind === 'card') {
    return (
      <Field label="Card to open">
        <select
          className={SELECT}
          value={action.cardId}
          onChange={(event) => onChange({ ...action, cardId: event.target.value })}
        >
          <option value="">Pick a card</option>
          {others.map((row) => (
            <option key={row.id} value={row.id}>{cardLabel(row)}</option>
          ))}
        </select>
      </Field>
    );
  }

  if (action.kind === 'cards') {
    const chosen = action.cardIds;
    return (
      <Field label={`Cards to send (${chosen.length}/${MAX_TAP_CARDS})`} help="One tap sends each of these in order. All of them or none.">
        <div className="gl-stack" style={{ gap: 4 }}>
          {others.length === 0 && <span className="gl-help">There are no other cards yet.</span>}
          {others.map((row) => {
            const checked = chosen.includes(row.id);
            return (
              <label key={row.id} className="gl-row" style={{ gap: 8, fontSize: 12.5, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={!checked && chosen.length >= MAX_TAP_CARDS}
                  onChange={() => onChange({
                    ...action,
                    cardIds: checked ? chosen.filter((id) => id !== row.id) : [...chosen, row.id],
                  })}
                />
                <span>{cardLabel(row)}</span>
              </label>
            );
          })}
        </div>
        {chosen.length === 0 && <span className="gl-help">Pick at least one.</span>}
      </Field>
    );
  }

  if (action.kind === 'link') {
    return (
      <Field label="Address" help="Must start with https:// — WhatsApp opens it in the customer's browser.">
        <input
          className={INPUT}
          value={action.url}
          onChange={(event) => onChange({ ...action, url: event.target.value })}
          placeholder="https://biryanibox.in/menu"
        />
      </Field>
    );
  }

  if (action.kind === 'text') {
    return (
      <Field label="Reply">
        <textarea
          className={TEXTAREA}
          rows={2}
          value={action.body}
          onChange={(event) => onChange({ ...action, body: event.target.value })}
          placeholder="We deliver within 5 km. Call us to order."
        />
      </Field>
    );
  }

  return <p className="gl-help">A person is asked to reply. The bot stays quiet on the thread for two minutes, and an operator's answer ends it.</p>;
}
