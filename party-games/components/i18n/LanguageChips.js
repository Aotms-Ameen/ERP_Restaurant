'use client';
import { LANGS } from '@/lib/i18n/index.js';
import { useI18n } from './LanguageProvider';

export default function LanguageChips() {
  const { langs, toggle, t } = useI18n();
  return (
    <div className="lang-chips" role="group" aria-label={t('nav.lang')} data-langs={langs.join(',')}>
      {LANGS.map((l) => {
        const on = langs.includes(l.id);
        const order = langs.indexOf(l.id);
        return (
          <button
            key={l.id}
            type="button"
            className={`lang-chip${on ? ' on' : ''}`}
            data-lang={l.id}
            data-on={on ? '1' : '0'}
            data-order={on ? String(order) : undefined}
            aria-pressed={on}
            onClick={() => toggle(l.id)}
          >
            {l.chip}
          </button>
        );
      })}
    </div>
  );
}
