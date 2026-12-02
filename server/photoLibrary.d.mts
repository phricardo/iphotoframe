import type { Plugin } from 'vite';

/**
 * Vite plugin: serves /api/time (São Paulo clock) always, and /api/photos, /api/today and /photos/*
 * from PHOTOS_DIR, during `npm run dev` / `preview`.
 */
export function photoApi(): Plugin;
