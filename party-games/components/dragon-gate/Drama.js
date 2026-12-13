'use client';
import Card from './Card';
import { useI18n } from '@/components/i18n/LanguageProvider';

const SUB_KEY = { goal: 'gate.goalSub', missed: 'gate.missSub', x2: 'gate.doubleSub', x3: 'gate.tripleSub' };

// v16.4: the shooting card stays up with a dramatic full-screen moment until the player taps.
export default function Drama({ outcome, card, onContinue }) {
  const { t } = useI18n();
  if (!outcome || !['goal', 'missed', 'x2', 'x3'].includes(outcome)) return null;
  return (
    <button type="button" className={`dg-drama is-${outcome}`} data-drama={outcome} onClick={onContinue}>
      <span className="dg-drama-burst" aria-hidden="true" />
      {card ? (
        <span className="dg-drama-card" data-drama-card>
          <Card card={card} />
        </span>
      ) : null}
      <span className="dg-drama-word" data-drama-word>{t(`drama.${outcome}`)}</span>
      {SUB_KEY[outcome] ? <span className="dg-drama-sub">{t(SUB_KEY[outcome])}</span> : null}
      <small className="wheel-tap-continue">👆 {t('gate.tapContinue')}</small>
    </button>
  );
}
