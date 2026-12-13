'use client';
import GenderDot from '@/components/GenderDot';
import StarBadge from './StarBadge';
import { Face } from './pics';
import { useI18n } from '@/components/i18n/LanguageProvider';

// SHARED (Truth or Dare + Animal Race): open list of players with gender dot, animal and role.
export const ROLE_LABEL = { predator: '🦷 Predator', prey: '🌿 Prey', human: '🧍 Human', animal: '🐾 Animal' };
// v6: everyone plays on one screen, so animals are shown openly (no private reveal).
// v11: `star` = the room's PUBLIC Party Star ({ player, label }) → ⭐ badge next to that player (always shown).
export default function AnimalList({ players, animals, genders, star }) {
  const { t, tx } = useI18n();
  const roleLabel = (role) => {
    const id = role && t(`role.${role}`) ? role : 'animal';
    const emoji = { predator: '🦷', prey: '🌿', human: '🧍', animal: '🐾' }[id] || '🐾';
    return `${emoji} ${t(`role.${id}`)}`;
  };
  return (
    <ul className="animal-list">
      {players.map((p) => {
        const a = animals?.[p];
        return (
          <li key={p} className={`animal-row role-${a?.role || 'animal'}`} data-animal-row={p} data-role={a?.role || ''} data-animal-id={a?.id || ''}>
            <span className="animal-emoji" aria-hidden="true"><Face name={p} emoji={a?.emoji || '🐾'} size={40} /></span>
            <span className="animal-who"><b><GenderDot gender={genders?.[p]} />{p}{star?.player === p && <StarBadge label={star.label} />}</b><small data-animal-name>{a?.name ? tx(a.name) : t('role.mystery')}</small></span>
            <span className={`role-tag ${a?.role || ''}`}>{roleLabel(a?.role)}</span>
          </li>
        );
      })}
    </ul>
  );
}

