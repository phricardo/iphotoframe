import { useMemo, useRef } from 'react';
import { Backdrop } from './components/Backdrop/Backdrop';
import { DateWidget } from './components/DateWidget/DateWidget';
import { FolderButton } from './components/FolderButton/FolderButton';
import { WelcomePanel } from './components/WelcomePanel/WelcomePanel';
import { useDailyImage } from './hooks/useDailyImage';
import { useIdle } from './hooks/useIdle';
import { useImageFolder } from './hooks/useImageFolder';
import { useNow } from './hooks/useNow';
import { CYCLE_LABEL } from './lib/dailyPicker';
import { defaultBackdropUrl } from './lib/defaultBackdrop';
import { supportsDirectoryPicker } from './lib/folderStore';
import styles from './App.module.css';

// `webkitdirectory` is not in React's input typings.
const directoryInputProps = { webkitdirectory: '', directory: '' } as Record<string, string>;

export default function App() {
  const now = useNow();
  const folder = useImageFolder();
  const daily = useDailyImage(folder.folder, now);
  const idle = useIdle();
  const inputRef = useRef<HTMLInputElement>(null);
  const fallbackSrc = useMemo(defaultBackdropUrl, []);

  const choose = () => {
    if (supportsDirectoryPicker()) void folder.choose();
    else inputRef.current?.click();
  };

  const ready = folder.status === 'ready' && folder.folder;
  const count = folder.folder?.images.length ?? 0;
  const caption = daily.pick
    ? `${count} ${count === 1 ? 'foto' : 'fotos'} · sem repetir no ${CYCLE_LABEL[daily.pick.cycle]}`
    : '';

  return (
    <Backdrop src={(ready && daily.url) || fallbackSrc} alt={daily.name ?? ''}>
      <main className={ready && idle ? `${styles.app} ${styles.idle}` : styles.app}>
        {ready ? (
          // Server mode: the folder is fixed configuration, so there is nothing to change here.
          !folder.folder!.fixed && (
            <FolderButton folderName={folder.folder!.name} caption={caption} onClick={choose} hidden={idle} />
          )
        ) : (
          folder.status !== 'loading' && (
            <WelcomePanel
              pendingName={folder.pendingName}
              error={folder.error}
              loading={false}
              onChoose={choose}
              onResume={() => void folder.resume()}
            />
          )
        )}
        <DateWidget now={now} />
      </main>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept="image/*"
        className="visually-hidden"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          if (e.target.files?.length) folder.fromFileList(e.target.files);
          e.target.value = '';
        }}
        {...directoryInputProps}
      />
    </Backdrop>
  );
}
