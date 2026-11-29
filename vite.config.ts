import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import legacy from '@vitejs/plugin-legacy';
import { photoApi } from './server/photoLibrary.mjs';

// Old browsers (iPad 2 / iOS 9 Safari 9) cannot run ES modules: they skip the modern
// `type="module"` bundle and load an ES5 `nomodule` bundle with polyfills instead.
const LEGACY_TARGETS = ['safari >= 9', 'ios_saf >= 9'];

// Server mode in development: `PHOTOS_DIR=/caminho/das/fotos npm run dev` (or put it in .env.local).
// The photo API (/api/photos, /photos/*) then runs inside Vite itself — no second process.
// Note: `npm run dev` serves native ES modules only; old Safari needs the build (`npm run serve`).
export default defineConfig({
  plugins: [
    react(),
    legacy({
      targets: LEGACY_TARGETS,
      // core-js does not cover fetch (Safari < 10.1).
      additionalLegacyPolyfills: ['whatwg-fetch'],
    }),
    photoApi(),
  ],
  build: {
    // Lower CSS syntax (inset, rgb(… / a), prefixes) for Safari 9; same look on modern browsers.
    cssTarget: ['safari9', 'ios9'],
  },
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
    },
  },
});
