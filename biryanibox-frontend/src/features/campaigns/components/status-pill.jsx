// The campaign's state, said in one word.
//
// The word is the state; the colour only makes it quicker to find. Labels are
// the server's own vocabulary, mapped once here so every screen agrees.
export const STATUS_LABEL = {
  DRAFT: 'Draft',
  SCHEDULED: 'Scheduled',
  RUNNING: 'Running',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  FAILED: 'Failed',
};

const STATUS_TONE = {
  DRAFT: 'neutral',
  SCHEDULED: 'info',
  RUNNING: 'success',
  PAUSED: 'warning',
  COMPLETED: 'neutral',
  CANCELLED: 'neutral',
  FAILED: 'error',
};

export function StatusPill({ status }) {
  const tone = STATUS_TONE[status] || 'neutral';

  return (
    <span className={`gl-badge gl-badge--${tone}`}>
      {STATUS_LABEL[status] || status}
    </span>
  );
}
