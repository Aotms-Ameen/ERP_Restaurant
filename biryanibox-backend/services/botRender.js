// A card becomes whatever WhatsApp will actually accept.
//
// Ported from AOTMS `src/bots/bot.render.ts`. The ladder is fixed by Meta, not
// by us: three reply buttons per message, then a list of ten rows, and past
// that nothing structured is possible. The last step is therefore not an error
// path — a card with twelve choices has to reach the customer somehow, and
// numbered text does, because the numbers are the order the buttons were
// defined in and the router turns them back into ids.
//
// The list step is the one the owner can refuse. A list hides its rows behind
// an opener button, which is fine for a menu of products and wrong for a menu
// of five categories the customer should read at once; such a card sets
// `bulletChoices` and gets its options as a bullet list in the body instead.
// A card that keeps the list can still name its opener — `openLabel` — because
// one button reading More Options is not what every catalogue wants to say.
const { shownButtons } = require('./botFlow');

const MAX_BUTTONS = 3;
const MAX_LIST_ROWS = 10;
const BUTTON_TITLE = 20;
const LIST_ROW_TITLE = 24;
const LIST_BUTTON_LABEL = 20;
const BODY_CHARS = 1024;
const HEADER_CHARS = 60;
const TEXT_CHARS = 4096;

/** Copy, not business information: the label on the list's opener. */
const LIST_OPEN_LABEL = 'More Options';

/** Copy, not business information: the line that tells a customer how to answer. */
const NUMBERED_HINT = 'Reply with a number.';

/** Copy, not business information: the mark that begins one bulleted option. */
const BULLET = '\u2022';

/**
 * A card as it actually leaves the number.
 *
 * WhatsApp has no album: an interactive header holds one picture, and every
 * other picture has to be a message of its own. This is the one place that
 * decision is made, so the sender only iterates and the builder can say the
 * same thing without duplicating the rule.
 */
const deliverCard = (card) => {
  const files = card.files.filter((file) => String(file.url || '').trim().length > 0);
  const photos = card.imageUrls.filter((url) => String(url || '').trim().length > 0);
  const rendered = renderCard(card);

  // One picture and something to tap: the picture is the bubble's header,
  // exactly as a card has always looked. Files never take the header, so they
  // change nothing about which shape is sent.
  if (photos.length === 0 || (photos.length === 1 && rendered.kind !== 'text')) {
    return { files, photos: [], message: rendered };
  }

  // Everything else: the pictures arrive first, one message each, and the card
  // follows with a text header so no picture is shown twice. A card with no
  // buttons is in this branch too — its picture used to be dropped entirely.
  return { files, photos, message: renderCard(card, 'title') };
};

/**
 * The message shape, picked by how many buttons the card actually shows.
 *
 * `header` forces the text header, for a card whose pictures travel alone.
 */
const renderCard = (card, header = 'photo') => {
  const buttons = shownButtons(card);
  const info = clip(card.info.trim(), TEXT_CHARS);

  if (buttons.length === 0) {
    // The information alone. No header image: an image with nothing to tap is a
    // poster, and the customer has no way to say which part they meant.
    return { kind: 'text', body: info.length > 0 ? info : card.title.trim() };
  }

  // Every option in the message itself, as bullets, in place of the list that
  // would hide them. Only past three: three or fewer are reply buttons the
  // customer can already see, and turning those into lines would take a tap
  // away and give nothing back.
  if (card.bulletChoices && buttons.length > MAX_BUTTONS) {
    return { kind: 'text', body: bulleted(info, buttons) };
  }

  const heading = headerOf(card, header);

  if (buttons.length <= MAX_BUTTONS) {
    return {
      kind: 'buttons',
      body: info,
      interactive: {
        type: 'button',
        ...(heading ? { header: heading } : {}),
        body: { text: bodyText(info, card) },
        action: {
          buttons: buttons.map((button) => ({
            type: 'reply',
            // The id is ours and is what a tap returns; the title is truncated
            // to Meta's 20 characters and is only ever read by a human.
            reply: { id: button.id, title: fit(button.label, BUTTON_TITLE) },
          })),
        },
      },
    };
  }

  if (buttons.length <= MAX_LIST_ROWS) {
    return {
      kind: 'list',
      body: info,
      interactive: {
        type: 'list',
        ...(heading ? { header: heading } : {}),
        body: { text: bodyText(info, card) },
        action: {
          button: openerOf(card),
          sections: [
            {
              rows: buttons.map((button) => ({
                id: button.id,
                title: fit(button.label, LIST_ROW_TITLE),
              })),
            },
          ],
        },
      },
    };
  }

  return { kind: 'text', body: numbered(info, buttons) };
};

/**
 * The label on this card's list opener.
 *
 * `fit` answers with an empty line for text that is only spaces, and Meta
 * refuses an empty opener, so a blank falls back to the shared label rather
 * than being sent as nothing.
 */
function openerOf(card) {
  return fit((card.openLabel || '').trim() || LIST_OPEN_LABEL, LIST_BUTTON_LABEL);
}

/** The message body, which cannot be empty: Meta rejects a blank one. */
function bodyText(info, card) {
  const text = clip(info, BODY_CHARS);
  if (text.length > 0) return text;
  return fit(card.title, BODY_CHARS) || card.title.slice(0, BODY_CHARS);
}

function headerOf(card, mode) {
  // `title` is used when the pictures travel as their own messages: putting one
  // of them here would show the same picture twice.
  const picture = mode === 'photo' ? card.imageUrls[0] : undefined;
  if (picture) return { type: 'image', image: { link: picture } };

  // Otherwise the card's name becomes a text header, which is where a menu
  // heading belongs. Omitted entirely when there is nothing to say.
  const title = fit(card.title, HEADER_CHARS);
  return title.length > 0 ? { type: 'text', text: title } : null;
}

/**
 * The fallback. Same order as the buttons, so "2" is the second one — the
 * numbering is not decoration, it is the routing key when the structure could
 * not be sent.
 */
const numbered = (info, buttons) => {
  const picks = buttons.map((button, at) => `${at + 1}) ${fit(button.label, 80)}`);
  const parts = [info, picks.join('\n'), NUMBERED_HINT].filter((part) => part.trim().length > 0);
  return clip(parts.join('\n\n'), TEXT_CHARS);
};

/**
 * Every option on its own line, in the order the customer sees them.
 *
 * The same list as `numbered`, without the numbers: the customer answers with
 * the name printed beside the bullet, and a typed name routes by the card's own
 * buttons, so the order still decides where each line leads.
 */
const bulleted = (info, buttons) => {
  const picks = buttons.map((button) => `${BULLET} ${fit(button.label, 80)}`);
  const parts = [info, picks.join('\n')].filter((part) => part.trim().length > 0);
  return clip(parts.join('\n\n'), TEXT_CHARS);
};

/**
 * One line, at most `max` characters, cut at a word boundary.
 *
 * Titles are single-line by Meta's rules, so runs of whitespace become one
 * space. A cut that leaves a trailing comma or dash reads like a typo, so those
 * go too.
 */
const fit = (text, max) => {
  const clean = String(text || '').replace(/\s+/gu, ' ').trim();
  if (clean.length <= max) return clean;
  return cutAt(clean, max).replace(/[\s,;:.\u00b7\-\u2013\u2014]+$/u, '');
};

/**
 * The same cut, but newlines survive: a card's information is allowed to be
 * paragraphs, and reflowing it into one line would destroy a price list.
 */
const clip = (text, max) => {
  const clean = String(text || '').trim();
  return clean.length <= max ? clean : cutAt(clean, max);
};

function cutAt(text, max) {
  const window = text.slice(0, max + 1);
  const space = window.lastIndexOf(' ');

  // No space to cut on — a single long word or URL — so the cut is hard.
  return (space > 0 ? window.slice(0, space) : text.slice(0, max)).trim();
}

module.exports = {
  MAX_BUTTONS,
  MAX_LIST_ROWS,
  LIST_OPEN_LABEL,
  NUMBERED_HINT,
  deliverCard,
  renderCard,
  numbered,
  bulleted,
  fit,
  clip,
};
