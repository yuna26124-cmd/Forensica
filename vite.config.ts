import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `npm run build` makes the normal website in dist/.
// `npm run build:prototype` packs the whole demo into one HTML file in dist-prototype/.
export default defineConfig(({ mode }) => {
  const prototype = mode === 'prototype';
  return {
    base: './',
    plugins: [react(), ...(prototype ? [viteSingleFile()] : [])],
    build: { outDir: prototype ? 'dist-prototype' : 'dist', chunkSizeWarningLimit: 1200 },
    test: { include: ['tests/**/*.test.ts'] },
  };
});
