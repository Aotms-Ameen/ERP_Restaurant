// SERVER-ONLY Dragon Gate session: sealed tickets (plain games) or a host room row.
// Blessed identity and the draw pile live only in the sealed/private blob — never in the public JSON.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { HttpError } from '../http.js';
import { sha256 } from '../auth.js';
import { signTicket, hasQuiet } from '../partystar.js';
import { normalizeCode } from '../game.js';
import { tx, q } from '../db.js';
import { createGame, act, publicView, dumpState, loadState, defaultDecks, defaultBankroll, cleanBankroll, cleanStyle, DEFAULT_ANTE, cryptoRng, usedCards } from './engine.js';

const GAME = 'dragon-gate';
const GATE_MS = 24 * 3600 * 1000;
let KEY = null;
const key = () => (KEY ||= createHash('sha256').update('party-gate:' + (process.env.WHEEL_SECRET || process.env.DATABASE_URL || process.env.POSTGRES_URL || process.env.POSTGRES_PRISMA_URL || 'local-dev')).digest());
const mac = (b) => createHmac('sha256', key()).update(b).digest('base64url');
// HMAC-style play ticket (separate from the short /api/wheel ticket, which is capped at 6 KB).
function signGate(obj) {
  const b = Buffer.from(JSON.stringify({ ...obj, t: Date.now() })).toString('base64url');
  return `g1.${b}.${mac(b)}`;
}
function verifyGate(t) {
  if (typeof t !== 'string' || t.length > 120_000) return null;
  const parts = t.split('.');
  if (parts[0] !== 'g1' || parts.length !== 3) return null;
  const [, b, m] = parts;
  const want = Buffer.from(mac(b)), got = Buffer.from(m);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const o = JSON.parse(Buffer.from(b, 'base64url').toString());
    if (!o || o.g !== GAME || !Array.isArray(o.p) || Date.now() - o.t > GATE_MS) return null;
    return o;
  } catch { return null; }
}

function seal(obj) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(deflateRawSync(Buffer.from(JSON.stringify(obj), 'utf8'))), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
function open(s) {
  if (typeof s !== 'string' || s.length > 80_000) throw new HttpError(400, 'Invalid or expired game ticket');
  try {
    const buf = Buffer.from(s, 'base64url');
    const iv = buf.subarray(0, 12);
    const tag = buf.subarray(12, 28);
    const enc = buf.subarray(28);
    const d = createDecipheriv('aes-256-gcm', key(), iv);
    d.setAuthTag(tag);
    return JSON.parse(inflateRawSync(Buffer.concat([d.update(enc), d.final()])).toString());
  } catch {
    throw new HttpError(400, 'Invalid or expired game ticket');
  }
}

function blessedOf(star) {
  if (!star) return [];
  return [...new Set([star.blessed, star.owner, star.player].filter(Boolean))].filter((n) => hasQuiet(star, n));
}

// v16: style 'coins' | 'real'; carry = { pile, decks, sets } from carriedShoe() ("Keep using the current decks").
export function startState({ names, genders, decks, bankroll, star, rng, style, carry, partyAnimal = null }) {
  const n = names.length;
  const animal = partyAnimal || carry?.partyAnimal || null;
  return createGame({
    names,
    genders,
    style: cleanStyle(style),
    ...(carry ? { pile: carry.pile, sets: carry.sets } : {}),
    decks: carry ? carry.decks : (decks ?? defaultDecks(n)),
    ante: DEFAULT_ANTE,
    bankroll: cleanBankroll(bankroll),
    starName: star?.player || null,
    blessedNames: blessedOf(star),
    partyAnimal: animal && names.includes(animal) ? animal : null,
    rng: rng || cryptoRng(),
  });
}

function pack(state, names, animals, starRound) {
  return signGate({ g: GAME, p: names, a: animals || undefined, r: starRound || 0, k: seal(dumpState(state)) });
}
// v16: a Real bets game has no ranking → u:1 tells /api/wheel to spin with equal base slices (order ignored).
function wheelTicket(names, animals, starRound, style) {
  return signTicket({ g: GAME, p: names, a: animals || undefined, r: starRound || 0, ...(style === 'real' ? { u: 1 } : {}) });
}

export function viewOf(state, extras = {}) {
  return { ...publicView(state), ...extras };
}

export function beginTicket({ names, genders, decks, bankroll, star, animals, rng, style, carry, partyAnimal = null }) {
  const state = startState({ names, genders, decks, bankroll, star, rng, style, carry, partyAnimal });
  const ticket = pack(state, names, animals, star?.round || 0);
  return { state, ticket, wheelTicket: wheelTicket(names, animals, star?.round || 0, state.style) };
}

// v16 "Keep using the current decks": the remaining pile (+ deck count and how many sets were added) of the
// previous game, proven by its sealed ticket or its room { code, token }. The phone never sees the pile itself.
export async function carriedShoe(keep) {
  if (!keep || typeof keep !== 'object') return null;
  let raw = null;
  if (typeof keep.ticket === 'string') {
    const o = verifyGate(keep.ticket);
    if (!o?.k) throw new HttpError(400, 'Those decks have expired — start with new decks');
    raw = open(o.k);
  } else if (keep.room && keep.room.code && typeof keep.room.token === 'string') {
    const code = normalizeCode(keep.room.code);
    const r = await q('SELECT game, player_token_hash, state FROM rooms WHERE code=$1', [code]);
    const room = r.rows[0];
    if (!room || room.game !== GAME || sha256(keep.room.token) !== room.player_token_hash || !room.state?.gate) {
      throw new HttpError(403, 'Those decks are not available on this device');
    }
    raw = room.state.gate;
  } else {
    return null;
  }
  const st = loadState(raw);
  return { pile: st.pile, decks: st.decks, sets: st.sets || 1, partyAnimal: st.partyAnimal || null };
}

export function playTicket(ticket, action, rng) {
  const o = verifyGate(ticket);
  if (!o?.k) throw new HttpError(400, 'Invalid or expired game ticket');
  const state = loadState(open(o.k));
  act(state, action, rng || cryptoRng());
  const next = pack(state, o.p, o.a, o.r);
  return { state, ticket: next, wheelTicket: wheelTicket(o.p, o.a, o.r, state.style), players: o.p, animals: o.a, round: o.r };
}

export async function playRoom(code, token, action, rng) {
  code = normalizeCode(code);
  return tx(async (c) => {
    const r = await c.query('SELECT * FROM rooms WHERE code=$1 FOR UPDATE', [code]);
    const room = r.rows[0];
    if (!room) throw new HttpError(404, 'Room not found');
    if (room.game !== GAME) throw new HttpError(400, 'This is not a Dragon Gate room');
    if (!token || typeof token !== 'string' || sha256(token) !== room.player_token_hash) {
      throw new HttpError(403, 'This device is not the host of this room');
    }
    if ((room.status || 'active') !== 'active') throw new HttpError(409, 'This game has ended');
    const raw = room.state?.gate;
    if (!raw) throw new HttpError(409, 'This room has no Dragon Gate in play');
    const state = loadState(raw);
    act(state, action, rng || cryptoRng());
    room.state = { ...room.state, gate: dumpState(state) };
    await c.query('UPDATE rooms SET state=$2::jsonb, updated_at=now(), last_activity=now() WHERE code=$1', [code, JSON.stringify(room.state)]);
    return { state, room };
  });
}

export { GAME, blessedOf, DEFAULT_ANTE, defaultDecks, defaultBankroll, cleanBankroll, dumpState, loadState };

// v15.3 used-cards view: ONLY for a signed-in advanced/admin session on this phone (and, in a hosted room, only the
// room's creator). Added to the response next to the public view; never inside publicView or the sealed ticket.
export function seenFor(user, state, room = null) {
  if (!user || !['advanced', 'admin'].includes(user.role)) return null;
  if (room && room.creator_id != null && String(room.creator_id) !== String(user.id)) return null;
  return usedCards(state);
}
