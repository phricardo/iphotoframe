import { useMemo, useRef, useState, type MouseEvent } from 'react';
import { Backdrop } from './components/Backdrop/Backdrop';
import { DateWidget } from './components/DateWidget/DateWidget';
import { FolderButton } from './components/FolderButton/FolderButton';
import { PullIndicator } from './components/PullIndicator/PullIndicator';
import { WelcomePanel } from './components/WelcomePanel/WelcomePanel';
import { WidgetsToggle } from './components/WidgetsToggle/WidgetsToggle';
import { useDailyImage } from './hooks/useDailyImage';
import { useIdle } from './hooks/useIdle';
import { useImageFolder } from './hooks/useImageFolder';
import { useNow } from './hooks/useNow';
import { usePullToReroll } from './hooks/usePullToReroll';
import { useWidgetsHidden } from './hooks/useWidgetsHidden';
import { CYCLE_LABEL } from './lib/dailyPicker';
import { defaultBackdropUrl } from './lib/defaultBackdrop';
import { supportsDirectoryPicker } from './lib/folderStore';
import styles from './App.module.css';

// `webkitdirectory` is not in React's input typings.
const directoryInputProps = { webkitdirectory: '', directory: '' } as Record<string, string>;

const CONTROL_TAGS = ['BUTTON', 'A', 'INPUT', 'LABEL', 'SELECT', 'TEXTAREA'];

/** What a tap landed on: a control (left alone), a hideable widget, or the photo itself. */
function tapTarget(target: EventTarget | null, root: Element): 'control' | 'widget' | 'photo' {
  // Manual walk instead of Element.closest, to stay safe on old Safari.
  for (let el = target as Element | null; el && el !== root; el = el.parentElement) {
    if (CONTROL_TAGS.indexOf(el.tagName) >= 0) return 'control';
    if (el.hasAttribute('data-hideable')) return 'widget';
  }
  return 'photo';
}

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

  // Clean-photo mode (just the photo, no controls): tap the photo to toggle, tap a widget or the eye button to hide.
  const [widgetsHidden, setWidgetsHidden] = useWidgetsHidden();
  const [hintKey, setHintKey] = useState(0);
  const hidden = !!ready && widgetsHidden;
  const setHidden = (next: boolean) => {
    setWidgetsHidden(next);
    if (next) setHintKey((k) => k + 1);
  };
  // React puts a no-op onclick on elements with onClick, so taps also fire on iOS 9 Safari.
  const onScreenClick = (e: MouseEvent<HTMLElement>) => {
    if (!ready) return;
    const hit = tapTarget(e.target, e.currentTarget);
    if (hit === 'widget') setHidden(true);
    else if (hit === 'photo') setHidden(!hidden);
  };
  // Didn't like today's photo? Draw another one: "Outra foto" button or pull the screen down.
  const canReroll = !!ready && daily.canReroll;
  const mainRef = useRef<HTMLElement>(null);
  const [pulled, setPulled] = useState(false);
  const pullDistance = usePullToReroll(mainRef, canReroll, () => {
    setPulled(true);
    const done = () => setPulled(false);
    daily.reroll().then(done, done);
  });

  const count = folder.folder?.images.length ?? 0;
  const caption = daily.pick
    ? `${count} ${count === 1 ? 'foto' : 'fotos'} · sem repetir no ${CYCLE_LABEL[daily.pick.cycle]}`
    : '';

  return (
    <Backdrop src={(ready && daily.url) || fallbackSrc} alt={daily.name ?? ''}>
      <main
        ref={mainRef}
        className={ready && idle ? `${styles.app} ${styles.idle}` : styles.app}
        onClick={onScreenClick}
      >
        {canReroll && <PullIndicator distance={pullDistance} busy={pulled} />}
        {ready ? (
          // Server mode: the folder is fixed configuration, so there is nothing to change here.
          !folder.folder!.fixed && (
            <FolderButton
              folderName={folder.folder!.name}
              caption={caption}
              onClick={choose}
              hidden={idle}
              off={hidden}
            />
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
        <DateWidget now={now} hidden={hidden} hideable={!!ready} />
        {ready && (
          <WidgetsToggle
            hidden={hidden}
            idle={idle}
            onToggle={() => setHidden(!hidden)}
            hintKey={hintKey}
            onReroll={canReroll ? () => void daily.reroll() : undefined}
            rerolling={daily.rerolling}
            onRotate={daily.canRotate ? () => void daily.rotate() : undefined}
            rotating={daily.rotating}
            rotateError={daily.rotateError}
          />
        )}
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
