'use client';
import SpinWheel from '@/components/party/SpinWheel';
import { useI18n } from '@/components/i18n/LanguageProvider';
import { starLabel } from '@/lib/i18n/index.js';

// Clean palette: ranked orange tints — the label, not the hue, names the outcome.
const COLORS = {
  'all-clear': '#ffe4d1',
  'half-off': '#ffc9a6',
  sips: '#ffb27a',
  'double-sips': '#ffa76b',
  'double-pay': '#ffdcc4',
  toast: '#ff9c52',
  'shot-hint': '#ffe9db',
  shot: '#ff8a3d',
  'two-hint': '#ffd0ad',
  'three-hint': '#ffb98a',
  all: '#ff8a3d',
};

export default function LuckWheel({ slices, winner, kind, onDone, title, revealExtra, real }) {
  const { t, sliceLabel, langs } = useI18n();
  const list = (slices || []).map((s) => {
    const label = sliceLabel(s, { real: !!real });
    return { id: s.id, label, shortLabel: label, pct: s.pct, color: COLORS[s.id] || '#ffb27a' };
  });
  const defaultTitle = kind === 'drink' ? `🍺 ${t('wheel.drinkHint')}` : kind === 'star' ? `⭐ ${t('wheel.starLuck')}` : `🎡 ${t('wheel.tryLuck')}`;
  return (
    <SpinWheel
      slices={list}
      winnerId={winner}
      onDone={onDone}
      title={title || defaultTitle}
      subtitle={kind === 'star' ? <p className="count">{t('wheel.starLuckSub')}</p> : null}
      kind={kind === 'drink' ? 'drink' : kind === 'star' ? 'star' : 'luck'}
      className={`dg-luck ${kind === 'star' ? 'star' : ''} ${kind === 'drink' ? 'drink' : ''}`}
      revealExtra={revealExtra}
      attrs={{ 'data-luck-wheel': true, 'data-kind': kind || 'normal' }}
    >
      <ul className="wheel-legend" data-no-pct>
        {list.map((a) => (
          <li key={a.id} data-slice={a.id} className={winner && a.id === winner ? 'win' : ''}>
            <i style={{ background: a.color }} />{a.label}
          </li>
        ))}
      </ul>
    </SpinWheel>
  );
}
