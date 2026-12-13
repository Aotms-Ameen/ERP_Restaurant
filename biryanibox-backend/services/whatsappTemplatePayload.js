// Meta's template wire format, in one place.
//
// The API takes a friendly draft (a headline, a body, buttons, one map of
// example values) and this file turns it into the `components` array Meta
// accepts. Keeping the translation here means the service never assembles JSON,
// and the same rules can be re-read when a rejection is investigated.
//
// Two shapes matter and are easy to get wrong:
// - positional examples are a *nested* array (`body_text: [[…]]`), because Meta
//   allows several example sets; named examples are objects with `param_name`.
// - a text header carries at most one variable, while a body carries many.

/** Meta's published limits, named so the validator and the UI agree. */
const TEMPLATE_LIMITS = {
  nameMax: 512,
  headerMax: 60,
  bodyMax: 1024,
  footerMax: 60,
  buttonsMax: 10,
  buttonTextMax: 25,
  quickReplyMax: 10,
  urlMax: 2,
  phoneMax: 1,
  copyCodeMax: 1,
  copyCodeExampleMax: 20,
};

const NAME = /^[a-z0-9_]+$/;
const VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** Every `{{token}}` in a string, in the order it appears, duplicates kept. */
const variablesIn = (text) => {
  const found = [];

  for (const match of String(text || '').matchAll(VARIABLE)) {
    found.push(match[1]);
  }

  return found;
};

/**
 * Everything Meta would reject, said in terms of the form.
 *
 * Returned as a list rather than thrown one at a time: a customer who used
 * `{{First Name}}` in three places should see one reply that names all three,
 * not three round trips.
 */
const problemsIn = (draft) => {
  const problems = [];

  const name = String(draft.name || '').trim();
  const body = String(draft.body || '').trim();
  const header = String(draft.header || '').trim();
  const footer = String(draft.footer || '').trim();
  const buttons = draft.buttons || [];
  const examples = draft.examples || {};
  const image = draft.headerFormat === 'IMAGE';

  if (!NAME.test(name) || name.length > TEMPLATE_LIMITS.nameMax) {
    problems.push(
      `The name may only use lowercase letters, numbers and underscores, up to ${TEMPLATE_LIMITS.nameMax} characters.`,
    );
  }

  if (!body) {
    problems.push('A body is required — it is the only mandatory component.');
  } else if (body.length > TEMPLATE_LIMITS.bodyMax) {
    problems.push(`The body is ${body.length} characters; Meta allows ${TEMPLATE_LIMITS.bodyMax}.`);
  }

  if (image) {
    // An image header has no text at all, so the length rule below does not
    // apply to it — but Meta will refuse the template without a sample. The
    // client names the stored copy; the service mints the handle it needs.
    if (!String(draft.mediaPath || '').trim() && !String(draft.headerHandle || '').trim()) {
      problems.push("Upload the image this template's header will show.");
    }
  } else if (header.length > TEMPLATE_LIMITS.headerMax) {
    problems.push(`The header is ${header.length} characters; Meta allows ${TEMPLATE_LIMITS.headerMax}.`);
  }

  if (footer.length > TEMPLATE_LIMITS.footerMax) {
    problems.push(`The footer is ${footer.length} characters; Meta allows ${TEMPLATE_LIMITS.footerMax}.`);
  }

  const headerVariables = image ? [] : variablesIn(header);

  if (headerVariables.length > 1) {
    problems.push('A text header supports one variable. Move the rest into the body.');
  }

  const variables = [...new Set([...headerVariables, ...variablesIn(body)])];

  for (const variable of variables) {
    if (draft.parameterFormat === 'POSITIONAL' && !/^\d+$/.test(variable)) {
      problems.push(
        `{{${variable}}} is not a positional variable. Use {{1}}, {{2}}, … or switch the format to named.`,
      );
    }

    if (draft.parameterFormat === 'NAMED' && !/^[a-z][a-z0-9_]*$/.test(variable)) {
      problems.push(
        `{{${variable}}} is not a named variable. Use lowercase letters, numbers and underscores.`,
      );
    }

    if (!String(examples[variable] || '').trim()) {
      problems.push(`Give an example value for {{${variable}}}.`);
    }
  }

  if (draft.parameterFormat === 'POSITIONAL' && variables.length > 0) {
    const indexes = variables.map(Number).sort((a, b) => a - b);

    if (indexes[0] !== 1 || indexes[indexes.length - 1] !== indexes.length) {
      problems.push('Positional variables must run from {{1}} upwards with no gaps.');
    }
  }

  problems.push(...buttonProblems(buttons));

  return problems;
};

const buttonProblems = (buttons) => {
  const problems = [];

  if (buttons.length > TEMPLATE_LIMITS.buttonsMax) {
    problems.push(`A template allows ${TEMPLATE_LIMITS.buttonsMax} buttons in total.`);
  }

  const count = (type) => buttons.filter((button) => button.type === type).length;

  if (count('QUICK_REPLY') > TEMPLATE_LIMITS.quickReplyMax) {
    problems.push(`A template allows ${TEMPLATE_LIMITS.quickReplyMax} quick replies.`);
  }

  if (count('URL') > TEMPLATE_LIMITS.urlMax) {
    problems.push(`A template allows ${TEMPLATE_LIMITS.urlMax} URL buttons.`);
  }

  if (count('PHONE_NUMBER') > TEMPLATE_LIMITS.phoneMax) {
    problems.push('A template allows one phone number button.');
  }

  if (count('COPY_CODE') > TEMPLATE_LIMITS.copyCodeMax) {
    problems.push('A template allows one copy code button.');
  }

  for (const button of buttons) {
    const text = String(button.text || '').trim();

    if (button.type !== 'COPY_CODE') {
      if (!text) {
        problems.push(`Every ${button.type} button needs a label.`);
      } else if (text.length > TEMPLATE_LIMITS.buttonTextMax) {
        problems.push(`Button labels are limited to ${TEMPLATE_LIMITS.buttonTextMax} characters.`);
      }
    }

    if (button.type === 'URL') {
      const url = String(button.url || '').trim();

      if (!/^https?:\/\//i.test(url)) {
        problems.push('A URL button needs an address starting with http:// or https://.');
      }

      const variables = variablesIn(url);

      if (variables.length > 1) {
        problems.push('A URL button supports one variable.');
      }

      if (variables.length === 1 && !String(button.urlExample || '').trim()) {
        problems.push("Give an example address for the URL button's variable.");
      }
    }

    if (button.type === 'PHONE_NUMBER' && !String(button.phoneNumber || '').trim()) {
      problems.push('A phone number button needs the number to dial.');
    }

    if (button.type === 'COPY_CODE') {
      const example = String(button.codeExample || '').trim();

      if (!example) {
        problems.push('A copy code button needs the code it copies.');
      } else if (example.length > TEMPLATE_LIMITS.copyCodeExampleMax) {
        problems.push(`The copied code is limited to ${TEMPLATE_LIMITS.copyCodeExampleMax} characters.`);
      }
    }
  }

  return problems;
};

/** The `components` array, in the order Meta documents: header, body, footer, buttons. */
const buildComponents = (draft) => {
  const components = [];

  const header = String(draft.header || '').trim();
  const body = String(draft.body || '').trim();
  const footer = String(draft.footer || '').trim();
  const buttons = draft.buttons || [];
  const examples = draft.examples || {};
  const named = draft.parameterFormat === 'NAMED';
  const image = draft.headerFormat === 'IMAGE';

  if (image) {
    // Meta's own shape for a sample: one handle in an array. It is not a URL —
    // it is the reference the Resumable Upload API returned.
    components.push({
      type: 'HEADER',
      format: 'IMAGE',
      example: { header_handle: [String(draft.headerHandle || '').trim()] },
    });
  } else if (header) {
    const variables = variablesIn(header);

    components.push({
      type: 'HEADER',
      format: 'TEXT',
      text: header,
      ...(variables.length > 0
        ? {
            example: named
              ? {
                  header_text_named_params: variables.map((variable) => ({
                    param_name: variable,
                    example: examples[variable],
                  })),
                }
              : { header_text: variables.map((variable) => examples[variable]) },
          }
        : {}),
    });
  }

  const bodyVariables = variablesIn(body);

  components.push({
    type: 'BODY',
    text: body,
    ...(bodyVariables.length > 0
      ? {
          example: named
            ? {
                body_text_named_params: bodyVariables.map((variable) => ({
                  param_name: variable,
                  example: examples[variable],
                })),
              }
            : // One example set, hence the extra array level.
              { body_text: [bodyVariables.map((variable) => examples[variable])] },
        }
      : {}),
  });

  if (footer) {
    components.push({ type: 'FOOTER', text: footer });
  }

  if (buttons.length > 0) {
    components.push({ type: 'BUTTONS', buttons: buttons.map(buttonPayload) });
  }

  return components;
};

const buttonPayload = (button) => {
  const text = String(button.text || '').trim();

  if (button.type === 'URL') {
    const url = String(button.url || '').trim();
    const example = String(button.urlExample || '').trim();

    return {
      type: 'URL',
      text,
      url,
      // Meta wants the *rendered* address, not the pattern, so the variable is
      // substituted here: `https://shop.example/{{1}}` + `1041` →
      // `https://shop.example/1041`.
      ...(variablesIn(url).length > 0 && example
        ? { example: [url.replace(/\{\{\s*1\s*\}\}/, example)] }
        : {}),
    };
  }

  if (button.type === 'PHONE_NUMBER') {
    return { type: 'PHONE_NUMBER', text, phone_number: String(button.phoneNumber || '').trim() };
  }

  if (button.type === 'COPY_CODE') {
    return { type: 'COPY_CODE', example: String(button.codeExample || '').trim() };
  }

  return { type: 'QUICK_REPLY', text };
};

/**
 * The mirror columns, read back out of a component array.
 *
 * Campaigns and the inbox composer select a template by its flat columns, so
 * every write of `components` rewrites them in the same breath. Reading them
 * back here — rather than rebuilding them from the form — is what keeps the
 * row from drifting away from the message Meta actually holds.
 */
const partsOf = (components) => {
  const parts = Array.isArray(components) ? components : [];
  const find = (type) => parts.find((part) => String(part?.type || '').toUpperCase() === type) || {};

  const header = find('HEADER');
  const body = find('BODY');
  const footer = find('FOOTER');
  const buttons = find('BUTTONS');

  const headerFormat = String(header.format || 'NONE').toUpperCase();
  const text = String(body.text || '');

  const variables = [];
  for (const source of [body.text, header.text]) {
    for (const match of String(source || '').matchAll(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g)) {
      variables.push(match[1]);
    }
  }

  return {
    headerFormat: ['TEXT', 'IMAGE', 'VIDEO', 'DOCUMENT', 'LOCATION'].includes(headerFormat)
      ? headerFormat
      : 'NONE',
    header: headerFormat === 'TEXT' ? String(header.text || '') : headerFormat === 'NONE' ? '' : `[${headerFormat}]`,
    body: text,
    footer: String(footer.text || ''),
    variables: [...new Set(variables)],
    buttons: Array.isArray(buttons.buttons) ? buttons.buttons : [],
    bodyExamples: bodyExamplesOf(body),
  };
};

/** Positional examples are nested; named ones carry their own key. */
const bodyExamplesOf = (body) => {
  const example = body?.example || {};

  if (Array.isArray(example.body_text) && Array.isArray(example.body_text[0])) {
    return example.body_text[0].map((value) => String(value ?? ''));
  }

  if (Array.isArray(example.body_text_named_params)) {
    return example.body_text_named_params.map((row) => String(row?.example ?? ''));
  }

  return [];
};

module.exports = {
  TEMPLATE_LIMITS,
  variablesIn,
  problemsIn,
  buildComponents,
  partsOf,
};
