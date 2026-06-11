/**
 * Tiny `matchMedia` hook used to pick the Designer's desktop (inline controls)
 * vs mobile (dropdowns + kebab) navigation layout.
 *
 * Defensive: when `matchMedia` is unavailable (SSR, jsdom without a polyfill)
 * it resolves to `false`, so the component defaults to the desktop layout.
 */
import { useEffect, useState } from 'react';

/**
 * Returns whether `query` currently matches, updating on change.
 *
 * @param query - A CSS media query string, e.g. `'(max-width: 640px)'`.
 */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mql = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent): void => setMatches(event.matches);
    setMatches(mql.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, [query]);

  return matches;
}
