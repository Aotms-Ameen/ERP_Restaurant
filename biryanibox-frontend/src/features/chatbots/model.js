// The bot builder's own model: reading the flow the API hands back, creating
// the pieces of one, and the small questions the screen asks about them.
//
// The backend keeps the authority — `services/botFlow.js` validates a save —
// but the builder has to answer the same questions while someone is typing:
// which card is the entry, what this button does, and what WhatsApp will
// actually make of a card with four options.

export const MAX_CARDS = 60;
export const MAX_BUTTONS = 3;
export const MAX_TAP_CARDS = 5;
export const MAX_CARD_IMAGES = 10;
export const MAX_CARD_FILES = 3;
export const MAX_LIST_ROWS = 10;
export const MAX_BODY_CHARS = 1024;
export const MAX_TEXT_CHARS = 4096;
export const BUTTON_TITLE = 20;

const PREFIXES = { card: 'c', button: 'b', rule: 'r', flow: 'f' };

let counter = 0;

/** A short id; ids live in the flow and come back in a tap, so they must be stable. */
export const newId = (kind) => {
  counter = (counter + 1) % 100000;
  return `${PREFIXES[kind] || 'x'}${Date.now().toString(36)}${counter.toString(36)}`;
};

export const emptyCard = (name = '') => ({
  id: newId('card'),
  name,
  title: '',
  imageUrls: [],
  files: [],
  info: '',
  buttons: [],
});

export const emptyRule = (replyCardId = '') => ({
  id: newId('rule'),
  triggers: [],
  replyCardId,
  enabled: true,
});

export const emptyFlow = () => ({
  id: newId('flow'),
  rootCardId: null,
  returnCardId: null,
  handoffMessage: null,
  cards: [],
  rules: [],
});

const text = (value) => (typeof value === 'string' ? value : '');

/** The flow as the screen holds it: every field present, nothing trusted blind. */
export const normalizeFlow = (raw) => {
  if (!raw || !Array.isArray(raw.cards)) return emptyFlow();

  return {
    id: text(raw.id) || newId('flow'),
    rootCardId: text(raw.rootCardId) || null,
    returnCardId: text(raw.returnCardId) || null,
    handoffMessage: raw.handoffMessage ? String(raw.handoffMessage) : null,
    cards: raw.cards.map(normalizeCard),
    rules: (Array.isArray(raw.rules) ? raw.rules : []).map(normalizeRule),
  };
};

const normalizeCard = (card) => ({
  id: text(card?.id) || newId('card'),
  name: text(card?.name),
  title: text(card?.title),
  imageUrls: (Array.isArray(card?.imageUrls) ? card.imageUrls : []).filter(Boolean).map(String),
  files: (Array.isArray(card?.files) ? card.files : [])
    .filter((file) => file && file.url)
    .map((file) => ({ url: String(file.url), name: text(file.name), kind: file.kind === 'video' ? 'video' : 'document' })),
  info: text(card?.info),
  buttons: (Array.isArray(card?.buttons) ? card?.buttons : []).map((button) => ({
    id: text(button?.id) || newId('button'),
    label: text(button?.label),
    action: normalizeAction(button?.action),
  })),
  ...(card?.bulletChoices === true ? { bulletChoices: true } : {}),
  ...(text(card?.openLabel) ? { openLabel: text(card.openLabel) } : {}),
});

const normalizeAction = (action) => {
  switch (action?.kind) {
    case 'card':
      return { kind: 'card', cardId: text(action.cardId) };
    case 'cards':
      return { kind: 'cards', cardIds: (Array.isArray(action.cardIds) ? action.cardIds : []).filter(Boolean).map(String) };
    case 'link':
      return { kind: 'link', url: text(action.url) };
    case 'handoff':
      return { kind: 'handoff' };
    case 'text':
      return { kind: 'text', body: text(action.body) };
    default:
      return { kind: 'text', body: '' };
  }
};

const normalizeRule = (rule) => ({
  id: text(rule?.id) || newId('rule'),
  triggers: (Array.isArray(rule?.triggers) ? rule.triggers : []).filter(Boolean).map(String),
  replyCardId: text(rule?.replyCardId),
  enabled: rule?.enabled !== false,
});

// ── Questions the screen asks ───────────────────────────────────────────────

/** What the builder calls a card in a list; the same rule the backend uses. */
export const cardLabel = (card) => card.name.trim() || card.title.trim() || 'Untitled card';

/** The buttons a customer was actually shown. */
export const shownButtons = (card) => card.buttons.filter((button) => button.label.trim().length > 0);

/** A rule's triggers as the one line its input shows. */
export const triggerText = (rule) => rule.triggers.join(', ');

/** A typed line back into triggers: commas separate, blanks are not triggers. */
export const triggersFromText = (value) => String(value)
  .split(',')
  .map((word) => word.trim())
  .filter(Boolean);

// ── Answers, as the server decides them ─────────────────────────────────────
//
// The conversation tester has to answer the way `services/botFlow.js` does, or
// it would promise behaviour the customer will not get. These three are that
// file's matching, copied: whole words, first match wins, disabled rules and
// deleted cards are simply not answers.

const NOT_WORD = /[^\p{L}\p{N}]+/gu;

/** A message or a trigger, reduced to the words that can match. */
export const wordsOf = (text) => String(text || '').normalize('NFKC').toLowerCase().replace(NOT_WORD, ' ').trim();

/** Does this message contain one of these triggers, as whole words? */
export const matchesTrigger = (message, triggers) => {
  const words = wordsOf(message);
  if (!words) return false;

  const padded = ` ${words} `;
  return triggers.some((trigger) => {
    const needle = wordsOf(trigger);
    return needle.length > 0 && padded.includes(` ${needle} `);
  });
};

/** The first stored rule that answers this message, and the card it sends. */
export const ruleReply = (flow, message) => {
  for (const rule of flow.rules) {
    if (!rule.enabled || !matchesTrigger(message, rule.triggers)) continue;

    const card = flow.cards.find((row) => row.id === rule.replyCardId);
    if (card) return { rule, card };
  }

  return null;
};

/** Cards that can be chosen as a target, keyed for the pickers. */
export const namedCards = (flow) => flow.cards.map((card) => ({ id: card.id, label: cardLabel(card) }));

/**
 * What a button does, in a sentence.
 *
 * The editor shows this next to the action's own fields so a `card` action that
 * points at a card deleted in another tab reads as "opens a missing card"
 * rather than silently doing nothing.
 */
export const actionSummary = (action, flow, cardId = '') => {
  const nameOf = (id) => {
    const card = flow.cards.find((row) => row.id === id);
    return card ? cardLabel(card) : 'a missing card';
  };

  switch (action?.kind) {
    case 'card':
      if (action.cardId === cardId) return 'Opens this card again';
      return `Opens “${nameOf(action.cardId)}”`;
    case 'cards':
      if (!action.cardIds.length) return 'Sends nothing yet';
      return `Sends ${action.cardIds.length} card${action.cardIds.length === 1 ? '' : 's'}: ${action.cardIds.map(nameOf).join(', ')}`;
    case 'link':
      return action.url ? `Opens ${action.url}` : 'Opens a link (no address yet)';
    case 'handoff':
      return 'Hands the conversation to a person';
    case 'text':
      return action.body ? `Replies “${action.body}”` : 'Replies with a fixed line (none yet)';
    default:
      return 'Does nothing yet';
  }
};

/**
 * What WhatsApp will actually send for this card.
 *
 * The ladder is Meta's: three reply buttons, then a list of ten rows, then
 * numbered text. The builder says which step the card is on, because an owner
 * who added an eleventh option should learn that it arrives as text now.
 */
export const shapeNote = (card) => {
  const buttons = shownButtons(card);
  const pictures = card.imageUrls.filter(Boolean).length;
  const photo = pictures === 0
    ? 'no picture'
    : `${pictures} picture${pictures === 1 ? '' : 's'}`;

  if (buttons.length === 0) {
    return `${photo} · one text message`;
  }

  if (card.bulletChoices && buttons.length > MAX_BUTTONS) {
    return `${photo} · ${buttons.length} options bulleted in the text`;
  }

  if (buttons.length <= MAX_BUTTONS) {
    return `${photo} · ${buttons.length} reply button${buttons.length === 1 ? '' : 's'}`;
  }

  if (buttons.length <= MAX_LIST_ROWS) {
    return `${photo} · a list with ${buttons.length} rows behind “${card.openLabel?.trim() || 'More Options'}”`;
  }

  return `${photo} · numbered text (${buttons.length} options)`;
};

/** Whether the card's options arrive as a list, which is the only case the opener label matters. */
export const usesList = (card) => !card.bulletChoices && shownButtons(card).length > MAX_BUTTONS && shownButtons(card).length <= MAX_LIST_ROWS;

// ── Edits ───────────────────────────────────────────────────────────────────

export const replaceCard = (flow, card) => ({
  ...flow,
  cards: flow.cards.map((row) => (row.id === card.id ? card : row)),
});

/**
 * A flow with one card gone, and every reference to it removed.
 *
 * Deleting a card that a button still points at would leave a button no
 * customer could use, so its buttons are dropped and any rule replying with it
 * goes with it. The entry card is simply unset — the owner has to pick a new
 * one, which is a decision the builder should not make for them.
 */
export const withoutCard = (flow, cardId) => ({
  ...flow,
  rootCardId: flow.rootCardId === cardId ? null : flow.rootCardId,
  returnCardId: flow.returnCardId === cardId ? null : flow.returnCardId,
  cards: flow.cards
    .filter((card) => card.id !== cardId)
    .map((card) => ({
      ...card,
      buttons: card.buttons
        .map((button) => {
          if (button.action.kind === 'card' && button.action.cardId === cardId) return null;
          if (button.action.kind === 'cards' && button.action.cardIds.includes(cardId)) {
            return { ...button, action: { ...button.action, cardIds: button.action.cardIds.filter((id) => id !== cardId) } };
          }
          return button;
        })
        .filter(Boolean),
    })),
  rules: flow.rules.filter((rule) => rule.replyCardId !== cardId),
});

/** Moves a card to a new position, keeping the rest in order. */
export const reorderCards = (cards, from, to) => {
  if (from === to || from < 0 || to < 0 || from >= cards.length || to >= cards.length) return cards;
  const next = [...cards];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
};

/** One button, ready to be filled in. */
export const newButton = () => ({ id: newId('button'), label: '', action: { kind: 'text', body: '' } });
