'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { api } from '@/components/api';
import { useI18n } from '@/components/i18n/LanguageProvider';

export default function Login() {
  const { t, err } = useI18n();
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { user } = await api('/api/auth/login', { method: 'POST', body: { username, password } });
      router.push(user.role === 'admin' ? '/admin' : '/room');
      router.refresh();
    } catch (e) {
      setError(err(e.message));
      setP('');
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="panel" onSubmit={submit} style={{ marginTop: 30 }}>
      <h3>🔐 {t('auth.loginTitle')}</h3>
      <p className="count">{t('auth.loginIntro')}</p>
      <label className="field">{t('auth.username')}
        <input autoComplete="username" value={username} onChange={(e) => setU(e.target.value)} required maxLength={64} name="username" />
      </label>
      <label className="field">{t('auth.password')}
        <input type="password" autoComplete="current-password" value={password} onChange={(e) => setP(e.target.value)} required maxLength={128} name="password" />
      </label>
      <div className="error" role="alert">{error}</div>
      <button className="btn btn-primary" disabled={busy} type="submit">{busy ? t('auth.signingIn') : t('auth.signIn')}</button>
      <p className="count" style={{ textAlign: 'center', marginTop: 12 }}><Link href="/forgot" data-act="forgot">{t('auth.forgot')}</Link></p>
    </form>
  );
}
