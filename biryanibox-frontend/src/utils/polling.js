import { useEffect, useRef, useState } from 'react';

/** True when the browser tab is hidden (minimised, backgrounded, screen off). */
export const isPageHidden = () => typeof document !== 'undefined' && document.hidden;

/**
 * Runs `callback` on an interval, but only while the tab is visible.
 *
 * Background tabs used to keep polling the API every few seconds even though
 * nobody was looking. The interval now skips hidden ticks and fires once as
 * soon as the tab becomes visible again, so a returning user still sees fresh
 * data immediately. The callback is stored in a ref, so passing an inline
 * arrow does not restart the timer.
 *
 * @param {Function} callback - invoked with `refreshOnVisible` semantics
 * @param {number} ms - interval in milliseconds; 0/negative disables
 * @param {{ refreshOnVisible?: boolean }} [options]
 */
export function useVisibilityInterval(callback, ms, options = {}) {
  const { refreshOnVisible = true } = options;
  const saved = useRef(callback);

  useEffect(() => {
    saved.current = callback;
  }, [callback]);

  useEffect(() => {
    if (!ms || ms <= 0) return undefined;

    const id = setInterval(() => {
      if (isPageHidden()) return;
      saved.current();
    }, ms);

    let onVisible;
    if (refreshOnVisible) {
      onVisible = () => {
        if (!isPageHidden()) saved.current();
      };
      document.addEventListener('visibilitychange', onVisible);
    }

    return () => {
      clearInterval(id);
      if (onVisible) document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ms, refreshOnVisible]);
}

/**
 * Debounces a fast-changing value (search box text, filter chips) so expensive
 * work runs after typing settles instead of on every keystroke.
 */
export function useDebouncedValue(value, delay = 250) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);

  return debounced;
}
