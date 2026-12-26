// Culinary metadata, domain-by-domain selector & flavor profiles for the
// interactive turntable landing page. Reuses live/mock menu items directly.

export const FLAVOR_AXES = [
  { key: 'heat', label: 'HEAT' },
  { key: 'aroma', label: 'AROMA' },
  { key: 'richness', label: 'RICHNESS' },
  { key: 'tang', label: 'TANG' },
  { key: 'smoke', label: 'SMOKE' },
];

export const MARQUEE_MESSAGES = [
  'SEALED HANDI DUM BIRYANI',-
  'DINE-IN · TAKEAWAY · DELIVERY',
  'PARTY PACKS & CATERING FOR 20–500 GUESTS',
  'FRESHLY GROUND HERITAGE SPICES DAILY',
  'MG ROAD, VIJAYAWADA · OPEN DAILY',
  'SCAN TABLE QR FOR INSTANT ORDERING',
  '18-HOUR MARINATED ROYAL CUTS',
];

export const WHEEL_RING_TEXT =
  'AOTMS ERP · ROYAL DUM BIRYANI KITCHEN · VIJAYAWADA · ';

// Preferred domain order so the wheel tells a full culinary story
const DOMAIN_PRIORITY = [
  'biryani',
  'pulao',
  'appetizers',
  'starters',
  'street style',
  'curries',
  'main course',
  'curry',
  'breads',
  'bread',
  'combos',
  'combo',
  'dessert',
  'desserts',
  'drinks',
  'beverages',
  'dosa',
  'tiffins',
];

const CATEGORY_EYEBROW = {
  biryani: 'SIGNATURE DUM',
  pulao: 'FRAGRANCE & GRAIN',
  appetizers: 'TO START',
  starters: 'TO START',
  'street style': 'WOK & FIRE',
  curries: 'SLOW-SIMMERED',
  'main course': 'SLOW-SIMMERED',
  curry: 'SLOW-SIMMERED',
  breads: 'CLAY OVEN',
  bread: 'CLAY OVEN',
  combos: 'ROYAL FEAST',
  combo: 'ROYAL FEAST',
  dessert: 'SWEET FINISH',
  desserts: 'SWEET FINISH',
  drinks: 'CHILLED SIP',
  beverages: 'CHILLED SIP',
  dosa: 'GRIDDLE CLASSIC',
  tiffins: 'MORNING FAVORITE',
};

// Curated dish callout templates matched by dish name or category
const DISH_PROFILES = [
  {
    match: /chicken.*biryani/i,
    tagline: 'Aromatic, saffron-rich, bold',
    flavors: { heat: 4, aroma: 5, richness: 4, tang: 2, smoke: 3 },
    ingredientsText:
      'Aged basmati rice, marinated bone-in chicken, Pampore saffron, caramelized birista, mint, ghee, whole garam masala.',
    allergens: 'Dairy (yoghurt & ghee)',
    pairWith: 'Burhani Raita & Mirchi Ka Salan',
    callouts: [
      { name: 'Kashmiri Saffron', note: 'WARM MILK STEEPED', icon: '✦', tint: '#d97706' },
      { name: 'Whole Spices', note: 'CARDAMOM & ANISE', icon: '❀', tint: '#6b3f23' },
      { name: 'Crisp Birista', note: 'CARAMELIZED SHALLOTS', icon: '◉', tint: '#7c2d12' },
      { name: 'Garden Mint', note: 'FRESH HARVEST', icon: '☘', tint: '#3f7d3a' },
      { name: 'Aged Basmati', note: '24-MONTH GRAIN', icon: '◈', tint: '#c29b48' },
    ],
  },
  {
    match: /mutton.*biryani/i,
    tagline: 'Regal, deeply spiced, tender',
    flavors: { heat: 4, aroma: 5, richness: 5, tang: 2, smoke: 4 },
    ingredientsText:
      'Slow-braised goat cuts, aged basmati, shahi jeera, saffron threads, fried onions, rose water, house ghee.',
    allergens: 'Dairy (yoghurt & ghee)',
    pairWith: 'Roasted Cumin Raita',
    callouts: [
      { name: 'Shahi Jeera', note: 'ROYAL CUMIN', icon: '✦', tint: '#5b3a24' },
      { name: 'Saffron Mist', note: 'INFUSED STEAM', icon: '❀', tint: '#d97706' },
      { name: 'Black Cardamom', note: 'SMOKY PODS', icon: '◉', tint: '#3e2723' },
      { name: 'Fresh Herbs', note: 'MINT & CORIANDER', icon: '☘', tint: '#3f7d3a' },
      { name: 'Pure Ghee', note: 'SLOW-CLARIFIED', icon: '◈', tint: '#eab308' },
    ],
  },
  {
    match: /shrimp.*biryani|prawn.*biryani/i,
    tagline: 'Zesty, coastal, fragrant',
    flavors: { heat: 3, aroma: 5, richness: 4, tang: 4, smoke: 2 },
    ingredientsText:
      'Gulf prawns, turmeric-lime marinade, long-grain basmati, curry leaves, roasted fennel, saffron, mint.',
    allergens: 'Shellfish, dairy',
    pairWith: 'Fresh Lime Soda',
    callouts: [
      { name: 'Curry Leaves', note: 'TEMPERED CRISP', icon: '☘', tint: '#2f6f3e' },
      { name: 'Citrus Zest', note: 'TANGY MARINADE', icon: '◉', tint: '#ca8a04' },
      { name: 'Fennel Seeds', note: 'SWEET AROMA', icon: '✦', tint: '#856436' },
      { name: 'Red Chilli', note: 'COASTAL HEAT', icon: '♨', tint: '#b91c1c' },
      { name: 'Basmati', note: 'FLUFFY GRAINS', icon: '◈', tint: '#d4b475' },
    ],
  },
  {
    match: /tikka(?!\s*masala)|seekh|kabab|kebab/i,
    tagline: 'Smoky, charred, juicy',
    flavors: { heat: 3, aroma: 4, richness: 3, tang: 3, smoke: 5 },
    ingredientsText:
      'Yogurt-marinated boneless cuts, Kashmiri chilli, roasted gram flour, ginger-garlic paste, charcoal smoke, chaat masala.',
    allergens: 'Dairy',
    pairWith: 'Mint Chutney & Garlic Naan',
    callouts: [
      { name: 'Kashmiri Chilli', note: 'VIBRANT COLOR', icon: '♨', tint: '#dc2626' },
      { name: 'Charcoal Smoke', note: 'TANDOOR FIRED', icon: '✦', tint: '#44403c' },
      { name: 'Hung Curd', note: 'SILKY MARINADE', icon: '◉', tint: '#a89f91' },
      { name: 'Ginger Garlic', note: 'FRESHLY POUNDED', icon: '❀', tint: '#b48a4e' },
      { name: 'Chaat Dust', note: 'ZESTY FINISH', icon: '☘', tint: '#6b8e23' },
    ],
  },
  {
    match: /65|lollipop|apollo/i,
    tagline: 'Fiery, crisp, tangy',
    flavors: { heat: 5, aroma: 4, richness: 3, tang: 4, smoke: 3 },
    ingredientsText:
      'Crispy tossed bites, tempered curry leaves, slit green chillies, garlic, curd-chilli glaze, crushed black pepper.',
    allergens: 'Gluten, dairy',
    pairWith: 'Masala Buttermilk',
    callouts: [
      { name: 'Guntur Chilli', note: 'SIGNATURE HEAT', icon: '♨', tint: '#b91c1c' },
      { name: 'Curry Leaves', note: 'HOT OIL CRACKLED', icon: '☘', tint: '#2d6a4f' },
      { name: 'Garlic Cloves', note: 'GOLDEN ROASTED', icon: '◉', tint: '#b08968' },
      { name: 'Black Pepper', note: 'COARSE CRACKED', icon: '✦', tint: '#292524' },
      { name: 'Tangy Glaze', note: 'YOGHURT & LIME', icon: '◈', tint: '#d97706' },
    ],
  },
  {
    match: /butter\s*chicken|tikka\s*masala|butter\s*masala/i,
    tagline: 'Velvety, buttery, lightly spiced',
    flavors: { heat: 2, aroma: 4, richness: 5, tang: 3, smoke: 3 },
    ingredientsText:
      'Char-grilled morsels, slow-simmered tomato coulis, cashew cream, cultured butter, kasuri methi, honey.',
    allergens: 'Dairy, tree nuts (cashew)',
    pairWith: 'Garlic Naan',
    callouts: [
      { name: 'Kasuri Methi', note: 'ROASTED FENUGREEK', icon: '☘', tint: '#4d7c0f' },
      { name: 'Cashew Cream', note: 'VELVETY BODY', icon: '◉', tint: '#d6c19c' },
      { name: 'Tomato Coulis', note: 'SLOW-SIMMERED', icon: '♨', tint: '#c2410c' },
      { name: 'Cultured Butter', note: 'GLOSSY FINISH', icon: '◈', tint: '#eab308' },
      { name: 'Smoky Spice', note: 'MACE & CARDAMOM', icon: '✦', tint: '#78350f' },
    ],
  },
  {
    match: /rogan\s*josh|kadai|andhra.*curry|dal|chole/i,
    tagline: 'Hearty, warming, aromatic',
    flavors: { heat: 4, aroma: 5, richness: 4, tang: 3, smoke: 3 },
    ingredientsText:
      'Slow-cooked gravy, whole toasted cumin, ginger juliennes, crushed coriander seeds, heirloom tomatoes, fresh cilantro.',
    allergens: 'Dairy',
    pairWith: 'Butter Naan or Jeera Rice',
    callouts: [
      { name: 'Coriander Seed', note: 'STONE CRUSHED', icon: '❀', tint: '#9a6b32' },
      { name: 'Red Chilli', note: 'DEPTH & WARMTH', icon: '♨', tint: '#b91c1c' },
      { name: 'Ginger Thread', note: 'BRIGHT FINISH', icon: '✦', tint: '#ca8a04' },
      { name: 'Garlic Tadka', note: 'SIZZLED IN GHEE', icon: '◉', tint: '#a16207' },
      { name: 'Fresh Cilantro', note: 'GARDEN TOPPING', icon: '☘', tint: '#3f7d3a' },
    ],
  },
  {
    match: /naan|roti|kulcha|pulka/i,
    tagline: 'Blistered, buttery, pillowy',
    flavors: { heat: 1, aroma: 4, richness: 4, tang: 1, smoke: 4 },
    ingredientsText:
      'Slow-fermented flour dough, roasted minced garlic, melted butter, hand-chopped coriander, clay-oven char.',
    allergens: 'Gluten, dairy',
    pairWith: 'Butter Chicken or Dal Tadka',
    callouts: [
      { name: 'Roasted Garlic', note: 'MINCED TOPPING', icon: '◉', tint: '#b08968' },
      { name: 'Clay Oven Char', note: 'HIGH-HEAT BLISTER', icon: '✦', tint: '#3f3f46' },
      { name: 'Melted Butter', note: 'BRUSHED WARM', icon: '◈', tint: '#eab308' },
      { name: 'Coriander', note: 'FRESH SNIPPED', icon: '☘', tint: '#3f7d3a' },
      { name: 'Sea Salt', note: 'LIGHT FINISH', icon: '❀', tint: '#a8a29e' },
    ],
  },
  {
    match: /rasmalai|kheer|gulab|kulfi|double\s*ka\s*meetha|kaju/i,
    tagline: 'Silky, saffron-sweet, nutty',
    flavors: { heat: 0, aroma: 5, richness: 5, tang: 1, smoke: 0 },
    ingredientsText:
      'Reduced thickened milk, Kashmiri saffron, crushed green cardamom, slivered pistachios, toasted almonds, rose petals.',
    allergens: 'Dairy, tree nuts (pistachio & almond)',
    pairWith: 'Masala Chai or Filter Coffee',
    callouts: [
      { name: 'Pistachios', note: 'GREEN SLIVERS', icon: '☘', tint: '#4d7c0f' },
      { name: 'Cardamom', note: 'AROMATIC SEEDS', icon: '❀', tint: '#65a30d' },
      { name: 'Saffron Milk', note: 'SLOW-REDUCED', icon: '◈', tint: '#d97706' },
      { name: 'Rose Petals', note: 'FLORAL LIFT', icon: '✦', tint: '#be123c' },
      { name: 'Roasted Almond', note: 'DELICATE CRUNCH', icon: '◉', tint: '#92400e' },
    ],
  },
  {
    match: /combo|feast|party\s*pack/i,
    tagline: 'Abundant, celebratory, layered',
    flavors: { heat: 3, aroma: 5, richness: 5, tang: 3, smoke: 3 },
    ingredientsText:
      'Generous sharing spread pairing signature dum biryanis, smoky starters, cooling raita, and heritage Indian desserts.',
    allergens: 'Dairy, gluten, may contain nuts',
    pairWith: 'Chilled Mango Lassi Pitchers',
    callouts: [
      { name: 'Dum Biryanis', note: 'SEALED HANDIS', icon: '◈', tint: '#b45309' },
      { name: 'Charred Starters', note: 'TANDOOR SMOKED', icon: '♨', tint: '#b91c1c' },
      { name: 'Cooling Raita', note: 'ROASTED CUMIN', icon: '◉', tint: '#78716c' },
      { name: 'Sweet Finish', note: 'HOUSE DESSERTS', icon: '✦', tint: '#d97706' },
      { name: 'Fresh Mint', note: 'AROMATIC GARNISH', icon: '☘', tint: '#3f7d3a' },
    ],
  },
  {
    match: /lassi|milk|soda|drink|buttermilk/i,
    tagline: 'Chilled, refreshing, fragrant',
    flavors: { heat: 0, aroma: 4, richness: 3, tang: 3, smoke: 0 },
    ingredientsText:
      'Churned farm yoghurt or pressed citrus, cardamom infusion, toasted cumin or ripe mango pulp, served frosty.',
    allergens: 'Dairy (for lassi & milk)',
    pairWith: 'Spicy Dum Biryani',
    callouts: [
      { name: 'Chilled Curd', note: 'WHISKED SILKY', icon: '◉', tint: '#a8a29e' },
      { name: 'Cardamom', note: 'COOL AROMA', icon: '❀', tint: '#65a30d' },
      { name: 'Citrus Twist', note: 'BRIGHT ZEST', icon: '◈', tint: '#eab308' },
      { name: 'Fresh Mint', note: 'CRUSHED LEAF', icon: '☘', tint: '#3f7d3a' },
      { name: 'Saffron Dust', note: 'ROYAL TOUCH', icon: '✦', tint: '#d97706' },
    ],
  },
];

// Coordinates around the zoomed detail dish (percentage positions inside the stage)
const CALLOUT_SLOTS_DESKTOP = [
  { x: 35, y: 18, align: 'right' },
  { x: 76, y: 21, align: 'left' },
  { x: 83, y: 46, align: 'left' },
  { x: 76, y: 74, align: 'left' },
  { x: 37, y: 80, align: 'right' },
];

export function getCategoryEyebrow(category) {
  const key = String(category || '').trim().toLowerCase();
  if (CATEGORY_EYEBROW[key]) return CATEGORY_EYEBROW[key];
  if (key.includes('biryani')) return 'SIGNATURE DUM';
  if (key.includes('dessert') || key.includes('sweet')) return 'SWEET FINISH';
  if (key.includes('drink') || key.includes('beverage')) return 'CHILLED SIP';
  if (key.includes('curry') || key.includes('main')) return 'SLOW-SIMMERED';
  if (key.includes('bread')) return 'CLAY OVEN';
  if (key.includes('combo') || key.includes('pack')) return 'ROYAL FEAST';
  if (key.includes('appet') || key.includes('start')) return 'TO START';
  return (category || 'CHEF PICK').toUpperCase();
}

export function splitDisplayTitle(name) {
  const cleaned = String(name || 'Chef Special')
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .trim()
    .toUpperCase();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length <= 1) return { topLine: '', bottomLine: cleaned };
  if (words.length === 2) return { topLine: words[0], bottomLine: words[1] };
  const splitAt = Math.ceil(words.length / 2) - 1;
  return {
    topLine: words.slice(0, Math.max(1, splitAt)).join(' '),
    bottomLine: words.slice(Math.max(1, splitAt)).join(' '),
  };
}

export function getDishMeta(item) {
  const name = String(item?.name || '');
  const category = String(item?.category || '').toLowerCase();
  const matched =
    DISH_PROFILES.find((p) => p.match.test(name)) ||
    DISH_PROFILES.find((p) => p.match.test(category));

  const spice = Number(item?.spiceLevel ?? item?.spice_level ?? 2);
  const clamp5 = (n) => Math.max(0, Math.min(5, Math.round(n)));

  const base = matched || {
    tagline: spice >= 3 ? 'Bold, fragrant, layered' : 'Warm, aromatic, handcrafted',
    flavors: {
      heat: clamp5(spice + 1),
      aroma: 4,
      richness: 4,
      tang: category.includes('appet') || category.includes('start') ? 4 : 2,
      smoke: category.includes('bread') || category.includes('start') ? 4 : 3,
    },
    ingredientsText:
      item?.description ||
      item?.desc ||
      'Prepared fresh daily with stone-ground heritage spices and seasonal produce.',
    allergens: item?.isVeg || item?.is_veg ? 'Dairy' : 'Dairy, ask for details',
    pairWith: 'Fresh Lime Soda & Raita',
    callouts: [
      { name: 'House Masala', note: 'STONE GROUND', icon: '✦', tint: '#9a3412' },
      { name: 'Kashmiri Chilli', note: 'WARM HEAT', icon: '♨', tint: '#b91c1c' },
      { name: 'Pure Ghee', note: 'SLOW-CLARIFIED', icon: '◈', tint: '#eab308' },
      { name: 'Fresh Mint', note: 'GARDEN PICKED', icon: '☘', tint: '#3f7d3a' },
      { name: 'Whole Spices', note: 'TOASTED DAILY', icon: '❀', tint: '#6b3f23' },
    ],
  };

  return {
    eyebrow: getCategoryEyebrow(item?.category),
    tagline: base.tagline,
    flavors: base.flavors,
    ingredientsText: base.ingredientsText,
    allergens: base.allergens,
    pairWith: base.pairWith,
    callouts: base.callouts.slice(0, 5).map((c, idx) => ({
      ...c,
      ...CALLOUT_SLOTS_DESKTOP[idx],
    })),
  };
}

/**
 * Picks signature items across the menu's categories (domains) so the rotating
 * turntable showcases every course: Biryani, Appetizers, Curries, Breads,
 * Combos, Desserts, Drinks, etc.
 *
 * Items are picked round-robin: first the best dish from every domain in
 * priority order, then the second-best from every domain, and so on up to
 * `maxItems`. That keeps the opening line-up identical to the old single-per-
 * domain list while filling the wheel with extra plates when the caller asks
 * for more than one per domain (e.g. the quarter-circle hero wheel).
 */
// Best-photographed dish per domain so every bowl on the rotating table looks sharp & appetizing
const PREFERRED_SHOWCASE_PATTERNS = {
  biryani: [/chicken.*dum.*biryani|chicken.*biryani/i, /veg.*biryani/i],
  appetizers: [/chicken\s*lollipop/i, /chicken\s*65/i, /chicken\s*tikka/i],
  starters: [/chicken\s*lollipop/i, /chicken\s*65/i, /chicken\s*tikka/i],
  curries: [/butter\s*chicken/i, /rogan\s*josh|kadai/i, /paneer.*masala/i],
  'main course': [/butter\s*chicken/i, /rogan\s*josh|kadai/i, /paneer.*masala/i],
  breads: [/garlic\s*naan/i, /butter\s*naan/i],
  dessert: [/gulab\s*jamun/i, /double\s*ka\s*meetha|kheer/i],
  desserts: [/gulab\s*jamun/i, /double\s*ka\s*meetha|kheer/i],
  combos: [/couple.*combo/i, /chicken.*combo/i, /veg.*combo/i],
  combo: [/couple.*combo/i, /chicken.*combo/i, /veg.*combo/i],
  drinks: [/mango\s*lassi/i, /badam\s*milk/i, /sweet\s*lassi/i],
  beverages: [/mango\s*lassi/i, /badam\s*milk/i, /sweet\s*lassi/i],
};

// Short display label for the pill badge directly underneath each plate on the wheel
export function getShortDishLabel(name) {
  return String(name || 'Dish')
    .replace(/\s*\([^)]*\)\s*/g, '')
    .trim();
}

export function selectDomainShowcaseItems(menu = [], maxItems = 8) {
  if (!Array.isArray(menu) || menu.length === 0) return [];

  const groups = new Map();
  for (const item of menu) {
    if (!item) continue;
    const isAvailable = item.is_available ?? item.available ?? true;
    if (!isAvailable) continue;
    const rawCat = String(item.category || 'Specials').trim();
    const key = rawCat.toLowerCase();
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  // Fallback if every item happened to be unavailable
  if (groups.size === 0) {
    for (const item of menu) {
      if (!item) continue;
      const key = String(item.category || 'Specials').trim().toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(item);
    }
  }

  const orderedKeys = Array.from(groups.keys()).sort((a, b) => {
    const ia = DOMAIN_PRIORITY.indexOf(a);
    const ib = DOMAIN_PRIORITY.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const rankedByDomain = orderedKeys.map((key) => {
    const candidates = groups.get(key);
    const patterns = PREFERRED_SHOWCASE_PATTERNS[key] || [];
    const preferred = [];
    for (const rx of patterns) {
      const hit = candidates.find(
        (c) => rx.test(String(c.name || '')) && !preferred.includes(c)
      );
      if (hit) preferred.push(hit);
    }
    // Remaining dishes: highest-rated first, image-bearing dishes before others
    const rest = candidates
      .filter((c) => !preferred.includes(c))
      .sort((a, b) => {
        const ra = Number(a.rating || 0);
        const rb = Number(b.rating || 0);
        if (rb !== ra) return rb - ra;
        const ia = a.image || a.image_url ? 1 : 0;
        const ib = b.image || b.image_url ? 1 : 0;
        return ib - ia;
      });
    return [...preferred, ...rest];
  });

  const result = [];
  const deepest = Math.max(0, ...rankedByDomain.map((list) => list.length));
  for (let round = 0; round < deepest && result.length < maxItems; round += 1) {
    for (const list of rankedByDomain) {
      if (result.length >= maxItems) break;
      if (list[round]) result.push(list[round]);
    }
  }
  return result;
}

/**
 * Computes live open/closed badge from the restaurant's real Vijayawada hours:
 * Mon–Sat: 11:30 – 22:00 · Sun: 12:00 – 21:00
 */
export function getKitchenStatus() {
  const now = new Date();
  const day = now.getDay(); // 0 = Sun
  const mins = now.getHours() * 60 + now.getMinutes();

  const openMins = day === 0 ? 12 * 60 : 11 * 60 + 30;
  const closeMins = day === 0 ? 21 * 60 : 22 * 60;
  const isOpen = mins >= openMins && mins < closeMins;

  const closeLabel = day === 0 ? '21:00' : '22:00';
  const nextOpenLabel = day === 6 && mins >= closeMins ? '12:00' : '11:30';

  return {
    isOpen,
    label: isOpen ? `OPEN NOW · UNTIL ${closeLabel}` : `OPENS AT ${nextOpenLabel}`,
  };
}
