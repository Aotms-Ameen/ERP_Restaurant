'use client';
import { useI18n } from './LanguageProvider';

/** Translate a UI key in the current language(s). Safe to use from server components too (it's a client island). */
export default function T({ k, vars, as: As = 'span', className, ...rest }) {
  const { t } = useI18n();
  return <As className={className} {...rest}>{t(k, vars)}</As>;
}
