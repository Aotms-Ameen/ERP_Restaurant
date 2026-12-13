// Client-safe constants for the home "Drink Responsibly" blurb.
export const HOME_BLURB_DEFAULT = 'Drink and play to become the party animal star!';
export const HOME_BLURB_MAX = 200;

export function isDefaultHomeBlurb(v) {
  if (!v || typeof v !== 'object') return true;
  const en = typeof v.en === 'string' ? v.en.trim() : '';
  const zh = typeof v.zh === 'string' ? v.zh.trim() : '';
  const th = typeof v.th === 'string' ? v.th.trim() : '';
  if (!en && !zh && !th) return true;
  return en === HOME_BLURB_DEFAULT && !zh && !th;
}
