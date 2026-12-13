'use client';
import { Face } from './pics';
import SpinWheel from './SpinWheel';
import { useI18n } from '@/components/i18n/LanguageProvider';
import { starLabel } from '@/lib/i18n/index.js';

// Clean palette: one orange in five tints, so every neighbour slice still separates.
const COLORS = ['#ffd0ad', '#ffa76b', '#ffe4d1', '#ff8a3d', '#ffc9a6', '#ffb27a', '#ffe9db', '#ff9c52', '#ffdcc4', '#ffb98a'];
const TAG = { dare1: '🔥', dare2: '🔥', dare3: '🔥', chicken: '🐔', place1: '🥇', place2: '🥈', place3: '🥉' };

export default function StarWheel({ wheel, label = 'Party Star', onDone }) {
  const { t, langs } = useI18n();
  const raw = wheel?.slices || [];
  if (!raw.length || !wheel?.winner) return null;
  const slices = raw.map((s, i) => ({ id: s.player, label: s.player, pct: s.pct, color: COLORS[i % COLORS.length], tags: s.tags || [] }));
  const shown = starLabel(label, langs);
  return (
    <SpinWheel
      slices={slices}
      winnerId={wheel.winner}
      onDone={() => onDone?.(wheel.winner)}
      title={<>🎡 {t('star.nextLabel', { label: shown })}</>}
      kind="star"
      className="star-wheel"
      revealPrefix={t('star.nextReveal', { label: shown })}
      attrs={{ 'data-star-wheel': true }}
    >
      <ul className="wheel-legend" data-no-pct>
        {slices.map((a) => (
          <li key={a.id} data-slice={a.id} className={a.id === wheel.winner ? 'win' : ''}>
            <i style={{ background: a.color }} /><Face name={a.id} emoji={null} size={18} className="wf" />{a.id} <small>{a.tags.map((tg) => TAG[tg]).join('')}</small>
          </li>
        ))}
      </ul>
      <p className="count">🔥 {t('wheel.legendDares')} · 🐔 {t('wheel.legendChicken')} · 🥇🥈🥉 {t('wheel.legendPodium')}</p>
    </SpinWheel>
  );
}
