import { useCallback, useEffect, useState } from 'react';
import { isFavorite, subscribeFavorites, toggleFavorite } from "../../utils/favorites";

export default function useFavorite(id) {
  const key = String(id ?? '');
  const [fav, setFav] = useState(() => isFavorite(key));

  useEffect(() => {
    setFav(isFavorite(key));
    return subscribeFavorites(() => setFav(isFavorite(key)));
  }, [key]);

  const toggle = useCallback((e) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    setFav(toggleFavorite(key));
  }, [key]);

  return [fav, toggle];
}
