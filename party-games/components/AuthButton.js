'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { api } from './api';
import { useI18n } from '@/components/i18n/LanguageProvider';

export default function AuthButton() {
  const { t } = useI18n();
  const [user, setUser] = useState(undefined);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    api('/api/auth/me').then((d) => setUser(d.user)).catch(() => setUser(null));
    setOpen(false);
  }, [pathname]);

  if (user === undefined) return <span style={{ width: 70 }} />;
  if (!user) return <Link className="auth-btn" href="/login">🔐 {t('nav.login')}</Link>;

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setOpen(false);
    router.push('/');
    router.refresh();
  }
  return (
    <>
      <button className="auth-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        👤 {user.username}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="who">{user.role === 'admin' ? t('nav.signedInAdmin') : t('nav.signedInAdvanced')}</div>
          <Link href="/room">🎛️ {t('nav.rooms')}</Link>
          <Link href="/me">👤 {t('nav.profile')}</Link>
          {user.role === 'admin' && <Link href="/admin">🛡️ {t('nav.admin')}</Link>}
          <button onClick={logout}>🚪 {t('nav.logout')}</button>
        </div>
      )}
    </>
  );
}
