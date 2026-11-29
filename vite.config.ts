import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { photoApi } from './server/photoLibrary.mjs';

// Server mode in development: `PHOTOS_DIR=/caminho/das/fotos npm run dev` (or put it in .env.local).
// The photo API (/api/photos, /photos/*) then runs inside Vite itself — no second process.
export default defineConfig({
  plugins: [react(), photoApi()],
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
    },
  },
});
