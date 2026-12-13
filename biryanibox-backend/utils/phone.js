// One rule for turning a typed number into a WhatsApp id.
//
// A campaign audience and a leads import both accept the same spreadsheet, so
// they must normalise it the same way — otherwise the same file would land two
// different rows for one person. `+91 98765 43210` → `919876543210`.

/**
 * A leading `00` is the international prefix in most of the world and a single
 * leading `0` is a national trunk prefix, so both are dropped: keeping them
 * would address a number that does not exist. Nothing else is guessed — a
 * number without its country code is the workspace's to correct, because
 * inventing a country would send a real message to a stranger.
 */
function normaliseWaId(raw) {
  const compact = String(raw || '').trim().replace(/[\s()\-.\u00a0]/g, '');

  if (!/^\+?\d[\d\s()\-.]*$/.test(compact)) return null;

  let digits = compact.replace(/\D/g, '');

  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = digits.replace(/^0+/, '');

  if (digits.length < 6 || digits.length > 15) return null;

  return digits;
}

module.exports = { normaliseWaId };
