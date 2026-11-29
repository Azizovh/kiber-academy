import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { lessonMetaPlugin } from './scripts/lessonMetaPlugin';

// Relative base + HashRouter: the same build runs from a static host,
// a plain folder and Electron's file:// without any rewrites.
export default defineConfig({
  base: './',
  plugins: [react(), lessonMetaPlugin()],
  server: { port: 5183 },
  resolve: {
    // Only the asyncify build of PHP 8.3 (one ~23 MB wasm, runs everywhere): the package index would also pull in
    // the JSPI build and the intl extension.
    alias: { 'php-wasm-8-3': fileURLToPath(new URL('./node_modules/@php-wasm/web-8-3/asyncify/php_8_3.js', import.meta.url)) },
  },
  // Not pre-bundled: its wasm is found relative to the loader file (new URL('./8_3_36/...', import.meta.url)).
  optimizeDeps: { exclude: ['@php-wasm/web-8-3'] },
  // The Python worker loads Pyodide with a dynamic import, which needs a module worker.
  worker: { format: 'es' },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
