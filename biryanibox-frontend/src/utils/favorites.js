// Lightweight wishlist persistence (localStorage) for the customer menu.
// Kept standalone so any card can subscribe without adding a provider.
const KEY = 'bb_favorites_v1';

const read = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(raw) ? raw.map(String) : [];
  } catch {
    return [];
  }
};

let cache = read();
const listeners = new Set();

const emit = () => {
  listeners.forEach((fn) => {
    try { fn(cache); } catch {}
  });
};

export const getFavorites = () => cache;

export const isFavorite = (id) => cache.includes(String(id));

export const toggleFavorite = (id) => {
  const key = String(id);
  const has = cache.includes(key);
  cache = has ? cache.filter((x) => x !== key) : [...cache, key];
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch {}
  emit();
  return !has;
};

export const subscribeFavorites = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === KEY) {
      cache = read();
      emit();
    }
  });
}
