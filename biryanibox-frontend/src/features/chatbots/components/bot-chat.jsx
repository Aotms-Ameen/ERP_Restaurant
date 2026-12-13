// A conversation with the bot, typed by the owner as the customer.
//
// The preview beside this screen shows what one card looks like; this shows
// what happens. Nothing is sent and no message leaves the dashboard: the
// matching is `ruleReply` (the same whole-word, first-match logic as
// `services/botFlow.js`) run against the draft, and each tap performs the
// button's own action, so an owner can walk their menu before saving it.
import { useEffect, useRef, useState } from 'react';
import { MoreVertical, RotateCcw, Send } from 'lucide-react';

import { MAX_LIST_ROWS, ruleReply, shownButtons } from '../model';
import { CardBubble, FileBubble, TextBubble, WA } from './card-preview';

/** The sentence the server sends when the hand-off line is left blank. */
const HANDOFF_DEFAULT = 'Thank you for your message. Our team will connect with you shortly.';

/** A whole message that is one number: `2`, `#2`, `2)`, `2.` — the backend's own. */
const NUMBER_ONLY = /^\s*#?(\d{1,2})\s*[).:\-]?\s*$/u;

let seq = 0;
const nextKey = () => {
  seq += 1;
  return `m${seq}`;
};

export function BotChat({ flow, greeting, businessName = 'Biryani Box' }) {
  const [thread, setThread] = useState([]);
  const [text, setText] = useState('');
  const [paused, setPaused] = useState(false);
  const scroller = useRef(null);

  // The newest answer is the one being read, so the view follows the thread.
  useEffect(() => {
    const box = scroller.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [thread]);

  const push = (...items) => setThread((rows) => [...rows, ...items]);
  const note = (message) => ({ key: nextKey(), kind: 'note', text: message });
  const cardItem = (card) => ({ key: nextKey(), kind: 'card', side: 'bot', card });

  /**
   * What one button does, exactly as `whatsappBotFlow.perform` would answer.
   * The link and the hand-off do not carry a card, so they are said in words.
   */
  const perform = (action) => {
    if (action.kind === 'card') {
      const card = flow.cards.find((row) => row.id === action.cardId);
      push(card ? cardItem(card) : note('That button opens a card that no longer exists.'));
      return;
    }

    if (action.kind === 'cards') {
      const cards = action.cardIds
        .map((id) => flow.cards.find((row) => row.id === id))
        .filter(Boolean);
      push(...(cards.length ? cards.map(cardItem) : [note('That button sends no cards yet.')]));
      return;
    }

    if (action.kind === 'text') {
      const body = action.body.trim();
      push(body
        ? { key: nextKey(), kind: 'text', side: 'bot', text: body }
        : note('That button replies with an empty line, so nothing is sent.'));
      return;
    }

    if (action.kind === 'link') {
      push(note(action.url
        ? `Opens ${action.url} in the customer's browser.`
        : 'That button opens a link with no address yet.'));
      return;
    }

    // handoff
    push({ key: nextKey(), kind: 'text', side: 'bot', text: flow.handoffMessage?.trim() || HANDOFF_DEFAULT });
    push(note('Your team takes over — the bot stops answering this thread until someone replies.'));
    setPaused(true);
  };

  const tap = (button) => {
    push({ key: nextKey(), kind: 'text', side: 'customer', text: button.label.trim() || 'Option' });
    perform(button.action);
  };

  /** The message the customer sent, answered the way the server would. */
  const answer = (message) => {
    // A hand-off pauses the bot on this thread, exactly as the server does.
    if (paused) {
      push(note('The bot is paused on this thread — a person answers now.'));
      return;
    }

    const opener = String(greeting || '').trim();

    // A number we have never heard from is the one that gets the greeting.
    const greeted = thread.some((item) => item.kind !== 'note' && item.side === 'bot');
    if (!greeted && opener) {
      push({ key: nextKey(), kind: 'text', side: 'bot', text: opener });
    }

    // Words typed back at the card on screen: its own labels, or a number when
    // it was sent as numbered text.
    const lastCard = [...thread].reverse().find((item) => item.kind === 'card')?.card || null;
    if (lastCard) {
      const buttons = shownButtons(lastCard);
      const byLabel = buttons.find((button) => button.label.trim().toLowerCase() === message.toLowerCase());
      const numbered = buttons.length > MAX_LIST_ROWS ? message.match(NUMBER_ONLY) : null;
      const byNumber = numbered ? buttons[Number(numbered[1]) - 1] : null;
      const hit = byLabel || byNumber;

      if (hit) {
        perform(hit.action);
        return;
      }
    }

    const matched = ruleReply(flow, message);
    if (matched) {
      push(cardItem(matched.card));
      return;
    }

    const entry = flow.cards.find((card) => card.id === flow.rootCardId);
    if (entry) {
      push(cardItem(entry));
      push(note('No rule matched. In live WhatsApp the assistant answers first when it is switched on; the entry card is what goes out when it is not.'));
      return;
    }

    push(note('No rule matched, and there is no entry card to fall back on, so nothing is sent.'));
  };

  const send = (event) => {
    event.preventDefault();
    const message = text.trim();
    if (!message) return;

    setText('');
    push({ key: nextKey(), kind: 'text', side: 'customer', text: message });
    answer(message);
  };

  const empty = flow.cards.length === 0;

  return (
    <div className="gl-panel">
      <div className="gl-panel-head">
        <div style={{ minWidth: 0 }}>
          <span className="gl-eyebrow">Customer's side</span>
          <h4 className="gl-h3" style={{ fontSize: 15 }}>Try the conversation</h4>
        </div>
        <button
          type="button"
          className="gl-btn gl-btn-secondary gl-btn-sm"
          onClick={() => {
            setThread([]);
            setPaused(false);
          }}
          disabled={thread.length === 0}
        >
          <RotateCcw size={13} /> Start again
        </button>
      </div>

      <p className="gl-help" style={{ marginTop: 0 }}>
        Type the way a customer would — “hi”, “menu”, or a button's own label. Nothing is sent; these are
        the answers this draft gives.
      </p>

      <div style={{ overflow: 'hidden', borderRadius: 20, border: '1px solid var(--gl-line)', boxShadow: '0 12px 28px rgba(11,20,26,0.14)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 10px', background: WA.bar, color: '#fff' }}>
          <span
            aria-hidden="true"
            style={{
              display: 'grid', placeItems: 'center', width: 26, height: 26, flexShrink: 0,
              borderRadius: '50%', background: 'rgba(255,255,255,0.25)', fontSize: 11, fontWeight: 600,
            }}
          >
            {businessName.trim().charAt(0).toUpperCase() || 'B'}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {businessName}
            </p>
            <p style={{ margin: 0, fontSize: 10.5, color: 'rgba(255,255,255,0.75)' }}>online</p>
          </div>
          <MoreVertical aria-hidden="true" size={15} strokeWidth={2.4} style={{ flexShrink: 0 }} />
        </div>

        <div
          ref={scroller}
          style={{ display: 'grid', alignContent: 'start', gap: 7, padding: '12px 10px', background: WA.canvas, height: 330, overflowY: 'auto' }}
        >
          {empty ? (
            <p style={{ margin: 'auto', padding: '3px 8px', borderRadius: 6, background: WA.dateChip, fontSize: 10.5, color: WA.muted, textAlign: 'center' }}>
              Add a card first — there is nothing to walk through yet.
            </p>
          ) : thread.length === 0 ? (
            <p style={{ margin: 'auto', padding: '3px 8px', borderRadius: 6, background: WA.dateChip, fontSize: 10.5, color: WA.muted, textAlign: 'center' }}>
              Type a message below to begin.
            </p>
          ) : thread.map((item) => {
            if (item.kind === 'note') {
              return (
                <p
                  key={item.key}
                  style={{
                    width: 'fit-content', maxWidth: '92%', margin: '2px auto', padding: '3px 8px', borderRadius: 6,
                    background: WA.dateChip, fontSize: 10.5, lineHeight: 1.5, color: WA.muted, textAlign: 'center',
                  }}
                >
                  {item.text}
                </p>
              );
            }

            if (item.kind === 'text') {
              return item.side === 'customer'
                ? <TextBubble key={item.key} mine text={item.text} />
                : <TextBubble key={item.key} side="in" text={item.text} />;
            }

            return (
              <div key={item.key} style={{ display: 'grid', gap: 6 }}>
                {item.card.files.map((file) => <FileBubble key={file.url} side="in" file={file} />)}
                <CardBubble card={item.card} side="in" onTap={tap} />
              </div>
            );
          })}
        </div>

        <form
          onSubmit={send}
          style={{ display: 'flex', alignItems: 'center', gap: 6, padding: 8, background: '#f0f2f5', borderTop: `1px solid ${WA.line}` }}
        >
          <input
            aria-label="Type as the customer"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={empty ? 'Add a card first' : 'Type as the customer…'}
            disabled={empty}
            style={{
              flex: 1, minWidth: 0, border: '1px solid rgba(17,27,33,0.12)', borderRadius: 999,
              padding: '7px 11px', fontSize: 13, color: WA.ink, background: '#fff', outline: 'none',
            }}
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={empty || !text.trim()}
            style={{
              display: 'grid', placeItems: 'center', width: 32, height: 32, flexShrink: 0, border: 'none',
              borderRadius: '50%', background: WA.bar, color: '#fff',
              opacity: empty || !text.trim() ? 0.45 : 1, cursor: empty || !text.trim() ? 'default' : 'pointer',
            }}
          >
            <Send size={14} />
          </button>
        </form>
      </div>
    </div>
  );
}
