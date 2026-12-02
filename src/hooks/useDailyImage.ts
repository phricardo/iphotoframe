import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pickAnother, pickDaily, type DailyPick } from '../lib/dailyPicker';
import { dayKey, isoDate } from '../lib/dateFormat';
import type { ImageFolder } from '../lib/folderStore';
import {
  fetchServerToday,
  postServerToday,
  readLocalToday,
  sameOverride,
  withSkipped,
  writeLocalToday,
  type TodayOverride,
} from '../lib/todayOverride';

/** How often a screen checks whether another one re-drew today's photo (server mode). */
const POLL_MS = 60_000;

export interface DailyImage {
  url: string | null;
  name: string | null;
  pick: DailyPick | null;
  /** There is another photo to draw. */
  canReroll: boolean;
  /** Draws another random photo for today (kept by the server in server mode). */
  reroll: () => Promise<void>;
  rerolling: boolean;
}

/** Resolves today's image to an object URL; changes automatically at midnight or when re-drawn. */
export function useDailyImage(folder: ImageFolder | null, now: Date): DailyImage {
  const today = dayKey(now);
  const todayIso = isoDate(now);
  const server = !!folder?.fixed;
  const count = folder?.images.length ?? 0;

  const pick = useMemo(
    () => (folder ? pickDaily(folder.images.length, now, folder.name) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- recompute only when the day changes
    [folder, today],
  );

  const indexByName = useMemo(() => {
    const map = new Map<string, number>();
    folder?.images.forEach((img, i) => map.set(img.name, i));
    return map;
  }, [folder]);

  // Photo re-drawn for today, from the server (polled, so every screen follows) or this browser.
  const [override, setOverride] = useState<TodayOverride | null>(null);
  const apply = useCallback((o: TodayOverride | null) => {
    setOverride((prev) => (sameOverride(prev, o) ? prev : o));
  }, []);

  useEffect(() => {
    if (!folder) {
      apply(null);
      return;
    }
    if (!server) {
      apply(readLocalToday(folder.name));
      return;
    }
    let alive = true;
    const load = () =>
      void fetchServerToday().then((o) => {
        if (alive && o) apply(o);
      });
    load();
    const timer = window.setInterval(load, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [folder, server, today, apply]);

  const active = override && override.date === todayIso ? override : null;
  const overrideIndex = active?.name != null ? indexByName.get(active.name) : undefined;
  const index = overrideIndex ?? pick?.index ?? null;
  const entry = folder && index !== null ? folder.images[index] : null;

  const busy = useRef(false);
  const [rerolling, setRerolling] = useState(false);

  const reroll = useCallback(async () => {
    if (!folder || !pick || index === null || busy.current) return;
    const skippedNames = withSkipped(active?.skipped ?? [], folder.images[index].name);
    const skipped = new Set<number>();
    for (const n of skippedNames) {
      const i = indexByName.get(n);
      if (i !== undefined) skipped.add(i);
    }
    const next = pickAnother(pick, count, index, skipped);
    if (next === null) return;

    const o: TodayOverride = { date: todayIso, name: folder.images[next].name, skipped: skippedNames };
    busy.current = true;
    setRerolling(true);
    try {
      if (server) {
        const saved = await postServerToday(o);
        if (saved) apply(saved);
      } else {
        writeLocalToday(folder.name, o);
        apply(o);
      }
    } finally {
      busy.current = false;
      setRerolling(false);
    }
  }, [folder, pick, index, active, indexByName, count, todayIso, server, apply]);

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

  return { url, name: entry?.name ?? null, pick, canReroll: count >= 2, reroll, rerolling };
}
