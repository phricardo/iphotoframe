import { useEffect, useState } from 'react';

// touch/mouse too: Safari < 13 (iPad 2) has no pointer events.
const EVENTS = ['pointermove', 'pointerdown', 'touchstart', 'mousemove', 'keydown', 'wheel'] as const;

/** `true` after `timeoutMs` without pointer / keyboard activity. Starts as active. */
export function useIdle(timeoutMs = 2500): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let timer = window.setTimeout(() => setIdle(true), timeoutMs);
    const onActivity = () => {
      setIdle(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setIdle(true), timeoutMs);
    };
    for (const e of EVENTS) window.addEventListener(e, onActivity, { passive: true });
    return () => {
      window.clearTimeout(timer);
      for (const e of EVENTS) window.removeEventListener(e, onActivity);
    };
  }, [timeoutMs]);

  return idle;
}
