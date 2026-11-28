import { createContext, useContext } from 'react';

/** The image currently drawn full-screen behind the UI (cover-fitted). Glass surfaces sample it. */
export const BackdropContext = createContext<HTMLImageElement | null>(null);

export const useBackdropImage = () => useContext(BackdropContext);
