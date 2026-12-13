'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { api } from '@/components/api';
import PlayerRows from '@/components/party/PlayerRows';
import PlayerTag from '@/components/party/PlayerTag';
import useNoSelect from '@/components/party/useNoSelect';
import { useI18n } from '@/components/i18n/LanguageProvider';
import StarAnnounce from '@/components/party/StarAnnounce';
import StarBadge from '@/components/party/StarBadge';
import EndWheel from '@/components/party/EndWheel';
import useEndWheel from '@/components/party/useEndWheel';
import useOwnPlayer from '@/components/party/useOwnPlayer';
import { setPics, Face } from '@/components/party/pics';
import { STORE_PLAYERS, MAX, blank, save, loadPlayers, checkPlayers } from '@/components/party/store';
import { defaultDecks, DEFAULT_BANKROLL, BANKROLL_MIN, BANKROLL_MAX, BANKROLL_STEP, cleanBankroll, cleanStyle, DEFAULT_ANTE, MIN_BET, BET_STEP, clampBet, stepBet } from '@/lib/dragon-gate/engine.js';

const STORE_BANKROLL = 'partygames.gate.bankroll';
const STORE_STYLE = 'partygames.gate.style'; // v16: 'coins' | 'real'
const timesBet = (x, t) => (x === 0.5 ? t('gate.halfTheirBet') : x === 1 ? t('gate.theirBet') : t('gate.timesBet', { n: x }));
import Card from '@/components/dragon-gate/Card';
import Flash from '@/components/dragon-gate/Flash';
import LuckWheel from '@/components/dragon-gate/LuckWheel';
import Drama from '@/components/dragon-gate/Drama';
import SpinWheel from '@/components/party/SpinWheel';

const Confetti = dynamic(() => import('@/components/play/Confetti'), { ssr: false });

function Top({ right }) {
  const { t } = useI18n();
  return (
  <div className="topbar" style={{ marginTop: 8 }}>
    <Link className="icon-btn" href="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none', color: 'inherit' }}>← {t('nav.games')}</Link>
    <h2>🃏 {t('game.gate')}</h2>
    {right || <span style={{ width: 44 }} />}
  </div>
  );
}

const filledCount = (players) => players.filter((p) => p.name.trim()).length;

export default function DragonGate() {
  useNoSelect();
  const { t, err, hint: fmtHint } = useI18n();
  const [players, setPlayers] = useState([blank(), blank()]);
  const [missing, setMissing] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [deckPick, setDeckPick] = useState(null); // null = use the default for this count
  const [game, setGame] = useState(null);
  const [bet, setBet] = useState(MIN_BET);
  const [style, setStyle] = useState('coins');
  const [drinkSpin, setDrinkSpin] = useState(null); // v16 Get Drink & Hint wheel while it animates
  const [flash, setFlash] = useState(null);
  const [luckSpin, setLuckSpin] = useState(null); // { slices, winner, kind } while the wheel animates
  const [host, setHost] = useState(false);
  const [animalDone, setAnimalDone] = useState(false);
  useOwnPlayer(host, setPlayers);
  const end = useEndWheel('dragon-gate');

  const n = Math.max(2, filledCount(players));
  const decks = deckPick ?? defaultDecks(n);
  const [bankroll, setBankroll] = useState(DEFAULT_BANKROLL);

  useEffect(() => { setPics(game?.pics); }, [game?.pics]);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('host') === '1') setHost(true);
    const p = loadPlayers();
    if (p) setPlayers(p);
    try { setBankroll(cleanBankroll(Number(localStorage.getItem(STORE_BANKROLL)))); setStyle(cleanStyle(localStorage.getItem(STORE_STYLE))); } catch {}
  }, []);
  useEffect(() => {
    if (!game || game.phase === 'bet' || game.phase === 'luck' || game.phase === 'unveil' || game.phase === 'choice') return undefined;
    if (luckSpin || drinkSpin) return undefined;
    if (game.flash) setFlash(game.flash);
    return undefined;
  }, [game?.flash, game?.third, game?.phase, game?.luck?.id, luckSpin, drinkSpin]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (game?.phase === 'bet' && game.betMin != null) setBet(game.betMin);
  }, [game?.phase, game?.current, game?.betMin, game?.posts?.[0]?.label, game?.posts?.[1]?.label]);

  function apply(d, { spun } = {}) {
    setGame(d);
    if (d.flash && d.phase !== 'bet') setFlash(d.flash);
    if (d.phase === 'over' && d.order?.length && !(d.style === 'real' && d.animalWheel && !animalDone)) {
      end.finish({ order: d.order, room: d.room || null, ticket: d.wheelTicket || null });
    }
    if (spun) setLuckSpin(null);
  }

  // keep = proof of the finished game ({ ticket } or { room }) → the server continues from its remaining pile.
  async function start(keep = null) {
    setError(''); setMissing([]); end.reset(); setFlash(null); setLuckSpin(null); setDrinkSpin(null); setAnimalDone(false);
    const c = checkPlayers(players);
    if (c.error) { setError(err(c.error)); setMissing(c.missing || []); return; }
    setBusy(true);
    try {
      const prev = end.prev();
      const partyFrom = game && (game.ticket || game.room) ? (game.room ? { room: game.room } : { ticket: game.ticket }) : null;
      const d = await api('/api/dragon-gate/start', { method: 'POST', body: { players: c.filled, decks, bankroll, style, ...(keep ? { keep } : {}), ...(partyFrom ? { partyFrom } : {}), ...(host ? { host: true } : {}), ...(prev ? { prev } : {}) } });
      end.clear(); save(STORE_PLAYERS, c.filled); setPlayers(c.filled);
      setGame(d); setBet(d.betMin || MIN_BET); window.scrollTo(0, 0);
    } catch (e) { setError(err(e.message)); } finally { setBusy(false); }
  }

  async function send(action, extra = {}) {
    if (busy || !game) return null;
    setBusy(true); setError('');
    try {
      const d = await api('/api/dragon-gate/action', {
        method: 'POST',
        body: { action, ...extra, ...(game.room ? { room: game.room } : { ticket: game.ticket }) },
      });
      if (action === 'hint') {
        setGame(d);
        setFlash(null);
        setDrinkSpin({ winner: d.drink?.id, seq: d.drink?.seq, slices: d.drink?.slices });
        return d;
      }
      if (action === 'luck') {
        setGame(d);
        setFlash(null);
        setLuckSpin({ slices: d.luckSlices, winner: d.luckWinner || d.luck?.id, kind: d.luckKind });
        return d;
      }
      apply(d);
      return d;
    } catch (e) { setError(err(e.message)); return null; } finally { setBusy(false); }
  }

  const clearFlash = useCallback(() => setFlash(null), []);

  function onLuckDone() {
    if (!game) return;
    if (game.phase === 'over' && game.order?.length) end.finish({ order: game.order, room: game.room || null, ticket: game.wheelTicket || null });
    setLuckSpin(null);
  }

  if (!game) {
    return (
      <>
        <Top />
        <div className="section">
          <div className="row" style={{ alignItems: 'center' }}>
            <div className="label" style={{ margin: 0 }}>{t('setup.whosShooting')}</div>
            <div className="count" style={{ textAlign: 'right' }}>{players.length} / {MAX}</div>
          </div>
          <PlayerRows players={players} setPlayers={setPlayers} missing={missing} onFixed={() => { setMissing([]); setError(''); }} />
        </div>
        {host && <p className="host-note" data-host-note>{t('setup.hostGate')}</p>}
        <div className="label" style={{ marginTop: 16 }}>{t('gate.mode')}</div>
        <div className="mode-pick dg-style" role="group" aria-label="Game mode" data-style={style}>
          {[['coins', '🪙 '+t('gate.modeCoins'), t('gate.ante')], ['real', '💵 '+t('gate.modeReal'), t('gate.realBets')]].map(([id, label, sub]) => (
            <button key={id} type="button" className={`mode-btn ${style === id ? 'on' : ''}`} data-act={`style-${id}`} aria-pressed={style === id}
              onClick={() => { setStyle(id); try { localStorage.setItem(STORE_STYLE, id); } catch {} }}>{label}<small>{sub}</small></button>
          ))}
        </div>
        <div className="label" style={{ marginTop: 16 }}>{t('gate.decks')}</div>
        <div className="mode-pick dg-decks" role="group" aria-label="Number of decks">
          {[2, 3, 4].map((d) => (
            <button key={d} type="button" className={`mode-btn ${decks === d ? 'on' : ''}`} data-act={`decks-${d}`} aria-pressed={decks === d}
              onClick={() => setDeckPick(d)}>{d}{d === defaultDecks(n) ? ` · ${t('gate.default')}` : ''}</button>
          ))}
        </div>
        {style === 'coins' ? (<>
        <div className="dg-coins" data-setup-coins>
          <div className="row" style={{ alignItems: 'baseline' }}>
            <span className="label" style={{ margin: 0 }}>{t('gate.coins')}</span>
            <b className="dg-coins-val" data-bankroll={bankroll}>{bankroll} 🪙{bankroll === DEFAULT_BANKROLL ? <small> {t('gate.default')}</small> : null}</b>
          </div>
          <input type="range" min={BANKROLL_MIN} max={BANKROLL_MAX} step={BANKROLL_STEP} value={bankroll} data-act="bankroll"
            aria-label={t('gate.coins')} aria-valuetext={`${bankroll} coins`}
            onChange={(e) => { const v = cleanBankroll(Number(e.target.value)); setBankroll(v); try { localStorage.setItem(STORE_BANKROLL, String(v)); } catch {} }} />
          <div className="dg-coins-scale" aria-hidden="true"><span>{BANKROLL_MIN}</span><span>{BANKROLL_MAX}</span></div>
        </div>
        <p className="count" style={{ textAlign: 'center', marginTop: 8 }} data-setup-defaults>
          {t('gate.eachStarts')} <b>{bankroll}</b> {t('gate.ante')} <b>{DEFAULT_ANTE}</b> {t('gate.eachGame')} <b>{DEFAULT_ANTE * n}</b> · {t('gate.minBet')} <b>{MIN_BET}</b>
        </p>
        <div className="race-rules" aria-label={t('setup.howToPlay')}>
          <span>🃏 {t('gate.coinsRules1')}</span><span>🎯 {t('gate.coinsRules2')}</span><span>🪙 {t('gate.coinsRules3')}</span><span>🐔 {t('gate.coinsRules4')}</span><span>💥 {t('gate.coinsRules5')}</span><span>🎴 {t('gate.coinsRules6')}</span><span>🎡 {t('gate.coinsRules7')}</span><span>🍺 {t('gate.getDrinkHint')}</span><span>🍺 {t('gate.coinsRules9')}</span>
        </div>
        </>) : (
          <div className="race-rules" aria-label={t('setup.howToPlay')} data-real-rules>
            <span>💵 {t('gate.realRules0')}</span><span>🃏 {t('gate.coinsRules1')}</span><span>🎯 {t('gate.coinsRules2')}</span><span>🐔 {t('gate.realRules3')}</span><span>💥 {t('gate.realRules4')}</span><span>🎴 {t('gate.realRules5')}</span><span>🎡 {t('gate.coinsRules7')}</span><span>🍺 {t('gate.getDrinkHint')}</span><span>🏁 {t('gate.realRules8')}</span>
          </div>
        )}
        <p className="count" style={{ textAlign: 'center', marginTop: 8 }}>{t('gate.reuseNote')}</p>
        <div className="error" role="alert">{error}</div>
        <div className="section">
          <button className="btn btn-primary" data-act="start" disabled={busy} onClick={() => start()}>{busy ? t('gate.dealing') : t('gate.openGate')}</button>
        </div>
      </>
    );
  }

  const g = game;
  const animals = g.animals || {};
  const genders = g.genders || {};
  const current = g.current;
  const isOver = g.phase === 'over';
  const real = g.style === 'real';
  const keepProof = g.room ? { room: g.room } : g.ticket ? { ticket: g.ticket } : null;

  if (isOver && !luckSpin) {
    const order = g.order || [];
    const drinkers = g.drinkers || [];
    return (
      <>
        <Top />
        {drinkers.length > 0 && (
          <div className="dg-drink" data-drinkers={drinkers.join(',')} role="alert">
            <div className="dg-drink-faces">
              {drinkers.map((name) => <Face key={name} name={name} emoji={animals[name]?.role === 'human' ? '🧍' : animals[name]?.emoji || '🐾'} size={88} />)}
            </div>
            <div className="dg-drink-big">🍺 {drinkers.length > 1 ? t('gate.namesDrinkMany', { names: drinkers.join(' & ') }) : t('gate.namesDrink', { names: drinkers[0] })}</div>
            <p className="dg-drink-sub">{t('gate.brokeOver')}</p>
          </div>
        )}
        {real && g.animalWheel && !animalDone ? (
          <div className="champion" data-animal-spin>
            <SpinWheel
              slices={(g.animalWheel.slices || []).map((s, i) => ({ ...s, color: ['#ff5fcf', '#9b5cff', '#3ad1ff', '#ffb340', '#7ee081', '#ff6b6b'][i % 6] }))}
              winnerId={g.animalWheel.winner}
              title={`🦁 ${t('wheel.partyAnimal')}`}
              kind="animal"
              revealPrefix={`🦁 ${t('title.party-animal')}: `}
              onDone={() => { setAnimalDone(true); end.finish({ order, room: g.room || null, ticket: g.wheelTicket || null }); }}
              attrs={{ 'data-animal-wheel': true }}
            />
          </div>
        ) : (
          <>
            {real ? (
              <div className="champion" data-real-over>
                <div className="crown" aria-hidden="true">🏁</div>
                <div className="champ-title">{t('gate.realTitle')}</div>
                {g.partyAnimal && <p className="dg-title" data-party-animal={g.partyAnimal} style={{ textAlign: 'center', fontSize: '1.05rem' }}>🦁 {t('title.party-animal')}: {g.partyAnimal}</p>}
                <ol className="dg-rank-list" data-titles>
                  {g.players.map((name) => (
                    <li key={name} className={name === g.partyAnimal ? 'animal' : ''}>
                      <PlayerTag name={name} animals={animals} genders={genders} bold={name === g.partyAnimal} />
                      {g.titles?.[name] && <span className="dg-title" data-title={g.titles[name].id}>{String(g.titles[name].label).split(' ')[0]} {t(`title.${g.titles[name].id}`)}</span>}
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="champion" data-champion={g.partyAnimal || order[0] || ''}>
                <div className="crown" aria-hidden="true">🦁</div>
                <div className="champ-title">{t('game.gate')}</div>
                {g.partyAnimal && <p className="dg-title" data-party-animal={g.partyAnimal} style={{ textAlign: 'center', fontSize: '1.1rem' }}>🦁 {t('title.party-animal')}: {g.partyAnimal}</p>}
                <ol className="dg-rank-list" data-final-order={order.join(',')} data-titles>
                  {order.map((name, i) => (
                    <li key={name} data-place={i + 1} className={`${i === 0 ? 'first' : ''} ${name === g.partyAnimal ? 'animal' : ''}`}>
                      <span className="dg-place">{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : i + 1}</span>
                      <PlayerTag name={name} animals={animals} genders={genders} bold={i === 0} />
                      {g.star?.player === name && <StarBadge label={g.star.label} />}
                      {g.titles?.[name] && <span className="dg-title" data-title={g.titles[name].id}>{String(g.titles[name].label).split(' ')[0]} {t(`title.${g.titles[name].id}`)}</span>}
                      <span className="dg-coin-n">{g.coins?.[name] ?? 0} 🪙</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <EndWheel end={end} label={g.star?.label} />
          </>
        )}
        <Confetti />
        <div className="dg-again" data-deck-choice>
          <div className="label" style={{ margin: '0 0 6px' }}>{t('gate.nextGame')}</div>
          <button className="btn btn-primary" data-act="rematch-new" disabled={busy} onClick={() => start()}>🆕 {t('gate.playNew')}</button>
          <button className="btn btn-ghost" data-act="rematch-keep" disabled={busy || !keepProof} onClick={() => start(keepProof)}>♻️ {t('gate.playKeep')}</button>
          <button className="btn btn-ghost" data-act="new-players" onClick={() => { setGame(null); end.reset(); }}>{t('gate.players')}</button>
        </div>
      </>
    );
  }

  const posts = g.posts || [];
  const lo = posts[0] && posts[1] ? Math.min(posts[0].value, posts[1].value) : 0;
  const hi = posts[0] && posts[1] ? Math.max(posts[0].value, posts[1].value) : 0;
  const highlow = g.mode === 'highlow';
  const hint = g.phase === 'decks' ? t('gate.outOfCardsShort') : !posts[0] ? '' : highlow
    ? (posts[0].value === posts[1].value ? t('gate.pairHL', { rank: posts[0].rank }) : t('gate.nextDoorHL', { a: posts[0].rank, b: posts[1].rank }))
    : t('gate.shootBetween', { a: lo === posts[0].value ? posts[0].rank : posts[1].rank, b: hi === posts[0].value ? posts[0].rank : posts[1].rank });
  const coinsNow = real ? 0 : (g.coins?.[current] ?? 0);
  const amt = real ? {} : { amount: bet };
  const hints = g.hints || [];
  const shownHints = drinkSpin ? hints.slice(0, -1) : hints;
  const spinning = !!(luckSpin || drinkSpin);

  return (
    <>
      <Top right={<button type="button" className="icon-btn" data-act="end-game" disabled={busy} onClick={() => send('end')} title={t('gate.endGameTitle')}>{t('gate.end')}</button>} />
      <div className="dg-table" data-phase={g.phase} data-current={current || ''} data-style={g.style}>
        {!real && (
          <div className="dg-pot" data-pot={g.pot}>
            <span className="label" style={{ margin: 0 }}>{t('gate.pot')}</span>
            <strong>{g.pot}</strong>
            <span className="count">{t('gate.animalCoins')}</span>
          </div>
        )}
        {real && <div className="dg-realtag" data-real>💵 {t('gate.realBets')}</div>}
        <div className="turn" style={{ margin: '8px 0 6px' }}>
          <div className="pass">{t('gate.passTo')}</div>
          <div className="who" data-turn-name={current}>
            <PlayerTag name={current} animals={animals} genders={genders} bold />
            {g.star?.player === current && <StarBadge label={g.star.label} />}
          </div>
          <p className="dg-hint" data-mode={g.mode}>{hint}</p>
        </div>
        {g.phase !== 'decks' && (<>
          <div className="dg-shoe" data-shoe aria-hidden="true"><i /><i /><i /></div>
          <div className="dg-gate" data-posts={(posts.map((c) => c.label).join(',')) || ''}>
            <Card key={`p0-${current}-${posts[0]?.rank}-${posts[0]?.label}`} card={posts[0]} deal delay={0} from="left" />
            <div className="dg-gap" aria-hidden="true">{highlow ? '⬆⬇' : '⛩'}</div>
            <Card key={`p1-${current}-${posts[1]?.rank}-${posts[1]?.label}`} card={posts[1]} deal delay={110} from="right" />
          </div>
          <div className="dg-third">
            {g.third ? <Card key={`t-${current}-${g.third.rank}-${g.outcome}`} card={g.third} deal delay={40} from="deck" /> : <Card ghost />}
          </div>
        </>)}
        {g.outcome && g.phase !== 'bet' && g.phase !== 'decks' && (
          <p className={`dg-outcome ${g.outcome}`} data-outcome={g.outcome}>{({ goal: 'gate.flashGoal', missed: 'gate.flashMissed', x2: 'gate.flashX2', x3: 'gate.flashX3', chicken: 'gate.flashChicken' }[g.outcome] ? t({ goal: 'gate.flashGoal', missed: 'gate.flashMissed', x2: 'gate.flashX2', x3: 'gate.flashX3', chicken: 'gate.flashChicken' }[g.outcome]) : g.flash)}</p>
        )}
      </div>

      {shownHints.length > 0 && (
        <ul className="dg-hints" data-hints={shownHints.length}>
          {shownHints.map((h) => (
            <li key={h.seq} data-hint-id={h.id}>
              <span>🥃 {h.all ? t('gate.everyoneShot') : (h.shots > 1 ? t('gate.drinksShots', { name: h.player, n: h.shots }) : t('gate.drinksShot', { name: h.player, n: h.shots }))}</span>
              {h.hint ? <b data-hint-text>💡 {fmtHint(h.hintKind ? h : { text: h.hint, type: h.kind, color: h.color, n: h.n, suit: h.suit, glyph: h.glyph })}</b> : <i>{t('gate.noHint')}</i>}
            </li>
          ))}
        </ul>
      )}

      {g.seen && (
        <details className="dg-seen" data-seen>
          <summary aria-label="Cards">👁 {g.seen.pile}</summary>
          <div className="dg-seen-grid">
            {g.seen.ranks.map((r) => (
              <div key={r.rank} className={r.left === 0 ? 'gone' : ''} data-seen-rank={r.rank} data-dealt={r.dealt} data-left={r.left}>
                <b>{r.rank}</b><span>{r.dealt}</span><i>{r.left}</i>
              </div>
            ))}
          </div>
          <p className="dg-seen-foot">{t('gate.outOf')} <i>{t('gate.left')}</i> · pile {g.seen.pile}/{g.seen.total}{g.seen.sets > 1 ? ` · ${t('gate.setsOfDecks', { n: g.seen.sets })}` : ''}</p>
        </details>
      )}

      {drinkSpin && (
        <div className="dg-controls" data-controls="drink-spin">
          <LuckWheel key={drinkSpin.seq} slices={drinkSpin.slices || g.drink?.slices} winner={drinkSpin.winner} kind="drink"
            title={`🍺 ${t('gate.getDrinkHint')}`} onDone={() => setDrinkSpin(null)}
            revealExtra={<>
              {g.drink?.all ? <span data-hint-drink>🥃 {t('gate.everyoneShot')}</span>
                : g.drink ? <span data-hint-drink>🥃 {g.drink.shots > 1 ? t('gate.drinksShots', { name: g.drink.player, n: g.drink.shots }) : t('gate.drinksShot', { name: g.drink.player, n: g.drink.shots })}</span>
                : null}
              {g.drink?.hint ? <b data-hint-text>💡 {fmtHint({ text: g.drink.hint, type: g.drink.kind, color: g.drink.color, n: g.drink.n, suit: g.drink.suit, glyph: g.drink.glyph })}</b> : g.drink ? <i>{t('gate.noHint')}</i> : null}
            </>} />
        </div>
      )}

      {g.phase === 'decks' && !spinning && (
        <div className="dg-controls dg-out" data-controls="decks" role="alert">
          <div className="dg-out-big">🃏 {t('gate.outOfCards')}</div>
          <p className="count" style={{ textAlign: 'center' }}>{t('gate.outOfCardsBody')}</p>
          <div className="section">
            <button className="btn btn-primary" data-act="add-decks" disabled={busy} onClick={() => send('add-decks')}>➕ {t('gate.addDecks', { n: g.decks })}</button>
          </div>
          <div className="section" style={{ marginTop: 10 }}>
            <button className="btn btn-ghost" data-act="decks-end" disabled={busy} onClick={() => send('end')}>🏁 {t('gate.endGame')}</button>
          </div>
        </div>
      )}

      {g.phase === 'bet' && !spinning && (
        <div className="dg-controls" data-controls="bet">
          {!real && (
            <div className="dg-bet" data-bet-min={g.betMin} data-bet-max={g.betMax}>
              <div className="row" style={{ alignItems: 'center' }}>
                <button type="button" className="icon-btn" data-act="bet-minus" disabled={bet <= g.betMin} onClick={() => setBet((x) => stepBet(x, -1, g.pot, coinsNow))}>−20</button>
                <div className="dg-bet-amt" data-bet={bet}>{bet} 🪙</div>
                <button type="button" className="icon-btn" data-act="bet-plus" disabled={bet >= g.betMax} onClick={() => setBet((x) => stepBet(x, +1, g.pot, coinsNow))}>+20</button>
              </div>
              <input type="range" min={g.betMin} max={g.betMax} step={BET_STEP} value={Math.min(g.betMax, Math.max(g.betMin, bet))}
                aria-label="Bet amount" disabled={g.betMax <= g.betMin}
                onChange={(e) => setBet(clampBet(Number(e.target.value), g.pot, coinsNow))} />
              <div className="dg-bet-chips">
                <button type="button" className="small-btn" onClick={() => setBet(g.betMin)}>Min {g.betMin}</button>
                {g.betMax > g.betMin && <button type="button" className="small-btn" onClick={() => setBet(clampBet(Math.floor(g.pot / 2), g.pot, coinsNow))}>{t('gate.halfPot')}</button>}
              </div>
              <p className="count" style={{ textAlign: 'center', margin: '6px 0 0' }} data-bet-cap={g.betMax}>{t('gate.maxBetIs', { n: g.betMax, what: coinsNow <= g.pot ? t('gate.allYourCoins') : t('gate.thePot') })}</p>
            </div>
          )}
          {highlow ? (
            <>
              {/* v16 guess fix: High / Low ARE the action (one tap deals the third card) — no separate confirm button. */}
              <div className="dg-guess-go" role="group" aria-label={t('gate.guessHL')}>
                <button type="button" className="btn btn-primary" data-act="guess-low" disabled={busy || (!real && g.betMax <= 0)} onClick={() => send('bet', { ...amt, guess: 'low' })}>⬇ {t('gate.low')}{real ? '' : ` · ${bet}`}</button>
                <button type="button" className="btn btn-primary" data-act="guess-high" disabled={busy || (!real && g.betMax <= 0)} onClick={() => send('bet', { ...amt, guess: 'high' })}>⬆ {t('gate.high')}{real ? '' : ` · ${bet}`}</button>
              </div>
              {!real && (
                <div className="dg-guess-go" style={{ marginTop: 8 }}>
                  <button type="button" className="btn btn-dare" data-act="all-in-low" disabled={busy || g.betMax <= 0} onClick={() => { setBet(g.betMax); send('bet', { amount: g.betMax, guess: 'low' }); }}>🔥 {coinsNow <= g.pot ? t('gate.allIn') : t('gate.max')} ⬇ · {g.betMax}</button>
                  <button type="button" className="btn btn-dare" data-act="all-in-high" disabled={busy || g.betMax <= 0} onClick={() => { setBet(g.betMax); send('bet', { amount: g.betMax, guess: 'high' }); }}>🔥 {coinsNow <= g.pot ? t('gate.allIn') : t('gate.max')} ⬆ · {g.betMax}</button>
                </div>
              )}
              <div className="section" style={{ marginTop: 10 }}>
                <button className="btn btn-chicken" data-act="chicken" disabled={busy} onClick={() => send('chicken')}>🐔 {t('gate.chickenSip')}</button>
              </div>
            </>
          ) : (
            <>
              <div className="section row">
                <button className="btn btn-chicken" data-act="chicken" disabled={busy} onClick={() => send('chicken')}>🐔 {t('gate.chickenSip')}</button>
                <button className="btn btn-primary" data-act="bet" disabled={busy || (!real && g.betMax <= 0)} onClick={() => send('bet', amt)}>
                  {real ? `🎯 ${t('gate.shootBang')}` : `${t('gate.shootCoins', { n: bet })} 🪙`}
                </button>
              </div>
              {!real && (
                <div className="section" style={{ marginTop: 10 }}>
                  <button className="btn btn-dare" data-act="all-in" disabled={busy || g.betMax <= 0}
                    onClick={() => { setBet(g.betMax); send('bet', { amount: g.betMax }); }}>
                    🔥 {coinsNow <= g.pot ? t('gate.allIn') : t('gate.max')} · {g.betMax} 🪙
                  </button>
                </div>
              )}
            </>
          )}
          <div className="section" style={{ marginTop: 10 }}>
            <button className="btn btn-ghost dg-hint-btn" data-act="hint" disabled={busy} onClick={() => send('hint')}>🍺 {t('gate.getDrinkHint')}</button>
          </div>
        </div>
      )}

      {g.phase === 'star-shot' && !spinning && (
        <div className="dg-controls" data-controls="star-shot">
          <p className="count" style={{ textAlign: 'center' }}>⭐ {t('gate.starShotHelp')}</p>
          <div className="section row">
            <button className="btn btn-ghost" data-act="skip-star-shot" disabled={busy} onClick={() => send('skip-star-shot')}>{t('gate.skip')}</button>
            <button className="btn btn-primary" data-act="star-shot" disabled={busy} onClick={() => send('star-shot')}>⭐ {t('gate.starShot')}</button>
          </div>
        </div>
      )}

      {g.phase === 'unveil' && !spinning && (
        <Drama outcome={g.outcome} card={g.third} onContinue={() => !busy && send('continue')} />
      )}

      {g.phase === 'choice' && !spinning && (
        <div className="dg-controls dg-choice" data-controls="choice">
          <p className="count" style={{ textAlign: 'center' }}>{t('gate.choiceHelp')}</p>
          <div className="dg-choice-btns">
            <button className="btn btn-ghost" data-act="pay" disabled={busy} onClick={() => send('pay')}>{`💸 ${t('gate.pay')}`}{real ? (g.owed ? ` · ${g.owed === 1 ? t('gate.theBet') : t('gate.timesTheBet', { n: g.owed })}` : '') : (g.owed ? ` · ${g.owed} 🪙` : '')}</button>
            <button className="btn btn-primary" data-act="luck" disabled={busy} onClick={() => send('luck')}>🎡 {t('gate.tryLuck')}</button>
          </div>
        </div>
      )}

      {luckSpin && (
        <div className="dg-controls" data-controls="luck-spin">
          <LuckWheel key={luckSpin.winner} slices={luckSpin.slices} winner={luckSpin.winner} kind={luckSpin.kind} onDone={onLuckDone} />
        </div>
      )}

      {g.phase === 'result' && !spinning && (
        <div className="dg-controls" data-controls="result">
          {g.sips?.all && <div className="dg-sips" data-sips="all" role="status">🍻 {t('gate.tableToast')}. {real ? t('gate.paysNothing', { name: g.current }) : t('gate.paysNCoins', { name: g.current, n: 0 })}</div>}
          {g.sips && !g.sips.all && <div className="dg-sips" data-sips={g.sips.count} role="status"><PlayerTag name={g.sips.player} animals={animals} genders={genders} /> {t('gate.takesSipsPays', { n: g.sips.count, what: real ? t('gate.paysNothingShort') : t('gate.zeroCoins') })}.</div>}
          {real ? (
            <p className="count" style={{ textAlign: 'center' }} data-pay-x={g.payX ?? ''}>
              {g.luck && !g.sips ? `${g.luck.label}: ` : ''}
              {g.outcome === 'goal' ? t('gate.winsTable', { name: g.current })
                : g.outcome === 'chicken' ? `🐔 ${t('gate.chickenSip')}`
                : g.payX > 0 ? t('gate.paysToTable', { name: g.current, amount: timesBet(g.payX, t) })
                : !g.sips ? t('gate.paysNothing', { name: g.current }) : null}
            </p>
          ) : (<>
            {g.luck && !g.sips && (
              <p className="count" style={{ textAlign: 'center' }} data-luck-id={g.luck.id}>
                {t(`wheel.${g.luck.id}`) || g.luck.label}: {g.luck.id === 'all-clear' ? t('gate.paysZero') : (g.luck.id === 'half-off' || g.luck.id === 'double-pay') ? t('gate.paysPaid', { n: g.paid }) : ''}
                {g.allIn ? ` · ${t('gate.allIn')}` : ''}
              </p>
            )}
            {g.paid > 0 && !g.sips && !g.luck && <p className="count" style={{ textAlign: 'center' }}>{t('gate.paysNCoins', { name: g.current, n: g.paid })}{g.allIn ? ` · ${t('gate.allIn')}` : ''}.</p>}
            {g.paid < 0 && <p className="count" style={{ textAlign: 'center' }}>{t('gate.takesFromPot', { name: g.current, n: -g.paid })}</p>}
            {g.outcome === 'chicken' && <div className="dg-sip" data-chicken-sip role="status">🐔 {t('gate.chickenTake', { n: 1 })}. {t('gate.noCoinsMove')}</div>}
            {g.refill && <div className="dg-refill" data-refill={g.refill.pot} role="status">{t('gate.refill', { n: g.refill.ante })} <b>{g.refill.pot}</b> 🪙</div>}
          </>)}
          <div className="section">
            <button className="btn btn-primary" data-act="next" disabled={busy} onClick={() => send('next')}>{t('gate.next')}</button>
          </div>
        </div>
      )}

      {!real && (
        <ul className="dg-banks" data-banks>
          {g.players.map((name) => (
            <li key={name} data-player={name} className={`${name === current ? 'on' : ''} ${(g.out || []).includes(name) ? 'out' : ''}`}>
              <PlayerTag name={name} animals={animals} genders={genders} />
              {g.star?.player === name && <StarBadge label={g.star.label} />}
              <span className="dg-coin-n">{g.coins?.[name] ?? 0}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="error" role="alert">{error}</div>
      {g.room && <p className="count" style={{ textAlign: 'center' }} data-gate-room={g.room.code}>{t('gate.roomSaved', { code: g.room.code })}</p>}
      <StarAnnounce star={g.star} />
      {flash && !spinning && g.phase !== 'unveil' && g.phase !== 'choice' && <Flash text={flash} outcome={g.outcome} onDone={clearFlash} />}
    </>
  );
}
