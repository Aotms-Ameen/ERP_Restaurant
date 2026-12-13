'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/components/api';
import { LEVELS, DRINK_CATEGORIES } from '@/lib/content';
import PlayerTag, { WithTag } from '@/components/party/PlayerTag';
import useOwnPlayer from '@/components/party/useOwnPlayer';
import { setPics } from '@/components/party/pics';
import dynamic from 'next/dynamic';
import RunningAnimals from '@/components/RunningAnimals';

// v9: in-game pieces load on demand (prefetched as soon as a game starts) → smaller first load of the setup screen
const loadResults = () => import('@/components/Results');
const loadTimer = () => import('@/components/play/Timer');
const loadConfetti = () => import('@/components/play/Confetti');
const loadSurprise = () => import('@/components/play/SurpriseBody');
const Results = dynamic(loadResults, { ssr: false });
const Timer = dynamic(loadTimer, { ssr: false });
const Confetti = dynamic(loadConfetti, { ssr: false });
const SurpriseBody = dynamic(loadSurprise, { ssr: false });
const prefetchGame = () => { loadTimer(); loadSurprise(); loadResults(); loadConfetti(); };
import AnimalList from '@/components/party/AnimalList';
import StarAnnounce from '@/components/party/StarAnnounce';
import EndWheel from '@/components/party/EndWheel';
import useEndWheel from '@/components/party/useEndWheel';
import PlayerRows from '@/components/party/PlayerRows';
import useNoSelect from '@/components/party/useNoSelect';
import { useI18n } from '@/components/i18n/LanguageProvider';
import { STORE_PLAYERS, MIN, MAX, blank, load, save, loadPlayers } from '@/components/party/store';

const STORE_LEVEL = 'partygames.tod.level';
const STORE_ROOM = 'partygames.tod.room';
const Shimmer = ({ w = '80%', h = 22 }) => <span className="shimmer" style={{ width: w, height: h }} aria-hidden="true" />;

export default function TruthOrDare() {
  useNoSelect();
  const { t, err, cardText, surpriseText, tx } = useI18n();
  const end = useEndWheel('truth-or-dare'); // v12b 🎡 shared end-of-game step (lib/gameSlots.js wheel flag)
  const [players, setPlayers] = useState([blank(), blank()]);
  const [level, setLevel] = useState('children');
  const [error, setError] = useState('');
  const [missing, setMissing] = useState([]);
  const [room, setRoom] = useState(null);
  const [token, setToken] = useState(null);
  const [busy, setBusy] = useState(false);
  // v5 instant feel: the tapped action drives the UI immediately; the server response fills in content.
  const [pending, setPending] = useState(null); // 'truth' | 'dare' | 'next' | 'chicken' | 'surprise' | 'level' | 'end'
  const [revealing, setRevealing] = useState(false); // v6 open animal list shown once after Start
  const [reduced, setReduced] = useState(false);
  const [toast, setToast] = useState('');
  const [reveal, setReveal] = useState(null);
  const [host, setHost] = useState(false); // v11: opened from an advanced user's Rooms page (?host=1) → room saved under their login
  useOwnPlayer(host, setPlayers); // v14: host room → my game name is the first (locked) player
  useEffect(() => { setPics(room?.pics); }, [room?.pics]); // v14: host's picture instead of their animal emoji
  const toastTimer = useRef();
  const [petMs, setPetMs] = useState(20000);
  const petted = useRef({}); // id -> pet start (performance.now())
  const onPetted = useCallback((map) => { petted.current = map; }, []);

  useEffect(() => {
    api('/api/config').then((d) => d?.petSeconds && setPetMs(d.petSeconds * 1000)).catch(() => {});
    const p = loadPlayers();
    if (p) setPlayers(p);
    const l = load(STORE_LEVEL, 'children');
    if (LEVELS.some((x) => x.id === l)) setLevel(l);
    setReduced(!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    if (new URLSearchParams(window.location.search).get('host') === '1') setHost(true);
    const r = load(STORE_ROOM, null);
    if (r?.code && r?.token) {
      api(`/api/rooms/${r.code}`).then((d) => {
        setRoom(d.room); setToken(r.token);
        if (d.room.status === 'active' && r.revealed === false) setRevealing(true);
      }).catch(() => save(STORE_ROOM, null));
    }
  }, []);

  // v12b 🎡 shared end-of-game wheel: EVERY ended room (star or not) has room.wheel; its proof starts the next game
  useEffect(() => { if (room?.wheel && token) end.show(room.wheel, { code: room.code, token }); else end.reset(); }, [room?.wheel, room?.code, token]); // eslint-disable-line react-hooks/exhaustive-deps

  function flash(msg) {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  }

  async function start() {
    setError('');
    setMissing([]);
    const filled = players.map((p) => ({ ...p, name: p.name.trim() })).filter((p) => p.name);
    if (filled.length < MIN) return setError(t('err.minPlayers', { n: MIN }));
    const seen = new Set();
    for (const p of filled) {
      if (seen.has(p.name.toLowerCase())) return setError(t('err.duplicateName', { name: p.name }));
      seen.add(p.name.toLowerCase());
    }
    const noGender = players.map((p, i) => (p.name.trim() && !p.gender ? i : -1)).filter((i) => i >= 0);
    if (noGender.length) { setMissing(noGender); return setError(t('err.needGender')); }
    setBusy(true);
    try {
      const prev = end.prev(); // v12/v12b: same group again (any room) → the last wheel winner is the new Party Star
      const d = await api('/api/rooms', { method: 'POST', body: { game: 'truth-or-dare', level, players: filled, ...(host ? { host: true } : {}), ...(prev ? { prev } : {}) } });
      end.clear();
      save(STORE_PLAYERS, filled);
      save(STORE_LEVEL, level);
      save(STORE_ROOM, { code: d.room.code, token: d.token, revealed: false });
      setPlayers(filled);
      setToken(d.token);
      setRoom(d.room);
      setRevealing(true);
      window.scrollTo(0, 0);
    } catch (e) {
      setError(err(e.message));
    } finally {
      setBusy(false);
    }
  }

  // One request per tap; the response IS the new state (no refetch, no prefetch, no cached cards).
  const inFlight = useRef(false);
  async function act(body, kind) {
    if (inFlight.current) return null; // double-tap guard (sync, before React re-renders)
    inFlight.current = true;
    setPending(kind || body.action);
    setBusy(true);
    try {
      const d = await api(`/api/rooms/${room.code}/action`, { method: 'POST', body, headers: { 'x-room-token': token } });
      setRoom(d.room);
      return d.room;
    } catch (e) {
      flash(err(e.message));
      if (e.status === 409) api(`/api/rooms/${room.code}`).then((d) => setRoom(d.room)).catch(() => {});
      return null;
    } finally {
      inFlight.current = false;
      setPending(null);
      setBusy(false);
    }
  }

  async function chickenOut() {
    const now = performance.now();
    const pets = Object.entries(petted.current).map(([id, start]) => ({ id, elapsedMs: Math.round(now - start) }));
    const r = await act({ action: 'chicken', petted: pets }, 'chicken');
    if (r?.lastChicken) setReveal(r.lastChicken);
  }
  function finishReveal() {
    setRevealing(false);
    const r = load(STORE_ROOM, null);
    if (r) save(STORE_ROOM, { ...r, revealed: true });
    window.scrollTo(0, 0);
  }

  function endGame() {
    save(STORE_ROOM, null);
    setRoom(null);
    setToken(null);
    setRevealing(false);
  }

  async function endByHost() {
    if (!confirm(t('tod.endConfirm'))) return;
    await act({ action: 'end' }, 'end');
    window.scrollTo(0, 0);
  }

  // v6: in a game the running animals ARE the players' animals (the Human runs as 🏃).
  const roomAnimals = room?.animals && room.status === 'active'
    ? room.players.map((p) => room.animals[p]).filter(Boolean).map((a) => ({ id: a.id, emoji: a.role === 'human' ? '🏃' : a.emoji, happy: a.role === 'human' ? '🧍' : a.emoji, name: a.name }))
    : null;
  useEffect(() => { if (room?.code) { const id = setTimeout(prefetchGame, 300); return () => clearTimeout(id); } return undefined; }, [room?.code]);
  // v10: 'Chicken out' appears only once the question is REVEALED: the drawn card is shown and the 0.45 s flip has
  // finished (never before or during the flip / shimmer). readyCard = the card id whose flip has completed.
  const [readyCard, setReadyCard] = useState(null);
  const shownCard = pending !== 'truth' && pending !== 'dare' && room?.card ? (room.card.itemId ?? room.card.text) : null;
  useEffect(() => {
    if (shownCard == null) { setReadyCard(null); return undefined; }
    const id = setTimeout(() => setReadyCard(shownCard), reduced ? 0 : 480);
    return () => clearTimeout(id);
  }, [shownCard, reduced]);
  const animals = <RunningAnimals key={room?.code || 'setup'} animals={roomAnimals} onPettedChange={onPetted} petMs={petMs} />;

  if (!room) {
    const lvl = LEVELS.find((l) => l.id === level);
    return (
      <>
        {animals}
        <div className="topbar" style={{ marginTop: 8 }}>
          <Link className="icon-btn" href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>← {t('nav.games')}</Link>
          <h2>🍸 {t('game.tod')}</h2>
          <span style={{ width: 44 }} />
        </div>
        {host && <p className="host-note" data-host-note>🎛️ {t('setup.hostTod')}</p>}
        <div className="section">
          <div className="row" style={{ alignItems: 'center' }}>
            <div className="label" style={{ margin: 0 }}>{t('setup.whosPlaying')}</div>
            <div className="count" style={{ textAlign: 'right' }}>{players.length} / {MAX}</div>
          </div>
          <PlayerRows players={players} setPlayers={setPlayers} missing={missing} onFixed={() => { setMissing([]); setError(''); }} />
        </div>
        <div className="section">
          <div className="label">{t('level.label')}</div>
          <div className="levels">
            {LEVELS.map((l) => (
              <button key={l.id} className={`level ${l.id}`} data-level={l.id} aria-pressed={level === l.id} onClick={() => setLevel(l.id)}>
                <span className="e">{l.emoji}</span><span className="t">{t(`level.${l.id === 'children' ? 'newbies' : l.id}`)}</span>
              </button>
            ))}
          </div>
          <p className="level-hint">{t(`level.${lvl.id === 'children' ? 'newbies' : lvl.id}Hint`)}</p>
        </div>
        <div className="error" role="alert">{error}</div>
        <div className="section">
          <button className="btn btn-primary" data-act="start" disabled={busy} onClick={start}>{busy ? t('setup.starting') : t('setup.start')}</button>
        </div>
        <aside className="note">{t('setup.todNote')}</aside>
      </>
    );
  }

  const lvl = LEVELS.find((l) => l.id === room.level) || LEVELS[0];
  const card = room.card;
  if (room.status && room.status !== 'active') {
    const lc = room.lastChicken && DRINK_CATEGORIES.find((c) => c.id === room.lastChicken.category);
    return (
      <>
        <div className="topbar" style={{ marginTop: 8 }}>
          <Link className="icon-btn" href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>← {t('nav.games')}</Link>
          <span className={`badge ${lvl.id}`}>{lvl.emoji} {t(`level.${lvl.id === 'children' ? 'newbies' : lvl.id}`)}</span>
          <button className="icon-btn" data-act="end" onClick={endGame}>{t('tod.newGame')}</button>
        </div>
        <p className="room-code">{t('tod.roomCode')}<b data-room-code>{room.code}</b></p>
        {reveal && lc && <div className="closed-banner">🐔 {reveal.player}: {lc.emoji} {tx(reveal.text)}</div>}
        <EndWheel end={end} label={room.star?.label} />
        <Results room={room} />
        <Confetti />
        <div className="section"><button className="btn btn-primary" data-act="new-game" onClick={endGame}>{t('tod.playAgain')}</button></div>
        <p className="footer">{t('home.footer')}</p>
      </>
    );
  }
  const g = room.genders || {};
  const cat = reveal && DRINK_CATEGORIES.find((c) => c.id === reveal.category);
  const sp = room.surprise;
  if (revealing) {
    const has = (r) => Object.values(room.animals || {}).filter((a) => a.role === r).length;
    return (
      <>
        <div className="topbar" style={{ marginTop: 8 }}>
          <Link className="icon-btn" href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>← {t('nav.games')}</Link>
          <span className={`badge ${lvl.id}`}>{lvl.emoji} {t(`level.${lvl.id === 'children' ? 'newbies' : lvl.id}`)}</span>
          <span style={{ width: 44 }} />
        </div>
        <div className="reveal-stage" data-reveal-stage>
          <h2 className="reveal-title">🐾 {t('meet.title')}</h2>
          <p className="count" style={{ textAlign: 'center' }}>{has('human') ? t('meet.countHuman', { predators: has('predator'), prey: has('prey') }) : t('meet.count', { predators: has('predator'), prey: has('prey') })}</p>
          <AnimalList players={room.players} animals={room.animals} genders={room.genders} star={room.star} />
          <p className="count" style={{ textAlign: 'center' }}>{t('meet.hint')}</p>
          <button className="btn btn-primary" data-act="begin" onClick={finishReveal}>{t('meet.begin')}</button>
          <StarAnnounce star={room.star} />
        </div>
      </>
    );
  }
  // Flip state: Truth/Dare tap flips immediately; Next / Chicken / surprise Done flip back immediately.
  const drawing = pending === 'truth' || pending === 'dare';
  const leaving = pending === 'next' || pending === 'chicken' || pending === 'surprise';
  const flipped = drawing || (!leaving && !!(card || sp));
  const faceType = drawing ? pending : card ? card.type : sp ? 'surprise' : 'truth';
  const showCardButtons = drawing || (!leaving && !!card);
  const showSurpriseButtons = !leaving && !drawing && !card && !!sp;
  const heat = room.total ? Math.min(1, (room.drawn || 0) / room.total) : 0;
  return (
    <>
      {animals}
      <div className="topbar" style={{ marginTop: 8 }}>
        <Link className="icon-btn" href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>← {t('nav.games')}</Link>
        <span className={`badge ${lvl.id}`}>{lvl.emoji} {t(`level.${lvl.id === 'children' ? 'newbies' : lvl.id}`)}</span>
        <button className="icon-btn" data-act="end" onClick={endGame}>{t('tod.newGame')}</button>
      </div>
      <p className="room-code">{t('tod.roomCode')}<b data-room-code>{room.code}</b></p>
      <div className="heat" data-heat={Math.round(heat * 100)} aria-label={`Heat: ${room.drawn || 0} of ${room.total} turns played`}>
        <span className="heat-label">🔥 {t('tod.heat')}</span>
        <span className="heat-bar"><span className="heat-fill" style={{ transform: `scaleX(${heat})` }} /></span>
        <span className="heat-count" data-questions-left={room.questionsLeft}>{room.drawn || 0}/{room.total}</span>
      </div>
      {room.virus && (
        <div className="virus-banner" data-virus={room.virus.turnsLeft}>🦠 {tx(room.virus.src || room.virus.text)} <b>· {room.virus.turnsLeft === 1 ? t('tod.virusLeftOne') : t('tod.virusLeft', { n: room.virus.turnsLeft })}</b></div>
      )}
      <div className="turn">
        {sp && !leaving && !drawing ? (
          <><div className="pass">{t('tod.everyone')}</div><div className="who">✨ {t('tod.surpriseCard')}</div></>
        ) : leaving ? (
          <><div className="pass">{t('tod.passTo')}</div><div className="who"><Shimmer w="55%" h={34} /></div></>
        ) : (
          <>
            <div className="pass">{flipped ? t('tod.yourCard') : t('tod.passTo')}</div>
            <div className="who"><PlayerTag name={room.current} animals={room.animals} genders={g} />{flipped ? '' : t('tod.turn')}</div>
          </>
        )}
      </div>
      <div className={`flip-card ${flipped ? 'flipped' : ''} ${reduced ? 'reduced' : ''}`} data-flipped={flipped ? '1' : '0'}>
        <div className="flip-inner">
          <div className="face face-a" aria-hidden={flipped}>
            <div className="deck-mark">🤫 <span>{t('tod.or')}</span> 🔥</div>
            <div className="count">{t('tod.prompt')}</div>
          </div>
          <div className={`face face-b ${faceType}`} aria-hidden={!flipped} data-face={faceType}>
            {drawing || (!card && !sp) ? (
              <>
                <div className="kind">{faceType === 'truth' ? `🤫 ${t('tod.truth')}` : `🔥 ${t('tod.dare')}`}</div>
                <div className="text"><Shimmer w="90%" /><Shimmer w="70%" /><Shimmer w="50%" /></div>
              </>
            ) : card ? (
              <>
                <div className="kind" data-human-card={card.human ? '1' : undefined}>{card.type === 'truth' ? `🤫 ${t('tod.truth')}` : `🔥 ${t('tod.dare')}`}{card.human ? ` · 🧍 ${t('tod.humanCard')}` : ''}</div>
                <div className="text card-in" data-card-text key={card.itemId}>
                  <WithTag text={cardText(card)} name={card.whoIsPlayer || card.whoRef?.kind === 'player' ? card.who : null} animals={room.animals} genders={g} />
                </div>
                {card.seconds ? <Timer key={`timer-${card.itemId}`} seconds={card.seconds} /> : null}
              </>
            ) : (
              <>
                <SurpriseBody key={sp.id} sp={sp} players={room.players} animals={room.animals} genders={g} />
              </>
            )}
          </div>
        </div>
      </div>
      {showCardButtons ? (
        <div className="stack">
          <button className={`btn btn-primary ${pending === 'next' ? 'is-pending' : ''}`} data-act="next" disabled={busy}
            onClick={async () => { await act({ action: 'done' }, 'next'); window.scrollTo(0, 0); }}>{t('tod.doneNext')}</button>
          {(pending === 'chicken' || (!drawing && readyCard != null && readyCard === shownCard)) && (
            <button className={`btn btn-chicken chicken-in ${pending === 'chicken' ? 'is-pending' : ''}`} data-act="chicken" disabled={busy} onClick={chickenOut}>{t('tod.chicken')}</button>
          )}
        </div>
      ) : showSurpriseButtons ? (
        <div className="stack">
          <button className="btn btn-primary" data-act="surprise-done" disabled={busy}
            onClick={async () => { await act({ action: 'surprise_done' }, 'surprise'); window.scrollTo(0, 0); }}>{t('tod.surpriseDone')}</button>
        </div>
      ) : (
        <>
          <div className="choice">
            <button className={`btn btn-truth ${pending === 'truth' ? 'is-pending' : ''}`} data-act="truth" disabled={busy} onClick={() => act({ action: 'draw', type: 'truth' }, 'truth')}>🤫<span>{t('tod.truth')}</span><small>{t('tod.truthHint')}</small></button>
            <button className={`btn btn-dare ${pending === 'dare' ? 'is-pending' : ''}`} data-act="dare" disabled={busy} onClick={() => act({ action: 'draw', type: 'dare' }, 'dare')}>🔥<span>{t('tod.dare')}</span><small>{t('tod.dareHint')}</small></button>
          </div>
        </>
      )}
      <div className="label" style={{ textAlign: 'center', marginTop: 22 }}>{t('level.change')}</div>
      <div className="level-switch">
        {LEVELS.map((l) => (
          <button key={l.id} className={`level ${l.id} ${pending === 'level' && room.level !== l.id ? 'is-pending' : ''}`} data-level={l.id} aria-pressed={room.level === l.id} disabled={busy}
            onClick={async () => { if (room.level !== l.id && (await act({ action: 'level', level: l.id }, 'level'))) { save(STORE_LEVEL, l.id); flash(`${t('level.flash', { level: `${l.emoji} ${t(`level.${l.id === 'children' ? 'newbies' : l.id}`)}` })}`); } }}>
            <span className="e">{l.emoji}</span><span className="t">{t(`level.${l.id === 'children' ? 'newbies' : l.id}`)}</span>
          </button>
        ))}
      </div>
      <details className="animals-box" data-animals-box>
        <summary>🐾 {t('animals.box')} <small>{t('animals.nPlayers', { n: room.players.length })}</small></summary>
        <AnimalList players={room.players} animals={room.animals} genders={g} star={room.star} />
      </details>
      <div className="scores" aria-label="Chicken-outs">
        {room.players.map((p) => <span key={p}><PlayerTag name={p} animals={room.animals} genders={g} />{room.star?.player === p ? ' ⭐' : ''} · {room.sips?.[p] || 0} 🐔</span>)}
      </div>
      <StarAnnounce star={room.star} />
      <div className="section row">
        <button className={`btn btn-ghost ${pending === 'end' ? 'is-pending' : ''}`} data-act="end-game" disabled={busy} onClick={endByHost}>{t('tod.endGame')}</button>
      </div>
      <p className="footer">{t('home.footer')}</p>
      {reveal && (
        <div className="modal-back" onClick={() => setReveal(null)}>
          <div className="modal" role="dialog" aria-label={t('tod.chicken')} data-reveal={reveal.category} onClick={(e) => e.stopPropagation()}>
            <div className="big">🐔{cat?.emoji}</div>
            <div className="count">{t('tod.chickened', { name: reveal.player })}</div>
            <div className="cat">{cat ? t(`drinkCat.${cat.id}`) : ''}</div>
            <div className="drink" data-reveal-text>{tx(reveal.text)}</div>
            <button className="btn btn-primary" data-act="reveal-ok" onClick={() => setReveal(null)}>{t('tod.cheers')}</button>
          </div>
        </div>
      )}
      {toast && <div className="toast">{toast}</div>}
    </>
  );
}
