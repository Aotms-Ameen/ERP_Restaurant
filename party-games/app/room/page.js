'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { api } from '@/components/api';
import { useI18n } from '@/components/i18n/LanguageProvider';

// Advanced users land here after login. v10: global editors (race speeds, surprise cards + animal pool), lazy.
// v11: create a NEW Truth or Dare / Animal Race room (tagged with this user; ?host=1) next to opening an existing
// one, and the once-per-login-session ⭐ Party Star popup.
const Lazy = () => <LazyLoading />;
const RaceSpeedEditor = dynamic(() => import('@/components/RaceSpeedEditor'), { ssr: false, loading: Lazy });
const SurpriseEditor = dynamic(() => import('@/components/SurpriseEditor'), { ssr: false, loading: Lazy });
const PartyStarPopup = dynamic(() => import('@/components/PartyStarPopup'), { ssr: false });

function LazyLoading() {
  const { t } = useI18n();
  return <p className="count">{t('auth.loading')}</p>;
}

export default function RoomEntry() {
  const { t } = useI18n();
  const [code, setCode] = useState('');
  const router = useRouter();
  const [role, setRole] = useState(null);
  const [star, setStar] = useState(null); // GET /api/me/party-star
  const [pop, setPop] = useState(false);
  useEffect(() => {
    api('/api/auth/me').then((d) => {
      const r = d.user?.role || ''; setRole(r);
      if (r === 'advanced' || r === 'admin') api('/api/me/party-star').then((s) => { setStar(s); if (!s.session) setPop(true); }).catch(() => {});
    }).catch(() => setRole(''));
  }, []);
  const editor = role === 'advanced' || role === 'admin';
  const sess = star?.session;
  return (
    <>
    {editor && (
      <section className="panel" data-section="create-room" style={{ marginTop: 30 }}>
        <h3>➕ {t('room.create')}</h3>
        <p className="count">{t('room.createHelpA')} <Link href="/me" data-act="my-profile">👤 {t('nav.profile')}</Link>{t('room.createHelpB')}</p>
        <div className="create-grid">
          <Link className="btn btn-primary" href="/play/truth-or-dare?host=1" data-act="create-tod">🎭 {t('room.newTod')}</Link>
          <Link className="btn btn-primary" href="/play/animal-race?host=1" data-act="create-race">🏁 {t('room.newRace')}</Link>
          <Link className="btn btn-primary" href="/play/dragon-gate?host=1" data-act="create-gate">🃏 {t('room.newGate')}</Link>
        </div>
        {star && (
          <p className="count star-sess" data-star-session>
            ⭐ {t('room.starSession', { label: star.label })} {sess?.match ? <b>{t('room.nameContains', { match: sess.match })}</b> : <b>{t('room.none')}</b>}{' '}
            <button className="small-btn" data-act="star-edit" onClick={() => setPop(true)}>{t('room.change')}</button>
          </p>
        )}
      </section>
    )}
    <form className="panel" style={{ marginTop: editor ? 14 : 30 }} onSubmit={(e) => { e.preventDefault(); const c = code.trim().toUpperCase(); if (c) router.push(`/room/${encodeURIComponent(c)}`); }}>
      <h3>🎛️ {t('room.join')}</h3>
      <p className="count">{t('room.joinHelp')}</p>
      <label className="field">{t('room.code')}
        <input value={code} onChange={(e) => setCode(e.target.value)} maxLength={8} autoCapitalize="characters" autoComplete="off" placeholder="e.g. K7Q2M" name="code"
          style={{ fontFamily: 'ui-monospace, monospace', letterSpacing: '.25em', textTransform: 'uppercase', fontSize: '1.3rem' }} />
      </label>
      <div className="section"><button className="btn btn-primary" type="submit">{t('room.open')}</button></div>
    </form>
    {editor && (
      <div data-section="global-editors">
        <div className="label" style={{ marginTop: 18 }}>{t('room.global')}</div>
        <RaceSpeedEditor open />
        <SurpriseEditor speeds={false} />
      </div>
    )}
    {pop && <PartyStarPopup open data={star} onClose={(s) => { setStar({ ...star, session: s }); setPop(false); }} />}
    </>
  );
}
