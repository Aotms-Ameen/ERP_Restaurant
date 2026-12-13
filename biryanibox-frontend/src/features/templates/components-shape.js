const VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/**
 * A template's text, with the values a send would put in place of its tokens.
 * A token with no value stays as it was, so a preview never hides a gap.
 */
export function fillTemplate(text, values) {
  if (typeof text !== 'string') return '';

  return text.replace(VARIABLE, (whole, token) => {
    const value = String(values?.[token] ?? '').trim();
    return value ? value : whole;
  });
}

/**
 * Meta's components array, read back into the four things a template is.
 *
 * The list stores exactly what Meta holds — including media headers, which
 * carry no text at all — so this reader reports what is there and says
 * nothing about what should be. `headerKind` is how a card can say "image
 * header" instead of drawing an empty line.
 */

const EMPTY = {
  header: null,
  headerKind: null,
  body: '',
  footer: null,
  buttons: [],
};

function textOf(value) {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function record(value) {
  return typeof value === 'object' && value !== null ? value : null;
}

export function templateParts(components) {
  if (!Array.isArray(components)) return EMPTY;

  const parts = { ...EMPTY, buttons: [] };

  for (const entry of components) {
    const component = record(entry);
    if (!component) continue;

    const type = String(component.type ?? '').toUpperCase();

    if (type === 'HEADER') {
      const format = String(component.format ?? 'TEXT').toUpperCase();
      parts.headerKind = format;
      parts.header = format === 'TEXT' ? textOf(component.text) : null;
      continue;
    }

    if (type === 'BODY') {
      parts.body = textOf(component.text) ?? '';
      continue;
    }

    if (type === 'FOOTER') {
      parts.footer = textOf(component.text);
      continue;
    }

    if (type === 'BUTTONS' && Array.isArray(component.buttons)) {
      parts.buttons = component.buttons.flatMap((entry) => {
        const button = record(entry);
        if (!button) return [];

        const kind = String(button.type ?? '').toUpperCase();
        if (!kind) return [];

        return [{ type: kind, text: textOf(button.text) }];
      });
    }
  }

  return parts;
}

/**
 * The URL buttons a send has to fill. Meta addresses a button by its position
 * in the BUTTONS array, and only an address ending in a variable is owed a
 * send-time value — a fixed link is opened as approved.
 */
export function urlButtonsOf(components) {
  if (!Array.isArray(components)) return [];

  const parts = components.filter((entry) => String(record(entry)?.type ?? '').toUpperCase() === 'BUTTONS');

  return parts.flatMap((part) =>
    (Array.isArray(part.buttons) ? part.buttons : []).flatMap((entry, index) => {
      const button = record(entry);

      if (String(button?.type ?? '').toUpperCase() !== 'URL' || !button.url) return [];

      return [{ index, url: button.url, hasVariable: /\{\{\s*[A-Za-z0-9_]+\s*\}\}/.test(button.url) }];
    }),
  );
}

/**
 * The words on a button, with WhatsApp's own fallbacks: Meta labels a copy-code
 * button for you, and a bare link or call button still needs something to say.
 */
export function buttonLabel(button) {
  if (button.type === 'COPY_CODE') return 'Copy code';
  if (button.type === 'PHONE_NUMBER') return button.text?.trim() || 'Call';
  if (button.type === 'URL') return button.text?.trim() || 'Open link';

  return button.text?.trim() || 'Quick reply';
}
