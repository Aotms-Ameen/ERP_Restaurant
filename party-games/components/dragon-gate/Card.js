// v16.1: ranks only, one neutral colour. v16.3: cards fly in from the shoe, flip, and bounce into place.
export default function Card({ card, hidden, small, deal, ghost, delay = 0, from = 'left' }) {
  if (hidden) return <div className={`dg-card dg-back ${small ? 'small' : ''}`} data-card="back" aria-hidden="true" />;
  if (!card) return <div className={`dg-card dg-empty ${small ? 'small' : ''} ${ghost ? 'ghost' : ''}`} data-card="empty" aria-hidden="true" />;
  return (
    <div
      className={`dg-card ${small ? 'small' : ''} ${deal ? `deal deal-${from}` : ''}`}
      data-card={card.rank}
      data-deal={deal ? '1' : undefined}
      aria-label={card.rank}
      style={deal ? { '--deal-delay': `${delay}ms` } : undefined}
    >
      <span className="dg-card-face">
        <span className="dg-corner tl"><b>{card.rank}</b></span>
        <span className="dg-rank">{card.rank}</span>
        <span className="dg-corner br"><b>{card.rank}</b></span>
      </span>
    </div>
  );
}
