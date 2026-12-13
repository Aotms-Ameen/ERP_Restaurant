/**
 * Campaign times, in Indian Standard Time.
 *
 * The kitchen and the office run on IST whatever the machine's own zone says,
 * so a send picked for 9:00 is 9:00 for the person who picked it and for the
 * customer who receives it. The picker speaks `datetime-local`, which has no
 * zone at all; these helpers give it one, and read the answer back the same
 * way. IST has no daylight saving, so the offset is fixed at +05:30.
 */
const IST_ZONE = 'Asia/Kolkata';
const IST_OFFSET = '+05:30';

const stamp = new Intl.DateTimeFormat('en-CA', {
  timeZone: IST_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const partsOf = (date) =>
  Object.fromEntries(stamp.formatToParts(date).map((part) => [part.type, part.value]));

/** An ISO instant as `datetime-local` wants it, read as Indian time. */
export const istInput = (iso) => {
  if (!iso) return '';

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';

  const parts = partsOf(date);

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
};

/** An instant for a `datetime-local` value typed as Indian time, or null. */
export const istInstant = (local) => {
  const text = String(local ?? '').trim();
  if (!text) return null;

  const date = new Date(`${text.length === 16 ? `${text}:00` : text}${IST_OFFSET}`);

  return Number.isNaN(date.getTime()) ? null : date;
};

/** The same instant as an ISO string, for the request body. */
export const istIso = (local) => {
  const date = istInstant(local);
  return date ? date.toISOString() : null;
};

/** `12 Dec, 9:00 am` — the one date that answers "when does this send". */
export const istWhen = (iso) => {
  if (!iso) return '—';

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleString('en-IN', {
    timeZone: IST_ZONE,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
};

/** Just the clock, as a recipient row reads it. */
export const istClock = (iso) => {
  if (!iso) return '—';

  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleTimeString('en-IN', {
    timeZone: IST_ZONE,
    hour: '2-digit',
    minute: '2-digit',
  });
};

/** The label under the picker: it is not the browser's zone that applies. */
export const IST_LABEL = 'Indian Standard Time (IST, UTC+05:30)';
