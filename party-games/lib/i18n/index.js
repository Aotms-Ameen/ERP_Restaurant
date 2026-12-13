// Lightweight Party Animal i18n (client-safe). No heavy library.
// langs is a 1–2 item list in display order, e.g. ['en'], ['zh','th'].
import en from './en.js';
import zh from './zh.js';
import th from './th.js';

export const DICTS = { en, zh, th };
export const LANGS = [
  { id: 'en', chip: 'EN', html: 'en', name: 'English' },
  { id: 'zh', chip: '中', html: 'zh-Hant', name: '繁體中文' },
  { id: 'th', chip: 'ไทย', html: 'th', name: 'ไทย' },
];
export const LANG_IDS = LANGS.map((l) => l.id);
export const STORE_LANG = 'partygames.lang.v1';
export const DEFAULT_LANGS = ['en'];
export const BI_SEP = ' / ';

export function isLangId(id) {
  return LANG_IDS.includes(id);
}

/** Normalize a stored or incoming language list: 1–2 valid ids, never empty. */
export function normalizeLangs(raw) {
  const out = [];
  for (const id of Array.isArray(raw) ? raw : []) {
    if (isLangId(id) && !out.includes(id)) out.push(id);
    if (out.length === 2) break;
  }
  return out.length ? out : [...DEFAULT_LANGS];
}

/** Chip tap rules: add as 2nd, replace 2nd if already two, remove if active, never leave zero. */
export function toggleLang(current, id) {
  if (!isLangId(id)) return normalizeLangs(current);
  const cur = normalizeLangs(current);
  const i = cur.indexOf(id);
  if (i >= 0) {
    if (cur.length === 1) return cur;
    return cur.filter((x) => x !== id);
  }
  if (cur.length < 2) return [...cur, id];
  return [cur[0], id];
}

export function loadLangs() {
  try {
    return normalizeLangs(JSON.parse(localStorage.getItem(STORE_LANG)));
  } catch {
    return [...DEFAULT_LANGS];
  }
}

export function saveLangs(langs) {
  try { localStorage.setItem(STORE_LANG, JSON.stringify(normalizeLangs(langs))); } catch { /* private mode */ }
}

export function interpolate(str, vars) {
  if (!vars || typeof str !== 'string') return str;
  return str.replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined || vars[k] === null ? `{${k}}` : String(vars[k])));
}

export function lookup(key, lang) {
  const d = DICTS[lang] || DICTS.en;
  if (d[key] != null) return d[key];
  if (DICTS.en[key] != null) return DICTS.en[key];
  return null;
}

export function joinBi(parts) {
  const out = [];
  for (const p of parts) {
    const s = String(p ?? '').trim();
    if (!s) continue;
    if (out[out.length - 1] !== s) out.push(s);
  }
  return out.join(BI_SEP);
}

/** Translate a UI key into the selected language(s), joined with ' / '. */
export function t(key, langs = DEFAULT_LANGS, vars) {
  const list = normalizeLangs(langs);
  const parts = list.map((lang) => {
    const raw = lookup(key, lang);
    if (raw == null) return lang === list[0] ? key : null;
    return interpolate(raw, vars);
  }).filter((x) => x != null);
  return joinBi(parts) || key;
}

export function htmlLang(langs) {
  const id = normalizeLangs(langs)[0];
  return LANGS.find((l) => l.id === id)?.html || 'en';
}

/** Map a known English server/client error to a key, then translate. Unknown messages stay as typed. */
const ERROR_EXACT = {
  'Pick Male or Female for every player.': 'err.needGender',
  'This game is currently disabled': 'err.gameDisabled',
  'Unknown game': 'err.unknownGame',
  'Unknown action': 'err.unknownAction',
  'A game ticket or room is required': 'err.needTicket',
  'Invalid action': 'err.invalidAction',
  'Login required': 'err.loginRequired',
  'Invalid username or password': 'err.badLogin',
  'Too many attempts. Try again later.': 'err.tooManyAttempts',
  'Account temporarily locked. Try again later.': 'err.locked',
  'Not allowed': 'err.notAllowed',
  'Invalid JSON': 'err.invalidJson',
  'Request too large': 'err.tooLarge',
  'Missing origin': 'err.missingOrigin',
  'Bad origin': 'err.badOrigin',
  'Cross-origin request blocked': 'err.csrf',
};
const ERROR_PATTERNS = [
  [/^Add at least (\d+) player names\.$/, 'err.minPlayers', (m) => ({ n: m[1] })],
  [/^"(.+)" is entered twice\. Make each name unique\.$/, 'err.duplicateName', (m) => ({ name: m[1] })],
  [/^No (truth|dare) questions left\. Pick the other one!$/, 'err.noQuestions', (m) => ({ type: m[1] })],
  [/^Level: (.+)$/, 'err.levelFlash', (m) => ({ level: m[1] })],
];

export function translateError(msg, langs, tFn = t) {
  if (!msg) return '';
  const s = String(msg);
  if (ERROR_EXACT[s]) return tFn(ERROR_EXACT[s], langs);
  for (const [re, key, varsOf] of ERROR_PATTERNS) {
    const m = s.match(re);
    if (m) return tFn(key, langs, varsOf(m));
  }
  return s;
}

export function isDefaultStarLabel(label) {
  return !label || String(label).trim() === 'Party Star';
}

export function starLabel(label, langs, tFn = t) {
  return isDefaultStarLabel(label) ? tFn('star.defaultLabel', langs) : String(label);
}
