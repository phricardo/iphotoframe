import { useEffect, useMemo, useState } from 'react';
import { pickDaily, type DailyPick } from '../lib/dailyPicker';
import { dayKey } from '../lib/dateFormat';
import type { ImageFolder } from '../lib/folderStore';

export interface DailyImage {
  url: string | null;
  name: string | null;
  pick: DailyPick | null;
}

/** Resolves today's image to an object URL; changes automatically at midnight. */
export function useDailyImage(folder: ImageFolder | null, now: Date): DailyImage {
  const today = dayKey(now);

  const pick = useMemo(
    () => (folder ? pickDaily(folder.images.length, now, folder.name) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute only when the day changes
    [folder, today],
  );
  const entry = folder && pick ? folder.images[pick.index] : null;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) {
      setUrl(null);
      return;
    }
    if (entry.url) {
      setUrl(entry.url);
      return;
    }
    let objectUrl: string | null = null;
    let cancelled = false;
    entry
      .getFile()
      .then((file) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setUrl(null));
    return () => {
      cancelled = true;
      if (objectUrl) {
        // Let the cross-fade finish before releasing the previous image.
        const u = objectUrl;
        window.setTimeout(() => URL.revokeObjectURL(u), 2000);
      }
    };
  }, [entry]);

  return { url, name: entry?.name ?? null, pick };
}
