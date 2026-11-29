import { createContext, useContext } from 'react';
import type { Focus } from '../../lib/focus';

/** The image drawn full-screen behind the UI, and where its cover-crop sits. Glass surfaces sample it. */
export interface BackdropImage {
  image: HTMLImageElement;
  focus: Focus;
}

export const BackdropContext = createContext<BackdropImage | null>(null);

export const useBackdropImage = () => useContext(BackdropContext);
