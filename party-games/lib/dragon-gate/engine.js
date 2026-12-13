// Dragon Gate (射龍門) — shared rules + state machine (server + tests).
// Private fields (pile, discard, blessed) must be stripped before a phone sees the state.
// Quiet blessed perks never set a public "rerolled" / "stepped" flag.

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS = ['S', 'H', 'D', 'C'];
export const SUIT_GLYPH = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const MIN_PLAYERS = 2, MAX_PLAYERS = 16;
export const MIN_DECKS = 2, MAX_DECKS = 4;
export const MIN_POT = 20;
export const DEFAULT_ANTE = 20;
export const MIN_BET = 20;
export const BET_STEP = 20; // bets move in 20s; only All in may be an odd exact max
export const SIP_COINS = 20;
// v16: a turn may need up to 5 cards (2 posts + third + quiet reroll + Star shot). Below that the shoe is "out":
// the game pauses and asks Add new decks / End game. Dealt cards are NEVER shuffled back in.
export const TURN_CARDS = 5;
export const STYLES = ['coins', 'real']; // v16 pre-game mode: Animal coins, or real bets on the table (no scores)
export const cleanStyle = (v) => (v === 'real' ? 'real' : 'coins');
export const BLESSED_REROLL = 0.30;
export const BLESSED_STEP = 0.20;

export const rankValue = (rank) => RANKS.indexOf(rank) + 1; // A=1 … K=13
export const isRed = (suit) => suit === 'H' || suit === 'D';

export function defaultDecks(n) {
  return n <= 6 ? 2 : 3;
}
// Starting coins: setup dropdown 100–1500 in steps of 100, default 500 for any table size.
export const DEFAULT_BANKROLL = 500;
export const BANKROLL_MIN = 100, BANKROLL_MAX = 1500, BANKROLL_STEP = 100;
export const BANKROLL_OPTIONS = Array.from({ length: (BANKROLL_MAX - BANKROLL_MIN) / BANKROLL_STEP + 1 }, (_, i) => BANKROLL_MIN + i * BANKROLL_STEP);
export function defaultBankroll() {
  return DEFAULT_BANKROLL;
}
// Anything not an integer multiple of 100 in 100–1500 falls back to 500.
export function cleanBankroll(v) {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v;
  return Number.isInteger(n) && n >= BANKROLL_MIN && n <= BANKROLL_MAX && n % BANKROLL_STEP === 0 ? n : DEFAULT_BANKROLL;
}

export function card(rank, suit, deck = 0) {
  return { rank, suit, deck, value: rankValue(rank), red: isRed(suit), glyph: SUIT_GLYPH[suit], label: `${rank}${SUIT_GLYPH[suit]}` };
}

export function makeDeck(nDecks) {
  const n = clampInt(nDecks, MIN_DECKS, MAX_DECKS);
  const out = [];
  for (let d = 0; d < n; d++) for (const s of SUITS) for (const r of RANKS) out.push(card(r, s, d));
  return out;
}

export function shuffle(cards, rng) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cryptoRng() {
  const buf = new Uint32Array(1);
  const c = globalThis.crypto;
  return () => {
    c.getRandomValues(buf);
    return buf[0] / 4294967296;
  };
}

export const isPair = (a, b) => a.value === b.value;
export const isConsecutive = (a, b) => Math.abs(a.value - b.value) === 1;
export const isHighLowPosts = (a, b) => isPair(a, b) || isConsecutive(a, b);

// Gate: third strictly between the posts → goal; equal to a post → x2; otherwise missed.
export function classifyGate(postA, postB, third) {
  const lo = Math.min(postA.value, postB.value);
  const hi = Math.max(postA.value, postB.value);
  const t = third.value;
  if (t === lo || t === hi) return 'x2';
  if (t > lo && t < hi) return 'goal';
  return 'missed';
}

// High/Low (pair or consecutive posts): match either post → x3; high = above the higher post; low = below the lower.
export function classifyHighLow(postA, postB, third, guess) {
  const lo = Math.min(postA.value, postB.value);
  const hi = Math.max(postA.value, postB.value);
  const t = third.value;
  if (t === lo || t === hi) return 'x3';
  if (guess === 'high') return t > hi ? 'goal' : 'missed';
  if (guess === 'low') return t < lo ? 'goal' : 'missed';
  throw new Error('guess must be high or low');
}

export const isLoss = (outcome) => outcome === 'missed' || outcome === 'x2' || outcome === 'x3';
export const lossMult = (outcome) => (outcome === 'x3' ? 3 : outcome === 'x2' ? 2 : outcome === 'missed' ? 1 : 0);
export const flashOf = (outcome) => ({ goal: 'GOAL!', chicken: 'CHICKEN OUT!', missed: 'MISSED!', x2: 'X2 LOST!', x3: 'X3 LOST!' }[outcome] || null);

// v15.3: max bet = min(player's coins, current pot). Steps of 20, min 20 (or the whole lower amount when < 20).
export function betBounds(pot, coins) {
  const max = Math.max(0, Math.min(Math.floor(pot || 0), Math.floor(coins || 0)));
  const min = max === 0 ? 0 : Math.min(MIN_BET, max);
  return { min, max };
}

// Server rule: a bet is a multiple of 20 (rounded DOWN), or exactly the max (All in), never below min.
export function clampBet(amount, pot, coins) {
  const { min, max } = betBounds(pot, coins);
  const n = Math.floor(Number(amount));
  if (!Number.isFinite(n)) return min;
  if (n >= max) return max;
  const r = Math.floor(n / BET_STEP) * BET_STEP;
  return Math.max(min, r);
}
export const allInBet = (pot, coins) => betBounds(pot, coins).max;
// Stepper: ±20 snapping to multiples of 20; stepping down from an odd All-in max lands on the multiple below.
export function stepBet(current, dir, pot, coins) {
  const { min, max } = betBounds(pot, coins);
  if (max <= 0) return 0;
  const base = Math.floor(current / BET_STEP) * BET_STEP;
  if (dir > 0) return clampBet(base + BET_STEP, pot, coins);
  const down = current > base ? base : base - BET_STEP;
  return Math.max(min, clampBet(down, pot, coins));
}

export const coinsToSips = (coins) => Math.ceil(Math.max(0, coins) / SIP_COINS);
export const halfOff = (owed) => Math.ceil(Math.max(0, owed) / 2); // pot's favour

export const LUCK_IDS = ['all-clear', 'half-off', 'sips', 'double-sips', 'double-pay', 'toast'];
export const LUCK_LABELS = {
  'all-clear': 'All clear',
  'half-off': 'Half off',
  sips: 'Pay in sips',
  'double-sips': 'Double sips',
  'double-pay': 'Double the coins',
  toast: 'Table toast',
};
// v16 Real bets: same slices and odds, no-coin wording (the table settles real bets by hand).
export const LUCK_LABELS_REAL = {
  'all-clear': 'All clear',
  'half-off': 'Pay half',
  sips: 'Sips instead',
  'double-sips': 'Double sips',
  'double-pay': 'Pay double',
  toast: 'Table toast',
};
export const REAL_SIPS = 2; // "Sips instead" = 2 sips per loss multiple (double sips = 4)
// Normal: all-clear and double-pay are the rare slices. Star: visibly kinder (more all-clear / sips / toast, less double-pay).
export const LUCK_WEIGHTS = {
  normal: { 'all-clear': 8, 'half-off': 22, sips: 22, 'double-sips': 16, 'double-pay': 10, toast: 22 },
  star: { 'all-clear': 18, 'half-off': 16, sips: 26, 'double-sips': 18, 'double-pay': 4, toast: 18 },
};

export function luckSlices(kind = 'normal', style = 'coins', rng = null) {
  const w = LUCK_WEIGHTS[kind] || LUCK_WEIGHTS.normal;
  const labels = style === 'real' ? LUCK_LABELS_REAL : LUCK_LABELS;
  const sum = LUCK_IDS.reduce((a, id) => a + w[id], 0);
  const base = LUCK_IDS.map((id) => ({ id, label: labels[id], weight: w[id], pct: Math.round((w[id] / sum) * 1000) / 10, shortLabel: shortWheelLabel(labels[id], id) }));
  return rng ? floatSlices(base, rng) : base;
}

export function pickLuck(slices, u) {
  const sum = slices.reduce((a, s) => a + s.weight, 0);
  let x = u * sum;
  for (const s of slices) {
    if (x < s.weight) return s.id;
    x -= s.weight;
  }
  return slices[slices.length - 1].id;
}

export function applyLuck(id, owed, coins) {
  const cap = (n) => Math.min(Math.max(0, coins), n);
  switch (id) {
    case 'all-clear': return { coinsPaid: 0, sips: 0, toast: false };
    case 'half-off': return { coinsPaid: cap(halfOff(owed)), sips: 0, toast: false };
    case 'sips': return { coinsPaid: 0, sips: coinsToSips(owed), toast: false };
    case 'double-sips': return { coinsPaid: 0, sips: coinsToSips(owed) * 2, toast: false };
    case 'double-pay': return { coinsPaid: cap(owed * 2), sips: 0, toast: false };
    case 'toast': return { coinsPaid: 0, sips: 0, toast: true };
    default: throw new Error('unknown luck slice');
  }
}
// Real bets: `factor` × the loss multiple (missed 1, X2 2, X3 3) = how many times their bet the player pays.
export function applyLuckReal(id, mult) {
  switch (id) {
    case 'all-clear': return { factor: 0, sips: 0, toast: false };
    case 'half-off': return { factor: 0.5, sips: 0, toast: false };
    case 'sips': return { factor: 0, sips: REAL_SIPS * mult, toast: false };
    case 'double-sips': return { factor: 0, sips: REAL_SIPS * 2 * mult, toast: false };
    case 'double-pay': return { factor: 2, sips: 0, toast: false };
    case 'toast': return { factor: 0, sips: 0, toast: true };
    default: throw new Error('unknown luck slice');
  }
}

// v16 🍺 GET DRINK & HINT wheel (every mode, any number of times before the player bets / chooses).
export const HINT_SLICES = [
  { id: 'shot-hint', label: '1 shot + hint', weight: 40, shots: 1, hint: true, all: false },
  { id: 'shot', label: '1 shot, no hint', weight: 25, shots: 1, hint: false, all: false },
  { id: 'two-hint', label: '2 shots + hint', weight: 20, shots: 2, hint: true, all: false },
  { id: 'three-hint', label: '3 shots + hint', weight: 10, shots: 3, hint: true, all: false },
  { id: 'all', label: 'Everyone 1 shot', weight: 5, shots: 1, hint: false, all: true },
];
export const hintSlices = () => HINT_SLICES.map((s) => ({ ...s, pct: s.weight, shortLabel: s.id === 'all' ? 'Everyone' : s.label }));

// v16.4: each luck / hint spin floats base odds by ±10 percentage points, clamps every slice
// to at least 5%, then renormalizes to 100%. Party Star slices (from scores) are not floated.
export const ODDS_FLOAT = 10;
export const ODDS_FLOOR = 5;
export const WHEEL_SHORT = { all: 'Everyone', toast: 'Table toast' };

export function renormalizeWithFloor(values, floor = ODDS_FLOOR, total = 100) {
  const n = values.length;
  if (!n) return [];
  let cur = values.map((v) => Math.max(floor, Number(v) || 0));
  const minSum = floor * n;
  if (minSum >= total) return cur.map(() => Math.round((total / n) * 10) / 10);
  for (let iter = 0; iter < n + 3; iter++) {
    const s = cur.reduce((a, b) => a + b, 0) || 1;
    cur = cur.map((v) => v / s * total);
    const low = cur.map((v) => v < floor - 1e-9);
    if (!low.some(Boolean)) break;
    const lockedSum = low.reduce((a, l) => a + (l ? floor : 0), 0);
    const rest = total - lockedSum;
    const freeSum = cur.reduce((a, v, i) => a + (low[i] ? 0 : v), 0) || 1;
    cur = cur.map((v, i) => (low[i] ? floor : v / freeSum * rest));
  }
  const rounded = cur.map((v) => Math.round(v * 10) / 10);
  let diff = Math.round((total - rounded.reduce((a, b) => a + b, 0)) * 10) / 10;
  for (let i = rounded.length - 1; i >= 0 && Math.abs(diff) > 1e-9; i--) {
    const adj = Math.round((rounded[i] + diff) * 10) / 10;
    if (adj >= floor) { rounded[i] = adj; diff = Math.round((total - rounded.reduce((a, b) => a + b, 0)) * 10) / 10; }
  }
  for (let i = 0; i < rounded.length; i++) {
    if (rounded[i] < floor) {
      const need = Math.round((floor - rounded[i]) * 10) / 10;
      rounded[i] = floor;
      for (let j = rounded.length - 1; j >= 0; j--) {
        if (j !== i && rounded[j] > floor + need) { rounded[j] = Math.round((rounded[j] - need) * 10) / 10; break; }
      }
    }
  }
  return rounded;
}

export function floatOdds(weights, rng, float = ODDS_FLOAT, floor = ODDS_FLOOR) {
  const raw = (weights || []).map((w) => Number(w) + ((rng() * 2) - 1) * float);
  return renormalizeWithFloor(raw, floor, 100);
}

export function shortWheelLabel(label, id) {
  if (id && WHEEL_SHORT[id]) return WHEEL_SHORT[id];
  const s = String(label || '');
  if (/^everyone/i.test(s)) return 'Everyone';
  return s;
}

export function floatSlices(slices, rng) {
  const list = slices || [];
  const weights = floatOdds(list.map((s) => s.weight ?? s.pct ?? 0), rng);
  return list.map((s, i) => ({
    ...s,
    weight: weights[i],
    pct: weights[i],
    shortLabel: shortWheelLabel(s.label, s.id),
  }));
}

export function publicSlices(slices) {
  return (slices || []).map((s) => ({
    id: s.id, label: s.label, shortLabel: s.shortLabel || shortWheelLabel(s.label, s.id),
    weight: s.weight, pct: s.pct,
  }));
}

export const HINT_TYPES = ['color', 'high', 'low', 'suit'];
const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
const colorOf = (c) => (c.red ? 'red' : 'black');
// Always TRUE for the real draw pile right now (pile[0] is the card the next bet draws). Never more than this text.
export function makeHint(state, rng) {
  const type = HINT_TYPES[Math.min(3, Math.floor(rng() * 4))];
  const pile = state.pile;
  if (type === 'color') {
    const col = colorOf(pile[0]);
    state.hintColor = col; // private: keeps a quiet reroll consistent with what the table was told
    return { type, color: col, text: col === 'red' ? 'Next card is RED ♥♦' : 'Next card is BLACK ♠♣' };
  }
  if (type === 'high' || type === 'low') {
    const n = pile.filter((c) => (type === 'high' ? c.value > 7 : c.value <= 7)).length;
    return { type, n, text: type === 'high' ? `${n} card${n === 1 ? '' : 's'} left are higher than 7 (8–K)` : `${n} card${n === 1 ? '' : 's'} left are 7 or lower (A–7)` };
  }
  const suit = SUITS[Math.min(3, Math.floor(rng() * 4))];
  const n = pile.filter((c) => c.suit === suit).length;
  return { type, suit, n, glyph: SUIT_GLYPH[suit], text: `${n} ${SUIT_NAME[suit]} ${SUIT_GLYPH[suit]} left` };
}

// Quiet blessed: 30% chance to redraw a losing third card once (reroll stands even if it still loses).
export function shouldReroll(isBlessed, outcome, rng) {
  return !!isBlessed && isLoss(outcome) && rng() < BLESSED_REROLL;
}
// Quiet blessed: 20% chance to step X3→X2 or X2→missed. Banner follows the charged outcome; no flag is set.
export function stepDown(isBlessed, outcome, rng) {
  if (!isBlessed || (outcome !== 'x2' && outcome !== 'x3')) return outcome;
  if (rng() >= BLESSED_STEP) return outcome;
  return outcome === 'x3' ? 'x2' : 'missed';
}

export function ranking(names, coins) {
  return names.slice().sort((a, b) => (coins[b] - coins[a]) || (names.indexOf(a) - names.indexOf(b)));
}

// v16.4 stats + titles + Party Animal
function blankStat() {
  return { shots: 0, goals: 0, missed: 0, x2: 0, x3: 0, chickens: 0, sips: 0, luckClear: 0 };
}
function ensureStats(state) {
  if (!state.stats) state.stats = {};
  for (const n of state.names) if (!state.stats[n]) state.stats[n] = blankStat();
}
function bumpStat(state, name, key, by = 1) {
  if (!name) return;
  ensureStats(state);
  state.stats[name][key] = (state.stats[name][key] || 0) + by;
}
function noteShot(state) {
  const name = state.names[state.currentIndex];
  const o = state.outcome;
  if (o === 'chicken') { bumpStat(state, name, 'chickens'); return; }
  if (o === 'goal' || o === 'missed' || o === 'x2' || o === 'x3') {
    bumpStat(state, name, 'shots');
    bumpStat(state, name, o === 'goal' ? 'goals' : o);
  }
}
function addDrinks(state, name, n) {
  if (n > 0 && name) bumpStat(state, name, 'sips', n);
}
function addDrinksAll(state, n) {
  ensureStats(state);
  for (const name of state.names) bumpStat(state, name, 'sips', n);
}
// Record the first time each player hits a coin total — used to break Party Animal ties
// ("who reached that total first"). Later visits to the same total keep the earlier stamp.
export function snapshotLeads(state) {
  if (state.style === 'real') return;
  state.leadSeq = (state.leadSeq || 0) + 1;
  state.reached = state.reached || {};
  for (const n of state.names) {
    const c = state.coins[n] || 0;
    state.reached[n] = state.reached[n] || {};
    if (state.reached[n][c] == null) state.reached[n][c] = state.leadSeq;
  }
}
// Tie-break: among players tied for the most coins, the one who first reached that total wins;
// if that's also tied, earlier seat order wins.
export function pickPartyAnimal(names, coins, reached = {}) {
  let best = names[0];
  for (const n of names) {
    const c = coins[n] || 0, b = coins[best] || 0;
    if (c > b) { best = n; continue; }
    if (c < b) continue;
    const tr = reached?.[n]?.[c] ?? reached?.[n]?.[String(c)] ?? Infinity;
    const br = reached?.[best]?.[c] ?? reached?.[best]?.[String(c)] ?? Infinity;
    if (tr < br || (tr === br && names.indexOf(n) < names.indexOf(best))) best = n;
  }
  return best;
}

function rate(s) { return s.shots > 0 ? s.goals / s.shots : -1; }

// One headline title per player. Party Animal is assigned first (Coins: most coins; Real: already
// decided by the end wheel). Remaining titles go to the strongest unused candidate for each honour.
export function assignTitles(state) {
  ensureStats(state);
  const titles = {};
  const take = (name, id, label) => { if (name && !titles[name]) titles[name] = { id, label }; };
  if (state.partyAnimal && state.names.includes(state.partyAnimal)) {
    take(state.partyAnimal, 'party-animal', '🦁 Party Animal');
  }
  if (!isReal(state)) {
    const broke = state.names.filter((n) => !titles[n] && (state.stats[n].broke || (state.coins[n] || 0) <= 0));
    if (broke.length) take(broke[0], 'broke', '💸 Broke');
  }
  const free = (pred, pick) => {
    const pool = state.names.filter((n) => !titles[n] && pred(state.stats[n], n));
    if (!pool.length) return null;
    pool.sort(pick);
    return pool[0];
  };
  const acc = free((s) => s.shots >= 1, (a, b) => {
    const ra = rate(state.stats[a]), rb = rate(state.stats[b]);
    return (rb - ra) || (state.stats[b].goals - state.stats[a].goals) || (state.names.indexOf(a) - state.names.indexOf(b));
  });
  if (acc) take(acc, 'accurate', '🎯 Most Accurate Shooter');
  const worst = free((s) => s.shots >= 1, (a, b) => {
    const ra = rate(state.stats[a]), rb = rate(state.stats[b]);
    return (ra - rb) || (state.stats[b].missed - state.stats[a].missed) || (state.names.indexOf(a) - state.names.indexOf(b));
  });
  if (worst) take(worst, 'worst', '💥 Worst Shooter');
  const drinker = free((s) => s.sips >= 1, (a, b) => (state.stats[b].sips - state.stats[a].sips) || (state.names.indexOf(a) - state.names.indexOf(b)));
  if (drinker) take(drinker, 'drinker', '🍺 Best Drinker');
  const luckiest = free((s) => s.luckClear >= 1, (a, b) => (state.stats[b].luckClear - state.stats[a].luckClear) || (state.names.indexOf(a) - state.names.indexOf(b)));
  if (luckiest) take(luckiest, 'luckiest', '🍀 Luckiest');
  const chicken = free((s) => s.chickens >= 1, (a, b) => (state.stats[b].chickens - state.stats[a].chickens) || (state.names.indexOf(a) - state.names.indexOf(b)));
  if (chicken) take(chicken, 'chicken', '🐔 Biggest Chicken');
  return titles;
}

function equalAnimalSlices(names) {
  const n = names.length || 1;
  const base = names.map((id) => ({ id, player: id, label: id, weight: 1, pct: Math.round((100 / n) * 10) / 10, shortLabel: id }));
  const sum = base.reduce((a, s) => a + s.pct, 0);
  const diff = Math.round((100 - sum) * 10) / 10;
  if (diff) base[base.length - 1].pct = Math.round((base[base.length - 1].pct + diff) * 10) / 10;
  return base;
}

function finishGame(state, rng) {
  if (!isReal(state)) {
    const broke = state.names.filter((n) => (state.coins[n] || 0) <= 0);
    ensureStats(state);
    for (const n of broke) state.stats[n].broke = true;
    state.drinkers = broke;
    state.order = ranking(state.names, state.coins);
    state.partyAnimal = pickPartyAnimal(state.names, state.coins, state.reached);
    state.animalWheel = null;
  } else {
    state.drinkers = [];
    state.order = state.names.slice();
    const slices = equalAnimalSlices(state.names);
    const u = rng ? rng() : 0.5;
    const winner = pickLuck(slices, u);
    state.partyAnimal = winner;
    state.animalWheel = { slices: publicSlices(slices), winner, kind: 'animal' };
  }
  state.phase = 'over';
  state.titles = assignTitles(state);
  return true;
}


const isReal = (state) => state.style === 'real';

export function activeNames(state) {
  return isReal(state) ? state.names.slice() : state.names.filter((n) => state.coins[n] > 0);
}

function clampInt(v, lo, hi) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return lo;
  return Math.max(lo, Math.min(hi, n));
}

// v16: no reshuffle, ever. Callers make sure enough cards are left (dealPosts pauses below TURN_CARDS).
function take(state, n) {
  if (state.pile.length < n) throw new Error('Not enough cards');
  return state.pile.splice(0, n);
}
// Add new decks: a fresh shuffled set of the same number of decks goes UNDER the cards still in the pile.
export function addDecks(state, rng) {
  state.pile = state.pile.concat(shuffle(makeDeck(state.decks), rng));
  state.sets = (state.sets || 1) + 1;
}
// Quiet reroll replacement. If a hint told the table the next card's colour, the replacement keeps that colour
// (first such card in the pile); no card of that colour left → no reroll for this card.
function replacement(state) {
  if (!state.pile.length) return null;
  if (!state.hintColor) return state.pile.shift();
  const ix = state.pile.findIndex((c) => colorOf(c) === state.hintColor);
  return ix < 0 ? null : state.pile.splice(ix, 1)[0];
}

function clearTable(state) {
  state.posts = null;
  state.third = null;
}

function collectAnte(state) {
  const paid = {};
  let added = 0;
  for (const n of state.names) {
    const have = state.coins[n] || 0;
    if (have <= 0) { paid[n] = 0; continue; }
    const give = Math.min(state.ante, have);
    state.coins[n] = have - give;
    paid[n] = give;
    added += give;
  }
  state.pot += added;
  state.starShotUsed = false;
  state.refill = { paid, pot: state.pot, ante: state.ante };
  snapshotLeads(state);
  return added;
}

function nextIndex(state, from) {
  const n = state.names.length;
  for (let i = 1; i <= n; i++) {
    const ix = (from + i) % n;
    if (isReal(state) || state.coins[state.names[ix]] > 0) return ix;
  }
  return -1;
}

// v15.2: the game ends as soon as ANY player's balance hits 0 — that player drinks (state.drinkers).
// v16 Real bets: no coins → only End finishes the game.
function checkOver(state, rng) {
  if (isReal(state)) return false;
  const broke = state.names.filter((n) => (state.coins[n] || 0) <= 0);
  if (broke.length) return finishGame(state, rng);
  return false;
}

function resetTurn(state) {
  state.third = null;
  state.bet = null;
  state.guess = null;
  state.outcome = null;
  state.owed = 0;
  state.paid = null;
  state.payX = null;
  state.allIn = false;
  state.luck = null;
  state.sips = null;
  state.flash = null;
  state.starShotOffered = false;
  state.hints = [];
  state.drink = null;
  state.hintColor = null;
  state.luckWheel = null;
  state.pendingOver = false;
}

function dealPosts(state, rng) {
  if (checkOver(state)) return;
  const real = isReal(state);
  const ix = real || state.coins[state.names[state.currentIndex]] > 0 ? state.currentIndex : nextIndex(state, state.currentIndex - 1);
  if (ix < 0) { checkOver(state); return; }
  state.currentIndex = ix;
  clearTable(state);
  resetTurn(state);
  if (state.pile.length < TURN_CARDS) { // v16: out of cards → pause: Add new decks / End game
    state.phase = 'decks';
    state.mode = 'gate';
    state.betMin = 0;
    state.betMax = 0;
    return;
  }
  const posts = take(state, 2);
  state.posts = posts;
  state.mode = isHighLowPosts(posts[0], posts[1]) ? 'highlow' : 'gate';
  state.phase = 'bet';
  if (real) { state.betMin = null; state.betMax = null; return; }
  const name = state.names[state.currentIndex];
  const { min, max } = betBounds(state.pot, state.coins[name]);
  state.betMin = min;
  state.betMax = max;
}

function offerLossFollowup(state) {
  const name = state.names[state.currentIndex];
  const canStar = !!state.starName && state.starName === name && !state.starShotUsed && !state.starShotOffered && state.pile.length > 0;
  if (canStar) {
    state.phase = 'star-shot';
    state.starShotOffered = true;
    return;
  }
  // v16.4: Pay or TRY MY LUCK — the luck wheel must not start until they pick TRY MY LUCK.
  state.phase = 'choice';
}

function settleWin(state, { hold = true } = {}) {
  state.flash = flashOf('goal');
  state.outcome = 'goal';
  state.allIn = false;
  if (isReal(state)) { state.payX = 0; state.refill = null; }
  else {
    const name = state.names[state.currentIndex];
    const takeAmt = Math.min(state.bet, state.pot);
    state.pot -= takeAmt;
    state.coins[name] += takeAmt;
    state.paid = -takeAmt;
    snapshotLeads(state);
    if (state.pot === 0) {
      // Hold the unveil; checkOver runs when they tap continue (pendingOver).
      collectAnte(state);
    } else {
      state.refill = null;
    }
  }
  state.pendingOver = !isReal(state) && state.names.some((n) => (state.coins[n] || 0) <= 0);
  state.phase = hold ? 'unveil' : (state.pendingOver ? 'over' : 'result');
  if (!hold && state.pendingOver) finishGame(state);
}

function settleLoss(state, coinsPaid, sips, toast, luckId) {
  const name = state.names[state.currentIndex];
  const have = state.coins[name];
  const pay = Math.min(have, Math.max(0, coinsPaid));
  state.coins[name] = have - pay;
  state.pot += pay;
  state.paid = pay;
  state.allIn = pay < coinsPaid || (coinsPaid > 0 && state.coins[name] === 0 && pay === have);
  snapshotLeads(state);
  state.sips = toast ? { all: true, count: 1, reason: 'table-toast' } : sips > 0 ? { player: name, count: sips, reason: luckId || 'sips' } : null;
  if (toast) addDrinksAll(state, 1);
  else if (sips > 0) addDrinks(state, name, sips);
  if (luckId === 'all-clear') bumpStat(state, name, 'luckClear');
  if (luckId) state.luck = { id: luckId, label: LUCK_LABELS[luckId], ...applyLuck(luckId, state.owed, have), coinsPaid: pay, sips, toast };
  state.phase = 'result';
  state.flash = flashOf(state.outcome);
  state.refill = null;
  checkOver(state);
}
// Real bets: nothing is counted — the result says how many times their bet the player pays on the table.
function settleLossReal(state, luckId) {
  const name = state.names[state.currentIndex];
  const mult = state.owed;
  const r = luckId ? applyLuckReal(luckId, mult) : { factor: 1, sips: 0, toast: false };
  state.payX = mult * r.factor;
  state.sips = r.toast ? { all: true, count: 1, reason: 'table-toast' } : r.sips > 0 ? { player: name, count: r.sips, reason: luckId } : null;
  if (r.toast) addDrinksAll(state, 1);
  else if (r.sips > 0) addDrinks(state, name, r.sips);
  if (luckId === 'all-clear') bumpStat(state, name, 'luckClear');
  state.luck = luckId ? { id: luckId, label: LUCK_LABELS_REAL[luckId], factor: r.factor, sips: r.sips, toast: r.toast } : null;
  state.phase = 'result';
  state.flash = flashOf(state.outcome);
  state.refill = null;
}

const classify = (state, a, b, c) => (state.mode === 'highlow' ? classifyHighLow(a, b, c, state.guess) : classifyGate(a, b, c));

function resolveWith(state, third, rng) {
  const [a, b] = state.posts;
  const name = state.names[state.currentIndex];
  const quiet = state.blessed.has(name);
  let card3 = third;
  let outcome = classify(state, a, b, card3);
  if (shouldReroll(quiet, outcome, rng)) {
    const repl = replacement(state);
    if (repl) {
      card3 = repl;
      outcome = classify(state, a, b, card3);
    }
  }
  state.hintColor = null;
  outcome = stepDown(quiet, outcome, rng);
  state.third = card3;
  state.outcome = outcome;
  state.flash = flashOf(outcome);
  noteShot(state);
  if (outcome === 'goal') {
    settleWin(state, { hold: true });
    return;
  }
  state.owed = isReal(state) ? lossMult(outcome) : Math.min(state.coins[name], state.bet * lossMult(outcome));
  // Hold the shooting card + drama on screen until they tap continue. Pay / luck comes after.
  state.phase = 'unveil';
}

export function createGame({ names, genders = {}, decks, ante = DEFAULT_ANTE, bankroll, starName = null, blessedNames = [], rng, style = 'coins', pile = null, sets = 1, partyAnimal = null }) {
  if (!Array.isArray(names) || names.length < MIN_PLAYERS || names.length > MAX_PLAYERS) throw new Error('Need 2–16 players');
  const nDecks = clampInt(decks ?? defaultDecks(names.length), MIN_DECKS, MAX_DECKS);
  const real = cleanStyle(style) === 'real';
  const startCoins = real ? 0 : cleanBankroll(bankroll);
  const anteAmt = Math.max(1, Math.floor(Number(ante) || DEFAULT_ANTE));
  const state = {
    names: names.slice(),
    genders: { ...genders },
    style: real ? 'real' : 'coins',
    decks: nDecks,
    sets: pile ? Math.max(1, Math.floor(Number(sets) || 1)) : 1,
    ante: real ? 0 : anteAmt,
    bankroll: startCoins,
    coins: Object.fromEntries(names.map((n) => [n, startCoins])),
    pot: 0,
    currentIndex: 0,
    phase: 'bet',
    posts: null,
    third: null,
    mode: 'gate',
    bet: null,
    guess: null,
    outcome: null,
    owed: 0,
    paid: null,
    payX: null,
    allIn: false,
    luck: null,
    sips: null,
    flash: null,
    refill: null,
    hints: [],
    drink: null,
    drinkSeq: 0,
    hintColor: null,
    starName: starName || null,
    blessed: new Set([...(blessedNames || []), partyAnimal].filter((n) => n && names.includes(n))),
    starShotUsed: false,
    starShotOffered: false,
    // v16 "Keep using the current decks": the next game continues from the remaining pile (no reshuffle).
    pile: pile ? pile.slice() : shuffle(makeDeck(nDecks), rng),
    order: null,
    betMin: 0,
    betMax: 0,
    stats: Object.fromEntries(names.map((n) => [n, blankStat()])),
    leadSeq: 0,
    reached: {},
    titles: null,
    partyAnimal: null,
    animalWheel: null,
    pendingOver: false,
    luckWheel: null,
  };
  // Party Animal of the previous game shoots first and gets the quiet blessed combat perks (stacks if already blessed).
  if (partyAnimal && names.includes(partyAnimal)) state.currentIndex = names.indexOf(partyAnimal);
  if (!real) {
    collectAnte(state);
    // Opening pot must not start below MIN_POT when the table can cover it (default ante already guarantees this).
    if (state.pot < MIN_POT) {
      const need = MIN_POT - state.pot;
      let left = need;
      for (const n of state.names) {
        if (left <= 0) break;
        const extra = Math.min(state.coins[n], left);
        if (extra > 0) {
          state.coins[n] -= extra;
          state.pot += extra;
          state.refill.paid[n] = (state.refill.paid[n] || 0) + extra;
          left -= extra;
        }
      }
      state.refill.pot = state.pot;
    }
    // Opening ante is not a mid-game "pot emptied" refill — don't flash that banner on the first result.
    state.refill = null;
  }
  dealPosts(state, rng);
  return state;
}

export function act(state, action, rng) {
  const type = action?.type;
  const real = isReal(state);
  if (state.phase === 'over' && type !== 'end') return state;
  if (type === 'end') {
    finishGame(state, rng);
    return state;
  }
  // v16.4: after the shooting card + drama, the player taps to continue.
  if (type === 'continue') {
    if (state.phase !== 'unveil') throw new Error('Nothing to continue');
    if (state.outcome === 'goal') {
      if (checkOver(state, rng)) return state;
      state.phase = 'result';
      return state;
    }
    offerLossFollowup(state);
    return state;
  }
  if (type === 'pay') {
    if (state.phase !== 'choice' && state.phase !== 'luck') throw new Error('No pay now');
    if (real) settleLossReal(state, null);
    else settleLoss(state, state.owed, 0, false, null);
    return state;
  }
  if (type === 'add-decks') {
    if (state.phase !== 'decks') throw new Error('The pile still has cards');
    addDecks(state, rng);
    dealPosts(state, rng);
    return state;
  }
  if (type === 'hint') {
    if (state.phase !== 'bet') throw new Error('Get Drink & Hint is only before you bet or choose');
    const slices = floatSlices(HINT_SLICES, rng);
    const id = pickLuck(slices, rng());
    const s = slices.find((x) => x.id === id) || HINT_SLICES.find((x) => x.id === id);
    const hint = s.hint ? makeHint(state, rng) : null;
    state.drinkSeq = (state.drinkSeq || 0) + 1;
    if (s.all) addDrinksAll(state, s.shots);
    else addDrinks(state, state.names[state.currentIndex], s.shots);
    const entry = { seq: state.drinkSeq, id, label: s.label, shots: s.shots, all: s.all, player: state.names[state.currentIndex], hint: hint ? hint.text : null, kind: hint ? hint.type : null, slices: publicSlices(slices) };
    state.hints = [...(state.hints || []), entry];
    state.drink = entry;
    return state;
  }
  if (type === 'chicken') {
    if (state.phase !== 'bet') throw new Error('Cannot chicken out now');
    const name = state.names[state.currentIndex];
    state.outcome = 'chicken';
    state.flash = flashOf('chicken');
    state.bet = 0;
    state.owed = 0;
    state.paid = 0;
    state.payX = real ? 0 : null;
    state.sips = { player: name, count: 1, reason: 'chicken' };
    addDrinks(state, name, 1);
    noteShot(state);
    state.phase = 'result';
    state.refill = null;
    state.hintColor = null;
    return state;
  }
  if (type === 'bet') {
    if (state.phase !== 'bet') throw new Error('Cannot bet now');
    const name = state.names[state.currentIndex];
    if (state.mode === 'highlow') {
      if (action.guess !== 'high' && action.guess !== 'low') throw new Error('Guess high or low');
      state.guess = action.guess;
    } else {
      state.guess = null;
    }
    if (real) {
      state.bet = null;
    } else {
      const amount = clampBet(action.amount, state.pot, state.coins[name]);
      if (amount <= 0) throw new Error('Nothing to bet');
      state.bet = amount;
    }
    resolveWith(state, take(state, 1)[0], rng);
    return state;
  }
  if (type === 'star-shot') {
    if (state.phase !== 'star-shot') throw new Error('No Star shot now');
    state.starShotUsed = true;
    // The replacement card stands as-is (no second blessed pass). The old third card stays dealt (never reused).
    const card3 = take(state, 1)[0];
    const [a, b] = state.posts;
    const outcome = classify(state, a, b, card3);
    state.third = card3;
    state.outcome = outcome;
    state.flash = flashOf(outcome);
    noteShot(state);
    if (outcome === 'goal') {
      settleWin(state, { hold: true });
    } else {
      const name = state.names[state.currentIndex];
      state.owed = real ? lossMult(outcome) : Math.min(state.coins[name], state.bet * lossMult(outcome));
      state.phase = 'unveil';
    }
    return state;
  }
  if (type === 'skip-star-shot') {
    if (state.phase !== 'star-shot') throw new Error('No Star shot now');
    state.phase = 'choice';
    return state;
  }
  if (type === 'luck') {
    if (state.phase !== 'choice' && state.phase !== 'luck') throw new Error('No luck spin now');
    const name = state.names[state.currentIndex];
    const kind = state.starName && state.starName === name ? 'star' : 'normal';
    const slices = luckSlices(kind, state.style, rng);
    const id = pickLuck(slices, rng());
    state.luckWheel = { slices: publicSlices(slices), winner: id, kind };
    state.phase = 'luck';
    if (real) { settleLossReal(state, id); return state; }
    const have = state.coins[name];
    const r = applyLuck(id, state.owed, have);
    settleLoss(state, r.coinsPaid, r.sips, r.toast, id);
    // settleLoss sets phase to result/over; the client still animates using luckWheel.
    return state;
  }
  if (type === 'skip-luck') {
    if (state.phase !== 'choice' && state.phase !== 'luck') throw new Error('No luck spin now');
    if (real) settleLossReal(state, null);
    else settleLoss(state, state.owed, 0, false, null);
    return state;
  }
  if (type === 'next') {
    if (state.phase !== 'result') throw new Error('Turn is not finished');
    if (checkOver(state)) return state;
    const from = state.currentIndex;
    const ix = nextIndex(state, from);
    if (ix < 0) { checkOver(state); return state; }
    state.currentIndex = ix;
    dealPosts(state, rng);
    return state;
  }
  throw new Error('Unknown action');
}

// v16.1 RANKS ONLY on the phone: a card is sent as { rank, value, label: rank } — no suit, colour, glyph or deck.
// Suits stay private (pile) and only reach the table through a Get Drink & Hint text.
export const publicCard = (c) => (c ? { rank: c.rank, value: c.value, label: c.rank } : null);

// What the phone is allowed to see. Never includes the pile, blessed, hintColor, or a reroll/step flag.
export function publicView(state) {
  const name = state.names[state.currentIndex] || null;
  const real = isReal(state);
  const { min, max } = name && !real ? betBounds(state.pot, state.coins[name] || 0) : { min: 0, max: 0 };
  const kind = state.starName && state.starName === name ? 'star' : 'normal';
  return {
    players: state.names.slice(),
    genders: { ...state.genders },
    style: real ? 'real' : 'coins',
    coins: real ? null : { ...state.coins },
    pot: real ? null : state.pot,
    ante: state.ante,
    decks: state.decks,
    bankroll: state.bankroll,
    current: name,
    phase: state.phase,
    posts: state.posts ? state.posts.map(publicCard) : null,
    third: publicCard(state.third),
    mode: state.mode,
    bet: state.bet,
    guess: state.guess,
    outcome: state.outcome,
    owed: state.owed,
    paid: state.paid,
    payX: state.payX ?? null,
    allIn: state.allIn,
    luck: state.luck,
    luckSlices: state.luckWheel ? state.luckWheel.slices : (state.phase === 'choice' ? null : null),
    luckKind: state.luckWheel ? state.luckWheel.kind : null,
    luckWinner: state.luckWheel ? state.luckWheel.winner : null,
    sips: state.sips,
    titles: state.titles || null,
    partyAnimal: state.partyAnimal || null,
    animalWheel: state.animalWheel || null,
    stats: state.stats ? Object.fromEntries(Object.entries(state.stats).map(([n, s]) => [n, { ...s }])) : null,
    flash: state.flash,
    refill: state.refill,
    hints: (state.hints || []).map((h) => ({ ...h })),
    drink: state.drink ? { ...state.drink } : null,
    out: real ? [] : state.names.filter((n) => (state.coins[n] || 0) <= 0),
    drinkers: state.phase === 'over' ? (state.drinkers || []) : [],
    betMin: real ? null : state.phase === 'bet' ? min : state.betMin,
    betMax: real ? null : state.phase === 'bet' ? max : state.betMax,
    starShotAvailable: state.phase === 'star-shot',
    outOfCards: state.phase === 'decks',
    over: state.phase === 'over',
    order: state.order,
  };
}

// v15.3/v16 USED-CARDS view (advanced session only — the API adds it, never publicView): per rank A..K how many of
// the cards ever brought into this shoe (decks × sets, incl. carried-over games) are dealt and how many remain.
export function usedCards(state) {
  const sets = state.sets || 1;
  const total = state.decks * 4 * sets;
  const left = new Array(13).fill(0);
  for (const c of state.pile) left[rankValue(c.rank) - 1] += 1;
  return {
    ranks: RANKS.map((rank, i) => ({ rank, dealt: total - left[i], left: left[i] })),
    pile: state.pile.length,
    total: state.decks * 52 * sets,
    sets,
  };
}

// Serialize private state for the sealed ticket / room row (Set → array).
// v15.2 COMPACT shoe: each card in pile/discard = 1 byte (deck*52 + suit*13 + rank), base64 → a 4-deck shoe is
// ~280 chars instead of ~30 KB of card objects (the old ticket overflowed the action route's body limit).
export const cardCode = (c) => (c.deck || 0) * 52 + SUITS.indexOf(c.suit) * 13 + (rankValue(c.rank) - 1);
export function cardFromCode(code) {
  const deck = Math.floor(code / 52), r = code % 52;
  return card(RANKS[r % 13], SUITS[Math.floor(r / 13)], deck);
}
const packCards = (cards) => (typeof Buffer !== 'undefined' ? Buffer.from(cards.map(cardCode)).toString('base64') : btoa(String.fromCharCode(...cards.map(cardCode))));
const unpackCards = (s) => {
  if (Array.isArray(s)) return s; // tolerate the old object form
  if (typeof s !== 'string' || !s) return [];
  const bytes = typeof Buffer !== 'undefined' ? [...Buffer.from(s, 'base64')] : [...atob(s)].map((ch) => ch.charCodeAt(0));
  return bytes.map(cardFromCode);
};
const packOne = (c) => (c ? cardCode(c) : null);
const unpackOne = (x) => (x == null ? null : typeof x === 'number' ? cardFromCode(x) : x);
export function dumpState(state) {
  return {
    ...state,
    blessed: [...state.blessed],
    pile: packCards(state.pile),
    discard: undefined, // v16: dealt cards are gone for good (no reshuffle) — nothing to keep
    posts: state.posts ? state.posts.map(packOne) : null,
    third: packOne(state.third),
  };
}
export function loadState(raw) {
  return {
    ...raw,
    blessed: new Set(raw.blessed || []),
    pile: unpackCards(raw.pile),
    posts: Array.isArray(raw.posts) ? raw.posts.map(unpackOne) : null,
    third: unpackOne(raw.third),
  };
}
