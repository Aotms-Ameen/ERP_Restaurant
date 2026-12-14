// Meta's vocabulary, in the words the screen uses.
//
// Everything here renders after a client fetch, so locale-dependent formatting
// is safe: there is no server pass to disagree with.

import { formatMoney } from './money';

const CATEGORY_LABELS = {
  AUTHENTICATION: 'Authentication',
  MARKETING: 'Marketing',
  UTILITY: 'Utility',
};

/**
 * Review states. Meta's names are stable; anything new is humanised rather
 * than hidden, so a status this build has not seen still reads as a word.
 */
const STATUS_LABELS = {
  APPROVED: 'Approved',
  PENDING: 'In review',
  REJECTED: 'Rejected',
  PAUSED: 'Paused',
  DISABLED: 'Disabled',
  DELETED: 'Deleted',
  PENDING_DELETION: 'Pending deletion',
  IN_APPEAL: 'In appeal',
  FLAGGED: 'Flagged',
  LIMIT_EXCEEDED: 'Limit exceeded',
};

const TONE_BY_STATUS = {
  APPROVED: 'ok',
  PENDING: 'waiting',
  IN_APPEAL: 'waiting',
  REJECTED: 'bad',
  DISABLED: 'bad',
  FLAGGED: 'bad',
  PAUSED: 'muted',
  DELETED: 'muted',
  PENDING_DELETION: 'muted',
};

export function categoryLabel(category) {
  return CATEGORY_LABELS[category] ?? category;
}

export function statusLabel(status) {
  return STATUS_LABELS[status] ?? humanise(status);
}

export function statusTone(status) {
  return TONE_BY_STATUS[status] ?? 'muted';
}

/**
 * The pill and its dot, in the palette the rest of the dashboard uses. Shared
 * by every place that shows a review state, so the list and the detail screen
 * cannot drift into two different greens.
 */
export const STATUS_TONE_CLASS = {
  ok: 'gl-badge gl-badge--success',
  waiting: 'gl-badge gl-badge--warning',
  bad: 'gl-badge gl-badge--error',
  muted: 'gl-badge gl-badge--neutral',
};

export const STATUS_TONE_DOT = {
  ok: 'var(--gl-success)',
  waiting: 'var(--gl-warning)',
  bad: 'var(--gl-error)',
  muted: 'var(--gl-ink-faint)',
};

/** Money in Meta's own currency. A null is a dash, never a zero. */
export function moneyLabel(value, currency) {
  return formatMoney(value, currency);
}

/** Only an approved template can be sent to a customer. */
export function isSendable(status) {
  return status === 'APPROVED';
}

const VARIABLE = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/**
 * Every distinct `{{token}}` across the given fields, in first-appearance
 * order. Examples must cover these, so the builder and the preview both ask
 * this one function.
 */
export function variablesOf(...texts) {
  const found = new Set();

  for (const text of texts) {
    if (!text) continue;

    for (const match of text.matchAll(VARIABLE)) {
      found.add(match[1]);
    }
  }

  return [...found];
}

/** Replaces each `{{token}}` with its example, leaving unfilled ones visible. */
export function fillVariables(text, examples) {
  return text.replace(VARIABLE, (whole, token) => {
    const example = examples[token]?.trim();

    return example ? example : whole;
  });
}

/** `16 Nov` — the list shows when the row last changed in Meta. */
export function updatedLabel(iso, now = Date.now()) {
  const at = new Date(iso).getTime();
  const delta = Math.max(0, now - at);
  const hour = 3_600_000;

  if (delta < hour) return `${Math.max(1, Math.floor(delta / 60_000))}m ago`;
  if (delta < 24 * hour) return `${Math.floor(delta / hour)}h ago`;

  return new Date(at).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
  });
}

function humanise(status) {
  const words = String(status || '').toLowerCase().replace(/_/g, ' ');

  return words.charAt(0).toUpperCase() + words.slice(1);
}
