import { useEffect, useState } from 'react';
import { nowMs, saoPauloNow, syncClock } from '../lib/clock';

const RESYNC_MS = 30 * 60_000;

/**
 * Current São Paulo time from the server clock (a wall-clock Date: read it with getUTC*),
 * re-rendering exactly when the minute changes.
 */
export function useNow(): Date {
  const [now, setNow] = useState(saoPauloNow);

  useEffect(() => {
    let timer: number;
    let alive = true;
    const tick = () => {
      if (!alive) return;
      window.clearTimeout(timer);
      setNow(saoPauloNow());
      timer = window.setTimeout(tick, 60_000 - (nowMs() % 60_000) + 50);
    };
    const resync = () => void syncClock().then(tick);
    resync();
    const resyncTimer = window.setInterval(resync, RESYNC_MS);
    // Timers are throttled in background tabs: resync when the tab comes back.
    const onVisible = () => {
      if (document.visibilityState === 'visible') resync();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearTimeout(timer);
      window.clearInterval(resyncTimer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return now;
}
