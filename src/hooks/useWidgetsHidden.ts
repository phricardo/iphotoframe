import { useCallback, useState } from 'react';

const KEY = 'iphotoframe:widgets-hidden';

function read(): boolean {
  try {
    return window.localStorage.getItem(KEY) === '1';
  } catch {
    return false; // private mode / blocked storage
  }
}

/** Whether the user hid the widgets (clean photo). Remembered on this device when storage is available. */
export function useWidgetsHidden(): [boolean, (next: boolean | ((prev: boolean) => boolean)) => void] {
  const [hidden, setState] = useState(read);

  const setHidden = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setState((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      try {
        window.localStorage.setItem(KEY, value ? '1' : '0');
      } catch {
        /* not persisted: fine */
      }
      return value;
    });
  }, []);

  return [hidden, setHidden];
}
