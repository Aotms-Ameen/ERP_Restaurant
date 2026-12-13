// Client-safe helpers to render bank/drink/surprise text in the chosen language(s).
import { DEFAULT_LANGS, joinBi, normalizeLangs, t as tCore } from './index.js';
import { PHRASES } from './phrases.js';

/** Normalize punctuation/whitespace so typographic quotes still hit the phrase map. */
export function foldPhrase(s) {
  return String(s ?? '')
    .replace(/‘|’/g, "'")
    .replace(/“|”/g, '"')
    .replace(/…/g, '...')
    .replace(/\s+/g, ' ')
    .trim();
}

const FOLDED = new Map();
for (const [k, rec] of Object.entries(PHRASES)) {
  const f = foldPhrase(k);
  if (f && !FOLDED.has(f)) FOLDED.set(f, rec);
}

function recOf(en, extra) {
  const s = String(en ?? '');
  if (PHRASES[s]) return PHRASES[s];
  const folded = FOLDED.get(foldPhrase(s));
  if (folded) return folded;
  if (extra && extra[s]) return extra[s];
  const ex = extra && extra[foldPhrase(s)];
  return ex || null;
}

/** Look up a bank/drink/surprise English string. `row` may carry optional {zh,th}; `extra` is a runtime admin map. */
export function phraseOf(en, lang, row, extra) {
  if (en == null || en === '') return en;
  const s = String(en);
  if (lang === 'en') return s;
  if (row && typeof row[lang] === 'string' && row[lang].trim()) return row[lang].trim();
  const rec = recOf(s, extra);
  return rec?.[lang] || s;
}

export function tx(en, langs = DEFAULT_LANGS, row, extra) {
  return joinBi(normalizeLangs(langs).map((l) => phraseOf(en, l, row, extra)));
}

export function hasPhrase(en) {
  const s = String(en ?? '');
  return Object.prototype.hasOwnProperty.call(PHRASES, s) || FOLDED.has(foldPhrase(s));
}

export function renderCardText(card, lang, tFn = tCore) {
  if (!card) return '';
  const extra = card.extra;
  const what = card.what?.text;
  const who = card.whoIsPlayer ? card.who : phraseOf(card.who, lang, card.whoI18n, extra);
  const partner = card.star
    ? who
    : tFn('tod.partner', [lang]);
  const where = card.where ? phraseOf(card.where, lang, card.whereI18n, extra) : phraseOf('hand', lang, null, extra);
  if (!what) return phraseOf(card.text, lang, card.i18n, extra);
  let q = phraseOf(what, lang, card.what, extra);
  const hasSlot = q.includes('{who}') || q.includes('{partner}');
  q = q.replaceAll('{who}', who ?? '').replaceAll('{partner}', partner ?? '');
  if (q.includes('{where}')) q = q.replaceAll('{where}', where ?? '');
  if (!hasSlot && card.type === 'truth') {
    q = tFn('tod.cardTell', [lang], { who: who ?? '', q });
  }
  if (lang === 'en' && q) q = q.charAt(0).toUpperCase() + q.slice(1);
  return q;
}

export function renderCardBi(card, langs, tFn = tCore) {
  return joinBi(normalizeLangs(langs).map((l) => renderCardText(card, l, tFn)));
}

export function renderSurpriseText(sp, langs, tFn = tCore) {
  if (!sp) return '';
  const src = sp.src || sp.template || null;
  const list = normalizeLangs(langs);
  if (src) {
    return joinBi(list.map((l) => {
      let s = phraseOf(src, l, sp);
      if (sp.a) s = s.replaceAll('{a}', phraseOf(sp.a, l, null));
      if (sp.b) s = s.replaceAll('{b}', phraseOf(sp.b, l, null));
      if (sp.who && s.includes('{who}')) {
        const who = sp.whoIsPlayer ? sp.who : phraseOf(sp.who, l, sp.whoI18n);
        s = s.replaceAll('{who}', who ?? '');
      }
      return s;
    }));
  }
  return tx(sp.text, langs, sp, sp.extra);
}

export function formatHomeBlurb(blurb, langs, tFn = tCore) {
  const list = normalizeLangs(langs);
  if (!blurb || blurb.isDefault) return tFn('home.blurb', list);
  return joinBi(list.map((l) => {
    if (l === 'zh' && blurb.zh) return blurb.zh;
    if (l === 'th' && blurb.th) return blurb.th;
    return blurb.en || tFn('home.blurb', ['en']);
  }));
}

/** Wheel slice label from a known id (luck / hint). Player names stay as typed. */
const WHEEL_KEYS = {
  'all-clear': 'wheel.allClear',
  'half-off': 'wheel.halfOff',
  sips: 'wheel.sips',
  'sips-real': 'wheel.sipsReal',
  'double-sips': 'wheel.doubleSips',
  'double-pay': 'wheel.doublePay',
  toast: 'wheel.toast',
  'shot-hint': 'wheel.shotHint',
  shot: 'wheel.shot',
  'two-hint': 'wheel.twoHint',
  'three-hint': 'wheel.threeHint',
  all: 'wheel.allShot',
};

export function wheelSliceLabel(slice, langs, tFn = tCore, { real = false } = {}) {
  if (!slice) return '';
  const id = slice.id;
  if (id === 'sips' && real) return tFn('wheel.sipsReal', langs);
  const key = WHEEL_KEYS[id];
  if (key) return tFn(key, langs);
  if (slice.player) return slice.player; // Party Star / Party Animal names
  return tx(slice.shortLabel || slice.label, langs, slice);
}

export function hintText(hint, langs, tFn = tCore) {
  if (!hint) return '';
  const list = normalizeLangs(langs);
  if (hint.type === 'color' || hint.color) {
    return tFn(hint.color === 'red' || hint.type === 'color' && hint.color !== 'black' ? 'hint.red' : 'hint.black', list);
  }
  if (hint.type === 'high' || hint.type === 'low') {
    const n = Number(hint.n) || 0;
    if (hint.type === 'high') return tFn(n === 1 ? 'hint.highOne' : 'hint.high', list, { n });
    return tFn(n === 1 ? 'hint.lowOne' : 'hint.low', list, { n });
  }
  if (hint.type === 'suit' || hint.suit) {
    const n = Number(hint.n) || 0;
    const suitKey = `suit.${hint.suit}`;
    const suit = tFn(suitKey, list);
    return tFn(n === 1 ? 'hint.suitOne' : 'hint.suit', list, { n, suit, glyph: hint.glyph || '' });
  }
  return tx(hint.text, list, hint);
}
