'use client';
import Link from 'next/link';
import AuthButton from '@/components/AuthButton';
import LanguageChips from '@/components/i18n/LanguageChips';
import { useI18n } from '@/components/i18n/LanguageProvider';

export default function SiteHeader() {
  const { t, bi } = useI18n();
  // Mounted inside BiryaniBox, so the header has to offer the way back to the
  // restaurant. A plain anchor (not Link) because it leaves this app.
  const parent = process.env.NEXT_PUBLIC_PARENT_URL || '';
  return (
    <header className="site-head">
      <Link href="/" className={`brand${bi ? ' brand-bi' : ''}`}>🐾 {t('brand.name')}</Link>
      {parent && <a className="brand-back" href={parent} data-act="back-platform">←<span className="brand-back-lbl"> BiryaniBox</span></a>}
      <LanguageChips />
      <AuthButton />
    </header>
  );
}
