import { route, json, readJson, HttpError } from '@/lib/http';
import { validatePlayers, createDragonGateRoom } from '@/lib/game';
import { isGameEnabled } from '@/lib/games';
import { listPool } from '@/lib/surprises';
import { assignAnimals, publicAnimals } from '@/lib/animals';
import { getUser, audit, throttle } from '@/lib/auth';
import { resolveRoomStar, publicStar, publicPics, loadPrev } from '@/lib/partystar';
import { ownerOf, ownerFirst } from '@/lib/profile';
import { beginTicket, startState, dumpState, defaultDecks, DEFAULT_ANTE, defaultBankroll, cleanBankroll, viewOf, seenFor, carriedShoe, GAME } from '@/lib/dragon-gate/session.js';
import { cleanStyle } from '@/lib/dragon-gate/engine.js';

// DRAGON GATE start: validate players, deal a table (ante + first posts) with server-side perks, return a public
// view + either a hosted room or a sealed ticket. Every later action goes through POST /api/dragon-gate/action.
export const POST = route(async (req) => {
  const body = await readJson(req, 8 * 1024);
  if (!(await isGameEnabled(GAME))) throw new HttpError(403, 'This game is currently disabled');
  const { names: entered, genders } = validatePlayers(body.players);
  const session = await getUser(req); // v15.3: also decides the advanced used-cards view
  const user = body.host === true ? session : null;
  const owner = ownerOf(user, body.host === true, entered);
  const names = ownerFirst(entered, owner);
  const n = names.length;
  let decks = body.decks == null ? defaultDecks(n) : Math.floor(Number(body.decks));
  if (!Number.isInteger(decks) || decks < 2 || decks > 4) throw new HttpError(400, 'Pick 2, 3 or 4 decks');
  const bankroll = cleanBankroll(body.bankroll); // 100–1500 step 100, else 500
  const style = cleanStyle(body.style); // v16: 'coins' (default) | 'real' (real bets on the table, no scores)
  const carry = body.keep ? await carriedShoe(body.keep) : null; // v16: keep using the current decks
  // v16.4: previous Party Animal (from the last game's ticket or room) shoots first + quiet blessed perks.
  let partyAnimal = carry?.partyAnimal || null;
  if (!partyAnimal && body.partyFrom) {
    try {
      const meta = await carriedShoe(body.partyFrom);
      if (meta?.partyAnimal) partyAnimal = meta.partyAnimal;
    } catch { /* expired proof — start without a carried Party Animal */ }
  }
  const prev = body.prev ? await loadPrev(user, body.prev, GAME) : null;
  const pool = await listPool();
  const same = prev?.animals && prev.players.length === names.length && names.every((nm) => prev.players.includes(nm) && prev.animals[nm]);
  const fixed = owner?.fav ? { name: owner.name, id: owner.fav } : null;
  const raw = same ? structuredClone(prev.animals) : assignAnimals(names, pool, fixed);
  const animals = publicAnimals(raw);
  const { creator, star } = await resolveRoomStar(user, body.host === true, GAME, names, genders, prev, owner);
  let room = null;
  let ticket = null;
  let wheel = null;
  let state;
  if (creator) {
    const t = await throttle(req, 'room'); await t.fail();
    state = startState({ names, genders, decks, bankroll, star, style, carry, partyAnimal });
    room = await createDragonGateRoom({ players: names, genders, animals: raw, creator, star, gate: dumpState(state) });
    await audit(user, 'room_create', room.code, { game: GAME, star: star ? star.player : null }, req);
  } else {
    const begun = beginTicket({ names, genders, decks, bankroll, star, animals: raw, style, carry, partyAnimal });
    state = begun.state;
    ticket = begun.ticket;
    wheel = begun.wheelTicket;
  }
  return json(viewOf(state, {
    animals,
    genders,
    star: publicStar(star),
    pics: publicPics(star),
    defaults: { decks: defaultDecks(n), bankroll: defaultBankroll(), ante: DEFAULT_ANTE },
    ...(room ? { room: { code: room.code, token: room.token } } : { ticket, wheelTicket: wheel }),
    ...(seenFor(session, state) ? { seen: seenFor(session, state) } : {}),
  }));
}, { mutation: true });
