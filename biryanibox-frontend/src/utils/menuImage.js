import { assetUrl } from '../config/siteConfig';

const API_ORIGIN = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5000';

export const DEFAULT_MENU_FALLBACK_IMAGE = assetUrl('images/menu/signature-chicken-biryani.webp');
export const HERO_FALLBACK_FRAME = assetUrl('frames/desktop/frame_000.webp');

const NAME_PATTERNS = [
  [/mutton.*combo/i, 'images/menu/mutton-biryani-combo.webp'],
  [/chicken.*combo|couple.*combo/i, 'images/menu/chicken-biryani-combo.webp'],
  [/veg.*combo/i, 'images/menu/veg-biryani-combo.webp'],
  [/family.*(feast|combo)|party.*pack/i, 'images/menu/family-biryani-feast.webp'],
  [/family.*pack/i, 'images/menu/chicken-family-pack.webp'],
  [/mutton.*biryani|goat.*biryani/i, 'images/menu/royal-mutton-biryani.webp'],
  [/shrimp.*biryani|prawn.*biryani/i, 'images/menu/prawns-biryani.webp'],
  [/fish.*biryani/i, 'images/menu/fish-biryani.webp'],
  [/paneer.*biryani/i, 'images/menu/paneer-biryani.webp'],
  [/egg.*biryani/i, 'images/menu/egg-biryani.webp'],
  [/veg.*biryani|vegetable.*biryani/i, 'images/menu/special-veg-biryani.webp'],
  [/chicken.*biryani/i, 'images/menu/signature-chicken-biryani.webp'],
  [/chicken\s*65|chicken\s*555|pakod/i, 'images/menu/chicken-65.webp'],
  [/chicken\s*tikka(?!\s*masala)/i, 'images/menu/chicken-tikka.webp'],
  [/lollipop/i, 'images/menu/chicken-lollipop.webp'],
  [/apollo\s*fish/i, 'images/menu/apollo-fish.webp'],
  [/paneer\s*65/i, 'images/menu/paneer-65.webp'],
  [/gobi\s*65|samosa/i, 'images/menu/gobi-65.webp'],
  [/butter\s*chicken|chicken\s*butter\s*masala|chicken\s*tikka\s*masala/i, 'images/menu/butter-chicken.webp'],
  [/kadai|rogan\s*josh|lamb\s*curry|goat\s*curry/i, 'images/menu/kadai-chicken.webp'],
  [/andhra\s*chicken/i, 'images/menu/andhra-chicken-curry.webp'],
  [/paneer.*(butter|tikka).*masala|malai\s*kofta|kurma|cashew/i, 'images/menu/paneer-butter-masala.webp'],
  [/dal|chole/i, 'images/menu/dal-tadka.webp'],
  [/garlic\s*naan/i, 'images/menu/garlic-naan.webp'],
  [/butter\s*naan|naan|kulcha/i, 'images/menu/butter-naan.webp'],
  [/tandoori\s*roti|roti/i, 'images/menu/tandoori-roti.webp'],
  [/pulka|chapathi|poori/i, 'images/menu/pulka.webp'],
  [/gulab\s*jamun/i, 'images/menu/gulab-jamun.webp'],
  [/double\s*ka\s*meetha|kheer|shrikhand/i, 'images/menu/double-ka-meetha.webp'],
  [/kaju\s*katli|kulfi/i, 'images/menu/kaju-katli.webp'],
  [/rasmalai/i, 'images/menu/rasmalai.webp'],
  [/mango\s*lassi/i, 'images/menu/mango-lassi.webp'],
  [/sweet\s*lassi|lassi/i, 'images/menu/sweet-lassi.webp'],
  [/buttermilk|chaas/i, 'images/menu/masala-buttermilk.webp'],
  [/badam|coffee|tea|chai/i, 'images/menu/badam-milk.webp'],
  [/lime\s*soda/i, 'images/menu/fresh-lime-soda.webp'],
  [/soft\s*drink|coke|pepsi|sprite|thums|limca/i, 'images/menu/soft-drink.webp'],
];

const CATEGORY_DEFAULTS = {
  biryani: 'images/menu/signature-chicken-biryani.webp',
  pulao: 'images/menu/royal-mutton-biryani.webp',
  starters: 'images/menu/chicken-tikka.webp',
  appetizers: 'images/menu/chicken-tikka.webp',
  'main course': 'images/menu/butter-chicken.webp',
  curries: 'images/menu/butter-chicken.webp',
  curry: 'images/menu/butter-chicken.webp',
  breads: 'images/menu/garlic-naan.webp',
  bread: 'images/menu/garlic-naan.webp',
  combos: 'images/menu/family-biryani-feast.webp',
  combo: 'images/menu/family-biryani-feast.webp',
  desserts: 'images/menu/gulab-jamun.webp',
  dessert: 'images/menu/gulab-jamun.webp',
  drinks: 'images/menu/mango-lassi.webp',
  beverages: 'images/menu/mango-lassi.webp',
  dosa: 'images/menu/tandoori-roti.webp',
  tiffins: 'images/menu/dal-tadka.webp',
  'street style': 'images/menu/chicken-lollipop.webp',
};

function isUsableRemoteImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return false;
  // Filter out truncated seed URLs containing an ellipsis or Pexels HTML pages instead of direct images
  if (trimmed.includes('…') || trimmed.includes('www.pexels.com/photo/')) return false;
  return true;
}

export function getLocalMenuImage(item) {
  const name = String(item?.name || '').trim();
  for (const [pattern, path] of NAME_PATTERNS) {
    if (pattern.test(name)) return assetUrl(path);
  }

  const category = String(item?.category || '').trim().toLowerCase();
  if (CATEGORY_DEFAULTS[category]) {
    return assetUrl(CATEGORY_DEFAULTS[category]);
  }
  if (category.includes('biryani')) return assetUrl('images/menu/signature-chicken-biryani.webp');
  if (category.includes('dessert')) return assetUrl('images/menu/gulab-jamun.webp');
  if (category.includes('drink') || category.includes('beverage')) return assetUrl('images/menu/mango-lassi.webp');
  if (category.includes('curry') || category.includes('curries')) return assetUrl('images/menu/butter-chicken.webp');
  if (category.includes('bread')) return assetUrl('images/menu/garlic-naan.webp');

  return DEFAULT_MENU_FALLBACK_IMAGE;
}

/**
 * Resolves a menu item's image with clean local /images/menu/*.webp fallbacks.
 * Supports local public paths (/images/menu/...), valid external URLs, and API relative paths.
 */
export function resolveMenuImage(item, { preferLocal = false } = {}) {
  if (!item) return DEFAULT_MENU_FALLBACK_IMAGE;

  const candidates = [item.image_url, item.image];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;

    if (trimmed.startsWith('/images/') || trimmed.startsWith('images/')) {
      return assetUrl(trimmed);
    }

    if (!preferLocal && isUsableRemoteImageUrl(trimmed)) {
      return trimmed;
    }

    if (!preferLocal && trimmed.startsWith('/uploads/')) {
      return `${API_ORIGIN}${trimmed}`;
    }
  }

  return getLocalMenuImage(item);
}
