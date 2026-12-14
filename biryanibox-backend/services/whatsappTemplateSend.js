// Turning an approved template into a send.
//
// `components` is the array Meta accepted at creation, so a send fills that
// array rather than rebuilding it: the tokens come from the text Meta actually
// approved, which means a template edited in Meta's console cannot disagree
// with what this file produces.
//
// Send components use lowercase `type` names — that is the shape the Messages
// API documents, and it differs from the uppercase names creation takes.

const VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** Header formats whose parameter is a file rather than a string. */
const MEDIA_HEADERS = new Set(['IMAGE', 'VIDEO', 'DOCUMENT']);

/**
 * The parts of a template a send has to fill. Everything is read defensively: a
 * row synced from Meta may have been written before a field existed.
 */
const shapeOf = (components) => {
  const list = Array.isArray(components) ? components : [];
  const headerComponent = find(list, 'HEADER');

  const header = textOf(headerComponent);
  const headerFormat = formatOf(headerComponent);
  const body = textOf(find(list, 'BODY')) ?? '';
  const footer = textOf(find(list, 'FOOTER'));

  // Meta addresses a button by its position in the BUTTONS array, and only a
  // URL button whose address ends in a variable owes a send-time parameter.
  const urlButtons = list
    .flatMap((component) => (record(component)?.type === 'BUTTONS' ? asArray(record(component)?.buttons) : []))
    .flatMap((button, index) => {
      const entry = record(button);

      if (entry?.type !== 'URL' || typeof entry.url !== 'string' || !entry.url) return [];

      return [{
        index,
        url: entry.url,
        // The words on the button, so a screen can say which link it is
        // asking for instead of showing only its address.
        text: typeof entry.text === 'string' && entry.text.trim() ? entry.text.trim() : null,
        hasVariable: variablesIn(entry.url).length > 0,
      }];
    });

  return {
    header,
    headerFormat,
    body,
    footer,
    // One entry per token: Meta fills a header and a body from the same
    // namespace, so `{{1}}` in both is one value, not two to ask for.
    tokens: [...new Set([...variablesIn(header ?? ''), ...variablesIn(body)])],
    urlButtons,
  };
};

/**
 * Everything that would make Meta refuse the send, in the order the composer
 * should list it. Returning the list rather than throwing keeps this module
 * free of HTTP concerns, exactly like `whatsappTemplatePayload.js`.
 */
const problemsIn = ({ shape, values, buttonUrls }) => {
  const problems = [];

  for (const token of shape.tokens) {
    if (!values[token]?.trim()) problems.push(`Fill in {{${token}}}.`);
  }

  for (const button of shape.urlButtons) {
    if (!button.hasVariable) continue;

    const url = buttonUrls[String(button.index)]?.trim() ?? '';

    if (!url) {
      problems.push(`Fill in the link for the “${button.url}” button.`);
    } else if (!/^https?:\/\//i.test(url)) {
      problems.push('A button link needs to start with http:// or https://.');
    }
  }

  return problems;
};

/**
 * The one thing `problemsIn` cannot see: a media header is owed a file, and a
 * draft has none until send time. Returning the sentence keeps the caller free
 * to raise it as a 409 (inbox) or a failed recipient (campaign).
 */
const headerMediaProblem = (shape, link) => {
  if (!MEDIA_HEADERS.has(shape.headerFormat ?? '')) return null;

  if (shape.headerFormat !== 'IMAGE') {
    return `This template's header is a ${String(shape.headerFormat).toLowerCase()}, which cannot be sent from here yet.`;
  }

  return link
    ? null
    : 'This template\'s header is an image, but no image is stored for this template here. Meta rejects a template send whose image header is empty.';
};

/** The send payload, once `problemsIn` has returned nothing. */
const buildMessage = ({ shape, format, values, buttonUrls = {}, headerImage = null }) => {
  const components = [];
  const headerTokens = variablesIn(shape.header ?? '');

  // A media header is one parameter holding the file's link. It replaces the
  // text parameter, never joins it: Meta refuses a header with both.
  if (shape.headerFormat === 'IMAGE' && headerImage) {
    components.push({
      type: 'header',
      parameters: [{ type: 'image', image: { link: String(headerImage).trim() } }],
    });
  } else if (headerTokens.length > 0) {
    components.push({
      type: 'header',
      parameters: headerTokens.map((token) => textParam(token, values[token], format)),
    });
  }

  const bodyTokens = variablesIn(shape.body);

  if (bodyTokens.length > 0) {
    components.push({
      type: 'body',
      parameters: bodyTokens.map((token) => textParam(token, values[token], format)),
    });
  }

  for (const button of shape.urlButtons) {
    if (!button.hasVariable) continue;

    const url = buttonUrls[String(button.index)]?.trim();
    if (!url) continue;

    components.push({
      type: 'button',
      sub_type: 'url',
      index: String(button.index),
      parameters: [{ type: 'text', text: url }],
    });
  }

  return { components, body: readable(shape, values) };
};

/**
 * Named parameters carry their token; positional ones are filled in the order
 * Meta expects, which is why the tokens above are read in appearance order.
 */
const textParam = (token, value, format) => {
  const text = value?.trim() ?? '';

  return format === 'NAMED'
    ? { type: 'text', parameter_name: token, text }
    : { type: 'text', text };
};

/**
 * The message as the customer reads it. Sent, approved bodies keep their
 * `{{n}}` tokens, so the bubble would show placeholders without this.
 */
const readable = (shape, values) => {
  const text = (value) =>
    (value ?? '').replace(VARIABLE, (whole, token) => {
      const filled = values[token]?.trim();
      return filled ? filled : whole;
    });

  return [text(shape.header), text(shape.body), text(shape.footer)]
    .map((part) => part.trim())
    .filter(Boolean)
    .join('\n\n');
};

const variablesIn = (text) => {
  const found = new Set();

  for (const match of String(text ?? '').matchAll(VARIABLE)) found.add(match[1]);

  return [...found];
};

const find = (list, type) => list.find((component) => record(component)?.type === type);

const record = (value) =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value : null;

const asArray = (value) => (Array.isArray(value) ? value : []);

const textOf = (value) => {
  const text = record(value)?.text;

  return typeof text === 'string' && text.trim() ? text : null;
};

const formatOf = (value) => {
  const format = record(value)?.format;

  return typeof format === 'string' && format.trim() ? format.trim().toUpperCase() : null;
};

module.exports = {
  shapeOf,
  problemsIn,
  headerMediaProblem,
  buildMessage,
};
