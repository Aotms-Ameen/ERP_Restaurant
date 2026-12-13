'use client';
import PlayerTag from '@/components/party/PlayerTag';
import { useI18n } from '@/components/i18n/LanguageProvider';

const AWARD_KEYS = [
  ['truths', '🤫', 'results.mostTruths'],
  ['dares', '🔥', 'results.mostDares'],
  ['alcohol', '🍺', 'results.mostAlcohol'],
  ['sparkling', '🥂', 'results.mostSparkling'],
  ['water', '💧', 'results.mostWater'],
  ['chicken', '🐔', 'results.mostChickens'],
];
const REASON_KEY = { complete: 'results.complete', host: 'results.hostEnded', idle: 'results.idle' };

function Names({ names, genders, animals }) {
  return names.map((n, i) => (
    <span key={n}>{i > 0 && (i === names.length - 1 ? ' & ' : ', ')}<PlayerTag name={n} animals={animals} genders={genders} /></span>
  ));
}

export default function Results({ room }) {
  const { t, tx } = useI18n();
  const r = room.results;
  if (!r) return null;
  const g = room.genders || {};
  const an = r.animals || room.animals || {};
  const pairBlock = (key, emoji, labelKey) => {
    const p = r.pairs[key];
    if (!p) return null;
    return (
      <div className="award" data-pair={key}>
        <div className="aw-label">{emoji} {t(labelKey)}</div>
        <div className="aw-who">{p.pairs.map(([a, b], i) => <div key={i}><Names names={[a, b]} genders={g} animals={an} /></div>)}</div>
        <div className="count">{p.count === 1 ? t('results.interactionOne') : t('results.interactions', { n: p.count })}{p.pairs.length > 1 ? ` · ${t('results.tie')}` : ''}</div>
      </div>
    );
  };
  return (
    <div className="results" data-results>
      <h2 className="results-title">🏆 {t('results.title')}</h2>
      <p className="count" style={{ textAlign: 'center' }} data-closed-reason={room.closedReason}>{REASON_KEY[room.closedReason] ? t(REASON_KEY[room.closedReason]) : t('results.gameOver')}</p>
      <div className="label" style={{ marginTop: 10 }} data-titles-first>🏅 {t('results.everyTitle')}</div>
      <ul className="titles">
        {room.players.map((p) => {
          const rec = r.titles[p];
          const s = r.perPlayer[p] || {};
          const title = rec?.id ? t(`todTitle.${rec.id}`) : rec?.title;
          const line = rec?.id ? t(`todTitle.${rec.id}Line`) : rec?.line;
          return (
            <li key={p} data-title-for={p}>
              <div className="t-title" data-t-title>{rec?.emoji} {title}</div>
              <div className="t-head"><PlayerTag name={p} animals={an} genders={g} bold /></div>
              <div className="t-line">{line}</div>
              <div className="count">🤫 {s.truths || 0} · 🔥 {s.dares || 0} · ✓ {s.done || 0} · 🐔 {s.chicken || 0}</div>
            </li>
          );
        })}
      </ul>
      <div className="awards">
        {AWARD_KEYS.map(([k, e, labelKey]) => {
          const a = r.awards[k];
          if (!a || !a.names.length) return k === 'sparkling' ? null : (
            <div className="award" key={k} data-award={k}><div className="aw-label">{e} {t(labelKey)}</div><div className="aw-who count">{t('results.nobody')}</div></div>
          );
          return (
            <div className="award" key={k} data-award={k}>
              <div className="aw-label">{e} {t(labelKey)}</div>
              <div className="aw-who"><Names names={a.names} genders={g} animals={an} /></div>
              <div className="count">{a.count}{a.names.length > 1 ? ` ${t('results.eachTie')}` : ''}</div>
            </div>
          );
        })}
        {pairBlock('couple', '💞', 'results.hottestPair')}
        {pairBlock('buddies', '🤜🤛', 'results.bestBuddies')}
        {pairBlock('sisters', '👯‍♀️', 'results.bestSisters')}
      </div>
      {r.animals && Object.keys(r.animals).length > 0 && (
        <>
          <div className="label" style={{ marginTop: 18 }}>🐾 {t('results.animals')}</div>
          <div className="scores" data-animals style={{ marginTop: 0 }}>
            {room.players.map((p) => r.animals[p] && <span key={p} data-animal-for={p}><PlayerTag name={p} animals={an} genders={g} /> · {tx(r.animals[p].name)}{['predator', 'prey'].includes(r.animals[p].role) ? ` (${t(`role.${r.animals[p].role}`)})` : ''}</span>)}
          </div>
        </>
      )}
    </div>
  );
}
