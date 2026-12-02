import { useEffect, useRef, useState, type RefObject } from 'react';

/** Pull distance (px) that draws another photo on release. */
export const PULL_THRESHOLD = 90;
const PULL_MAX = 140;
/** Movement (px) before deciding whether it is a pull down or something else. */
const SLOP = 10;

const CONTROL_TAGS = ['BUTTON', 'A', 'INPUT', 'LABEL', 'SELECT', 'TEXTAREA'];

// touchmove must be non-passive to stop Safari's bounce. Old Safari (iOS 9) takes no options
// object (it would read it as `useCapture`) and its touch listeners are never passive anyway.
let passiveSupported = false;
try {
  const probe = Object.defineProperty({}, 'passive', {
    get() {
      passiveSupported = true;
      return false;
    },
  });
  const noop = () => undefined;
  window.addEventListener('iphotoframe-probe', noop, probe as AddEventListenerOptions);
  window.removeEventListener('iphotoframe-probe', noop, probe as AddEventListenerOptions);
} catch {
  passiveSupported = false;
}
const ACTIVE: AddEventListenerOptions | boolean = passiveSupported ? { passive: false } : false;

function onControl(target: EventTarget | null, root: Element): boolean {
  for (let el = target as Element | null; el && el !== root; el = el.parentElement) {
    if (CONTROL_TAGS.indexOf(el.tagName) >= 0) return true;
  }
  return false;
}

/**
 * Pull down with one finger anywhere on `target` (not on a button) and release past
 * PULL_THRESHOLD to call `onPull`. Touch events only: Safari 9 has no pointer events.
 * Returns the current (damped) pull distance in px, 0 when not pulling.
 */
export function usePullToReroll(target: RefObject<HTMLElement>, enabled: boolean, onPull: () => void): number {
  const [distance, setDistance] = useState(0);
  const onPullRef = useRef(onPull);
  onPullRef.current = onPull;

  useEffect(() => {
    const el = target.current;
    if (!el || !enabled) return;

    let tracking = false;
    let pulling = false;
    let startX = 0;
    let startY = 0;
    let current = 0;

    const reset = () => {
      tracking = false;
      pulling = false;
      current = 0;
      setDistance(0);
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || onControl(e.target, el)) {
        if (pulling) reset();
        tracking = false;
        return;
      }
      tracking = true;
      pulling = false;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      if (e.touches.length !== 1) return reset();
      const dx = e.touches[0].clientX - startX;
      const dy = e.touches[0].clientY - startY;
      if (!pulling) {
        if (Math.abs(dx) < SLOP && Math.abs(dy) < SLOP) return;
        if (dy > 0 && dy > Math.abs(dx) * 2) pulling = true;
        else {
          tracking = false;
          return;
        }
      }
      e.preventDefault();
      const d = Math.max(0, dy);
      current = Math.min(PULL_MAX, d < PULL_THRESHOLD ? d : PULL_THRESHOLD + (d - PULL_THRESHOLD) * 0.35);
      setDistance(current);
    };

    const onEnd = () => {
      const fire = pulling && current >= PULL_THRESHOLD;
      reset();
      if (fire) onPullRef.current();
    };

    el.addEventListener('touchstart', onStart, false);
    el.addEventListener('touchmove', onMove, ACTIVE);
    el.addEventListener('touchend', onEnd, false);
    el.addEventListener('touchcancel', reset, false);
    return () => {
      el.removeEventListener('touchstart', onStart, false);
      el.removeEventListener('touchmove', onMove, ACTIVE);
      el.removeEventListener('touchend', onEnd, false);
      el.removeEventListener('touchcancel', reset, false);
      setDistance(0);
    };
  }, [target, enabled]);

  return distance;
}
