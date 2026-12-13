'use client';
import { useI18n } from '@/components/i18n/LanguageProvider';
import { starLabel } from '@/lib/i18n/index.js';

export default function StarAnnounce({ star }) {
  const { t, langs } = useI18n();
  if (!star) return null;
  const items = star.items?.length ? star.items : (star.list || []).map((text) => ({ key: text, raw: text }));
  return (
    <details className="star-drop" data-star-drop>
      <summary>⭐ {starLabel(star.label, langs)}: <b data-star-name>{star.player}</b>{star.round > 1 ? <small> · {t('star.pickedByWheel')}</small> : null}</summary>
      {items.length ? <ul>{items.map((x, i) => <li key={x.key || i}>{x.raw || t(x.key, x.vars)}</li>)}</ul> : <p className="count">{t('star.noPerks')}</p>}
    </details>
  );
}
