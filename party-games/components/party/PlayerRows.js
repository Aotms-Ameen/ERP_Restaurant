'use client';
import GenderDot from '@/components/GenderDot';
import { MIN, MAX, blank } from './store';
import { useI18n } from '@/components/i18n/LanguageProvider';

// SHARED player entry (Truth or Dare + Animal Race): name, Male/Female, remove, add.
// v13: onFixed() fires once every row flagged "missing gender" has one → the page clears its error message.
export default function PlayerRows({ players, setPlayers, missing = [], onFixed }) {
  const { t } = useI18n();
  const update = (i, patch) => {
    const next = players.map((p, j) => (j === i ? { ...p, ...patch } : p));
    setPlayers(next);
    if (patch.gender && missing.length && onFixed && missing.every((k) => next[k]?.gender || !next[k]?.name.trim())) onFixed();
  };
  return (
    <>
      <div className="players" style={{ marginTop: 10 }}>
        {players.map((p, i) => (
          // v13: the error highlight clears as soon as this row has a gender (no need to press Start again)
          // v14: p.own = the host's own player (game name from My profile): name locked, can't be removed
          <div className={`player-row ${missing.includes(i) && !p.gender ? 'missing' : ''} ${p.own ? 'own' : ''}`} key={i} data-row={i} data-own={p.own ? '1' : undefined}>
            <input type="text" autoComplete="off" autoCapitalize="words" maxLength={24} placeholder={t('setup.playerN', { n: i + 1 })}
              value={p.name} aria-label={p.own ? t('setup.youName') : t('setup.playerName', { n: i + 1 })} data-idx={i} readOnly={!!p.own}
              title={p.own ? t('setup.youHint') : undefined}
              onChange={(e) => update(i, { name: e.target.value })} />
            <div className="gender-pick" role="group" aria-label={t('setup.playerGender', { n: i + 1 })}>
              <button type="button" className="male" aria-pressed={p.gender === 'male'} aria-label={t('setup.playerMale', { n: i + 1 })} data-gender={`${i}-male`} onClick={() => update(i, { gender: 'male' })}>
                <GenderDot gender="male" />M</button>
              <button type="button" className="female" aria-pressed={p.gender === 'female'} aria-label={t('setup.playerFemale', { n: i + 1 })} data-gender={`${i}-female`} onClick={() => update(i, { gender: 'female' })}>
                <GenderDot gender="female" />F</button>
            </div>
            <button className="remove" aria-label={t('setup.removePlayer', { n: i + 1 })} disabled={players.length <= MIN || !!p.own}
              style={players.length <= MIN || p.own ? { opacity: 0.35 } : undefined}
              onClick={() => setPlayers(players.filter((_, j) => j !== i))}>✕</button>
          </div>
        ))}
      </div>
      <div className="section">
        <button className="btn btn-ghost" data-act="add" disabled={players.length >= MAX} onClick={() => setPlayers([...players, blank()])}>＋ {t('setup.addPlayer')}</button>
      </div>
    </>
  );
}
