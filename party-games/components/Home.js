'use client';
import Link from 'next/link';
import { useI18n } from '@/components/i18n/LanguageProvider';

const GAME_KEYS = {
  'truth-or-dare': { name: 'game.tod', desc: 'game.todDesc' },
  'animal-race': { name: 'game.race', desc: 'game.raceDesc' },
  'dragon-gate': { name: 'game.gate', desc: 'game.gateDesc' },
};

export default function Home({ games, blurb }) {
  const { t, homeBlurb, bi } = useI18n();
  const text = homeBlurb(blurb);
  return (
    <>
      <header className="hero">
        <h1>{t('brand.name')}</h1>
        <p className="tagline">{t('home.tagline')}</p>
        <span className="pill">👥 {t('home.pill')}</span>
      </header>
      <section className="grid" aria-label={t('home.games')}>
        {games.length === 0 && <p className="note">{t('home.none')}</p>}
        {games.map((g) => {
          const keys = GAME_KEYS[g.id];
          const name = keys ? t(keys.name) : (g.comingSoon ? t('game.soon') : g.name);
          const desc = keys ? t(keys.desc) : (g.comingSoon ? t('game.soonDesc') : g.description);
          if (g.comingSoon) {
            return (
              <div key={g.id} className="tile locked" aria-disabled="true">
                <div className="emoji">{g.emoji}</div>
                <div>
                  <div className="name">{name}</div>
                  <div className="desc">{desc}</div>
                </div>
                <span className="soon">{t('home.locked')}</span>
              </div>
            );
          }
          return (
            <Link key={g.id} href={g.href} className={`tile ${g.featured ? 'featured' : ''}`} data-game={g.id}>
              <div className="emoji">{g.emoji}</div>
              <div>
                <div className="name">{name}</div>
                <div className="desc">{desc} · {t('home.playersRange', { min: g.minPlayers, max: g.maxPlayers })}</div>
              </div>
              <span className="play">▶ {t('home.play')}</span>
            </Link>
          );
        })}
      </section>
      <aside className="note" data-home-blurb={blurb?.isDefault ? 'default' : 'custom'}>
        <strong>{t('home.drinkTitle')}</strong>{' '}
        <span className={bi ? 't-bi' : undefined}>{text}</span>
      </aside>
      <p className="footer">{t('home.legal')}</p>
    </>
  );
}
