import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  /* конвейер держит кэш отдельно для каждой копии проекта */
  cacheDir: process.env.TERRA_CACHE ?? 'node_modules/.vite',
  build: { target: 'es2023', chunkSizeWarningLimit: 1500 },
  server: { port: 5173 },
  /* тесты перебирают сотни карт, а сервер GitHub вдвое медленнее: пяти секунд ему не хватало */
  test: { testTimeout: 30000 },
});
