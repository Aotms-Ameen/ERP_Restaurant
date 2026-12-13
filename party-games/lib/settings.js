import { q } from './db.js';
import { HttpError } from './http.js';
import { validateTunables, cleanTunables } from './race/tunables.js';
import { ANIMALS, DEFAULT_DRINKS, DEFAULT_ODDS, DRINK_CATEGORIES, DEFAULT_PET_SECONDS, PET_SECONDS_MIN, PET_SECONDS_MAX } from './content.js';
import { HOME_BLURB_DEFAULT, HOME_BLURB_MAX, isDefaultHomeBlurb } from './i18n/home-blurb.js';
export { HOME_BLURB_DEFAULT, HOME_BLURB_MAX, isDefaultHomeBlurb };

const CATS = DRINK_CATEGORIES.map((c) => c.id);

export async function getSetting(key, fallback, client) {
  const r = await (client || { query: q }).query('SELECT value FROM settings WHERE key=$1', [key]);
  return r.rows[0]?.value ?? fallback;
}
async function setSetting(key, value) {
  await q(
    'INSERT INTO settings(key,value,updated_at) VALUES ($1,$2,now()) ON CONFLICT (key) DO UPDATE SET value=$2, updated_at=now()',
    [key, JSON.stringify(value)]
  );
}

export const getDrinks = (client) => getSetting('drinks', DEFAULT_DRINKS, client);
export const getOdds = (client) => getSetting('odds', DEFAULT_ODDS, client);

export async function getPetSeconds(client) {
  const v = await getSetting('pet', null, client);
  const n = Number(v?.seconds);
  return Number.isInteger(n) && n >= PET_SECONDS_MIN && n <= PET_SECONDS_MAX ? n : DEFAULT_PET_SECONDS;
}
export async function savePetSeconds(seconds) {
  const n = Number(seconds);
  if (!Number.isInteger(n) || n < PET_SECONDS_MIN || n > PET_SECONDS_MAX) {
    throw new HttpError(400, `Petted duration must be a whole number of seconds, ${PET_SECONDS_MIN}-${PET_SECONDS_MAX}`);
  }
  await setSetting('pet', { seconds: n });
  return n;
}

// Petting tolerance for network latency / timer jitter.
export const PET_TOLERANCE_MS = 2000;
// Client reports [{ id, elapsedMs }] = time since that animal was petted (clock-independent).
// Only animals still inside the configured petted window count.
export function validPetted(petted, petSeconds) {
  if (!Array.isArray(petted)) return [];
  const max = petSeconds * 1000 + PET_TOLERANCE_MS;
  return petted
    .slice(0, 20)
    .filter((p) => p && typeof p.id === 'string' && Number.isFinite(p.elapsedMs) && p.elapsedMs >= -PET_TOLERANCE_MS && p.elapsedMs <= max)
    .map((p) => p.id);
}

export async function saveDrinks(body) {
  const out = {};
  for (const c of CATS) {
    const list = body[c];
    if (!Array.isArray(list)) throw new HttpError(400, `${c} options are required`);
    const clean = list.map((x) => (typeof x === 'string' ? x.trim().replace(/\s+/g, ' ') : '')).filter(Boolean);
    if (clean.length < 1 || clean.length > 20) throw new HttpError(400, `${c} needs 1-20 options`);
    for (const x of clean) {
      if (x.length > 120 || /[<>]/.test(x)) throw new HttpError(400, `Drink options must be 1-120 characters`);
    }
    out[c] = clean;
  }
  await setSetting('drinks', out);
  if (body.i18n && typeof body.i18n === 'object') {
    const i18n = cleanDrinksI18n(body.i18n, out);
    if (Object.keys(i18n).length) await setSetting('drinks_i18n', i18n);
    else await q("DELETE FROM settings WHERE key='drinks_i18n'");
  }
  return out;
}

function cleanDrinksI18n(raw, drinks) {
  const allowed = new Set(Object.values(drinks).flat());
  const out = {};
  for (const [en, rec] of Object.entries(raw || {})) {
    if (!allowed.has(en) || !rec || typeof rec !== 'object') continue;
    const zh = typeof rec.zh === 'string' ? rec.zh.trim().replace(/\s+/g, ' ') : '';
    const th = typeof rec.th === 'string' ? rec.th.trim().replace(/\s+/g, ' ') : '';
    if ((zh && (zh.length > 120 || /[<>]/.test(zh))) || (th && (th.length > 120 || /[<>]/.test(th)))) {
      throw new HttpError(400, 'Drink translations must be 1-120 characters (no < >)');
    }
    if (zh || th) out[en] = { zh, th };
  }
  return out;
}

export async function getDrinksI18n(client) {
  return getSetting('drinks_i18n', {}, client);
}


function checkOdds(o, name) {
  if (!o || typeof o !== 'object') throw new HttpError(400, `${name} odds are required`);
  const v = {};
  for (const c of CATS) {
    const n = Number(o[c]);
    if (!Number.isInteger(n) || n < 0 || n > 100) throw new HttpError(400, `${name}: each percentage must be a whole number 0-100`);
    v[c] = n;
  }
  if (CATS.reduce((a, c) => a + v[c], 0) !== 100) throw new HttpError(400, `${name} percentages must add up to 100`);
  return v;
}

export async function saveOdds(body) {
  const normal = checkOdds(body.normal, 'Normal');
  const r = body.rule || {};
  if (typeof r.enabled !== 'boolean') throw new HttpError(400, 'Rule enabled must be true or false');
  if (!(await validRuleTarget(r.animal))) throw new HttpError(400, 'Unknown pet-rule target');
  const value = { normal, rule: { enabled: r.enabled, animal: r.animal, odds: checkOdds(r.odds, 'Petted-animal') } };
  await setSetting('odds', value);
  return value;
}

// v6 hidden pet rule target: 'any-prey' (default) | 'any-predator' | 'human' | a pool animal id ('an-…').
// Legacy v3-v5 running-animal ids (e.g. 'kitten') are still accepted and match by id.
export const RULE_TARGETS = ['any-prey', 'any-predator', 'human'];
export async function validRuleTarget(t) {
  if (typeof t !== 'string') return false;
  if (RULE_TARGETS.includes(t) || ANIMALS.some((a) => a.id === t)) return true;
  const r = await q('SELECT 1 FROM animal_pool WHERE id=$1', [t]);
  return r.rows.length > 0;
}
// petted = ids of the room's running animals (pool ids / 'human'); roles = { id: 'predator'|'prey'|'human' }.
export function ruleHit(target, petted, roles = {}) {
  if (!Array.isArray(petted) || !petted.length) return false;
  if (target === 'any-prey') return petted.some((id) => roles[id] === 'prey');
  if (target === 'any-predator') return petted.some((id) => roles[id] === 'predator');
  if (target === 'human') return petted.some((id) => roles[id] === 'human');
  return petted.includes(target);
}

// Server-side pick: never trusts the client for the outcome, only for which animals are petted.
export function pickDrink(odds, drinks, petted, rnd, roles) {
  const useRule = !!odds.rule?.enabled && ruleHit(odds.rule.animal, petted, roles);
  const table = useRule ? odds.rule.odds : odds.normal;
  let roll = rnd(100);
  let cat = CATS[CATS.length - 1];
  for (const c of CATS) {
    if (roll < table[c]) { cat = c; break; }
    roll -= table[c];
  }
  const list = drinks[cat]?.length ? drinks[cat] : DEFAULT_DRINKS[cat];
  return { category: cat, text: list[rnd(list.length)] };
}

// v6: surprise cards as a SHARE of total questions (%): a game gets round(total × rate / 100) surprises
// (min 1 when rate > 0), placed at random turns when the room is created. Admin-only; server-enforced.
export const SURPRISE_RATE_DEFAULT = 10;
export const SURPRISE_RATE_MIN = 0;
export const SURPRISE_RATE_MAX = 50;
export async function getSurpriseRate(client) {
  const v = await getSetting('surprise', null, client);
  const n = Number(v?.rate);
  if (!Number.isInteger(n) || n < SURPRISE_RATE_MIN) return SURPRISE_RATE_DEFAULT;
  return Math.min(n, SURPRISE_RATE_MAX); // a v5-era value above the new max is clamped
}
export async function saveSurpriseRate(rate) {
  const n = Number(rate);
  if (!Number.isInteger(n) || n < SURPRISE_RATE_MIN || n > SURPRISE_RATE_MAX) {
    throw new HttpError(400, `Surprise rate must be a whole number, ${SURPRISE_RATE_MIN}-${SURPRISE_RATE_MAX}%`);
  }
  await setSetting('surprise', { rate: n });
  return n;
}

// v10: Animal Race admin tunables (settings key 'race' = ONLY the overrides; {} = all defaults).
export async function getRaceTune(client) { return cleanTunables(await getSetting('race', {}, client)); }
export async function saveRaceTune(body) {
  let v; try { v = validateTunables(body); } catch (e) { throw new HttpError(400, e.message); }
  await setSetting('race', v);
  return v;
}

// v17: home-page "Drink Responsibly" blurb (admin-editable; optional zh/th). Default is translated by i18n.
function cleanBlurbPart(v, name) {
  const t = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : '';
  if (!t) return '';
  if (t.length > HOME_BLURB_MAX || /[<>]/.test(t)) {
    throw new HttpError(400, `${name} must be 1-${HOME_BLURB_MAX} characters (no < >)`);
  }
  return t;
}

export async function getHomeBlurb(client) {
  const v = await getSetting('home_blurb', null, client);
  if (!v || isDefaultHomeBlurb(v)) {
    return { en: HOME_BLURB_DEFAULT, zh: '', th: '', isDefault: true };
  }
  return {
    en: (typeof v.en === 'string' && v.en.trim()) ? v.en.trim() : HOME_BLURB_DEFAULT,
    zh: typeof v.zh === 'string' ? v.zh.trim() : '',
    th: typeof v.th === 'string' ? v.th.trim() : '',
    isDefault: false,
  };
}

export async function saveHomeBlurb(body) {
  const en = cleanBlurbPart(body?.en, 'English');
  const zh = cleanBlurbPart(body?.zh, 'Chinese');
  const th = cleanBlurbPart(body?.th, 'Thai');
  if (!en && !zh && !th) {
    await q("DELETE FROM settings WHERE key='home_blurb'");
    return getHomeBlurb();
  }
  const value = { en: en || HOME_BLURB_DEFAULT, zh, th };
  if (isDefaultHomeBlurb(value)) {
    await q("DELETE FROM settings WHERE key='home_blurb'");
    return getHomeBlurb();
  }
  await setSetting('home_blurb', value);
  return getHomeBlurb();
}

export async function resetHomeBlurb() {
  await q("DELETE FROM settings WHERE key='home_blurb'");
  return getHomeBlurb();
}
