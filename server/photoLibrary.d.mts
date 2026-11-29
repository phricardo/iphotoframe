import type { Plugin } from 'vite';

/** Vite plugin: serves /api/photos and /photos/* from PHOTOS_DIR during `npm run dev` / `preview`. */
export function photoApi(): Plugin;
