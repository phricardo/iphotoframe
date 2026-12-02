import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { pickAnother, pickDaily, type DailyPick } from '../lib/dailyPicker';
import { dayKey, isoDate } from '../lib/dateFormat';
import type { ImageFolder } from '../lib/folderStore';
import {
  fetchServerToday,
  postRotate,
  postServerToday,
  readLocalToday,
  sameOverride,
  subscribeServerToday,
  withSkipped,
  writeLocalToday,
  type ServerToday,
  type TodayOverride,
} from '../lib/todayOverride';

/**
 * Safety net only: changes arrive in real time through /api/events. The poll covers a stream that
 * died silently (e.g. iPad asleep) until EventSource reconnects.
 */
const POLL_MS = 60_000;
/** How long a "could not turn" message stays. */
const ERROR_MS = 6000;

const JPEG = /\.jpe?g$/i;

const sameRevs = (a: Record<string, number>, b: Record<string, number>) => JSON.stringify(a) === JSON.stringify(b);

export interface DailyImage {
  url: string | null;
  name: string | null;
  pick: DailyPick | null;
  /** There is another photo to draw. */
  canReroll: boolean;
  /** Draws another random photo for today (kept by the server in server mode). */
  reroll: () => Promise<void>;
  rerolling: boolean;
  /** Today's photo can be turned on the server's disk (server mode, jpegtran, JPEG). */
  canRotate: boolean;
  /** Turns today's photo 90° clockwise, fixing the file on disk. */
  rotate: () => Promise<void>;
  rotating: boolean;
  /** Why the last turn failed (cleared after a few seconds). */
  rotateError: string | null;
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

  // Photo re-drawn for today. Server mode: the server is the source of truth and pushes every change
  // to all open screens at once (/api/events); this screen only shows what the server answers.
  // Browser mode: kept in this browser.
  const [override, setOverride] = useState<TodayOverride | null>(null);
  const [serverCanRotate, setServerCanRotate] = useState(false);
  const [revs, setRevs] = useState<Record<string, number>>({});
  const apply = useCallback((o: TodayOverride | ServerToday | null) => {
    setOverride((prev) => (sameOverride(prev, o) ? prev : o));
    if (o && 'revs' in o) {
      setServerCanRotate(o.canRotate);
      setRevs((prev) => (sameRevs(prev, o.revs) ? prev : o.revs));
    }
  }, []);
  // Bumped by every pushed state (event or POST reply), so a slower poll reply never undoes a newer one.
  const pushes = useRef(0);
  const push = useCallback(
    (o: ServerToday) => {
      pushes.current++;
      apply(o);
    },
    [apply],
  );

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
    const unsubscribe = subscribeServerToday((o) => {
      if (alive) push(o);
    });
    const load = () => {
      const seen = pushes.current;
      void fetchServerToday().then((o) => {
        if (alive && o && pushes.current === seen) apply(o);
      });
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      unsubscribe();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [folder, server, today, apply, push]);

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
        if (saved) push(saved); // the server answer (all other screens get it via /api/events)
      } else {
        writeLocalToday(folder.name, o);
        apply(o);
      }
    } finally {
      busy.current = false;
      setRerolling(false);
    }
  }, [folder, pick, index, active, indexByName, count, todayIso, server, apply, push]);

  // Turn today's photo: the server fixes the file on disk; ?v=<rev> makes every screen reload it.
  const [rotating, setRotating] = useState(false);
  const [rotateError, setRotateError] = useState<string | null>(null);
  const rotatingRef = useRef(false);
  const canRotate = server && serverCanRotate && !!entry && JPEG.test(entry.name);

  const rotate = useCallback(async () => {
    if (!entry || rotatingRef.current) return;
    rotatingRef.current = true;
    setRotating(true);
    setRotateError(null);
    try {
      const r = await postRotate(entry.name, 90);
      if ('rev' in r) {
        const rev = r.rev;
        pushes.current++;
        setRevs((prev) => ({ ...prev, [entry.name]: rev }));
      } else {
        setRotateError(`Não foi possível girar: ${r.error}`);
      }
    } finally {
      rotatingRef.current = false;
      setRotating(false);
    }
  }, [entry]);

  useEffect(() => {
    if (!rotateError) return;
    const timer = window.setTimeout(() => setRotateError(null), ERROR_MS);
    return () => window.clearTimeout(timer);
  }, [rotateError]);

  const rev = entry ? revs[entry.name] : undefined;
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) {
      setUrl(null);
      return;
    }
    if (entry.url) {
      setUrl(rev ? `${entry.url}?v=${rev}` : entry.url);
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
  }, [entry, rev]);

  return {
    url,
    name: entry?.name ?? null,
    pick,
    canReroll: count >= 2,
    reroll,
    rerolling,
    canRotate,
    rotate,
    rotating,
    rotateError,
  };
}
