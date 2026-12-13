'use client';
import { useEffect, useRef } from 'react';
import { useI18n } from '@/components/i18n/LanguageProvider';

const KEY = { goal: 'gate.flashGoal', chicken: 'gate.flashChicken', missed: 'gate.flashMissed', x2: 'gate.flashX2', x3: 'gate.flashX3' };
const KIND = (t) => (t === 'goal' ? 'goal' : t === 'chicken' ? 'chicken' : t === 'x3' ? 'x3' : t === 'x2' ? 'x2' : 'miss');

export default function Flash({ text, outcome, onDone }) {
  const { t } = useI18n();
  const done = useRef(onDone);
  done.current = onDone;
  const kind = outcome || (text?.includes('GOAL') ? 'goal' : text?.includes('CHICKEN') ? 'chicken' : text?.includes('X3') ? 'x3' : text?.includes('X2') ? 'x2' : text ? 'missed' : null);
  const label = kind && KEY[kind] ? t(KEY[kind]) : text;
  useEffect(() => {
    if (!label) return undefined;
    const tm = setTimeout(() => done.current?.(), 1100);
    return () => clearTimeout(tm);
  }, [label]);
  if (!label) return null;
  return (
    <div className={`dg-flash ${KIND(kind)}`} data-flash={kind || text} role="status" aria-live="assertive">
      <span>{label}</span>
    </div>
  );
}
