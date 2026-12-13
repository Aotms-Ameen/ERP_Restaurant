// The bot's authored shape: cards, keyword rules, and the routing that turns a
// customer's message into the next card.
//
// Ported from AOTMS (`src/bots/bot.card|flow|route|rules|snapshot|tap|reply.ts`),
// where a bot is a tree of cards rather than a table of keyword→text rows. What
// decides a reply is kept here, free of the database and of Graph calls, so a
// save can refuse a broken flow and a reply can route one without either
// reaching the other.
//
// A card is what a customer sees: a heading, pictures, files, a body and up to
// three buttons. A rule says which words open which card. Buttons point at
// sibling cards, at a link, at a fixed line, or at a person.

/** Meta's ceilings, and the two this app adds so one card stays one screen. */
const MAX_CARDS = 60;
const MAX_BUTTONS = 3;
const MAX_TAP_CARDS = 5;
const MAX_CARD_IMAGES = 10;
const MAX_CARD_FILES = 3;
const MAX_BODY_CHARS = 1024;
const MAX_TEXT_CHARS = 4096;

/** Copy, not business information: what a hand-off says when nobody wrote a line. */
const HANDOFF_DEFAULT = 'Thank you for your message. Our team will connect with you shortly.';

/** Copy, not business information: the branch a tap pointed at has been deleted. */
const CARD_GONE_MESSAGE = 'That option is no longer available.';

const PREFIXES = { card: 'c', button: 'b', rule: 'r', flow: 'f' };

let counter = 0;

/**
 * A short id, generated here rather than by a database.
 *
 * Card, button and rule ids travel inside the flow JSON and come back in a
 * tap, so they have to be stable the moment the builder creates one — a save
 * is not the moment a button gets its identity. A timestamp plus a counter is
 * unique within the process and short enough to read in a stored row.
 */
const newId = (kind) => {
  counter = (counter + 1) % 100000;
  return `${PREFIXES[kind] || 'x'}${Date.now().toString(36)}${counter.toString(36)}`;
};

const emptyCard = (name = '') => ({
  id: newId('card'),
  name,
  title: '',
  imageUrls: [],
  files: [],
  info: '',
  buttons: [],
});

const emptyRule = (replyCardId = '') => ({
  id: newId('rule'),
  triggers: [],
  replyCardId,
  enabled: true,
});

/** A flow that exists and holds nothing. */
const emptyFlow = () => ({
  id: newId('flow'),
  greeting: null,
  rootCardId: null,
  returnCardId: null,
  handoffMessage: null,
  cards: [],
  rules: [],
});

/**
 * The flow a workspace has before it has saved one.
 *
 * The ERP shipped keyword bots first: a row per trigger, each with a fixed
 * reply. Nothing is thrown away when the card builder arrives — those rows
 * become cards and rules in the draft the owner opens, so the first save
 * carries the old behaviour into the new shape instead of starting blank.
 */
const deriveFlow = (bots = []) => {
  const flow = emptyFlow();
  const live = bots.filter((bot) => bot.enabled !== false && String(bot.reply || '').trim());

  for (const bot of live) {
    // `any` and `new_contact` answer with no trigger: they are the card a
    // stranger or a returning customer is greeted with.
    if (bot.trigger_type !== 'keyword' || !String(bot.keyword || '').trim()) {
      const card = emptyCard(bot.name || 'Welcome');
      card.title = bot.name || 'Welcome';
      card.info = String(bot.reply);
      flow.cards.unshift(card);
      if (!flow.rootCardId) flow.rootCardId = card.id;
      continue;
    }

    const card = emptyCard(bot.name || bot.keyword);
    card.title = bot.name || bot.keyword;
    card.info = String(bot.reply);
    flow.cards.push(card);

    // A legacy keyword is one substring; commas turn it into the several
    // whole words a rule can carry, which is stricter and never looser.
    flow.rules.push({
      id: newId('rule'),
      triggers: String(bot.keyword).split(',').map((word) => word.trim()).filter(Boolean),
      replyCardId: card.id,
      enabled: true,
    });
  }

  return flow;
};

// ── Reading stored JSON ─────────────────────────────────────────────────────

const objectAt = (value) => (value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null);

/** An empty string is not a value here: a button with no id cannot be routed. */
const stringAt = (value) => (typeof value === 'string' && value.length > 0 ? value : null);

/**
 * A stored flow, read defensively.
 *
 * This is the one place a JSON column becomes data the renderer trusts. A row
 * written by hand, or by a version that knew different actions, has to read as
 * "this card is not here" rather than throw on the reply path — a customer is
 * waiting on the other side of it.
 */
const flowIn = (value) => {
  const flow = objectAt(value);
  const id = stringAt(flow?.id);
  if (!flow || !id || !Array.isArray(flow.cards)) return null;

  const cards = flow.cards.map(cardAt).filter(Boolean);
  const rules = Array.isArray(flow.rules) ? flow.rules.map(ruleAt).filter(Boolean) : [];

  return {
    id,
    // Its own line, sent before the welcome card. Kept beside the cards rather
    // than inside them because it is what a conversation opens with, not a
    // branch a customer can pick.
    greeting: stringAt(flow.greeting)?.trim() || null,
    rootCardId: stringAt(flow.rootCardId),
    returnCardId: stringAt(flow.returnCardId),
    handoffMessage: stringAt(flow.handoffMessage)?.trim() || null,
    cards,
    rules,
  };
};

// A stored keyword rule, read defensively.
//
// Only an id is required. A rule with no trigger or no card is kept rather
// than dropped: the builder has to see it to repair it, and a save must refuse
// it out loud instead of quietly deleting a half-written rule.
function ruleAt(value) {
  const rule = objectAt(value);
  const id = stringAt(rule?.id);
  if (!id) return null;

  const triggers = Array.isArray(rule.triggers)
    ? rule.triggers.filter((word) => typeof word === 'string' && word.trim().length > 0)
    : [];

  return { id, triggers, replyCardId: stringAt(rule.replyCardId) || '', enabled: rule.enabled !== false };
}

function cardAt(value) {
  const card = objectAt(value);
  const id = stringAt(card?.id);
  if (!id) return null;

  const buttons = Array.isArray(card.buttons) ? card.buttons.map(buttonAt).filter(Boolean) : [];
  const openLabel = stringAt(card.openLabel)?.trim() || '';

  return {
    id,
    name: typeof card.name === 'string' ? card.name : (stringAt(card.title) || ''),
    title: stringAt(card.title) || '',
    imageUrls: imageUrlsAt(card),
    files: filesAt(card),
    info: stringAt(card.info) || '',
    buttons,
    ...(card.bulletChoices === true ? { bulletChoices: true } : {}),
    ...(openLabel ? { openLabel } : {}),
  };
}

/** Pictures in order; the single-picture field older flows used is lifted. */
function imageUrlsAt(card) {
  const listed = Array.isArray(card.imageUrls)
    ? card.imageUrls
      .filter((url) => typeof url === 'string')
      .map((url) => url.trim())
      .filter(Boolean)
    : [];
  if (listed.length) return [...new Set(listed)];

  const single = stringAt(card.imageUrl);
  return single ? [single] : [];
}

/** Documents and videos, each dropped when it has no address or no known kind. */
function filesAt(card) {
  if (!Array.isArray(card.files)) return [];

  const files = [];
  const seen = new Set();
  for (const raw of card.files) {
    const row = objectAt(raw);
    const url = stringAt(row?.url)?.trim();
    const kind = stringAt(row?.kind);
    if (!url || (kind !== 'document' && kind !== 'video') || seen.has(url)) continue;

    seen.add(url);
    files.push({ url, name: stringAt(row?.name) || nameFromUrl(url), kind });
  }

  return files;
}

function nameFromUrl(url) {
  const base = url.split(/[?#]/)[0].split('/').pop() || '';
  try {
    return decodeURIComponent(base) || 'file';
  } catch {
    return base || 'file';
  }
}

function buttonAt(value) {
  const button = objectAt(value);
  const id = stringAt(button?.id);
  const label = stringAt(button?.label);
  const action = actionAt(button?.action);
  if (!id || label === null || !action) return null;
  return { id, label, action };
}

/** Only the five actions the router can carry; anything else is dropped. */
function actionAt(value) {
  const action = objectAt(value);

  switch (stringAt(action?.kind)) {
    case 'card': {
      const cardId = stringAt(action?.cardId);
      return cardId ? { kind: 'card', cardId } : null;
    }
    case 'cards': {
      const cardIds = (Array.isArray(action?.cardIds) ? action.cardIds : []).map(stringAt).filter(Boolean);
      return cardIds.length ? { kind: 'cards', cardIds } : null;
    }
    case 'link': {
      const url = stringAt(action?.url);
      return url ? { kind: 'link', url } : null;
    }
    case 'handoff':
      return { kind: 'handoff' };
    case 'text': {
      const body = stringAt(action?.body);
      return body ? { kind: 'text', body } : null;
    }
    default:
      return null;
  }
}

/**
 * What a sent card leaves in `messages.payload`: the whole flow, and the card
 * that went out.
 *
 * The flow travels with the message so a tap is answered by the menu the
 * customer is looking at, even after the owner has edited it — the alternative
 * is reading today's cards and answering a menu that was never on screen.
 */
const snapshotOf = (flow, cardId) => ({ flow, cardId });

const snapshotIn = (payload) => {
  const root = objectAt(payload);
  const flow = flowIn(root?.flow);
  const cardId = stringAt(root?.cardId);
  return flow && cardId ? { flow, cardId } : null;
};

// ── Validation ──────────────────────────────────────────────────────────────

/**
 * The reason this flow cannot be saved, or null when it can.
 *
 * A sentence rather than an exception, because the same check is a form message
 * and a refusal. Everything here is a dead end a customer could walk into: a
 * button pointing at a card nobody wrote, an entry card outside the flow, two
 * buttons whose ids route somewhere different from what was drawn.
 */
const flowProblem = (flow) => {
  if (flow.cards.length > MAX_CARDS) {
    return `A flow holds at most ${MAX_CARDS} cards. Split the rest into another bot.`;
  }

  const cardIds = new Set();
  for (const card of flow.cards) {
    if (cardIds.has(card.id)) return `Two cards share the id ${card.id}.`;
    cardIds.add(card.id);
  }

  if (flow.rootCardId !== null && !cardIds.has(flow.rootCardId)) {
    return 'The entry card is not part of this flow.';
  }

  const returning = flow.returnCardId || null;
  if (returning !== null && !cardIds.has(returning)) {
    return 'The returning-customer card is not part of this flow.';
  }
  if (returning !== null && returning === flow.rootCardId) {
    return 'The returning-customer card is the entry card, so it greets nobody differently.';
  }

  if (String(flow.handoffMessage || '').length > MAX_TEXT_CHARS) {
    return `The hand-off message is longer than ${MAX_TEXT_CHARS} characters.`;
  }

  if (String(flow.greeting || '').length > MAX_TEXT_CHARS) {
    return `The greeting message is longer than ${MAX_TEXT_CHARS} characters.`;
  }

  for (const card of flow.cards) {
    const problem = cardProblem(card, cardIds);
    if (problem) return problem;
  }

  const ruleIds = new Set();
  for (const rule of flow.rules) {
    if (ruleIds.has(rule.id)) return `Two rules share the id ${rule.id}.`;
    ruleIds.add(rule.id);

    const problem = ruleProblem(rule, cardIds);
    if (problem) return problem;
  }

  return null;
};

function ruleProblem(rule, cardIds) {
  const triggers = rule.triggers.filter((trigger) => wordsOf(trigger).length > 0);

  if (triggers.length === 0) return 'A rule has no trigger, so no customer message can ever fire it.';
  if (!cardIds.has(rule.replyCardId)) return 'A rule replies with a card that is not part of this flow.';
  return null;
}

function cardProblem(card, cardIds) {
  const named = card.name.trim() || card.title.trim() || card.id;

  if (card.info.length > MAX_BODY_CHARS) {
    return `"${named}" is longer than ${MAX_BODY_CHARS} characters.`;
  }

  if (card.imageUrls.length > MAX_CARD_IMAGES) {
    return `"${named}" shows ${card.imageUrls.length} pictures; a card can show at most ${MAX_CARD_IMAGES}.`;
  }

  const pictures = new Set();
  for (const url of card.imageUrls) {
    const clean = url.trim();
    if (pictures.has(clean)) return `"${named}" shows the same picture twice.`;
    pictures.add(clean);
  }

  if (card.files.length > MAX_CARD_FILES) {
    return `"${named}" sends ${card.files.length} files; a card can send at most ${MAX_CARD_FILES}.`;
  }

  const files = new Set();
  for (const file of card.files) {
    const clean = file.url.trim();
    if (files.has(clean)) return `"${named}" sends the same file twice.`;
    files.add(clean);
  }

  const buttonIds = new Set();
  for (const button of card.buttons) {
    if (buttonIds.has(button.id)) return `Two buttons on "${named}" share the id ${button.id}.`;
    buttonIds.add(button.id);

    const problem = actionProblem(button.action, card, cardIds, named);
    if (problem) return problem;
  }

  return null;
}

/**
 * What is wrong with this button's action, if anything.
 *
 * One function for every kind, because a `cards` run has to answer the same
 * questions a single `card` does — is the target here, does it point back at
 * this card — plus its own: an empty run sends nothing, a run past the cap
 * turns one tap into a broadcast, the same card twice is a duplicate.
 */
function actionProblem(action, card, cardIds, named) {
  if (action.kind === 'card') {
    if (!cardIds.has(action.cardId)) return `"${named}" points at a card that is not in this flow.`;
    if (action.cardId === card.id) return `"${named}" has a button that opens itself.`;
    return null;
  }

  if (action.kind === 'cards') {
    if (action.cardIds.length === 0) return `"${named}" has a button that sends no card.`;
    if (action.cardIds.length > MAX_TAP_CARDS) {
      return `"${named}" sends ${action.cardIds.length} cards; one button can send at most ${MAX_TAP_CARDS}.`;
    }

    const sent = new Set();
    for (const id of action.cardIds) {
      if (!cardIds.has(id)) return `"${named}" points at a card that is not in this flow.`;
      if (sent.has(id)) return `"${named}" sends the same card twice from one button.`;
      if (id === card.id) return `"${named}" has a button that sends itself.`;
      sent.add(id);
    }

    return null;
  }

  if (action.kind === 'text' && action.body.length > MAX_TEXT_CHARS) {
    return `A fixed reply on "${named}" is longer than ${MAX_TEXT_CHARS} characters.`;
  }

  return null;
}

// ── Cards, as data ──────────────────────────────────────────────────────────

/** The buttons a customer was actually shown; a blank label is not a button. */
const shownButtons = (card) => card.buttons.filter((button) => button.label.trim().length > 0);

/** What the builder calls this card in a list. */
const cardLabel = (card) => card.name.trim() || card.title.trim() || 'Untitled card';

// ── Rules ───────────────────────────────────────────────────────────────────

/**
 * Matching is on words, not characters.
 *
 * Every run of punctuation or whitespace becomes one space, so "HI!!" and
 * "hi there" both carry the word `hi`, while `this` does not — a short trigger
 * firing inside another word would answer messages the business never meant to
 * catch. NFKC folds composed forms first, so an accent or a full-width
 * character reaches the same rule.
 */
const NOT_WORD = /[^\p{L}\p{N}]+/gu;

const wordsOf = (text) => String(text || '').normalize('NFKC').toLowerCase().replace(NOT_WORD, ' ').trim();

/**
 * Does this message contain one of these triggers, as whole words?
 *
 * The padding is what makes it a word match: without the surrounding spaces,
 * `hi` would be found inside `this`. A trigger that is a phrase matches a
 * phrase, so "good morning" fires on "good morning!" and not on "morning".
 */
const matchesTrigger = (message, triggers) => {
  const words = wordsOf(message);
  if (!words) return false;

  const padded = ` ${words} `;
  return triggers.some((trigger) => {
    const needle = wordsOf(trigger);
    return needle.length > 0 && padded.includes(` ${needle} `);
  });
};

/**
 * The rule that answers this message, and the card it sends.
 *
 * First match in stored order, because the owner orders rules the way they
 * want precedence: "complaint" above "hi" is how a complaint stops being
 * greeted. A disabled rule, a blank trigger and a card that has been deleted
 * are each simply not an answer — the message falls through to the next rule.
 */
const ruleReply = (flow, message) => {
  for (const rule of flow.rules) {
    if (!rule.enabled || !matchesTrigger(message, rule.triggers)) continue;

    const card = flow.cards.find((row) => row.id === rule.replyCardId);
    if (card) return { rule, card };
  }

  return null;
};

// ── Tap routing ─────────────────────────────────────────────────────────────

/** A whole message that is one number: `2`, `#2`, `2)`, `2.`. */
const NUMBER_ONLY = /^\s*#?(\d{1,2})\s*[).:\-]?\s*$/u;

/**
 * What a customer's message says about a button they were offered.
 *
 * Three pieces of evidence, because they fail independently: the id we set on
 * the button, a number typed into the fallback, and the words on screen. Kept
 * as evidence rather than a decision so routing can say which one it trusts.
 */
const readTap = ({ body, payload }) => {
  const tap = tapOf(payload);
  const text = String(body || '').trim();

  return {
    id: tap?.id || null,
    number: numberOf(text),
    label: tap?.title || (text.length > 0 ? text : null),
  };
};

function tapOf(payload) {
  const root = objectAt(payload);
  const tap = objectAt(root?.tap);
  const id = stringAt(tap?.id);
  if (!id) return null;
  return { id, title: stringAt(tap?.title) || id };
}

/** Deliberately strict: `2 people` is an answer, not a pick from a menu. */
function numberOf(body) {
  const match = NUMBER_ONLY.exec(body);
  if (!match) return null;

  const index = Number(match[1]);
  return Number.isInteger(index) && index > 0 ? index : null;
}

/** The button this card offers under this id, or null. */
const buttonWith = (card, id) => shownButtons(card).find((button) => button.id === id) || null;

/**
 * Which button of this card the customer picked.
 *
 * The id wins whenever it still exists, and only then the number and the words.
 * That order is what makes a card editable: a business renames "Drinks" to
 * "Beverages", and a tap — which travels with the id — still lands on the same
 * action. A tap on a deleted button falls through to the weaker evidence rather
 * than dead-ending the conversation. Two buttons with one label are legal; the
 * first wins.
 */
const routeTap = (card, tap) => {
  const buttons = shownButtons(card);

  if (tap.id) {
    const byId = buttonWith(card, tap.id);
    if (byId) return byId.action;
  }

  if (tap.number !== null) {
    const byNumber = buttons[tap.number - 1];
    if (byNumber) return byNumber.action;
  }

  const wanted = (tap.label || '').trim().toLowerCase();
  if (!wanted) return null;

  const byLabel = buttons.find((button) => button.label.trim().toLowerCase() === wanted);
  return byLabel ? byLabel.action : null;
};

/** The card a `card` action points at, or null when the flow no longer holds it. */
const targetOf = (cards, action) => (
  action.kind === 'card' ? cards.find((card) => card.id === action.cardId) || null : null
);

/**
 * Every card a `cards` action sends, in order, or null when even one is gone.
 *
 * All-or-nothing on purpose. A tap that sends two of the three ranges it
 * promised reads as a catalogue with a product missing, and the owner would
 * never learn it happened; a refused tap answers "that option is no longer
 * available" and someone fixes it.
 */
const targetsOf = (cards, action) => {
  if (action.kind !== 'cards') return null;

  const found = [];
  for (const id of action.cardIds) {
    const card = cards.find((row) => row.id === id);
    if (!card) return null;
    found.push(card);
  }

  return found.length ? found : null;
};

/**
 * The card an unrecognised message falls back to, or null.
 *
 * A bot with an assistant has something to answer from, and an answer it could
 * not find belongs in the team's queue. A bot with none has nothing true to say
 * about a word that names no card, so its own entry card is the only honest
 * reply — the alternative pauses the thread with "I can't answer that" every
 * time a customer types off-menu.
 */
const fallbackCard = (flow, trained) => {
  if (!flow || trained || !flow.rootCardId) return null;
  return flow.cards.find((card) => card.id === flow.rootCardId) || null;
};

/**
 * What a tap, or the message that followed it, asks the conversation to do.
 *
 * `none` is the important case: a customer whose last card offered Drinks and
 * Food can still type "do you deliver?", and that must be answered by the
 * assistant rather than swallowed by the menu. Only a message that actually
 * picks a button — by id, by number, by the words on it — becomes a card turn.
 */
const cardTurn = ({ body, payload, outbound = [], flow = null }) => {
  const tap = readTap({ body, payload });

  // A tap is the customer pointing at a button they were given, so it is
  // answered by the card that gave it — not by whatever we sent last, and not
  // by a search for the words printed on it.
  if (tap.id) {
    const holder = sentCard(outbound, tap.id) || presentCard(flow, tap.id);
    if (holder) {
      const claimed = effect(holder.flow, holder.card, tap);
      if (claimed.kind !== 'none') return claimed;
    }
  }

  // Typed text, or a tap whose button was deleted before it arrived: only the
  // menu the customer is looking at can be read from position and wording.
  const snapshot = snapshotIn(outbound[0] || null);
  if (!snapshot) return { kind: 'none' };

  const card = snapshot.flow.cards.find((row) => row.id === snapshot.cardId);
  if (!card) return { kind: 'none' };

  return effect(snapshot.flow, card, tap);
};

/** The card a tapped id was drawn on, searched newest message first. */
function sentCard(outbound, id) {
  for (const payload of outbound) {
    const snapshot = snapshotIn(payload);
    if (!snapshot) continue;

    const card = snapshot.flow.cards.find((row) => buttonWith(row, id));
    if (card) return { flow: snapshot.flow, card };
  }

  return null;
}

/** The card of the flow as it stands that offers this id. */
function presentCard(flow, id) {
  const card = flow ? flow.cards.find((row) => buttonWith(row, id)) : null;
  return card ? { flow, card } : null;
}

/** What the button this tap names asks for. The one place actions become work. */
function effect(flow, card, tap) {
  const action = routeTap(card, tap);
  if (!action) return { kind: 'none' };

  switch (action.kind) {
    case 'card': {
      const next = targetOf(flow.cards, action);
      // The action outlived its card — a flow edited between two sends. The
      // customer gets a sentence instead of silence; the card they are looking
      // at is still the one they tapped.
      return next ? { kind: 'card', flow, card: next } : { kind: 'say', body: CARD_GONE_MESSAGE };
    }
    case 'cards': {
      const next = targetsOf(flow.cards, action);
      return next ? { kind: 'cards', flow, cards: next } : { kind: 'say', body: CARD_GONE_MESSAGE };
    }
    case 'link':
      return { kind: 'say', body: action.url };
    case 'text':
      return { kind: 'say', body: action.body };
    case 'handoff':
      return { kind: 'handoff' };
    default:
      return { kind: 'none' };
  }
}

module.exports = {
  MAX_CARDS,
  MAX_BUTTONS,
  MAX_BODY_CHARS,
  MAX_TEXT_CHARS,
  HANDOFF_DEFAULT,
  CARD_GONE_MESSAGE,
  newId,
  emptyCard,
  emptyRule,
  emptyFlow,
  deriveFlow,
  flowIn,
  snapshotOf,
  snapshotIn,
  flowProblem,
  shownButtons,
  cardLabel,
  wordsOf,
  matchesTrigger,
  ruleReply,
  readTap,
  routeTap,
  targetOf,
  targetsOf,
  fallbackCard,
  cardTurn,
};
