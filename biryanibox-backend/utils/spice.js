// The old Mongoose schema stored heat as a word ("mild" / "medium" / "hot") on
// `orders.spiceness`, while menu items use an integer 0–3. Both routes accept
// either shape from clients and persist the word, so historical rows and new
// numeric pickers read the same to every consumer.
const SPICE_WORDS = ['none', 'mild', 'medium', 'hot'];

const normalizeSpiceWord = (input) => {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return SPICE_WORDS[Math.min(SPICE_WORDS.length - 1, Math.max(0, Math.round(input)))];
  }
  const word = String(input ?? '').trim().toLowerCase();
  if (!word) return 'medium';
  if (SPICE_WORDS.includes(word)) return word;
  if (['no heat', 'no', 'zero', 'american', 'plain', '0'].includes(word)) return 'none';
  if (['low', '1'].includes(word)) return 'mild';
  if (['high', 'spicy', 'extra hot', '3'].includes(word)) return 'hot';
  if (['med', '2'].includes(word)) return 'medium';
  return 'medium';
};

// Kitchen tickets are printed on narrow paper; keep free-text requests short
// enough to stay readable while still allowing a full sentence.
const cleanInstructions = (input) => {
  const text = String(input ?? '').replace(/\s+/g, ' ').trim();
  return text ? text.slice(0, 500) : undefined;
};

module.exports = { SPICE_WORDS, normalizeSpiceWord, cleanInstructions };
