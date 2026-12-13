'use client';
import { useState } from 'react';
import { api } from '@/components/api';
import { useI18n } from '@/components/i18n/LanguageProvider';

export default function Setup() {
  const { t, err: tr } = useI18n();
  const [f, setF] = useState({ secret: '', username: 'admin', password: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  async function submit(e) {
    e.preventDefault();
    setError(''); setMsg('');
    try {
      await api('/api/setup', { method: 'POST', body: f });
      setMsg(t('auth.adminCreated'));
      setF({ secret: '', username: '', password: '' });
    } catch (err) { setError(tr(err.message)); }
  }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form className="panel" onSubmit={submit} style={{ marginTop: 30 }}>
      <h3>{t('setup.adminTitle')}</h3>
      <p className="count">{t('setup.adminIntro')}</p>
      <label className="field">{t('setup.secret')}<input type="password" value={f.secret} onChange={set('secret')} required autoComplete="off" /></label>
      <label className="field">{t('setup.adminUser')}<input value={f.username} onChange={set('username')} required /></label>
      <label className="field">{t('setup.adminPass')}<input type="password" value={f.password} onChange={set('password')} required minLength={12} autoComplete="new-password" /></label>
      <div className="error" role="alert">{error}</div>
      {msg && <p className="ok">{msg}</p>}
      <button className="btn btn-primary" type="submit">{t('setup.createAdmin')}</button>
    </form>
  );
}
