import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  /* конвейер держит кэш отдельно для каждой копии проекта */
  cacheDir: process.env.TERRA_CACHE ?? 'node_modules/.vite',
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  server: { port: 5173 },
});
