/**
 * What Meta will accept, checked before the Graph call.
 *
 * Meta rejects a template as a whole, so a submission that fails on the fourth
 * field teaches the operator one thing per round trip. Everything here returns
 * *all* violations at once, tagged with the field that caused them, so the
 * editor can mark each input and the operator fixes the form once.
 */

const CATEGORIES = ['MARKETING', 'UTILITY', 'AUTHENTICATION'];
const MEDIA_TYPES = ['IMAGE', 'VIDEO', 'DOCUMENT'];
const HEADER_TYPES = ['NONE', 'TEXT', ...MEDIA_TYPES, 'LOCATION'];

const NAME_RE = /^[a-z0-9_]+$/;
const LANGUAGE_RE = /^[a-z]{2,3}(_[A-Z]{2})?$/;
const PLACEHOLDER_RE = /\{\{\s*(\d+)\s*\}\}/g;

const placeholdersIn = (text) => [...String(text || '').matchAll(PLACEHOLDER_RE)].map((hit) => Number(hit[1]));

const asButtons = (value) => (Array.isArray(value) ? value : []);

/**
 * `{{1}}…{{n}}` with no gaps and nothing before or after them: Meta fills by
 * position, so a body starting with a variable has nothing to anchor it.
 */
const checkBodyVariables = (body, errors) => {
  const used = placeholdersIn(body);

  if (used.some((index) => index === 0)) {
    errors.push({ field: 'body', message: 'Placeholders start at {{1}} — {{0}} does not exist' });
  }

  const unique = [...new Set(used)].sort((a, b) => a - b);
  if (unique.length) {
    const missing = [];
    for (let index = 1; index <= unique[unique.length - 1]; index += 1) {
      if (!unique.includes(index)) missing.push(`{{${index}}}`);
    }
    if (missing.length) {
      errors.push({ field: 'body', message: `Numbering must run 1, 2, 3… — ${missing.join(', ')} missing` });
    }
  }

  const trimmed = String(body || '').trim();
  if (/^\{\{/.test(trimmed)) errors.push({ field: 'body', message: 'A body cannot start with a placeholder' });
  if (/\}\}$/.test(trimmed)) errors.push({ field: 'body', message: 'A body cannot end with a placeholder' });

  return unique;
};

const checkButtons = (buttons, errors) => {
  const list = asButtons(buttons);
  if (list.length > 10) errors.push({ field: 'buttons', message: 'Meta allows at most 10 buttons' });

  const quickReplies = list.filter((button) => String(button?.type || '').toUpperCase() === 'QUICK_REPLY');
  if (quickReplies.length > 3) errors.push({ field: 'buttons', message: 'At most 3 quick replies' });

  for (const button of list) {
    const type = String(button?.type || '').toUpperCase();
    const text = String(button?.text || '').trim();
    if (!text) errors.push({ field: 'buttons', message: 'Every button needs text' });
    else if (text.length > 25) errors.push({ field: 'buttons', message: 'Button text is limited to 25 characters' });

    if (type === 'URL' || type === 'PHONE_NUMBER') {
      if (!String(button?.url || button?.phone || '').trim()) {
        errors.push({ field: 'buttons', message: `A ${type.toLowerCase()} button needs its ${type === 'URL' ? 'URL' : 'number'}` });
      }
    }
    if (type === 'URL' && String(button?.url || '').includes('{{')) {
      const url = String(button.url);
      if (!/\{\{\s*1\s*\}\}$/.test(url)) {
        errors.push({ field: 'buttons', message: 'A URL button may only take {{1}}, at the very end' });
      }
    }
  }
};

/**
 * @returns {{field: string, message: string}[]} empty when the template is submit-ready
 */
const validate = (template = {}) => {
  const errors = [];

  const name = String(template.name || '').trim();
  if (!name) errors.push({ field: 'name', message: 'A template needs a name' });
  else if (name.length > 512) errors.push({ field: 'name', message: 'The name is limited to 512 characters' });
  else if (!NAME_RE.test(name)) errors.push({ field: 'name', message: 'Use lowercase letters, digits and underscores only' });
  else if (name.endsWith('_')) errors.push({ field: 'name', message: 'The name cannot end with an underscore' });

  const language = String(template.language || '').trim();
  if (!language) errors.push({ field: 'language', message: 'Pick a language' });
  else if (!LANGUAGE_RE.test(language)) errors.push({ field: 'language', message: 'Use a language code such as en, en_US or hi' });

  const category = String(template.category || '').toUpperCase();
  if (!CATEGORIES.includes(category)) {
    errors.push({ field: 'category', message: `Category must be one of ${CATEGORIES.join(', ')}` });
  }

  const headerType = String(template.header_type || 'NONE').toUpperCase();
  if (!HEADER_TYPES.includes(headerType)) {
    errors.push({ field: 'header_type', message: `Header type must be one of ${HEADER_TYPES.join(', ')}` });
  }

  const header = String(template.header || '');
  if (headerType === 'TEXT') {
    if (!header.trim()) errors.push({ field: 'header', message: 'A text header needs its text' });
    if (header.length > 60) errors.push({ field: 'header', message: 'A header is limited to 60 characters' });
    if (placeholdersIn(header).length > 1) errors.push({ field: 'header', message: 'A header takes at most one placeholder' });
  }
  if (MEDIA_TYPES.includes(headerType) && !template.header_media_path && !template.header_media_id) {
    errors.push({ field: 'header_media_path', message: `Upload the ${headerType.toLowerCase()} this header will carry` });
  }

  const body = String(template.body || '');
  if (!body.trim()) errors.push({ field: 'body', message: 'A template needs a body' });
  else if (body.length > 1024) errors.push({ field: 'body', message: 'The body is limited to 1024 characters' });
  const bodyVariables = checkBodyVariables(body, errors);

  const footer = String(template.footer || '');
  if (footer.length > 60) errors.push({ field: 'footer', message: 'A footer is limited to 60 characters' });
  if (footer.includes('{{')) errors.push({ field: 'footer', message: 'A footer cannot contain placeholders' });

  checkButtons(template.buttons, errors);

  // Meta refuses a template whose body has placeholders and no samples, and the
  // refusal names no field, so it is caught here instead.
  const examples = Array.isArray(template.body_examples) ? template.body_examples : [];
  if (bodyVariables.length && examples.filter((value) => String(value || '').trim()).length < bodyVariables.length) {
    errors.push({
      field: 'body_examples',
      message: `Give one sample value for each of the ${bodyVariables.length} placeholder${bodyVariables.length === 1 ? '' : 's'}`,
    });
  }

  return errors;
};

const withExample = (examples) => {
  const values = (Array.isArray(examples) ? examples : []).map((value) => String(value ?? '').trim());
  return values.length ? { body_text: [values] } : undefined;
};

/** The component array Meta wants, in the order it wants them. */
const components = (template, { headerHandle } = {}) => {
  const headerType = String(template.header_type || 'NONE').toUpperCase();
  const header = String(template.header || '');
  const footer = String(template.footer || '');
  const buttons = asButtons(template.buttons);

  const parts = [];

  if (headerType === 'TEXT' && header.trim()) {
    const sample = placeholdersIn(header).length ? { header_text: [String(template.name || 'header sample')] } : undefined;
    parts.push({ type: 'HEADER', format: 'TEXT', text: header, ...(sample ? { example: sample } : {}) });
  }

  if (MEDIA_TYPES.includes(headerType) && headerHandle) {
    parts.push({ type: 'HEADER', format: headerType, example: { header_handle: [headerHandle] } });
  }

  if (headerType === 'LOCATION') {
    // A location header needs no file: Meta asks for the pin at send time.
    parts.push({ type: 'HEADER', format: 'LOCATION' });
  }

  parts.push({ type: 'BODY', text: String(template.body || ''), ...(withExample(template.body_examples) ? { example: withExample(template.body_examples) } : {}) });

  if (footer.trim()) parts.push({ type: 'FOOTER', text: footer });

  if (buttons.length) {
    parts.push({
      type: 'BUTTONS',
      buttons: buttons.map((button) => {
        const type = String(button?.type || 'QUICK_REPLY').toUpperCase();
        const text = String(button?.text || '').slice(0, 25);
        if (type === 'URL') return { type: 'URL', text, url: String(button?.url || '') };
        if (type === 'PHONE_NUMBER') return { type: 'PHONE_NUMBER', text, phone_number: String(button?.phone || '') };
        return { type: 'QUICK_REPLY', text };
      }),
    });
  }

  return parts;
};

/**
 * Meta's answer onto the two columns this table keeps. The local workflow is
 * only moved when Meta has actually said something about the template.
 */
const mapMetaStatus = (item) => {
  const metaStatus = String(item?.status || '').toUpperCase();
  const reason = Array.isArray(item?.rejected_reason) ? item.rejected_reason.join(', ') : item?.rejected_reason || null;

  const map = {
    APPROVED: 'approved',
    REJECTED: 'rejected',
    PAUSED: 'paused',
    DISABLED: 'paused',
    PENDING: 'submitted',
    IN_APPEAL: 'submitted',
    PENDING_DELETION: 'submitted',
  };

  return {
    meta_status: metaStatus || null,
    status: map[metaStatus] || null,
    rejected_reason: metaStatus === 'REJECTED' || metaStatus === 'PAUSED' || metaStatus === 'DISABLED' ? reason : null,
    synced_at: new Date(),
  };
};

/** A draft that shares a name would collide, so a clone always gets its own. */
const cloneName = (name, taken = []) => {
  const base = String(name || 'template').replace(/[^a-z0-9_]/gi, '_').toLowerCase().slice(0, 480) || 'template';
  let index = 1;
  let candidate = `${base}_copy`;
  while (taken.includes(candidate)) {
    index += 1;
    candidate = `${base}_copy_${index}`;
  }
  return candidate;
};

module.exports = {
  CATEGORIES,
  HEADER_TYPES,
  MEDIA_TYPES,
  placeholdersIn,
  validate,
  components,
  mapMetaStatus,
  cloneName,
};
