import { useCallback, useEffect, useState } from 'react';
import {
  clearHandle,
  folderFromFileList,
  hasPermission,
  loadHandle,
  loadServerFolder,
  pickDirectory,
  readDirectoryHandle,
  type ImageFolder,
} from '../lib/folderStore';
import { saoPauloNow } from '../lib/clock';
import { dayKey } from '../lib/dateFormat';

export type FolderStatus = 'loading' | 'idle' | 'needs-permission' | 'ready' | 'error';

export interface ImageFolderState {
  status: FolderStatus;
  folder: ImageFolder | null;
  /** Name of a remembered folder that needs one click to re-grant access. */
  pendingName: string | null;
  error: string | null;
  choose: () => Promise<void>;
  resume: () => Promise<void>;
  fromFileList: (list: FileList) => void;
}

export function useImageFolder(): ImageFolderState {
  const [status, setStatus] = useState<FolderStatus>('loading');
  const [folder, setFolder] = useState<ImageFolder | null>(null);
  const [handle, setHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accept = useCallback((f: ImageFolder) => {
    if (f.images.length === 0) {
      setError(`A pasta "${f.name}" não tem imagens.`);
      setStatus('error');
      return;
    }
    setError(null);
    setFolder(f);
    setStatus('ready');
  }, []);

  // On start: folder configured on the server, else the last folder chosen in this browser.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const server = await loadServerFolder();
      if (cancelled) return;
      if (server) return accept(server);

      const saved = await loadHandle();
      if (cancelled) return;
      if (!saved) return setStatus('idle');
      setHandle(saved);
      try {
        if (await hasPermission(saved)) {
          const f = await readDirectoryHandle(saved);
          if (!cancelled) accept(f);
        } else if (!cancelled) {
          setStatus('needs-permission');
        }
      } catch {
        await clearHandle();
        if (!cancelled) setStatus('idle');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [accept]);

  // Server mode on a screen that stays on for days: pick up new photos on the next day
  // (never mid-day, so today's photo does not change). The day is São Paulo's, from the server clock.
  const fixed = folder?.fixed ?? false;
  useEffect(() => {
    if (!fixed) return;
    let day = dayKey(saoPauloNow());
    const timer = window.setInterval(async () => {
      const today = dayKey(saoPauloNow());
      if (today === day) return;
      day = today;
      const fresh = await loadServerFolder();
      if (fresh && fresh.images.length > 0) setFolder(fresh);
    }, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [fixed]);

  const choose = useCallback(async () => {
    try {
      const { handle: h, folder: f } = await pickDirectory();
      setHandle(h);
      accept(f);
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return; // user closed the dialog
      setError('Não foi possível abrir a pasta.');
      setStatus('error');
    }
  }, [accept]);

  const resume = useCallback(async () => {
    if (!handle) return;
    try {
      if (await hasPermission(handle, true)) accept(await readDirectoryHandle(handle));
    } catch {
      setError('Não foi possível reabrir a pasta. Escolha novamente.');
      setStatus('error');
    }
  }, [handle, accept]);

  const fromFileList = useCallback((list: FileList) => accept(folderFromFileList(list)), [accept]);

  return {
    status,
    folder,
    pendingName: status === 'needs-permission' ? handle?.name ?? null : null,
    error,
    choose,
    resume,
    fromFileList,
  };
}
