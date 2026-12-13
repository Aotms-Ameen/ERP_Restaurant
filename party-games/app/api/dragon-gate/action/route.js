import { route, json, readJson, HttpError } from '@/lib/http';
import { isGameEnabled } from '@/lib/games';
import { publicAnimals } from '@/lib/animals';
import { publicStar, publicPics } from '@/lib/partystar';
import { getUser } from '@/lib/auth';
import { playTicket, playRoom, viewOf, seenFor, GAME } from '@/lib/dragon-gate/session.js';

const withSeen = (user, state, room) => { const s = seenFor(user, state, room); return s ? { seen: s } : {}; };
const ACTIONS = new Set(['chicken', 'bet', 'star-shot', 'skip-star-shot', 'luck', 'skip-luck', 'next', 'end', 'hint', 'add-decks', 'continue', 'pay']);

// DRAGON GATE action: every deal and perk roll happens here (crypto rng). The phone never sees blessed or rerolls.
export const POST = route(async (req) => {
  const body = await readJson(req, 64 * 1024); // ticket is ~2–3 KB since v15.2 (compact shoe + deflate); headroom
  if (!(await isGameEnabled(GAME))) throw new HttpError(403, 'This game is currently disabled');
  const type = body.action;
  if (!ACTIONS.has(type)) throw new HttpError(400, 'Unknown action');
  const action = type === 'bet' ? { type, amount: body.amount, guess: body.guess } : { type };
  const roomIn = body.room && body.room.code && body.room.token ? body.room : null;
  if (roomIn) {
    let played;
    try { played = await playRoom(roomIn.code, roomIn.token, action); }
    catch (e) { if (e instanceof HttpError) throw e; throw new HttpError(400, e.message || 'Invalid action'); }
    const { state, room } = played;
    return json(viewOf(state, {
      animals: publicAnimals(room.state?.animals),
      genders: room.genders || {},
      star: publicStar(room.party_star),
      pics: publicPics(room.party_star),
      room: { code: room.code, token: roomIn.token },
      ...withSeen(await getUser(req), state, room),
    }));
  }
  if (typeof body.ticket !== 'string') throw new HttpError(400, 'A game ticket or room is required');
  let played;
  try {
    played = playTicket(body.ticket, action);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, e.message || 'Invalid action');
  }
  return json(viewOf(played.state, {
    animals: played.animals ? publicAnimals(played.animals) : {},
    genders: played.state.genders || {},
    ticket: played.ticket,
    wheelTicket: played.wheelTicket,
    ...withSeen(await getUser(req), played.state),
  }));
}, { mutation: true });
