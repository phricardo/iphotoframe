import { useEffect, useState } from 'react';

const QUERY = '(prefers-reduced-motion: reduce)';

const query = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY) : null);

export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => query()?.matches ?? false);

  useEffect(() => {
    const mql = query();
    if (!mql) return;
    const onChange = () => setReduced(mql.matches);
    // Safari < 14 only has the deprecated addListener/removeListener.
    if (mql.addEventListener) {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    mql.addListener(onChange);
    return () => mql.removeListener(onChange);
  }, []);

  return reduced;
}
