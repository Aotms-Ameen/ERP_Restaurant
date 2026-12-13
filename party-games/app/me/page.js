'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { api } from '@/components/api';
import { withBase } from '@/lib/basePath';
import { compressAvatar } from '@/components/party/compressAvatar';
import { useI18n } from '@/components/i18n/LanguageProvider';

// v14 MY PROFILE (advanced players + admins): game name (shown in games; NOT the login username, which only the admin
// can change), favourite animal (from the pool), recovery email (password reset by email code), profile picture
// (compressed on this phone to a ~128 px square, <= 15 KB, before upload).
export default function MyProfile() {
  const { t, tx, err: tr } = useI18n();
  const [p, setP] = useState(undefined);
  const [form, setForm] = useState({ gameName: '', favAnimal: '', email: '' });
  const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const [pic, setPic] = useState(null); // { url, bytes } just uploaded
  const fileRef = useRef(null);
  useEffect(() => {
    api('/api/me/profile').then((d) => { setP(d); setForm({ gameName: d.gameName || '', favAnimal: d.favAnimal || '', email: d.email || '' }); })
      .catch(() => setP(null));
  }, []);
  if (p === undefined) return <p className="count" style={{ marginTop: 30 }}>{t('auth.loading')}</p>;
  if (p === null) return <div className="panel" style={{ marginTop: 30 }}><h3>👤 {t('me.title')}</h3><p className="count">{t('me.advancedOnly')}</p><Link className="btn btn-primary" href="/login">{t('nav.login')}</Link></div>;
  const save = async (e) => {
    e.preventDefault(); setErr(''); setMsg(''); setBusy(true);
    try { const d = await api('/api/me/profile', { method: 'PUT', body: form }); setP({ ...p, ...d }); setMsg(t('me.saved')); }
    catch (x) { setErr(tr(x.message)); } finally { setBusy(false); }
  };
  const upload = async (file) => {
    setErr(''); setMsg(''); setBusy(true);
    try {
      const blob = await compressAvatar(file);
      const r = await fetch(withBase('/api/me/avatar'), { method: 'PUT', headers: { 'Content-Type': blob.type }, body: blob });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || t('me.uploadFailed'));
      setP({ ...p, avatar: d.avatar, avatarBytes: d.avatarBytes }); setPic({ url: d.avatar, bytes: d.avatarBytes }); setMsg(t('me.picSaved', { kb: (d.avatarBytes / 1024).toFixed(1) }));
    } catch (x) { setErr(tr(x.message)); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  const removePic = async () => { setBusy(true); try { await api('/api/me/avatar', { method: 'DELETE' }); setP({ ...p, avatar: null, avatarBytes: 0 }); setPic(null); } catch (x) { setErr(tr(x.message)); } finally { setBusy(false); } };
  const fav = p.pool.find((a) => a.id === form.favAnimal);
  return (
    <>
      <section className="panel" style={{ marginTop: 30 }} data-section="profile">
        <h3>👤 {t('me.title')}</h3>
        <p className="count">{t('me.loginUser')} <b data-username>{p.username}</b> {t('me.adminOnlyChange')}</p>
        <div className="me-pic-row">
          <div className="me-pic" data-me-pic>{p.avatar ? <img src={withBase(p.avatar)} alt={t('me.myPicture')} width={96} height={96} decoding="async" data-avatar-img /> : <span aria-hidden="true">{fav?.emoji || '🙂'}</span>}</div>
          <div>
            <label className="btn btn-ghost me-upload">📷 {p.avatar ? t('me.changePic') : t('me.uploadPic')}
              <input ref={fileRef} type="file" accept="image/*" name="avatar" hidden disabled={busy} onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            </label>
            {p.avatar && <button type="button" className="small-btn" data-act="remove-pic" disabled={busy} onClick={removePic}>{t('me.remove')}</button>}
            <p className="count" data-pic-size>{p.avatar ? t('me.picShown', { kb: (p.avatarBytes / 1024).toFixed(1) }) : t('me.picCrop')}</p>
          </div>
        </div>
        <form onSubmit={save}>
          <label className="field">{t('me.gameName')}
            <input name="gameName" maxLength={24} value={form.gameName} onChange={(e) => setForm({ ...form, gameName: e.target.value })} placeholder={t('me.gameNamePh')} autoComplete="nickname" />
          </label>
          <p className="count">{t('me.joinHint')}</p>
          <div className="label">{t('me.favAnimal')}</div>
          <div className="fav-grid" role="radiogroup" aria-label={t('me.favAnimal')}>
            {p.pool.map((a) => (
              <button type="button" key={a.id} className={`fav-pick ${a.role}`} aria-pressed={form.favAnimal === a.id} data-fav={a.id}
                onClick={() => setForm({ ...form, favAnimal: form.favAnimal === a.id ? '' : a.id })}>
                <span className="e">{a.emoji}</span><small>{tx(a.name)}</small>
              </button>
            ))}
          </div>
          <label className="field" style={{ marginTop: 12 }}>{t('me.email')}
            <input name="email" type="email" maxLength={254} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" autoComplete="email" />
          </label>
          <div className="error" role="alert">{err}</div>
          {msg && <p className="ok" role="status" data-saved>{msg}</p>}
          <button className="btn btn-primary" type="submit" data-act="save-profile" disabled={busy}>{busy ? t('me.saving') : t('me.save')}</button>
        </form>
      </section>
      <div className="section"><Link className="btn btn-ghost" href="/room">{t('me.backRooms')}</Link></div>
    </>
  );
}
