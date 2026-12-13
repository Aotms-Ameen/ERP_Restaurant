'use client';
import { useState } from 'react';
import Timer from './Timer';
import Chooser from './Chooser';
import PlayerTag from '@/components/party/PlayerTag';
import { useI18n } from '@/components/i18n/LanguageProvider';

function VoteCount() {
  const { t } = useI18n();
  const [n, setN] = useState(null);
  const go = () => {
    if (n !== null) return;
    [3, 2, 1, 0].forEach((v, i) => setTimeout(() => setN(v), i * 700));
    setTimeout(() => setN(null), 4200);
  };
  return (
    <button type="button" className="small-btn good" data-act="vote-count" onClick={go} style={{ minWidth: 150 }}>
      {n === null ? t('surprise.count') : n === 0 ? `👉 ${t('surprise.point')}` : n}
    </button>
  );
}

// Body of a surprise card (rendered on the amber back face of the flip card).
export default function SurpriseBody({ sp, players, animals, genders }) { // v13: players = animal emoji + name
  const { t, tx, surpriseText } = useI18n();
  const [peek, setPeek] = useState(false);
  const title = t(`surprise.${sp.type}`) || sp.type;
  return (
    <>
      <div className="kind" data-surprise-type={sp.type}>✨ {t('surprise.kind', { title })}</div>
      {sp.type === 'match' && (
        <div className="match-pair" data-match-pair>
          <span data-match-a>{sp.pair?.[0] ? <><PlayerTag name={sp.pair[0]} animals={animals} genders={genders} /> <small>({tx(animals?.[sp.pair[0]]?.name) || sp.a})</small></> : sp.a}</span> <span>🐾</span> <span data-match-b>{sp.pair?.[1] ? <><PlayerTag name={sp.pair[1]} animals={animals} genders={genders} /> <small>({tx(animals?.[sp.pair[1]]?.name) || sp.b})</small></> : sp.b}</span>
        </div>
      )}
      {sp.type === 'human' && sp.player && <div className="match-pair" data-human-player><PlayerTag name={sp.player} animals={animals} genders={genders} /></div>}
      {sp.type === 'whisper' ? (
        <>
          <p className="count">{sp.player ? <><PlayerTag name={sp.player} animals={animals} genders={genders} bold />: </> : null}{t('surprise.whisperHelp')}</p>
          {peek
            ? <div className="text" data-surprise-text>{surpriseText(sp)}</div>
            : <button type="button" className="small-btn good" data-act="whisper-peek" onClick={() => setPeek(true)}>👀 {t('surprise.peek')}</button>}
          {peek && <button type="button" className="small-btn" data-act="whisper-hide" onClick={() => setPeek(false)}>{t('surprise.hide')}</button>}
        </>
      ) : (
        <div className="text" data-surprise-text>{surpriseText(sp)}</div>
      )}
      {sp.type === 'vote' && <VoteCount />}
      {sp.type === 'chooser' && <Chooser players={players} animals={animals} genders={genders} />}
      {sp.seconds ? <Timer key={sp.id} seconds={sp.seconds} /> : null}
    </>
  );
}
