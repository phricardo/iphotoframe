import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development, `npm start -- --dir <fotos>` (port 8080) provides the photo API.
const api = 'http://localhost:8080';

export default defineConfig({
  plugins: [react()],
  css: {
    modules: {
      localsConvention: 'camelCaseOnly',
    },
  },
  server: {
    proxy: {
      '/api': api,
      '/photos': api,
    },
  },
});
